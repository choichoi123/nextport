import test from 'node:test'
import assert from 'node:assert/strict'
import { FROST_RULES, FROST_TIMING_FIELDS, createFrost, createFrostSkillRules, frostFloorAt, isFrostLightInHitArea, previewFrostSlide, resetFrostPracticeResources, sampleFrostSlide, stepFrost } from '../lib/playground-frost.mjs'

const { skills,hiddenSkills,player:playerRules,rival:rivalRules } = FROST_RULES
const forward = (state,time) => stepFrost(state,time,{ moveZ:-1,yaw:0 })
const cast = (state,action,time=skills[action].duration,aim={}) => stepFrost(state,time,{ yaw:0,action,...aim })
const practice = rivalMaxHp => createFrost('charge',{ passiveRival:true,rivalMaxHp })
const aimAt = ({ rival }) => ({ aimX:rival.x,aimZ:rival.z })
const fixedPositions = (player,rival,rivalMaxHp) => {
  const state=practice(rivalMaxHp)
  const atFloor = (actor,position) => {
    const y=frostFloorAt(position.x,position.z)
    return { ...actor,groundY:y,y,...position }
  }
  return { ...state,player:atFloor(state.player,player),rival:atFloor(state.rival,rival) }
}
const samePosition = (actual,expected) => {
  assert.ok(Math.hypot(actual.x-expected.x,actual.z-expected.z)<1e-7)
}

test('each default strike uses its configured hit time and full action window',()=>{
  const timings=[
    ['light',250,800,'launch'],
    ['burst',250,800,'hit'],
    ['freeze',450,1000,'frozen'],
    ['spike',300,800,'launch'],
    ['ultimate',300,800,'frozen'],
    ['grab',600,800,'grabImpact'],
  ]
  for(const [action,impact,duration,type] of timings) {
    const initial=action==='grab'?grabPractice():practice()
    const started=cast(initial,action,0,aimAt(initial))
    assert.equal(skills[action].duration,duration,action)
    assert.equal(started.player.modeUntil,initial.now+duration,action)
    const poised=stepFrost(started,impact-1)
    assert.equal(poised.rival.hp,initial.rival.hp,action)
    const struck=stepFrost(poised,1)
    assert.equal(struck.lastPlayerEvent.type,type,action)
    assert.equal(struck.lastPlayerEvent.at,initial.now+impact,action)
    assert.ok(struck.rival.hp<initial.rival.hp,action)
    const recovery=stepFrost(struck,duration-impact-1)
    assert.equal(recovery.player.mode,action,action)
    if(action==='burst') {
      assert.equal(recovery.lastPlayerEvent.finalHit,true)
      assert.equal(recovery.lastPlayerEvent.at,initial.now+322)
    }
    assert.equal(stepFrost(recovery,0,{ action:'slide' }).player.mode,action,action)
    const ready=stepFrost(recovery,1)
    assert.equal(ready.player.mode,'ready',action)
    assert.equal(ready.player.modeSince,initial.now+duration,action)
  }
})

test('practice timing values stay within action and recovery bounds',()=>{
  assert.strictEqual(createFrostSkillRules(),skills)
  assert.strictEqual(createFrostSkillRules(Object.fromEntries(Object.entries(FROST_TIMING_FIELDS).map(([field,{value}])=>[field,value]))),skills)
  const tuned=createFrostSkillRules({ lightHit:9999,burstHit:9999,freezeHit:0,spikeHit:350.5,
    ultimateHit:'600',grabHit:Infinity,freezeDuration:700,ultimateFreezeDuration:9999,slideHit:300,duration:1 })
  assert.equal(tuned.light.windup,FROST_TIMING_FIELDS.lightHit.max)
  assert.ok(tuned.light.advanceStart<tuned.light.windup)
  assert.equal(tuned.burst.windup+2*tuned.burst.packetInterval,752)
  assert.equal(tuned.freeze.windup,FROST_TIMING_FIELDS.freezeHit.min)
  assert.equal(tuned.freeze.spread,188)
  assert.equal(tuned.freeze.freezeTime,700)
  assert.strictEqual(tuned.spike,skills.spike)
  assert.equal(tuned.ultimate.windup,skills.ultimate.windup)
  assert.equal(tuned.ultimate.freezeTime,FROST_TIMING_FIELDS.ultimateFreezeDuration.max)
  assert.strictEqual(tuned.grab,skills.grab)
  assert.strictEqual(tuned.slide,skills.slide)
  assert.ok(Object.isFrozen(tuned))
  for(const [action,rule] of Object.entries(tuned)) {
    assert.equal(rule.duration,skills[action].duration,action)
    assert.ok(Object.isFrozen(rule),action)
  }
})

test('a cast locks all adjusted hit and freeze timings until it finishes',()=>{
  const tuned=createFrostSkillRules({ lightHit:380,burstHit:440,freezeHit:410,spikeHit:425,
    ultimateHit:460,grabHit:490,freezeDuration:1350,ultimateFreezeDuration:2600 })
  const changed=createFrostSkillRules({ lightHit:750,burstHit:680,freezeHit:950,spikeHit:750,
    ultimateHit:750,grabHit:750,freezeDuration:250,ultimateFreezeDuration:250 })
  const scenarios=[['light',380],['burst',440],['freeze',410],['spike',425],['ultimate',460],['grab',490]]
  for(const [action,impact] of scenarios) {
    const start=action==='grab'?grabPractice():practice(500)
    const started=cast(start,action,0,{ ...aimAt(start),skillRules:tuned })
    assert.strictEqual(started.player.skill,tuned[action],action)
    const poised=stepFrost(started,impact-1,{ skillRules:changed })
    assert.equal(poised.rival.hp,start.rival.hp,action)
    const struck=stepFrost(poised,1,{ skillRules:changed })
    assert.equal(struck.lastPlayerEvent.at,start.now+impact,action)
    assert.ok(struck.rival.hp<start.rival.hp,action)
    if(action==='grab') assert.equal(struck.grab.caughtAt,start.now+skills.grab.windup)
    const finished=stepFrost(struck,tuned[action].duration-impact,{ skillRules:changed })
    assert.equal(finished.player.mode,'ready',action)
    assert.equal(finished.player.modeSince,start.now+skills[action].duration,action)
    assert.equal(finished.player.skill,null,action)
    if(action==='burst') assert.equal(finished.lastPlayerEvent.at,start.now+impact+2*skills.burst.packetInterval)
    if(action==='freeze'||action==='ultimate') {
      const thawAt=start.now+impact+tuned[action].freezeTime
      const stillFrozen=stepFrost(finished,thawAt-finished.now-1,{ skillRules:changed })
      assert.equal(stillFrozen.rival.mode,'frozen',action)
      assert.equal(stillFrozen.rival.modeUntil,thawAt,action)
      assert.equal(stepFrost(stillFrozen,1,{ skillRules:changed }).rival.mode,'idle',action)
    }
    const next=cast(finished,'freeze',0,{ ...aimAt(finished),skillRules:changed })
    if(action!=='freeze') assert.strictEqual(next.player.skill,changed.freeze,action)
  }
})

test('dry ice freezes on the configured beat, and close-range burst still awards combo points',()=>{
  const burstDamage=skills.burst.packetDamage.reduce((sum,damage)=>sum+damage,skills.burst.comboDamage)
  const setup={passiveRival:true,rivalMaxHp:skills.freeze.damage+burstDamage+skills.ultimate.damage+skills.spike.damage}
  const original=createFrost('charge',setup)
  let state=cast(original,'freeze',skills.freeze.windup-1)
  assert.deepEqual(original,createFrost('charge',setup))
  assert.equal(state.rival.mode,'idle')
  assert.equal(state.lastPlayerEvent,null)
  state=stepFrost(state,1)
  assert.equal(state.rival.mode,'frozen')
  assert.equal(state.lastPlayerEvent.at,skills.freeze.windup)
  assert.equal(state.rival.modeUntil-state.lastPlayerEvent.at,1800)
  assert.equal(state.cooldowns.freeze,8000)
  const thawAt=state.rival.modeUntil
  state=stepFrost(state,state.player.modeUntil-state.now)
  const burstAt=state.now
  state=cast(state,'burst')
  assert.equal(state.lastPlayerEvent.hits,3)
  assert.equal(state.lastPlayerEvent.combo,true)
  assert.equal(state.lastPlayerEvent.close,true)
  assert.equal(state.cooldowns.burst,burstAt+10000)
  assert.equal(state.comboCount,1)
  assert.equal(state.closeCount,1)
  assert.equal(state.rival.mode,'frozen')
  samePosition(state.rival,original.rival)
  state=stepFrost(state,thawAt-state.now)
  assert.equal(state.rival.mode,'launch')
  state=stepFrost(state,state.rival.modeUntil-state.now)
  assert.equal(state.rival.mode,'down')
  assert.equal(state.rival.downFromLaunch,true)
  state=cast(state,'ultimate')
  assert.equal(state.rival.mode,'frozen')
  assert.equal(state.rival.downFromLaunch,false)
  assert.equal(state.rival.modeUntil-state.lastEvent.at,2000)
  state=cast(state,'spike',skills.spike.duration,{ aimX:state.rival.x,aimZ:state.rival.z })
  assert.equal(state.phase,'win')
  assert.equal(state.rival.mode,'ko')
  assert.deepEqual(state.result,{ points:140,victory:100,combo:20,close:20 })
  assert.strictEqual(stepFrost(state,1000,{ action:'freeze' }),state)
})

