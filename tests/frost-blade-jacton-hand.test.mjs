import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { makeJactonHand } from '../lib/frost-blade-jacton-hand.mjs'

test('the rigid right glove closes around the grip with the point on the thumb side',()=>{
  const {root,tip,base}=makeJactonHand()
  const meshes=root.children.filter(p=>p.isMesh)
  assert.equal(meshes.length,2)
  const glove=root.getObjectByName('Closed right glove')
  const prop=root.getObjectByName('Signal dagger')
  assert.ok(root.position.x<0)
  assert.ok(tip.position.z>base.position.z && base.position.z>0)
  root.updateMatrixWorld(true)
  const axis=tip.position.clone().sub(base.position).normalize()
  const v=new Vector3()
  for(const z of [-.032,-.012,.01,.033]){
    const c=root.position.clone().add(new Vector3(0,-.086,0)).addScaledVector(axis,z)
    for(const sign of [-1,1]){
      const origin=c.clone().add(new Vector3(.07*sign,0,0))
      const hits=new Raycaster(origin,new Vector3(-sign,0,0)).intersectObject(glove)
      // Leather encloses the handle on both the palm and fingertip sides.
      assert.ok(hits.length>1 && hits[0].distance<.05)
    }
  }
  const attr=prop.geometry.attributes.position
  let nearest=Infinity
  for(let i=0;i<attr.count;i++){
    nearest=Math.min(nearest,v.fromBufferAttribute(attr,i).distanceTo(tip.position))
  }
  assert.ok(nearest<.001)
  for(const node of [glove,prop,base,tip]){
    assert.equal(node.parent,root)
    assert.ok(!node.isSkinnedMesh)
  }
})
