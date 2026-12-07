import test from 'node:test'
import assert from 'node:assert/strict'
import { createFrost, frostFloorAt, FROST_RULES, stepFrost } from '../lib/playground-frost.mjs'

const { memento,paradox,reaper } = FROST_RULES
const practice = jactonPattern => createFrost('memento',{jactonPattern})
const horizontalDistance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
const near = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-7,`${actual} != ${expected}`)
const toBoundary = state => stepFrost(state,state.rival.modeUntil-state.now)

function waitForMode(state,mode) {
  for(let tick=0;tick<500;tick++) {
    if(state.rival.mode===mode) return state
    state=stepFrost(state,5)
  }
  assert.fail(`The rival never entered ${mode}`)
}

test('Memento holds both ground coordinates, carries three squares, then downs without post-slam movement',()=>{
  const reach=waitForMode(practice(),'mementoReach')
  const before=stepFrost(reach,reach.rival.modeUntil-reach.now-1)
  assert.equal(before.lastRivalEvent,null)
  const caught=stepFrost(before,1)
  assert.equal(caught.rival.mode,'mementoCarry')
  assert.equal(caught.player.mode,'mementoHeld')
  assert.equal(caught.lastRivalEvent.type,'rivalHit')
  assert.equal(caught.lastRivalEvent.stage,'catch')
  assert.equal(caught.lastRivalEvent.grabbedAirborne,false)
  assert.equal(caught.player.hp,reach.player.hp)
  const slam=stepFrost(caught,memento.carryDuration,{moveX:1,moveZ:-1,action:'freeze'})
  assert.equal(slam.rival.mode,'mementoSlam')
  assert.equal(slam.player.mode,'mementoHeld')
  near(horizontalDistance(slam.rival,caught.rival),reaper.advanceDistance)
  near(horizontalDistance(slam.player,caught.player),reaper.advanceDistance)
  near(horizontalDistance(slam.rival,slam.player),horizontalDistance(caught.rival,caught.player))
  const almost=stepFrost(slam,memento.slamHitOffset-1)
  assert.strictEqual(almost.lastRivalEvent,caught.lastRivalEvent)
  const impact=stepFrost(almost,1)
  assert.equal(impact.lastRivalEvent.stage,'slam')
  assert.equal(impact.lastRivalEvent.damage,memento.damage)
  assert.equal(impact.player.mode,'down')
  assert.equal(impact.player.y,impact.player.groundY)
  assert.equal(impact.player.velocityY,0)
  assert.equal(impact.player.hp,reach.player.hp-memento.damage)
  assert.equal(horizontalDistance(impact.player,slam.player),0)
  const recovery=stepFrost(impact,memento.downTime,{moveX:-1,moveZ:1})
  assert.equal(horizontalDistance(recovery.player,impact.player),0)
  assert.equal(recovery.player.mode,'ready')
})

test('a missed Memento stays in its failure pose and causes neither carry nor damage',()=>{
  const reach=waitForMode(practice(),'mementoReach')
  for(const offset of [{x:1.3},{y:memento.reachHeight+.25,groundY:memento.reachHeight+.25}]) {
    const outside={...reach,player:{...reach.player,...offset}}
    const missed=toBoundary(outside)
    assert.equal(missed.lastRivalEvent.type,'rivalMiss')
    assert.equal(missed.lastRivalEvent.stage,'catch')
    assert.equal(missed.rival.mode,'mementoMiss')
    assert.equal(missed.rival.modeUntil-reach.rival.modeSince,memento.duration)
    const recovered=toBoundary(missed)
    assert.equal(recovered.rival.mode,'recover')
    assert.equal(horizontalDistance(recovered.rival,outside.rival),0)
    assert.equal(horizontalDistance(recovered.player,outside.player),0)
    assert.equal(recovered.player.hp,outside.player.hp)
    assert.strictEqual(recovered.lastRivalEvent,missed.lastRivalEvent)
  }
})

test('a story Memento into Paradox returns Louise to the ground when Reaper is on cooldown',()=>{
  const duel=createFrost(undefined,{publicDuel:true})
  duel.player.z=1
  duel.rival.z=0
  duel.jactonCooldowns.paradox=500
  duel.jactonCooldowns.reaper=10000
  const grab=waitForMode(duel,'mementoSlam')
  const slam=stepFrost(grab,memento.slamHitOffset)
  assert.equal(slam.player.mode,'down')
  const leap=waitForMode(slam,'paradoxLeap')
  const air=toBoundary(leap)
  assert.equal(air.player.mode,'launch')
  assert.ok(air.now<slam.player.modeUntil)
  const floor=stepFrost(air,air.player.modeUntil-air.now)
  assert.equal(floor.lastRivalEvent.action,'paradox')
  assert.equal(floor.lastRivalEvent.strike,paradox.slashCount)
  assert.equal(floor.player.mode,'down')
  assert.equal(floor.player.modeUntil-floor.now,paradox.comboDownTime)
  assert.equal(stepFrost(floor,paradox.comboDownTime).player.mode,'ready')
})

test('Memento misses a downed player within reach and leaves their recovery alone',()=>{
  const reach=waitForMode(practice(),'mementoReach')
  assert.equal(toBoundary(reach).lastRivalEvent.type,'rivalHit')
  const recoveryAt=reach.now+memento.downTime
  const downed={...reach,player:{...reach.player,mode:'down',modeSince:reach.now,modeUntil:recoveryAt}}
  const missed=toBoundary(downed)
  assert.equal(missed.lastRivalEvent.type,'rivalMiss')
  assert.equal(missed.lastRivalEvent.stage,'catch')
  assert.equal(missed.rival.mode,'mementoMiss')
  assert.equal(missed.player.mode,'down')
  assert.equal(missed.player.modeUntil,recoveryAt)
  assert.equal(missed.player.hp,downed.player.hp)
})

