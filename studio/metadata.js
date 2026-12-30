// Single reference catalog for Studio cursor signature hints, unit badges,
// cost meters, and searchable quick-insert palette.
// Parity with lisp/primitives.wisp and backend.wisp is checked by manifest.test.mjs.
import {ALL_CONTROLS, CONTROLS_BY_LISP} from '../controls.js'

const p = (name, op, cat, scope, cost, ret, retUnit, args, desc, insert) => ({
  kind: 'prim', name, op, cat, scope, cost, ret, retUnit, args, desc, insert
})
const a = (name, type, unit = '') => ({name, type, unit})

export const PRIMITIVE_META = [
  // Scalar math & noise
  p('add', 'add', 'Math', 'any', 1, 'scalar', 'same', [a('a','scalar','q'), a('b','scalar','q')], 'Add two matching quantities', '(add 1 2)'),
  p('sub', 'sub', 'Math', 'any', 1, 'scalar', 'same', [a('a','scalar','q'), a('b','scalar','q')], 'Subtract two matching quantities', '(sub 1 0)'),
  p('mul', 'mul', 'Math', 'any', 1, 'scalar', 'dim', [a('a','scalar','q1'), a('b','scalar','q2')], 'Dimensional multiply (e.g. dist*freq or time*rate → angle)', '(mul "t" (rad/s 1))'),
  p('div', 'div', 'Math', 'any', 1, 'scalar', 'dim', [a('a','scalar','q1'), a('b','scalar','q2')], 'Safe dimensional divide (q/q → ratio, 1/dist → freq)', '(div 1 2)'),
  p('sin', 'sin', 'Math', 'any', 1, 'scalar', 'ratio', [a('a','scalar','angle')], 'Sine of an angle (radians)', '(sin (mul "t" (rad/s 1)))'),
  p('cos', 'cos', 'Math', 'any', 1, 'scalar', 'ratio', [a('a','scalar','angle')], 'Cosine of an angle (radians)', '(cos (deg 45))'),
  p('gpu-abs', 'abs', 'Math', 'any', 1, 'scalar', 'same', [a('a','scalar','q')], 'Absolute value preserving quantity', '(gpu-abs (coord-y p))'),
  p('fract', 'fract', 'Math', 'any', 1, 'scalar', 'ratio', [a('a','scalar','any')], 'Fractional part in [0, 1)', '(fract (mul (coord-y p) (freq 2)))'),
  p('gpu-floor', 'floor', 'Math', 'any', 1, 'scalar', 'same', [a('a','scalar','q')], 'Floor preserving quantity', '(gpu-floor "x")'),
  p('gpu-min', 'min', 'Math', 'any', 1, 'scalar', 'same', [a('a','scalar','q'), a('b','scalar','q')], 'Minimum of matching quantities', '(gpu-min 1 2)'),
  p('gpu-max', 'max', 'Math', 'any', 1, 'scalar', 'same', [a('a','scalar','q'), a('b','scalar','q')], 'Maximum of matching quantities', '(gpu-max 0 1)'),
  p('mix', 'mix', 'Math', 'any', 1, 'scalar', 'same', [a('a','scalar','q'), a('b','scalar','q'), a('s','scalar','ratio')], 'Linear interpolate between matching quantities', '(mix 0 1 (pct 50))'),
  p('exp', 'exp', 'Math', 'any', 2, 'scalar', 'ratio', [a('a','scalar','ratio')], 'Clamped exponential e^a', '(exp (pct 50))'),
  p('clamp', 'clamp', 'Math', 'any', 1, 'scalar', 'same', [a('x','scalar','q'), a('lo','scalar','q'), a('hi','scalar','q')], 'Clamp quantity between bounds', '(clamp "water" 0 1)'),
  p('smoothstep', 'smoothstep', 'Math', 'any', 2, 'scalar', 'ratio', [a('e0','scalar','q'), a('e1','scalar','q'), a('x','scalar','q')], 'Hermite smooth step in [0, 1]', '(smoothstep 0 1 "x")'),
  p('bell', 'bell', 'Math', 'any', 3, 'scalar', 'ratio', [a('x','scalar','q'), a('mu','scalar','q'), a('s','scalar','q')], 'Gaussian bell curve centered at mu', '(bell "x" 0 1)'),
  p('ridge', 'ridge', 'Math', 'any', 25, 'scalar', 'ratio', [a('a','scalar','dist')], 'Musgrave ridged multifractal noise (heavy)', '(ridge "x")'),
  p('noise', 'noise', 'Math', 'any', 4, 'scalar', 'ratio', [a('a','scalar','dist')], '1D value noise seeded by world seed', '(noise "x")'),

  // 2D & Color
  p('point', 'point', 'Color', 'any', 1, 'vec2', '', [a('a','scalar'), a('b','scalar')], 'Construct a 2D vector', '(point "x" 0)'),
  p('gpu-length', 'length', 'Color', 'any', 1, 'scalar', 'any', [a('p','vec2')], 'Euclidean length of a 2D vector', '(gpu-length (point "x" 1))'),
  p('dot', 'dot', 'Color', 'any', 1, 'scalar', 'any', [a('a','vec2'), a('b','vec2')], 'Dot product of two 2D vectors', '(dot (point 1 0) (point 0 1))'),
  p('rgb', 'rgb', 'Color', 'any', 1, 'color', '', [a('r','scalar','ratio'), a('g','scalar','ratio'), a('b','scalar','ratio')], 'Linear RGB color from 0..1 ratios', '(rgb (pct 80) (pct 50) (pct 30))'),
  p('blend', 'blend', 'Color', 'any', 1, 'color', '', [a('a','color'), a('b','color'), a('s','scalar','ratio')], 'Mix two RGB colors by a ratio', '(blend (rgb 0 0 1) (rgb 1 1 0) (pct 50))'),

  // 3D Coords & Noise
  p('vec3', 'vec3', 'Folds', 'scene', 1, 'vec3', '', [a('a','scalar','dist'), a('b','scalar','dist'), a('c','scalar','dist')], 'Construct a 3D world vector (metres)', '(vec3 0 (m 2) 0)'),
  p('coord-x', 'coord-x', 'Math', 'scene', 1, 'scalar', 'dist', [a('p','vec3')], 'Extract world X coordinate (distance)', '(coord-x p)'),
  p('coord-y', 'coord-y', 'Math', 'scene', 1, 'scalar', 'dist', [a('p','vec3')], 'Extract world Y coordinate (distance)', '(coord-y p)'),
  p('coord-z', 'coord-z', 'Math', 'scene', 1, 'scalar', 'dist', [a('p','vec3')], 'Extract world Z coordinate (distance)', '(coord-z p)'),
  p('gyroid-noise', 'gyroid-noise', 'Math', 'scene', 10, 'scalar', 'ratio', [a('p','vec3')], '3D gyroid fBM procedural noise', '(gyroid-noise p)'),
  p('fbm3', 'fbm3', 'Math', 'scene', 14, 'scalar', 'ratio', [a('p','vec3')], '3D rotated fBM noise', '(fbm3 p)'),
  p('voronoi3', 'voronoi3', 'Math', 'scene', 16, 'scalar', 'ratio', [a('p','vec3')], '3D Voronoi cell edge distance', '(voronoi3 p)'),

  // Domain Transforms & Folds
  p('translate', 'translate', 'Folds', 'scene', 1, 'vec3', '', [a('p','vec3'), a('v','vec3')], 'Shift sampling space by vector v (fuses nested translates)', '(translate p (vec3 0 (m 2) 0))'),
  p('rotate-x', 'rotateX', 'Folds', 'scene', 3, 'vec3', '', [a('p','vec3'), a('a','scalar','angle')], 'Rotate space around X by angle (fuses nested rotations)', '(rotate-x p (deg 45))'),
  p('rotate-y', 'rotateY', 'Folds', 'scene', 3, 'vec3', '', [a('p','vec3'), a('a','scalar','angle')], 'Rotate space around Y by angle (fuses nested rotations)', '(rotate-y p (mul "t" (rad/s (div 1 4))))'),
  p('rotate-z', 'rotateZ', 'Folds', 'scene', 3, 'vec3', '', [a('p','vec3'), a('a','scalar','angle')], 'Rotate space around Z by angle (fuses nested rotations)', '(rotate-z p (deg 30))'),
  p('twist', 'twist', 'Folds', 'scene', 4, 'vec3', '', [a('p','vec3'), a('k','scalar','freq')], 'Twist space around Y at spatial frequency k (1/m)', '(twist p (freq (div 1 4)))'),
  p('bend', 'bend', 'Folds', 'scene', 4, 'vec3', '', [a('p','vec3'), a('k','scalar','freq')], 'Bend space along X at curvature frequency k (1/m)', '(bend p (freq (div 1 5)))'),
  p('polar-repeat', 'polar-repeat', 'Folds', 'scene', 5, 'vec3', '', [a('p','vec3'), a('n','scalar','count')], 'Radial N-fold polar repetition around Y axis', '(polar-repeat p (count 8))'),
  p('repeat', 'repeat', 'Folds', 'scene', 3, 'vec3', '', [a('p','vec3'), a('s','vec3')], 'Infinite 3D tiling with cell size s (0 disables axis)', '(repeat p (vec3 (m 4) 0 (m 4)))'),
  p('mirror-fold', 'mirror-fold', 'Folds', 'scene', 2, 'vec3', '', [a('p','vec3'), a('v','vec3')], 'Octant mirror fold abs(p) - v', '(mirror-fold p (vec3 (m 1) 0 (m 1)))'),
  p('plane-fold', 'plane-fold', 'Folds', 'scene', 3, 'vec3', '', [a('p','vec3'), a('n','vec3')], 'Reflect half-space across plane normal n', '(plane-fold p (vec3 1 1 0))'),
  p('octa-fold', 'octa-fold', 'Folds', 'scene', 2, 'vec3', '', [a('p','vec3')], '48-fold octahedral kaleidoscopic symmetry', '(octa-fold p)'),
  p('icosa-fold', 'icosa-fold', 'Folds', 'scene', 7, 'vec3', '', [a('p','vec3')], '120-fold icosahedral kaleidoscopic symmetry', '(icosa-fold p)'),
  p('twist-fold', 'twist-fold', 'Folds', 'scene', 4, 'vec3', '', [a('p','vec3'), a('s','scalar','dist'), a('a','scalar','angle')], 'Z-periodic helical twist fold with pitch s and angle a', '(twist-fold p (m 3) (deg 30))'),

  // SDF Primitives, Fractals & Non-Euclidean
  p('sphere', 'sphere', 'Shapes', 'scene', 2, 'sdf', '', [a('p','vec3'), a('r','scalar','dist')], 'Exact sphere SDF of radius r (m)', '(sphere p (m 2))'),
  p('box', 'box', 'Shapes', 'scene', 3, 'sdf', '', [a('p','vec3'), a('v','vec3')], 'Exact axis-aligned box SDF with half-extents v', '(box p (vec3 (m 1) (m 2) (m 1)))'),
  p('torus', 'torus', 'Shapes', 'scene', 3, 'sdf', '', [a('p','vec3'), a('r','scalar','dist'), a('w','scalar','dist')], 'Exact torus SDF with major radius r and tube radius w', '(torus p (m 2) (m (div 2 5)))'),
  p('octahedron', 'octahedron', 'Shapes', 'scene', 3, 'sdf', '', [a('p','vec3'), a('s','scalar','dist')], 'Exact octahedron SDF of radius s', '(octahedron p (m 1))'),
  p('capsule', 'capsule', 'Shapes', 'scene', 4, 'sdf', '', [a('p','vec3'), a('a','vec3'), a('b','vec3'), a('r','scalar','dist')], 'Capsule segment from point a to b with radius r', '(capsule p (vec3 0 0 0) (vec3 0 (m 2) 0) (m (div 1 4)))'),
  p('gyroid', 'gyroid', 'Shapes', 'scene', 6, 'sdf', '', [a('p','vec3'), a('f','scalar','freq')], 'Schoen Gyroid triply-periodic minimal surface at freq f', '(gyroid p (freq 3))'),
  p('schwarz-p', 'schwarz-p', 'Shapes', 'scene', 4, 'sdf', '', [a('p','vec3'), a('f','scalar','freq')], 'Schwarz-P minimal surface lattice at freq f', '(schwarz-p p (freq 3))'),
  p('kifs', 'kifs', 'Shapes', 'scene', 16, 'sdf', '', [a('p','vec3'), a('a','scalar','angle'), a('v','vec3')], 'Kaleidoscopic IFS fractal rotated by angle a', '(kifs p (deg 25) (vec3 (m 2) (m 1) (m 2)))'),
  p('menger', 'menger', 'Shapes', 'scene', 12, 'sdf', '', [a('p','vec3'), a('a','scalar','angle')], 'Knighty rotated Menger sponge fractal', '(menger p (deg 12))'),
  p('apollonian', 'apollonian', 'Shapes', 'scene', 16, 'sdf', '', [a('p','vec3'), a('s','scalar','freq')], '3D Apollonian sphere-packing gasket', '(apollonian p (freq 1))'),
  p('poincare', 'poincare', 'Shapes', 'scene', 22, 'sdf', '', [a('p','vec3'), a('r','scalar','dist'), a('clock','scalar','time')], 'Hyperbolic H³ {4,3,5} Poincaré ball honeycomb', '(poincare p (m 5) "t")'),
  p('hopf', 'hopf', 'Shapes', 'scene', 14, 'sdf', '', [a('p','vec3'), a('r','scalar','dist'), a('clock','scalar','time')], '4D S³ stereographic braided Hopf fibration', '(hopf p (m 2) "t")'),
  p('kleinian', 'kleinian', 'Shapes', 'scene', 16, 'sdf', '', [a('p','vec3'), a('r','scalar','dist'), a('clock','scalar','time')], 'Pseudo-Kleinian fractal temple', '(kleinian p (m 2) "t")'),
  p('vault', 'vault', 'Shapes', 'scene', 18, 'sdf', '', [a('p','vec3'), a('r','scalar','dist'), a('clock','scalar','time')], 'Fluted karst basalt cavern vault', '(vault p (m 4) "t")'),
  p('drips', 'drips', 'Shapes', 'scene', 24, 'sdf', '', [a('p','vec3'), a('r','scalar','dist'), a('clock','scalar','time')], 'Animated hanging stalactite beads synced to 2D ripples & audio', '(drips p (m 4) "t")'),

  // CSG & SDF Modifiers
  p('union', 'union', 'CSG', 'scene', 1, 'sdf', '', [a('a','sdf'), a('b','sdf')], 'Sharp boolean union min(a, b)', '(union a b)'),
  p('cut', 'cut', 'CSG', 'scene', 1, 'sdf', '', [a('a','sdf'), a('b','sdf')], 'Boolean subtraction: carve b out of a', '(cut a b)'),
  p('intersect', 'intersect', 'CSG', 'scene', 1, 'sdf', '', [a('a','sdf'), a('b','sdf')], 'Boolean intersection max(a, b)', '(intersect a b)'),
  p('smooth-union', 'smooth', 'CSG', 'scene', 3, 'sdf', '', [a('a','sdf'), a('b','sdf'), a('k','scalar','dist')], 'Polynomial smooth union with blend radius k (m)', '(smooth-union a b (m (div 2 5)))'),
  p('smooth-cut', 'smooth-cut', 'CSG', 'scene', 3, 'sdf', '', [a('a','sdf'), a('b','sdf'), a('k','scalar','dist')], 'Smooth boolean subtraction with blend radius k', '(smooth-cut a b (m (div 1 4)))'),
  p('smooth-intersect', 'smooth-intersect', 'CSG', 'scene', 3, 'sdf', '', [a('a','sdf'), a('b','sdf'), a('k','scalar','dist')], 'Smooth boolean intersection with blend radius k', '(smooth-intersect a b (m (div 1 4)))'),
  p('chamfer-union', 'chamfer-union', 'CSG', 'scene', 2, 'sdf', '', [a('a','sdf'), a('b','sdf'), a('r','scalar','dist')], '45° architectural chamfer join of width r (m)', '(chamfer-union a b (m (div 2 5)))'),
  p('stairs-union', 'stairs-union', 'CSG', 'scene', 4, 'sdf', '', [a('a','sdf'), a('b','sdf'), a('r','scalar','dist'), a('n','scalar','count')], 'Stepped staircase union of radius r and n steps', '(stairs-union a b (m (div 3 5)) (count 5))'),
  p('shell', 'shell', 'CSG', 'scene', 1, 'sdf', '', [a('d','sdf'), a('w','scalar','dist')], 'Hollow SDF into a thin wall of half-thickness w (m)', '(shell (sphere p (m 2)) (m (div 1 5)))'),
  p('pipe', 'pipe', 'CSG', 'scene', 2, 'sdf', '', [a('a','sdf'), a('b','sdf'), a('r','scalar','dist')], 'Trace a tube of radius r along the intersection seam of a & b', '(pipe a b (m (div 1 10)))'),
  p('round-sdf', 'round-sdf', 'CSG', 'scene', 1, 'sdf', '', [a('d','sdf'), a('r','scalar','dist')], 'Round / inflate SDF outward by radius r (m)', '(round-sdf d (m (div 1 8)))'),
  p('relax-sdf', 'relax-sdf', 'CSG', 'scene', 1, 'sdf', '', [a('d','sdf'), a('k','scalar','ratio')], 'Scale step factor k (Lipschitz relaxation) to prevent overstepping', '(relax-sdf d (pct 75))')
]

