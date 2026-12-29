// Compilation X-Ray Inspector: Budget SVG Gauges, Bytecode Tape, WGSL Viewer & FPS Sparkline.
import {highlightWGSL} from './highlight.js'

const CHANNELS = [
  ['shape', 'Shape SDF', r => r.scene[0]],
  ['material', 'Material', r => r.scene[1]],
  ['sunDir', 'Sun Dir', r => r.scene[2]],
  ['sunPower', 'Sun Power', r => r.scene[3]],
  ['terrain', 'Terrain', r => r.terrain],
  ['sky', 'Sky', r => r.sky],
  ['weather', 'Weather', r => r.kernel[0]],
  ['erosion', 'Erosion', r => r.kernel[1]],
  ['growth', 'Growth', r => r.kernel[2]],
  ['adaptation', 'Adapt', r => r.kernel[3]]
]

const esc = s => String(s).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))

export function createXray(container, getFullWGSL) {
  let activeChan = 'shape'
  let lastWorld = null
  const frameMs = new Float32Array(48)
  let framePtr = 0, frameSamples = 0

  function render() {
    if (!lastWorld || !lastWorld.xray) return
    const {xray} = lastWorld
    const b = xray.budgets || {}
    const selected = CHANNELS.find(c => c[0] === activeChan) || CHANNELS[0]
    const bc = xray.bytecode?.[selected[0]] || []
    const wgsl = selected[2](lastWorld) || ''
    const stat = b[selected[0]] || {used: 0, limit: 96, depth: 0, locals: 0}

    const bars = CHANNELS.map(([key, label]) => {
      const st = b[key] || {used: 0, limit: 96, depth: 0, locals: 0}
      const pct = Math.min(100, Math.round((st.used / Math.max(1, st.limit)) * 100))
      const tone = pct > 85 ? '#ff7c7c' : pct > 60 ? '#ffd17a' : '#6ef3c5'
      const sel = key === activeChan ? ' active' : ''
      return `<button type="button" class="xr-bar${sel}" data-ch="${key}">
        <span class="xr-lbl">${label}</span>
        <span class="xr-track"><span class="xr-fill" style="width:${pct}%;background:${tone}"></span></span>
        <span class="xr-num">${st.used}/${st.limit}${st.locals ? ' · ' + st.locals + 'v' : ''}</span>
      </button>`
    }).join('')

    const chips = bc.map(tok => {
      let cls = 'xr-tok'
      if (tok === 'tee' || /^v[0-7]$/.test(String(tok))) cls += ' ssa'
      else if (typeof tok === 'number') cls += ' num'
      else if (['p','x','t','water','slope','plants','trait','offspring','rain','wear'].includes(tok)) cls += ' inp'
      return `<span class="${cls}">${esc(tok)}</span>`
    }).join('')

    container.innerHTML = `
      <div class="xr-pipe">
        <span>Wisp AST</span><i>→</i><span>SSA Bytecode</span><i>→</i><span>Trusted Backend</span><i>→</i><span>WGSL</span>
        <strong class="xr-ms">${xray.compileMs}ms</strong>
      </div>
      <div class="xr-perf" id="xr-perf"></div>
      <div class="xr-bars">${bars}</div>
      <div class="xr-detail">
        <div class="xr-head">
          <strong>${selected[1]}</strong>
          <span>cost ${stat.used}/${stat.limit} · depth ${stat.depth}/16 · SSA locals ${stat.locals}/8</span>
        </div>
        <div class="xr-sub">Postfix Bytecode (${bc.length} tokens)</div>
        <div class="xr-tape">${chips || '<em>empty</em>'}</div>
        <div class="xr-sub">Verified Emitted WGSL <button type="button" class="xr-copy" id="xr-copy-wgsl">Copy full shader</button></div>
        <pre class="xr-code"><code>${highlightWGSL(wgsl)}</code></pre>
      </div>`

    container.querySelectorAll('.xr-bar').forEach(btn => {
      btn.onclick = () => { activeChan = btn.dataset.ch; render() }
    })
    const copyBtn = container.querySelector('#xr-copy-wgsl')
    if (copyBtn) {
      copyBtn.onclick = async () => {
        const full = getFullWGSL?.() || wgsl
        try { await navigator.clipboard.writeText(full); copyBtn.textContent = 'Copied!' }
        catch { copyBtn.textContent = 'Ready' }
        setTimeout(() => { if (copyBtn) copyBtn.textContent = 'Copy full shader' }, 1400)
      }
    }
    updatePerf(0, 0, 0, false, 0)
  }

  function updatePerf(dtMs, w, h, software, age, drs = 1, gpuMs = 0) {
    if (dtMs > 0) {
      frameMs[framePtr] = Math.min(2000, dtMs)
      framePtr = (framePtr + 1) % frameMs.length
      frameSamples = Math.min(frameMs.length, frameSamples + 1)
    }
    const host = container.querySelector('#xr-perf')
    if (!host) return
    let sum = 0, maxVal = 40
    for (let i = 0; i < frameMs.length; i++) {
      const v = frameMs[(framePtr + i) % frameMs.length]
      sum += v
      if (v > maxVal) maxVal = v
    }
    let pts = ''
    for (let i = 0; i < frameMs.length; i++) {
      const v = frameMs[(framePtr + i) % frameMs.length]
      const x = (i / (frameMs.length - 1)) * 120
      const y = 20 - Math.min(18, (v / maxVal) * 18)
      pts += `${x.toFixed(1)},${y.toFixed(1)} `
    }
    const avg = frameSamples > 0 ? sum / frameSamples : 16.7
    const fps = 1000 / Math.max(1, avg)
    const fpsStr = fps >= 10 ? String(Math.round(fps)) : fps.toFixed(1)
    const drsStr = drs < 0.99 ? ` (${Math.round(drs * 100)}%)` : ''
    const gpuStr = gpuMs > 0 && !software ? ` · GPU ${Math.round(gpuMs)}ms` : ''
    const genPct = Math.round(((age % 80) / 80) * 100)
    host.innerHTML = `
      <svg viewBox="0 0 120 22" width="120" height="22" aria-hidden="true">
        <polyline fill="none" stroke="currentColor" stroke-width="1.4" points="${pts}"/>
      </svg>
      <span>${fpsStr} fps (${Math.round(avg)}ms${gpuStr}) · ${w}×${h}${drsStr} · ${software ? 'SwiftShader' : 'GPU'} · gen ${genPct}%</span>`
  }

  return {
    setWorld(world) { lastWorld = world; render() },
    tick(dtMs, w, h, software, age, drs = 1, gpuMs = 0) { updatePerf(dtMs, w, h, software, age, drs, gpuMs) }
  }
}
