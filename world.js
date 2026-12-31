import {webgpu} from './gpu.js'
import {evaluate, reset} from './live.js'
import {createAudio} from './audio.js'
import {WORLDS, RECIPES, getWorld} from './studio/catalog.js'
import {bindEditorOverlay, findErrorLine} from './studio/highlight.js'
import {createXray} from './studio/xray.js'
import {encodeShareHash, decodeShareHash, triggerPngDownload} from './studio/state.js'
import {ALL_PALETTE_ITEMS, lookupSymbolMeta} from './studio/metadata.js'
import {TUNE_SLIDERS, CONTROLS_BY_ID, readControlValue} from './controls.js'

const $ = s => document.querySelector(s)
const canvas = $('canvas')
const editor = $('textarea')
const panel = $('section')
const picker = $('#file')
const gallery = $('#gallery')
const toast = $('#toast')
const modeEl = $('#mode')
const telEl = $('#telemetry')
const worldSelect = $('#worldSelect')

if (worldSelect) {
  worldSelect.innerHTML = WORLDS.map(w => `<option value="${w.id}">${w.name}</option>`).join('')
  worldSelect.onchange = () => {
    const id = worldSelect.value
    worldSelect.blur()
    switchWorldLive(id)
  }
}

let gpu, active, templates, busy, lastWorld
let t = 0, last = performance.now(), paused = false, offsetX = 0, seed = 17
let timeScale = 1, tour = false, tourTime = 0, stepPending = false
let overrides = null, overridesRev = 0, worldRev = 0, lastDrawnKey = '', lastModeText = ''
let drs = 1, drsEma = 16.6, drsLastAdjust = 0, drsLastStepUp = 0, drsClimbCooldown = 1800
let autoRunTimer = null, idleTimer = null
let currentWorld = getWorld(new URLSearchParams(location.search).get('world') || 'caldera')
let paths, originals, files
const audio = createAudio()
const xray = createXray($('#tab-xray'), () => gpu?.getAssembledWGSL())

const camera = {enabled: false, position: [0, 3.1, 10], yaw: 0, pitch: -0.13}
const keys = new Set()

function notify(msg) {
  toast.textContent = msg
  toast.classList.add('show')
  clearTimeout(notify._t)
  notify._t = setTimeout(() => toast.classList.remove('show'), 2100)
}

function applyTheme(worldMeta) {
  currentWorld = worldMeta
  const isSw = document.body.classList.contains('sw')
  document.body.className = (worldMeta.theme === 'caldera' ? '' : worldMeta.theme) + (isSw ? ' sw' : '')
  document.title = worldMeta.id === 'caldera' ? 'Wisp World · Caldera' : `${worldMeta.name} · Wisp World`
  $('h1').textContent = worldMeta.name
  $('#subtitle').textContent = worldMeta.subtitle
  canvas.setAttribute('aria-label', worldMeta.aria)
  picker.options[0].value = worldMeta.file
  picker.options[0].textContent = worldMeta.file.split('/').pop()
  paths = ['lisp/compiler.wisp', 'lisp/primitives.wisp', 'lisp/library.wisp', worldMeta.file]
  if (worldSelect) worldSelect.value = worldMeta.id
  renderBookmarks()
  renderGallery()
}

function home() {
  tour = false
  $('#tour')?.classList.remove('on')
  $('#tour')?.setAttribute('aria-pressed', 'false')
  camera.position = [...currentWorld.home.pos]
  camera.yaw = currentWorld.home.yaw
  camera.pitch = currentWorld.home.pitch
}

function renderBookmarks() {
  const host = $('#bookmarks')
  if (!host) return
  host.innerHTML = currentWorld.bookmarks.map((b, i) =>
    `<button type="button" class="bm-chip" data-bm="${i}">${b.name}</button>`
  ).join('')
  host.querySelectorAll('.bm-chip').forEach(btn => {
    btn.onclick = () => {
      const bm = currentWorld.bookmarks[Number(btn.dataset.bm)]
      tour = false
      $('#tour')?.classList.remove('on')
      camera.position = [...bm.pos]
      camera.yaw = bm.yaw
      camera.pitch = bm.pitch
    }
  })
}