test('a three-hit burst emits unequal packets at separate times before launch and landing',()=>{
  const { windup, packetInterval, packetDamage, launchTime, downTime, knockback } = skills.burst
  let state=practice()
  const started=state.now
  const rivalZ=state.rival.z
  const originalHp=state.rival.hp
  state=cast(state,'burst',windup-1)
  assert.equal(state.rival.hp,originalHp)
  state=stepFrost(state,1)
  assert.equal(state.rival.hp,originalHp-packetDamage[0])
  assert.equal(state.lastEvent.hitIndex,1)
  assert.equal(state.lastEvent.remainingHits,2)
  assert.equal(state.lastEvent.at,started+windup)
  state=stepFrost(state,packetInterval)
  assert.equal(state.rival.hp,originalHp-packetDamage[0]-packetDamage[1])
  assert.equal(state.lastEvent.hitIndex,2)
  assert.equal(state.lastEvent.remainingHits,1)
  assert.equal(state.lastEvent.at,started+windup+packetInterval)
  state=stepFrost(state,packetInterval)
  assert.equal(state.rival.hp,originalHp-packetDamage.reduce((sum,damage)=>sum+damage,0))
  assert.equal(state.lastEvent.damage,packetDamage[2])
  assert.equal(state.lastEvent.hitIndex,3)
  assert.equal(state.lastEvent.remainingHits,0)
  assert.equal(state.lastEvent.at,started+windup+packetInterval*2)
  assert.equal(state.lastEvent.finalHit,true)
  assert.equal(state.rival.mode,'launch')
  assert.equal(state.rival.z,rivalZ)
  const airborne=stepFrost(state,Math.floor(launchTime/2))
  assert.equal(airborne.rival.mode,'launch')
  assert.ok(airborne.rival.z<rivalZ && airborne.rival.z>airborne.rival.targetZ)
  const landed=stepFrost(state,launchTime)
  assert.equal(landed.rival.mode,'down')
  assert.ok(Math.abs(rivalZ-landed.rival.z-knockback[2])<1e-7)
  assert.equal(landed.rival.modeUntil-landed.now,downTime)
})

test('a burst uses distance bands and reports range, facing and an expired combo at impact',()=>{
  const start=createFrost('approach',{ passiveRival:true })
  assert.equal(cast(start,'burst',skills.burst.windup).lastPlayerEvent.reason,'range')
  const inRange=forward(start,500)
  assert.equal(cast(inRange,'burst',skills.burst.windup,{ aimX:0,aimZ:8 }).lastPlayerEvent.reason,'angle')
  const far=cast(forward(start,350),'burst',skills.burst.windup)
  assert.equal(far.lastPlayerEvent.hits,1)
  assert.equal(far.rival.hp,start.rival.hp-skills.burst.packetDamage[0])
  const middle=cast(inRange,'burst',skills.burst.windup+skills.burst.packetInterval)
  assert.equal(middle.lastPlayerEvent.hits,2)
  assert.equal(middle.rival.hp,start.rival.hp-skills.burst.packetDamage[0]-skills.burst.packetDamage[1])
  let frozen=cast(inRange,'freeze')
  assert.equal(cast(frozen,'burst',skills.burst.windup).lastPlayerEvent.hits,2)
  frozen=stepFrost(frozen,frozen.rival.modeUntil-frozen.now-skills.burst.windup+1)
  assert.equal(cast(frozen,'burst',skills.burst.windup).lastPlayerEvent.combo,true)
  const afterGrace=stepFrost(frozen,skills.burst.thawComboGrace)
  const late=cast(afterGrace,'burst',skills.burst.windup)
  assert.equal(late.lastPlayerEvent.combo,false)
  assert.equal(late.lastPlayerEvent.comboExpired,true)
  assert.equal(late.comboCount,0)
})

test('the ground strike keeps the chosen coordinates and launches only within its circle',()=>{
  const initial=practice()
  const target={ aimX:initial.rival.x,aimZ:initial.rival.z }
  let state=cast(initial,'spike',skills.spike.windup-10,target)
  const pending=state.player
  assert.equal(state.rival.mode,'idle')
  assert.equal(pending.targetX,target.aimX)
  assert.equal(pending.targetZ,target.aimZ)
  assert.equal(state.cooldowns.spike,initial.now+4000)
  state=stepFrost(state,10,{ yaw:Math.PI,aimX:8,aimZ:8 })
  assert.equal(state.rival.mode,'launch')
  assert.equal(state.lastPlayerEvent.at,skills.spike.windup)
  assert.equal(cast(initial,'spike',skills.spike.windup,{ aimX:1.8,aimZ:0 }).lastPlayerEvent.reason,'range')
})

test('the ultimate uses the caster center even when facing away, and misses outside its radius',()=>{
  const original=practice(500)
  let charging=cast(original,'ultimate',skills.ultimate.windup-1,{ yaw:Math.PI,aimX:6,aimZ:8 })
  assert.equal(charging.rival.hp,original.rival.hp)
  assert.equal(charging.player.targetX,original.player.x)
  assert.equal(charging.player.targetZ,original.player.z)
  assert.equal(charging.cooldowns.ultimate,110000)
  charging=stepFrost(charging,1)
  assert.equal(charging.lastEvent.action,'ultimate')
  assert.equal(charging.lastEvent.at,skills.ultimate.windup)
  assert.equal(charging.lastEvent.type,'frozen')
  assert.equal(charging.rival.modeUntil-charging.now,2000)
  assert.equal(charging.rival.hp,original.rival.hp-skills.ultimate.damage)

  const missed=cast(fixedPositions({x:0,z:0},{x:0,z:-(skills.ultimate.range+.5)}),'ultimate',skills.ultimate.windup)
  assert.equal(missed.lastEvent.type,'miss')
  assert.equal(missed.lastEvent.reason,'range')
  assert.equal(missed.rival.hp,FROST_RULES.maxRivalHp)
})

test('a glide can dodge a locked charge and remains within arena bounds',()=>{
  const initial=forward(createFrost(),390)
  const dodge=cast(initial,'slide',skills.slide.duration,{ aimX:4,aimZ:initial.player.z })
  const safe=stepFrost(dodge,550)
  assert.equal(safe.player.hp,FROST_RULES.maxPlayerHp)
  const edge=stepFrost(createFrost(),1400,{ moveZ:1 })
  const out=cast(edge,'slide',skills.slide.duration,{ aimX:0,aimZ:100 })
  assert.ok(out.player.z<=FROST_RULES.bound-playerRules.radius)
})

test('each drill starts deterministically, and doing nothing loses without awarding bonus points',()=>{
  const charge=createFrost(), approach=createFrost('approach')
  assert.notEqual(charge.rival.x,approach.rival.x)
  assert.deepEqual(approach,createFrost('approach'))
  for(const state of [charge,approach]) {
    const nearDefeat={ ...state,player:{ ...state.player,hp:rivalRules.damage } }
    const lost=stepFrost(nearDefeat,22000)
    assert.equal(lost.phase,'loss')
    assert.equal(lost.player.mode,'ko')
    assert.deepEqual(lost.result,{ points:0,victory:0,combo:0,close:0 })
    assert.equal(createFrost(state.drill).player.hp,FROST_RULES.maxPlayerHp)
  }
})

function receiveCharge(state,offsetX=0,offsetZ=-1.03) {
  const { player,now }=state
  const rival={ ...state.rival,x:player.x+offsetX,z:player.z+offsetZ,y:player.y,groundY:player.groundY,
    yaw:Math.atan2(-offsetX,offsetZ),mode:'charge',modeSince:now,modeUntil:now+rivalRules.charge,pending:true }
  return stepFrost({ ...state,rival },10)
}

test('player reactions keep the source heading from all sides and displace away from the hit',()=>{
  for(const [offsetX,offsetZ] of [[0,-1.03],[1.03,0],[0,1.03],[-1.03,0]]) {
    const state=createFrost('reaction')
    const hurt=receiveCharge(state,offsetX,offsetZ)
    assert.equal(hurt.player.mode,'hurt')
    assert.equal(hurt.player.hp,FROST_RULES.maxPlayerHp-rivalRules.damage)
    assert.equal(hurt.lastEvent.type,'rivalHit')
    assert.equal(hurt.lastEvent.reaction,'knockback')
    assert.ok(Math.abs(Math.sin(hurt.player.reactionYaw)-offsetX/1.03)<1e-7)
    assert.ok(Math.abs(-Math.cos(hurt.player.reactionYaw)-offsetZ/1.03)<1e-7)

    const knockback=stepFrost(hurt,playerRules.hitStun,{ yaw:.65,action:'light' })
    assert.equal(knockback.player.mode,'knockback')
    assert.equal(knockback.player.yaw,state.player.yaw)
    assert.equal(knockback.player.reactionYaw,hurt.player.reactionYaw)
    assert.equal(knockback.cooldowns.light,0)
    samePosition(knockback.player,state.player)

    const recovered=stepFrost(knockback,playerRules.knockbackTime)
    assert.equal(recovered.player.mode,'ready')
    assert.equal(recovered.player.reaction,null)
    assert.ok(Math.abs(recovered.player.x-state.player.x+offsetX*playerRules.knockbackDistance/1.03)<1e-7)
    assert.ok(Math.abs(recovered.player.z-state.player.z+offsetZ*playerRules.knockbackDistance/1.03)<1e-7)
    assert.equal(state.player.hp,FROST_RULES.maxPlayerHp)
  }
})

test('active reaction practice yields a recoverable down before a separate terminal defeat',()=>{
  const state=createFrost('reaction')
  assert.equal(state.drill,'reaction')
  assert.equal(state.passiveRival,false)
  assert.notEqual(state.player.x,state.rival.x)
  const first=stepFrost(state,800)
  assert.equal(first.lastEvent.reaction,'knockback')
  const second=stepFrost(first,1660)
  assert.equal(second.player.mode,'down')
  assert.equal(second.lastEvent.reaction,'down')
  assert.equal(second.player.hp,FROST_RULES.maxPlayerHp-2*rivalRules.damage)
  assert.equal(second.phase,'active')
  assert.equal(second.result,null)
  const recovered=stepFrost(second,second.player.modeUntil-second.now,{ action:'burst' })
  assert.equal(recovered.player.mode,'ready')
  assert.equal(recovered.cooldowns.burst,0)

  const nearDefeat={ ...recovered,player:{ ...recovered.player,hp:rivalRules.damage } }
  const defeated=stepFrost(nearDefeat,12000)
  assert.equal(defeated.phase,'loss')
  assert.equal(defeated.player.mode,'ko')
  assert.equal(defeated.player.reaction,'ko')
  assert.equal(defeated.player.hp,0)
  assert.equal(defeated.lastEvent.reaction,'ko')
  assert.equal(stepFrost(defeated,5000,{ moveZ:-1,action:'light' }),defeated)
})

