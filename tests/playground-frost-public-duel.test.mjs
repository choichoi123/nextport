import test from 'node:test'
import assert from 'node:assert/strict'
import { createFrost,FROST_RULES,frostFloorAt,resetFrostPracticeResources,stepFrost } from '../lib/playground-frost.mjs'

const {memento,paradox,reaper,platform}=FROST_RULES
const duel=()=>createFrost(undefined,{publicDuel:true})
const place=(state,player,rival)=>({...state,player:{...state.player,...player},rival:{...state.rival,...rival}})
const readyFight=()=>place(duel(),{z:1},{z:0})
const deadline=(state,input)=>stepFrost(state,state.rival.modeUntil-state.now,input)

function until(state,predicate,input) {
  for(let step=0;step<1000;step++) {
    if(predicate(state)) return state
    state=stepFrost(state,10,input)
  }
  assert.fail('Public duel did not reach the expected combat state')
}

function stage(state,action,phase) {
  return until(state,({lastRivalEvent:event})=>event?.action===action && event.stage===phase)
}

test('public rules select Jackton with fixed health independently of training and visual fallback options',()=>{
  const state=createFrost('wall',{publicDuel:true,passiveRival:true,rivalKind:'scout',rivalMaxHp:100})
  assert.equal(state.drill,'duel')
  assert.equal(state.rival.mode,'chase')
  assert.equal(state.rival.kind,'jacton')
  assert.equal(state.rival.hp,1800)
  assert.equal(state.player.hp,1800)
  assert.equal(state.passiveRival,false)
  const damaged=place(state,{hp:1400},{hp:1600})
  assert.strictEqual(resetFrostPracticeResources(damaged),damaged)
  assert.equal(createFrost('reaper').publicDuel,undefined)
})

test('midrange Reaper commits visibly, preserves its cooldown and misses a sidestep without turning',()=>{
  const opening=duel()
  assert.equal(opening.player.z-opening.rival.z,9.5)
  const approach=stepFrost(opening,1500)
  assert.equal(approach.rival.mode,'chase')
  assert.ok(approach.rival.z>opening.rival.z)
  assert.equal(approach.lastRivalEvent,null)
  assert.equal(approach.player.hp,opening.player.hp)
  const cue=until(approach,state=>state.rival.mode==='jactonTell')
  assert.equal(cue.rival.jactonIntent,'reaper')
  assert.equal(cue.jactonCooldowns.reaper,0)
  assert.equal(cue.rival.modeUntil-cue.rival.modeSince,220)
  const firstHit=stage(cue,'reaper','thrust')
  assert.equal(firstHit.lastRivalEvent.type,'rivalHit')
  assert.ok(firstHit.lastRivalEvent.at>=2000)
  const cast=deadline(cue,{moveX:1})
  assert.equal(cast.rival.mode,'reaperWindup')
  assert.equal(cast.rival.yaw,cue.rival.yaw)
  assert.equal(cast.jactonCooldowns.reaper,cast.now+reaper.cooldown)
  const miss=stepFrost(cast,reaper.impact,{moveX:1})
  assert.equal(miss.rival.yaw,cue.rival.yaw)
  assert.equal(miss.lastRivalEvent.type,'rivalMiss')
  assert.equal(miss.lastRivalEvent.stage,'thrust')
  assert.equal(miss.lastRivalEvent.at,cast.now+reaper.impact)
  assert.equal(miss.player.hp,cue.player.hp)
  const recovery=deadline(miss)
  assert.equal(recovery.rival.mode,'recover')
  assert.equal(recovery.rival.modeUntil-recovery.rival.modeSince,750)
})

test('a failed Reaper only triggers Cut Off after a sustained visible preparation',()=>{
  const cue=until(duel(),state=>state.rival.mode==='jactonTell')
  const miss=stepFrost(cue,cue.rival.modeUntil-cue.now+reaper.impact,{moveX:1})
  assert.equal(miss.lastRivalEvent.type,'rivalMiss')
  const near=place(miss,{x:miss.rival.x+1.1,z:miss.rival.z},{})
  const aim={actionYaw:-Math.PI/2}
  const before=stepFrost(near,119,{...aim,action:'light'})
  assert.notEqual(before.rival.mode,'cutOff')
  const dodge=stepFrost(before,1)
  assert.equal(dodge.rival.mode,'cutOff')
  assert.equal(dodge.lastRivalEvent.type,'rivalDodge')
  assert.equal(dodge.lastRivalEvent.at,near.now+120)
  const fastGrab=stepFrost(near,FROST_RULES.skills.grab.windup,{...aim,action:'grab'})
  assert.notEqual(fastGrab.rival.mode,'cutOff')
  assert.equal(fastGrab.lastPlayerEvent.action,'grab')
  assert.equal(fastGrab.lastPlayerEvent.type,'grabHold')
  assert.equal(fastGrab.rival.mode,'held')
})