function renderGallery() {
  const grid = $('#galGrid')
  if (!grid) return
  grid.innerHTML = WORLDS.map(w => `
    <button type="button" class="gal-card${w.id === currentWorld.id ? ' current' : ''}" data-world="${w.id}">
      ${w.svg}
      <div class="gal-title"><strong>${w.name}</strong><small>${w.subtitle}</small></div>
      <div class="gal-desc">${w.desc}</div>
      <div class="gal-tags">${w.tags.map(tag => `<span>${tag}</span>`).join('')}</div>
    </button>`).join('')
  grid.querySelectorAll('.gal-card').forEach(card => {
    card.onclick = () => switchWorldLive(card.dataset.world)
  })
}

function setView(enabled) {
  camera.enabled = enabled
  $('#view').hidden = !gpu
  $('#view').textContent = enabled ? '2D' : '3D'
  $('#flight').hidden = !enabled
  keys.clear()
}
$('#view').onclick = () => setView(!camera.enabled)
$('#home').onclick = home

const holdButtons = []
for (const [id, key] of [['#forward', 'KeyW'], ['#back', 'KeyS']]) {
  const btn = $(id)
  holdButtons.push(btn)
  const release = () => { keys.delete(key); btn.classList.remove('pressed') }
  btn.addEventListener('touchstart', e => e.preventDefault(), {passive: false})
  btn.oncontextmenu = e => e.preventDefault()
  btn.onselectstart = e => e.preventDefault()
  btn.onpointerdown = e => {
    e.preventDefault()
    stopTour()
    try { btn.setPointerCapture(e.pointerId) } catch {}
    keys.add(key)
    btn.classList.add('pressed')
  }
  btn.onpointerup = release
  btn.onpointercancel = release
  btn.onlostpointercapture = release
}

function stopTour() {
  if (!tour) return
  tour = false
  $('#tour')?.classList.remove('on')
  $('#tour')?.setAttribute('aria-pressed', 'false')
}

function wakeHud() {
  if (document.body.classList.contains('art-mode')) document.body.classList.remove('art-mode')
  clearTimeout(idleTimer)
  if (innerWidth >= 780 && innerHeight >= 480 && panel.hidden && gallery.hidden) {
    idleTimer = setTimeout(() => {
      if (panel.hidden && gallery.hidden && active) document.body.classList.add('art-mode')
    }, 9000)
  }
}

addEventListener('pointermove', wakeHud, {passive: true})
addEventListener('keydown', e => {
  wakeHud()
  if (e.target.matches('textarea, select, input') || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'KeyG') { gallery.hidden = !gallery.hidden; return }
  if (e.code === 'Escape') { gallery.hidden = true; panel.hidden = true; return }
  if (e.code === 'KeyH') { document.body.classList.toggle('art-mode'); return }
  if (e.code === 'KeyM') { toggleSound(); return }
  if (e.code === 'KeyT') { toggleTour(); return }
  if (e.code === 'KeyP' && e.shiftKey) { captureSnapshot(); return }
  if (!camera.enabled) return
  if (e.code === 'Home') home()
  if (['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE'].includes(e.code)) stopTour()
  keys.add(e.code)
})
addEventListener('keyup', e => keys.delete(e.code))
addEventListener('blur', () => { keys.clear(); holdButtons.forEach(b => b.classList.remove('pressed')) })
editor.onfocus = () => keys.clear()

function fly(forward, right, up) {
  const p = camera.position, a = camera.yaw
  const flat = forward * Math.cos(camera.pitch)
  p[0] += Math.sin(a) * flat + Math.cos(a) * right
  p[2] += -Math.cos(a) * flat + Math.sin(a) * right
  p[1] = Math.max(0.18, p[1] + up + Math.sin(camera.pitch) * forward)
}

function move(dt) {
  if (tour) {
    tourTime += dt
    const pose = currentWorld.tour(tourTime)
    camera.position = pose.pos
    camera.yaw = pose.yaw
    camera.pitch = pose.pitch
    return
  }
  const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b))
  const speed = dt * (keys.has('ShiftLeft') ? 10 : 3)
  fly(speed * axis('KeyW', 'KeyS'), speed * axis('KeyD', 'KeyA'), speed * axis('KeyE', 'KeyQ'))
}

