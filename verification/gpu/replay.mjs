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
  const backend = await runtime(module, 4096)
  backend.load(text)
  return code => backend.compile([code, sky, 0, 0])
}

function accepted(result) {
  if (typeof result === 'string') return false
  assert.ok(Array.isArray(result) && result.length === 4)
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
  for (const op of code) {
    if (op === 1) stack.push('1.0')
    else if (op === 'add' || op === 'point') {
      const b = stack.pop(), a = stack.pop()
      stack.push(op === 'add' ? '('+a+' + '+b+')' : 'vec2('+a+', '+b+')')
    } else {
      assert.ok(['sin','length','ridge'].includes(op))
      stack.push(op+'('+stack.pop()+')')
    }
  }
  assert.equal(stack.length, 1)
  return stack[0]
}

function replay(code) {
  const result = compile(code)
  const ok = accepted(result)
  if (ok) assert.deepEqual(result, [render(code), 'vec3(0.0, 0.0, 0.0)', 0, 0])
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
