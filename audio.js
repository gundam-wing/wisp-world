// CSP-Clean Procedural WebAudio Engine for Wisp World.
// Zero dependencies, zero blobs, zero AudioWorklets — pure native Web Audio DSP:
// - Just Intonation PeriodicWave breathing harmonic drones (6 scales)
// - Chowning (1973) audio-rate dynamic-index FM crystalline/glass bells
// - Karplus-Strong (1983) + Thiran fractional-delay Aeolian harp strings
// - Minnaert (1933) upward-chirping bubble + Modal metallic drips synced to Obsidian's GPU pendant()
// - Paul Kellet 7-stage stereo-decorrelated pink/brown wind, surf, rain & vault air
// - Procedural early-reflection + damped diffuse stereo Convolver reverb
import {CONTROLS_BY_ID, readControlValue} from './controls.js'

const SCALES = [
  [1, 9/8, 5/4, 45/32, 3/2, 27/16, 15/8, 2],       // 0: Lydian JI (Caldera / Heliostat)
  [1, 16/15, 6/5, 4/3, 3/2, 8/5, 9/5, 2],          // 1: Phrygian Spectral (Obsidian)
  [1, 9/8, 6/5, 4/3, 3/2, 5/3, 9/5, 2],            // 2: Dorian JI (Solstice)
  [1, 9/8, 5/4, 3/2, 5/3, 2],                      // 3: Pentatonic JI
  [1, 9/8, 6/5, 3/2, 8/5, 2],                      // 4: Hirajoshi (Aether)
  [1, 9/8, 5/4, 11/8, 3/2, 13/8, 7/4, 2],          // 5: Harmonic Series (Abyssal)
]

const fract = x => x - Math.floor(x)
function hash2(px, py) {
  let qx = fract(px * 0.1031), qy = fract(py * 0.1030), qz = fract(px * 0.0973)
  const d = qx * (qy + 33.33) + qy * (qz + 33.33) + qz * (qx + 33.33)
  qx += d; qy += d; qz += d
  return fract((qx + qy) * qz)
}
const midiToHz = m => 440 * Math.pow(2, (m - 69) / 12)

function makeNoiseBuffer(ctx, kind, seconds = 6) {
  const sr = ctx.sampleRate, len = Math.floor(sr * seconds)
  const buf = ctx.createBuffer(2, len, sr)
  const fade = Math.floor(sr * 0.25)
  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch)
    let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0, brown=0, dcPrev=0, dcOut=0
    for (let i = 0; i < len + fade; i++) {
      const w = Math.random() * 2 - 1
      let v
      if (kind === 'pink') {
        b0 = 0.99886*b0 + w*0.0555179; b1 = 0.99332*b1 + w*0.0750759
        b2 = 0.96900*b2 + w*0.1538520; b3 = 0.86650*b3 + w*0.3104856
        b4 = 0.55000*b4 + w*0.5329522; b5 = -0.7616*b5 - w*0.0168980
        v = (b0+b1+b2+b3+b4+b5+b6 + w*0.5362) * 0.06
        b6 = w * 0.115926
      } else {
        brown = (brown + 0.02 * w) / 1.02
        dcOut = brown - dcPrev + 0.995 * dcOut
        dcPrev = brown
        v = dcOut * 0.85
      }
      if (i < len) out[i] = v
      else {
        const k = (i - len) / fade
        out[i - len] = out[i - len] * Math.sin(k * Math.PI * 0.5) + v * Math.cos(k * Math.PI * 0.5)
      }
    }
  }
  return buf
}

function makeReverbIR(ctx, seconds = 3.8, dark = 0.4) {
  const sr = ctx.sampleRate, len = Math.floor(sr * seconds)
  const buf = ctx.createBuffer(2, len, sr)
  const taps = [0.017, 0.029, 0.043, 0.061, 0.083]
  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch)
    for (let k = 0; k < taps.length; k++) {
      const idx = Math.floor((taps[k] + ch * 0.004) * sr)
      if (idx < len) out[idx] += (k % 2 ? -1 : 1) * 0.28 * Math.pow(0.75, k)
    }
    let lp = 0
    for (let i = 0; i < len; i++) {
      const t = i / sr
      const env = Math.exp(-t / (seconds * 0.34))
      const cut = Math.max(0.06, (1 - dark * 0.65) * Math.exp(-t * 0.65))
      const n = (Math.random() * 2 - 1) * env
      lp += cut * (n - lp)
      out[i] += lp * 0.45
    }
  }
  return buf
}

