import test from 'node:test'
import assert from 'node:assert/strict'
import { createFrost, FROST_RULES, frostFloorAt, resetFrostPracticeResources, stepFrost } from '../lib/playground-frost.mjs'

const {paradox,reaper,memento,skills,platform,gridSize}=FROST_RULES
const practice = jactonPattern => createFrost('paradox',{jactonPattern})

function waitForRival(state,mode) {
  for(let step=0;step<500;step++) {
    if(state.rival.mode===mode) return state
    state=stepFrost(state,10)
  }
  assert.fail(`The rival never entered ${mode}`)
}

function checkPosition(actual,expected) {
  assert.equal(actual.x,expected.x)
  assert.equal(actual.z,expected.z)
}

function withDownPlayer(state,duration=FROST_RULES.player.downTime) {
  return {...state,player:{...state.player,y:state.player.groundY,velocityY:0,mode:'down',
    modeSince:state.now,modeUntil:state.now+duration,pending:false,launchInPlace:false}}
}

test('Paradox jumps and lands in front, then lifts the target in place through three timed cuts',()=>{
  const windup=waitForRival(practice(),'paradoxWindup')
  const leap=stepFrost(windup,windup.rival.modeUntil-windup.now)
  const apex=stepFrost(leap,paradox.leapDuration/2)
  assert.equal(apex.rival.y,leap.rival.groundY+paradox.leapHeight)
  checkPosition(apex.rival,leap.rival)
  const nearlyLanded=stepFrost(leap,paradox.leapDuration-1)
  assert.equal(nearlyLanded.lastRivalEvent,null)
  assert.ok(nearlyLanded.rival.y>leap.rival.y)

  const landed=stepFrost(nearlyLanded,1)
  assert.equal(landed.rival.y,leap.rival.y)
  assert.equal(landed.rival.mode,'paradoxSlash')
  assert.equal(landed.lastRivalEvent.stage,'slam')
  assert.equal(landed.lastRivalEvent.at-windup.rival.modeSince,skills.burst.windup)
  assert.equal(landed.rival.modeUntil-windup.rival.modeSince,skills.burst.duration)
  assert.equal(landed.lastRivalEvent.reaction,'launch')
  assert.deepEqual(landed.lastRivalEvent.origin,{x:leap.rival.x,y:leap.rival.groundY,z:leap.rival.z})
  assert.equal(landed.player.mode,'launch')
  assert.equal(landed.player.hp,FROST_RULES.maxPlayerHp-paradox.slamDamage)
  checkPosition(landed.player,leap.player)
  const landingAt=landed.player.modeUntil

  let struck=landed
  for (const [index,damage] of paradox.slashDamage.entries()) {
    const at=landed.now+paradox.slashHitOffset+index*paradox.slashInterval
    const before=stepFrost(struck,at-struck.now-1,{moveX:1})
    assert.strictEqual(before.lastRivalEvent,struck.lastRivalEvent)
    struck=stepFrost(before,1,{moveZ:1})
    assert.equal(struck.lastRivalEvent.strike,index+1)
    assert.equal(struck.lastRivalEvent.reaction,'stagger')
    assert.equal(struck.player.hp,before.player.hp-damage)
    assert.equal(struck.player.mode,'launch')
    assert.equal(struck.player.modeUntil,landingAt)
    assert.ok(struck.player.y>0)
    checkPosition(struck.player,leap.player)
  }
  const floor=stepFrost(struck,landingAt-struck.now,{moveX:1,moveZ:1})
  assert.equal(floor.player.mode,'down')
  assert.equal(floor.player.modeUntil,landingAt+paradox.comboDownTime)
  assert.equal(floor.player.y,0)
  checkPosition(floor.player,leap.player)
})

