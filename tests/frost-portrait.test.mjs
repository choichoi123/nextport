import assert from 'node:assert/strict'
import test from 'node:test'
import { Texture } from 'three'
import { buildPortrait, portraitRing } from '../lib/frost-atelier-head.mjs'

function halfWidth(points, height) {
  let width=0
  for(let i=0;i<points.count;i++)
    if(Math.abs(points.getY(i)-height)<.6)width=Math.max(width,points.getX(i))
  return width
}

function near(actual,expected) {
  assert.ok(Math.abs(actual-expected)<.1,`expected ${expected} mm, got ${actual}`)
}

for(const male of [false,true]) {
  const name=male?'Jacton':'Louise'
  test(`${name}: the sculpt follows the approved jaw and cheek contours`,()=>{
    const root=buildPortrait(male)
    const {position,uv}=root.getObjectByName('Face').geometry.attributes
    const widths=male?[43.28,54.29,58.71,68.80]:[36.99,47.83,55.13,67.58]
    const heights=[20,36,52,88]
    for(const [i,y] of heights.entries())near(halfWidth(position,y),widths[i])
    // The central features keep their projected height. The jaw rises towards the ear.
    let rise=0
    for(let i=0;i<uv.count;i++){
      const a=(uv.getX(i)-.5)*2*Math.PI,y=uv.getY(i)*216-2
      if(Math.cos(a)>.9)near(position.getY(i),y)
      else rise=Math.max(rise,position.getY(i)-y)
    }
    assert.ok(rise>6)
    near(halfWidth(position,106),portraitRing(106,male)(Math.PI/2).x)
  })

  test(`${name}: both ears and neck share the face texture on construction`,()=>{
    const skin=new Texture(),root=buildPortrait(male,skin)
    const ears=root.getObjectsByProperty('name','Ear')
    assert.equal(ears.length,2)
    const hoops=root.getObjectsByProperty('name','Brass hoop')
    assert.deepEqual(hoops.map(h=>h.position.toArray()),male?[]:[[-71,58,-5],[71,58,-5]])
    for(const mesh of [root.getObjectByName('Face'),...ears,root.getObjectByName('Neck')]){
      assert.equal(mesh.material.map,skin)
      for(const attr of Object.values(mesh.geometry.attributes))
        assert.ok(attr.array.every(Number.isFinite))
    }
    // Jacton's temple lock stops in front of the ear. Louise's bob falls past the chin.
    const points=root.getObjectByName('Tress').geometry.attributes.position
    near(points.getY(points.count-1),male?94:-6)
  })
}
