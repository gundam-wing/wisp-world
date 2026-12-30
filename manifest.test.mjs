import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {CONTROL_GROUPS, GROUP_CONTROLS, ALL_CONTROLS, packUniformControls, validateControls} from './controls.js'
import {PRIMITIVE_META, UNIT_META} from './studio/metadata.js'
import {findCallContext, findErrorLine, highlightLisp} from './studio/highlight.js'

const read = path => readFileSync(path, 'utf8')

test('controls.js manifest matches lisp/library.wisp defaults and lisp/compiler.wisp compile-controls order', () => {
  const library = read('lisp/library.wisp')
  for (const c of GROUP_CONTROLS) {
    const re = new RegExp(`\\(defun\\s+${c.lisp}\\s+\\(\\)\\s+(-?\\d+)\\)`)
    const m = library.match(re)
    assert.ok(m, `Missing default (defun ${c.lisp} () ${c.def}) in lisp/library.wisp`)
    assert.equal(Number(m[1]), c.def, `Default mismatch for ${c.lisp}`)
  }

  const compiler = read('lisp/compiler.wisp')
  const ctrlBlock = compiler.slice(compiler.indexOf('(defun compile-controls'))
  const vecMatches = [...ctrlBlock.matchAll(/\(vector\s+((?:\([a-z0-9-]+\)\s*)+)\)/g)]
  assert.equal(vecMatches.length, CONTROL_GROUPS.length, 'Expected 5 control vectors in compile-controls')
  for (let i = 0; i < CONTROL_GROUPS.length; i++) {
    const fns = [...vecMatches[i][1].matchAll(/\(([a-z0-9-]+)\)/g)].map(x => x[1])
    const expected = CONTROL_GROUPS[i].controls.map(c => c.lisp)
    assert.deepEqual(fns, expected, `Group ${CONTROL_GROUPS[i].group} order mismatch`)
  }
})

test('controls.js GPU layout matches landscape.wgsl and sim2d.wgsl structs and packUniformControls', () => {
  const land = read('landscape.wgsl')
  const sim = read('sim2d.wgsl')
  const extractStruct = (src, name) => {
    const m = src.match(new RegExp(`struct ${name} \\{[\\s\\S]*?\\}`))
    assert.ok(m, `Missing struct ${name}`)
    return m[0].replace(/\s+/g, ' ').trim()
  }
  assert.equal(extractStruct(land, 'Frame'), extractStruct(sim, 'Frame'))
  assert.equal(extractStruct(land, 'ExtControls'), extractStruct(sim, 'ExtControls'))

  // Verify every GPU-mapped control writes to its declared non-overlapping slot
  const seen = new Set()
  for (const c of ALL_CONTROLS) {
    if (!c.gpu) continue
    const key = `${c.gpu.buffer}:${c.gpu.index}`
    assert.ok(!seen.has(key), `Duplicate GPU uniform slot ${key} on ${c.lisp}`)
    seen.add(key)
  }

  // Exercise packUniformControls with defaults and overrides
  const raw = CONTROL_GROUPS.map(g => g.controls.map(c => c.def))
  const validated = validateControls(raw)
  assert.equal(typeof validated, 'object')
  const world = {
    relief: 84, tide: 35,
    environment: validated.environment,
    controls: {material: validated.material, atmosphere: validated.atmosphere, sim2d: validated.sim2d, audio: validated.audio}
  }
  const frameData = new Float32Array(20)
  const extData = new Float32Array(24)
  packUniformControls(frameData, extData, world, {iridescence: 0.75, exposure: 1.5}, {software: false, simTick: 7, dtField: 0.016, fieldSize: 128})
  assert.ok(Math.abs(frameData[5] - 0.84) < 1e-6)
  assert.ok(Math.abs(frameData[6] - 0.35) < 1e-6)
  assert.equal(frameData[16], 1)
  assert.ok(Math.abs(extData[0] - 0.48) < 1e-6)
  assert.ok(Math.abs(extData[1] - 0.75) < 1e-6)
  assert.ok(Math.abs(extData[2] - 0.38) < 1e-6)
  assert.ok(Math.abs(extData[13] - 1.5) < 1e-6)
  assert.equal(extData[16], 7)
  assert.equal(extData[18], 128)
})

