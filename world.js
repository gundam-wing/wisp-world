import {webgpu} from './gpu.js'
import {evaluate, reset} from './live.js'

const $ = selector => document.querySelector(selector)
const canvas = $('canvas')
let gpu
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

function report(message) {
  panel.hidden = false
  $('output').textContent = message
}

async function connect() {
  if (!navigator.gpu) throw Error('WebGPU required. Use a WebGPU browser over HTTPS or localhost.')
  const renderer = await webgpu(canvas,template,reason => {
    if (gpu !== renderer) return
    gpu = undefined
    active = false
    $('#mode').textContent = 'Device lost'
    report('WebGPU device lost. Press Run to reconnect. ' + reason)
  })
  gpu = renderer
  setView(camera.enabled)
}

async function apply() {
  if (busy) return
  busy = true
  $('#apply').disabled = $('#restart').disabled = $('#reset').disabled = true
  $('output').textContent = 'Evaluating…'
  try {
    if (!gpu) await connect()
    const renderer = gpu
    const world = await evaluate(paths.map(path => files[path]))
    const {relief,tide} = world
    await renderer.install(world)
    if (gpu !== renderer) throw Error('WebGPU device lost. Press Run to reconnect.')
    active = true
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
    const cap = camera.enabled ? (gpu.software ? 600 : 960) : 1400
    const scale = Math.min(devicePixelRatio, cap/innerWidth,cap/innerHeight)
    const w = Math.round(innerWidth*scale), h = Math.round(innerHeight*scale)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    try {
      const age = gpu.draw(w,h,t,offsetX,seed,paused,camera)
      $('#mode').textContent = 'WebGPU · ' + age
    } catch (error) {
      active = false
      report(error.message)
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
  template = await read('./landscape.wgsl')+'\n'+await read('./scene.wgsl')
  setView(true)
  originals = Object.fromEntries(await Promise.all(paths.map(async path => [path, await read(path)])))
  files = {...originals}
  showFile()
  panel.inert = false
  apply()
  requestAnimationFrame(draw)
} catch (error) { report(error.message) }
