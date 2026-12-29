import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {test} from 'node:test'

// Run the shipped worker and pinned Wisp module without a browser.
const read = path => readFileSync(path, 'utf8')
const files = ['lisp/compiler.wisp','lisp/primitives.wisp','lisp/library.wisp','worlds/caldera.wisp'].map(read)
globalThis.fetch = path => new Response(readFileSync(path), {headers:{'Content-Type':'application/wasm'}})
let reply
globalThis.self = {postMessage: value => { reply = value }}
await import('./worker.js')
async function run(extra) {
  await self.onmessage({data:[...files.slice(0,3),files[3]+'\n'+extra]})
  assert.ifError(reply.error)
  if (reply.rejected) throw Error(reply.rejected)
  return reply.result
}

test('compile the shipped world and recompile a Wisp macro', async () => {
  assert.equal((await run('')).relief,84)
  const result = await run('(defun terrain () (turbulence "x"))')
  assert.equal(result.terrain,'return (noise(x) + (safeDiv(1.0, 2.0) * noise((x * 2.0))));')
})
test('simplify nested identities in Lisp and check types before optimization', async () => {
  assert.equal((await run('(defun terrain () (mul (add "x" 0) 1))')).terrain,'return x;')
  await assert.rejects(run('(defun terrain () (mul (point 1 2) 1))'), /Wrong type/)
})
test('live compiler changes take effect but cannot grant new GPU instructions', async () => {
  await assert.rejects(run(`
    (defun backend (a b c d) (vector "unsafe" "unsafe" 0 0))
    (defun compile-world () (vector (vector "unsafe") (vector 1 1 1 "rgb") 1 1))`),
    /Unknown shader/)
  assert.equal((await run('')).relief,84)
})
test('repeated edits keep compiling in the same heap', async () => {
  for (let i=0; i<30; i++)
    assert.equal((await run('(defun tide () '+i+')')).tide,i)
})
test('ordinary errors are rejections and keep the same heap', async () => {
  await run('(defun retained () 43)')
  for (const [source, expected] of [
    ['12345 ))) (defun tide () 7)', /parentheses/],
    ['(missing-top)', /MISSING-TOP/],
    ['(defun terrain () (riddge "x"))', /RIDDGE/],
    ['(defun terrain () (wave "x" 6))', /ARGUMENT-COUNT/],
    ['(defun terrain () nil)', /Wrong type/],
    ["(defun terrain () '(1 2))", /Wrong type/],
    ['(defun terrain () 10001)', /10000/],
    ['(defun terrain () (- 0 1))', /10000/]
  ]) {
    await assert.rejects(run(source), expected)
    assert.ok(reply.rejected && reply.rejected.length <= 512)
  }
  assert.equal((await run("(defun tide () (+ (retained) (length '(1 2))))")).tide,45)
})

test('kernel rules recompile with independent type and cost checks', async () => {
  const updated = await run('(defkernel weather (mul "water" 2))')
  assert.equal(updated.kernel.length,4)
  assert.equal(updated.kernel[0],'return (water * 2.0);')
  await assert.rejects(run('(defkernel weather (rgb 1 0 0))'),/Kernel/)
  await assert.rejects(run('(defun terrain () "water")'),/Unknown shader/)
  await assert.rejects(run('(defkernel weather (add (add (ridge 1) (ridge 2)) (add (ridge 3) (ridge 4))))'),/complex/)
})

test('3D scene geometry is typed, scoped and bounded', async () => {
  const world = await run('(defscene scene (p) (sphere (translate p (vec3 1 2 3)) 4))')
  assert.equal(world.scene[0],'return sdSphere(movePoint(p, vec3f(1.0, 2.0, 3.0)), 4.0);')
  await assert.rejects(run('(defscene scene (p) (sphere (rgb 1 0 0) 4))'), /Scene/)
  await assert.rejects(run('(defun terrain () "p")'), /Wrong type/)
  await assert.rejects(run('(defun compile-scene () (vector (vector "unsafe") 0 0 0))'), /Unknown shader/)
})

test('materials use world coordinates without leaking them into the sky', async () => {
  const result = await run('(defun material (p) (rgb (coord-x p) (coord-y p) (coord-z p)))')
  assert.equal(result.scene[1], 'return vec3(coordX(p), coordY(p), coordZ(p));')
  await assert.rejects(run('(defun sky () (rgb (coord-y "p") 1 0))'), /Unknown shader/)
})

test('the shipped Obsidian source compiles through both Wisp instances', async () => {
  const world = await run(read('worlds/obsidian.wisp'))
  assert.equal(world.scene[0],'return smoothMin(sdVault(p, 4.0, t), sdDrips(p, 4.0, t), safeDiv(3.0, 5.0));')
})

test('unified controls are strictly bounded uniforms even with an edited compiler', async () => {
  assert.deepEqual((await run('')).environment,[1,0,0,0])
  assert.deepEqual((await run(read('worlds/obsidian.wisp'))).environment,[0,1,1,1])
  assert.deepEqual((await run('(defun metalness () 37)')).environment,[1,.37,0,0])
  for (const [override, err] of [
    ['(defun ground-enabled () 2)', /Control environment/],
    ['(defun metalness () 101)', /Control environment/],
    ['(defun sky-haze () 101)', /Control environment/],
    ['(defun impact-rings () 101)', /Control environment/],
    ['(defun sky-mood () 99)', /Control atmosphere/],
    ['(defun audio-root () 200)', /Control audio/],
    ['(defun compile-controls () (vector (vector 0 0 0)))', /Expected five control vectors/],
    ['(defun compile-controls () (vector (vector 0 "t" 0 0) (vector 0 0 0 0 0 0) (vector 0 0 0 0 0 100) (vector 0 1 0 0) (vector 38 0 0 0)))', /Control environment/]
  ]) {
    await assert.rejects(run(override), err)
  }
})

test('rational folding, transform fusion, DAG CSE, controls, and all 6 showcase worlds compile cleanly', async () => {
  const folded = await run('(defun terrain () (add (div 1 4) (div 1 4)))')
  assert.equal(folded.terrain, 'return safeDiv(1.0, 2.0);')
  const fused = await run('(defscene scene (p) (sphere (translate (translate p (vec3 1 2 3)) (vec3 4 5 6)) 2))')
  assert.equal(fused.scene[0], 'return sdSphere(movePoint(p, vec3f(5.0, 7.0, 9.0)), 2.0);')
  // Caldera shares (let ((q (translate p (vec3 0 2 0)))) ...) into SSA local v0
  const cal = await run('')
  assert.match(cal.scene[0], /^let v0: vec3f = movePoint\(p, vec3f\(0\.0, 2\.0, 0\.0\)\); return /)
  assert.equal(cal.xray.budgets.shape.locals, 1)
  // All 6 showcase worlds compile cleanly with bounded controls & X-Ray telemetry
  for (const name of ['caldera','obsidian','aether','abyssal','heliostat','solstice']) {
    const w = await run(read('worlds/' + name + '.wisp'))
    assert.ok(w.controls && w.controls.audio.length === 4, name)
    assert.ok(w.xray && w.xray.budgets.shape.used <= w.xray.budgets.shape.limit, name)
  }
})
