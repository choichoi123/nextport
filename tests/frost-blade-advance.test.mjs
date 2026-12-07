import test from 'node:test'
import assert from 'node:assert/strict'
import {bladeSetup,stepBlade} from '../lib/frost-blade-drill.mjs'
import {FROST_RULES as rules} from '../lib/playground-frost.mjs'

const {reaper,memento,gridSize}=rules
const travel=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`)
const start=(s,name)=>stepBlade(s,s.jactonCooldowns[name])

test('excluding the chase, both advance three squares while only Memento carries Louise',()=>{
  const thrust=stepBlade(start(bladeSetup('reaper'),'reaper'),reaper.windup)
  const hold=stepBlade(start(bladeSetup('memento'),'memento'),memento.windup)
  assert.equal(thrust.rival.mode,'reaperThrust')
  assert.equal(hold.rival.mode,'mementoCarry')
  for(const f of [.5,1]){
    const r=stepBlade(thrust,f*reaper.thrustDuration),m=stepBlade(hold,f*memento.carryDuration)
    const distance=f*3*gridSize
    near(travel(thrust.rival,r.rival),distance)
    near(travel(thrust.player,r.player),0)
    near(travel(hold.rival,m.rival),distance)
    near(travel(hold.player,m.player),distance)
    near(travel(m.player,m.rival),travel(hold.player,hold.rival))
  }
})

test('a stationary thrust stays put and a closer opponent blocks a moving thrust',()=>{
  const still=start(bladeSetup('stationary'),'reaper')
  near(travel(still.rival,stepBlade(still,reaper.impact).rival),0)
  const s=bladeSetup('reaper')
  s.rival.z=s.player.z-2
  const thrust=stepBlade(start(s,'reaper'),reaper.windup)
  for(const tick of [16,reaper.thrustDuration]){
    let end=thrust
    while(end.now<thrust.rival.modeUntil)end=stepBlade(end,Math.min(tick,thrust.rival.modeUntil-end.now))
    assert.equal(end.lastRivalEvent.type,'rivalHit')
    assert.ok(travel(thrust.rival,end.rival)>0)
    // A colliding substep is rejected, so the exact final gap can vary.
    assert.ok(travel(end.rival,end.player)>=rules.rival.radius+rules.player.radius-1e-7)
    near(travel(thrust.player,end.player),0)
  }
})

test('Reaper stops at the wall and Memento stops both when Louise reaches it',()=>{
  const s=bladeSetup('reaper')
  s.player.z=8.5
  s.rival.z=6
  const whiff=stepBlade(start(s,'reaper'),reaper.impact,{moveX:1})
  assert.equal(whiff.lastRivalEvent.type,'rivalMiss')
  near(whiff.rival.z,rules.bound-rules.rival.radius)
  const hold=stepBlade(start(bladeSetup('mementoWall'),'memento'),memento.windup)
  const floor=stepBlade(hold,memento.carryDuration+memento.slamHitOffset)
  assert.equal(floor.player.mode,'down')
  near(floor.player.z,rules.bound-rules.player.radius)
  near(travel(hold.player,floor.player),.95)
  near(travel(hold.rival,floor.rival),.95)
})
