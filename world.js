import {webgpu} from './gpu.js'
import {evaluate, reset} from './live.js'

const $ = selector => document.querySelector(selector)
let canvas = $('canvas')
let gl, gpu, lastWorld
const editor = $('textarea')
const panel = $('section')
const picker = $('#file')
const obsidian = new URLSearchParams(location.search).get('world') === 'obsidian'
if (obsidian) {
  document.body.classList.add('obsidian')
  document.title = 'Obsidian · Wisp World'
  $('h1').textContent = 'Obsidian'
  canvas.setAttribute('aria-label','A cave of dripping black liquid metal')
  picker.options[0].value = 'worlds/obsidian.wisp'
  picker.options[0].textContent = 'obsidian.wisp'
  $('#switch').href = './'
  $('#switch').textContent = 'Caldera ↗'
}
const paths = ['lisp/compiler.wisp','lisp/primitives.wisp','lisp/library.wisp',picker.options[0].value]
let originals, files
const camera = {enabled:false}
const keys = new Set()
function home() {
  camera.position = obsidian ? [0,1.65,8] : [0,3.1,10]
  camera.yaw = 0
  camera.pitch = obsidian ? .035 : -.13
}
home()

function setView(enabled) {
  camera.enabled = enabled
  $('#view').hidden = !gpu
  $('#view').textContent = enabled ? '2D' : '3D'
  $('#flight').hidden = !enabled
  keys.clear()
}
$('#view').onclick = () => setView(!camera.enabled)
$('#home').onclick = home
for (const [id,key] of [['#forward','KeyW'],['#back','KeyS']]) {
  $(id).onpointerdown = e => {
    e.target.setPointerCapture(e.pointerId)
    keys.add(key)
  }
  $(id).onlostpointercapture = () => keys.delete(key)
}
addEventListener('keydown', e => {
  if (!camera.enabled || e.target.matches('textarea, select') || e.ctrlKey || e.metaKey) return
  if (e.code === 'Home') home()
  keys.add(e.code)
})
addEventListener('keyup', e => keys.delete(e.code))
addEventListener('blur', () => keys.clear())
editor.onfocus = () => keys.clear()

function fly(forward,right,up) {
  const p = camera.position
  const a = camera.yaw
  const flat = forward*Math.cos(camera.pitch)
  p[0] += Math.sin(a)*flat+Math.cos(a)*right
  p[2] += -Math.cos(a)*flat+Math.sin(a)*right
  p[1] = Math.max(.18,p[1]+up+Math.sin(camera.pitch)*forward)
}
function move(dt) {
  const axis = (a,b) => Number(keys.has(a))-Number(keys.has(b))
  const speed = dt*(keys.has('ShiftLeft') ? 10 : 3)
  fly(speed*axis('KeyW','KeyS'),speed*axis('KeyD','KeyA'),speed*axis('KeyE','KeyQ'))
}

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

function compile({terrain, sky, scene}) {
  const [SHAPE,MATERIAL,SUN_DIR,SUN_POWER] = scene
  const expressions = {SHAPE,MATERIAL,SUN_DIR,SUN_POWER,EXPRESSION:terrain,SKY_COLOR:sky}
  const fragment = template.replace(/SHAPE|MATERIAL|SUN_DIR|SUN_POWER|EXPRESSION|SKY_COLOR/g,
    key => expressions[key])
  const program = gl.createProgram()
  try {
    for (const [type, source] of [
      [gl.VERTEX_SHADER, `#version 300 es
      void main(){
        vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
        gl_Position = vec4(p,0.,1.);
      }`],
      [gl.FRAGMENT_SHADER, fragment]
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
  for (const name of ['size','t','offsetX','seed','relief','tide','eye','angles'])
    uniforms[name] = gl.getUniformLocation(program, name)
  active = {program, uniforms}
  gl.uniform1f(uniforms.relief, relief/100)
  gl.uniform1f(uniforms.tide, tide/100)
}

function fallback(reason) {
  if (gl) return
  active = false
  gpu = undefined
  setView(obsidian)
  // A canvas cannot switch context types once configured.
  const replacement = canvas.cloneNode(false)
  bindDrag(replacement)
  canvas.replaceWith(replacement)
  canvas = replacement
  gl = canvas.getContext('webgl2')
  if (!gl) throw Error('WebGPU or WebGL 2 required')
  $('#mode').textContent = obsidian ? 'WebGL · 3D' : 'WebGL · render only'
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
  const dt = Math.min(.1,(now-last)/1000)
  if (camera.enabled) move(dt)
  if (!paused) t += dt
  last = now
  if (active) {
    const cap = obsidian ? 1024 : camera.enabled ? (gpu.software ? 600 : 960) : 1400
    const scale = Math.min(devicePixelRatio, cap/innerWidth,cap/innerHeight)
    const w = Math.round(innerWidth*scale), h = Math.round(innerHeight*scale)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      gl?.viewport(0,0,w,h)
    }
    if (gpu) {
      try {
        const age = gpu.draw(w,h,t,offsetX,seed,paused,camera)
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
      if (obsidian) {
        gl.uniform3fv(u.eye,camera.position)
        gl.uniform2f(u.angles,camera.yaw,camera.pitch)
      }
      gl.drawArrays(gl.TRIANGLES,0,3)
    }
  }
  requestAnimationFrame(draw)
}

function bindDrag(surface) {
  surface.onwheel = e => {
    if (camera.enabled) fly(-Math.sign(e.deltaY)*.5,0,0)
  }
  let drag
  surface.onpointerdown = e => {
    if (drag) return
    surface.setPointerCapture(e.pointerId)
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY}
  }
  surface.onpointermove = e => {
    if (drag?.id !== e.pointerId) return
    const dx = e.clientX-drag.x, dy = e.clientY-drag.y
    drag.x = e.clientX
    drag.y = e.clientY
    if (!camera.enabled) offsetX -= dx/innerHeight
    else {
      camera.yaw += dx*.004
      camera.pitch = Math.max(-1.5,Math.min(1.5,camera.pitch-dy*.004))
    }
  }
  surface.onpointerup = surface.onpointercancel = surface.onlostpointercapture = e => {
    if (drag?.id === e.pointerId) drag = undefined
  }
}
bindDrag(canvas)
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
  template = await read('./common.glsl') + await read(obsidian ? './obsidian.glsl' : './landscape.glsl')
  if (!obsidian && navigator.gpu && !new URLSearchParams(location.search).has('webgl')) {
    try {
      gpu = await webgpu(canvas,await read('./landscape.wgsl')+'\n'+await read('./scene.wgsl'),fallback)
      setView(true)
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
