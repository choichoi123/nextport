import test from 'node:test'
import assert from 'node:assert/strict'
import { createFrost, FROST_RULES, resetFrostPracticeResources, stepFrost } from '../lib/playground-frost.mjs'

const {cutOff,reaper,skills,hiddenSkills,platform,rival:body,bound}=FROST_RULES
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,`${actual} != ${expected}`)
const xy=unit=>[unit.x,unit.z]
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const missedReaper=()=>{
  const opening=stepFrost(createFrost('reaper'),160)
  return stepFrost(opening,reaper.impact,{moveX:1})
}

test('Cut Off backsteps only to an incoming threat after a missed opening thrust',()=>{
  const whiff=missedReaper()
  assert.equal(whiff.rival.mode,'reaperMiss')
  assert.equal(whiff.lastRivalEvent.type,'rivalMiss')
  const lead=skills.burst.windup-cutOff.reactionLead
  const early=stepFrost(whiff,lead-1,{action:'burst'})
  assert.equal(early.rival.mode,'reaperMiss')
  const start=stepFrost(early,1)
  assert.equal(start.rival.mode,'cutOff')
  assert.equal(start.rival.modeSince,whiff.now+lead)
  assert.equal(start.lastRivalEvent.type,'rivalDodge')
  assert.equal(start.lastRivalEvent.action,'cutOff')
  assert.equal(start.jactonCooldowns.cutOff,start.now+1800)

  const air=stepFrost(start,cutOff.backstep/2)
  near(air.rival.y,cutOff.height)
  assert.ok(distance(air.rival,whiff.player)>distance(start.rival,whiff.player))
  const landing=stepFrost(air,cutOff.backstep/2)
  near(distance(landing.rival,start.rival),cutOff.distance)
  near(landing.rival.y,landing.rival.groundY)
  assert.equal(landing.rival.mode,'cutOff')
  const end=stepFrost(landing,cutOff.duration-cutOff.backstep)
  assert.equal(end.rival.mode,'recover')
  assert.deepEqual(xy(end.rival),xy(landing.rival))

  const quiet=stepFrost(whiff,cutOff.responseWindow)
  assert.equal(quiet.jactonCooldowns.cutOff,0)
  const away=stepFrost(whiff,skills.burst.windup,{action:'burst',yaw:Math.PI})
  assert.equal(away.jactonCooldowns.cutOff,0)
  const late=stepFrost(quiet,skills.burst.windup,{action:'burst'})
  assert.equal(late.jactonCooldowns.cutOff,0)
})

test('the short recovery after a Reaper miss can still react to a nearby grab',()=>{
  const whiff=missedReaper()
  const recovery=stepFrost(whiff,reaper.duration-reaper.impact)
  assert.equal(recovery.rival.mode,'recover')
  const close={...recovery,player:{...recovery.player,x:recovery.rival.x,z:recovery.rival.z+1}}
  const started=stepFrost(close,0,{action:'grab',yaw:0})
  assert.equal(started.rival.mode,'cutOff')
  assert.equal(started.rival.modeSince,recovery.now)
  const impact=stepFrost(started,skills.grab.windup)
  assert.equal(impact.lastPlayerEvent.type,'miss')
  assert.equal(impact.rival.cutOffArmorHit,null)
})

