import {runtime, Rejected} from './runtime.js'

async function boot() {
  const module = await WebAssembly.compileStreaming(fetch('./runtime/dist/wisp.wasm'))
  const [world, backend, response] = await Promise.all([
    runtime(module,16), runtime(module,4096), fetch('./backend.wisp')
  ])
  if (!response.ok) throw Error('Could not load GPU backend')
  backend.load(await response.text())
  return files => {
    const render = backend.compile(world.run(files))
    if (typeof render === 'string') return render
    const kernel = backend.compile(world.kernel(),'kernel-backend')
    if (typeof kernel === 'string') return 'Kernel: ' + kernel
    const scene = backend.compile(world.scene(),'scene-backend')
    if (typeof scene === 'string') return 'Scene: ' + scene
    // Only numeric uniforms cross this boundary. Never splice settings into WGSL.
    const settings = world.environment()
    if (!Array.isArray(settings) || settings.length !== 4 ||
        !settings.every(n => Number.isInteger(n) && n >= 0 && n <= 100) ||
        settings[0] > 1) return 'Expected ground 0 or 1 and three percentages from 0 to 100'
    const [ground,...percent] = settings
    return [...render,kernel,scene,[ground,...percent.map(n => n/100)]]
  }
}

const ready = boot()
ready.then(() => self.postMessage({ready:true}), error => self.postMessage({error:error.message}))
self.onmessage = async ({data}) => {
  try {
    const compile = await ready
    const result = compile(data)
    if (typeof result === 'string') self.postMessage({rejected:result})
    else {
      const [terrain, sky, relief, tide, kernel, scene, environment] = result
      self.postMessage({result:{terrain,sky,relief,tide,kernel,scene,environment}})
    }
  } catch (error) {
    if (error instanceof Rejected) return self.postMessage({rejected:error.message})
    self.postMessage({error: error.message.slice(0,160)})
  }
}