test('launch practice keeps the impact bearing through lift, apex, landing and recovery',()=>{
  const { launchHitStun,launchTime,launchDistance,downTime }=playerRules
  for(const [dx,dz] of [[0,-1],[1,0],[0,1],[-1,0]]) {
    const hurt=receiveCharge(createFrost('launch'),dx*1.03,dz*1.03)
    assert.equal(hurt.player.mode,'hurt')
    assert.equal(hurt.lastEvent.reaction,'launch')
    assert.equal(hurt.player.hp,FROST_RULES.maxPlayerHp-rivalRules.damage)
    const lifted=stepFrost(hurt,launchHitStun)
    assert.equal(lifted.player.mode,'launch')
    assert.equal(lifted.player.launchFromY,0)
    assert.equal(lifted.player.launchApexAt,lifted.now+launchTime/2)
    const apex=stepFrost(lifted,launchTime/2,{ moveX:1,moveZ:1,yaw:1,action:'burst' })
    assert.ok(Math.abs(apex.player.y-.891)<1e-7)
    assert.ok(Math.abs(apex.player.velocityY)<1e-7)
    assert.equal(apex.cooldowns.burst,0)
    assert.equal(apex.player.reactionYaw,hurt.player.reactionYaw)
    const dropping=stepFrost(apex,launchTime/2-5)
    assert.equal(dropping.player.mode,'launch')
    assert.ok(dropping.player.y>0 && dropping.player.y<.05)
    assert.ok(dropping.player.velocityY<0)
    const landed=stepFrost(dropping,5)
    assert.equal(landed.player.mode,'down')
    assert.equal(landed.player.downFromLaunch,true)
    assert.equal(landed.player.y,0)
    assert.equal(landed.player.velocityY,0)
    assert.ok(Math.abs(landed.player.x-hurt.player.x+dx*launchDistance)<1e-7)
    assert.ok(Math.abs(landed.player.z-hurt.player.z+dz*launchDistance)<1e-7)
    const ready=stepFrost(landed,downTime)
    assert.equal(ready.player.mode,'ready')
    assert.equal(ready.player.reaction,null)
    assert.equal(ready.player.hp,hurt.player.hp)
  }
})

test('launch displacement respects walls and the raised platform while landing on the current floor',()=>{
  const launchEast = (x,y) => {
    const state=createFrost('launch')
    state.player={ ...state.player,x,z:0,y,groundY:y }
    return stepFrost(receiveCharge(state,-1.03,0),playerRules.launchHitStun)
  }
  const wall=stepFrost(launchEast(8.2,0),playerRules.launchTime)
  assert.ok(Math.abs(wall.player.x-(FROST_RULES.bound-playerRules.radius))<1e-7)
  assert.equal(wall.player.mode,'down')
  const blocked=stepFrost(launchEast(3.75,0),playerRules.launchTime)
  assert.ok(blocked.player.x<FROST_RULES.platform.x-FROST_RULES.platform.width/2)
  assert.equal(blocked.player.y,0)
  assert.equal(blocked.player.mode,'down')
  const edge=stepFrost(launchEast(6.2,FROST_RULES.platform.height),playerRules.launchTime)
  assert.equal(edge.player.mode,'launch')
  assert.equal(edge.player.groundY,0)
  assert.ok(edge.player.y>0)
  const landed=stepFrost(edge,edge.player.modeUntil-edge.now)
  assert.equal(landed.player.mode,'down')
  assert.equal(landed.player.y,0)
})

test('launch practice gives time to recover between hits and preserves terminal defeat',()=>{
  const state=createFrost('launch')
  assert.equal(state.drill,'launch')
  const nearDefeat={ ...state,player:{ ...state.player,hp:4*rivalRules.damage+1 } }
  const end=stepFrost(nearDefeat,16000)
  assert.equal(end.player.hitsTaken,5)
  assert.equal(end.player.hp,0)
  assert.equal(end.phase,'loss')
  assert.equal(end.player.mode,'ko')
  assert.equal(end.lastEvent.reaction,'ko')
  assert.equal(stepFrost(end,500),end)

  const lower=createFrost('launch')
  lower.player={ ...lower.player,x:4.1,z:0,y:FROST_RULES.platform.height,groundY:FROST_RULES.platform.height }
  lower.rival={ ...lower.rival,x:3.1,z:0,yaw:Math.PI/2,mode:'charge',modeUntil:rivalRules.charge,pending:true }
  const missed=stepFrost(lower,rivalRules.charge)
  assert.equal(missed.player.hp,FROST_RULES.maxPlayerHp)
  assert.equal(missed.lastEvent.type,'rivalMiss')
})

test('Louise starts with 1,800 life and each rival starts with its own maximum',()=>{
  for(const drill of ['charge','approach','wall','height','reaction','launch']) {
    const passiveRival=!['reaction','launch'].includes(drill)
    const scout=createFrost(drill,{passiveRival})
    const jacton=createFrost(drill,{passiveRival,rivalMaxHp:FROST_RULES.maxJactonHp})
    assert.equal(scout.player.hp,1800,drill)
    assert.equal(scout.player.maxHp,1800,drill)
    assert.deepEqual(scout.player,jacton.player,drill)
    assert.equal(scout.rival.hp,100,drill)
    assert.equal(scout.rival.maxHp,100,drill)
    assert.deepEqual(jacton.rival,{...scout.rival,hp:1800,maxHp:1800},drill)
  }
})

test('the practice reset restores each actor and clears cooldowns without interrupting an active cast',()=>{
  for(const rivalMaxHp of [FROST_RULES.maxRivalHp,FROST_RULES.maxJactonHp]) {
    const round=createFrost('charge',{passiveRival:true,rivalMaxHp})
    const damaged={...round,player:{...round.player,hp:round.player.maxHp-rivalRules.damage}}
    const frozen=cast(damaged,'freeze')
    const active=cast(frozen,'burst',skills.burst.windup,aimAt(frozen))
    const snapshot=structuredClone(active)
    assert.equal(active.player.mode,'burst')
    assert.equal(active.rival.mode,'frozen')
    assert.equal(active.lastPlayerEvent.hitIndex,1)
    assert.ok(active.comboCount>0)

    const restored=resetFrostPracticeResources(active)
    assert.deepEqual(restored,{
      ...active,
      player:{...active.player,hp:1800},
      rival:{...active.rival,hp:rivalMaxHp},
      cooldowns:round.cooldowns,
    })
    assert.deepEqual(resetFrostPracticeResources(restored),restored)
    assert.deepEqual(active,snapshot)
    const continued=stepFrost(restored,skills.burst.packetInterval)
    assert.equal(continued.lastPlayerEvent.hitIndex,2)
    assert.equal(continued.rival.hp,rivalMaxHp-skills.burst.packetDamage[1])
  }
})

test('the practice reset cannot revive a lethal hit or reopen a finished round',()=>{
  const round=practice()
  const weakRival={...round,rival:{...round.rival,hp:skills.light.damage}}
  const struck=cast(weakRival,'light',skills.light.windup)
  assert.equal(struck.phase,'active')
  assert.equal(struck.rival.hp,0)
  const reset=resetFrostPracticeResources(struck)
  assert.equal(reset.rival.hp,0)
  const won=stepFrost(reset,skills.light.duration-skills.light.windup)
  assert.equal(won.phase,'win')
  assert.strictEqual(resetFrostPracticeResources(won),won)

  const reactive=createFrost('reaction')
  const weakPlayer={...reactive,player:{...reactive.player,hp:rivalRules.damage}}
  const lost=receiveCharge(weakPlayer)
  assert.equal(lost.phase,'loss')
  assert.strictEqual(resetFrostPracticeResources(lost),lost)
})

test('passive practice keeps both targets in place without attacking while the player moves or waits',()=>{
  for(const [drill,distance] of [['charge',1.45],['approach',4.70]]) {
    const state=createFrost(drill,{ passiveRival:true })
    assert.equal(state.rival.mode,'idle')
    assert.equal(state.rival.x,state.player.x)
    assert.ok(Math.abs(state.player.z-state.rival.z-distance)<1e-7)
    const next=stepFrost(state,12000,{ moveX:1,moveZ:1,yaw:Math.PI })
    assert.equal(next.phase,'active')
    assert.equal(next.player.hp,FROST_RULES.maxPlayerHp)
    assert.deepEqual(next.rival,state.rival)
    assert.equal(next.lastEvent,null)
  }
})

test('the passive target still launches, lands, and recovers without walking back or hurting the player',()=>{
  const original=practice(200)
  const launched=cast(original,'burst',skills.burst.windup+2*skills.burst.packetInterval)
  assert.equal(launched.rival.mode,'launch')
  const landed=stepFrost(launched,launched.rival.modeUntil-launched.now)
  assert.equal(landed.rival.mode,'down')
  assert.ok(landed.rival.z<original.rival.z)
  const standing=stepFrost(landed,landed.rival.modeUntil-landed.now)
  assert.equal(standing.rival.mode,'idle')
  assert.equal(standing.rival.z,landed.rival.z)
  const frozen=cast(forward(standing,220),'freeze')
  assert.equal(frozen.rival.mode,'frozen')
  const recovered=stepFrost(frozen,3000)
  assert.equal(recovered.rival.mode,'idle')
  assert.equal(recovered.rival.x,landed.rival.x)
  assert.equal(recovered.rival.z,landed.rival.z)
  assert.equal(recovered.player.hp,FROST_RULES.maxPlayerHp)
})

test('a light swing ignores the floor target and keeps the press heading through its windup',()=>{
  const original=createFrost('charge',{ passiveRival:true })
  const pointBehind={ aimX:original.player.x,aimZ:original.player.z+2 }
  const fallback=cast(original,'light',skills.light.windup,pointBehind)
  assert.equal(fallback.lastEvent.type,'launch')
  assert.equal(fallback.player.yaw,0)

  const facingAway=cast(original,'light',skills.light.windup,{ yaw:Math.PI,aimX:original.rival.x,aimZ:original.rival.z })
  assert.equal(facingAway.lastEvent.type,'miss')
  assert.equal(facingAway.rival.hp,FROST_RULES.maxRivalHp)

  const starting=cast(original,'light',1,{ yaw:Math.PI/2,actionYaw:0,...pointBehind })
  const hit=stepFrost(starting,skills.light.windup-1,{ yaw:Math.PI })
  assert.equal(hit.player.yaw,0)
  assert.equal(hit.lastEvent.type,'launch')
  assert.equal(hit.lastEvent.at,skills.light.windup)
})

