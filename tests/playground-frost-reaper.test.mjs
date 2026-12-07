import test from 'node:test'
import assert from 'node:assert/strict'
import { createFrost, FROST_RULES, stepFrost } from '../lib/playground-frost.mjs'

const { reaper,skills } = FROST_RULES
const near = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-7,`${actual} != ${expected}`)
const start = () => stepFrost(createFrost('reaper'),160)
const thrust = () => stepFrost(start(),reaper.windup)
const opened = () => stepFrost(thrust(),reaper.thrustDuration)

test('Reaper advances three floor units and alternates through exactly three cuts after contact',()=>{
  const windup=start()
  assert.equal(windup.rival.mode,'reaperWindup')
  assert.equal(windup.rival.maxHp,FROST_RULES.maxJactonHp)
  const thrusting=stepFrost(windup,reaper.windup)
  assert.equal(thrusting.rival.mode,'reaperThrust')
  const first=stepFrost(thrusting,reaper.thrustDuration)
  near(Math.hypot(first.rival.x-windup.rival.x,first.rival.z-windup.rival.z),reaper.advanceDistance)
  assert.equal(first.rival.mode,'reaperSlash')
  assert.equal(first.lastRivalEvent.type,'rivalHit')
  assert.equal(first.lastRivalEvent.stage,'thrust')
  assert.equal(first.lastRivalEvent.at-windup.rival.modeSince,skills.light.windup)
  assert.equal(first.rival.modeUntil-windup.rival.modeSince,skills.light.duration)
  assert.equal(first.player.hp,windup.player.hp-reaper.thrustDamage)

  let before=first
  for(const [index,damage] of reaper.slashDamage.entries()) {
    const at=first.rival.modeSince+reaper.slashHitOffset+index*reaper.slashInterval
    const ready=stepFrost(before,at-before.now-1)
    assert.strictEqual(ready.lastRivalEvent,before.lastRivalEvent)
    const struck=stepFrost(ready,1)
    assert.equal(struck.lastRivalEvent.stage,'slash')
    assert.equal(struck.lastRivalEvent.strike,index+1)
    assert.equal(struck.lastRivalEvent.at,at)
    assert.equal(struck.lastRivalEvent.reaction,'stagger')
    assert.equal(struck.player.hp,before.player.hp-damage)
    before=struck
  }
  const recovery=stepFrost(before,before.rival.modeUntil-before.now)
  assert.strictEqual(recovery.lastRivalEvent,before.lastRivalEvent)
  assert.equal(recovery.rival.mode,'recover')
  assert.equal(recovery.player.reaction,'stagger')
  const recovered=stepFrost(recovery,reaper.stagger)
  assert.equal(recovered.player.mode,'ready')
  near(recovered.player.x,windup.player.x)
  near(recovered.player.z,windup.player.z)
})

test('sidestepping through the lunge leaves a straight, full-length missed thrust and no cuts',()=>{
  const winding=start()
  const shifted=stepFrost(winding,reaper.windup,{moveX:1})
  assert.equal(shifted.rival.yaw,winding.rival.yaw)
  const missed=stepFrost(shifted,reaper.thrustDuration,{moveX:1})
  assert.equal(missed.lastRivalEvent.type,'rivalMiss')
  assert.equal(missed.lastRivalEvent.stage,'thrust')
  assert.equal(missed.player.hp,winding.player.hp)
  assert.equal(missed.rival.mode,'reaperMiss')
  near(missed.rival.x,winding.rival.x)
  near(missed.rival.z-winding.rival.z,reaper.advanceDistance)
  const afterCast=stepFrost(missed,missed.rival.modeUntil-missed.now)
  assert.equal(afterCast.rival.mode,'recover')
  const afterward=stepFrost(afterCast,reaper.recover-1)
  assert.strictEqual(afterward.lastRivalEvent,missed.lastRivalEvent)
})

