import {runtime} from './runtime.js'

async function boot() {
  const module = await WebAssembly.compileStreaming(fetch('./runtime/dist/wisp.wasm'))
  const [world, backend, response] = await Promise.all([
    runtime(module,16), runtime(module,4096), fetch('./backend.wisp')
  ])
  if (!response.ok) throw Error('Could not load GPU backend')
  backend.load(await response.text())
  return files => backend.compile(world.run(files))
}

const ready = boot()
self.onmessage = async ({data}) => {
  try {
    const compile = await ready
    const result = compile(data)
    if (typeof result === 'string') self.postMessage({rejected:result})
    else {
      const [terrain, sky, relief, tide] = result
      self.postMessage({result:{terrain,sky,relief,tide}})
    }
  } catch (error) {
    self.postMessage({error: error.message.slice(0,160)})
  }
}