async function read(path) {
  const response = await fetch(path)
  if (!response.ok) throw Error('Could not load ' + path)
  return response.text()
}

const escHtml = s => String(s).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))

function fmtArg(arg) {
  return arg.unit ? `${arg.name}: ${arg.type}<${arg.unit}>` : `${arg.name}: ${arg.type}`
}

function renderSigHint(ctx) {
  const host = $('#sigHint')
  if (!host) return
  const meta = ctx?.name ? lookupSymbolMeta(ctx.name) : null
  if (!meta) {
    host.innerHTML = '<span class="sig-idle">Cursor inside (op ...) for live signature, units &amp; cost · Alt+↑/↓ scrub numbers</span>'
    return
  }
  if (meta.kind === 'control') {
    host.innerHTML =
      `<span class="sig-name ctrl">${escHtml(meta.name)}</span>` +
      `<span class="sig-ret">() → ${meta.min}..${meta.max} ${escHtml(meta.unit)}</span>` +
      `<span class="sig-meta">default ${meta.def}</span>` +
      `<span class="sig-meta">${escHtml(meta.wgsl)}</span>` +
      `<span class="sig-desc">${escHtml(meta.desc)}</span>`
    return
  }
  const nameCls = meta.kind === 'unit' ? 'sig-name unit' : 'sig-name'
  const argsHtml = meta.args.map((arg, i) => {
    const active = ctx.argIndex === i + 1 ? ' active' : ''
    return `<span class="sig-arg${active}">${escHtml(fmtArg(arg))}</span>`
  }).join(' ')
  const retText = meta.retUnit ? `${meta.ret}<${meta.retUnit}>` : meta.ret
  const scopeTag = meta.scope === 'scene' ? '<span class="sig-meta">scene</span>' : ''
  const costTag = meta.kind === 'unit'
    ? '<span class="sig-meta">0 GPU cost</span>'
    : meta.cost > 0 ? `<span class="sig-meta">cost ${meta.cost}</span>` : '<span class="sig-meta">macro/lib</span>'
  host.innerHTML =
    `<span class="${nameCls}">(${escHtml(meta.name)}</span> ${argsHtml}<span class="${nameCls}">)</span>` +
    `<span class="sig-ret">→ ${escHtml(retText)}</span>` +
    costTag + scopeTag +
    `<span class="sig-desc">${escHtml(meta.desc)}</span>`
}

// Studio tabs & syntax highlight overlay
const overlay = bindEditorOverlay(editor, $('#codeMirror'), $('#parenBadge'), () => {
  files[picker.value] = editor.value
  scheduleAutoRun()
}, renderSigHint)

// Searchable primitive, unit, and control quick-insert palette
const PALETTE_CATS = ['All', 'Units', 'Shapes', 'Folds', 'CSG', 'Math', 'Color', 'Controls']
let activePalCat = 'All'

function renderPalette() {
  const list = $('#paletteList')
  if (!list) return
  const q = ($('#paletteSearch')?.value || '').trim().toLowerCase()
  const items = ALL_PALETTE_ITEMS.filter(it => {
    if (activePalCat !== 'All' && it.cat !== activePalCat) return false
    if (!q) return true
    return it.name.toLowerCase().includes(q) || it.desc.toLowerCase().includes(q) || it.cat.toLowerCase().includes(q)
  })
  list.innerHTML = items.length ? items.map((it, idx) => {
    const cls = it.kind === 'unit' ? 'unit' : it.kind === 'control' ? 'ctrl' : ''
    const sig = it.kind === 'control'
      ? `${it.min}..${it.max} ${it.unit} · ${it.wgsl}`
      : it.args.map(fmtArg).join(', ') + ' → ' + (it.retUnit ? `${it.ret}<${it.retUnit}>` : it.ret)
    const badge = it.kind === 'unit' ? '0 cost' : it.kind === 'control' ? `def ${it.def}` : it.cost > 0 ? `cost ${it.cost}` : 'lib'
    return `<button type="button" class="pal-item" data-pal="${idx}" title="${escHtml(it.desc)}">
      <strong class="${cls}">${escHtml(it.name)}</strong>
      <span class="pal-sig">${escHtml(sig)}</span>
      <span class="pal-cost">${escHtml(badge)}</span>
    </button>`
  }).join('') : '<span class="sig-idle" style="padding:4px 6px">No matching primitives, units, or controls</span>'
  list.querySelectorAll('.pal-item').forEach(btn => {
    btn.onclick = () => {
      const it = items[Number(btn.dataset.pal)]
      if (!it) return
      overlay.insertAtCursor(it.insert)
      notify(`Inserted ${it.name}`)
    }
  })
}

