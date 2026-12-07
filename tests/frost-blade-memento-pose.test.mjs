import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Texture, Vector3 } from 'three'
import { bladeSetup, beginBlade, stepBlade, mementoCombos } from '../lib/frost-blade-drill.mjs'
import { makeJacton } from '../lib/frost-blade-jacton.mjs'
import { makeLouise } from '../lib/frost-blade-louise.mjs'
import { FROST_RULES } from '../lib/playground-frost.mjs'

const jacton=makeJacton(new Texture()),louise=makeLouise(new Texture())
const rule=FROST_RULES.memento
const hoist=rule.windup+rule.carryDuration,slam=hoist+rule.slamHitOffset
const joint=name=>jacton.root.getObjectByName(name).getWorldPosition(new Vector3())
const fist=s=>jacton.gripPosition(s,new Vector3())
const silhouette=()=>[joint('Head'),joint('hips'),joint('ankleR'),joint('ankleL'),fist(-1),fist(1)]

function start(place='memento'){
  const seed=bladeSetup(place)
  for(let state=seed;state.now<5000;state=stepBlade(state,40)){
    if(state.rival.mode==='mementoReach')return stepBlade(seed,state.rival.modeSince)
  }
  throw new Error(place)
}
function pose(seed,t,input){
  const state=stepBlade(seed,t,input)
  const {rival:r,player:p}=state
  for(const [actor,a] of [[louise,p],[jacton,r]]){
    actor.root.position.set(a.x,a===r?a.groundY:a.y,a.z)
    actor.root.rotation.y=Math.PI-a.yaw
  }
  const age=p.mode==='ready'?-1:state.now-p.modeSince
  louise.pose(age,null,0,p.mode,state,null,age,0,seed)
  jacton.pose(state,seed,louise)
  return state
}

test('Memento opens both arms, grips each lapel through the rush and drives the hands down at impact',()=>{
  const diagonal=start()
  diagonal.player.x+=.68
  diagonal.player.yaw=2.1
  for(const seed of [start(),diagonal,start('mementoWall'),...mementoCombos.map(start)]){
    pose(seed,40)
    assert.ok(fist(-1).distanceTo(fist(1))>1.04)
    assert.ok(joint('hips').y<.79)
    assert.ok(!jacton.blade.prop.visible && jacton.blade.left.visible)
    const leather=jacton.blade.left.geometry
    assert.ok(leather.drawRange.count<leather.index.count)

    const caught=pose(seed,rule.windup)
    assert.equal(caught.rival.mode,'mementoCarry')
    if(seed.jactonPattern===mementoCombos[1])assert.ok(caught.rival.grabbedAirborne)
    const first=silhouette()
    for(let t=hoist+68;t>=rule.windup;t-=5){
      pose(seed,t)
      for(const s of [-1,1]){
        assert.ok(fist(s).distanceTo(louise.collarPosition(-s,new Vector3()))<.002)
      }
    }
    pose(seed,rule.windup)
    silhouette().forEach((v,i)=>assert.ok(v.distanceTo(first[i])<1e-7))
    pose(seed,hoist)
    assert.ok(fist(-1).y>1.85&&fist(1).y>1.85)
    assert.ok(pose(seed,slam).lastRivalEvent.damage>0)
    assert.ok(joint('hips').y<.66&&fist(-1).y<.52&&fist(1).y<.52)
    pose(seed,rule.duration+35)
    assert.ok(jacton.blade.prop.visible&&!jacton.blade.left.visible)
    assert.equal(leather.drawRange.count,Infinity)
  }
})

test('The driving foot holds its footprint; soles clear the floor and the strides stop at the wall',()=>{
  const seed=start()
  for(const [key,t] of [['ankleR',95],['ankleL',268]]){
    pose(seed,t)
    const planted=joint(key)
    pose(seed,t+40)
    assert.ok(joint(key).distanceTo(planted)<.002)
  }
  const wall=start('mementoWall')
  pose(wall,340)
  const right=joint('ankleR'),left=joint('ankleL')
  pose(wall,slam)
  assert.ok(Math.abs(joint('ankleR').z-right.z)<.002)
  assert.ok(Math.abs(joint('ankleL').z-left.z)<.002)
  const soles=jacton.root.getObjectByName('Carbon rubber'),vertex=new Vector3()
  for(const source of [seed,wall,start('mementoDown')]){
    for(let t=0;t<=rule.duration+145;t+=12){
      pose(source,t)
      jacton.root.updateMatrixWorld(true)
      for(let i=0;i<soles.geometry.attributes.position.count;i+=29)
        assert.ok(soles.getVertexPosition(i,vertex).y>-.003)
    }
  }
})

test('A miss reaches out with both hands, sinks and recovers. Lethal impact releases the grip',()=>{
  for(const [seed,input] of [[start('mementoDown')],[start(),{moveZ:1}]]){
    const state=pose(seed,180,input)
    assert.equal(state.rival.mode,'mementoMiss')
    for(const s of [-1,1])assert.ok(fist(s).z-state.rival.z>1.04)
    pose(seed,265,input)
    assert.ok(joint('hips').y<.71&&fist(1).y<.68)
    pose(seed,rule.duration,input)
    assert.ok(jacton.blade.prop.visible&&joint('hips').y>.9)
  }
  const seed=start()
  seed.player.hp=1
  const loss=pose(seed,slam)
  assert.equal(loss.phase,'loss')
  jacton.pose({...loss,now:loss.now+340},seed,louise)
  assert.ok(jacton.blade.prop.visible&&joint('hips').y>.9)
})

test('Linked casts and an interrupted grab inherit the previous hands, shoulders and boots on seeks',()=>{
  function check(seed,at){
    pose(seed,at-.01)
    const before=silhouette()
    pose(seed,at+45)
    pose(seed,at)
    silhouette().forEach((v,i)=>assert.ok(v.distanceTo(before[i])<.003))
  }
  for(const order of mementoCombos){
    const seed=bladeSetup(order),grab=start(order)
    check(seed,grab.now)
    if(order===mementoCombos[0])check(seed,stepBlade(grab,rule.duration).rival.modeUntil)
  }
  for(const action of ['freeze','light']){
    const prep=bladeSetup('memento'),at=FROST_RULES.skills[action].windup
    const seed=beginBlade(stepBlade(prep,prep.jactonCooldowns.memento+86-at),action)
    assert.equal(stepBlade(seed,at-.01).rival.mode,'mementoReach')
    check(seed,at)
    pose(seed,at+150)
    assert.ok(jacton.blade.prop.visible)
  }
})
