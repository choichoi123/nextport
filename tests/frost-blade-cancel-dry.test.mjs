import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { FROST_RULES, stepFrost } from '../lib/playground-frost.mjs'
import { beginBlade, bladeEvent, bladeSetup, captureCast, recordCastFrame, replayCast,
  replayTimes, reviewLength, stepBlade } from '../lib/frost-blade-drill.mjs'
import { createShoulderCamera, getStartPitch } from '../lib/frost-blade-camera.mjs'
import { createFrostInput, pressFrostPointer } from '../lib/playground-frost-input.mjs'

const combo=(state,lead=60,yaw=0)=>beginBlade(state,'cancelDry',{cancelLeadMs:lead,yaw})
const {light,freeze,spike}=FROST_RULES.skills

function storyCounterWindow(start) {
  let state=start
  while(state.now<10000){
    state=stepBlade(state,10)
    if(state.player.mode==='ready'&&state.rival.mode==='chase'&&state.player.hp<start.player.hp){
      // Strike just before the next tell. An earlier swing during pursuit gives Jacton time for Cut Off.
      if(stepBlade(state,100).rival.mode==='jactonTell')return state
    }
  }
  assert.fail('The opening AI attack did not leave a counter window')
}

test('training and story require both skills and the same left-first lead in [40,110) ms',()=>{
  for(const placement of ['near','story']){
    const start=bladeSetup(placement)
    for(const lead of [undefined,NaN,-1,39.999,110,111]){
      assert.equal(beginBlade(start,'cancelDry',{cancelLeadMs:lead}),start)
    }
    for(const lead of [40,60,109.999]){
      const right=stepBlade(start,lead), cast=combo(right,lead)
      assert.equal(cast.player.mode,'light')
      assert.equal(cast.player.modeUntil,120)
      assert.equal(cast.cooldowns.light,light.cooldown)
    }
    for(const action of ['light','freeze']){
      const busy={...start,cooldowns:{...start.cooldowns,[action]:300}}
      assert.equal(combo(busy),busy)
    }
    const busy=beginBlade(start,'spike')
    assert.equal(combo(busy),busy)
    assert.equal(stepFrost(start,0,{action:'cancelDry'}).player.mode,'ready')
  }
})

test('the live story opponent can be caught before landing after attacking Louise',()=>{
  const start=bladeSetup('story')
  const camera=createShoulderCamera(new PerspectiveCamera(48,16/9))
  const pitch=getStartPitch(start)
  const aim=(state,action)=>camera.aim(state,action,0,pitch)

  // Let the opening AI combo play through. Neither fighter is repositioned.
  const opening=storyCounterWindow(start)
  assert.ok(opening.player.hp<start.player.hp)
  const lift=beginBlade(opening,'spike',aim(opening,'spike'))
  const left=stepBlade(lift,spike.duration)
  assert.equal(left.rival.mode,'launch')
  const landing=left.rival.modeUntil
  const right=stepBlade(left,70)
  const input=createFrostInput()
  assert.equal(pressFrostPointer(input,0,{now:left.now,aim:aim(left,'light'),allowCancelDry:true}),null)
  const command=pressFrostPointer(input,2,{now:right.now,aim:aim(right,'burst'),allowCancelDry:true})
  const cast=beginBlade(right,command.action,command.aim)
  const cut=stepBlade(cast,50)
  assert.equal(cut.rival.mode,'launch')
  assert.equal(cut.rival.modeUntil,landing)
  assert.equal(cut.lastPlayerEvent.damage,8)
  const ice=stepBlade(cut,freeze.windup)
  assert.equal(ice.now,landing-50)
  assert.equal(ice.rival.mode,'frozen')
  assert.equal(ice.rival.freezePose,'launch')
  assert.ok(ice.rival.y>ice.rival.groundY)
  assert.equal(ice.rival.hp,start.rival.hp-spike.damage-8-freeze.damage)
  assert.equal(stepBlade(left,landing-left.now).rival.mode,'down')
})

test('a close story duel still accepts ordinary two-button Dry Ice and a full sword',()=>{
  const close=storyCounterWindow(bladeSetup('story'))
  for(const [first,second,delay] of [[0,2,39.999],[2,0,70]]){
    const input=createFrostInput()
    pressFrostPointer(input,first,{now:close.now,allowCancelDry:true})
    const command=pressFrostPointer(input,second,{now:close.now+delay,allowCancelDry:true})
    const cast=beginBlade(stepBlade(close,delay),command.action,command.aim)
    assert.equal(cast.player.skill,freeze)
    const ice=stepBlade(cast,freeze.windup)
    assert.deepEqual(ice.playerImpacts.map(hit=>hit.action),['freeze'])
    assert.equal(ice.rival.hp,close.rival.hp-freeze.damage)
  }
  const sword=beginBlade(close,'light')
  const cut=stepBlade(sword,light.windup)
  assert.equal(cut.lastPlayerEvent.type,'launch')
  assert.equal(cut.rival.hp,close.rival.hp-light.damage)
})

