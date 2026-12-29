import assert from 'node:assert/strict'
import {test} from 'node:test'
import {runtime} from '../runtime.js'
import {module, declared, checkPolicy} from './artifact.mjs'

test('assembled Wisp matches the reviewed imports, memory and binary', checkPolicy)

test('runtime denies non-diagnostic imports and isolates instance memories', async t => {
  checkPolicy() // Never instantiate an unreviewed artifact, even with a test filter.
  const instantiate = t.mock.method(WebAssembly, 'instantiate')
  await Promise.all([runtime(module, {stringLimit: 16}), runtime(module, {stringLimit: 4096})])
  const calls = instantiate.mock.calls
  assert.equal(calls.length, 2)
  const memories = []
  for (const call of calls) {
    const [compiled, bindings] = call.arguments
    assert.equal(compiled, module)
    for (const {module: ns, name} of declared) {
      const fn = bindings[ns][name]
      if (ns === 'wasi_snapshot_preview1' && ['fd_write','fd_pwrite'].includes(name))
        continue
      assert.throws(() => fn(), /Host capability denied/, ns + '.' + name)
    }
    memories.push((await call.result).exports.memory)
  }
  const [guest, backend] = memories
  assert.notEqual(guest.buffer, backend.buffer)
  const before = backend.buffer.byteLength
  const page = 65536
  guest.grow(1024 - guest.buffer.byteLength / page)
  assert.equal(guest.buffer.byteLength, 64 * 1024 ** 2)
  assert.throws(() => guest.grow(1), RangeError)
  assert.equal(backend.buffer.byteLength, before)
})