test('the light reticle checks current contact geometry with the view heading',()=>{
  const {range}=skills.light
  const atBoundary=fixedPositions({x:0,z:0},{x:0,z:-range})
  assert.equal(isFrostLightInHitArea(atBoundary,0),true)
  assert.equal(isFrostLightInHitArea(atBoundary,Math.PI/2),false)
  assert.equal(isFrostLightInHitArea(atBoundary,Math.PI),false)
  assert.equal(isFrostLightInHitArea(fixedPositions({x:0,z:0},{x:0,z:-range-.01})),false)
  assert.equal(isFrostLightInHitArea({...atBoundary,rival:{...atBoundary.rival,y:1.50}}),true)
  assert.equal(isFrostLightInHitArea({...atBoundary,rival:{...atBoundary.rival,y:1.51}}),false)
  assert.equal(isFrostLightInHitArea({...atBoundary,rival:{...atBoundary.rival,hp:0}}),false)
  assert.equal(isFrostLightInHitArea({...atBoundary,phase:'loss'}),false)

  const withinLunge=fixedPositions({x:0,z:0},{x:0,z:-2.3})
  assert.equal(isFrostLightInHitArea(withinLunge),false)
  assert.equal(cast(withinLunge,'light').rival.hp,FROST_RULES.maxRivalHp-skills.light.damage)
})

test('blade, revolver and dry ice gain one tile to either side of their existing forward sector',()=>{
  const {gridSize}=FROST_RULES
  const player={x:-2,z:0}
  // Hold the blade origin fixed to measure its impact region independently of its lunge.
  const skillRules={...skills,light:{...skills.light,advanceDistance:0}}
  for (const action of ['light','burst','freeze']) {
    const {range,halfAngle,windup}=skills[action]
    for (const yaw of [0,Math.PI/3]) {
      const stateAt=(depth,lateral)=>fixedPositions(player,{
        x:player.x+depth*Math.sin(yaw)+lateral*Math.cos(yaw),
        z:player.z-depth*Math.cos(yaw)+lateral*Math.sin(yaw),
      })
      const strike=(depth,lateral)=>cast(stateAt(depth,lateral),action,windup,{yaw,skillRules})
      for (const depth of [range*.28,range*.90]) {
        const oldHalfWidth=Math.min(depth*Math.tan(halfAngle),Math.sqrt(range**2-depth**2))
        for (const side of [-1,1]) {
          const inner=side*(oldHalfWidth+gridSize-.02)
          const outer=side*(oldHalfWidth+gridSize+.02)
          const label=`${action}, heading ${yaw}, depth ${depth}, side ${side}`
          const hit=strike(depth,inner), miss=strike(depth,outer)
          assert.ok(hit.rival.hp<hit.rival.maxHp,label)
          assert.equal(miss.lastPlayerEvent.type,'miss',label)
          if (action==='light') {
            assert.equal(isFrostLightInHitArea(stateAt(depth,inner),yaw),true,label)
            assert.equal(isFrostLightInHitArea(stateAt(depth,outer),yaw),false,label)
          }
        }
      }
      assert.equal(strike(range+.02,gridSize*.98).lastPlayerEvent.type,'miss',`${action} past forward reach`)
      assert.equal(strike(-.15,gridSize*.98).lastPlayerEvent.type,'miss',`${action} behind the player`)
    }
  }
})

test('a blade lunge keeps a nearby flank target inside the widened arc',()=>{
  const original=fixedPositions({x:0,z:0},{x:1.22,z:-.78})
  assert.equal(isFrostLightInHitArea(original),true)
  const struck=cast(original,'light',skills.light.windup)
  assert.equal(struck.lastPlayerEvent.type,'launch')
  assert.ok(struck.player.z<0 && struck.player.z>original.rival.z)
  assert.equal(struck.rival.hp,original.rival.hp-skills.light.damage)
})

test('crystal blade advances one grid square and launches the target one square before it goes down',()=>{
  const clear=fixedPositions({x:-4,z:4},{x:0,z:-4})
  const moving=cast(clear,'light',skills.light.windup)
  assert.equal(moving.player.x,clear.player.x)
  assert.ok(Math.abs(clear.player.z-moving.player.z-FROST_RULES.gridSize)<1e-7)

  const original=practice()
  const poised=cast(original,'light',skills.light.windup-1)
  assert.equal(poised.rival.hp,original.rival.hp)
  const struck=stepFrost(poised,1)
  assert.equal(struck.lastPlayerEvent.at,skills.light.windup)
  assert.equal(struck.rival.mode,'launch')
  assert.equal(struck.rival.launchAction,'light')
  assert.equal(struck.rival.fallBack,true)
  assert.equal(struck.rival.hp,original.rival.hp-skills.light.damage)
  const rising=stepFrost(struck,Math.floor(skills.light.launchTime/2))
  assert.ok(rising.rival.y>rising.rival.groundY)
  assert.ok(rising.rival.z<original.rival.z)
  const beforeLanding=stepFrost(struck,skills.light.launchTime-1)
  assert.equal(beforeLanding.rival.mode,'launch')
  const settled=stepFrost(beforeLanding,1)
  assert.equal(settled.rival.mode,'down')
  assert.ok(Math.abs(settled.rival.y-settled.rival.groundY)<1e-7)
  samePosition(settled.rival,{x:original.rival.x,z:original.rival.z-FROST_RULES.gridSize})
  assert.equal(settled.rival.modeUntil-settled.now,skills.light.downTime)
})

test('dry ice uses the aimed fan and preserves the freeze through blade and burst until contact can knock back',()=>{
  const original=practice(200)
  const outsideFan=fixedPositions({x:0,z:3},{x:1.9,z:3})
  const missed=cast(outsideFan,'freeze',skills.freeze.windup)
  assert.equal(missed.lastPlayerEvent.reason,'angle')
  assert.equal(missed.rival.hp,100)
  const farther=fixedPositions({x:0,z:4},{x:.35,z:1.1})
  const nearEdge=cast(farther,'freeze',skills.freeze.windup-1)
  assert.equal(nearEdge.rival.hp,100)
  assert.equal(stepFrost(nearEdge,1).rival.mode,'frozen')

  const frozen=cast(original,'freeze')
  const thawAt=frozen.rival.modeUntil
  const slashed=cast(frozen,'light')
  assert.equal(slashed.rival.mode,'frozen')
  assert.equal(slashed.rival.modeUntil,thawAt)
  assert.equal(slashed.rival.hp,original.rival.hp-skills.freeze.damage-skills.light.damage)
  samePosition(slashed.rival,original.rival)
  const shot=cast(slashed,'burst',skills.burst.windup,aimAt(slashed))
  assert.equal(shot.lastPlayerEvent.action,'burst')
  assert.equal(shot.lastPlayerEvent.hitIndex,1)
  const lastShot=stepFrost(shot,skills.burst.packetInterval*2)
  assert.equal(lastShot.lastPlayerEvent.finalHit,true)
  assert.equal(lastShot.rival.hp,original.rival.hp-170)
  assert.equal(lastShot.rival.mode,'frozen')
  const beforeThaw=stepFrost(lastShot,thawAt-lastShot.now-1)
  assert.equal(beforeThaw.rival.mode,'frozen')
  assert.equal(beforeThaw.rival.thawEffect,undefined)
  samePosition(beforeThaw.rival,original.rival)
  const launched=stepFrost(beforeThaw,1)
  assert.equal(launched.rival.mode,'launch')
  const { x,y,z }=beforeThaw.rival
  assert.deepEqual(launched.rival.thawEffect,{at:thawAt,x,y,z,down:false})
  const landed=stepFrost(launched,skills.burst.launchTime)
  assert.equal(landed.rival.mode,'down')
  assert.ok(original.rival.z-landed.rival.z>skills.light.knockback)
})

test('the thaw cue keeps the frozen position when the final burst packet lands at expiry',()=>{
  const freezeDuration=skills.freeze.duration-skills.freeze.windup+skills.light.duration+
    skills.burst.windup+2*skills.burst.packetInterval
  const tuned=createFrostSkillRules({freezeDuration})
  const frozen=cast(practice(200),'freeze',skills.freeze.duration,{skillRules:tuned})
  const slashed=cast(frozen,'light')
  const started=cast(slashed,'burst',0,aimAt(slashed))
  const before=stepFrost(started,frozen.rival.modeUntil-started.now-1)
  assert.equal(before.rival.mode,'frozen')
  assert.equal(before.rival.thawEffect,undefined)
  const after=stepFrost(before,1)
  const { x,y,z }=before.rival
  assert.equal(after.lastPlayerEvent.hitIndex,3)
  assert.equal(after.rival.mode,'launch')
  assert.deepEqual(after.rival.thawEffect,{at:after.now,x,y,z,down:false})
})

test('gliding into a frozen target neither displaces it nor alters when it thaws',()=>{
  const frozen=cast(practice(),'freeze')
  const approached=cast(frozen,'slide',skills.slide.duration,aimAt(frozen))
  assert.equal(approached.rival.mode,'frozen')
  assert.equal(approached.rival.modeUntil,frozen.rival.modeUntil)
  samePosition(approached.rival,frozen.rival)
  assert.equal(approached.rival.y,frozen.rival.y)
})

test('iceberg relaunches a grounded target, and close launches can be caught',()=>{
  const close=grabPractice()
  const lifted=cast(close,'light',skills.light.windup)
  const down=forward(stepFrost(lifted,skills.light.launchTime),190)
  assert.equal(down.rival.mode,'down')
  for(const state of [close,down]) {
    const preImpact=cast(state,'spike',skills.spike.windup-1,aimAt(state))
    assert.equal(preImpact.rival.mode,state.rival.mode)
    const launched=stepFrost(preImpact,skills.spike.duration-skills.spike.windup+1)
    assert.equal(launched.rival.mode,'launch')
    assert.equal(launched.rival.hp,state.rival.hp-skills.spike.damage)
    const caught=cast(launched,'grab',skills.grab.windup)
    assert.equal(caught.lastPlayerEvent.type,'grabHold')
    const knockedDown=stepFrost(caught,skills.grab.impact-skills.grab.windup)
    assert.equal(knockedDown.lastPlayerEvent.type,'grabImpact')
    assert.equal(knockedDown.rival.mode,'down')
  }
})

