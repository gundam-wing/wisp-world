import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runtime} from './runtime.js'

const backendOpts = {stringLimit: 12288, maxNodes: 128, maxDepth: 2, maxRootLen: 8, maxVecLen: 32}
const backend = await runtime(new WebAssembly.Module(readFileSync('runtime/dist/wisp.wasm')), backendOpts)
backend.load(readFileSync('backend.wisp','utf8'))

const sky = [1,0,1,'rgb']
function compile(code) {
  const result = backend.compile([code,sky,100,50])
  if (typeof result === 'string') throw Error(result)
  return {terrain:result[0][0],sky:result[0][1],stats:result[1]}
}
test('typed vectors, operand order and palette', () => {
  const result = compile(['x','t',2,'mul','point','length'])
  assert.equal(result.terrain,'return length(vec2(x, (t * 2.0)));')
  assert.equal(result.sky,'return vec3(1.0, 0.0, 1.0);')
  assert.equal(compile([5,2,'sub']).terrain,'return (5.0 - 2.0);')
})
test('untrusted streams cannot bypass signatures or inject WGSL', () => {
  for (const bad of ['x;', ['constructor'], ['sin'], [0,1,'sin'], [1,1,'dot'],
    ['__proto__'], [NaN], [Infinity], [10001], sky, null, ['x;discard;'], ['") (backend'], ['x\0'], [2147483647], [[1]]])
    assert.throws(() => compile(bad), JSON.stringify(bad))
})
test('bound depth and expensive noise work', () => {
  assert.throws(() => compile(['x',...Array(17).fill('abs')]), /complex/)
  const pair = [0,'ridge',1,'ridge','add']
  assert.throws(() => compile([...pair,...pair,'add']), /complex/)
})
test('signed Wisp integers, shared budget and RGB signatures', () => {
  for (const bad of [201,0x7fffffff,'x',[1]])
    assert.match(backend.compile([[0],sky,bad,0]), /integers/)
  const ridge = [1,'ridge']
  const ground = [...ridge,...ridge,'add',...ridge,'add']
  assert.match(backend.compile([ground,[...ridge,1,0,'rgb'],1,1]), /complex/)
  assert.match(backend.compile([[0],[1,1,1,'blend'],1,1]), /operands/)
  assert.equal(compile([10000]).terrain,'return 10000.0;')
})

test('allocation and constructor failures stop before evaluation', async t => {
  const module = new WebAssembly.Module(readFileSync('runtime/dist/wisp.wasm'))
  const buffer = new ArrayBuffer(1024)
  const zap = 0x88000003
  new DataView(buffer).setUint32(0,zap,true)
  const api = {
    memory:{buffer}, wisp_sys_zap:{value:0}, wisp_sys_nil:{value:4},
    wisp_heap_init:() => 1, wisp_heap_tidy:() => 1,
    wisp_alloc:() => 0, wisp_free_n:() => {}, wisp_read:() => 1,
    wisp_cons:() => zap, wisp_heap_v08_new:() => zap,
    wisp_run_init:() => assert.fail('executed an invalid form')
  }
  t.mock.method(WebAssembly,'instantiate',async () => ({exports:api}))
  const instance = await runtime(module, {stringLimit: 4096})
  assert.throws(() => instance.load('abc'), /allocation failed/)
  assert.equal(new DataView(buffer).getUint32(0,true),zap)
  api.wisp_alloc = () => 128
  assert.throws(() => instance.compile([0,0,1,2]), /heap exhausted/)
  assert.throws(() => instance.compile([0,0,1,'x']), /heap exhausted/)
  assert.equal(new Uint8Array(buffer)[129],0)
})

test('scene budgets and scope hold even for forged frontend streams', () => {
  const scene = [['p',1,'sphere'],sky,[1,2,3,'vec3'],[1]]
  const check = (channel, code) => backend.compile(
    scene.map((stream,i) => i === channel ? code : stream),'scene-backend')
  const heavy = [1,'ridge']
  const twice = [...heavy,...heavy,'add']
  const quad = [...twice,...twice,'add']
  // Canonical budgets: shape 192, material 96, sunDir 48, sunPower 24
  assert.match(check(0,['p',...quad,...quad,'add','sphere']), /complex/)
  assert.match(check(1,[...quad,0,0,'rgb']), /complex/)
  assert.match(check(2,[...twice,0,0,'vec3']), /complex/)
  assert.match(check(3,heavy), /complex/)
  assert.match(check(2,['p']), /Unknown shader/)
  assert.match(check(3,['p','coord-x']), /Unknown shader/)
  assert.match(check(1,['p']), /Invalid shader result/)
  assert.match(check(1,['p','coord-z',0,0,'rgb'])[0][1], /coordZ/)
  const forged = [1,2,3,'vec3','coord-y']
  assert.match(backend.compile([forged,sky,1,1]), /Unknown shader/)
  assert.match(backend.compile([[0],[...forged,1,1,'rgb'],1,1]), /Unknown shader/)
  assert.match(backend.compile([forged,[0],[0],[0]],'kernel-backend'), /Unknown shader/)
})

