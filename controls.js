// Single-source declarative manifest for Wisp World controls, validation,
// GPU uniform layout (Frame & ExtControls), Tune panel sliders, and Bake-to-Wisp.
// Parity against lisp/library.wisp, lisp/compiler.wisp, landscape.wgsl, and sim2d.wgsl
// is enforced by manifest.test.mjs.

export const CONTROL_GROUPS = [
  {
    group: 'environment',
    controls: [
      {
        id: 'ground', lisp: 'ground-enabled', label: 'Ground', min: 0, max: 1, div: 1, def: 1,
        unit: 'bool', desc: 'Toggle procedural terrain floor (0=off, 1=on)',
        gpu: {buffer: 'frame', index: 16, wgsl: 'frame.ground'}
      },
      {
        id: 'metalness', lisp: 'metalness', label: 'Metalness', min: 0, max: 100, div: 100, def: 0,
        unit: '%', desc: 'Surface metallic reflectance (0–100%)',
        gpu: {buffer: 'frame', index: 17, wgsl: 'frame.metalness'},
        sliderId: 'metal', tune: true
      },
      {
        id: 'skyHaze', lisp: 'sky-haze', label: 'Sky Haze', min: 0, max: 100, div: 100, def: 0,
        unit: '%', desc: 'Interior / atmospheric sky tint blend (0–100%)',
        gpu: {buffer: 'frame', index: 18, wgsl: 'frame.skyHaze'},
        sliderId: 'haze', tune: true
      },
      {
        id: 'impactRings', lisp: 'impact-rings', label: 'Impact Rings', min: 0, max: 100, div: 100, def: 0,
        unit: '%', desc: 'Drip impact ripple ring strength (0–100%)',
        gpu: {buffer: 'frame', index: 19, wgsl: 'frame.impactRings'}
      }
    ]
  },
  {
    group: 'material',
    controls: [
      {
        id: 'roughness', lisp: 'roughness', label: 'Roughness', min: 0, max: 100, div: 100, def: 48,
        unit: '%', desc: 'GGX microfacet roughness (0–100%)',
        gpu: {buffer: 'ext', index: 0, wgsl: 'ext.matA.x'}
      },
      {
        id: 'iridescence', lisp: 'iridescence', label: 'Iridescence', min: 0, max: 100, div: 100, def: 0,
        unit: '%', desc: 'Belcour-Barla thin-film iridescence blend (0–100%)',
        gpu: {buffer: 'ext', index: 1, wgsl: 'ext.matA.y'},
        sliderId: 'irid', tune: true
      },
      {
        id: 'filmThickness', lisp: 'film-thickness', label: 'Film Thickness', min: 0, max: 1200, div: 1000, def: 380,
        unit: 'nm', desc: 'Thin-film optical thickness (0–1200 nm)',
        gpu: {buffer: 'ext', index: 2, wgsl: 'ext.matA.z'}
      },
      {
        id: 'emission', lisp: 'emission', label: 'Emission', min: 0, max: 100, div: 100, def: 0,
        unit: '%', desc: 'Self-luminous emissive glow multiplier (0–100%)',
        gpu: {buffer: 'ext', index: 3, wgsl: 'ext.matA.w'}
      },
      {
        id: 'transmission', lisp: 'transmission', label: 'Transmission', min: 0, max: 100, div: 100, def: 0,
        unit: '%', desc: 'Snell chromatic refraction & dispersion (0–100%)',
        gpu: {buffer: 'ext', index: 4, wgsl: 'ext.matB.x'}
      },
      {
        id: 'clearcoat', lisp: 'clearcoat', label: 'Clearcoat', min: 0, max: 100, div: 100, def: 0,
        unit: '%', desc: 'Dielectric clearcoat glaze (0–100%)',
        gpu: {buffer: 'ext', index: 5, wgsl: 'ext.matB.y'}
      }
    ]
  },
  {
    group: 'atmosphere',
    controls: [
      {
        id: 'skyMood', lisp: 'sky-mood', label: 'Sky Mood', min: 0, max: 6, div: 1, def: 0,
        unit: 'preset',
        options: ['Sunset', 'Dawn', 'Storm', 'Alien', 'Aurora', 'Abyss', 'Sanctuary'],
        desc: 'Sky preset (0=Sunset, 1=Dawn, 2=Storm, 3=Alien, 4=Aurora, 5=Abyss, 6=Sanctuary)',
        gpu: {buffer: 'ext', index: 8, wgsl: 'ext.atmA.x'}
      },
      {
        id: 'fogDensity', lisp: 'fog-density', label: 'Fog', min: 0, max: 100, div: 100, def: 45,
        unit: '%', desc: 'Exponential height fog density (0–100%)',
        gpu: {buffer: 'ext', index: 9, wgsl: 'ext.atmA.y'},
        sliderId: 'fog', tune: true
      },
      {
        id: 'godRays', lisp: 'god-rays', label: 'God Rays', min: 0, max: 100, div: 100, def: 55,
        unit: '%', desc: 'Volumetric light shafts (0–100%)',
        gpu: {buffer: 'ext', index: 10, wgsl: 'ext.atmA.z'},
        sliderId: 'rays', tune: true
      },
      {
        id: 'caustics', lisp: 'caustics', label: 'Caustics', min: 0, max: 100, div: 100, def: 60,
        unit: '%', desc: 'Dual-projection water caustics (0–100%)',
        gpu: {buffer: 'ext', index: 11, wgsl: 'ext.atmA.w'}
      },
      {
        id: 'curvature', lisp: 'curvature', label: 'Curvature Nil', min: 0, max: 100, div: 100, def: 0,
        unit: '%', desc: 'Thurston Nil helical optical curvature (0–100%)',
        gpu: {buffer: 'ext', index: 12, wgsl: 'ext.atmB.x'},
        sliderId: 'curv', tune: true
      },
      {
        id: 'exposure', lisp: 'exposure', label: 'Exposure', min: 50, max: 200, div: 100, def: 100,
        unit: '%', desc: 'AgX linear exposure multiplier (50–200%)',
        gpu: {buffer: 'ext', index: 13, wgsl: 'ext.atmB.y'},
        sliderId: 'exp', tune: true
      }
    ]
  },
  {
    group: 'sim2d',
    controls: [
      {
        id: 'simMode', lisp: 'sim-mode', label: 'Sim Mode', min: 0, max: 3, div: 1, def: 0,
        unit: 'mode',
        options: ['Shallow Water', 'Gray-Scott', 'Lenia Reef', 'Erosion'],
        desc: '2D compute mode (0=Water, 1=Gray-Scott, 2=Lenia, 3=Erosion)',
        gpu: {buffer: 'ext', index: 6, wgsl: 'ext.matB.z'}
      },
      {
        id: 'simSteps', lisp: 'sim-steps', label: 'Sim Substeps', min: 1, max: 6, div: 1, def: 1,
        unit: 'steps', desc: '2D compute substeps per tick (1–6)',
        gpu: null
      },
      {
        id: 'reefRelief', lisp: 'reef-relief', label: 'Reef Relief', min: 0, max: 100, div: 100, def: 0,
        unit: '%', desc: '3D living coral / Lenia extrusion relief (0–100%)',
        gpu: {buffer: 'ext', index: 7, wgsl: 'ext.matB.w'}
      },
      {
        id: 'biolum', lisp: 'biolum', label: 'Bioluminescence', min: 0, max: 100, div: 100, def: 0,
        unit: '%', desc: 'Living bioluminescent emissive glow (0–100%)',
        gpu: {buffer: 'ext', index: 14, wgsl: 'ext.atmB.z'}
      }
    ]
  },
  {
    group: 'audio',
    controls: [
      {
        id: 'audioRoot', lisp: 'audio-root', label: 'Audio Root', min: 24, max: 72, div: 1, def: 38,
        unit: 'MIDI', desc: 'Just Intonation tonic MIDI note (24–72, 38=D2)',
        gpu: null
      },
      {
        id: 'audioScale', lisp: 'audio-scale', label: 'Audio Scale', min: 0, max: 5, div: 1, def: 0,
        unit: 'scale',
        options: ['Lydian', 'Phrygian', 'Dorian', 'Pentatonic', 'Hirajoshi', 'Harmonic'],
        desc: 'Just Intonation scale (0=Lydian .. 5=Harmonic)',
        gpu: null
      },
      {
        id: 'audioDensity', lisp: 'audio-density', label: 'Audio Density', min: 0, max: 100, div: 100, def: 45,
        unit: '%', desc: 'Chime / harp / drip activity density (0–100%)',
        gpu: null
      },
      {
        id: 'audioTimbre', lisp: 'audio-timbre', label: 'Audio Timbre', min: 0, max: 100, div: 100, def: 25,
        unit: '%', desc: 'Timbre blend from woody harp to crystalline FM (0–100%)',
        gpu: null
      }
    ]
  }
]