test('grounded and frozen-down targets take only Iceberg, slide contact and Permafrost damage',()=>{
  const lifted=cast(grabPractice(),'light',skills.light.windup)
  const grounded=forward(stepFrost(lifted,skills.light.launchTime),190)
  assert.equal(grounded.rival.mode,'down')
  // A pre-existing prone freeze still counts as down until a skill raises it.
  const frozen={...grounded,rival:{...grounded.rival,mode:'frozen',freezePose:'down',
    freezeRecovery:grounded.rival.modeUntil-grounded.now,modeUntil:grounded.now+2000}}

  for(const state of [grounded,frozen]) {
    assert.equal(isFrostLightInHitArea(state),false)
    for(const action of ['light','burst','freeze','grab']) {
      const strike=cast(state,action,skills[action].windup,aimAt(state))
      assert.equal(strike.lastPlayerEvent.type,'miss',action)
      assert.equal(strike.lastPlayerEvent.reason,action==='grab'?'grabState':'down',action)
      assert.equal(strike.rival.hp,state.rival.hp,action)
      assert.equal(strike.rival.mode,state.rival.mode,action)
      assert.equal(strike.rival.modeUntil,state.rival.modeUntil,action)
      assert.equal(strike.burst,null)
    }

    const slideStart=cast(state,'slide',skills.slide.windup,aimAt(state))
    assert.equal(slideStart.slideHasHit,false)
    const cut=cast(slideStart,'light',hiddenSkills.slideCut.windup,{actionYaw:0})
    assert.equal(cut.lastPlayerEvent.action,'slideCut')
    assert.equal(cut.lastPlayerEvent.reason,'down')
    assert.equal(cut.rival.hp,state.rival.hp)

    const contact=cast(state,'slide',skills.slide.duration,aimAt(state))
    assert.equal(contact.rival.hp,state.rival.hp-skills.slide.damage)
    assert.equal(contact.rival.mode,state===grounded?'launch':'frozen')
    assert.equal(contact.playerImpacts?.length,1)
  }
  const thawWindup=stepFrost(frozen,frozen.rival.modeUntil-frozen.now-skills.burst.windup)
  const thaw=cast(thawWindup,'burst',skills.burst.windup,aimAt(frozen))
  assert.equal(thaw.rival.mode,'down')
  assert.equal(thaw.lastPlayerEvent.reason,'down')
  assert.equal(thaw.rival.hp,frozen.rival.hp)
})

test('Permafrost raises a sword or Shard knockdown at impact and enables a standing follow-up at thaw',()=>{
  for(const opener of ['light','burst']) {
    const start=createFrost('wall',{ passiveRival:true,rivalKind:'jacton' })
    const hit=cast(start,opener)
    const down=hit.rival.mode==='launch'?stepFrost(hit,hit.rival.modeUntil-hit.now):hit
    assert.equal(down.rival.mode,'down',opener)
    const beforeImpact=cast(down,'ultimate',skills.ultimate.windup-1)
    assert.equal(beforeImpact.rival.mode,'down')
    const raised=stepFrost(beforeImpact,1)
    const thawAt=raised.now+skills.ultimate.freezeTime
    assert.equal(raised.rival.mode,'frozen')
    assert.equal(raised.rival.freezePose,'standing')
    assert.equal(raised.rival.y,down.rival.groundY)
    samePosition(raised.rival,down.rival)
    assert.equal(raised.rival.modeUntil,thawAt)
    assert.equal(raised.rival.hp,down.rival.hp-skills.ultimate.damage)
    const ready=stepFrost(raised,skills.ultimate.duration-skills.ultimate.windup)
    const near=forward(ready,500)
    const beforeThaw=stepFrost(near,thawAt-near.now-1)
    assert.equal(beforeThaw.rival.mode,'frozen')
    assert.equal(stepFrost(beforeThaw,1).rival.mode,'idle')
    for(const action of ['grab','light']) {
      const windup=skills[action].windup
      const startCast=stepFrost(near,thawAt-near.now-windup)
      const followUp=cast(startCast,action,windup)
      assert.equal(followUp.lastPlayerEvent.at,thawAt)
      assert.equal(followUp.lastPlayerEvent.type,action==='grab'?'grabHold':'launch')
      if(action==='grab') {
        const slam=stepFrost(followUp,skills.grab.impact-windup)
        assert.equal(slam.rival.mode,'down')
        assert.equal(slam.rival.hp,raised.rival.hp-skills.grab.damage)
      }
    }
  }
})

test('Shard Revolver stops sending damage when the airborne target lands between packets',()=>{
  const original=practice()
  const lifted=cast(original,'spike',skills.spike.windup,aimAt(original))
  const { windup,packetInterval,packetDamage }=skills.burst
  const ready=stepFrost(lifted,lifted.rival.modeUntil-lifted.now-windup-packetInterval-1)
  const burst=cast(ready,'burst',windup+2*packetInterval,aimAt(ready))
  assert.equal(burst.rival.mode,'down')
  assert.deepEqual(burst.playerImpacts.map(({hitIndex})=>hitIndex),[1,2])
  assert.equal(burst.rival.hp,lifted.rival.hp-packetDamage[0]-packetDamage[1])
  assert.equal(burst.burst,null)
})

test('an immediate iceberg, blade and grab chain works with the default timing at the wall',()=>{
  const wall=FROST_RULES.bound-rivalRules.radius
  const close=createFrost('wall',{ passiveRival:true })
  const openChain=skillRules=>{
    const launched=cast(close,'spike',skills.spike.duration,{...aimAt(close),skillRules})
    const slashed=cast(launched,'light',skills.light.duration,{skillRules})
    assert.equal(slashed.rival.hp,100-skills.spike.damage-skills.light.damage)
    assert.ok(slashed.rival.z>=-wall)
    return slashed
  }
  for(const skillRules of [undefined,createFrostSkillRules({lightHit:700,spikeHit:680})]) {
    const slashed=openChain(skillRules)
    assert.equal(slashed.rival.mode,'launch')
    assert.ok(slashed.rival.targetZ>=-wall)
    const caught=cast(slashed,'grab',skills.grab.windup)
    assert.equal(caught.lastPlayerEvent.type,'grabHold')
    assert.equal(caught.rival.mode,'held')
  }
})

test('blade relaunches iceberg and slide targets long enough for an immediate grab in open space',()=>{
  const cases=[
    [practice(200),'spike'],
    [fixedPositions({x:0,z:1.8},{x:0,z:-5.2},200),'slide'],
  ]
  const facing=({player,rival})=>Math.atan2(rival.x-player.x,player.z-rival.z)
  for(const [initial,action] of cases) {
    const launched=cast(initial,action,skills[action].duration,aimAt(initial))
    assert.equal(launched.rival.mode,'launch',action)
    assert.equal(launched.rival.launchAction,action)
    const slashed=cast(launched,'light',skills.light.duration,{yaw:facing(launched)})
    assert.equal(slashed.lastPlayerEvent.type,'launch',action)
    assert.equal(slashed.rival.launchAction,'light')
    assert.ok(slashed.rival.modeUntil>slashed.now+skills.grab.windup,action)
    const caught=cast(slashed,'grab',skills.grab.windup,{yaw:facing(slashed)})
    assert.equal(caught.lastPlayerEvent.type,'grabHold',action)
    assert.equal(caught.rival.mode,'held')
    assert.ok(caught.lastPlayerEvent.distance<=skills.grab.range)
    const finished=stepFrost(caught,skills.grab.impact-skills.grab.windup)
    assert.equal(finished.lastPlayerEvent.type,'grabImpact',action)
    assert.equal(finished.rival.hp,initial.rival.hp-skills[action].damage-skills.light.damage-skills.grab.damage)
  }
})

test('an ordinary grounded blade hit does not add an out-of-range grab approach',()=>{
  const slashed=cast(practice(),'light')
  const missed=cast(slashed,'grab',skills.grab.windup)
  assert.equal(missed.lastPlayerEvent.reason,'range')
  samePosition(missed.player,slashed.player)
})

test('a glide travels seven grid squares on a mild curve or reaches a wall faster on a straight line',()=>{
  const { slide }=skills
  const straightLength=FROST_RULES.gridSize*7
  assert.equal(slide.range,straightLength)
  const open=fixedPositions({x:0,z:0},{x:-5,z:4})
  const wallZ=-(FROST_RULES.bound-playerRules.radius)
  const walled=fixedPositions({x:0,z:wallZ+straightLength},{x:-5,z:4})
  const openStart=cast(open,'slide',0,{ aimX:0,aimZ:-straightLength })
  const wallStart=cast(walled,'slide',0,{ aimX:0,aimZ:-FROST_RULES.bound })
  const curve=openStart.slidePath, straight=wallStart.slidePath
  assert.equal(curve.straight,false)
  assert.equal(straight.straight,true)
  assert.deepEqual(previewFrostSlide(open,{aimX:0,aimZ:-straightLength}),{x:curve.targetX,y:curve.landHeight,z:curve.targetZ,straight:false})
  assert.deepEqual(previewFrostSlide(walled,{aimX:0,aimZ:-FROST_RULES.bound}),{x:straight.targetX,y:straight.landHeight,z:straight.targetZ,straight:true})
  assert.ok(Math.abs(sampleFrostSlide(curve,.5).x)>.03)
  assert.ok(Math.abs(sampleFrostSlide(straight,.5).x)<1e-7)
  assert.equal(curve.endsAt-open.now,800)
  assert.ok(straight.endsAt-wallStart.now<curve.endsAt-openStart.now)
  assert.ok(Math.abs(open.player.z-stepFrost(openStart,curve.endsAt).player.z-straightLength)<1e-7)
  const wallArrival=stepFrost(wallStart,straight.endsAt-wallStart.now)
  assert.equal(straight.endsAt-wallStart.now,590)
  assert.ok(Math.abs(wallArrival.player.z-wallZ)<1e-7)
  assert.equal(wallArrival.player.mode,'slide')
  assert.equal(wallArrival.player.modeUntil,wallStart.now+800)
  const recovering=stepFrost(wallArrival,wallArrival.player.modeUntil-wallArrival.now-1,{ moveX:1,action:'light' })
  assert.equal(recovering.player.mode,'slide')
  samePosition(recovering.player,wallArrival.player)
  assert.equal(stepFrost(recovering,1).player.mode,'ready')
  assert.equal(stepFrost(openStart,799).player.mode,'slide')
  assert.equal(stepFrost(openStart,800).player.mode,'ready')

  let fragmented=openStart
  for(const slice of [13,95,181,173,338]) fragmented=stepFrost(fragmented,slice)
  samePosition(fragmented.player,stepFrost(openStart,800).player)
})

