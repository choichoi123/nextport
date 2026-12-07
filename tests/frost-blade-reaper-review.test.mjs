import assert from 'node:assert/strict'
import {test} from 'node:test'
import {beginBlade,bladeSetup,captureCast,placements,stepBlade} from '../lib/frost-blade-drill.mjs'
import {idleGait,stepGait} from '../lib/frost-blade-gait.mjs'
import {rivalRecorder,replayRival} from '../lib/frost-blade-reaper-review.mjs'
import {FROST_RULES} from '../lib/playground-frost.mjs'

const {reaper}=FROST_RULES
function practice(placement) {
  const recorder=rivalRecorder()
  let state=bladeSetup(placement),cast,gait=idleGait()
  const start=state.jactonCooldowns.reaper
  return {
    start,
    get state(){return state},
    get clip(){return recorder.clip},
    cast(action){
      const before=state
      state=beginBlade(state,action)
      cast=captureCast(state,cast,gait)
      recorder.record(before,state,{},gait,cast)
      return state
    },
    until(target,control={}){
      while(state.phase==='active' && state.now<target){
        // Variable frame lengths straddling the real hit and cast boundaries.
        const dt=Math.min(19+state.now%28,target-state.now)
        const next=stepBlade(state,dt,control)
        recorder.record(state,next,control,gait,cast)
        gait=stepGait(gait,state.player,next.player,dt)
        state=next
      }
      return state
    },
  }
}

test('Memento replays from both hands closing to recovery, with one slam and no extra push',()=>{
  for(const [place,travel] of [['memento',3],['mementoWall',.95]]){
    const run=practice(place)
    run.until(run.start+1260)
    const {clip}=run
    assert.deepEqual(clip.times,[95,590])
    assert.equal(clip.duration,1240)
    const at=t=>replayRival(clip,t).state
    assert.equal(at(94).rival.mode,'mementoReach')
    const hold=at(95)
    assert.equal(hold.player.mode,'mementoHeld')
    assert.equal(hold.mementoFrom.now,hold.now)
    assert.equal(hold.jactonCooldowns.memento,clip.start+4000)
    for(const who of ['player','rival']){
      assert.ok(Math.abs(at(460)[who].z-hold[who].z-travel)<1e-6)
      assert.equal(at(1240)[who].z,at(460)[who].z)
    }
    assert.equal(at(589).player.hp,1800)
    assert.equal(at(590).player.hp,1800-FROST_RULES.memento.damage)
    assert.equal(at(590).player.mode,'down')
    assert.equal(at(1240).player.mode,'ready')
  }
})

test('a failed Memento on a prone target has no carry, slam or damage',()=>{
  const run=practice('mementoDown')
  run.until(run.start+810)
  assert.deepEqual(run.clip.times,[95])
  assert.equal(replayRival(run.clip,95).state.rival.mode,'mementoMiss')
  assert.equal(run.state.player.hp,1800)
  assert.equal(run.state.mementoFrom,undefined)
  run.until(7200)
  assert.equal(run.state.rival.mode,'idle')
  assert.deepEqual(run.clip.times,[95])
})

test('both four-skill chains preserve every cue and the actual ground or airborne catch',()=>{
  for(const [place,air] of [['reaperMementoParadoxReaper',false],['reaperParadoxReaperMemento',true]]){
    const run=practice(place)
    run.until(5100)
    const {clip}=run
    const cues=clip.times.map(t=>replayRival(clip,t).state)
    const actions=cues.map(s=>s.lastRivalEvent.action)
    assert.deepEqual(actions.filter((a,i)=>actions[i-1]!==a),
      air?['reaper','paradox','reaper','memento']:['reaper','memento','paradox','reaper'])
    assert.equal(cues.length,14)
    const hold=cues.find(s=>s.player.mode==='mementoHeld')
    assert.equal(hold.lastRivalEvent.grabbedAirborne,air)
    assert.equal(hold.mementoFrom.player.mode==='launch',air)
    assert.equal(replayRival(clip,clip.duration).state.player.hp,1800-142-142-150-48)
  }
})

test('both Reaper presets replay the same four impacts and retain the last complete attack',()=>{
  for(const name of ['reaper','stationary']){
    const drill=practice(name),start=drill.start
    assert.equal(drill.clip,undefined)
    drill.until(start+790)
    assert.equal(drill.clip,undefined)
    drill.until(start+830)
    const {clip}=drill
    const at=ms=>replayRival(clip,ms).state
    assert.equal(clip.start,start)
    assert.equal(clip.duration,800)
    assert.deepEqual(clip.times,[250,375,535,695])
    const distance=at(250).rival.z-at(0).rival.z
    assert.ok(Math.abs(distance-(name==='stationary'?0:3))<1e-5)
    for(const [i,ms] of clip.times.entries()){
      const state=at(ms)
      assert.equal(at(ms-1).player.hp-state.player.hp,[reaper.thrustDamage,...reaper.slashDamage][i])
      assert.equal(state.player.mode,'hurt')
      assert.equal(state.player.modeUntil-state.now,145)
      assert.equal(state.lastRivalEvent.strike,i)
    }
    assert.equal(at(800).player.hp,1800-142)
    for(const {after} of clip.frames.slice().reverse()){
      if(after.now<=start+800)assert.equal(at(after.now-start),after)
    }
    drill.until(start+reaper.cooldown+200)
    assert.equal(drill.clip,clip)
    drill.until(start+reaper.cooldown+800)
    assert.equal(drill.clip.start,start+2000)
    assert.equal(at(800).player.hp,1800-142)
    const reset=practice(name)
    assert.equal(reset.clip,undefined)
    assert.equal(reset.state.player.hp,1800)
  }
})