// Top-level world percentages compiled alongside terrain/sky in backend.wisp.
export const WORLD_SCALARS = [
  {
    id: 'relief', lisp: 'relief', label: 'Relief', min: 0, max: 200, div: 1, def: 84,
    unit: '%', desc: 'Terrain height scale (0–200%)',
    gpu: {buffer: 'frame', index: 5, wgsl: 'frame.relief'},
    sliderId: 'relief', tune: true
  },
  {
    id: 'tide', lisp: 'tide', label: 'Tide', min: 0, max: 200, div: 1, def: 35,
    unit: '%', desc: 'Water tide elevation (0–200%)',
    gpu: {buffer: 'frame', index: 6, wgsl: 'frame.tide'},
    sliderId: 'tide', tune: true
  }
]

// Flatten controls with their group name and vector slot index.
export const GROUP_CONTROLS = CONTROL_GROUPS.flatMap(({group, controls}) =>
  controls.map((c, slot) => ({...c, group, slot}))
)

export const ALL_CONTROLS = [
  ...WORLD_SCALARS.map(c => ({...c, group: 'world', slot: -1})),
  ...GROUP_CONTROLS
]

export const CONTROLS_BY_LISP = Object.fromEntries(ALL_CONTROLS.map(c => [c.lisp, c]))
export const CONTROLS_BY_ID = Object.fromEntries(ALL_CONTROLS.map(c => [c.id, c]))