export const UNIT_META = [
  {kind: 'unit', name: 'm', cat: 'Units', cost: 0, ret: 'scalar', retUnit: 'dist', args: [a('x','scalar','any|dist')], desc: 'Tag length / radius in world metres (0 GPU cost)', insert: '(m 2)'},
  {kind: 'unit', name: 'deg', cat: 'Units', cost: 0, ret: 'scalar', retUnit: 'angle', args: [a('x','scalar','ratio')], desc: 'Convert degrees to exact rational radians (folded at compile time)', insert: '(deg 45)'},
  {kind: 'unit', name: 'rad', cat: 'Units', cost: 0, ret: 'scalar', retUnit: 'angle', args: [a('x','scalar','ratio|angle')], desc: 'Tag angle in radians (0 GPU cost)', insert: '(rad (div 1 4))'},
  {kind: 'unit', name: 'turns', cat: 'Units', cost: 0, ret: 'scalar', retUnit: 'angle', args: [a('x','scalar','ratio')], desc: 'Convert full turns (0..1) to radians (folded at compile time)', insert: '(turns (div 1 4))'},
  {kind: 'unit', name: 'sec', cat: 'Units', cost: 0, ret: 'scalar', retUnit: 'time', args: [a('x','scalar','any|time')], desc: 'Tag duration / period in seconds (0 GPU cost)', insert: '(sec 4)'},
  {kind: 'unit', name: 'pct', cat: 'Units', cost: 0, ret: 'scalar', retUnit: 'ratio', args: [a('x','scalar','ratio')], desc: 'Percentage 0..100 folded to exact 0..1 ratio (great for rgb/blend)', insert: '(pct 50)'},
  {kind: 'unit', name: 'ratio', cat: 'Units', cost: 0, ret: 'scalar', retUnit: 'ratio', args: [a('x','scalar','any|ratio')], desc: 'Tag dimensionless 0..1 factor (0 GPU cost)', insert: '(ratio (div 1 3))'},
  {kind: 'unit', name: 'freq', cat: 'Units', cost: 0, ret: 'scalar', retUnit: 'freq', args: [a('x','scalar','any|freq')], desc: 'Tag spatial frequency 1/m for gyroid/twist/bend (0 GPU cost)', insert: '(freq 3)'},
  {kind: 'unit', name: 'rad/m', cat: 'Units', cost: 0, ret: 'scalar', retUnit: 'freq', args: [a('x','scalar','any|freq')], desc: 'Wave-number (rad/m): dist * rad/m → angle (0 GPU cost)', insert: '(rad/m 2)'},
  {kind: 'unit', name: 'rad/s', cat: 'Units', cost: 0, ret: 'scalar', retUnit: 'rate', args: [a('x','scalar','any|rate')], desc: 'Angular rate (rad/s): "t" * rad/s → angle (0 GPU cost)', insert: '(rad/s (div 1 4))'},
  {kind: 'unit', name: 'rate', cat: 'Units', cost: 0, ret: 'scalar', retUnit: 'rate', args: [a('x','scalar','any|rate')], desc: 'Temporal rate (1/s): "t" * rate → angle (0 GPU cost)', insert: '(rate 1)'},
  {kind: 'unit', name: 'count', cat: 'Units', cost: 0, ret: 'scalar', retUnit: 'count', args: [a('x','scalar','any|count')], desc: 'Tag discrete symmetry/step count (0 GPU cost)', insert: '(count 6)'},
  {kind: 'unit', name: 'unitless', cat: 'Units', cost: 0, ret: 'scalar', retUnit: 'any', args: [a('x','scalar','any')], desc: 'Explicitly strip quantity tag back to unitless (0 GPU cost)', insert: '(unitless (coord-y p))'}
]