test('cuts independently hit both wide flanks while excluding farther sides, behind and elevated targets',()=>{
  const first=opened()
  for(const [lateral,forward,height,hit] of [
    [-reaper.slashHalfWidth+.05,1,0,true],
    [reaper.slashHalfWidth-.05,1,0,true],
    [reaper.slashHalfWidth+.05,1,0,false],
    [0,-1,0,false],
    [0,1,reaper.verticalReach+.1,false],
  ]) {
    const shifted={...first,player:{...first.player,x:first.rival.x+lateral,z:first.rival.z+forward,y:height,groundY:height}}
    const cut=stepFrost(shifted,reaper.slashHitOffset)
    assert.equal(cut.lastRivalEvent.type,hit?'rivalHit':'rivalMiss',`${lateral}, ${forward}, ${height}`)
    assert.equal(cut.lastRivalEvent.stage,'slash')
    assert.equal(cut.lastRivalEvent.strike,1)
    assert.equal(cut.player.hp,first.player.hp-(hit?reaper.slashDamage[0]:0))
  }
  const firstCut=stepFrost(first,reaper.slashHitOffset)
  const nearEdge={...firstCut,player:{...firstCut.player,z:firstCut.rival.z+reaper.slashReach-.1}}
  const secondCut=stepFrost(nearEdge,reaper.slashInterval,{moveZ:1})
  const escaped=stepFrost(secondCut,reaper.slashInterval,{moveZ:1})
  assert.equal(secondCut.lastRivalEvent.type,'rivalHit')
  assert.equal(escaped.lastRivalEvent.type,'rivalMiss')
  assert.equal(escaped.lastRivalEvent.strike,3)
})

test('diagonal thrust stops at the first wall and cannot strike onto the elevated platform',()=>{
  const initial=thrust()
  const wall={...initial,
    rival:{...initial.rival,x:8,z:6,yaw:Math.PI/4},
    player:{...initial.player,x:6,z:6},
  }
  const stopped=stepFrost(wall,reaper.thrustDuration)
  const limit=FROST_RULES.bound-FROST_RULES.rival.radius
  near(stopped.rival.x,limit)
  near(stopped.rival.z,6-(limit-8))
  assert.equal(stopped.lastRivalEvent.type,'rivalMiss')
  const {platform}=FROST_RULES
  const elevated={...initial,
    rival:{...initial.rival,x:platform.x,z:2.5,yaw:0},
    player:{...initial.player,x:platform.x,z:1.1,y:platform.height,groundY:platform.height},
  }
  const below=stepFrost(elevated,reaper.thrustDuration)
  assert.ok(below.rival.z>platform.depth/2)
  assert.equal(below.rival.y,0)
  assert.equal(below.lastRivalEvent.type,'rivalMiss')
})

test('freezing or grabbing the rival cancels Reaper without scheduling any cuts',()=>{
  const charging=stepFrost(createFrost('reaper'),100,{action:'ultimate'})
  const frozen=stepFrost(charging,skills.ultimate.windup-100)
  assert.equal(frozen.rival.mode,'frozen')
  assert.equal(frozen.lastPlayerEvent.interrupted,true)
  assert.equal(stepFrost(frozen,800).lastRivalEvent,null)

  const winding=start()
  const nearRival={...winding,rival:{...winding.rival,z:winding.player.z-1.05}}
  const caught=stepFrost(nearRival,skills.grab.windup,{action:'grab'})
  assert.equal(caught.rival.mode,'held')
  assert.equal(caught.lastPlayerEvent.interrupted,true)
  assert.equal(stepFrost(caught,skills.grab.duration).lastRivalEvent,null)
})

test('frame partitioning resolves the same four hits and a dead attacker stops the slash sequence',()=>{
  const first=opened()
  const duration=first.rival.modeUntil-first.now
  const once=stepFrost(first,duration)
  let subdivided=first
  for(let advanced=0;advanced<duration;advanced+=13) subdivided=stepFrost(subdivided,Math.min(13,duration-advanced))
  assert.deepEqual(subdivided.lastRivalEvent,once.lastRivalEvent)
  assert.equal(subdivided.player.hp,once.player.hp)
  assert.equal(subdivided.rival.mode,once.rival.mode)
  const dead={...first,rival:{...first.rival,hp:0}}
  const finishing=stepFrost(dead,reaper.stagger+1)
  assert.equal(finishing.phase,'win')
  assert.strictEqual(finishing.lastRivalEvent,first.lastRivalEvent)
})
