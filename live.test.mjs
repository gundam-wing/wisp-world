import {test} from 'node:test'
import assert from 'node:assert/strict'
import {evaluate, reset} from './live.js'

test('startup and execution have separate deadlines and clean up handlers', async t => {
  t.mock.timers.enable({apis:['setTimeout']})
  let worker
  globalThis.Worker = class {
    constructor() { worker = this }
    postMessage(files) { this.files = files }
    terminate() { this.stopped = true }
  }
  const files = ['a','b','c','d']
  const first = evaluate(files)
  assert.throws(() => evaluate(files), /already running/)
  t.mock.timers.tick(5000)
  assert.equal(worker.files,undefined)
  worker.onmessage({data:{ready:true}})
  assert.equal(worker.files,files)
  worker.onmessage({data:{result:42}})
  assert.equal(await first,42)
  assert.equal(worker.onmessage,null)
  assert.equal(worker.onerror,null)
  assert.equal(worker.onmessageerror,null)
  const failed = evaluate(files)
  worker.onmessageerror()
  await assert.rejects(failed,/Invalid worker message/)
  assert.ok(worker.stopped)
  const slow = evaluate(files)
  t.mock.timers.tick(30000)
  await assert.rejects(slow,/startup timed out/)
  const cancelled = evaluate(files)
  reset()
  await assert.rejects(cancelled,/Cancelled/)
})
