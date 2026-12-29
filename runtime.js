export class Rejected extends Error {}

export async function runtime(module, limitOrOptions) {
  const opts = typeof limitOrOptions === 'number'
    ? {stringLimit: limitOrOptions, maxNodes: 160, maxDepth: 2, maxRootLen: 4, maxVecLen: 96}
    : {stringLimit: 16, maxNodes: 160, maxDepth: 2, maxRootLen: 4, maxVecLen: 96, ...limitOrOptions}
  const imports = {dom: {}, wasi_snapshot_preview1: {}}
  for (const {module: ns, name} of WebAssembly.Module.imports(module)) {
    imports[ns][name] = () => { throw Error('Host capability denied') }
  }
  // Keep only the tail. Wisp also prints successful definitions before errors.
  const log = new Uint8Array(512)
  let used = 0
  function diagnostic(fallback) {
    const text = new TextDecoder().decode(log.subarray(0,used))
    const start = text.lastIndexOf('(ERROR')
    return new Rejected(start < 0 ? fallback : text.slice(start).trim())
  }
  imports.wasi_snapshot_preview1.fd_pwrite = (fd, ptr, count, offset, written) => {
    const view = new DataView(api.memory.buffer)
    if (count > 64) return 28
    let bytes = 0
    for (let i=0; i<count; i++) {
      const base = view.getUint32(ptr+8*i,true)
      const n = view.getUint32(ptr+8*i+4,true)
      const take = Math.min(n,log.length)
      const keep = Math.min(used,log.length-take)
      log.copyWithin(0,used-keep,used)
      log.set(new Uint8Array(view.buffer,base+n-take,take),keep)
      used = keep+take
      bytes += n
    }
    view.setUint32(written,bytes,true)
    return 0
  }
  imports.wasi_snapshot_preview1.fd_write = (fd,ptr,count,written) =>
    imports.wasi_snapshot_preview1.fd_pwrite(fd,ptr,count,0,written)
  const {exports: api} = await WebAssembly.instantiate(module, imports)
  const heap = api.wisp_heap_init()
  if (!heap) throw Error('Wisp initialization failed')
  const zap = new DataView(api.memory.buffer).getUint32(api.wisp_sys_zap.value,true)

  function checked(value) {
    if ((value >>> 0) === zap) throw Error('Wisp heap exhausted')
    return value >>> 0
  }

  function withBytes(text, consume) {
    const bytes = new TextEncoder().encode(text)
    const ptr = api.wisp_alloc(heap,bytes.length+1)
    if (!ptr) throw Error('Wisp allocation failed')
    try {
      const buffer = new Uint8Array(api.memory.buffer,ptr,bytes.length+1)
      buffer.set(bytes)
      buffer[bytes.length] = 0
      return consume(ptr,bytes.length)
    } finally {
      api.wisp_free_n(heap,ptr,bytes.length+1)
    }
  }

  function symbol(name) {
    return checked(withBytes(name,ptr => api.wisp_read(heap,ptr)))
  }

  // Parse the entire buffer before constructing the handler. Source cannot
  // close the wrapper or hide trailing forms behind a successful first read.
  function read(source) {
    used = 0
    const forms = withBytes(source,ptr => api.wisp_read_many(heap,ptr)) >>> 0
    if (forms === zap) throw new Rejected('Check parentheses or reader syntax')
    const body = cons(symbol('do'),forms)
    const thunk = cons(symbol('fn'),cons(nil,cons(body,nil)))
    return cons(symbol('with-simple-error-handler'),cons(thunk,nil))
  }

  function execute(form) {
    const run = checked(api.wisp_run_init(heap,form))
    const value = api.wisp_run_eval(heap,run,8000000) >>> 0
    if (value === zap) {
      const error = diagnostic('')
      if (error.message) throw error
      throw Error('Wisp evaluation failed or exceeded step limit')
    }
    return value
  }
  function compact() {
    if ((api.wisp_heap_tidy(heap) >>> 0) === zap) throw Error("Wisp heap exhausted")
  }

  function decodeResult(result) {
    let remaining = opts.maxNodes
    function decode(value, depth = 0) {
      if (--remaining < 0 || depth > opts.maxDepth) throw new Rejected('Result too complex')
      if (value < 0x80000000) return value
      // Only Wisp byte strings and vectors can cross the boundary.
      if (value >>> 27 === 0x1a) {
        const n = api.wisp_heap_get_v08_len(heap,value) >>> 0
        if (n > opts.stringLimit) throw new Rejected('Shader names must be short')
        const ptr = api.wisp_heap_get_v08_ptr(heap,value)
        return new TextDecoder().decode(new Uint8Array(api.memory.buffer,ptr,n))
      }
      if (value >>> 27 === 0x19) {
        const n = api.wisp_heap_get_v32_len(heap,value) >>> 0
        if (n > (depth === 0 ? opts.maxRootLen : opts.maxVecLen)) throw new Rejected('Vector too long')
        const ptr = api.wisp_heap_get_v32_ptr(heap,value)
        return Array.from(new Uint32Array(api.memory.buffer,ptr,n), x => decode(x,depth+1))
      }
      throw new Rejected('Invalid Wisp result')
    }
    return decode(result)
  }

  // Copy data into this instance. Never parse instruction text as source.
  const nil = new DataView(api.memory.buffer).getUint32(api.wisp_sys_nil.value,true)
  const cons = (a,b) => checked(api.wisp_cons(heap,a,b))
  function copy(value, depth = 0) {
    if (depth > 3) throw Error('Transfer nesting too deep')
    if (Number.isInteger(value) && value >= 0 && value < 0x80000000) return value
    if (Array.isArray(value)) return value.reduceRight((rest,x) => cons(copy(x,depth+1),rest),nil)
    if (typeof value !== 'string') throw Error('Invalid transfer value')
    return checked(withBytes(value,(ptr,n) => api.wisp_heap_v08_new(heap,ptr,n)))
  }

  function compile(values, target = "backend", arity = 4) {
    if (!Array.isArray(values) || values.length !== arity) throw new Rejected('Expected four world values')
    compact()
    used = 0
    const quote = symbol('quote')
    const fn = symbol(target)
    const args = values.reduceRight((rest,x) => cons(cons(quote,cons(copy(x),nil)),rest),nil)
    return decodeResult(execute(cons(fn,args)))
  }

  function load(source) {
    compact()
    if (execute(read(source+'\n12345')) !== 12345) throw diagnostic('Wisp definition failed')
  }

  function run(files) {
    for (const source of files) load(source)
    return invoke('(compile-world)')
  }

  function invoke(entry) {
    compact()
    const result = execute(read(entry))
    if (result === nil) throw diagnostic(entry + ' returned nil')
    return decodeResult(result)
  }
  return {load,run,compile,environment:() => invoke('(compile-environment)'),controls:() => invoke('(compile-controls)'),scene:() => invoke('(compile-scene)'),kernel:() => invoke('(compile-kernel)')}
}