function synthKarplusStrong(ctx, freq, brightness = 0.45, rt60 = 3.2) {
  const sr = ctx.sampleRate
  const dur = Math.min(4.0, Math.max(1.4, rt60 * 0.85))
  const len = Math.floor(sr * dur)
  const buf = ctx.createBuffer(1, len, sr)
  const out = buf.getChannelData(0)
  const S = 0.28 + 0.2 * (1 - brightness)
  const L = sr / Math.max(55, Math.min(2400, freq)) - S
  const N = Math.max(2, Math.floor(L - 0.5))
  const delta = L - N
  const eta = (1 - delta) / (1 + delta)
  const rho = Math.min(0.9995, Math.pow(10, -3 / (freq * rt60)))
  const ring = new Float32Array(N)
  let lpInit = 0, mean = 0
  for (let i = 0; i < N; i++) {
    const w = Math.random() * 2 - 1
    lpInit += (0.2 + 0.65 * brightness) * (w - lpInit)
    ring[i] = lpInit
    mean += lpInit
  }
  mean /= N
  const pick = Math.max(1, Math.floor(N * 0.22))
  const exc = new Float32Array(N)
  for (let i = 0; i < N; i++) exc[i] = (ring[i] - mean) - (ring[(i - pick + N) % N] - mean)
  ring.set(exc)
  let ptr = 0, prevCur = 0, prevLp = 0, prevAp = 0
  const fadeIn = Math.floor(sr * 0.003), fadeOut = Math.floor(sr * 0.04)
  for (let i = 0; i < len; i++) {
    const cur = ring[ptr]
    const lp = rho * ((1 - S) * cur + S * prevCur)
    const ap = eta * lp + prevLp - eta * prevAp
    prevCur = cur; prevLp = lp; prevAp = ap
    ring[ptr] = ap
    ptr = (ptr + 1) % N
    let env = 1
    if (i < fadeIn) env = i / fadeIn
    else if (i > len - fadeOut) env = (len - i) / fadeOut
    out[i] = ap * env * 0.42
  }
  return buf
}