test('a real blade or revolver hit during Cut Off takes damage but keeps its trajectory and armor event',()=>{
  const whiff=missedReaper()
  const hit=stepFrost(whiff,skills.burst.windup,{action:'burst'})
  assert.equal(hit.rival.mode,'cutOff')
  assert.equal(hit.rival.hp,whiff.rival.hp-skills.burst.packetDamage[0])
  assert.equal(hit.lastPlayerEvent.armored,true)
  assert.equal(hit.lastPlayerEvent.interrupted,false)
  assert.deepEqual(hit.rival.cutOffArmorHit,{at:hit.now,x:hit.rival.x,y:hit.rival.y,z:hit.rival.z,yaw:hit.player.yaw})

  const wall=bound-body.radius
  const pinned={...whiff,
    rival:{...whiff.rival,x:0,z:-wall},
    player:{...whiff.player,x:0,z:-wall+1.1},
  }
  const blade=stepFrost(pinned,skills.light.windup,{action:'light'})
  assert.equal(blade.rival.mode,'cutOff')
  assert.equal(blade.rival.hp,pinned.rival.hp-skills.light.damage)
  assert.equal(blade.lastPlayerEvent.type,'hit')
  assert.equal(blade.lastPlayerEvent.armored,true)
  near(blade.rival.z,-wall)

  const taken=stepFrost(pinned,skills.burst.windup+2*skills.burst.packetInterval,{action:'burst'})
  assert.equal(taken.rival.mode,'cutOff')
  assert.equal(taken.rival.y,taken.rival.groundY)
  assert.equal(taken.rival.hp,pinned.rival.hp-skills.burst.packetDamage.reduce((sum,value)=>sum+value,0))
  assert.equal(taken.lastPlayerEvent.armored,true)
  assert.equal(taken.lastPlayerEvent.finalHit,true)

  const sliding=stepFrost(pinned,0,{action:'slide'})
  const slash=stepFrost(sliding,hiddenSkills.slideCut.windup,{action:'light',actionYaw:0})
  assert.equal(slash.rival.mode,'cutOff')
  assert.equal(slash.rival.hp,pinned.rival.hp-hiddenSkills.slideCut.damage)
  assert.equal(slash.lastPlayerEvent.type,'hit')
  assert.equal(slash.lastPlayerEvent.armored,true)
  near(slash.rival.z,-wall)

  const spike=stepFrost(whiff,skills.spike.windup,{action:'spike',aimX:whiff.rival.x,aimZ:whiff.rival.z})
  assert.equal(spike.lastPlayerEvent.type,'miss')
  assert.equal(spike.rival.cutOffArmorHit,null)
  assert.equal(spike.rival.hp,whiff.rival.hp)
})

test('the final instant of Cut Off leaves normal launching hits vulnerable again',()=>{
  const hit=stepFrost(missedReaper(),skills.burst.windup,{action:'burst'})
  const almost=stepFrost(hit,hit.rival.modeUntil-hit.now-1)
  const aimed={...almost,player:{...almost.player,
    mode:'spike',skill:skills.spike,pending:true,modeSince:almost.now+1-skills.spike.windup,modeUntil:almost.now+500,
    targetX:almost.rival.x,targetZ:almost.rival.z,
  }}
  assert.equal(aimed.rival.mode,'cutOff')
  const struck=stepFrost(aimed,1)
  assert.equal(struck.rival.mode,'launch')
  assert.equal(struck.lastPlayerEvent.armored,undefined)
  assert.equal(struck.lastPlayerEvent.type,'launch')
})

test('Cut Off cannot cross the platform edge, and the R reset only resets its cooldown',()=>{
  const whiff=missedReaper()
  const deck={...whiff,
    rival:{...whiff.rival,x:platform.x,z:-1.4,y:platform.height,groundY:platform.height},
    player:{...whiff.player,x:platform.x,z:-.4,y:platform.height,groundY:platform.height},
  }
  const landed=stepFrost(deck,skills.burst.windup-cutOff.reactionLead+cutOff.backstep,{action:'burst'})
  assert.equal(landed.rival.mode,'cutOff')
  assert.equal(landed.rival.groundY,platform.height)
  near(landed.rival.z,-platform.depth/2+1e-7)
  const reset=resetFrostPracticeResources(landed)
  assert.equal(reset.jactonCooldowns.cutOff,0)
  assert.equal(reset.rival.mode,'cutOff')
  assert.equal(reset.rival.modeUntil,landed.rival.modeUntil)
  assert.equal(reset.rival.hp,reset.rival.maxHp)
})

