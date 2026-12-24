// Run in a dedicated Node process. Only the browser and clock are simulated.
import assert from 'node:assert/strict'
import {evaluate, reset} from '../live.js'

const timers = new Map()
globalThis.setTimeout = (callback, ms) => {
  timers.set(callback, ms)
  return callback
}
globalThis.clearTimeout = callback => timers.delete(callback)

const workers = new Set()
let worker, request
globalThis.Worker = class {
  constructor() {
    workers.add(this)
    worker = this
  }
  postMessage(files) {
    assert.equal(files, request.files)
    assert.equal(request.sent, false)
    request.sent = true
  }
  terminate() {
    assert.ok(workers.delete(this))
  }
}

function begin() {
  assert.ok(!request)
  const current = request = {files:['a','b','c','d'], sent:false}
  evaluate(current.files).then(
    value => { current.value = value; request = undefined },
    error => { current.error = error; request = undefined }
  )
}

async function observe(action) {
  await Promise.resolve()
  const handlers = [worker?.onmessage, worker?.onerror, worker?.onmessageerror]
  assert.ok(handlers.every(fn => typeof fn === 'function') || handlers.every(fn => fn == null))
  assert.ok(timers.size <= 1)
  const [delay] = timers.values()
  if (timers.size) assert.ok(delay === 30000 || delay === 4000)
  const state = {
    workers: workers.size,
    pending: Number(!!request),
    handlers: !!worker?.onmessage,
    startup: delay === 30000,
    execution: delay === 4000,
    sent: request?.sent ?? false
  }
  console.log(JSON.stringify({action, state}))
}

function expire() {
  const [callback] = timers.keys()
  timers.delete(callback)
  callback()
}

const message = data => worker.onmessage({data})
const events = {
  cold: begin,
  reuse: begin,
  busy: () => assert.throws(() => evaluate(request.files), /already running/),
  ready: () => message({ready:true}),
  success: () => message({result:42}),
  rejection: () => message({rejected:'bad source'}),
  crash: () => worker.onerror(),
  unreadable: () => worker.onmessageerror(),
  early: () => message({result:42}),
  duplicate: () => message({ready:true}),
  timeout: expire,
  reset
}

await observe('init')
// Exercise each action from every phase where it is enabled.
for (const scenario of [
  'reset cold busy timeout',
  'cold reset',
  'cold early',
  'cold crash',
  'cold ready busy duplicate',
  'cold ready unreadable',
  'cold ready reset',
  'cold ready success reuse timeout',
  'cold ready rejection reuse success reset'
]) {
  for (const event of scenario.split(' ')) {
    const previous = request
    const priorWorker = worker
    events[event]()
    const reply = event === 'success' || event === 'rejection'
    const failure = ['crash','unreadable','early','duplicate'].includes(event)
    await observe(reply ? 'reply' : failure ? 'failure' : event)
    if (event === 'reuse' || reply) assert.equal(worker, priorWorker)
    if (event === 'success') assert.equal(previous.value, 42)
    if (event === 'rejection') assert.equal(previous.error.message, 'bad source')
    if (failure || event === 'timeout' || (event === 'reset' && previous))
      assert.match(previous.error.message, /Wisp restarted/)
  }
}
