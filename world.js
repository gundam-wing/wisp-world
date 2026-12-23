import {webgpu} from './gpu.js'
import {evaluate, reset} from './live.js'

const $ = selector => document.querySelector(selector)
let canvas = $('canvas')
let gl, gpu, lastWorld
const editor = $('textarea')
const panel = $('section')
const picker = $('#file')
const paths = ['lisp/compiler.wisp','lisp/primitives.wisp','lisp/library.wisp','worlds/caldera.wisp']
let originals, files

async function read(path) {
  const response = await fetch(path)
  if (!response.ok) throw Error('Could not load ' + path)
  return response.text()
}

function showFile() {
  editor.value = files[picker.value]
  editor.scrollTop = 0
}
editor.oninput = () => { files[picker.value] = editor.value }
picker.onchange = showFile
let active, template, busy
let t = 0, last = performance.now(), paused = false, offsetX = 0, seed = 17

function compile({terrain, sky}) {
  const program = gl.createProgram()
  try {
    for (const [type, source] of [
      [gl.VERTEX_SHADER, `#version 300 es
      void main(){
        vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
        gl_Position = vec4(p,0.,1.);
      }`],
      [gl.FRAGMENT_SHADER, template.replace('EXPRESSION', () => terrain).replace('SKY_COLOR', () => sky)]
    ]) {
      const shader = gl.createShader(type)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    return program
  } catch (error) {
    gl.deleteProgram(program)
    throw error
  }
}

function report(message) {
  panel.hidden = false
  $('output').textContent = message
}

function installGL(world) {
  const {relief,tide} = world
  const program = compile(world)
  gl.useProgram(program)
  if (active) gl.deleteProgram(active.program)
  const uniforms = {}
  for (const name of ['size','t','offsetX','seed','relief','tide'])
    uniforms[name] = gl.getUniformLocation(program, name)
  active = {program, uniforms}
  gl.uniform1f(uniforms.relief, relief/100)
  gl.uniform1f(uniforms.tide, tide/100)
}

function fallback(reason) {
  if (gl) return
  active = false
  gpu = undefined
  // A canvas cannot switch context types once configured.
  const replacement = canvas.cloneNode(false)
  replacement.onpointerdown = canvas.onpointerdown
  replacement.onpointermove = canvas.onpointermove
  canvas.replaceWith(replacement)
  canvas = replacement
  gl = canvas.getContext('webgl2')
  if (!gl) throw Error('WebGPU or WebGL 2 required')
  $('#mode').textContent = 'WebGL · render only'
  if (lastWorld) installGL(lastWorld)
  if (reason) console.warn('WebGPU unavailable',reason)
}

async function apply() {
  if (busy) return
  busy = true
  $('#apply').disabled = $('#restart').disabled = $('#reset').disabled = true
  $('output').textContent = 'Evaluating…'
  try {
    const world = await evaluate(paths.map(path => files[path]))
    const {relief,tide} = world
    if (gpu) {
      const renderer = gpu
      await renderer.install(world)
      if (gpu === renderer) active = true
      else installGL(world)
    } else {
      installGL(world)
    }
    lastWorld = world
    $('output').textContent = 'Running · relief ' + relief + ' · tide ' + tide
  } catch (error) {
    report(error.message)
  } finally {
    busy = false
    $('#apply').disabled = $('#restart').disabled = $('#reset').disabled = false
  }
}

function draw(now) {
  if (!paused) t += Math.min(.1,(now-last)/1000)
  last = now
  if (active) {
    const scale = Math.min(devicePixelRatio, 1400/innerWidth,1400/innerHeight)
    const w = Math.round(innerWidth*scale), h = Math.round(innerHeight*scale)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      gl?.viewport(0,0,w,h)
    }
    if (gpu) {
      try {
        const age = gpu.draw(w,h,t,offsetX,seed,paused)
        $('#mode').textContent = 'WebGPU · ' + age
      } catch (error) {
        fallback(error)
      }
    } else {
      const u = active.uniforms
      gl.uniform2f(u.size,w,h)
      gl.uniform1f(u.t,t)
      gl.uniform1f(u.offsetX,offsetX)
      gl.uniform1f(u.seed,seed)
      gl.drawArrays(gl.TRIANGLES,0,3)
    }
  }
  requestAnimationFrame(draw)
}

canvas.onpointerdown = e => canvas.setPointerCapture(e.pointerId)
canvas.onpointermove = e => {
  if (canvas.hasPointerCapture(e.pointerId)) offsetX -= e.movementX/innerHeight
}
$('#edit').onclick = () => panel.hidden = !panel.hidden
$('#pause').onclick = e => e.target.textContent = (paused = !paused) ? 'Resume' : 'Pause'
$('#seed').onclick = () => seed++
$('#restart').onclick = () => { reset(); apply() }
$('#reset').onclick = () => {
  reset()
  files = {...originals}
  showFile()
  apply()
}
$('#apply').onclick = apply
editor.onkeydown = e => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    apply()
  }
}
try {
  template = await read('./landscape.glsl')
  if (navigator.gpu && !new URLSearchParams(location.search).has('webgl')) {
    try {
      gpu = await webgpu(canvas,await read('./landscape.wgsl'),fallback)
    } catch (error) {
      fallback(error)
    }
  }
  if (!gpu) fallback()
  originals = Object.fromEntries(await Promise.all(paths.map(async path => [path, await read(path)])))
  files = {...originals}
  showFile()
  panel.inert = false
  apply()
  requestAnimationFrame(draw)
} catch (error) { report(error.message) }