test('Memento carry respects both fighters’ wall and platform boundaries',()=>{
  const hold=toBoundary(waitForMode(practice(),'mementoReach'))
  const atWall={...hold,rival:{...hold.rival,z:6.8},player:{...hold.player,z:8}}
  const wall=toBoundary(atWall)
  near(wall.player.z,FROST_RULES.bound-FROST_RULES.player.radius)
  near(wall.player.z-wall.rival.z,atWall.player.z-atWall.rival.z)

  const atPlatform={...hold,rival:{...hold.rival,x:1.9,z:0,yaw:Math.PI/2},player:{...hold.player,x:3.1,z:0}}
  const platform=toBoundary(atPlatform)
  assert.equal(frostFloorAt(platform.player.x,platform.player.z),0)
  assert.ok(platform.player.x>3.99 && platform.player.x<4)
  near(horizontalDistance(platform.rival,atPlatform.rival),horizontalDistance(platform.player,atPlatform.player))
})

test('both complete four-skill sequences preserve the air follow-up and airborne grab',()=>{
  for(const [pattern,sequence] of [
    ['reaperMementoParadoxReaper',['reaper','memento','paradox','reaper']],
    ['reaperParadoxReaperMemento',['reaper','paradox','reaper','memento']],
  ]) {
    let state=practice(pattern)
    const hits=[]
    let linkStart
    let firstReaperAt
    for(let tick=0;tick<360&&hits.length<14;tick++) {
      const next=stepFrost(state,13)
      if(next.rival.mode==='reaperWindup'&&!next.rival.reaperStationary) firstReaperAt??=next.rival.modeSince
      if(next.rival.mode==='reaperWindup'&&next.rival.reaperStationary) linkStart??=next
      if(next.lastRivalEvent&&next.lastRivalEvent!==state.lastRivalEvent) hits.push(next)
      state=next
    }
    const expected=sequence.flatMap(action=>action==='memento'
      ?[[action,'catch',0],[action,'slam',0]]
      :[[action,action==='reaper'?'thrust':'slam',0],...[1,2,3].map(index=>[action,'slash',index])])
    assert.deepEqual(hits.map(({lastRivalEvent:event})=>[event.action,event.stage,event.strike]),expected)
    assert.ok(hits.every(({lastRivalEvent:event})=>event.type==='rivalHit'))
    assert.ok(linkStart.rival.modeSince-firstReaperAt>=reaper.cooldown)
    assert.equal(linkStart.jactonCooldowns.reaper,linkStart.rival.modeSince+reaper.cooldown)
    if(sequence.indexOf('reaper',1)===2) assert.equal(linkStart.rival.modeSince-firstReaperAt,reaper.cooldown)
    assert.ok(linkStart.player.y>linkStart.player.groundY)
    const linkedHit=hits.find(hit=>hit.lastRivalEvent.action==='reaper'&&hit.lastRivalEvent.stage==='thrust'&&hit.rival.reaperStationary)
    assert.ok(linkedHit.player.y>linkedHit.player.groundY)
    assert.equal(linkedHit.player.mode,'launch')
    const lift=hits.find(hit=>hit.lastRivalEvent.action==='paradox'&&hit.lastRivalEvent.stage==='slam')
    assert.ok(linkedHit.lastRivalEvent.at<lift.lastRivalEvent.at+paradox.launchTime)
    assert.equal(horizontalDistance(linkedHit.rival,linkStart.rival),0)
    const grip=hits.find(hit=>hit.lastRivalEvent.stage==='catch')
    const airCombo=sequence.at(-1)==='memento'
    assert.equal(grip.lastRivalEvent.grabbedAirborne,airCombo)
    assert.equal(grip.lastRivalEvent.y>grip.player.groundY,airCombo)
    const slam=hits.find(hit=>hit.lastRivalEvent.action==='memento'&&hit.lastRivalEvent.stage==='slam')
    assert.equal(slam.player.mode,'down')
    near(horizontalDistance(slam.lastRivalEvent,grip.lastRivalEvent),memento.advanceDistance)
    const loss=2*(reaper.thrustDamage+reaper.slashDamage.reduce((sum,damage)=>sum+damage,0))+
      paradox.slamDamage+paradox.slashDamage.reduce((sum,damage)=>sum+damage,0)+memento.damage
    assert.equal(loss,2*142+150+48)
    assert.equal(hits.at(-1).player.hp,FROST_RULES.maxPlayerHp-loss)
  }
})

test('interruption during the carry releases the target without applying the slam',()=>{
  const carry=toBoundary(waitForMode(practice(),'mementoReach'))
  const lifted=stepFrost(carry,140)
  const interrupted={...lifted,rival:{...lifted.rival,mode:'frozen',modeSince:lifted.now,modeUntil:lifted.now+1000}}
  const released=stepFrost(interrupted,20)
  assert.equal(released.player.mode,'launch')
  assert.ok(released.player.y<lifted.player.y)
  const finished=stepFrost(released,900)
  assert.equal(finished.player.mode,'ready')
  assert.equal(finished.player.hp,lifted.player.hp)
  assert.equal(horizontalDistance(finished.player,lifted.player),0)
  assert.strictEqual(finished.lastRivalEvent,lifted.lastRivalEvent)
})