test('primitive declarations agree with both trusted opcode tables', () => {
  // Fail closed on unfamiliar declarations. The backend pops arguments in reverse order.
  const primitives = readFileSync('lisp/primitives.wisp','utf8').split('\n')
  const signatures = new Map()
  for (const line of primitives.filter(s => s.trim() && !s.trim().startsWith(';'))) {
    const [,args,types,op] = line.match(/^\(defprimitive \S+ \(([^)]+)\) \(([^)]+)\) "([^"]+)"\)$/)
    const [result,...inputs] = types.split(/\s+/)
    assert.equal(inputs.length,args.split(/\s+/).length,op)
    assert.ok(!signatures.has(op),op)
    signatures.set(op,[result,...inputs.reverse()])
  }
  const tables = readFileSync('backend.wisp','utf8').split('(defun scene-op')[0]
  for (const row of tables.split('\n').filter(s => s.includes('"'))) {
    const [,op,types] = row.match(/\("([^"]+)"\s+\d+\s+"[^"]+"\s+([a-z0-9 ]+)\)/)
    assert.deepEqual(signatures.get(op),types.split(/\s+/),op)
    signatures.delete(op)
  }
  assert.equal(signatures.size,0)
})

test('vaults, drips, and non-Euclidean primitives enforce scene scope and 192-unit budget', () => {
  const scene = shape => backend.compile([shape,sky,[1,1,1,'vec3'],[1]],'scene-backend')
  for (const [op,name] of [['vault','sdVault'],['drips','sdDrips'],['poincare','sdPoincare'],['hopf','sdHopf']]) {
    assert.equal(scene(['p',4,'t',op])[0][0],'return '+name+'(p, 4.0, t);')
    assert.match(scene([0,4,'t',op]),/operands/)
    assert.match(scene(['p',4,op]),/operands/)
    assert.match(scene(['p',4,'water',op]),/Unknown/)
    assert.throws(() => compile([1,2,3,op]),/Unknown/)
  }
  // 6x poincare (150) + 1x hopf (17) + 6x smooth (24) = 191 fits; 7x poincare + 6x smooth = 199 fails
  const mk = (a, b) => [...a, ...b, 1, 'smooth']
  const P = ['p',6,'t','poincare'], H = ['p',2,'t','hopf']
  const fit191 = mk(mk(mk(P, P), mk(P, P)), mk(mk(P, P), H))
  const over199 = mk(mk(mk(P, P), mk(P, P)), mk(mk(P, P), P))
  const res = scene(fit191)
  assert.ok(Array.isArray(res) && res[1][0] === 191 && res[1][1] === 192)
  assert.match(scene(over199), /complex/)
})

test('write-once SSA locals enforce types, scope, depth, and linear WGSL size', () => {
  const res = compile(['x','sin','tee','v0','add'])
  assert.equal(res.terrain, 'let v0: f32 = sin(x); return (v0 + v0);')
  assert.deepEqual(res.stats.slice(0,4), [5, 96, 2, 1])
  assert.match(backend.compile([['v0'],sky,0,0]), /Undefined shader local/)
  assert.match(backend.compile([['tee'],sky,0,0]), /operands/)
  // Depth cannot be bypassed by chaining tee
  assert.match(backend.compile([['x',...Array(16).fill('sin'),'tee','v0','add'],sky,0,0]), /complex/)
  // Exceeding 8 SSA locals is rejected
  const nine = ['x', ...Array(9).fill('tee')]
  assert.match(backend.compile([nine,sky,0,0]), /Too many shader locals/)
  // Type confusion on v0 (vec2 vs scalar) is rejected
  assert.match(backend.compile([[1,2,'point','tee','v0','add'],sky,0,0]), /operands/)
  // Repeated v0 reuse produces strictly linear WGSL
  const chain = ['x','sin','tee','v0','add','tee','v1','add','tee','v2','add']
  const out = compile(chain).terrain
  assert.ok(out.includes('let v0: f32 = sin(x);') && out.length < 180)
})