// Sliders surfaced in the Tune tab (preserving the original 9 slider IDs in order).
export const TUNE_SLIDERS = [
  CONTROLS_BY_ID.relief,
  CONTROLS_BY_ID.tide,
  CONTROLS_BY_ID.metalness,
  CONTROLS_BY_ID.iridescence,
  CONTROLS_BY_ID.skyHaze,
  CONTROLS_BY_ID.godRays,
  CONTROLS_BY_ID.fogDensity,
  CONTROLS_BY_ID.exposure,
  CONTROLS_BY_ID.curvature
]

// Fail-closed numeric uniform validation shared by worker.js.
export function validateControls(raw) {
  if (!Array.isArray(raw) || raw.length !== CONTROL_GROUPS.length)
    return 'Expected five control vectors'
  const out = {}
  for (let i = 0; i < CONTROL_GROUPS.length; i++) {
    const {group, controls} = CONTROL_GROUPS[i]
    const vec = raw[i]
    if (!Array.isArray(vec) || vec.length !== controls.length)
      return 'Invalid ' + group + ' controls'
    const scaled = []
    for (let j = 0; j < controls.length; j++) {
      const {min, max, div, lisp} = controls[j]
      const n = vec[j]
      if (!Number.isInteger(n) || n < min || n > max)
        return `Control ${group}[${j}] (${lisp}) must be an integer from ${min} to ${max}`
      scaled.push(div === 1 ? n : n / div)
    }
    out[group] = scaled
  }
  return out
}

// Read a scaled runtime value for any control (with live Tune overrides).
export function readControlValue(control, world, overrides = null) {
  if (overrides && overrides[control.id] !== undefined) return overrides[control.id]
  if (control.group === 'world') return world[control.id]
  if (control.group === 'environment') return world.environment[control.slot]
  return world.controls[control.group][control.slot]
}

// Pack frameData[16..19] and extData[0..19] directly from the manifest.
const FRAME_ENV_CONTROLS = GROUP_CONTROLS.filter(c => c.gpu?.buffer === 'frame')
const EXT_GPU_CONTROLS = GROUP_CONTROLS.filter(c => c.gpu?.buffer === 'ext')

export function packUniformControls(frameData, extData, world, overrides, {software, simTick, dtField, fieldSize}) {
  const relief = readControlValue(CONTROLS_BY_ID.relief, world, overrides)
  const tide = readControlValue(CONTROLS_BY_ID.tide, world, overrides)
  frameData[5] = relief / 100
  frameData[6] = tide / 100
  for (const c of FRAME_ENV_CONTROLS) {
    frameData[c.gpu.index] = readControlValue(c, world, overrides)
  }
  for (const c of EXT_GPU_CONTROLS) {
    extData[c.gpu.index] = readControlValue(c, world, overrides)
  }
  extData[15] = software ? 1 : 0
  extData[16] = simTick
  extData[17] = dtField
  extData[18] = fieldSize
  extData[19] = 0
}