test('a glide crosses nearby aimed feet before curving and preserves its bearing to a diagonal wall',()=>{
  const near=fixedPositions({x:1,z:4},{x:.3,z:2.55})
  const close=cast(near,'slide',0,aimAt(near)).slidePath
  const distance=Math.hypot(near.rival.x-near.player.x,near.rival.z-near.player.z)
  const progress=distance/skills.slide.range
  samePosition(sampleFrostSlide(close,progress),near.rival)
  samePosition(sampleFrostSlide(close,progress/2),{
    x:(near.rival.x+near.player.x)/2,z:(near.rival.z+near.player.z)/2,
  })
  assert.ok(sampleFrostSlide(close,(1+progress)/2).x>(near.rival.x+close.targetX)/2+.03)

  const nearWall=fixedPositions({x:7.4,z:4},{x:0,z:0})
  const wall=cast(nearWall,'slide',0,{aimX:9.5,aimZ:-.2}).slidePath
  assert.equal(wall.straight,true)
  assert.equal(wall.endsAt,590)
  assert.ok(Math.abs(wall.targetX-(FROST_RULES.bound-playerRules.radius))<1e-7)
  assert.ok(Math.abs(wall.targetZ-(4-2*(wall.targetX-7.4)))<1e-7)
})

test('a glide relaunches once and continues to the planned endpoint beyond the target',()=>{
  const { slide,spike,light }=skills
  const open=practice()
  for(const opener of [spike,light]) {
    const action=opener===spike?'spike':'light'
    const first=cast(open,action,opener.duration,aimAt(open))
    const start=cast(first,'slide',0,aimAt(first))
    const afterContact=300
    const impact=stepFrost(start,afterContact)
    assert.equal(impact.lastPlayerEvent.type,'launch')
    assert.equal(impact.rival.launchAction,'slide')
    assert.equal(impact.slideStopped,false)
    assert.ok(impact.slideProgress<1)
    const arrived=stepFrost(impact,slide.duration-afterContact)
    assert.equal(arrived.slideProgress,1)
    assert.equal(arrived.slideStopped,false)
    samePosition(arrived.player,sampleFrostSlide(start.slidePath,1))
    assert.ok(arrived.player.z<arrived.rival.z)
    assert.ok(arrived.rival.z<first.rival.z)
    assert.ok(Math.hypot(arrived.rival.x-impact.lastPlayerEvent.x,arrived.rival.z-impact.lastPlayerEvent.z)<=slide.knockback+1e-7)
    assert.equal(arrived.lastPlayerEvent.at,impact.lastPlayerEvent.at)
    assert.equal(arrived.rival.hp,first.rival.hp-slide.damage)
  }
})

test('an irregular frame cadence still reports one contact and reaches the same endpoint',()=>{
  const original=practice()
  const input={ ...aimAt(original),action:'slide' }
  const whole=stepFrost(original,skills.slide.duration,input)
  let fragmented=stepFrost(original,17,input)
  for(const slice of [11,27,38,8,17,23,12,147,500]) fragmented=stepFrost(fragmented,slice)
  assert.equal(whole.now,fragmented.now)
  assert.equal(whole.lastPlayerEvent.type,'launch')
  assert.equal(fragmented.lastPlayerEvent.type,'launch')
  assert.ok(Math.abs(whole.lastPlayerEvent.at-fragmented.lastPlayerEvent.at)<=10)
  samePosition(whole.player,fragmented.player)
  assert.equal(whole.slideProgress,1)
  assert.equal(fragmented.slideProgress,1)
})

test('slide contact carries the target a grid square backward and it lands after the slide finishes',()=>{
  const initial=practice()
  const started=cast(initial,'slide',0,aimAt(initial))
  const contact=stepFrost(started,200)
  assert.equal(contact.rival.mode,'launch')
  assert.ok(contact.rival.y>contact.rival.groundY)
  const beforeLanding=stepFrost(contact,contact.rival.modeUntil-contact.now-1)
  assert.equal(beforeLanding.rival.mode,'launch')
  const landed=stepFrost(beforeLanding,1)
  assert.equal(landed.rival.mode,'down')
  assert.ok(Math.abs(landed.rival.y-landed.rival.groundY)<1e-7)
  assert.ok(Math.abs(Math.hypot(landed.rival.x-initial.rival.x,landed.rival.z-initial.rival.z)-FROST_RULES.gridSize)<1e-7)
  assert.ok(landed.rival.z<initial.rival.z)
  samePosition(landed.player,sampleFrostSlide(started.slidePath,1))
  assert.equal(landed.lastPlayerEvent.at,contact.lastPlayerEvent.at)
})

test('a lethal slide contact completes the glide and resolves victory at the end of the action',()=>{
  const initial=practice()
  initial.rival.hp=10
  const started=cast(initial,'slide',0,aimAt(initial))
  const contact=stepFrost(started,200)
  assert.equal(contact.rival.hp,0)
  assert.equal(contact.lastPlayerEvent.damage,skills.slide.damage)
  assert.equal(contact.phase,'active')
  const finished=stepFrost(contact,skills.slide.duration-200)
  assert.equal(finished.phase,'win')
  assert.equal(finished.rival.mode,'ko')
  samePosition(finished.player,sampleFrostSlide(started.slidePath,1))
})

test('a glide past a frozen target applies one contact and leaves the target frozen in place',()=>{
  const frozen=cast(practice(),'freeze')
  const started=cast(frozen,'slide',0,aimAt(frozen))
  const contact=stepFrost(started,200)
  const arrived=stepFrost(contact,skills.slide.duration-200)
  assert.equal(contact.lastPlayerEvent.type,'hit')
  assert.equal(arrived.lastPlayerEvent.at,contact.lastPlayerEvent.at)
  assert.equal(arrived.rival.mode,'frozen')
  assert.equal(arrived.rival.modeUntil,frozen.rival.modeUntil)
  samePosition(arrived.rival,frozen.rival)
  samePosition(arrived.player,sampleFrostSlide(started.slidePath,1))
})

test('a crowded wall leaves room to follow a glide with a forward grab, blade or close burst',()=>{
  const wall=createFrost('wall',{ passiveRival:true })
  const start=cast(wall,'slide',0,{ aimX:0,aimZ:-FROST_RULES.bound })
  const arrived=stepFrost(start,skills.slide.duration)
  assert.equal(arrived.rival.launchAction,'slide')
  assert.equal(arrived.slideProgress,1)
  assert.equal(start.slidePath.targetZ,-FROST_RULES.bound+playerRules.radius)
  samePosition(arrived.player,sampleFrostSlide(arrived.slidePath,1))
  assert.ok(arrived.player.z-arrived.rival.z>=playerRules.radius+rivalRules.radius)
  assert.equal(arrived.player.yaw,start.player.yaw)
  samePosition(stepFrost(arrived,24).player,arrived.player)
  const sidestep=stepFrost(arrived,10,{ moveX:1 })
  assert.ok(Math.abs(sidestep.player.x-arrived.player.x-playerRules.speed*10)<1e-7)
  const awayFromWall=stepFrost(arrived,10,{ moveZ:1 })
  assert.ok(Math.abs(awayFromWall.player.z-arrived.player.z-playerRules.speed*10)<1e-7)
  assert.equal(cast(arrived,'grab',skills.grab.windup).lastPlayerEvent.type,'grabHold')
  assert.equal(cast(arrived,'grab',skills.grab.windup,{actionYaw:Math.PI}).lastPlayerEvent.reason,'angle')
  const blade=cast(arrived,'light')
  assert.equal(blade.rival.launchAction,'light')
  assert.equal(cast(blade,'grab',skills.grab.windup).lastPlayerEvent.type,'grabHold')
  const shot=cast(arrived,'burst',skills.burst.windup)
  assert.equal(shot.lastPlayerEvent.hits,3)
  assert.equal(shot.lastPlayerEvent.combo,true)
})

test('wall braking follows the ice track across diagonal, corner and frozen approaches',()=>{
  const gap=playerRules.radius+rivalRules.radius
  for(const [x,z,yaw,frozen,curve] of [[0,-8.5,.4],[8.25,-8.3,.76],[0,-8.5,0,true],[0,-8.15,.785,false,true]]){
    const start=fixedPositions({x:x-3*Math.sin(yaw),z:z+3*Math.cos(yaw),yaw},{x,z})
    if(frozen)Object.assign(start.rival,{mode:'frozen',freezePose:'standing',modeUntil:2000})
    const seed=stepFrost(start,0,{action:'slide',...(curve?aimAt(start):{})})
    const whole=stepFrost(seed,skills.slide.duration)
    for(const step of [1,17,53]){
      let s=seed
      while(s.now<skills.slide.duration){
        const prev=s.player
        s=stepFrost(s,Math.min(step,skills.slide.duration-s.now))
        samePosition(s.player,sampleFrostSlide(s.slidePath,s.slideProgress))
        assert.equal(s.player.yaw,seed.player.yaw)
        assert.ok(Math.hypot(s.player.x-s.rival.x,s.player.z-s.rival.z)>=gap-1e-7)
        assert.ok(Math.hypot(s.player.x-prev.x,s.player.z-prev.z)<step*.015)
      }
      samePosition(s.player,whole.player)
      assert.equal(s.slidePath.endsAt,seed.slidePath.endsAt)
      assert.equal(s.slideProgress,1)
      assert.equal(s.rival.hp,start.rival.hp-skills.slide.damage)
      assert.equal(stepFrost(s,skills.grab.windup,{action:'grab'}).lastPlayerEvent.type,'grabHold')
    }
  }
})