test('Cut Off cooldown prevents another retreat right up to its own deadline',()=>{
  const whiff=missedReaper()
  const first=stepFrost(whiff,skills.burst.windup,{action:'burst'})
  const cooldown=first.jactonCooldowns.cutOff
  const now=cooldown-(skills.burst.windup-cutOff.reactionLead)-1
  const again={...whiff,now,jactonCooldowns:first.jactonCooldowns,
    lastRivalEvent:{...whiff.lastRivalEvent,at:now},
    rival:{...whiff.rival,modeSince:now,modeUntil:now+reaper.duration-reaper.impact},
  }
  const blocked=stepFrost(again,cooldown-now-1,{action:'burst'})
  assert.equal(blocked.rival.mode,'reaperMiss')
  assert.equal(blocked.jactonCooldowns.cutOff,cooldown)
  const ready=stepFrost(blocked,1)
  assert.equal(ready.rival.mode,'cutOff')
  assert.equal(ready.rival.modeSince,cooldown)
  assert.equal(ready.jactonCooldowns.cutOff,cooldown+1800)
  assert.equal(ready.jactonCooldowns.reaper,first.jactonCooldowns.reaper)
})

test('a connected freeze or grab can still cancel Cut Off',()=>{
  const whiff=missedReaper()
  const frozen=stepFrost(whiff,skills.ultimate.windup,{action:'ultimate'})
  assert.equal(frozen.lastRivalEvent.action,'cutOff')
  assert.equal(frozen.rival.mode,'frozen')
  assert.equal(frozen.rival.hp,whiff.rival.hp-skills.ultimate.damage)
  const wall=bound-body.radius
  const pinned={...whiff,
    rival:{...whiff.rival,x:0,z:-wall},
    player:{...whiff.player,x:0,z:-wall+1.1},
  }
  const grabbed=stepFrost(pinned,skills.grab.windup,{action:'grab'})
  assert.equal(grabbed.lastRivalEvent.action,'cutOff')
  assert.equal(grabbed.rival.mode,'held')
  assert.equal(grabbed.lastPlayerEvent.type,'grabHold')
})

test('freezing a backstep preserves its floor and adds no knockdown on thaw',()=>{
  const whiff=missedReaper()
  const onLedge={x:platform.x,y:platform.height,groundY:platform.height}
  const elevated={...whiff,
    player:{...whiff.player,...onLedge,z:platform.z+1.1},
    rival:{...whiff.rival,...onLedge,z:platform.z},
  }
  for(const state of [whiff,elevated]) for(const action of ['freeze','ultimate']) {
    const skill=skills[action]
    const retreat=stepFrost(state,skill.windup-1,{action})
    assert.equal(retreat.rival.mode,'cutOff')
    assert.ok(retreat.rival.y>retreat.rival.groundY)
    const hit=stepFrost(retreat,1)
    assert.equal(hit.rival.mode,'frozen')
    assert.equal(hit.rival.freezePose,'standing')
    assert.equal(hit.rival.y,state.rival.groundY)
    const locked=stepFrost(hit,skill.freezeTime-1)
    assert.equal(locked.rival.mode,'frozen')
    assert.deepEqual(xy(locked.rival),xy(hit.rival))
    const thaw=stepFrost(locked,1)
    assert.ok(['chase','reaperWindup'].includes(thaw.rival.mode))
    assert.equal(thaw.rival.thawEffect.at,thaw.now)
    assert.equal(thaw.rival.hp,state.rival.hp-skill.damage)
    assert.equal(thaw.jactonCooldowns.cutOff,retreat.jactonCooldowns.cutOff)
  }
})

test('Shard Revolver still launches a frozen Cut Off target at thaw',()=>{
  const frozen=stepFrost(missedReaper(),skills.freeze.duration,{action:'freeze'})
  const thaw=stepFrost(frozen,frozen.rival.modeUntil-frozen.now,{action:'burst'})
  assert.equal(thaw.rival.mode,'launch')
  assert.equal(thaw.rival.launchAction,'burst')
  assert.equal(thaw.thawLaunch,null)
})

test('a lethal hit still wins while Cut Off absorbs its knockdown reaction',()=>{
  const whiff=missedReaper()
  const weakened={...whiff,rival:{...whiff.rival,hp:1}}
  const struck=stepFrost(weakened,skills.burst.windup,{action:'burst'})
  assert.equal(struck.rival.hp,0)
  assert.equal(struck.lastPlayerEvent.armored,true)
  const rest=stepFrost(struck,struck.player.modeUntil-struck.now)
  assert.equal(rest.phase,'win')
  assert.equal(rest.rival.mode,'ko')
})