if ($('#paletteCats')) {
  $('#paletteCats').innerHTML = PALETTE_CATS.map(c =>
    `<button type="button" data-pcat="${c}" class="${c === activePalCat ? 'on' : ''}">${c}</button>`
  ).join('')
  $('#paletteCats').querySelectorAll('button').forEach(btn => {
    btn.onclick = () => {
      activePalCat = btn.dataset.pcat
      $('#paletteCats').querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn))
      renderPalette()
    }
  })
  renderPalette()
}
$('#paletteBtn')?.addEventListener('click', () => {
  const drawer = $('#paletteDrawer')
  if (!drawer) return
  drawer.hidden = !drawer.hidden
  $('#paletteBtn').classList.toggle('on', !drawer.hidden)
  if (!drawer.hidden) { renderPalette(); $('#paletteSearch')?.focus() }
})
$('#paletteSearch')?.addEventListener('input', renderPalette)

function showFile() {
  editor.value = files[picker.value]
  editor.scrollTop = 0
  overlay.clearErrorLine()
}

function scheduleAutoRun() {
  if (!$('#autoRun')?.checked) return
  clearTimeout(autoRunTimer)
  autoRunTimer = setTimeout(() => { if (!busy) apply() }, 360)
}

editor.oninput = () => {
  files[picker.value] = editor.value
  overlay.sync()
  scheduleAutoRun()
}
picker.onchange = showFile

function selectTab(name) {
  panel.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name))
  for (const tName of ['code', 'xray', 'tune']) {
    $('#tab-' + tName).hidden = tName !== name
  }
}
panel.querySelectorAll('.tab-btn').forEach(b => { b.onclick = () => selectTab(b.dataset.tab) })
$('#closeStudio').onclick = () => { panel.hidden = true }
$('#xrayBtn').onclick = () => { panel.hidden = false; selectTab('xray') }

// 1-click Lisp recipes
$('#recipes').innerHTML = RECIPES.map((r, i) =>
  `<button type="button" data-rec="${i}" title="Append recipe to world buffer">+ ${r.name}</button>`
).join('')
$('#recipes').querySelectorAll('button').forEach(btn => {
  btn.onclick = () => {
    const rec = RECIPES[Number(btn.dataset.rec)]
    picker.value = currentWorld.file
    files[currentWorld.file] = (files[currentWorld.file] || '').trimEnd() + '\n\n; Recipe: ' + rec.name + '\n' + rec.snippet + '\n'
    showFile()
    apply()
  }
})

// Tune sliders (live 60fps uniforms + Bake to Wisp, driven by controls.js manifest)
function syncSlidersFromWorld(w) {
  for (const c of TUNE_SLIDERS) {
    const raw = readControlValue(c, w)
    const v = Math.round(c.div === 1 ? raw : raw * c.div)
    $('#sl-' + c.sliderId).value = v
    $('#vl-' + c.sliderId).textContent = v + c.unit
  }
}

for (const c of TUNE_SLIDERS) {
  $('#sl-' + c.sliderId).oninput = e => {
    const v = Number(e.target.value)
    $('#vl-' + c.sliderId).textContent = v + c.unit
    overrides ??= {}
    overrides[c.id] = c.div === 1 ? v : v / c.div
    overridesRev++
  }
}