test('a mid-route hit with room behind the opponent still reaches the wall; lateral misses stay misses',()=>{
  for(const [x,z,hit] of [[0,-5,true],[1.15,-8.5,false]]){
    const start=fixedPositions({x:0,z:-3},{x,z})
    const seed=cast(start,'slide',0)
    const arrived=stepFrost(seed,skills.slide.duration)
    assert.equal(arrived.slideHasHit,hit)
    assert.equal(arrived.slidePath,seed.slidePath)
    samePosition(arrived.player,sampleFrostSlide(seed.slidePath,1))
    assert.equal(arrived.player.yaw,0)
  }
  const graze=fixedPositions({x:0,z:-6.9},{x:.9098,z:-8.54})
  const seed=cast(graze,'slide',0)
  const arrived=stepFrost(seed,seed.slidePath.endsAt)
  assert.equal(arrived.lastPlayerEvent.at,arrived.slidePath.endsAt)
  assert.equal(arrived.slideProgress,1)
  samePosition(arrived.player,sampleFrostSlide(arrived.slidePath,1))
  assert.equal(arrived.player.x,0)
  const ready=stepFrost(arrived,skills.slide.duration-arrived.now)
  assert.equal(cast(ready,'grab',skills.grab.windup).lastPlayerEvent.type,'miss')
})

test('permafrost reaches lower than it reaches up, including after gliding off a training platform',()=>{
  const { platform }=FROST_RULES
  const groundX=platform.x-platform.width/2-.65
  const elevated=fixedPositions({x:platform.x,y:platform.height,z:platform.z},{x:groundX,z:platform.z})
  const below=cast(elevated,'ultimate',skills.ultimate.windup)
  assert.equal(below.rival.mode,'frozen')
  assert.equal(below.rival.modeUntil-below.now,2000)

  const uphill=fixedPositions({x:groundX,z:platform.z},{x:platform.x,y:platform.height,z:platform.z})
  const above=cast(uphill,'ultimate',skills.ultimate.windup)
  assert.equal(above.lastPlayerEvent.type,'miss')
  assert.equal(above.rival.hp,100)
  assert.deepEqual(above.lastPlayerEvent.origin,{x:uphill.player.x,y:uphill.player.y,z:uphill.player.z})

  const entrance=createFrost('height',{ passiveRival:true })
  const onboard=cast(entrance,'slide',skills.slide.duration,{ aimX:platform.x,aimZ:platform.z })
  assert.ok(Math.abs(onboard.player.y-platform.height)<1e-7)
  const falling=forward(onboard,680)
  assert.ok(falling.player.y>0 && falling.player.y<platform.height)
  const midair=cast(cast(falling,'defrost',0),'ultimate',0)
  assert.equal(midair.player.mode,'ultimate')
  const impact=stepFrost(midair,skills.ultimate.windup)
  assert.equal(impact.player.y,0)
  assert.equal(impact.rival.mode,'frozen')

  const ledge=forward(onboard,50)
  const castingFromPlatform=cast(ledge,'ultimate',0)
  const airborneImpact=forward(castingFromPlatform,skills.ultimate.windup)
  assert.ok(airborneImpact.player.y>0 && airborneImpact.player.y<platform.height)
  assert.equal(airborneImpact.lastPlayerEvent.at,ledge.now+skills.ultimate.windup)
  assert.equal(airborneImpact.rival.mode,'frozen')
  const {x,y,z}=airborneImpact.player
  const afterImpact=forward(castingFromPlatform,skills.ultimate.windup+35)
  assert.notEqual(afterImpact.player.z,z)
  assert.deepEqual(afterImpact.lastPlayerEvent.origin,{x,y,z})
})

test('a slide slash stops exactly at input, hits in front and keeps a frozen target still',()=>{
  const initial=fixedPositions({x:0,z:5},{x:0,z:1.6},200)
  const gliding=cast(initial,'slide',240,aimAt(initial))
  assert.ok(gliding.slideProgress>0 && gliding.slideProgress<1)
  assert.equal(gliding.slideStopped,false)
  const cut=cast(gliding,'light',0,{actionYaw:0})
  assert.equal(cut.player.mode,'slideCut')
  assert.equal(cut.player.modeUntil,cut.now+800)
  assert.equal(cut.slideProgress,gliding.slideProgress)
  assert.equal(cut.slideStopped,true)
  samePosition(cut.player,gliding.player)
  const beforeImpact=forward(cut,hiddenSkills.slideCut.windup-1)
  samePosition(beforeImpact.player,gliding.player)
  assert.equal(beforeImpact.rival.hp,initial.rival.hp)
  const impact=stepFrost(beforeImpact,1)
  assert.equal(impact.lastPlayerEvent.action,'slideCut')
  assert.equal(impact.rival.hp,initial.rival.hp-hiddenSkills.slideCut.damage)
  assert.equal(impact.rival.mode,'down')
  samePosition(impact.player,gliding.player)

  const facingAway=cast(gliding,'light',hiddenSkills.slideCut.windup,{actionYaw:Math.PI})
  assert.equal(facingAway.lastPlayerEvent.reason,'angle')
  assert.equal(facingAway.rival.hp,initial.rival.hp)

  const frozen={...gliding,rival:{...gliding.rival,mode:'frozen',modeUntil:gliding.now+1100}}
  const locked=cast(frozen,'light',hiddenSkills.slideCut.windup,{actionYaw:0})
  assert.equal(locked.rival.hp,initial.rival.hp-hiddenSkills.slideCut.damage)
  assert.equal(locked.rival.mode,'frozen')
  samePosition(locked.rival,frozen.rival)

  const afterContact=stepFrost(gliding,120)
  assert.equal(afterContact.rival.launchAction,'slide')
  assert.equal(afterContact.slideStopped,false)
  const stopped=cast(afterContact,'light',hiddenSkills.slideCut.windup,{actionYaw:0})
  assert.equal(stopped.lastPlayerEvent.action,'slideCut')
  assert.equal(stopped.rival.hp,afterContact.rival.hp-hiddenSkills.slideCut.damage)
  assert.equal(stopped.slideStopped,true)
  samePosition(stopped.player,afterContact.player)
})

test('dropping from a platform gates skills until the landing animation ends',()=>{
  const {platform}=FROST_RULES
  const ledge=fixedPositions({x:platform.x,z:platform.z-platform.depth/2+.1},{x:platform.x,z:-3.5})
  const falling=forward(ledge,50)
  assert.ok(falling.player.y<platform.height && falling.player.y>0)
  assert.equal(falling.player.drop.defrost,false)
  for(const action of Object.keys(skills)) assert.equal(cast(falling,action,0).player.mode,'ready',action)
  const touchdown=stepFrost(falling,650)
  assert.equal(touchdown.player.y,0)
  assert.equal(touchdown.player.mode,'landing')
  assert.equal(touchdown.player.modeUntil-touchdown.player.modeSince,hiddenSkills.landing.duration)
  for(const action of Object.keys(skills)) assert.equal(cast(touchdown,action,0).player.mode,'landing',action)
  const changed=cast(touchdown,'defrost',0)
  assert.equal(changed.player.mode,'defrost')
  assert.equal(cast(changed,'light',0).player.mode,'light')
  const ready=stepFrost(touchdown,touchdown.player.modeUntil-touchdown.now)
  assert.equal(cast(ready,'light',0).player.mode,'light')
})

test('defrost during a drop or on the ledge allows every skill in midair and skips landing recovery',()=>{
  const {platform}=FROST_RULES
  const ledge=fixedPositions({x:platform.x,z:platform.z-platform.depth/2+.1},{x:platform.x,z:-3.5})
  const falling=forward(ledge,50)
  const midair=cast(falling,'defrost',0)
  const beforehand=forward(cast(ledge,'defrost',0),50)
  for(const defrosting of [midair,beforehand]) {
    assert.equal(defrosting.player.mode,'defrost')
    assert.equal(defrosting.player.drop.defrost,true)
    assert.equal(defrosting.rival.hp,ledge.rival.hp)
    assert.equal(defrosting.player.y,falling.player.y)
    for(const action of Object.keys(skills)) {
      const active=cast(defrosting,action,0,aimAt(defrosting))
      assert.equal(active.player.mode,action)
      assert.equal(active.player.y,defrosting.player.y)
      const descending=stepFrost(active,90)
      assert.ok(descending.player.y<active.player.y && descending.player.y>0,action)
    }
    const touchdown=stepFrost(defrosting,650)
    assert.equal(touchdown.player.y,0)
    assert.equal(touchdown.player.mode,'defrost')
    assert.equal(touchdown.player.drop,null)
    assert.equal(cast(touchdown,'light',0).player.mode,'light')
  }
  const unrestricted=stepFrost(midair,hiddenSkills.defrost.duration)
  assert.equal(unrestricted.player.mode,'ready')
  assert.equal(unrestricted.player.y,0)
  assert.equal(cast(unrestricted,'light',0).player.mode,'light')
})

test('all seven skills can immediately follow defrost on the floor and on the platform',()=>{
  const {platform}=FROST_RULES
  const {duration,attackBonus}=hiddenSkills.defrost
  const ledge=fixedPositions({x:platform.x,z:platform.z-platform.depth/2+.1},{x:platform.x,z:-3.5})
  for(const initial of [practice(),ledge]) {
    for(const elapsed of [0,340,duration-1]) {
      const defrosting=cast(initial,'defrost',elapsed)
      assert.equal(defrosting.player.mode,'defrost')
      assert.equal(defrosting.player.y,initial.player.y)
      assert.ok(!defrosting.player.drop)
      assert.equal(cast(defrosting,'slideCut',0).player.mode,'defrost')
      for(const [action,rule] of Object.entries(skills)) {
        const followUp=cast(defrosting,action,0,aimAt(defrosting))
        assert.equal(followUp.player.mode,action)
        assert.equal(followUp.player.modeSince,defrosting.now,action)
        assert.equal(followUp.cooldowns[action],defrosting.now+rule.cooldown,action)
        assert.equal(followUp.player.defrostUntil,defrosting.player.defrostUntil,action)
        assert.equal(followUp.player.attackBonus,attackBonus,action)
        assert.equal(followUp.player.y,initial.player.y,action)
      }
    }
  }
})

test('a skill on cooldown cannot interrupt defrost, and another skill can follow it',()=>{
  const opening=cast(practice(),'burst')
  const ready=stepFrost(opening,opening.cooldowns.burst-opening.now-1)
  const defrosting=cast(ready,'defrost',0)
  assert.deepEqual(cast(defrosting,'burst',0),defrosting)
  const followUp=cast(defrosting,'light',0)
  assert.equal(followUp.player.mode,'light')
  assert.equal(followUp.cooldowns.burst,defrosting.cooldowns.burst)
  assert.deepEqual(cast(followUp,'freeze',0),followUp)

  const justReady=stepFrost(defrosting,1)
  assert.equal(justReady.player.mode,'defrost')
  assert.equal(cast(justReady,'burst',0).player.mode,'burst')
})

