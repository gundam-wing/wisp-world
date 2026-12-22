import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compileWorld} from './shader.js'

const sky = [1,0,1,'rgb']
const compile = code => compileWorld([code,sky,100,50])
test('typed vectors, operand order and palette', () => {
  const result = compile(['x','t',2,'mul','point','length'])
  assert.equal(result.terrain,'length(vec2(x, (t * 2.0)))')
  assert.equal(result.sky,'vec3(1.0, 0.0, 1.0)')
  assert.equal(compile([5,2,'sub']).terrain,'(5.0 - 2.0)')
})
test('untrusted streams cannot bypass signatures or inject GLSL', () => {
  for (const bad of ['x;', ['constructor'], ['sin'], [0,1,'sin'], [1,1,'dot'],
    ['__proto__'], [NaN], [Infinity], [10001], sky, null, ['x;discard;'], [[1]]])
    assert.throws(() => compile(bad))
})
test('bound depth and expensive noise work', () => {
  assert.throws(() => compile(['x',...Array(17).fill('abs')]), /complex/)
  const pair = [0,'ridge',1,'ridge','add']
  assert.throws(() => compile([...pair,...pair,'add']), /complex/)
})