document.querySelectorAll('[data-speed]').forEach(btn => {
  btn.onclick = () => {
    timeScale = Number(btn.dataset.speed)
    document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('on', b === btn))
  }
})
$('#stepBtn').onclick = () => { stepPending = true }
$('#clearTuneBtn').onclick = () => { overrides = null; overridesRev++; if (lastWorld) syncSlidersFromWorld(lastWorld); notify('Sliders reset to Wisp values') }
$('#bakeBtn').onclick = () => {
  if (!overrides) return notify('Move a slider first to bake into Wisp')
  let src = files[currentWorld.file]
  for (const [k, v] of Object.entries(overrides)) {
    const c = CONTROLS_BY_ID[k]
    if (!c) continue
    const iv = Math.round(c.div === 1 ? v : v * c.div)
    const re = new RegExp(`\\(defun\\s+${c.lisp}\\s+\\(\\)[^\\n]*\\)`)
    const line = `(defun ${c.lisp} () ${iv})`
    src = re.test(src) ? src.replace(re, line) : src.trimEnd() + '\n' + line + '\n'
  }
  files[currentWorld.file] = src
  picker.value = currentWorld.file
  showFile()
  apply()
  notify('Baked slider values into ' + currentWorld.file)
}

function flashStudio(ok) {
  panel.classList.remove('flash-ok', 'flash-err')
  void panel.offsetWidth
  panel.classList.add(ok ? 'flash-ok' : 'flash-err')
  setTimeout(() => panel.classList.remove('flash-ok', 'flash-err'), 450)
}

function report(message, diagnostic = null) {
  panel.hidden = false
  selectTab('code')
  const out = $('output')
  out.classList.add('is-err')
  let line = findErrorLine(files?.[picker.value], diagnostic, message)
  if (!line && files && currentWorld?.file && picker.value !== currentWorld.file) {
    const worldLine = findErrorLine(files[currentWorld.file], diagnostic, message)
    if (worldLine) {
      picker.value = currentWorld.file
      editor.value = files[currentWorld.file]
      line = worldLine
    }
  }
  overlay.setErrorLine(line)
  out.textContent = line ? `Line ${line} · ${message}` : message
  flashStudio(false)
}

async function connect() {
  if (!navigator.gpu) throw Error('WebGPU required. Use a WebGPU browser over HTTPS or localhost.')
  const renderer = await webgpu(canvas, templates, reason => {
    if (gpu !== renderer) return
    gpu = undefined
    active = false
    $('#mode').textContent = 'Device lost'
    report('WebGPU device lost. Press Run to reconnect. ' + reason)
  })
  gpu = renderer
  document.body.classList.toggle('sw', Boolean(gpu.software))
  setView(camera.enabled)
}

async function apply() {
  clearTimeout(autoRunTimer)
  if (busy) return
  busy = true
  $('#apply').disabled = $('#restart').disabled = $('#reset').disabled = true
  $('output').classList.remove('is-err')
  $('output').textContent = 'Evaluating…'
  try {
    if (!gpu) await connect()
    const renderer = gpu
    const world = await evaluate(paths.map(path => files[path]))
    const {relief, tide} = world
    await renderer.install(world)
    if (gpu !== renderer) throw Error('WebGPU device lost. Press Run to reconnect.')
    active = true
    lastWorld = world
    overrides = null
    overridesRev++
    worldRev++
    lastDrawnKey = ''
    drs = 1; drsEma = 16.6; drsLastAdjust = 0; drsLastStepUp = 0; drsClimbCooldown = 1800
    syncSlidersFromWorld(world)
    audio.configure(world)
    audio.pulse('apply')
    xray.setWorld(world)
    overlay.clearErrorLine()
    $('output').classList.remove('is-err')
    $('output').textContent = 'Running · relief ' + relief + ' · tide ' + tide
    flashStudio(true)
  } catch (error) {
    report(error.message, error.diagnostic)
  } finally {
    busy = false
    $('#apply').disabled = $('#restart').disabled = $('#reset').disabled = false
  }
}

async function switchWorldLive(id) {
  const next = getWorld(id)
  gallery.hidden = true
  if (next.id === currentWorld.id && files) return
  applyTheme(next)
  home()
  reset()
  const worldSrc = await read(next.file)
  originals[next.file] = worldSrc
  files[next.file] = worldSrc
  picker.value = next.file
  showFile()
  const url = next.id === 'caldera' ? './' : '?world=' + next.id
  history.replaceState(null, '', url)
  await apply()
  notify('Loaded ' + next.name)
}