test('defrost spends no cooldown, deals no damage, and refreshes a single damage bonus',()=>{
  const initial=practice()
  const {duration,buffTime,attackBonus}=hiddenSkills.defrost
  const initialCast=cast(initial,'defrost',340)
  assert.deepEqual(initialCast.cooldowns,initial.cooldowns)
  assert.equal(initialCast.rival.hp,initial.rival.hp)
  assert.equal(initialCast.player.defrostUntil,initial.now+buffTime)
  const immediateCut=cast(initialCast,'light',skills.light.windup)
  assert.equal(immediateCut.lastPlayerEvent.damage,skills.light.damage+attackBonus)
  const refreshed=cast(initialCast,'defrost',0)
  assert.equal(refreshed.player.modeUntil,initial.now+duration)
  assert.equal(refreshed.player.defrostUntil,refreshed.now+buffTime)
  const ready=stepFrost(refreshed,refreshed.player.modeUntil-refreshed.now)
  const cut=cast(ready,'light')
  assert.equal(cut.lastPlayerEvent.damage,skills.light.damage+attackBonus)
  const burst=cast(ready,'burst',skills.burst.duration)
  assert.equal(burst.rival.hp,initial.rival.hp-skills.burst.packetDamage.reduce((total,damage)=>total+damage,0)-attackBonus)
  assert.equal(burst.lastPlayerEvent.damage,skills.burst.packetDamage[2]+attackBonus)
  const expired=stepFrost(ready,ready.player.defrostUntil-ready.now)
  assert.equal(cast(expired,'light').lastPlayerEvent.damage,skills.light.damage)
})

const grabPractice = (time=80,rivalMaxHp) => forward(practice(rivalMaxHp),time)

test('a grab holds the nearby target and applies one hammer hit before the caster recovers',()=>{
  const { windup,impact,duration,cooldown,rangeUnits,level,damage,downTime } = skills.grab
  assert.equal(rangeUnits,100)
  assert.equal(level,1)
  assert.equal(cooldown,5000)

  const original=grabPractice()
  const windupState=cast(original,'grab',windup-1,{ yaw:Math.PI,actionYaw:0,aimX:0,aimZ:8 })
  assert.equal(windupState.player.mode,'grab')
  assert.equal(windupState.grab,null)
  assert.equal(windupState.lastPlayerEvent,null)
  assert.equal(windupState.cooldowns.grab,original.now+cooldown)

  const held=stepFrost(windupState,1)
  assert.equal(held.player.yaw,0)
  assert.equal(held.rival.mode,'held')
  assert.equal(held.rival.hp,original.rival.hp)
  assert.equal(held.lastPlayerEvent.type,'grabHold')
  assert.equal(held.lastPlayerEvent.at,original.now+windup)
  assert.equal(held.grab.x,original.rival.x)
  assert.equal(held.grab.z,original.rival.z)
  assert.equal(original.grab,null)

  const preImpact=stepFrost(held,impact-windup-1,{ moveZ:1 })
  assert.equal(preImpact.rival.hp,original.rival.hp)
  assert.equal(preImpact.player.z,original.player.z)
  const struck=stepFrost(preImpact,1)
  assert.equal(struck.lastPlayerEvent.type,'grabImpact')
  assert.equal(struck.lastPlayerEvent.at,original.now+impact)
  assert.equal(struck.lastPlayerEvent.damage,damage)
  assert.equal(struck.rival.hp,original.rival.hp-damage)
  assert.equal(struck.rival.mode,'down')
  assert.equal(struck.rival.modeUntil,struck.now+downTime)
  assert.equal(downTime,850)
  assert.equal(struck.rival.z,held.rival.z)
  assert.equal(struck.lastPlayerEvent.z,held.rival.z)
  assert.ok(struck.grab)

  const half=stepFrost(struck,(duration-impact)/2)
  assert.ok(Math.abs(struck.rival.z-half.rival.z-skills.light.knockback*.75)<1e-8)
  const recovered=stepFrost(struck,duration-impact)
  assert.ok(Math.abs(struck.rival.z-recovered.rival.z-skills.light.knockback)<1e-8)
  assert.equal(recovered.player.mode,'ready')
  assert.equal(recovered.rival.mode,'down')
  assert.equal(recovered.grab,null)
  assert.equal(recovered.rival.hp,struck.rival.hp)
  assert.equal(recovered.comboCount,0)
  assert.equal(recovered.closeCount,0)
  assert.equal(stepFrost(struck,downTime-1).rival.mode,'down')
  assert.equal(stepFrost(struck,downTime).rival.mode,'idle')
})

test('the hammer stops at a wall and cannot push a still-frozen rival',()=>{
  const wall=grabPractice()
  const limit=FROST_RULES.bound-FROST_RULES.rival.radius
  wall.rival.z=-limit+.20
  wall.player.z=wall.rival.z+1
  const hitWall=cast(wall,'grab',skills.grab.duration)
  assert.equal(hitWall.rival.mode,'down')
  assert.equal(hitWall.rival.z,-limit)
  const locked=cast(grabPractice(80,200),'freeze')
  const hammer=cast(locked,'grab',skills.grab.duration)
  assert.equal(hammer.lastPlayerEvent.type,'grabImpact')
  assert.equal(hammer.rival.mode,'frozen')
  assert.equal(hammer.rival.z,locked.rival.z)
})

test('a grab whiffs outside contact distance, facing away, or against an ineligible target',()=>{
  const { windup,missDuration,cooldown,level } = skills.grab
  const close=grabPractice()
  const lifted=cast(close,'light',skills.light.windup)
  const grounded=forward(stepFrost(lifted,skills.light.launchTime),190)
  assert.equal(grounded.rival.mode,'down')

  for (const [initial,inputs,reason] of [
    [grabPractice(0),{},'range'],
    [close,{ yaw:Math.PI },'angle'],
    [grounded,{},'grabState'],
    [{ ...close,rival:{ ...close.rival,grabImmunity:level } },{},'grabState'],
  ]) {
    const missed=cast(initial,'grab',windup,inputs)
    assert.equal(missed.lastPlayerEvent.type,'miss')
    assert.equal(missed.lastPlayerEvent.reason,reason)
    assert.equal(missed.rival.hp,initial.rival.hp)
    assert.equal(missed.grab,null)
    assert.equal(missed.player.modeUntil,initial.now+missDuration)
    const cooldownCheck=stepFrost(missed,cooldown-windup-1)
    assert.equal(cast(cooldownCheck,'grab',1).player.mode,'ready')
    assert.equal(cast(stepFrost(cooldownCheck,1),'grab',0).player.mode,'grab')
  }

  const frozen=cast(close,'freeze')
  assert.equal(frozen.rival.mode,'frozen')
  assert.equal(cast(frozen,'grab',windup).lastPlayerEvent.type,'grabHold')
})

test('an incoming charge can interrupt the grab attempt but cannot damage a successful hold',()=>{
  const { windup,duration } = skills.grab
  const initial=grabPractice()
  const incoming={ ...initial,passiveRival:false,rival:{ ...initial.rival,mode:'charge',pending:true } }
  const interrupted=cast(incoming,'grab',windup)
  assert.equal(interrupted.lastEvent.type,'rivalHit')
  assert.equal(interrupted.player.mode,'hurt')
  assert.equal(interrupted.grab,null)

  const telling={ ...incoming,rival:{ ...incoming.rival,mode:'tell',modeUntil:initial.now+windup } }
  const held=cast(telling,'grab',windup)
  assert.equal(held.lastPlayerEvent.interrupted,true)
  assert.equal(held.rival.mode,'held')
  assert.equal(stepFrost(held,duration-windup).player.hp,initial.player.hp)
})

test('a lethal grab completes its animation before ending the round',()=>{
  const { duration,impact,damage } = skills.grab
  const initial=grabPractice()
  const weak={ ...initial,rival:{ ...initial.rival,hp:damage } }
  const struck=cast(weak,'grab',impact)
  assert.equal(struck.rival.hp,0)
  assert.equal(struck.lastPlayerEvent.type,'grabImpact')
  assert.equal(struck.phase,'active')
  assert.equal(stepFrost(struck,duration-impact-1).phase,'active')
  const win=stepFrost(struck,duration-impact)
  assert.equal(win.phase,'win')
  assert.equal(win.rival.mode,'ko')
  assert.equal(win.grab,null)
  assert.equal(win.result.points,100)
})

test('other lethal strikes finish their action before showing the result',()=>{
  for(const action of ['light','burst','freeze','spike','ultimate']) {
    const {windup,duration,damage,packetDamage}=skills[action]
    const initial=practice()
    const weak={ ...initial,rival:{ ...initial.rival,hp:damage??packetDamage[0] } }
    const struck=cast(weak,action,windup,aimAt(weak))
    assert.equal(struck.rival.hp,0,action)
    assert.equal(struck.phase,'active',action)
    const recovering=stepFrost(struck,duration-windup-1)
    assert.equal(recovering.player.mode,action,action)
    assert.equal(recovering.phase,'active',action)
    const win=stepFrost(recovering,1)
    assert.equal(win.now,initial.now+duration,action)
    assert.equal(win.phase,'win',action)
    assert.equal(win.rival.mode,'ko',action)
  }
})

test('a lethal second or third burst packet completes recovery after the target timer expires',()=>{
  const { windup,packetInterval,duration,packetDamage }=skills.burst
  const initial=practice()
  for(const hitIndex of [2,3]) {
    const hp=1+packetDamage.slice(0,hitIndex-1).reduce((total,damage)=>total+damage,0)
    const weak={ ...initial,rival:{ ...initial.rival,hp } }
    const elapsed=windup+(hitIndex-1)*packetInterval
    const struck=cast(weak,'burst',elapsed,aimAt(weak))
    assert.equal(struck.rival.hp,0)
    assert.equal(struck.lastPlayerEvent.hitIndex,hitIndex)
    assert.equal(struck.phase,'active')
    const win=stepFrost(struck,duration-elapsed)
    assert.equal(win.now,initial.now+duration)
    assert.equal(win.phase,'win')
  }
})
