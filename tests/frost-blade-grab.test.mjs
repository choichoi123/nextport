import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera,Scene,Texture,Vector3 } from 'three'
import { beginBlade,bladeSetup,bladeEvent,stepBlade } from '../lib/frost-blade-drill.mjs'
import { makeJacton } from '../lib/frost-blade-jacton.mjs'
import { makeLouise } from '../lib/frost-blade-louise.mjs'
import { createFrostGrab } from '../lib/frost-blade-grab.mjs'
import { FROST_RULES,stepFrost } from '../lib/playground-frost.mjs'

function place(actor,{x,groundY,z,yaw}) {
  actor.root.position.set(x,groundY,z)
  actor.root.rotation.y=Math.PI-yaw
}
function head(actor) {
  return actor.root.getObjectByName('Head').localToWorld(new Vector3(0,99,0))
}

test('both boots clear the floor through the collar pull without grounding an airborne catch',()=>{
  const jacton=makeJacton(new Texture()),point=new Vector3()
  const soles=jacton.root.getObjectByName('Carbon rubber')
  const vertices=soles.geometry.attributes.position
  const angled=bladeSetup('stationary')
  angled.rival.x+=.41
  const airborne=stepBlade(beginBlade(bladeSetup('touch'),'spike'),800)
  for(const initial of [bladeSetup('touch'),angled,airborne]){
    const cast=beginBlade(initial,'grab')
    // Include the former deepest dip and revisit it after the pose has settled.
    for(const t of [95,110,132,157,180,205,230,250,261,599,157]){
      const s=stepBlade(cast,t)
      assert.equal(s.rival.mode,'held')
      place(jacton,s.rival)
      jacton.pose(s,cast)
      jacton.root.updateMatrixWorld(true)
      const min=[Infinity,Infinity]
      for(let i=0;i<vertices.count;i++){
        const side=vertices.getX(i)>0?1:0
        soles.getVertexPosition(i,point).applyMatrix4(soles.matrixWorld)
        min[side]=Math.min(min[side],point.y-s.rival.groundY)
      }
      for(const y of min){
        assert.ok(y>=-.0005 && Number.isFinite(y),`sole at ${t} ms: ${y}`)
        if(t>=261)assert.ok(y<.0005)
        if(initial===airborne&&t===157)assert.ok(y>.5)
      }
    }
  }
})

test('a successful grab aligns the collar and fist, and the hammer fragments after impact only',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera()
  const louise=makeLouise(new Texture()),jacton=makeJacton(new Texture())
  scene.add(louise.root,jacton.root)
  const show=createFrostGrab(scene,louise)
  const base=scene.getObjectByName('Olivine')
  const hammer=base.getObjectByName('Olivine shards')
  const sample=(seed,t)=>{
    const state=stepFrost(seed,t)
    place(louise,state.player)
    place(jacton,state.rival)
    louise.pose(t,null,1,'grab',state)
    jacton.pose(state,seed)
    show(state,seed,t,bladeEvent(state,seed),camera)
    return head(jacton)
  }
  // The second try catches Jacton off axis. The engine turns both actors
  // to face each other, but the model must not snap sideways at the catch.
  for (const offset of [0,.41]){
    const initial=bladeSetup('touch')
    initial.rival.x+=offset
    const cast=beginBlade(initial,'grab')
    assert.ok(sample(cast,94).distanceTo(sample(cast,95))<.02)
    assert.equal(base.visible,false)
    sample(cast,480)
    assert.equal(base.visible,true)
    assert.equal(hammer.material.uniforms.growth.value,1)
    const held=sample(cast,599)
    const glove=louise.leftHand.getWorldPosition(new Vector3())
    assert.ok(Math.hypot(glove.x-held.x,glove.z-held.z)<.135 && glove.y<held.y)
    assert.ok(held.distanceTo(sample(cast,600))<.005)
    const palm=hammer.getWorldPosition(new Vector3())
    assert.ok(held.distanceTo(palm)<.20)
    assert.ok(palm.distanceTo(louise.hand.getWorldPosition(new Vector3()))<.002)
    assert.equal(hammer.material.uniforms.age.value,0)
    assert.ok(sample(cast,775).y<.34)
    assert.ok(hammer.material.uniforms.age.value>0)
    assert.ok(sample(cast,1000).y<.34)
    const {impact,downTime}=FROST_RULES.skills.grab
    assert.ok(sample(cast,impact+downTime).y>1.7)
    assert.equal(base.visible,false)
    assert.ok(sample(cast,599).distanceTo(held)<1e-6)
  }
  sample(beginBlade(bladeSetup('far'),'grab'),600)
  assert.equal(base.visible,false)
  const airborne=beginBlade(stepFrost(beginBlade(bladeSetup('touch'),'spike'),800),'grab')
  assert.ok(sample(airborne,94).distanceTo(sample(airborne,95))<.012)
  assert.ok(sample(airborne,599).distanceTo(sample(airborne,600))<.005)
  for(const t of [770,773,780])assert.ok(sample(airborne,t).y<.34)
})

test('Slide Cut knocks down and Permafrost then raises the opponent through thaw',()=>{
  const jacton=makeJacton(new Texture())
  function sample(seed,t) {
    const state=stepFrost(seed,t)
    place(jacton,state.rival)
    jacton.pose(state,seed)
    return head(jacton)
  }
  const cut=beginBlade(stepFrost(beginBlade(bladeSetup('near'),'slide'),44),'light')
  assert.ok(sample(cut,439).distanceTo(sample(cut,440))<.008)
  assert.ok(sample(cut,740).y<.33)
  const recovery=stepFrost(cut,cut.player.skill.duration)
  assert.equal(recovery.rival.mode,'down')
  const frost=beginBlade(recovery,'ultimate')
  const risingAtContact=sample(recovery,300)
  assert.ok(sample(frost,300).distanceTo(risingAtContact)<.004)
  const standing=sample(frost,450)
  assert.ok(standing.y>1.7)
  assert.ok(standing.distanceTo(sample(frost,2299))<.004)
  assert.ok(sample(frost,2300).y>1.7)
  assert.equal(stepFrost(frost,2300).rival.mode,'idle')
})
