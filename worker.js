async function boot() {
  const module = await WebAssembly.compileStreaming(fetch('./runtime/dist/wisp.wasm'))
  const imports = {dom: {}, wasi_snapshot_preview1: {}}
  for (const {module: ns, name} of WebAssembly.Module.imports(module)) {
    imports[ns][name] = () => { throw Error('Host capability denied') }
  }
  // Acknowledge console writes in guest memory without forwarding any bytes.
  imports.wasi_snapshot_preview1.fd_pwrite = (fd, ptr, count, offset, written) => {
    const view = new DataView(api.memory.buffer)
    if (count > 64) return 28
    let bytes = 0
    for (let i=0; i<count; i++) bytes += view.getUint32(ptr+8*i+4,true)
    view.setUint32(written,bytes,true)
    return 0
  }
  const {exports: api} = await WebAssembly.instantiate(module, imports)
  const heap = api.wisp_heap_init()
  if (!heap) throw Error('Wisp initialization failed')
  const zap = api.wisp_sys_zap.value >>> 0

  function evaluate(source) {
    const bytes = new TextEncoder().encode('(with-simple-error-handler (fn () (do\n'+source+'\n)))\0')
    const ptr = api.wisp_alloc(heap, bytes.length)
    new Uint8Array(api.memory.buffer,ptr,bytes.length).set(bytes)
    const form = api.wisp_read(heap,ptr) >>> 0
    api.wisp_free_0(heap,ptr)
    if (form === zap) throw Error('Check parentheses')
    const run = api.wisp_run_init(heap,form)
    const value = api.wisp_run_eval(heap,run,8000000) >>> 0
    if (value === zap) throw Error('Wisp evaluation failed or exceeded step limit')
    return value
  }
  return files => {
    if ((api.wisp_heap_tidy(heap) >>> 0) === zap) throw Error("Wisp heap exhausted")
    let remaining = 160
    function decode(value, depth = 0) {
      if (--remaining < 0 || depth > 2) throw Error('Result too complex')
      if (value < 0x80000000) return value
      // Only Wisp byte strings and vectors can cross the boundary.
      if (value >>> 27 === 0x1a) {
        const n = api.wisp_heap_get_v08_len(heap,value) >>> 0
        if (n > 16) throw Error('Shader names must be short')
        const ptr = api.wisp_heap_get_v08_ptr(heap,value)
        return new TextDecoder().decode(new Uint8Array(api.memory.buffer,ptr,n))
      }
      if (value >>> 27 === 0x19) {
        const n = api.wisp_heap_get_v32_len(heap,value) >>> 0
        if (n > (depth === 0 ? 4 : 96)) throw Error('Vector too long')
        const ptr = api.wisp_heap_get_v32_ptr(heap,value)
        return Array.from(new Uint32Array(api.memory.buffer,ptr,n), x => decode(x,depth+1))
      }
      throw Error('Invalid Wisp result')
    }
    for (const source of files) {
      if (evaluate(source+'\n12345') !== 12345) throw Error('Check parentheses')
    }
    return decode(evaluate('(compile-world)'))
  }
}

const ready = boot()
self.onmessage = async ({data}) => {
  try {
    const run = await ready
    self.postMessage({result: run(data)})
  } catch (error) {
    self.postMessage({error: error.message.slice(0,160)})
  }
}
