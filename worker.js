import {runtime, Rejected} from './runtime.js'
import {validateControls} from './controls.js'

const OP_TO_LISP = {
  abs: 'gpu-abs', floor: 'gpu-floor', min: 'gpu-min', max: 'gpu-max',
  length: 'gpu-length', rotateX: 'rotate-x', rotateY: 'rotate-y', rotateZ: 'rotate-z',
  smooth: 'smooth-union'
}
const UNIT_NAMES = {
  dist: 'distance (m)', angle: 'angle (rad/deg)', time: 'time (sec)',
  ratio: 'ratio (0..1)', freq: 'frequency (1/m)', rate: 'rate (rad/s)',
  count: 'count', any: 'unitless'
}

function unitLabel(u) { return UNIT_NAMES[u] || u }

function unitHint(kind, op, expected, actual) {
  if (kind === 'unit-op') {
    const pair = [expected, actual].sort().join('+')
    if (pair === 'dist+time') return ' · Hint: use (rad/m k) and (rad/s k) to combine space and time as angles, or (div "t" (sec k))'
    if (pair === 'angle+dist') return ' · Hint: use (m ...) for lengths and (rad ...)/(deg ...) for angles'
    if (op === 'mul' && expected === 'dist' && actual === 'dist') return ' · Hint: scale a length by a ratio/number, not another length'
    return ' · Hint: align both sides to the same unit or convert explicitly with (unitless ...)'
  }
  if (expected === 'angle' && actual === 'time') return ' · Hint: multiply "t" by (rad/s k) or use (rad (div "t" (sec k)))'
  if (expected === 'angle' && actual === 'dist') return ' · Hint: multiply length by (rad/m k) to get radians'
  if (expected === 'ratio' && actual === 'dist') return ' · Hint: normalize with (div d (m k)), (fract ...), or (unitless ...)'
  if (expected === 'dist' && actual === 'angle') return ' · Hint: pass a length (m ...) instead of an angle'
  if (expected === 'time') return ' · Hint: pass "t" or (sec ...)'
  if (expected === 'freq') return ' · Hint: wrap spatial frequency with (freq ...) or (rad/m ...)'
  if (expected === 'count') return ' · Hint: wrap repetition/step count with (count ...)'
  return ''
}

function inspectErrors(scope, ir, channels) {
  if (!Array.isArray(ir)) return null
  for (let i = 0; i < channels.length; i++) {
    const stream = ir[i]
    if (!Array.isArray(stream) || stream[0] !== 'err') continue
    const [, kind, rawOp, arg, expected, actual] = stream
    const channel = channels[i]
    const op = OP_TO_LISP[rawOp] || rawOp || channel
    let message, hint = ''
    if (kind === 'type') {
      message = `${scope} (${channel}): Wrong type in (${op} ...): arg ${arg} expected ${expected}, got ${actual}`
    } else if (kind === 'unit') {
      hint = unitHint(kind, op, expected, actual)
      message = `${scope} (${channel}): Unit mismatch in (${op} ...): arg ${arg} expected ${unitLabel(expected)}, got ${unitLabel(actual)}${hint}`
    } else if (kind === 'unit-op') {
      hint = unitHint(kind, op, expected, actual)
      message = `${scope} (${channel}): Unit mismatch in (${op} ...): cannot combine ${unitLabel(expected)} and ${unitLabel(actual)}${hint}`
    } else if (kind === 'arity') {
      message = `${scope} (${channel}): Wrong arity in (${op} ...): arg ${arg} expected ${expected}, got ${actual}`
    } else {
      message = `${scope} (${channel}): Wrong type — expected ${expected}, got ${actual}`
    }
    return {rejected: message, diagnostic: {scope, channel, kind, op, arg, expected, actual, hint}}
  }
  return null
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
    const worldErr = inspectErrors('World', worldIR, ['terrain', 'sky'])
    if (worldErr) return worldErr
    const renderPack = backend.compile(worldIR, 'backend')
    if (typeof renderPack === 'string') return {rejected: renderPack}
    const kernelIR = world.kernel()
    const kernelErr = inspectErrors('Kernel', kernelIR, ['weather', 'erosion', 'growth', 'adaptation'])
    if (kernelErr) return kernelErr
    const kernelPack = backend.compile(kernelIR, 'kernel-backend')
    if (typeof kernelPack === 'string') return {rejected: 'Kernel: ' + kernelPack}
    const sceneIR = world.scene()
    const sceneErr = inspectErrors('Scene', sceneIR, ['scene', 'material', 'sun-direction', 'sun-power'])
    if (sceneErr) return sceneErr
    const scenePack = backend.compile(sceneIR, 'scene-backend')
    if (typeof scenePack === 'string') return {rejected: 'Scene: ' + scenePack}
    // Fail-closed numeric uniform validation. Never splice settings into WGSL.
    const checked = validateControls(world.controls())
    if (typeof checked === 'string') return {rejected: checked}
    const {environment, material, atmosphere, sim2d, audio} = checked
    const controls = {material, atmosphere, sim2d, audio}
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
    return [...render, kernel, scene, environment, controls, xray]
  }
}

const ready = boot()
ready.then(() => self.postMessage({ready:true}), error => self.postMessage({error:error.message}))
self.onmessage = async ({data}) => {
  try {
    const compile = await ready
    const result = compile(data)
    if (result && !Array.isArray(result) && result.rejected) {
      self.postMessage(result.diagnostic ? {rejected: result.rejected, diagnostic: result.diagnostic} : {rejected: result.rejected})
    } else if (typeof result === 'string') {
      self.postMessage({rejected: result})
    } else {
      const [terrain, sky, relief, tide, kernel, scene, environment, controls, xray] = result
      self.postMessage({result:{terrain,sky,relief,tide,kernel,scene,environment,controls,xray}})
    }
  } catch (error) {
    if (error instanceof Rejected) return self.postMessage({rejected:error.message})
    self.postMessage({error: error.message.slice(0,160)})
  }
}