export const COMBINATOR_META = [
  {kind: 'lib', name: 'wave', cat: 'Math', cost: 0, ret: 'scalar', retUnit: 'same', args: [a('x','scalar','dist'), a('freq','scalar','freq'), a('amp','scalar','q')], desc: 'Unit-safe animated sine wave along x', insert: '(wave "x" 6 (pct 8))'},
  {kind: 'lib', name: 'turbulence', cat: 'Math', cost: 0, ret: 'scalar', retUnit: 'ratio', args: [a('p','scalar','dist')], desc: '2-octave 1D procedural noise macro', insert: '(turbulence "x")'},
  {kind: 'lib', name: 'pulse', cat: 'Math', cost: 0, ret: 'scalar', retUnit: 'ratio', args: [a('period','scalar','time')], desc: 'Smooth 0..1 oscillation over period (sec)', insert: '(pulse 6)'},
  {kind: 'lib', name: 'union-all', cat: 'CSG', cost: 0, ret: 'sdf', retUnit: '', args: [a('forms...','sdf')], desc: 'Depth-optimal balanced CSG union (O(log N) depth)', insert: '(union-all a b c)'},
  {kind: 'lib', name: 'with-shift', cat: 'Folds', cost: 0, ret: 'fn', retUnit: '', args: [a('v','vec3'), a('shape','fn')], desc: 'Higher-order shape translator combinator', insert: '(with-shift (vec3 0 (m 2) 0) shape)'},
  {kind: 'lib', name: 'with-spin-y', cat: 'Folds', cost: 0, ret: 'fn', retUnit: '', args: [a('angle','scalar','angle'), a('shape','fn')], desc: 'Higher-order Y-axis spinner combinator', insert: '(with-spin-y (deg 45) shape)'},
  {kind: 'lib', name: 'with-twist', cat: 'Folds', cost: 0, ret: 'fn', retUnit: '', args: [a('k','scalar','freq'), a('shape','fn')], desc: 'Higher-order Y-twist combinator', insert: '(with-twist (freq (div 1 4)) shape)'},
  {kind: 'lib', name: 'with-smooth', cat: 'CSG', cost: 0, ret: 'fn', retUnit: '', args: [a('k','scalar','dist'), a('a','fn'), a('b','fn')], desc: 'Higher-order smooth-union combinator', insert: '(with-smooth (m (div 1 4)) a b)'}
]

