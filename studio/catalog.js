// World Gallery Catalog, Establishing Cameras, Curated Autopilot Tours & Live Recipes.

export const WORLDS = [
  {
    id: 'caldera',
    name: 'Caldera',
    subtitle: 'Sunset Volcanic Lake & Gate',
    file: 'worlds/caldera.wisp',
    aria: 'Animated mountain lake at sunset',
    theme: 'caldera',
    tags: ['Nishita Sky', 'Ridged Terrain', '1D+2D Ecology'],
    desc: 'Volcanic torus sanctuary over an evolving ecosystem lake with volumetric golden-hour shafts and refracted caustics.',
    home: {pos: [0, 3.1, 10], yaw: 0, pitch: -0.13},
    bookmarks: [
      {name: 'Gate', pos: [0, 3.1, 10], yaw: 0, pitch: -0.13},
      {name: 'Lake Low', pos: [3.2, 0.85, 7.6], yaw: -0.38, pitch: 0.14},
      {name: 'Summit', pos: [-5.4, 6.2, 11.2], yaw: 0.44, pitch: -0.36}
    ],
    tour: t => {
      const a = t * 0.14
      const r = 9.8 + 1.8 * Math.sin(t * 0.19)
      const x = Math.sin(a) * r, z = Math.cos(a) * r
      const y = 2.6 + 1.4 * Math.sin(t * 0.23)
      return {pos: [x, y, z], yaw: Math.atan2(-x, z), pitch: Math.atan2(1.9 - y, Math.hypot(x, z))}
    },
    svg: `<svg viewBox="0 0 160 90" aria-hidden="true"><defs><linearGradient id="g0" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#191642"/><stop offset="56%" stop-color="#f2845c"/><stop offset="100%" stop-color="#121c38"/></linearGradient></defs><rect width="160" height="90" fill="url(#g0)"/><circle cx="92" cy="40" r="14" fill="#ffe2a8" opacity=".88"/><path d="M0 54 L28 36 L58 50 L96 34 L132 48 L160 39 L160 56 L0 56Z" fill="#231630"/><circle cx="80" cy="42" r="13" fill="none" stroke="#ffbe91" stroke-width="3.2"/><circle cx="80" cy="42" r="4.5" fill="#ffd9a6"/><path d="M0 56 H160 V90 H0Z" fill="#101830" opacity=".68"/></svg>`
  },
  {
    id: 'obsidian',
    name: 'Obsidian',
    subtitle: 'Iridescent Liquid-Metal Karst Vault',
    file: 'worlds/obsidian.wisp',
    aria: 'A cave of dripping black liquid metal',
    theme: 'obsidian',
    tags: ['Thin-Film Oil', '2D Drip Waves', '3D Minnaert Audio'],
    desc: 'Fluted volcanic glass tunnel with hanging beads, real 2D shallow-water ripples, dancing ceiling caustics, and synced 3D drip audio.',
    home: {pos: [0, 1.65, 8], yaw: 0, pitch: 0.035},
    bookmarks: [
      {name: 'Vault', pos: [0, 1.65, 8], yaw: 0, pitch: 0.035},
      {name: 'Mirror Pool', pos: [0.6, 0.55, 5.2], yaw: -0.08, pitch: 0.24},
      {name: 'Deep Passage', pos: [-1.1, 1.85, -3.5], yaw: 0.14, pitch: -0.02}
    ],
    tour: t => {
      const z = 8 - ((t * 0.72) % 24)
      const x = 1.16 * Math.sin(0.36 * z)
      const dx = 1.16 * 0.36 * Math.cos(0.36 * z)
      const y = 1.45 + 0.35 * Math.sin(t * 0.42)
      return {pos: [x, y, z], yaw: Math.atan2(-dx, 1) * 0.75, pitch: 0.04 + 0.08 * Math.sin(t * 0.31)}
    },
    svg: `<svg viewBox="0 0 160 90" aria-hidden="true"><defs><radialGradient id="g1" cx="50%" cy="46%" r="58%"><stop offset="0%" stop-color="#8cd8ff"/><stop offset="32%" stop-color="#1c2754"/><stop offset="100%" stop-color="#050612"/></radialGradient></defs><rect width="160" height="90" fill="url(#g1)"/><path d="M22 0 Q80 18 138 0 L160 0 V90 H0 V0Z" fill="#080a18" opacity=".55"/><path d="M52 12 V34 M80 8 V42 M108 14 V31" stroke="#b9e2ff" stroke-width="2.4" stroke-linecap="round"/><circle cx="80" cy="48" r="2.6" fill="#d8f2ff"/><ellipse cx="80" cy="69" rx="30" ry="6" fill="none" stroke="#85d0ff" stroke-width="1.3" opacity=".8"/><ellipse cx="80" cy="69" rx="16" ry="3.2" fill="none" stroke="#b993ff" stroke-width="1.1" opacity=".8"/></svg>`
  },
  {
    id: 'aether',
    name: 'Aether',
    subtitle: 'Nested H³ Poincaré & 4D S³ Hopf',
    file: 'worlds/aether.wisp',
    aria: 'Hyperbolic Poincare cathedral enclosing a 4D Hopf fibration under aurora',
    theme: 'aether',
    tags: ['H³ {4,3,5} Lattice', '4D S³ Hopf', 'Aurora + Cosmos'],
    desc: 'Negative curvature (Poincaré hyperbolic honeycomb) enclosing positive curvature (4D braided Hopf torus) over a mirror pool under polar aurora.',
    home: {pos: [0, 2.6, 10.8], yaw: 0, pitch: 0.04},
    bookmarks: [
      {name: 'Sanctuary', pos: [0, 2.6, 10.8], yaw: 0, pitch: 0.04},
      {name: 'Inside H³', pos: [0.3, 2.6, 4.2], yaw: -0.06, pitch: 0.04},
      {name: 'Aurora Arc', pos: [-4.8, 1.1, 9.6], yaw: 0.44, pitch: 0.24}
    ],
    tour: t => {
      const a = t * 0.16
      const r = 8.4 + 2.0 * Math.sin(t * 0.21)
      const x = Math.sin(a) * r, z = Math.cos(a) * r
      const y = 2.1 + 1.1 * Math.cos(t * 0.25)
      return {pos: [x, y, z], yaw: Math.atan2(-x, z), pitch: Math.atan2(2.3 - y, Math.hypot(x, z))}
    },
    svg: `<svg viewBox="0 0 160 90" aria-hidden="true"><defs><linearGradient id="g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#050b1f"/><stop offset="48%" stop-color="#0e4a5c"/><stop offset="100%" stop-color="#291242"/></linearGradient></defs><rect width="160" height="90" fill="url(#g2)"/><path d="M0 24 Q42 8 80 22 T160 16" fill="none" stroke="#3ff7b2" stroke-width="4" opacity=".65"/><circle cx="80" cy="46" r="24" fill="none" stroke="#99b6ff" stroke-width="1.5" opacity=".7"/><circle cx="80" cy="46" r="14" fill="none" stroke="#e2a6ff" stroke-width="2.4"/><ellipse cx="80" cy="46" rx="20" ry="8" fill="none" stroke="#75f4e6" stroke-width="1.6" transform="rotate(-24 80 46)"/></svg>`
  },
  {
    id: 'abyssal',
    name: 'Abyssal',
    subtitle: 'Living Lenia & Gyroid Coral Reef',
    file: 'worlds/abyssal.wisp',
    aria: 'Bioluminescent Lenia artificial-life reef around Schoen gyroid coral arches',
    theme: 'abyssal',
    tags: ['2D Lenia ALife', 'Schoen Gyroid', 'Bioluminescence'],
    desc: 'Porous Schoen Gyroid minimal-surface coral arches colonized by a live 2D GPU Lenia artificial-life reef pulsing across volcanic ridges.',
    home: {pos: [0, 2.7, 9.4], yaw: 0, pitch: -0.10},
    bookmarks: [
      {name: 'Reef Arch', pos: [0, 2.7, 9.4], yaw: 0, pitch: -0.10},
      {name: 'Tidepool', pos: [3.4, 1.1, 6.4], yaw: -0.45, pitch: -0.18},
      {name: 'Canopy', pos: [-3.8, 5.2, 8.8], yaw: 0.36, pitch: -0.35}
    ],
    tour: t => {
      const a = t * 0.13
      const r = 8.8 + 1.5 * Math.sin(t * 0.22)
      const x = Math.sin(a) * r, z = Math.cos(a) * r
      const y = 2.4 + 1.1 * Math.sin(t * 0.18)
      return {pos: [x, y, z], yaw: Math.atan2(-x, z), pitch: Math.atan2(2.0 - y, Math.hypot(x, z))}
    },
    svg: `<svg viewBox="0 0 160 90" aria-hidden="true"><defs><linearGradient id="g3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#030a18"/><stop offset="60%" stop-color="#08283e"/><stop offset="100%" stop-color="#031322"/></linearGradient></defs><rect width="160" height="90" fill="url(#g3)"/><circle cx="80" cy="44" r="19" fill="none" stroke="#24f0dc" stroke-width="3.2" stroke-dasharray="5 3"/><circle cx="80" cy="44" r="8" fill="#a26bff" opacity=".75"/><circle cx="42" cy="64" r="7" fill="#20e8d4" opacity=".45"/><circle cx="118" cy="67" r="9" fill="#8958ff" opacity=".4"/></svg>`
  },
  {
    id: 'heliostat',
    name: 'Heliostat',
    subtitle: 'KIFS Observatory & Dispersive Crystal',
    file: 'worlds/heliostat.wisp',
    aria: 'Brutalist Menger solar observatory with refracting crystal core at dawn',
    theme: 'heliostat',
    tags: ['Menger Fractal', 'Snell Dispersion', 'Volumetric Dawn'],
    desc: 'Monumental stepped Menger sanctuary with 8-fold polar colonnade and a levitating chromatic-dispersion crystal prism over a dawn mirror flat.',
    home: {pos: [0, 2.5, 10.6], yaw: 0, pitch: -0.04},
    bookmarks: [
      {name: 'Observatory', pos: [0, 2.5, 10.6], yaw: 0, pitch: -0.04},
      {name: 'Prism Core', pos: [2.8, 2.6, 5.8], yaw: -0.42, pitch: -0.02},
      {name: 'Salt Flat', pos: [-4.6, 0.7, 9.2], yaw: 0.44, pitch: 0.18}
    ],
    tour: t => {
      const a = t * 0.12
      const r = 10.2 + 1.6 * Math.cos(t * 0.17)
      const x = Math.sin(a) * r, z = Math.cos(a) * r
      const y = 2.3 + 1.5 * Math.sin(t * 0.19)
      return {pos: [x, y, z], yaw: Math.atan2(-x, z), pitch: Math.atan2(2.4 - y, Math.hypot(x, z))}
    },
    svg: `<svg viewBox="0 0 160 90" aria-hidden="true"><defs><linearGradient id="g4" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1d3878"/><stop offset="56%" stop-color="#f5c07d"/><stop offset="100%" stop-color="#3c2f34"/></linearGradient></defs><rect width="160" height="90" fill="url(#g4)"/><polygon points="80,22 96,42 80,62 64,42" fill="#fff3d6" opacity=".88"/><rect x="52" y="34" width="10" height="28" fill="#2c2420" opacity=".8"/><rect x="98" y="34" width="10" height="28" fill="#2c2420" opacity=".8"/><ellipse cx="80" cy="43" rx="28" ry="11" fill="none" stroke="#ffe1a8" stroke-width="2.2" transform="rotate(14 80 43)"/></svg>`
  },
  {
    id: 'solstice',
    name: 'Solstice',
    subtitle: '120-Fold Geodesic & Curved Nil Space',
    file: 'worlds/solstice.wisp',
    aria: 'Icosahedral geodesic relic and KIFS spire under alien twilight with curved optics',
    theme: 'solstice',
    tags: ['120-Fold Icosa', 'Gray-Scott Coral', 'Thurston Nil'],
    desc: '120-fold icosahedral geodesic sphere and KIFS crystal spire above a Gray-Scott living caldera under alien twilight & Thurston Nil curved optics.',
    home: {pos: [0, 2.8, 9.6], yaw: 0, pitch: -0.08},
    bookmarks: [
      {name: 'Relic', pos: [0, 2.8, 9.6], yaw: 0, pitch: -0.08},
      {name: 'Horizon', pos: [4.2, 1.5, 8.0], yaw: -0.46, pitch: 0.08},
      {name: 'Zenith', pos: [0, 6.4, 8.6], yaw: 0, pitch: -0.44}
    ],
    tour: t => {
      const a = t * 0.15
      const r = 9.2 + 1.4 * Math.sin(t * 0.20)
      const x = Math.sin(a) * r, z = Math.cos(a) * r
      const y = 2.6 + 1.2 * Math.sin(t * 0.24)
      return {pos: [x, y, z], yaw: Math.atan2(-x, z), pitch: Math.atan2(2.4 - y, Math.hypot(x, z))}
    },
    svg: `<svg viewBox="0 0 160 90" aria-hidden="true"><defs><linearGradient id="g5" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#220c38"/><stop offset="52%" stop-color="#8f3272"/><stop offset="100%" stop-color="#e38d49"/></linearGradient></defs><rect width="160" height="90" fill="url(#g5)"/><polygon points="80,18 104,34 96,60 64,60 56,34" fill="none" stroke="#ffd88c" stroke-width="2.2"/><polygon points="80,26 95,46 80,58 65,46" fill="#ff9e64" opacity=".68"/><circle cx="80" cy="42" r="24" fill="none" stroke="#c39eff" stroke-width="1.2" stroke-dasharray="3 3"/></svg>`
  }
]