test('a missed opening never starts the cuts or the other skill',()=>{
  for(const [pattern,mode,opening,duration] of [
    ['paradoxThenReaper','paradoxLeap','slam',paradox.leapDuration],
    ['reaperThenParadox','reaperThrust','thrust',reaper.thrustDuration],
    ['stationaryReaper','reaperThrust','thrust',reaper.thrustDuration],
  ]) {
    const windup=waitForRival(practice(pattern),pattern==='paradoxThenReaper'?'paradoxWindup':'reaperWindup')
    const movement=opening==='slam'?{moveZ:1}:{moveX:1}
    const missed=stepFrost(windup,windup.rival.modeUntil-windup.now+duration+10,movement)
    assert.equal(missed.lastRivalEvent.type,'rivalMiss',mode)
    assert.equal(missed.lastRivalEvent.stage,opening)
    assert.equal(missed.rival.mode,opening==='slam'?'paradoxMiss':'reaperMiss')
    assert.equal(missed.rival.pending,false)
    assert.equal(missed.player.hp,windup.player.hp)
    assert.deepEqual(missed.jactonCooldowns,windup.jactonCooldowns)
    const recovery=stepFrost(missed,missed.rival.modeUntil-missed.now)
    assert.equal(recovery.rival.mode,'recover')
    assert.strictEqual(recovery.lastRivalEvent,missed.lastRivalEvent)
  }
})

test('both linked sequences connect from opening through the sixth cut',()=>{
  for(const [pattern,first,second] of [
    ['reaperThenParadox','reaper','paradox'],
    ['paradoxThenReaper','paradox','reaper'],
  ]) {
    let state=practice(pattern)
    let beforeThrust
    const hits=[]
    for(let i=0;i<400&&hits.length<8;i++) {
      const next=stepFrost(state,10)
      if(second==='reaper'&&next.rival.mode==='reaperThrust'&&!beforeThrust) beforeThrust=next
      if(next.lastRivalEvent && next.lastRivalEvent!==state.lastRivalEvent) hits.push(next)
      state=next
    }
    assert.deepEqual(hits.map(({lastRivalEvent:event})=>[event.action,event.strike,event.type]),[
      ...[0,1,2,3].map(index=>[first,index,'rivalHit']),
      ...[0,1,2,3].map(index=>[second,index,'rivalHit']),
    ])
    const damage=reaper.thrustDamage+paradox.slamDamage+[...reaper.slashDamage,...paradox.slashDamage].reduce((a,b)=>a+b)
    assert.equal(hits.at(-1).player.hp,FROST_RULES.maxPlayerHp-damage)
    for (const hit of hits) checkPosition(hit.player,hits[0].player)
    if(second==='reaper') {
      assert.equal(beforeThrust.rival.reaperStationary,true)
      assert.ok(beforeThrust.player.y>beforeThrust.player.groundY)
      checkPosition(hits[4].rival,beforeThrust.rival)
      assert.equal(hits[4].player.mode,'launch')
      assert.ok(hits[4].player.y>0)
    }
  }
})

test('Paradox still downs the player whether the aerial Reaper connects or misses',()=>{
  const thrust=waitForRival(practice('paradoxThenReaper'),'reaperThrust')
  const outOfReach=state=>({...state,player:{...state.player,x:state.player.x+4*gridSize}})
  for(const hit of [false,true]) {
    const impact=stepFrost(hit?thrust:outOfReach(thrust),thrust.rival.modeUntil-thrust.now)
    assert.equal(impact.lastRivalEvent.type,hit?'rivalHit':'rivalMiss')
    assert.equal(impact.player.launchEndsDown,true)
    const air=hit?outOfReach(impact):impact
    const floor=stepFrost(air,air.player.modeUntil-air.now)
    assert.equal(floor.player.mode,'down')
    assert.equal(floor.player.hp,impact.player.hp)
    assert.equal(floor.player.y,floor.player.groundY)
    const locked=stepFrost(floor,paradox.comboDownTime-1,{moveZ:1})
    assert.equal(locked.player.mode,'down')
    checkPosition(locked.player,floor.player)
    const ready=stepFrost(locked,1)
    assert.equal(ready.player.mode,'ready')
    assert.equal(ready.player.launchEndsDown,false)
  }
})

