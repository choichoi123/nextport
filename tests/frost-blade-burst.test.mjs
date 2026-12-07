import assert from 'node:assert/strict'
import test from 'node:test'
import { Group,Matrix4,PerspectiveCamera,Scene,Texture,Vector3 } from 'three'
import { beginBlade,bladeSetup,bladeReview,stepBlade } from '../lib/frost-blade-drill.mjs'
import { createFrostBurst,createShardSampler } from '../lib/frost-blade-burst.mjs'
import { createBladeFx } from '../lib/frost-blade-fx.mjs'
import { makeJacton } from '../lib/frost-blade-jacton.mjs'
import { makeLouise } from '../lib/frost-blade-louise.mjs'
import { FROST_RULES } from '../lib/playground-frost.mjs'

function shardTip(shards,index){
  const instance=new Matrix4()
  shards.getMatrixAt(index,instance)
  return new Vector3(-.022,0,.96).applyMatrix4(instance).applyMatrix4(shards.matrixWorld)
}

test('revolver visual pulses follow packets and tolerate reverse seeking and switching skill',()=>{
  const root=new Group(), hand=new Group(), scene=new Scene()
  root.add(hand)
  hand.position.set(-.1,1.24,.68)
  const draw=createFrostBurst(scene,{root,hand,pose(){}})
  const fx=scene.children[0]
  const count=()=>fx.children.filter(g=>g.isGroup&&g.visible).length
  for(const [place,shots] of [['near',3],['center',2],['far',1],['outside',1]]){
    const cast=beginBlade(bladeSetup(place),'burst')
    draw(bladeReview(cast,322),cast,322)
    assert.equal(count(),shots)
    draw(bladeReview(cast,250),cast,250)
    assert.equal(count(),1)
    draw(bladeReview(cast,100),cast,100)
    assert.equal(count(),0)
    draw(bladeReview(cast,600),cast,600)
    assert.equal(fx.visible,false)
  }
  const cast=beginBlade(bladeSetup('near'),'freeze')
  draw(bladeReview(cast,322),cast,322)
  assert.equal(fx.visible,false)
})

test('each packet has three raised shards above the aimed bolt in world space, even when facing backwards',()=>{
  const root=new Group(), hand=new Group(), scene=new Scene()
  root.add(hand)
  hand.position.set(0,1.24,.68)
  const draw=createFrostBurst(scene,{root,hand,pose(){}})
  const shots=scene.children[0].children.filter(o=>o.isGroup)
  assert.equal(shots.length,3)
  for(const yaw of [0,.02,Math.PI/4,Math.PI/2,Math.PI,-Math.PI/2,-.73]){
    const setup=bladeSetup('near'),{player,rival}=setup
    player.yaw=yaw
    rival.x=player.x+Math.sin(yaw)*1.45
    rival.z=player.z-Math.cos(yaw)*1.45
    root.position.set(player.x,player.y,player.z)
    root.rotation.y=Math.PI-yaw
    const cast=beginBlade(setup,'burst')
    for(const [packet,t] of [250,286,322].entries()){
      const state=bladeReview(cast,t)
      draw(state,cast,t)
      const shot=shots[packet]
      assert.equal(shot.visible,true)
      const shards=shot.children.find(o=>o.isInstancedMesh)
      assert.equal(shards.count,22)
      shards.updateWorldMatrix(true,false)
      const tip=index=>shardTip(shards,index)
      const core=tip(0)
      assert.ok(core.distanceTo(new Vector3(rival.x,rival.y+1.17,rival.z))<.11)
      // The shot can roll around its axis as it tracks the target. Positive
      // local Y alone does not prove that these tips fan upward on screen.
      const rises=()=>[19,20,21].map(i=>tip(i).y-core.y)
      const peak=Math.max(...rises())
      assert.ok(Math.min(...rises())>.25 && peak>.4)
      const saved=shards.instanceMatrix.array.slice()
      draw(bladeReview(cast,t+108),cast,t+108)
      shards.updateWorldMatrix(true,false)
      assert.ok(Math.max(...rises())>peak+.15)
      draw(state,cast,t)
      assert.deepEqual(shards.instanceMatrix.array,saved)
    }
  }
})

test('core and hit flare meet the posed torso on each Cut Off packet while the spray stays high',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(36,1.6,.05,65)
  const louise=makeLouise(new Texture()),jacton=makeJacton(new Texture())
  const burst=createFrostBurst(scene,louise),contact=createBladeFx(scene,louise)
  const sample=createShardSampler(jacton,louise)
  const shots=scene.children[0].children.filter(o=>o.isGroup)
  const flare=scene.children.find(o=>o.isSprite)
  const miss=stepBlade(stepBlade(bladeSetup('reaper'),820),250,{moveX:1})
  const z=-FROST_RULES.bound+FROST_RULES.rival.radius
  const wall={...miss,rival:{...miss.rival,x:0,z},player:{...miss.player,x:0,z:z+1.1}}
  assert.deepEqual(sample(beginBlade(bladeSetup('outside'),'burst')),[])
  for(const setup of [wall,miss,bladeSetup('near'),bladeSetup('frozen')]){
    const cast=beginBlade(setup,'burst')
    const hits=sample(cast)
    if(setup===wall)assert.equal(hits.length,3)
    assert.ok(hits.length)
    const indices=Array.from(hits.keys())
    for(const i of [...indices,...indices.reverse()]){
      const t=250+36*i,state=bladeReview(cast,t),ev=state.lastPlayerEvent
      assert.equal(sample(cast),hits)
      for(const [actor,unit] of [[louise,state.player],[jacton,state.rival]]){
        actor.root.position.set(unit.x,actor===jacton?unit.groundY:unit.y,unit.z)
        actor.root.rotation.y=Math.PI-unit.yaw
      }
      louise.pose(t,null,0,'burst',state)
      jacton.pose(state,cast,louise)
      const chest=jacton.root.getObjectByName('chest').localToWorld(new Vector3(0,.08,0))
      camera.position.set(-3,2,state.rival.z+4)
      camera.lookAt(state.rival.x,1,state.rival.z)
      camera.updateMatrixWorld()
      burst(state,cast,t,ev,camera,false,hits)
      contact(state,cast,t,ev,camera,false,hits)
      const shards=shots[i].children.find(o=>o.isInstancedMesh)
      shards.updateWorldMatrix(true,false)
      const core=shardTip(shards,0)
      assert.ok(core.distanceTo(chest)<.00001)
      if(setup===wall&&i>0)assert.ok(core.y<.80)
      for(const j of [19,20,21])assert.ok(shardTip(shards,j).y>=ev.y+1.42)
      // The sprite is pulled towards the camera for visibility, but
      // that offset must not displace the impact on screen.
      assert.ok(flare.visible)
      const a=core.project(camera),b=flare.position.clone().project(camera)
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.00001)
    }
  }
})
