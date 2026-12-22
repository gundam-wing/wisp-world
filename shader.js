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

export function compileWorld(result) {
  if (!Array.isArray(result) || result.length !== 4) throw Error('Expected four world values')
  const [terrain, sky, relief, tide] = result
  if (![relief,tide].every(n => Number.isInteger(n) && n >= 0 && n <= 200))
    throw Error('Relief and tide must be integers from 0 to 200')
  let budget = 96
  // The worker is untrusted, including its type checker and optimizer.
  function emit(code, expected) {
    if (code === 'type-error') throw Error('Wrong type in Wisp shader')
    if (!Array.isArray(code) || code.length > 96) throw Error('Invalid instruction stream')
    const stack = []
    for (const op of code) {
      budget -= op === 'ridge' ? 25 : op === 'noise' ? 4 : 1
      if (budget < 0) throw Error('Shader too complex')
      if (Number.isInteger(op) && op >= 0 && op <= 10000) {
        stack.push({type:'f', text:op + '.0', depth:0})
      } else if (op === 'x' || op === 't') {
        stack.push({type:'f', text:op, depth:0})
      } else {
        if (typeof op !== 'string' || !Object.hasOwn(signatures, op))
          throw Error('Unknown shader instruction')
        const [types, type] = signatures[op]
        const args = stack.splice(-types.length)
        if (args.map(a => a.type).join('') !== types) throw Error('Invalid operands for ' + op)
        const depth = 1 + Math.max(...args.map(a => a.depth))
        if (depth > 16) throw Error('Shader too complex')
        const values = args.map(a => a.text)
        const text = operators[op]
          ? '(' + values.join(' ' + operators[op] + ' ') + ')'
          : (aliases[op] || op) + '(' + values.join(', ') + ')'
        stack.push({type, text, depth})
      }
    }
    if (stack.length !== 1 || stack[0].type !== expected) throw Error('Invalid shader result')
    return stack[0].text
  }
  return {terrain: emit(terrain,'f'), sky: emit(sky,'c'), relief, tide}
}
