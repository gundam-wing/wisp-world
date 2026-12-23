import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

const bytes = readFileSync(new URL('../runtime/dist/wisp.wasm', import.meta.url))
const module = new WebAssembly.Module(bytes)

// Review changes to the entire artifact, including import signatures and code.
const digest = 'b4c2fa66a0181d81b9aba21e67d73caac87084d7bfbe84d1265c2b39604b4586'
const imports = {
  dom: `object set get call new callFunction globalThis addWindowEventHandler
    on_keydown text prop attr close open_end open_start patch release`,
  wasi_snapshot_preview1: `args_get args_sizes_get environ_get environ_sizes_get
    clock_res_get clock_time_get fd_fdstat_get fd_filestat_get fd_filestat_set_size
    fd_filestat_set_times fd_pread fd_prestat_get fd_prestat_dir_name fd_pwrite
    fd_read fd_seek fd_write path_create_directory path_filestat_get
    path_filestat_set_times path_link path_open path_readlink path_remove_directory
    path_rename path_symlink path_unlink_file proc_exit random_get poll_oneoff
    fd_sync fd_readdir fd_close`
}
const declared = WebAssembly.Module.imports(module)

// Compilation above validates the section framing. Walk section lengths (u32
// LEB128) because the JS reflection API omits private memories and limits.
function memorySection() {
  let pos = 8
  while (pos < bytes.length) {
    const id = bytes[pos++]
    let length = 0
    for (let shift = 0; ; shift += 7) {
      const byte = bytes[pos++]
      length += (byte & 127) * 2 ** shift
      if (byte < 128) break
    }
    if (id === 5) return bytes.subarray(pos, pos + length)
    pos += length
  }
  assert.fail('Missing memory section')
}

export function checkPolicy() {
  const expected = Object.entries(imports).flatMap(([ns, names]) =>
    names.split(/\s+/).map(name => ns + '.' + name))
  assert.deepEqual(declared.map(i => {
    assert.equal(i.kind, 'function', i.name)
    return i.module + '.' + i.name
  }).sort(), expected.sort())
  // One memory, flags 1 (unshared wasm32 with maximum), 258..1024 pages.
  assert.deepEqual(memorySection(), Buffer.from('010182028008', 'hex'))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest)
}

export {module, declared}
