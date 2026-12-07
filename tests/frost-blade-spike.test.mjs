import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Scene, Vector3 } from 'three'
import { createFrostSpike } from '../lib/frost-blade-spike.mjs'
import { createFrost, frostFloorAt, stepFrost } from '../lib/playground-frost.mjs'

test('Iceberg cracks the ground before impact and raises the same pillars when scrubbed backwards',()=>{
  const scene=new Scene()
  const render=createFrostSpike(scene)
  const group=scene.getObjectByName('iceberg'), [,ice]=group.children
  const start=createFrost('charge',{passiveRival:true,rivalKind:'jacton'})
  const cast=stepFrost(start,0,{action:'spike',aimX:start.rival.x,aimZ:start.rival.z})
  const draw=t=>render(stepFrost(cast,t),cast,t)
  draw(220)
  assert.equal(group.visible,false)
  draw(299)
  assert.equal(group.visible,true)
  assert.equal(ice.visible,false)
  draw(300)
  assert.equal(stepFrost(cast,300).rival.mode,'launch')
  assert.equal(ice.visible,true)
  assert.equal(ice.count,1)
  draw(406)
  assert.ok(ice.count>5)
  const atPeak=ice.instanceMatrix.array.slice(0,ice.count*16)
  draw(800)
  assert.equal(group.visible,false)
  draw(406)
  assert.deepEqual(ice.instanceMatrix.array.slice(0,ice.count*16),atPeak)
  render(start,null,-1)
  assert.equal(group.visible,false)
  render(start,stepFrost(start,0,{action:'light'}),400)
  assert.equal(group.visible,false)
})

test('the eruption follows the aimed floor on a miss, including individual pillars along a ledge',()=>{
  const scene=new Scene(),render=createFrostSpike(scene)
  const group=scene.getObjectByName('iceberg'), [,ice]=group.children
  const start=createFrost('height',{passiveRival:true,rivalKind:'jacton'})
  const cast=stepFrost(start,0,{action:'spike',aimX:4.10,aimZ:.15})
  const now=stepFrost(cast,406)
  assert.equal(now.lastPlayerEvent.type,'miss')
  render(now,cast,406)
  assert.equal(group.visible,true)
  assert.deepEqual(group.position.toArray(),[cast.player.targetX,1.85,cast.player.targetZ])
  group.updateMatrixWorld()
  const matrix=new Matrix4(),foot=new Vector3(),levels=new Set()
  for(let i=0;i<5;i++){
    ice.getMatrixAt(i,matrix)
    foot.setFromMatrixPosition(matrix).applyMatrix4(ice.matrixWorld)
    const floor=frostFloorAt(foot.x,foot.z)
    assert.ok(Math.abs(foot.y-floor)<.00001)
    levels.add(floor)
  }
  assert.equal(levels.size,2)
})
