import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compileWorld} from './shader.js'

const sky = ['rgb',1,0,1]
const compile = node => compileWorld([node,sky,100,50])
test('typed vectors, arithmetic and palette', () => {
  const result = compile(['length',['point','x',['mul','t',2]]])
  assert.equal(result.terrain,'length(vec2(x, (t * 2.0)))')
  assert.equal(result.sky,'vec3(1.0, 0.0, 1.0)')
})
test('reject unsupported source, types, arity and values', () => {
  for (const bad of ['x;', ['constructor'], ['sin',0,1], ['dot',1,1],
    ['__proto__'], NaN, Infinity, 10001, sky, null]) assert.throws(() => compile(bad))
})
test('bound depth and expensive noise work', () => {
  let tree = 'x'
  for (let i=0;i<18;i++) tree = ['abs',tree]
  assert.throws(() => compile(tree), /complex/)
  const pair = ['add',['ridge',0],['ridge',1]]
  assert.throws(() => compile(['add',pair,pair]), /complex/)
})
