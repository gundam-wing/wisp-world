import assert from 'node:assert/strict'
import {readFileSync, writeFileSync} from 'node:fs'
import {runtime} from '../../runtime.js'
import {module, checkPolicy} from '../artifact.mjs'

checkPolicy()
const source = readFileSync(new URL('../../backend.wisp', import.meta.url), 'utf8')
const sky = [0, 0, 0, 'rgb']
const ops = [1, 'sin', 'add', 'point', 'length', 'ridge', 'unknown', 'water']
const repeat = (n, op = 'sin') => Array(n).fill(op)
const deep = [1, ...repeat(16)]
// 92 units, depth 15. The extra sin raises cost to 93 and depth to 16.
const exact = [1, ...repeat(3, 'ridge'), ...repeat(10), 1, 'sin', 'sin', 'add', 1, 'add']
const over = [...exact, 'sin']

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
    assert.ok(op >= 0)
    return {action:'step', args:[op]}
  })
  return [...steps, {action:'finish', state:{accepted:ok}}]
}

// Independently render accepted expressions using only the subset vocabulary.
function render(code) {
  const stack = []
  let cost = 0, maxDepth = 0
  for (const op of code) {
    if (op === 1) { stack.push({text:'1.0', depth:0}); cost += 1 }
    else if (op === 'add' || op === 'point') {
      const b = stack.pop(), a = stack.pop()
      const d = Math.max(a.depth, b.depth) + 1
      maxDepth = Math.max(maxDepth, d)
      stack.push({text: op === 'add' ? '('+a.text+' + '+b.text+')' : 'vec2('+a.text+', '+b.text+')', depth: d})
      cost += 1
    } else {
      assert.ok(['sin','length','ridge'].includes(op))
      const a = stack.pop()
      const d = a.depth + 1
      maxDepth = Math.max(maxDepth, d)
      stack.push({text: op+'('+a.text+')', depth: d})
      cost += op === 'ridge' ? 25 : 1
    }
  }
  assert.equal(stack.length, 1)
  return {body: 'return ' + stack[0].text + ';', cost, maxDepth}
}

function replay(code) {
  const result = compile(code)
  const ok = accepted(result)
  if (ok) {
    const ref = render(code)
    assert.deepEqual(result[0], [ref.body, 'return vec3(0.0, 0.0, 0.0);', 0, 0])
    assert.deepEqual(result[1], [ref.cost, 96, ref.maxDepth, 0, 4, 96, 1, 0])
  }
  for (const event of events(code, ok)) console.log(JSON.stringify(event))
  count++
  if (ok) passed++
}

function enumerate(prefix) {
  replay(prefix)
  if (prefix.length < 4) for (const op of ops) enumerate([...prefix, op])
}
enumerate([])
for (const code of [deep, [...deep,'sin'], [...deep,1,'add'], [1,...deep,'add'],
                    exact, over, [1,...repeat(4,'ridge')]]) replay(code)
console.error(count, 'terrain programs,', passed, 'accepted')

// Each temporary change must turn a rejected program into a successful
// compile, and Spock must identify the finish event as the first divergence.
const mutations = [
  ['operand type', '(not (eq? (head signature) (head (head stack))))', 'nil', [1,'length']],
  ['final stack', '(not (tail stack))', 't', [1,1]],
  ['depth', '(> depth 16)', '(> depth 17)', [...deep,1,'add']],
  ['cost', '"ridge" 25', '"ridge" 24', over],
  ['shared budget', 'sky nil (second ground)', 'sky nil 96', over],
  ['scope', "(eq? expected 'kernel)", 't', ['water']],
]
for (const [name, from, to, code] of mutations) {
  assert.equal(accepted(compile(code)), false, name)
  const mutant = await load(source.replace(from, to))
  const ok = accepted(mutant(code))
  assert.equal(ok, true, name)
  const trace = [init, ...events(code, ok)]
  const path = process.argv[2] + '/mutant-' + name + '.jsonl'
  writeFileSync(path, trace.map(event => JSON.stringify(event)).join('\n')+'\n')
}