export const CONTROL_META = ALL_CONTROLS.map(c => ({
  kind: 'control',
  name: c.lisp,
  cat: 'Controls',
  cost: 0,
  min: c.min,
  max: c.max,
  def: c.def,
  unit: c.unit,
  wgsl: c.gpu?.wgsl || (c.group === 'audio' ? 'WebAudio' : 'CPU'),
  desc: c.desc,
  insert: `(defun ${c.lisp} () ${c.def})`
}))

export const ALL_PALETTE_ITEMS = [
  ...UNIT_META,
  ...PRIMITIVE_META,
  ...COMBINATOR_META,
  ...CONTROL_META
]

export const META_BY_NAME = Object.fromEntries([
  ...PRIMITIVE_META.map(m => [m.name, m]),
  ...UNIT_META.map(m => [m.name, m]),
  ...COMBINATOR_META.map(m => [m.name, m])
])

export function lookupSymbolMeta(name) {
  if (META_BY_NAME[name]) return META_BY_NAME[name]
  const ctrl = CONTROLS_BY_LISP[name]
  if (ctrl) {
    return {
      kind: 'control', name: ctrl.lisp, min: ctrl.min, max: ctrl.max,
      def: ctrl.def, unit: ctrl.unit, wgsl: ctrl.gpu?.wgsl || (ctrl.group === 'audio' ? 'WebAudio' : 'CPU'),
      desc: ctrl.desc
    }
  }
  return null
}