test('story Cut Off reacts during pursuit only to an incoming attack and respects its cooldown',()=>{
  const initial=place(duel(),{z:4.7},{z:0})
  const cast={action:'ultimate'}
  const before=stepFrost(initial,119,cast)
  assert.equal(before.lastRivalEvent,null)
  const dodge=stepFrost(before,1)
  assert.equal(dodge.lastRivalEvent?.action,'cutOff')
  assert.equal(dodge.jactonCooldowns.cutOff,120+FROST_RULES.cutOff.cooldown)
  assert.equal(stepFrost(initial,120).jactonCooldowns.cutOff,0)
  const cooling={...initial,jactonCooldowns:{...initial.jactonCooldowns,cutOff:1800}}
  assert.notEqual(stepFrost(cooling,120,cast).rival.mode,'cutOff')
})

test('a missed story Paradox or Memento can backstep a counter before recovery',()=>{
  for(const action of ['paradox','memento']){
    const initial=readyFight()
    if(action==='memento')initial.jactonCooldowns={...initial.jactonCooldowns,paradox:5000,reaper:5000}
    const cue=until(initial,state=>state.rival.mode==='jactonTell')
    assert.equal(cue.rival.jactonIntent,action)
    const miss=until(cue,state=>state.rival.mode===action+'Miss',{moveZ:1})
    assert.equal(miss.lastRivalEvent.type,'rivalMiss')
    const dodge=stepFrost(miss,120,{action:'ultimate'})
    assert.equal(dodge.rival.mode,'cutOff')
    assert.equal(dodge.lastRivalEvent.at,miss.now+120)
  }
})

test('a close Paradox relaunches a downed player and retains stationary Reaper into airborne Memento',()=>{
  const close=readyFight()
  const downed=place(close,{mode:'down',modeUntil:650},{})
  const cue=until(downed,state=>state.rival.mode==='jactonTell')
  assert.equal(cue.rival.jactonIntent,'paradox')
  const slam=stage(cue,'paradox','slam')
  assert.equal(slam.lastRivalEvent.type,'rivalHit')
  assert.equal(slam.player.mode,'launch')
  const thrust=stage(slam,'reaper','thrust')
  assert.equal(thrust.rival.reaperStationary,true)
  assert.equal(thrust.lastRivalEvent.type,'rivalHit')
  assert.ok(thrust.player.y>thrust.player.groundY)
  const grip=stage(thrust,'memento','catch')
  assert.equal(grip.lastRivalEvent.grabbedAirborne,true)
  assert.equal(grip.player.mode,'mementoHeld')
  assert.equal(grip.rival.jactonChainLength,3)
  const recovery=until(grip,state=>state.rival.mode==='recover')
  assert.equal(recovery.rival.jactonChainLength,3)
  assert.equal(recovery.rival.modeUntil-recovery.rival.modeSince,700)
  assert.equal(recovery.player.hp,1800-paradox.slamDamage-reaper.thrustDamage-memento.damage
    -[...reaper.slashDamage,...paradox.slashDamage].reduce((total,damage)=>total+damage,0))
})

test('Memento only opens in range and can link into Paradox then stationary Reaper when both come off cooldown',()=>{
  const initial=readyFight()
  initial.jactonCooldowns={...initial.jactonCooldowns,reaper:400,paradox:400}
  const cue=until(initial,state=>state.rival.mode==='jactonTell')
  assert.equal(cue.rival.jactonIntent,'memento')
  assert.equal(cue.rival.modeUntil-cue.rival.modeSince,280)
  const release=stage(cue,'memento','slam')
  assert.equal(release.player.mode,'down')
  const lift=stage(release,'paradox','slam')
  assert.equal(lift.lastRivalEvent.type,'rivalHit')
  const hit=stage(lift,'reaper','thrust')
  assert.equal(hit.rival.reaperStationary,true)
  assert.equal(hit.lastRivalEvent.type,'rivalHit')
  assert.ok(hit.player.y>hit.player.groundY)
})

