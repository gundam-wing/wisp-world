// Compare the abstract 192-unit scene block machine with the canonical scene-backend validator.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runtime} from '../../runtime.js'
import {module, checkPolicy} from '../artifact.mjs'

checkPolicy()
const backend = await runtime(module, {stringLimit: 12288, maxNodes: 128, maxDepth: 2, maxRootLen: 8, maxVecLen: 32})
backend.load(readFileSync(new URL('../../backend.wisp',import.meta.url),'utf8'))
const blocks = [
  ['p', 4, 't', 'vault'],    // kind 0: 21
  ['p', 4, 't', 'drips'],    // kind 1: 27
  ['p', 6, 't', 'poincare'], // kind 2: 25
  ['p', 2, 't', 'hopf'],     // kind 3: 17
  [1, 'smooth']              // merge:   4
]
const costs = [21, 27, 25, 17, 4]
const emit = event => console.log(JSON.stringify(event))
emit({action:'init', state:{accepted:false}})

function checkSeq(ops) {
  const shape = ops.flatMap(i => blocks[i])
  const result = backend.compile([shape, [0,0,0,'rgb'], [1,1,1,'vec3'], [1]], 'scene-backend')
  assert.ok(typeof result === 'string' || Array.isArray(result))
  const ok = Array.isArray(result)
  if (ok) {
    const spent = ops.reduce((s, i) => s + costs[i], 0)
    assert.equal(result[1][0], spent)
    assert.equal(result[1][1], 192)
    assert.equal(result[1][3], 0)
  }
  for (const i of ops) emit(i === 4 ? {action:'merge'} : {action:'push', args:[i]})
  emit({action:'finish', state:{accepted:ok}})
}

function replay(ops) {
  checkSeq(ops)
  if (ops.length < 4) for (const i of blocks.keys()) replay([...ops, i])
}
replay([])

// Boundary tests right at and across the 192-unit scene shape budget:
// 6x drips (162) + 5x smooth (20) = 182 (fits!)
checkSeq([1,1,4,1,4,1,4,1,4,1,4])
// 6x drips + 1x hopf (179) + 6x smooth (24) = 203 (exceeds 192!)
checkSeq([1,1,4,1,4,1,4,1,4,1,4,3,4])
// 6x poincare (150) + 1x hopf (17) + 6x smooth (24) = 191 (fits!)
checkSeq([2,2,4,2,4,2,4,2,4,2,4,3,4])
// 7x poincare (175) + 6x smooth (24) = 199 (exceeds 192!)
checkSeq([2,2,4,2,4,2,4,2,4,2,4,2,4])
// 9x hopf (153) + 8x smooth (32) = 185 (fits!)
checkSeq([3,3,4,3,4,3,4,3,4,3,4,3,4,3,4,3,4])
// 10x hopf (170) + 9x smooth (36) = 206 (exceeds 192!)
checkSeq([3,3,4,3,4,3,4,3,4,3,4,3,4,3,4,3,4,3,4])