test('studio/metadata.js matches lisp/primitives.wisp and backend.wisp (names, types, costs, scope)', () => {
  const primLines = read('lisp/primitives.wisp').split('\n').filter(s => s.trim() && !s.trim().startsWith(';'))
  const primMap = new Map()
  for (const line of primLines) {
    const [, name, params, types, op] = line.match(/^\(defprimitive (\S+) \(([^)]+)\) \(([^)]+)\) "([^"]+)"\)$/)
    const [ret, ...inputs] = types.split(/\s+/)
    primMap.set(name, {op, ret, inputs, paramCount: params.split(/\s+/).length})
  }

  const backend = read('backend.wisp')
  const [instPart, rest] = backend.split('(defun geometry ()')
  const geomPart = rest.split('(defun scene-op')[0]
  const parseBackend = (chunk, scope) => {
    const map = new Map()
    for (const row of chunk.split('\n').filter(s => s.includes('"'))) {
      const m = row.match(/\("([^"]+)"\s+(\d+)\s+"[^"]+"\s+([a-z0-9 ]+)\)/)
      if (m) map.set(m[1], {cost: Number(m[2]), scope})
    }
    return map
  }
  const opMeta = new Map([...parseBackend(instPart, 'any'), ...parseBackend(geomPart, 'scene')])

  assert.equal(PRIMITIVE_META.length, primMap.size, 'PRIMITIVE_META count must match lisp/primitives.wisp')
  for (const meta of PRIMITIVE_META) {
    const p = primMap.get(meta.name)
    assert.ok(p, `Unknown primitive in studio/metadata.js: ${meta.name}`)
    assert.equal(meta.op, p.op, `Opcode mismatch for ${meta.name}`)
    assert.equal(meta.ret, p.ret, `Return type mismatch for ${meta.name}`)
    assert.deepEqual(meta.args.map(a => a.type), p.inputs, `Arg types mismatch for ${meta.name}`)
    const b = opMeta.get(meta.op)
    assert.ok(b, `Missing backend row for ${meta.op}`)
    assert.equal(meta.cost, b.cost, `Cost mismatch for ${meta.name}`)
    assert.equal(meta.scope, b.scope, `Scope mismatch for ${meta.name}`)
    primMap.delete(meta.name)
  }
  assert.equal(primMap.size, 0, 'Unrepresented primitives in studio/metadata.js')

  // Every unit constructor in UNIT_META must be defined in lisp/library.wisp
  const library = read('lisp/library.wisp')
  for (const u of UNIT_META) {
    const re = new RegExp(`\\(defun\\s+${u.name.replace('/', '\\/')}\\s+\\(`)
    assert.ok(re.test(library), `Missing unit constructor ${u.name} in lisp/library.wisp`)
  }
})

test('all Wisp buffers stay strictly within the 8192-character live.js limit', () => {
  for (const path of [
    'lisp/compiler.wisp', 'lisp/primitives.wisp', 'lisp/library.wisp',
    'worlds/caldera.wisp', 'worlds/obsidian.wisp', 'worlds/aether.wisp',
    'worlds/abyssal.wisp', 'worlds/heliostat.wisp', 'worlds/solstice.wisp'
  ]) {
    const len = read(path).length
    assert.ok(len <= 8192, `${path} exceeds 8192 UTF-16 limit (${len})`)
  }
})

test('Studio cursor S-expression analyzer, error-line locator, and unit syntax highlighter work accurately', () => {
  const sample = `(defscene scene (p)\n  (smooth-union\n    (sphere p (m 2))\n    (torus p (m 3) (m 1))\n    (m (div 1 2))))\n(defun iridescence () 68)\n`
  // Cursor right after arg 1 (`p|`) vs at start of arg 2 (`p |(m 2)`)
  const arg2Pos = sample.indexOf('(m 2)')
  assert.deepEqual({name: findCallContext(sample, arg2Pos - 1).name, arg: findCallContext(sample, arg2Pos - 1).argIndex}, {name: 'sphere', arg: 1})
  const ctx1 = findCallContext(sample, arg2Pos)
  assert.equal(ctx1.name, 'sphere')
  assert.equal(ctx1.argIndex, 2)

  // Cursor inside (m 2)
  const mPos = sample.indexOf('2)')
  const ctx2 = findCallContext(sample, mPos)
  assert.equal(ctx2.name, 'm')
  assert.equal(ctx2.argIndex, 1)

  // Cursor inside control defun
  const ctrlPos = sample.indexOf('68')
  const ctx3 = findCallContext(sample, ctrlPos)
  assert.equal(ctx3.name, 'iridescence')
  assert.equal(ctx3.isDef, true)

  // Error line locator pinpoints exact op line inside channel
  assert.equal(findErrorLine(sample, {channel: 'scene', op: 'torus', kind: 'unit'}), 4)
  assert.equal(findErrorLine(sample, {channel: 'scene', op: 'scene', kind: 'return'}), 1)
  assert.equal(findErrorLine(sample, null, 'Control material[1] (iridescence) must be an integer from 0 to 100'), 6)

  // Highlighter emits unit accent class and error-line wrapper
  const hl = highlightLisp(sample, 4)
  assert.equal(hl.balanced, true)
  assert.ok(hl.html.includes('<span class="hl-u">m</span>'))
  assert.ok(hl.html.includes('<span class="hl-err-line">'))
})