test('a third-skill Paradox can finish with one airborne stationary Reaper before recovery',()=>{
  const first=stage(duel(),'reaper','thrust')
  const carry=stage(first,'memento','slam')
  const slam=stage(carry,'paradox','slam')
  const touchdown=slam.player.modeUntil
  assert.equal(slam.rival.jactonChainLength,3)
  const finisher=stage(slam,'reaper','thrust')
  assert.equal(finisher.rival.jactonChainLength,4)
  assert.equal(finisher.rival.reaperStationary,true)
  assert.equal(finisher.lastRivalEvent.type,'rivalHit')
  assert.ok(finisher.lastRivalEvent.at<touchdown)
  assert.ok(finisher.rival.modeSince-reaper.impact>=first.jactonCooldowns.reaper)
  const recovery=until(finisher,state=>state.rival.mode==='recover')
  assert.equal(recovery.rival.jactonChainLength,4)
  assert.equal(recovery.rival.pending,false)
})

test('a closing Reaper may telegraph through cooldown only when its thrust will beat touchdown',()=>{
  const slam=stage(readyFight(),'paradox','slam')
  const touchdown=slam.player.modeUntil
  for(const lead of [20,0]){
    const readyAt=touchdown-reaper.impact-lead
    const waiting={...slam,jactonCooldowns:{...slam.jactonCooldowns,reaper:readyAt,memento:10000}}
    const after=until(waiting,state=>['jactonTell','recover'].includes(state.rival.mode))
    if(!lead){
      assert.equal(after.rival.mode,'recover')
      continue
    }
    assert.equal(after.rival.jactonIntent,'reaper')
    assert.equal(after.rival.modeUntil,readyAt)
    const cast=deadline(after)
    assert.equal(cast.rival.mode,'reaperWindup')
    assert.equal(cast.jactonCooldowns.reaper,readyAt+reaper.cooldown)
    const contact=stage(cast,'reaper','thrust')
    assert.equal(contact.lastRivalEvent.type,'rivalHit')
    assert.equal(contact.lastRivalEvent.at,touchdown-lead)
  }
})

test('Jackton routes around a blocking platform on the same level and jumps its edge for an elevated target',()=>{
  const across=place(duel(),{x:7.8,z:0},{x:3,z:0})
  const landed=stage(across,'reaper','thrust')
  assert.equal(landed.lastRivalEvent.type,'rivalHit')
  assert.equal(frostFloorAt(landed.rival.x,landed.rival.z),0)
  assert.ok(landed.rival.x>platform.x+platform.width/2)

  const elevated=place(duel(),{x:platform.x,y:platform.height,groundY:platform.height,z:0},{x:3,z:0})
  const cue=until(elevated,state=>state.rival.mode==='jactonTell')
  assert.equal(cue.rival.jactonIntent,'paradox')
  assert.equal(cue.rival.groundY,0)
  const slam=stage(cue,'paradox','slam')
  assert.equal(slam.lastRivalEvent.type,'rivalHit')
  assert.equal(slam.rival.y,platform.height)
  assert.equal(slam.lastRivalEvent.origin.y,platform.height)
})

test('enrage increases existing strike damage and pressure without shortening the opening tell',()=>{
  const state=readyFight()
  state.jactonCooldowns={...state.jactonCooldowns,reaper:10000,memento:10000}
  for(const [hp,damage,recoveryTime] of [[540,paradox.slamDamage,700],[539,Math.round(paradox.slamDamage*1.2),575]]) {
    const cue=until(place(state,{},{hp}),state=>state.rival.mode==='jactonTell')
    assert.equal(cue.rival.jactonIntent,'paradox')
    assert.equal(cue.rival.modeUntil-cue.rival.modeSince,240)
    const slam=stage(cue,'paradox','slam')
    assert.equal(slam.lastRivalEvent.damage,damage)
    const recovery=until(slam,state=>state.rival.mode==='recover')
    assert.equal(recovery.rival.modeUntil-recovery.rival.modeSince,recoveryTime)
  }
})