function toggleSound() {
  const on = audio.toggle()
  $('#sound').classList.toggle('on', on)
  $('#sound').setAttribute('aria-pressed', String(on))
  $('#sound').textContent = on ? 'Sound ●' : 'Sound'
  if (on && lastWorld) audio.configure(lastWorld)
  notify(on ? 'Procedural soundscape active' : 'Sound muted')
}

function toggleTour() {
  tour = !tour
  tourTime = 0
  $('#tour').classList.toggle('on', tour)
  $('#tour').setAttribute('aria-pressed', String(tour))
  notify(tour ? 'Cinematic autopilot tour active' : 'Manual flight control')
}

function captureSnapshot() {
  if (!gpu) return
  gpu.capture(url => {
    triggerPngDownload(url, currentWorld.id, seed)
    notify('Saved PNG snapshot')
  })
}

async function shareWorld() {
  const diffs = {}
  for (const p of paths) if (files[p] !== originals[p]) diffs[p] = files[p]
  const hash = await encodeShareHash({w: currentWorld.id, s: seed, d: diffs})
  const fullUrl = location.origin + location.pathname + (currentWorld.id === 'caldera' ? '' : '?world=' + currentWorld.id) + hash
  history.replaceState(null, '', fullUrl)
  try { await navigator.clipboard.writeText(fullUrl); notify('Copied shareable world URL!') }
  catch { notify('Updated URL hash for sharing') }
}

let lastTelemetry = performance.now(), lastRenderAt = performance.now()
let renderedFrames = 0, renderedMsAcc = 0, lastAge = 0
function draw(now) {
  const rawDt = now - last
  const dt = Math.min(0.1, rawDt / 1000)
  if (camera.enabled) move(dt)
  if (!paused) t += dt * timeScale
  last = now
  if (active) {
    const cap = camera.enabled ? (gpu.software ? 600 : 1080) : 1400
    const effDrs = (camera.enabled && !gpu.software) ? drs : 1
    const scale = Math.min(devicePixelRatio, cap / innerWidth, cap / innerHeight) * effDrs
    const w = Math.max(1, Math.round(innerWidth * scale))
    const h = Math.max(1, Math.round(innerHeight * scale))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    try {
      const doStep = stepPending
      stepPending = false
      const p = camera.position
      const stateKey = paused && !doStep && !gpu.hasPendingCapture()
        ? `${w}|${h}|${t}|${offsetX}|${seed}|${worldRev}|${overridesRev}|${camera.enabled}|${p[0]}|${p[1]}|${p[2]}|${camera.yaw}|${camera.pitch}`
        : ''
      const idleSkip = Boolean(stateKey && stateKey === lastDrawnKey)
      if (!idleSkip) {
        lastAge = gpu.draw(w, h, t, offsetX, seed, paused, camera, overrides, doStep)
        if (gpu.didRender()) {
          if (stateKey) lastDrawnKey = stateKey
          else lastDrawnKey = ''
          const frameInterval = Math.max(1, now - lastRenderAt)
          lastRenderAt = now
          renderedFrames++
          renderedMsAcc += frameInterval
          // Smooth Dynamic Resolution Scaling on hardware GPUs to hold 60fps
          if (!gpu.software && camera.enabled && !paused) {
            const clamped = Math.min(80, Math.max(4, frameInterval))
            drsEma = drsEma * 0.85 + clamped * 0.15
            if (drsEma > 20.5 && now - drsLastAdjust >= 700 && drs > 0.60) {
              if (now - drsLastStepUp < 2500) drsClimbCooldown = Math.min(5000, drsClimbCooldown + 1200)
              drs = Math.max(0.60, Math.round((drs - 0.05) * 100) / 100)
              drsLastAdjust = now
              drsEma = 16.6
            } else if (drs < 1.0 && drsEma < 17.4 && now - drsLastAdjust >= drsClimbCooldown) {
              drs = Math.min(1.0, Math.round((drs + 0.05) * 100) / 100)
              drsLastAdjust = now
              drsLastStepUp = now
            }
          }
        }
      }
      const modeText = 'WebGPU · ' + lastAge
      if (modeText !== lastModeText) {
        modeEl.textContent = modeText
        lastModeText = modeText
      }
      audio.update({t, dt, paused, seed, age: lastAge, camera})
      if (now - lastTelemetry >= 500) {
        if (renderedFrames > 0) {
          const avg = renderedMsAcc / renderedFrames
          const fps = 1000 / Math.max(1, avg)
          const fpsLabel = fps >= 10 ? String(Math.round(fps)) : fps.toFixed(1)
          const drsTag = effDrs < 0.99 ? ` · ${Math.round(effDrs * 100)}%` : ''
          telEl.textContent = `${fpsLabel} fps · ${Math.round(avg)}ms · ${w}×${h}${drsTag}`
          xray.tick(avg, w, h, gpu.software, lastAge, effDrs, gpu.gpuMs())
          renderedFrames = 0
          renderedMsAcc = 0
          lastTelemetry = now
        } else if (idleSkip) {
          telEl.textContent = `Paused · ${w}×${h}`
          lastTelemetry = now
        }
      }
    } catch (error) {
      active = false
      report(error.message)
    }
  }
  requestAnimationFrame(draw)
}

