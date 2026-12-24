// Compare the abstract block machine with the real scene validator.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runtime} from '../../runtime.js'
import {module, checkPolicy} from '../artifact.mjs'

checkPolicy()
const backend = await runtime(module,4096)
backend.load(readFileSync(new URL('../../backend.wisp',import.meta.url),'utf8'))
const blocks = [['p',4,'t','vault'], ['p',4,'t','drips'], [1,'smooth']]
const emit = event => console.log(JSON.stringify(event))
emit({action:'init',state:{accepted:false}})
function replay(ops) {
  const shape = ops.flatMap(i => blocks[i])
  const result = backend.compile([shape,[0,0,0,'rgb'],[1,1,1,'vec3'],[1]], 'scene-backend')
  assert.ok(typeof result === 'string' || Array.isArray(result))
  for (const i of ops) emit(i === 2 ? {action:'merge'} : {action:'push',args:[i===1]})
  emit({action:'finish',state:{accepted:Array.isArray(result)}})
  if (ops.length < 5) for (const i of blocks.keys()) replay([...ops,i])
}
replay([])