test('only the Paradox slam relaunches a downed player, while the following cuts miss a downed target',()=>{
  const leap=withDownPlayer(waitForRival(practice(),'paradoxLeap'))
  const landed=stepFrost(leap,leap.rival.modeUntil-leap.now)
  assert.equal(landed.lastRivalEvent.type,'rivalHit')
  assert.equal(landed.lastRivalEvent.stage,'slam')
  assert.equal(landed.player.mode,'launch')
  assert.equal(landed.player.hp,leap.player.hp-paradox.slamDamage)
  checkPosition(landed.player,leap.player)

  const touchdown=stepFrost(landed,landed.player.modeUntil-landed.now)
  assert.equal(touchdown.lastRivalEvent.action,'paradox')
  assert.equal(touchdown.lastRivalEvent.strike,paradox.slashCount)
  assert.equal(touchdown.player.mode,'down')
  assert.equal(touchdown.player.y,touchdown.player.groundY)
  const beforeRise=stepFrost(touchdown,paradox.comboDownTime-1,{action:'light',moveX:1})
  checkPosition(beforeRise.player,touchdown.player)
  assert.equal(beforeRise.player.mode,'down')
  assert.equal(stepFrost(beforeRise,1).player.mode,'ready')

  let downed=withDownPlayer(landed)
  const recoveryAt=downed.player.modeUntil
  for(let strike=1;strike<=paradox.slashCount;strike++) {
    downed=stepFrost(downed,strike===1?paradox.slashHitOffset:paradox.slashInterval)
    assert.equal(downed.lastRivalEvent.type,'rivalMiss')
    assert.equal(downed.lastRivalEvent.stage,'slash')
    assert.equal(downed.lastRivalEvent.strike,strike)
    assert.equal(downed.player.mode,'down')
    assert.equal(downed.player.modeUntil,recoveryAt)
    assert.equal(downed.player.hp,landed.player.hp)
  }
})

test('Reaper thrust and all three cuts pass over a downed player without restarting recovery',()=>{
  const thrust=waitForRival(createFrost('reaper',{rivalKind:'jacton'}),'reaperThrust')
  const untilContact=thrust.rival.modeUntil-thrust.now
  const missed=stepFrost(withDownPlayer(thrust),untilContact)
  assert.equal(missed.lastRivalEvent.type,'rivalMiss')
  assert.equal(missed.lastRivalEvent.stage,'thrust')
  assert.equal(missed.rival.mode,'reaperMiss')
  assert.equal(missed.player.hp,thrust.player.hp)
  assert.equal(missed.player.mode,'down')
  assert.equal(missed.player.modeUntil,thrust.now+FROST_RULES.player.downTime)

  const hit=stepFrost(thrust,untilContact)
  assert.equal(hit.rival.mode,'reaperSlash')
  let downed=withDownPlayer(hit)
  const recoveryAt=downed.player.modeUntil
  for(let strike=1;strike<=reaper.slashCount;strike++) {
    downed=stepFrost(downed,strike===1?reaper.slashHitOffset:reaper.slashInterval)
    assert.equal(downed.lastRivalEvent.type,'rivalMiss')
    assert.equal(downed.lastRivalEvent.stage,'slash')
    assert.equal(downed.lastRivalEvent.strike,strike)
    assert.equal(downed.player.mode,'down')
    assert.equal(downed.player.modeUntil,recoveryAt)
    assert.equal(downed.player.hp,hit.player.hp)
  }
})

test('the basic charge cannot hit a downed player but still hits as soon as they recover',()=>{
  for(const rivalKind of ['jacton','scout']) {
    const windup=waitForRival(createFrost('charge',{rivalKind}),'tell')
    const charge=stepFrost(windup,windup.rival.modeUntil-windup.now)
    const distance=FROST_RULES.rival.hitRange-.1
    const aligned={...charge,player:{...charge.player,
      x:charge.rival.x+Math.sin(charge.rival.yaw)*distance,
      z:charge.rival.z-Math.cos(charge.rival.yaw)*distance}}
    const downed=withDownPlayer(aligned,5)
    const before=stepFrost(downed,4)
    assert.equal(before.player.hp,downed.player.hp,rivalKind)
    assert.equal(before.player.mode,'down',rivalKind)
    assert.equal(before.rival.pending,true,rivalKind)
    assert.strictEqual(before.lastEvent,downed.lastEvent,rivalKind)
    const recovered=stepFrost(before,1)
    assert.equal(recovered.lastEvent.type,'rivalHit',rivalKind)
    assert.equal(recovered.lastEvent.action,'charge',rivalKind)
    assert.equal(recovered.player.hp,downed.player.hp-FROST_RULES.rival.damage,rivalKind)
  }
})