function bindDrag(surface) {
  surface.onwheel = e => {
    if (camera.enabled) { stopTour(); fly(-Math.sign(e.deltaY) * 0.5, 0, 0) }
  }
  let drag
  surface.onpointerdown = e => {
    if (drag) return
    surface.setPointerCapture(e.pointerId)
    drag = {id: e.pointerId, x: e.clientX, y: e.clientY}
  }
  surface.onpointermove = e => {
    if (drag?.id !== e.pointerId) return
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y
    drag.x = e.clientX; drag.y = e.clientY
    if (!camera.enabled) offsetX -= dx / innerHeight
    else {
      stopTour()
      camera.yaw += dx * 0.004
      camera.pitch = Math.max(-1.5, Math.min(1.5, camera.pitch - dy * 0.004))
    }
  }
  surface.onpointerup = surface.onpointercancel = surface.onlostpointercapture = e => {
    if (drag?.id === e.pointerId) drag = undefined
  }
}
bindDrag(canvas)

$('#edit').onclick = () => { panel.hidden = !panel.hidden; if (!panel.hidden) { selectTab('code'); overlay.sync() } }
$('#pause').onclick = e => e.target.textContent = (paused = !paused) ? 'Resume' : 'Pause'
$('#seed').onclick = () => { seed++; audio.pulse('seed') }
$('#sound').onclick = toggleSound
$('#tour').onclick = toggleTour
$('#capture').onclick = captureSnapshot
$('#share').onclick = shareWorld
$('#artBtn').onclick = () => document.body.classList.toggle('art-mode')
$('#galleryBtn').onclick = () => { gallery.hidden = false }
$('#closeGallery').onclick = () => { gallery.hidden = true }
gallery.onclick = e => { if (e.target === gallery) gallery.hidden = true }
$('#restart').onclick = () => { reset(); apply() }
$('#reset').onclick = () => {
  reset()
  files = {...originals}
  overrides = null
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
  const shared = await decodeShareHash()
  if (shared?.w) currentWorld = getWorld(shared.w)
  if (Number.isInteger(shared?.s)) seed = shared.s
  applyTheme(currentWorld)
  home()
  const [landWgsl, sceneWgsl, sim2dCode, postCode] = await Promise.all([
    read('./landscape.wgsl'), read('./scene.wgsl'), read('./sim2d.wgsl'), read('./post.wgsl')
  ])
  templates = {sceneTemplate: landWgsl + '\n' + sceneWgsl, sim2dCode, postCode}
  setView(true)
  originals = Object.fromEntries(await Promise.all(paths.map(async path => [path, await read(path)])))
  files = {...originals}
  if (shared?.d) {
    for (const [k, v] of Object.entries(shared.d)) if (k in files) files[k] = v
  }
  showFile()
  panel.inert = false
  apply()
  requestAnimationFrame(draw)
} catch (error) { report(error.message) }
