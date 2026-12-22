// name, argument types, result type. f = float, v = vec2, c = RGB.
const signatures = {
  add: ['ff','f'], sub: ['ff','f'], mul: ['ff','f'], div: ['ff','f'],
  sin: ['f','f'], cos: ['f','f'], abs: ['f','f'], fract: ['f','f'],
  floor: ['f','f'], min: ['ff','f'], max: ['ff','f'], mix: ['fff','f'],
  ridge: ['f','f'], noise: ['f','f'], point: ['ff','v'], length: ['v','f'],
  dot: ['vv','f'], rgb: ['fff','c'], blend: ['ccf','c']
}
const operators = {add: '+', sub: '-', mul: '*'}
const aliases = {point: 'vec2', rgb: 'vec3', blend: 'mix', div: 'safeDiv'}

// Wisp computes ordinary numbers and builds shader expressions as vectors.
export const prelude = Object.entries(signatures).map(([name,[types]]) => {
  const args = ['a','b','c'].slice(0,types.length).join(' ')
  return `(defun ${name} (${args}) (vector "${name}" ${args}))`
}).join('\n')

export function compileWorld(result) {
  if (!Array.isArray(result) || result.length !== 4) throw Error('Expected four world values')
  const [terrain, sky, relief, tide] = result
  if (![relief,tide].every(n => Number.isInteger(n) && n >= 0 && n <= 200))
    throw Error('Relief and tide must be integers from 0 to 200')
  let budget = 96
  function emit(node, expected, depth = 0) {
    if (--budget < 0 || depth > 16) throw Error('Shader too complex')
    if (expected === 'f') {
      if (Number.isInteger(node) && node >= 0 && node <= 10000) return node + '.0'
      if (node === 'x' || node === 't') return node
    }
    if (!Array.isArray(node)) throw Error('Expected a typed shader value or x/t input')
    const [op,...args] = node
    if (typeof op !== 'string' || !Object.hasOwn(signatures, op)) throw Error('Unknown shader operation')
    const [types, output] = signatures[op]
    if (output !== expected || args.length !== types.length) throw Error('Wrong type or arity for ' + op)
    if (op === 'ridge') budget -= 24
    if (op === 'noise') budget -= 3
    const values = args.map((arg,i) => emit(arg, types[i], depth+1))
    if (operators[op]) return '(' + values.join(' ' + operators[op] + ' ') + ')'
    return (aliases[op] || op) + '(' + values.join(', ') + ')'
  }
  return {terrain: emit(terrain,'f'), sky: emit(sky,'c'), relief, tide}
}