export const RECIPES = [
  {
    name: 'Geodesic Gyroid Orb',
    snippet: `(defscene scene (p)\n  (let ((q (translate p (vec3 0 (m 2) 0))))\n    (pipe (sphere q (m 2)) (gyroid (rotate-y q (mul "t" (rad/s (div 1 3)))) (freq 3)) (m (div 1 12)))))`
  },
  {
    name: '120-Fold Icosa Dome',
    snippet: `(defscene scene (p)\n  (capsule (icosa-fold (rotate-y (translate p (vec3 0 (m 2) 0)) (mul "t" (rad/s (div 1 4)))))\n           (vec3 0 0 (m 2)) (vec3 (m 1) (m 1) (m 2)) (m (div 1 10))))`
  },
  {
    name: '4D Hopf Fibration',
    snippet: `(defscene scene (p)\n  (hopf (translate p (vec3 0 (m 2) 0)) (m 2) "t"))`
  },
  {
    name: 'Menger Temple',
    snippet: `(defscene scene (p)\n  (menger (rotate-y (translate p (vec3 0 (m 2) 0)) (mul "t" (rad/s (div 1 6)))) (deg 15)))`
  },
  {
    name: 'Aurora Night Sky',
    snippet: `(defun sky-mood () 4)\n(defun sun-direction () (vec3 1 (sub 0 3) (sub 0 10)))`
  },
  {
    name: 'Bismuth Iridescence',
    snippet: `(defun metalness () 85)\n(defun iridescence () 95)\n(defun film-thickness () 360)`
  }
]

export function getWorld(id) {
  return WORLDS.find(w => w.id === id) || WORLDS[0]
}
