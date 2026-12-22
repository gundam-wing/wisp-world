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
  assert.equal(result.terrain,'(noise(x) + (safeDiv(1.0, 2.0) * noise((x * 2.0))))')
})
test('simplify nested identities in Lisp and check types before optimization', async () => {
  assert.equal((await run('(defun terrain () (mul (add "x" 0) 1))')).terrain,'x')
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
