export async function runtime(module, stringLimit) {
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
  const zap = new DataView(api.memory.buffer).getUint32(api.wisp_sys_zap.value,true)

  function read(source, symbol = false) {
    const bytes = new TextEncoder().encode(symbol ? source+"\0" : '(with-simple-error-handler (fn () (do\n'+source+'\n)))\0')
    const ptr = api.wisp_alloc(heap, bytes.length)
    new Uint8Array(api.memory.buffer,ptr,bytes.length).set(bytes)
    const form = api.wisp_read(heap,ptr) >>> 0
    api.wisp_free_0(heap,ptr)
    if (form === zap) throw Error('Check parentheses')
    return form
  }

  function execute(form) {
    const run = api.wisp_run_init(heap,form)
    const value = api.wisp_run_eval(heap,run,8000000) >>> 0
    if (value === zap) throw Error('Wisp evaluation failed or exceeded step limit')
    return value
  }
  function compact() {
    if ((api.wisp_heap_tidy(heap) >>> 0) === zap) throw Error("Wisp heap exhausted")
  }

  function decodeResult(result) {
    let remaining = 160
    function decode(value, depth = 0) {
      if (--remaining < 0 || depth > 2) throw Error('Result too complex')
      if (value < 0x80000000) return value
      // Only Wisp byte strings and vectors can cross the boundary.
      if (value >>> 27 === 0x1a) {
        const n = api.wisp_heap_get_v08_len(heap,value) >>> 0
        if (n > stringLimit) throw Error('Shader names must be short')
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
    return decode(result)
  }

  // Copy data into this instance. Never parse instruction text as source.
  const nil = new DataView(api.memory.buffer).getUint32(api.wisp_sys_nil.value,true)
  const cons = (a,b) => api.wisp_cons(heap,a,b) >>> 0
  function copy(value) {
    if (Number.isInteger(value) && value >= 0 && value < 0x80000000) return value
    if (Array.isArray(value)) return value.reduceRight((rest,x) => cons(copy(x),rest),nil)
    if (typeof value !== 'string') throw Error('Invalid transfer value')
    const bytes = new TextEncoder().encode(value)
    const ptr = api.wisp_alloc(heap,bytes.length+1)
    new Uint8Array(api.memory.buffer,ptr,bytes.length).set(bytes)
    const result = api.wisp_heap_v08_new(heap,ptr,bytes.length) >>> 0
    api.wisp_free_n(heap,ptr,bytes.length+1)
    return result
  }

  function compile(values) {
    if (!Array.isArray(values) || values.length !== 4) throw Error('Expected four world values')
    compact()
    const quote = read("quote",true)
    const fn = read("backend",true)
    const args = values.reduceRight((rest,x) => cons(cons(quote,cons(copy(x),nil)),rest),nil)
    return decodeResult(execute(cons(fn,args)))
  }

  function load(source) {
    if (execute(read(source+'\n12345')) !== 12345) throw Error('Check parentheses')
  }

  function run(files) {
    compact()
    for (const source of files) load(source)
    return decodeResult(execute(read('(compile-world)')))
  }
  return {load,run,compile}
}
