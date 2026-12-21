import {Wisp, WASD} from './runtime/wisp.js'
import WASI from './runtime/wasi.js'

const module = WebAssembly.compileStreaming(fetch('./runtime/dist/wisp.wasm'))

export async function interpreter() {
  const wasi = new WASI()
  const dom = new WASD()
  const instance = await WebAssembly.instantiate(await module, {
    wasi_snapshot_preview1: wasi.exports(), dom: dom.exports()
  })
  wasi.setMemory(instance.exports.memory)
  const ctx = new Wisp(instance)
  dom.setWisp(ctx)
  return code => {
    const form = ctx.read(`(with-simple-error-handler (fn () (do ${code}\n)))`)
    if (form === ctx.sys.zap) throw Error('Check parentheses')
    const task = ctx.api.wisp_run_init(ctx.heap, form)
    const result = ctx.api.wisp_run_eval(ctx.heap, task, 8000000) >>> 0
    if (result === ctx.sys.zap) throw Error('Wisp evaluation failed')
    return dom.convertFromWisp(result)
  }
}
