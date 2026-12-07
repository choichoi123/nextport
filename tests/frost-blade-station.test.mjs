import test from 'node:test'
import assert from 'node:assert/strict'
import { makeJactonHand } from '../lib/frost-blade-jacton-hand.mjs'
import { createSignalStation } from '../lib/frost-blade-station.mjs'

test('the attack tell lights the existing metal without widening the dagger silhouette', () => {
  const blade=makeJactonHand()
  const meshes=[]
  blade.root.traverse(node=>{ if(node.isMesh) meshes.push(node) })
  const {update}=createSignalStation(blade)
  const tell={hp:1800,mode:'jactonTell',modeSince:100,modeUntil:180}
  update(tell,120)
  const early=blade.prop.material.emissiveIntensity
  update(tell,170)
  const late=blade.prop.material.emissiveIntensity
  assert.ok(early>0 && late>early)
  update(tell,170)
  assert.equal(blade.prop.material.emissiveIntensity,late)
  const active=[]
  blade.root.traverse(node=>{ if(node.isMesh) active.push(node) })
  assert.deepEqual(active,meshes)
  for(const rival of [{...tell,mode:'reaperThrust'},{...tell,hp:0}]){
    update(tell,170)
    update(rival,180)
    assert.equal(blade.prop.material.emissiveIntensity,0)
  }
})