test('one weak cut staggers in place, then the fan uses the normal windup, damage and cooldown',()=>{
  const start=bladeSetup('near'), cast=combo(stepBlade(start,60))
  const before=stepBlade(cast,59)
  assert.equal(before.rival.hp,start.rival.hp)
  const cut=stepBlade(before,1)
  assert.equal(cut.player.mode,'freeze')
  assert.equal(cut.player.modeSince,120)
  assert.equal(cut.player.skill,freeze)
  assert.equal(cut.cooldowns.freeze,120+freeze.cooldown)
  assert.equal(cut.rival.mode,'hurt')
  assert.equal(cut.rival.z,start.rival.z)
  assert.equal(cut.rival.y,start.rival.y)
  assert.equal(cut.player.z,start.player.z)
  assert.deepEqual([cut.lastPlayerEvent.type,cut.lastPlayerEvent.damage,cut.lastPlayerEvent.cancelDry],
    ['stagger',8,true])
  assert.equal(stepBlade(cut,120).rival.mode,'idle')
  const end=stepBlade(cast,1060)
  assert.deepEqual(end.playerImpacts.map(({action,at})=>[action,at]),[['light',120],['freeze',570]])
  assert.equal(end.player.mode,'ready')
  assert.equal(end.rival.hp,start.rival.hp-8-freeze.damage)
  assert.equal(end.rival.modeUntil,570+freeze.freezeTime)
  assert.equal(bladeEvent(end,cast),end.lastPlayerEvent)
  assert.equal(beginBlade(start,'light').player.skill,light)
  assert.equal(stepBlade(beginBlade(start,'light'),light.windup).lastPlayerEvent.type,'launch')
  assert.equal(beginBlade(start,'freeze').player.skill,freeze)
})

test('Iceberg keeps its original fall on the first hit and freezes above the ground before landing',()=>{
  const start=bladeSetup('near'), lift=beginBlade(start,'spike')
  for(const lead of [40,65,109.9]){
    const right=stepBlade(lift,spike.duration+lead), cast=combo(right,lead)
    const cut=stepBlade(cast,cast.player.skill.windup)
    const reference=stepBlade(lift,cut.now)
    assert.equal(cut.lastPlayerEvent.type,'hit')
    assert.equal(cut.lastPlayerEvent.cancelDry,true)
    for(const key of ['mode','launchAction','modeSince','modeUntil','x','y','z']){
      assert.equal(cut.rival[key],reference.rival[key],key)
    }
    const frozen=stepBlade(cut,freeze.windup)
    assert.equal(frozen.rival.mode,'frozen')
    assert.equal(frozen.rival.freezePose,'launch')
    assert.ok(frozen.rival.y>frozen.rival.groundY)
    assert.equal(cut.rival.modeUntil-frozen.now,50)
    assert.equal(frozen.rival.hp,start.rival.hp-spike.damage-8-freeze.damage)
    const clip=captureCast(cast)
    recordCastFrame(clip,cut)
    recordCastFrame(clip,frozen)
    assert.deepEqual(replayTimes(clip),[cast.player.skill.windup,cast.player.skill.windup+freeze.windup])
    assert.equal(replayCast(clip,cut.now-cast.now).state.rival.mode,'launch')
    assert.equal(replayCast(clip,frozen.now-cast.now).state.rival.mode,'frozen')
    assert.ok(reviewLength(cast)>=frozen.rival.modeUntil-cast.now)
  }
})

test('early or late counterattacks interrupt the correct stage and its replay',()=>{
  for(const rightAt of [1000,1020]){
    const cast=combo(stepBlade(bladeSetup('stationary'),rightAt),60,Math.PI)
    const clip=captureCast(cast), after=stepBlade(cast,300)
    recordCastFrame(clip,after)
    assert.equal(clip.interruptedAt,1070)
    assert.deepEqual(replayTimes(clip),rightAt===1000?[60,70]:[50])
    assert.equal(after.cooldowns.freeze,rightAt===1000?1060+freeze.cooldown:0)
    const later=stepBlade(after,1200)
    assert.notEqual(later.lastPlayerEvent?.type,'frozen')
  }
})

test('each stage checks its own range and down policy; a lethal first cut ends the cast',()=>{
  for(const [place,first,second] of [['center','range','frozen'],['outside','range','range'],['down','down','down']]){
    const cast=combo(bladeSetup(place))
    const cut=stepBlade(cast,60), fan=stepBlade(cut,freeze.windup)
    assert.equal(cut.lastPlayerEvent.reason,first)
    assert.equal(fan.lastPlayerEvent.reason??fan.lastPlayerEvent.type,second)
  }
  const near=bladeSetup('near')
  near.rival.hp=8
  const cast=combo(near), end=stepBlade(cast,1000)
  assert.equal(end.phase,'win')
  assert.equal(end.cooldowns.freeze,0)
  assert.equal(end.playerImpacts.length,1)
  assert.deepEqual(replayTimes(captureCast(cast)),[60])
})
