import {runtime, Rejected} from './runtime.js'

const DEFAULT_CONTROLS = {
  material: [0.48, 0, 0.38, 0, 0, 0],
  atmosphere: [0, 0.45, 0.55, 0.60, 0, 1.0],
  sim2d: [0, 1, 0, 0],
  audio: [38, 0, 45, 25]
}

const CONTROL_SCHEMAS = [
  ['material', [[0,100,100],[0,100,100],[0,1200,1000],[0,100,100],[0,100,100],[0,100,100]]],
  ['atmosphere', [[0,6,1],[0,100,100],[0,100,100],[0,100,100],[0,100,100],[50,200,100]]],
  ['sim2d', [[0,3,1],[1,6,1],[0,100,100],[0,100,100]]],
  ['audio', [[24,72,1],[0,5,1],[0,100,100],[0,100,100]]]
]

function validateControls(raw) {
  if (!Array.isArray(raw) || raw.length !== 4) return 'Expected four control vectors'
  const out = {}
  for (let i = 0; i < 4; i++) {
    const [name, rules] = CONTROL_SCHEMAS[i]
    const vec = raw[i]
    if (!Array.isArray(vec) || vec.length !== rules.length) return 'Invalid ' + name + ' controls'
    const scaled = []
    for (let j = 0; j < rules.length; j++) {
      const [lo, hi, div] = rules[j]
      const n = vec[j]
      if (!Number.isInteger(n) || n < lo || n > hi)
        return 'Control ' + name + '[' + j + '] must be an integer from ' + lo + ' to ' + hi
      scaled.push(div === 1 ? n : n / div)
    }
    out[name] = scaled
  }
  return out
}

function packStats(flat, names) {
  const stats = {}
  for (let i = 0; i < names.length; i++) {
    const off = i * 4
    stats[names[i]] = {used: flat[off], limit: flat[off+1], depth: flat[off+2], locals: flat[off+3]}
  }
  return stats
}

async function boot() {
  const module = await WebAssembly.compileStreaming(fetch('./runtime/dist/wisp.wasm'))
  const [world, backend, response] = await Promise.all([
    runtime(module, {stringLimit: 24, maxNodes: 768, maxDepth: 2, maxRootLen: 8, maxVecLen: 384}),
    runtime(module, {stringLimit: 12288, maxNodes: 128, maxDepth: 2, maxRootLen: 8, maxVecLen: 32}),
    fetch('./backend.wisp')
  ])
  if (!response.ok) throw Error('Could not load GPU backend')
  backend.load(await response.text())
  return files => {
    const t0 = performance.now()
    const worldIR = world.run(files)
    const renderPack = backend.compile(worldIR, 'world-backend-v2')
    if (typeof renderPack === 'string') return renderPack
    const kernelIR = world.kernel()
    const kernelPack = backend.compile(kernelIR, 'kernel-backend-v2')
    if (typeof kernelPack === 'string') return 'Kernel: ' + kernelPack
    const sceneIR = world.scene()
    const scenePack = backend.compile(sceneIR, 'scene-backend-v2')
    if (typeof scenePack === 'string') return 'Scene: ' + scenePack
    // Only numeric uniforms cross this boundary. Never splice settings into WGSL.
    const settings = world.environment()
    if (!Array.isArray(settings) || settings.length !== 4 ||
        !settings.every(n => Number.isInteger(n) && n >= 0 && n <= 100) ||
        settings[0] > 1) return 'Expected ground 0 or 1 and three percentages from 0 to 100'
    const [ground,...percent] = settings
    let controls = DEFAULT_CONTROLS
    try {
      const raw = world.controls()
      const checked = validateControls(raw)
      if (typeof checked === 'string') return checked
      controls = checked
    } catch (error) {
      if (!(error instanceof Rejected && /COMPILE-CONTROLS/.test(error.message))) throw error
    }
    const [render, worldStats] = renderPack
    const [kernel, kernelStats] = kernelPack
    const [scene, sceneStats] = scenePack
    const compileMs = Math.round((performance.now() - t0) * 10) / 10
    const xray = {
      compileMs,
      bytecode: {
        terrain: worldIR[0], sky: worldIR[1],
        weather: kernelIR[0], erosion: kernelIR[1], growth: kernelIR[2], adaptation: kernelIR[3],
        shape: sceneIR[0], material: sceneIR[1], sunDir: sceneIR[2], sunPower: sceneIR[3]
      },
      budgets: {
        ...packStats(worldStats, ['terrain', 'sky']),
        ...packStats(kernelStats, ['weather', 'erosion', 'growth', 'adaptation']),
        ...packStats(sceneStats, ['shape', 'material', 'sunDir', 'sunPower'])
      }
    }
    return [...render, kernel, scene, [ground,...percent.map(n => n/100)], controls, xray]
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
      const [terrain, sky, relief, tide, kernel, scene, environment, controls, xray] = result
      self.postMessage({result:{terrain,sky,relief,tide,kernel,scene,environment,controls,xray}})
    }
  } catch (error) {
    if (error instanceof Rejected) return self.postMessage({rejected:error.message})
    self.postMessage({error: error.message.slice(0,160)})
  }
}
