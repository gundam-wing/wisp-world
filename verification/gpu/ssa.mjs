// Replay concrete SSA register streams and adversarial mutations against backend.wisp.
import assert from 'node:assert/strict'
import {readFileSync, writeFileSync} from 'node:fs'
import {runtime} from '../../runtime.js'
import {module, checkPolicy} from '../artifact.mjs'

checkPolicy()
const source = readFileSync(new URL('../../backend.wisp', import.meta.url), 'utf8')
const sky = [0, 0, 0, 'rgb']
const ops = [1, 'sin', 'add', 'point', 'length', 'tee', 'v0', 'v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'vec3', 'coord-x']

async function load(text) {
  const backend = await runtime(module, {stringLimit: 12288, maxNodes: 128, maxDepth: 2, maxRootLen: 8, maxVecLen: 32})
  backend.load(text)
  return code => backend.compile([code, sky, 0, 0])
}

function accepted(result) {
  if (typeof result === 'string') return false
  assert.ok(Array.isArray(result) && result.length === 2)
  assert.ok(Array.isArray(result[0]) && result[0].length === 4)
  assert.ok(Array.isArray(result[1]) && result[1].length === 8)
  return true
}

const compile = await load(source)
let count = 0, passed = 0
const init = {action:'init', state:{accepted:false}}
console.log(JSON.stringify(init))

function events(code, ok) {
  const steps = code.map(token => {
    const op = ops.indexOf(token)
    assert.ok(op >= 0, 'unmapped op ' + token)
    return {action:'step', args:[op]}
  })
  return [...steps, {action:'finish', state:{accepted:ok}}]
}

// Independent reference SSA renderer verifying exact WGSL body, stats, and linear size.
function renderSSA(code) {
  const stack = [], locals = [], stmts = []
  let maxDepth = 0
  for (const op of code) {
    if (op === 1) stack.push({ty:'f32', expr:'1.0', depth:0})
    else if (op === 'tee') {
      const top = stack.pop()
      const name = 'v' + locals.length
      stmts.push(`let ${name}: ${top.ty} = ${top.expr};`)
      const entry = {ty:top.ty, expr:name, depth:top.depth}
      locals.push(entry)
      stack.push(entry)
    } else if (typeof op === 'string' && /^v[0-7]$/.test(op)) {
      const slot = locals[Number(op.slice(1))]
      assert.ok(slot)
      stack.push(slot)
    } else if (op === 'add' || op === 'point') {
      const b = stack.pop(), a = stack.pop()
      const d = Math.max(a.depth, b.depth) + 1
      maxDepth = Math.max(maxDepth, d)
      stack.push(op === 'add'
        ? {ty:'f32', expr:`(${a.expr} + ${b.expr})`, depth:d}
        : {ty:'vec2f', expr:`vec2(${a.expr}, ${b.expr})`, depth:d})
    } else {
      assert.ok(op === 'sin' || op === 'length')
      const a = stack.pop()
      const d = a.depth + 1
      maxDepth = Math.max(maxDepth, d)
      stack.push({ty:'f32', expr:`${op}(${a.expr})`, depth:d})
    }
  }
  assert.equal(stack.length, 1)
  const body = [...stmts, `return ${stack[0].expr};`].join(' ')
  return {body, used: code.length, maxDepth, locals: locals.length}
}

function replay(code) {
  const result = compile(code)
  const ok = accepted(result)
  if (ok) {
    const ref = renderSSA(code)
    assert.deepEqual(result[0], [ref.body, 'return vec3(0.0, 0.0, 0.0);', 0, 0])
    assert.deepEqual(result[1], [ref.used, 96, ref.maxDepth, ref.locals, 4, 96, 1, 0])
  }
  for (const event of events(code, ok)) console.log(JSON.stringify(event))
  count++
  if (ok) passed++
}

// Balanced binary sum of k leaves: 2*k - 1 tokens, depth ceil(log2(k)) <= 7.
function balancedSum(leaf, k) {
  if (k === 1) return [leaf]
  const m = k >> 1
  return [...balancedSum(leaf, m), ...balancedSum(leaf, k - m), 'add']
}

// Exhaustive enumeration over compact SSA vocabulary up to length 3 (730+ programs)
const enumOps = [1, 'sin', 'add', 'point', 'length', 'tee', 'v0', 'v1', 'vec3']
function enumerate(prefix) {
  replay(prefix)
  if (prefix.length < 3) for (const op of enumOps) enumerate([...prefix, op])
}
enumerate([])

// Targeted SSA security, depth-bombing, type-confusion, register-cap, and budget cases
const exact8Locals = [1, ...Array(8).fill('tee')]
const nineLocals = [1, ...Array(9).fill('tee')]
// Depth 15 -> tee -> v0 + add => depth 16 (accepted)
const ssaDepth16 = [1, ...Array(15).fill('sin'), 'tee', 'v0', 'add']
// Depth 16 -> tee -> v0 + add => depth 17 (MUST be rejected — prevents depth-bombing via tee!)
const ssaDepth17 = [1, ...Array(16).fill('sin'), 'tee', 'v0', 'add']
// Type confusion via vec2 register
const vec2Confusion = [1, 1, 'point', 'tee', 'v0', 'add']
const vec2Valid = [1, 1, 'point', 'tee', 'length', 'v0', 'length', 'add']
// Chained exponential DAG (2^8 leaves expanded, linear WGSL with 8 SSA locals)
const dagChain = [
  1, 'sin', 'tee', 'v0', 'add', 'tee', 'v1', 'add', 'tee', 'v2', 'add',
  'tee', 'v3', 'add', 'tee', 'v4', 'add', 'tee', 'v5', 'add', 'tee', 'v6', 'add',
  'tee', 'v7', 'add'
]
// Exact 92-token (fits with 4-unit sky) vs 93-token (exceeds 96) balanced SSA programs (depth <= 9)
const validTee92 = [1, 'tee', ...balancedSum('v0', 44), 'add', 'sin', 'tee']
assert.equal(validTee92.length, 92)
const overTee93 = [1, 'tee', ...balancedSum('v0', 44), 'add', 'sin', 'tee', 'tee']
assert.equal(overTee93.length, 93)
const overLoad93 = [1, 'tee', ...balancedSum('v0', 45), 'add', 'sin']
assert.equal(overLoad93.length, 93)
const sceneScopeLeak = [1, 1, 1, 'vec3', 'coord-x']

for (const code of [
  ['tee'], ['v0'], ['v7'], [1, 'tee', 'v1'], [1, 'tee', 'v7'],
  [1, 'sin', 'tee', 'v0', 'add'],
  exact8Locals, nineLocals,
  ssaDepth16, ssaDepth17,
  vec2Confusion, vec2Valid,
  dagChain,
  validTee92, overTee93, overLoad93,
  sceneScopeLeak
]) replay(code)

console.error(count, 'SSA programs,', passed, 'accepted')

// Six independent SSA & scope mutations to backend.wisp; Spock must reject every mutant at finish.
const mutations = [
  ['ssa-local-cap', [
    ['(< (length locals) 8)', '(< (length locals) 9)'],
    ['("v0" "v1" "v2" "v3" "v4" "v5" "v6" "v7")', '("v0" "v1" "v2" "v3" "v4" "v5" "v6" "v7" "v8")']
  ], nineLocals],
  ['ssa-depth-reset', [['(list (head top) name (third top))', '(list (head top) name 0)']], ssaDepth17],
  ['ssa-type-erase', [['(list (head top) name (third top))', "(list 'scalar name (third top))"]], vec2Confusion],
  ['ssa-tee-free', [['(cons decl stmts)\n                         (- budget 1)', '(cons decl stmts)\n                         budget']], overTee93],
  ['ssa-load-free', [['(execute-ssa (tail code) (cons slot stack)\n                                locals stmts (- budget 1)', '(execute-ssa (tail code) (cons slot stack)\n                                locals stmts budget']], overLoad93],
  ['ssa-scene-scope', [["(or (eq? expected 'sdf) (eq? expected 'surface) (eq? expected 'vec3))", 't']], sceneScopeLeak],
]
for (const [name, patches, code] of mutations) {
  let mutated = source
  for (const [from, to] of patches) {
    assert.ok(mutated.includes(from), 'mutation anchor missing: ' + name + ' -> ' + from)
    mutated = mutated.replace(from, to)
  }
  assert.equal(accepted(compile(code)), false, 'baseline must reject: ' + name)
  const mutant = await load(mutated)
  const ok = accepted(mutant(code))
  assert.equal(ok, true, 'mutant must accept: ' + name)
  const trace = [init, ...events(code, ok)]
  writeFileSync(process.argv[2] + '/ssa-mutant-' + name + '.jsonl', trace.map(e => JSON.stringify(e)).join('\n') + '\n')
}
