// Run only in the verification process. Add a read-only observation point
// to a copy of runtime.js without exposing guest memory in the shipped API.
import assert from 'node:assert/strict'
import {readFileSync, writeFileSync} from 'node:fs'
import {module, declared, checkPolicy} from './artifact.mjs'

checkPolicy()
const [directory] = process.argv.slice(2)
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const source = read('../runtime.js').replace('return {load,run,compile,',
  'return {imports, memory: api.memory, snapshot: () => log.slice(0,used), load,run,compile,')
const {runtime} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))

function scratch(memory) {
  const ptr = memory.grow(1) * 65536
  const view = new DataView(memory.buffer, ptr)
  view.setUint32(0, ptr + 16, true)
  return {ptr, view, data: new Uint8Array(memory.buffer, ptr + 16)}
}

const probe = await runtime(module, {stringLimit: 16})
const {ptr} = scratch(probe.memory)
const names = [], returned = []
for (const {module: ns, name} of declared) {
  const id = ns + '__' + name
  names.push(id)
  try {
    const args = name === 'fd_pwrite' ? [2, ptr, 1, 0n, ptr+8] : [2, ptr, 1, ptr+8]
    probe.imports[ns][name](...args)
    returned.push(id)
  } catch (error) {
    assert.equal(error.message, 'Host capability denied')
  }
}
console.error(names.length, 'imports, returned normally:', returned)
writeFileSync(directory + '/bindings.spock', read('capabilities.spock.in')
  .replace('IMPORTS', names.join(', ')).replace('OBSERVED', returned.join(', ')))

// Replay only inputs. Derive observations from the real host callbacks.
const guest = await runtime(module, {stringLimit: 16})
const {fd_write, fd_pwrite} = guest.imports.wasi_snapshot_preview1
const {ptr: base, view, data} = scratch(guest.memory)
assert.equal(guest.snapshot().length, 0)
console.log(JSON.stringify({action:'init', state:{used:guest.snapshot().length}}))
const lines = readFileSync(directory + '/inputs', 'utf8').trim().split('\n')
// Shortest regression for keeping the prefix instead of the tail.
const sizes = [7, 511, ...lines.map(line => JSON.parse(line).args[0])]
assert.deepEqual(new Set(sizes), new Set([0,1,7,511,512,513,1024]))
let suffix = Buffer.alloc(0)
for (const [i,n] of sizes.entries()) {
  const chunk = Buffer.from(Array.from({length:n}, (_,j) => (31*i + j + (j >> 8)) % 256))
  data.set(chunk)
  view.setUint32(4, n, true)
  view.setUint32(8, 0xffffffff, true)
  const result = i % 2 ? fd_pwrite(2, base, 1, 0n, base+8) : fd_write(2, base, 1, base+8)
  assert.equal(result, 0)
  assert.equal(view.getUint32(8, true), n)
  suffix = Buffer.concat([suffix, chunk]).subarray(-512)
  const actual = Buffer.from(guest.snapshot())
  console.log(JSON.stringify({action:'append', args:[n], state:{used:actual.length}}))
  assert.deepEqual(actual, suffix, 'diagnostic suffix at step ' + (i+1))
}