test('stationary Reaper has a visible thrust phase and does not advance before contact',()=>{
  const start=waitForRival(practice('stationaryReaper'),'reaperThrust')
  const before=stepFrost(start,start.rival.modeSince+reaper.thrustDuration-start.now-1)
  assert.equal(before.rival.mode,'reaperThrust')
  assert.equal(before.lastRivalEvent,null)
  checkPosition(start.rival,before.rival)
  const hit=stepFrost(before,1)
  assert.equal(hit.rival.mode,'reaperSlash')
  assert.equal(hit.lastRivalEvent.stage,'thrust')
  assert.equal(hit.lastRivalEvent.reaction,'stagger')
  checkPosition(hit.rival,start.rival)
})

test('freezing Paradox in the leap interrupts its landing strike and follow-up',()=>{
  const before=stepFrost(practice('paradoxThenReaper'),1000)
  const frozen=stepFrost(before,skills.ultimate.windup,{action:'ultimate'})
  assert.equal(frozen.rival.mode,'frozen')
  assert.equal(frozen.lastPlayerEvent.interrupted,true)
  assert.ok(frozen.rival.y>0)
  const after=stepFrost(frozen,paradox.leapDuration)
  assert.equal(after.lastRivalEvent,null)
  assert.equal(after.player.hp,FROST_RULES.maxPlayerHp)
  assert.equal(after.jactonCooldowns.paradox,frozen.jactonCooldowns.paradox)
})

test('Paradox adds half a grid square per side to the slam and to each cut',()=>{
  assert.equal(paradox.slamHalfWidth,.90*gridSize+.5*gridSize)
  assert.equal(paradox.slashHalfWidth,reaper.slashHalfWidth+.5*gridSize)
  const leap=waitForRival(practice(),'paradoxLeap')
  const landed=stepFrost(leap,leap.rival.modeUntil-leap.now)

  for(const side of [-1,1]) {
    for(const [delta,type] of [[-.01,'rivalHit'],[.01,'rivalMiss']]) {
      const slamTarget={...leap,player:{...leap.player,x:leap.rival.x+side*(paradox.slamHalfWidth+delta)}}
      const slam=stepFrost(slamTarget,leap.rival.modeUntil-leap.now)
      assert.equal(slam.lastRivalEvent.type,type)

      let cut={...landed,player:{...landed.player,x:landed.rival.x+side*(paradox.slashHalfWidth+delta)}}
      for(let strike=1;strike<=paradox.slashCount;strike++) {
        cut=stepFrost(cut,strike===1?paradox.slashHitOffset:paradox.slashInterval)
        assert.equal(cut.lastRivalEvent.type,type)
        assert.equal(cut.lastRivalEvent.strike,strike)
      }
    }
  }
})

test('Paradox follows a real Crystal Slide onto the raised ledge and resolves contact there',()=>{
  const atAim=stepFrost(practice(),360,{yaw:.936})
  const slid=stepFrost(atAim,skills.slide.duration,{action:'slide',aimX:4.571,aimZ:1.49})
  assert.equal(slid.slideProgress,1)
  assert.equal(slid.player.groundY,platform.height)
  assert.equal(slid.rival.groundY,0)

  let airborne=waitForRival(slid,'paradoxLeap')
  const landing=airborne.rival.paradoxLanding
  assert.equal(landing.y,platform.height)
  assert.ok(Math.hypot(landing.x-airborne.rival.x,landing.z-airborne.rival.z)<=paradox.climbReach)
  const beforeEdge=stepFrost(airborne,airborne.rival.modeSince+Math.floor(paradox.leapDuration*.34)-airborne.now)
  checkPosition(beforeEdge.rival,airborne.rival.paradoxTakeoff)
  assert.ok(beforeEdge.rival.y>platform.height)
  while(airborne.rival.mode==='paradoxLeap') {
    airborne=stepFrost(airborne,1)
    assert.ok(airborne.rival.y+1e-7>=frostFloorAt(airborne.rival.x,airborne.rival.z))
  }
  assert.equal(airborne.lastRivalEvent.type,'rivalHit')
  assert.equal(airborne.lastRivalEvent.stage,'slam')
  const origin=airborne.lastRivalEvent.origin
  assert.ok(Math.hypot(origin.x-landing.x,origin.y-landing.y,origin.z-landing.z)<1e-7)
  assert.equal(airborne.rival.groundY,platform.height)
  assert.equal(airborne.rival.y,platform.height)
  assert.equal(airborne.player.mode,'launch')
  assert.equal(airborne.player.groundY,platform.height)
  checkPosition(airborne.player,slid.player)
  const third=stepFrost(airborne,paradox.slashHitOffset+2*paradox.slashInterval)
  assert.equal(third.lastRivalEvent.strike,3)
  const fullParadox=paradox.slamDamage+paradox.slashDamage.reduce((sum,damage)=>sum+damage,0)
  assert.equal(third.player.hp,slid.player.hp-fullParadox)
})

