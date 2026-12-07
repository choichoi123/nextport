import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Texture, Vector3 } from 'three'
import { bladeSetup, beginBlade, stepBlade } from '../lib/frost-blade-drill.mjs'
import { makeJacton } from '../lib/frost-blade-jacton.mjs'
import { FROST_RULES } from '../lib/playground-frost.mjs'

const j=makeJacton(new Texture())
const {cutOff,reaper,skills}=FROST_RULES
const setup=bladeSetup('reaper')
const whiff=stepBlade(stepBlade(setup,setup.jactonCooldowns.reaper),reaper.impact,{moveX:1})
const seed=beginBlade(whiff,'burst')
const at=skills.burst.windup-cutOff.reactionLead
const soles=j.root.getObjectByName('Carbon rubber')
const point=name=>j.root.getObjectByName(name).getWorldPosition(new Vector3())
const silhouette=()=>['Head','hips','Signal tip','wristL','ankleL','ankleR'].map(point)
function pose(ms,cast=seed){
  const state=stepBlade(cast,ms),r=state.rival
  j.root.position.set(r.x,r.groundY,r.z)
  j.root.rotation.y=Math.PI-r.yaw
  j.pose(state,cast)
  j.root.updateMatrixWorld(true)
  return state
}
function continuous(ms,cast){
  pose(ms-.01,cast)
  const before=silhouette()
  pose(ms+48,cast)
  pose(ms,cast)
  silhouette().forEach((v,i)=>assert.ok(v.distanceTo(before[i])<.002))
}

test('Cut Off pivots out of a missed thrust, sinks behind the lead heel and sweeps the blade back',()=>{
  const start=pose(at)
  assert.equal(start.rival.mode,'cutOff')
  assert.notEqual(start.rival.yaw,whiff.rival.yaw)
  continuous(at)
  const mid=pose(at+cutOff.backstep/2),glide=silhouette()
  assert.ok(Math.abs(mid.rival.y-mid.rival.groundY-.045)<.001)
  assert.ok(point('hips').y<.67&&point('Head').y<1.23)
  assert.ok(point('kneeR').y<.54&&point('kneeL').y<.41)
  assert.ok(j.root.worldToLocal(point('ankleR')).z>.49)
  assert.ok(j.root.worldToLocal(point('ankleL')).z<-.46)
  assert.ok(point('Signal tip').y>point('Head').y+.2)
  continuous(at+cutOff.backstep)
  assert.ok(point('hips').y<.52&&point('Head').y<.8)
  assert.ok(point('ankleR').distanceTo(point('ankleL'))>1)
  assert.ok(j.root.worldToLocal(point('Signal tip')).x<-.82)
  const recover=pose(at+cutOff.duration)
  assert.equal(recover.rival.mode,'recover')
  continuous(at+cutOff.duration)
  continuous(recover.rival.modeUntil-seed.now)
  pose(at+cutOff.backstep/2)
  silhouette().forEach((v,i)=>assert.ok(v.distanceTo(glide[i])<1e-7))
})

test('Both soles and the free fingertips touch the surface and hold still as the elbow and knees absorb impact',()=>{
  const v=new Vector3(),glove=[]
  // Check actual skin vertices, including the turned, curled fingertips.
  const bone=soles.skeleton.bones.indexOf(j.root.getObjectByName('gloveL'))
  for(const mesh of j.root.children.filter(o=>o.isSkinnedMesh)){
    const index=mesh.geometry.attributes.skinIndex
    for(let i=0;i<index.count;i++)if(index.getX(i)===bone)glove.push([mesh,i])
  }
  pose(at+cutOff.backstep)
  const contact=['wristL','ankleL','ankleR'].map(point)
  for(let ms=0;ms<=cutOff.duration;ms+=6){
    pose(at+ms)
    const low=[Infinity,Infinity,Infinity]
    for(let i=0;i<soles.geometry.attributes.position.count;i+=11){
      soles.getVertexPosition(i,v)
      const s=v.x<0?0:1
      low[s]=Math.min(low[s],v.y)
    }
    for(const [mesh,i] of glove)low[2]=Math.min(low[2],mesh.getVertexPosition(i,v).y)
    assert.ok(low.every(y=>y>-.002))
    if(ms<cutOff.backstep){
      assert.ok(low[0]<.05&&low[1]<.05)
      assert.ok(point('hips').y<.80&&point('Head').y<1.41)
    }
    assert.ok(j.blade.prop.visible&&!j.blade.left.visible)
    assert.ok(point('Signal tip').y>.65)
    if(ms<cutOff.backstep||ms>cutOff.backstep+42)continue
    assert.ok(low.every(y=>y<.004))
    for(const [i,key] of ['wristL','ankleL','ankleR'].entries())
      assert.ok(point(key).distanceTo(contact[i])<.001)
  }
})

test('Armored hits preserve the pose, while a freeze, grab or lethal hit blends from the interrupted backstep',()=>{
  const wall=FROST_RULES.bound-FROST_RULES.rival.radius
  const pinned={...whiff,rival:{...whiff.rival,x:0,z:-wall},player:{...whiff.player,x:0,z:-wall+1.1}}
  const dying={...whiff,rival:{...whiff.rival,hp:1}}
  for(const [source,action,mode] of [[whiff,'burst','cutOff'],[whiff,'ultimate','frozen'],
    [pinned,'grab','held'],[dying,'burst','cutOff']]){
    const cast=beginBlade(source,action),t=skills[action].windup
    assert.equal(pose(t-.01,cast).rival.mode,'cutOff')
    const hit=pose(t,cast)
    assert.equal(hit.rival.mode,mode)
    if(action==='burst')assert.ok(hit.lastPlayerEvent.armored)
    continuous(t,cast)
    if(source===dying){
      assert.equal(pose(skills[action].duration,cast).phase,'win')
      assert.ok(point('Head').y<.28)
    }
  }
})
