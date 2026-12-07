import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Group, Vector3, Texture, PerspectiveCamera } from 'three'
import { createFrostFan } from '../lib/frost-blade-fan.mjs'
import { bladeVisualCast } from '../lib/frost-blade-scene.mjs'
import { beginBlade, bladeEvent, bladeSetup, stepBlade } from '../lib/frost-blade-drill.mjs'
import { createBladeFx } from '../lib/frost-blade-fx.mjs'
import { makeLouise } from '../lib/frost-blade-louise.mjs'
import { FROST_RULES,createFrost,stepFrost,frostArcMissReason } from '../lib/playground-frost.mjs'

test('the cancel carries the sword contact pose into Dry Ice and scrubs both effects on their own clocks',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),actor=makeLouise(new Texture())
  const fan=createFrostFan(scene,actor),blade=createBladeFx(scene,actor)
  const sword=actor.hand.getObjectByName('Crystal sword'),area=scene.getObjectByName('Dry Ice')
  const {growth}=scene.getObjectByName('Ice shelf').material.uniforms
  const visibleRange=()=>scene.children.find(mesh=>mesh.geometry?.type==='ShapeGeometry'&&mesh.visible)
  for(const lead of [40,75,109]){
    const seed=beginBlade(bladeSetup('near'),'cancelDry',{cancelLeadMs:lead})
    const contact=seed.player.skill.windup
    function draw(at){
      const state=stepBlade(seed,at),phase=bladeVisualCast(seed,at),ms=state.now-phase.now
      actor.pose(ms,null,0,phase.player.mode,state,null,at,0,seed)
      fan(state,phase,ms)
      blade(state,phase,ms,bladeEvent(state,seed),camera,true,null,true)
      return actor.hand.getWorldPosition(new Vector3())
    }
    const before=draw(contact-.01)
    const cutRange=visibleRange()
    assert.ok(sword.visible&&!area.visible)
    assert.ok(cutRange)
    const hit=draw(contact)
    assert.equal(visibleRange(),cutRange)
    assert.ok(before.distanceTo(hit)<.005)
    assert.ok(Math.abs(hit.x)<.02 && hit.z>.65)
    assert.ok(sword.visible&&!area.visible)
    draw(contact+75)
    assert.ok(!sword.visible&&!area.visible)
    const spray=draw(contact+FROST_RULES.skills.freeze.windup)
    assert.ok(visibleRange()&&visibleRange()!==cutRange)
    assert.ok(area.visible&&!sword.visible)
    assert.equal(growth.value,1)
    actor.pose(FROST_RULES.skills.freeze.windup,null,0,'freeze')
    assert.ok(actor.hand.getWorldPosition(new Vector3()).distanceTo(spray)<.001)
    assert.ok(draw(contact).distanceTo(hit)<.001)
    assert.ok(sword.visible&&!area.visible)
    assert.equal(visibleRange(),cutRange)
  }
})

test('Dry Ice spreads from the glove and reaches full range exactly on impact',()=>{
  const scene=new Scene(), hand=new Group()
  hand.position.set(.11,1.24,.19)
  const show=createFrostFan(scene,{hand})
  const area=scene.getObjectByName('Dry Ice')
  const {growth,source,melt}=scene.getObjectByName('Ice shelf').material.uniforms
  const first=createFrost('charge',{passiveRival:true})
  const cast=stepFrost(first,0,{action:'freeze'})
  const at=t=>show(stepFrost(cast,t),cast,t)
  at(0)
  assert.equal(area.visible,false)
  at(272)
  assert.ok(area.visible)
  assert.equal(growth.value,0)
  assert.ok(area.localToWorld(source.value.clone()).distanceTo(hand.position)<1e-6)
  at(449)
  assert.ok(growth.value<1)
  at(450)
  assert.equal(growth.value,1)
  assert.equal(melt.value,0)
  at(700)
  assert.ok(melt.value>0&&melt.value<1)
  at(840)
  assert.equal(area.visible,false)
  at(450)
  assert.ok(area.visible)
  show(first,stepFrost(first,0,{action:'light'}),270)
  assert.equal(area.visible,false)
})

test('The three-dimensional Dry Ice ridge stays inside the widened fan when rotated',()=>{
  const scene=new Scene(), hand=new Group()
  const show=createFrostFan(scene,{hand})
  const start=createFrost('charge',{passiveRival:true})
  const cast=stepFrost(start,0,{yaw:2.71,action:'freeze'})
  const rule=FROST_RULES.skills.freeze
  show(stepFrost(cast,rule.windup),cast,rule.windup)
  const ridge=scene.getObjectByName('Ice ridge')
  ridge.updateWorldMatrix(true,false)
  const pos=ridge.geometry.getAttribute('position')
  const point=new Vector3()
  assert.ok(pos.count>9000)
  let xMax=0,zMax=0
  for(let i=0;i<pos.count;i++){
    point.fromBufferAttribute(pos,i)
    xMax=Math.max(xMax,Math.abs(point.x))
    zMax=Math.max(zMax,point.z)
    point.applyMatrix4(ridge.matrixWorld)
    assert.equal(frostArcMissReason(cast.player,point,rule),undefined)
  }
  assert.ok(xMax>2.9 && zMax>3.35)
})