test('a climb stays above the front and back edges, and drills without Paradox keep their skill',()=>{
  for(const side of [-1,1]) {
    const flat=practice('reaperThenParadox')
    const raised={...flat,
      player:{...flat.player,x:platform.x,z:0,y:platform.height,groundY:platform.height},
      rival:{...flat.rival,x:platform.x,z:side*3},
    }
    const from=waitForRival(raised,'paradoxLeap')
    assert.equal(Math.sign(from.rival.paradoxLanding.z),side)
    assert.equal(from.rival.jactonStep,null)
    const landed=stepFrost(from,from.rival.modeUntil-from.now)
    assert.equal(landed.lastRivalEvent.type,'rivalHit')
    assert.equal(landed.rival.groundY,platform.height)
    const recovery=stepFrost(landed,landed.rival.modeUntil-landed.now)
    assert.equal(recovery.rival.pending,false)

    const noClimb={...raised,drill:'reaper'}
    const thrust=waitForRival(noClimb,'reaperThrust')
    const miss=stepFrost(thrust,thrust.rival.modeUntil-thrust.now)
    assert.equal(miss.rival.groundY,0)
    assert.equal(miss.lastRivalEvent.action,'reaper')
    assert.equal(miss.jactonCooldowns.paradox,0)
  }
})

test('Jacton cooldowns use the actual cast timestamp and block until their exact deadlines',()=>{
  for(const [initial,mode,action,wait] of [
    [createFrost('reaper'),'reaperWindup','reaper',2000],
    [practice('stationaryReaper'),'reaperWindup','reaper',2000],
    [practice(),'paradoxWindup','paradox',3800],
    [createFrost('memento'),'mementoReach','memento',4000],
  ]) {
    const first=waitForRival(initial,mode)
    const deadline=first.rival.modeSince+wait
    assert.equal(first.jactonCooldowns[action],deadline)
    assert.ok(Object.entries(first.jactonCooldowns).every(([key,value])=>key===action || value===0))
    const limited=stepFrost(first,deadline-first.now-1)
    assert.equal(limited.rival.mode,'chase')
    assert.equal(limited.jactonCooldowns[action],deadline)
    const ready=stepFrost(limited,1)
    assert.equal(ready.rival.mode,mode)
    assert.equal(ready.rival.modeSince,deadline)
    assert.equal(ready.jactonCooldowns[action],deadline+wait)
  }
})

test('the training reset restores both cooldown boards and unblocks a waiting combo',()=>{
  const first=waitForRival(createFrost('memento',{jactonPattern:'reaperParadoxReaperMemento'}),'reaperWindup')
  const recovery=stepFrost(first,first.rival.modeSince+reaper.duration-first.now)
  assert.equal(recovery.rival.mode,'recover')
  assert.equal(recovery.rival.pending,true)
  assert.ok(recovery.rival.modeUntil>recovery.rival.jactonLinkAt)
  assert.equal(recovery.jactonCooldowns.reaper,first.rival.modeSince+reaper.cooldown)
  const restored=resetFrostPracticeResources(recovery)
  assert.deepEqual(restored.jactonCooldowns,{reaper:0,paradox:0,memento:0,cutOff:0})
  assert.equal(restored.player.hp,FROST_RULES.maxPlayerHp)
  assert.equal(restored.rival.modeUntil,recovery.rival.jactonLinkAt)
  const start=stepFrost(restored,restored.rival.modeUntil-restored.now)
  assert.equal(start.rival.mode,'paradoxWindup')
  assert.equal(start.jactonCooldowns.paradox,start.rival.modeSince+paradox.cooldown)
  const during=resetFrostPracticeResources(start)
  assert.equal(during.rival.mode,'paradoxWindup')
  assert.equal(during.rival.modeUntil,start.rival.modeUntil)
  assert.equal(during.jactonCooldowns.paradox,0)
})