test('after a missed thrust, Cut Off is available in live Reaper drills but cannot prevent freezing',()=>{
  const drill=practice('reaper'), start=drill.start
  drill.until(start+64)
  drill.until(start+250,{moveX:1})
  assert.equal(drill.state.rival.mode,'reaperMiss')
  const cast=drill.cast('ultimate')
  drill.until(start+1080)
  assert.deepEqual(drill.clip.times,[250,405,550])
  assert.equal(drill.state.player.hp,1800)
  const counter=replayRival(drill.clip,550)
  assert.equal(counter.seed,cast)
  assert.equal(counter.ms,300)
  assert.equal(counter.state.rival.mode,'frozen')
  assert.equal(counter.state.rival.hp,1800-FROST_RULES.skills.ultimate.damage)
  assert.equal(replayRival(drill.clip,250).state.lastRivalEvent.type,'rivalMiss')
  assert.equal(replayRival(drill.clip,405).state.rival.mode,'cutOff')
  assert.equal(counter.state.rival.cutOffArmorHit,null)
})

test('Cut Off review captures a clean dodge or an armored hit and landing at the actual times',()=>{
  const {cutOff}=FROST_RULES
  for(const [skill,damage] of [['spike',0],['burst',FROST_RULES.skills.burst.packetDamage[0]]]){
    const run=practice('cutOff'),start=run.start
    run.until(start+90)
    run.until(start+250,{moveX:1})
    const cast=run.cast(skill)
    run.until(start+1400)
    const {clip}=run, at=t=>replayRival(clip,t).state
    const hit=250+cast.player.skill.windup, dodge=hit-cutOff.reactionLead
    assert.deepEqual(clip.times,[250,dodge,hit,dodge+180])
    assert.equal(clip.counter,hit)
    assert.equal(at(dodge-1).rival.mode,'reaperMiss')
    const begin=at(dodge),end=at(dodge+180)
    assert.equal(begin.cutOffFrom.mode,'reaperMiss')
    assert.equal(begin.jactonCooldowns.cutOff,begin.now+1800)
    assert.equal(at(hit-1).rival.cutOffArmorHit,null)
    assert.equal(at(hit).lastPlayerEvent.type,damage?'hit':'miss')
    assert.equal(Boolean(at(hit).lastPlayerEvent.armored),!!damage)
    assert.equal(end.rival.hp,1800-damage)
    assert.ok(Math.abs(Math.hypot(end.rival.x-begin.rival.x,end.rival.z-begin.rival.z)-1.8)<1e-7)
    assert.equal(at(dodge+359).rival.mode,'cutOff')
    assert.equal(at(dodge+360).rival.mode,'recover')
    run.until(6500)
    assert.equal(run.clip,clip)
  }
})

test('an immediate grab counter in late recovery retains the miss and zero-time dodge',()=>{
  const run=practice('cutOff'),start=run.start
  run.until(start+90)
  run.until(start+250,{moveX:1})
  run.until(start+818)
  const r=run.state.rival
  Object.assign(run.state.player,{x:r.x,z:r.z+1})
  run.cast('grab')
  run.until(start+1620)
  assert.equal(replayRival(run.clip,818).state.rival.mode,'cutOff')
  assert.deepEqual(run.clip.times,[250,818,913,998])
})

test('a grab interrupts the windup; no slash, damage or stale hit appears in review',()=>{
  const drill=practice('stationary'),start=drill.start
  drill.until(start+34)
  drill.cast('grab')
  drill.until(start+810)
  for(const t of [129,250,375,535,695]){
    const {state}=replayRival(drill.clip,t)
    assert.equal(state.player.hp,1800)
    assert.equal(state.rival.mode,t<634?'held':'down')
    assert.ok(!state.lastRivalEvent)
  }
})

test('low-health Jacton uses shared damage and a lethal packet truncates the clip',()=>{
  const drill=practice('stationary')
  drill.state.rival.hp=539
  drill.until(drill.start+820)
  assert.equal(replayRival(drill.clip,800).state.player.hp,1800-171)
  const lethal=practice('stationary')
  lethal.state.player.hp=reaper.thrustDamage+1
  lethal.until(lethal.start+820)
  assert.equal(lethal.clip.duration,375)
  assert.deepEqual(lethal.clip.times,[250,375])
  assert.equal(replayRival(lethal.clip,999).state.phase,'loss')
  assert.equal(replayRival(lethal.clip,374).state.phase,'active')
})

