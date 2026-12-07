import test from 'node:test'
import assert from 'node:assert/strict'
import { Texture, Vector3 } from 'three'
import { makeJacton } from '../lib/frost-blade-jacton.mjs'
import {
  beginBlade,bladeSetup,captureCast,placements,replayCast,stepBlade,
} from '../lib/frost-blade-drill.mjs'
import { FROST_RULES,frostFloorAt,stepFrost } from '../lib/playground-frost.mjs'

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const {skills,bound,player,rival}=FROST_RULES

test('stepping is opt-in and the original training placements retain their judgments',()=>{
  assert.ok(placements.includes('steps'))
  for(const place of placements.filter(name=>name!=='steps')){
    const start=bladeSetup(place)
    const move={moveX:.2,moveZ:-.5}
    assert.deepEqual(stepBlade(start,360,move),stepFrost(start,360,move))
    const seed=beginBlade(start,'light')
    assert.deepEqual(stepBlade(seed,skills.light.windup),stepFrost(seed,skills.light.windup))
  }
})

test('Jacton walks, runs, sidesteps, backs away, turns and brakes without attacking',()=>{
  let state=bladeSetup('steps')
  const moving=[]
  for(let t=0;t<15000;t+=40){
    const prev=state.rival
    state=stepBlade(state,40)
    const r=state.rival
    assert.equal(r.mode,'idle')
    assert.equal(state.player.hp,FROST_RULES.maxPlayerHp)
    assert.equal(state.jactonImpacts,null)
    if(gap(prev,r)>.001) moving.push(r.motion)
  }
  const has=testMotion=>moving.some(testMotion)
  assert.ok(has(m=>m.z>.7 && m.run<.2 && m.stride>.25),'walk')
  assert.ok(has(m=>m.z>.7 && m.run>.7 && m.stride>.5),'run')
  assert.ok(has(m=>Math.abs(m.x)>.8),'sidestep')
  assert.ok(has(m=>m.z<-.7),'retreat')
  assert.ok(has(m=>Math.abs(m.x)>.25 && m.z>.25),'diagonal approach')
  assert.ok(has(m=>Math.abs(m.turn)>.05),'turn')
  assert.ok(has(m=>m.brake>.1),'brake')
})

test('the story approach alternates diagonal steps while facing Louise and plants smoothly for the first tell',()=>{
  let state=bladeSetup('story'),reference=structuredClone(state)
  const leads=new Set()
  const rig=makeJacton(new Texture())
  const pose=s=>{
    rig.pose(s)
    return ['ankleL','ankleR','Head'].map(name=>rig.root.getObjectByName(name).getWorldPosition(new Vector3()))
  }
  while(state.rival.mode==='chase'&&state.now<2500){
    const previous=state
    state=stepBlade(previous,10)
    reference=stepFrost(reference,10)
    const r=state.rival, p=state.player
    assert.deepEqual([r.x,r.z,r.mode],[reference.rival.x,reference.rival.z,reference.rival.mode])
    assert.ok(gap(previous.rival,r)<=rival.speed*10+1e-8)
    if(r.motion.label==='diagonal'&&r.motion.run>.7&&r.motion.z>.6)
      leads.add(Math.sign(r.motion.x))
    if(r.mode==='chase') {
      assert.ok(Math.cos(r.yaw-Math.atan2(p.x-r.x,r.z-p.z))>.999,'keeps sight of the player')
    } else {
      assert.equal(r.mode,'jactonTell')
      const lastStep=pose(previous),planted=pose(state)
      lastStep.forEach((joint,i)=>assert.ok(joint.distanceTo(planted[i])<.12,'continuous from the running pose'))
    }
  }
  assert.deepEqual(leads,new Set([1,-1]))
  assert.equal(state.rival.jactonIntent,'reaper')
})

test('the moving opponent respects the other body, walls and raised platform',()=>{
  let state=bladeSetup('steps')
  for(const [moveX,moveZ] of [[0,-1],[1,0],[0,1],[-1,-1],[-1,0],[0,1],[1,1]]){
    for(let t=0;t<4000;t+=40){
      state=stepBlade(state,40,{moveX,moveZ})
      const r=state.rival
      assert.ok(Math.max(Math.abs(r.x),Math.abs(r.z))<=bound-rival.radius+1e-6)
      assert.ok(gap(r,state.player)>=player.radius+rival.radius-1e-6)
      assert.equal(frostFloorAt(r.x,r.z),0)
    }
  }
  // Put the ledge directly between them. The approach must stop at
  // its far lip, with the feet settling instead of running in place.
  const {platform}=FROST_RULES
  const blocked=bladeSetup('steps')
  blocked.player.x=blocked.rival.x=platform.x
  blocked.player.z=platform.z+platform.depth/2+1
  blocked.rival.z=platform.z-platform.depth/2-1
  const {rival:r}=stepBlade(blocked,3000)
  const edge=platform.z-platform.depth/2
  assert.ok(r.z<edge && r.z>edge-.05)
  assert.equal(r.groundY,0)
  assert.ok(r.motion.stride<.01)
})

function approach() {
  let state=bladeSetup('steps')
  while(state.now<15000){
    state=stepBlade(state,20)
    const {motion}=state.rival
    if(gap(state.player,state.rival)<3 && motion.z>.7 && motion.stride>.5)return state
  }
  assert.fail('Jacton did not approach Louise')
}

test('freezing stops the approach at contact, then Jacton resumes after thaw',()=>{
  const seed=beginBlade(approach(),'ultimate')
  const {windup,damage,freezeTime}=skills.ultimate
  const frozen=stepBlade(seed,windup)
  assert.ok(gap(seed.rival,frozen.rival)>.01)
  assert.equal(frozen.rival.mode,'frozen')
  assert.equal(frozen.rival.hp,seed.rival.hp-damage)
  const last=stepBlade(frozen,freezeTime-1)
  assert.equal(last.rival.mode,'frozen')
  assert.equal(gap(frozen.rival,last.rival),0)
  const thawed=stepBlade(last,1)
  assert.equal(thawed.rival.mode,'idle')
  assert.ok(gap(thawed.rival,stepBlade(thawed,1500).rival)>.05)
})

test('seeking a moving Iceberg target reproduces the approach, launch, down and recovery',()=>{
  const start=approach()
  const {windup,launchTime,downTime,damage}=skills.spike
  const point=stepBlade(start,windup).rival
  const seed=beginBlade(start,'spike',point)
  const initial=structuredClone(seed)
  const clip=captureCast(seed)
  let live=seed
  // Record uneven frames straddling the hit, as in the live drill.
  for(const ms of [49,117,222,windup-8,windup+19,527,800]){
    live=stepBlade(live,seed.now+ms-live.now)
    clip.frames.push({state:live})
  }
  const at=ms=>replayCast(clip,ms).state.rival
  const hit=at(windup)
  assert.equal(hit.mode,'launch')
  assert.equal(hit.hp,seed.rival.hp-damage)
  assert.equal(at(windup+launchTime).mode,'down')
  assert.equal(at(windup+launchTime+downTime).mode,'idle')
  assert.equal(at(windup-1).mode,'idle')
  assert.deepEqual(at(139),stepBlade(clip.frames[1].state,22).rival)
  assert.deepEqual(at(windup),hit)
  assert.deepEqual(seed,initial)
})