export function createAudio() {
  let ctx, on = false, activeVoices = 0
  let master, dryBus, wetSend, lowMidEQ, pauseFilter, reverb
  let droneOscs = [], droneGains = [], droneWave
  let windFilter, windGain, surfFilter, surfGain
  let config = {
    root: 38, scale: 0, density: 0.45, timbre: 0.25,
    relief: 84, tide: 35, env: [1, 0, 0, 0]
  }
  let lastT = -1, lastAge = -1, lastCam = null, nextChimeT = 1.5
  const ksCache = new Map()

  function build() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!AC) return false
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = 0.0001
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -10; comp.knee.value = 12; comp.ratio.value = 6
    comp.attack.value = 0.005; comp.release.value = 0.16
    lowMidEQ = ctx.createBiquadFilter()
    lowMidEQ.type = 'peaking'; lowMidEQ.frequency.value = 300; lowMidEQ.Q.value = 1.0; lowMidEQ.gain.value = -3
    pauseFilter = ctx.createBiquadFilter()
    pauseFilter.type = 'lowpass'; pauseFilter.frequency.value = 18000; pauseFilter.Q.value = 0.7

    dryBus = ctx.createGain(); dryBus.gain.value = 0.85
    wetSend = ctx.createGain(); wetSend.gain.value = 0.48
    const wetHPF = ctx.createBiquadFilter()
    wetHPF.type = 'highpass'; wetHPF.frequency.value = 210
    reverb = ctx.createConvolver()
    reverb.buffer = makeReverbIR(ctx, 3.8, 0.4)

    dryBus.connect(pauseFilter)
    wetSend.connect(wetHPF); wetHPF.connect(reverb); reverb.connect(pauseFilter)
    pauseFilter.connect(lowMidEQ); lowMidEQ.connect(comp); comp.connect(master); master.connect(ctx.destination)

    // Warm custom PeriodicWave harmonic drone bed (4 breathing voices)
    const real = new Float32Array([0, 0, 0, 0, 0, 0])
    const imag = new Float32Array([0, 1.0, 0.36, 0.14, 0.06, 0.022])
    droneWave = ctx.createPeriodicWave(real, imag)
    const mults = [1, 1.5, 2.0, 3.0]
    const lfoRates = [0.037, 0.053, 0.079, 0.113]
    const baseGains = [0.13, 0.085, 0.055, 0.028]
    for (let i = 0; i < 4; i++) {
      const osc = ctx.createOscillator()
      osc.setPeriodicWave(droneWave)
      osc.frequency.value = midiToHz(config.root) * mults[i]
      const g = ctx.createGain(); g.gain.value = baseGains[i]
      const lfo = ctx.createOscillator(); lfo.frequency.value = lfoRates[i]
      const lg = ctx.createGain(); lg.gain.value = baseGains[i] * 0.35
      lfo.connect(lg); lg.connect(g.gain)
      osc.connect(g); g.connect(dryBus); g.connect(wetSend)
      osc.start(); lfo.start()
      droneOscs.push({osc, mult: mults[i]})
      droneGains.push(g)
    }

    // Stereo pink wind & brown lake surf / vault air
    const pinkSrc = ctx.createBufferSource()
    pinkSrc.buffer = makeNoiseBuffer(ctx, 'pink', 6); pinkSrc.loop = true
    windFilter = ctx.createBiquadFilter()
    windFilter.type = 'bandpass'; windFilter.frequency.value = 420; windFilter.Q.value = 2.6
    windGain = ctx.createGain(); windGain.gain.value = 0.09
    pinkSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(dryBus); windGain.connect(wetSend)
    pinkSrc.start()

    const brownSrc = ctx.createBufferSource()
    brownSrc.buffer = makeNoiseBuffer(ctx, 'brown', 6); brownSrc.loop = true
    surfFilter = ctx.createBiquadFilter()
    surfFilter.type = 'lowpass'; surfFilter.frequency.value = 280; surfFilter.Q.value = 1.2
    surfGain = ctx.createGain(); surfGain.gain.value = 0.08
    brownSrc.connect(surfFilter); surfFilter.connect(surfGain); surfGain.connect(dryBus)
    brownSrc.start()

    document.addEventListener('visibilitychange', () => {
      if (!ctx || !on) return
      const now = ctx.currentTime
      master.gain.setTargetAtTime(document.hidden ? 0.0001 : 0.72, now, 0.08)
    })
    return true
  }

  function pickFreq(seedVal, octaveShift = 2) {
    const scale = SCALES[config.scale % SCALES.length]
    const deg = Math.floor(fract(seedVal) * scale.length)
    const oct = Math.pow(2, octaveShift + (fract(seedVal * 3.7) > 0.72 ? 1 : 0))
    return midiToHz(config.root) * scale[deg] * oct
  }

  function playChowningBell(freq, pan = 0, amp = 0.14, metallic = 0.5) {
    if (!ctx || !on || activeVoices >= 12) return
    activeVoices++
    const now = ctx.currentTime
    const ratio = metallic > 0.5 ? 1.41421356 : 2.0
    const fm = Math.min(freq * ratio, ctx.sampleRate * 0.35)
    const peakI = 0.8 + 2.6 * metallic
    const dur = 1.6 + 1.8 * metallic
    const car = ctx.createOscillator(), mod = ctx.createOscillator()
    const modGain = ctx.createGain(), env = ctx.createGain()
    const panner = ctx.createStereoPanner()
    car.frequency.value = freq; mod.frequency.value = fm
    modGain.gain.setValueAtTime(peakI * fm, now)
    modGain.gain.exponentialRampToValueAtTime(Math.max(0.05 * fm, 1), now + dur * 0.32)
    env.gain.setValueAtTime(0.0001, now)
    env.gain.linearRampToValueAtTime(amp, now + 0.006)
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur)
    panner.pan.value = Math.max(-0.9, Math.min(0.9, pan))
    mod.connect(modGain); modGain.connect(car.frequency)
    car.connect(env); env.connect(panner)
    panner.connect(dryBus); panner.connect(wetSend)
    car.start(now); mod.start(now)
    car.stop(now + dur + 0.05); mod.stop(now + dur + 0.05)
    car.onended = () => { activeVoices = Math.max(0, activeVoices - 1); car.disconnect(); mod.disconnect(); env.disconnect(); panner.disconnect() }
  }

  function playHarpPluck(freq, pan = 0, amp = 0.16) {
    if (!ctx || !on || activeVoices >= 12) return
    activeVoices++
    const key = Math.round(freq) + ':' + Math.round(config.timbre * 4)
    let buf = ksCache.get(key)
    if (!buf) {
      if (ksCache.size > 20) ksCache.delete(ksCache.keys().next().value)
      buf = synthKarplusStrong(ctx, freq, 0.35 + 0.45 * config.timbre, 2.8)
      ksCache.set(key, buf)
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    const g = ctx.createGain(); g.gain.value = amp
    const panner = ctx.createStereoPanner(); panner.pan.value = Math.max(-0.9, Math.min(0.9, pan))
    src.connect(g); g.connect(panner); panner.connect(dryBus); panner.connect(wetSend)
    src.start()
    src.onended = () => { activeVoices = Math.max(0, activeVoices - 1); src.disconnect(); g.disconnect(); panner.disconnect() }
  }

  function playMinnaertDrip(sx, sz, k, camera) {
    if (!ctx || !on || activeVoices >= 12) return
    const [ex, ey, ez] = camera.position
    const dx = sx - ex, dy = -ey, dz = sz - ez
    const dist = Math.hypot(dx, dy, dz)
    if (dist > 14) return
    const pan = (dx * Math.cos(camera.yaw) + dz * Math.sin(camera.yaw)) / Math.max(dist, 0.5)
    const front = (dx * Math.sin(camera.yaw) - dz * Math.cos(camera.yaw)) / Math.max(dist, 0.5)
    const atten = 1 / (1 + 0.12 * dist * dist)
    if (atten < 0.06) return

    activeVoices++
    const now = ctx.currentTime
    // Quantize bubble pitch loosely near world scale for hypnotic musical drips
    const f0 = pickFreq(k * 1.37 + 0.2, 3) * (0.94 + 0.12 * fract(k * 11.3))
    const chirp = 1.48 + 0.32 * k
    const tau = 0.042 + 0.036 * (1 - k)
    const osc = ctx.createOscillator()
    const lpf = ctx.createBiquadFilter()
    const env = ctx.createGain()
    const panner = ctx.createStereoPanner()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(f0, now)
    osc.frequency.exponentialRampToValueAtTime(Math.min(f0 * chirp, 7500), now + tau)
    lpf.type = 'lowpass'; lpf.frequency.value = 3800 + 6200 * (0.5 + 0.5 * front)
    const amp = Math.min(0.24, 0.22 * atten * (0.65 + 0.55 * k))
    env.gain.setValueAtTime(0.0001, now)
    env.gain.linearRampToValueAtTime(amp, now + 0.002)
    env.gain.exponentialRampToValueAtTime(0.0001, now + tau + 0.025)
    panner.pan.value = Math.max(-0.92, Math.min(0.92, pan))
    osc.connect(lpf); lpf.connect(env); env.connect(panner)
    panner.connect(dryBus); panner.connect(wetSend)
    osc.start(now); osc.stop(now + tau + 0.04)
    osc.onended = () => { activeVoices = Math.max(0, activeVoices - 1); osc.disconnect(); lpf.disconnect(); env.disconnect(); panner.disconnect() }

    // Metallic modal shimmer on taller obsidian drops
    if (k > 0.52 && config.env[1] > 0.4) {
      playChowningBell(f0 * 0.5, pan, amp * 0.35, config.timbre)
    }
  }

  function applyTuning() {
    if (!ctx) return
    const now = ctx.currentTime
    const rootHz = midiToHz(config.root)
    const scale = SCALES[config.scale % SCALES.length]
    const mults = [1, scale[4] || 1.5, 2, (scale[2] || 1.25) * 2]
    droneOscs.forEach((d, i) => d.osc.frequency.setTargetAtTime(rootHz * mults[i], now, 0.35))
    wetSend.gain.setTargetAtTime(0.38 + 0.38 * config.env[2] + 0.16 * config.env[1], now, 0.3)
  }

  return {
    enabled: () => on,
    toggle() {
      if (!ctx && !build()) return false
      on = !on
      const now = ctx.currentTime
      if (on) {
        if (ctx.state === 'suspended') ctx.resume()
        applyTuning()
        master.gain.setTargetAtTime(0.72, now, 0.12)
      } else {
        master.gain.setTargetAtTime(0.0001, now, 0.08)
      }
      return on
    },
    configure(world) {
      config = {
        root: world.controls ? readControlValue(CONTROLS_BY_ID.audioRoot, world) : CONTROLS_BY_ID.audioRoot.def,
        scale: world.controls ? readControlValue(CONTROLS_BY_ID.audioScale, world) : CONTROLS_BY_ID.audioScale.def,
        density: world.controls ? readControlValue(CONTROLS_BY_ID.audioDensity, world) : CONTROLS_BY_ID.audioDensity.def / 100,
        timbre: world.controls ? readControlValue(CONTROLS_BY_ID.audioTimbre, world) : CONTROLS_BY_ID.audioTimbre.def / 100,
        relief: world.relief, tide: world.tide, env: world.environment
      }
      applyTuning()
    },
    pulse(kind) {
      if (!on || !ctx) return
      const f = pickFreq(Math.random(), 2)
      if (kind === 'seed') playHarpPluck(f, (Math.random() - 0.5) * 1.2, 0.16)
      else playChowningBell(f, 0, 0.10, config.timbre)
    },
    update({t, dt, paused, seed, age, camera}) {
      if (!on || !ctx) return
      const now = ctx.currentTime
      // Smooth pause veil
      pauseFilter.frequency.setTargetAtTime(paused ? 620 : 18000, now, 0.18)
      master.gain.setTargetAtTime(paused ? 0.32 : (document.hidden ? 0.0001 : 0.72), now, 0.18)

      // Camera velocity & altitude modulation
      let speed = 0
      if (lastCam && dt > 0) {
        speed = Math.hypot(camera.position[0] - lastCam[0], camera.position[1] - lastCam[1], camera.position[2] - lastCam[2]) / Math.max(dt, 0.005)
      }
      lastCam = [...camera.position]
      const alt = Math.max(0, Math.min(1, camera.position[1] / 9))
      const vaultMode = config.env[0] < 0.5
      const windFreq = vaultMode ? (85 + 60 * alt + speed * 14) : (260 + 520 * alt + speed * 45 + 140 * Math.sin(t * 0.35))
      windFilter.frequency.setTargetAtTime(Math.min(2400, windFreq), now, 0.12)
      windGain.gain.setTargetAtTime((0.05 + 0.08 * (config.relief / 100) + Math.min(0.12, speed * 0.014)) * (vaultMode ? 0.65 : 1), now, 0.12)
      surfFilter.frequency.setTargetAtTime(160 + 380 * (1 - alt) * (config.tide / 100) + 70 * Math.sin(t * 0.6), now, 0.15)
      surfGain.gain.setTargetAtTime(0.05 + 0.09 * (1 - alt * 0.6) * (0.4 + 0.6 * config.tide / 100), now, 0.15)

      if (paused) { lastT = t; return }

      // Exact GPU-synchronized 3D Obsidian drips via pendant() replica
      if (config.env[3] > 0.05 && lastT >= 0 && t > lastT) {
        const cx0 = Math.floor(camera.position[0] / 3), cz0 = Math.floor(camera.position[2] / 3)
        let fired = 0
        for (let dz = -2; dz <= 2 && fired < 3; dz++) {
          for (let dx = -2; dx <= 2 && fired < 3; dx++) {
            const cx = cx0 + dx, cz = cz0 + dz
            const k = hash2(cx + seed, cz + seed)
            const k2 = hash2(cx + 7, cz + 7)
            const sx = 3 * (cx + 0.5) + 0.92 * (k - 0.5)
            const sz = 3 * (cz + 0.5) + 0.92 * (k2 - 0.5)
            if (Math.abs(sx - 1.16 * Math.sin(0.36 * sz)) > 4.8) continue
            const pPrev = fract(lastT * 0.36 + 7 * k)
            const pNow = fract(t * 0.36 + 7 * k)
            if (pNow < pPrev) {
              playMinnaertDrip(sx, sz, k, camera)
              fired++
            }
          }
        }
      }

      // Generative harmonic harp / FM chimes driven by density & timbre
      if (t >= nextChimeT && config.density > 0.05) {
        const interval = (1.6 + 3.6 * Math.random()) / (0.35 + 1.4 * config.density)
        nextChimeT = t + interval
        const f = pickFreq(Math.random(), 2)
        const pan = (Math.random() - 0.5) * 1.4
        if (config.timbre < 0.5) playHarpPluck(f, pan, 0.12)
        else playChowningBell(f, pan, 0.11, config.timbre)
      }

      // Evolutionary 80-step generation chime
      if (lastAge >= 0 && Math.floor(age / 80) > Math.floor(lastAge / 80)) {
        playHarpPluck(pickFreq(fract(age * 0.013), 3), 0, 0.14)
      }
      lastT = t; lastAge = age
    }
  }
}