test('fixed and footwork placements remain passive and create no Reaper clip',()=>{
  for(const name of placements){
    const drill=practice(name)
    drill.until(3300)
    assert.ok(drill.state.passiveRival)
    assert.equal(drill.state.player.hp,1800)
    assert.equal(drill.clip,undefined)
  }
})

test('Paradox replay spans the leap, all four hits and touchdown on ground and ledge',()=>{
  for(const name of ['paradox','paradoxLedge','paradoxDown']){
    const drill=practice(name)
    const recoveryEnd=1210+FROST_RULES.paradox.comboDownTime
    drill.until(drill.start+recoveryEnd+20)
    const {clip}=drill
    const at=ms=>replayRival(clip,ms).state
    const height=name==='paradoxLedge'?FROST_RULES.platform.height:0
    assert.deepEqual(clip.times,[250,375,535,695])
    assert.equal(clip.duration,recoveryEnd)
    assert.equal(at(0).rival.groundY,0)
    assert.ok(at(147).rival.y>height+1.21)
    assert.equal(at(249).player.mode,name==='paradoxDown'?'down':'ready')
    assert.equal(at(250).rival.groundY,height)
    assert.equal(at(250).player.mode,'launch')
    const damage=FROST_RULES.paradox.slashDamage.reduce((total,hit)=>total+hit,FROST_RULES.paradox.slamDamage)
    assert.equal(at(695).player.hp,at(0).player.hp-damage)
    assert.equal(at(1210).player.mode,'down')
    assert.equal(at(recoveryEnd-1).player.mode,'down')
    assert.equal(at(recoveryEnd).player.mode,'ready')
    assert.equal(at(recoveryEnd).player.z,at(0).player.z)
    assert.equal(at(recoveryEnd).jactonCooldowns.paradox,clip.start+3800)
  }
})

test('Jacton review keeps both spells in order and the aerial Reaper before landing',()=>{
  for(const name of ['paradoxThenReaper','reaperThenParadox']){
    const drill=practice(name)
    const touchdown=name==='paradoxThenReaper'?1815:2040
    const recoveryEnd=touchdown+FROST_RULES.paradox.comboDownTime
    drill.until(drill.start+recoveryEnd+20)
    const {clip}=drill
    const at=ms=>replayRival(clip,ms).state
    assert.deepEqual(clip.times,[250,375,535,695,1080,1205,1365,1525])
    const forward=name==='paradoxThenReaper'
    assert.equal(at(829).rival.mode,'recover')
    assert.equal(at(830).rival.mode,forward?'reaperWindup':'paradoxWindup')
    if(forward){
      assert.equal(at(1080).rival.reaperStationary,true)
      assert.ok(at(1080).player.y>.4)
      assert.equal(at(1080).rival.z,at(830).rival.z)
    }
    assert.equal(at(touchdown-1).player.mode,'launch')
    assert.equal(at(touchdown).player.mode,'down')
    assert.equal(at(recoveryEnd-1).player.mode,'down')
    assert.equal(clip.duration,recoveryEnd)
    assert.equal(at(1525).player.mode,'launch')
    const damage=clip.times.reduce((total,ms)=>total+at(ms).lastRivalEvent.damage,0)
    assert.equal(at(1525).player.hp,at(0).player.hp-damage)
    assert.equal(at(clip.duration).player.mode,'ready')
    for(const t of clip.times.slice().reverse())assert.equal(at(t).lastRivalEvent.at,clip.start+t)
    if(!forward){
      // Reaper drills can restart while Louise is still down from the previous clip.
      const overlapStart=at(recoveryEnd).jactonCooldowns.reaper-reaper.cooldown
      assert.ok(overlapStart>=clip.start+touchdown && overlapStart<clip.start+recoveryEnd)
      drill.until(overlapStart+reaper.impact+FROST_RULES.cutOff.responseWindow+50)
      assert.equal(drill.clip.start,overlapStart)
      assert.deepEqual(drill.clip.times,[reaper.impact])
    }
    // A later complete sequence replaces either clip after the cooldown wait.
    drill.until(8000)
    assert.ok(drill.clip.start>clip.start)
    assert.equal(drill.clip.times.length,8)
  }
})

test('retreating from the slam suppresses the launch, cuts and follow-up in review',()=>{
  const drill=practice('paradoxThenReaper')
  drill.until(drill.start+20)
  drill.until(drill.start+830,{moveZ:1})
  assert.equal(drill.clip.duration,800)
  assert.deepEqual(drill.clip.times,[250])
  assert.equal(replayRival(drill.clip,250).state.rival.mode,'paradoxMiss')
  assert.equal(drill.state.player.hp,1800)
  assert.equal(drill.state.jactonCooldowns.reaper,drill.start)
})
