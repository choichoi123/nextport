import test from 'node:test'
import assert from 'node:assert/strict'
import {
  actions,blade,beginBlade,bladeEvent,bladeReview,bladeSetup,canCut,
  captureCast,impactTimes,placements,replayCast,replayTimes,reviewEnd,reviewLength,
} from '../lib/frost-blade-drill.mjs'
import { bladeBoundary } from '../lib/frost-blade-fx.mjs'
import { FROST_RULES,frostArcMissReason,stepFrost } from '../lib/playground-frost.mjs'

test('Fixed 3D placements apply exactly one engine judgment including frozen and down targets',()=>{
  for(const placement of placements.filter(name=>name!=='steps')){
    const cast=beginBlade(stepFrost(bladeSetup(placement),4000))
    const original=structuredClone(cast)
    const miss=['outside','far','down','run','high'].includes(placement)
    const state=bladeReview(cast,250)
    assert.equal(bladeEvent(bladeReview(cast,249),cast),null)
    assert.equal(state.rival.hp,miss?1800:1774)
    assert.equal(state.playerImpacts?.length??0,miss?0:1)
    assert.equal(bladeEvent(state,cast).at,4250)
    if(placement==='frozen') {
      assert.equal(state.rival.mode,'frozen')
      assert.equal(bladeReview(cast,1000).rival.z,cast.rival.z)
    }
    if(placement==='down')assert.equal(state.lastPlayerEvent.reason,'down')
    assert.equal(beginBlade(state),state)
    assert.equal(bladeReview(cast,799).player.mode,'light')
    assert.equal(bladeReview(cast,800).player.mode,'ready')
    assert.equal(bladeReview(cast,reviewEnd).rival.hp,state.rival.hp)
    assert.deepEqual(cast,original)
  }
})

test('revolver resolves distance bands per packet in live and reversible review',()=>{
  for(const [place,damage] of [['near',[27,10,41]],['center',[27,10]],['far',[27]],['outside',[]],['down',[]]]){
    const cast=beginBlade(bladeSetup(place),'burst')
    assert.equal(bladeReview(cast,249).rival.hp,1800)
    const s=bladeReview(cast,322)
    assert.deepEqual((s.playerImpacts??[]).map(e=>e.damage),damage)
    assert.deepEqual(impactTimes(cast),[250,286,322].slice(0,Math.max(1,damage.length)))
    let live=cast
    for(const ms of [42,214,34,32])live=stepFrost(live,ms)
    assert.equal(live.rival.hp,s.rival.hp)
    assert.equal(cast.rival.hp,1800)
  }
})

test('click direction controls melee and cones and stays fixed if the view turns during a cast',()=>{
  const s=bladeSetup('touch'),side=Math.PI/2
  for(const action of ['light','burst','grab','freeze','ultimate']){
    const cast=beginBlade(s,action,{yaw:side,x:s.rival.x,z:s.rival.z})
    const ms=cast.player.skill.windup
    const live=stepFrost(cast,ms,{yaw:0})
    assert.equal(cast.player.yaw,side)
    assert.equal(live.player.yaw,side)
    assert.equal(live.lastPlayerEvent.type,action==='ultimate'?'frozen':'miss')
    assert.deepEqual(bladeReview(cast,ms).lastPlayerEvent,live.lastPlayerEvent)
  }
  assert.equal(s.player.yaw,0)
  for(const action of ['burst','freeze']){
    const cast=beginBlade(bladeSetup('wall'),action,{yaw:.55})
    assert.equal(cast.player.yaw,.55)
  }
  assert.equal(beginBlade(s,'light',{yaw:NaN}).player.yaw,s.player.yaw)
})

test('ground casts use the selected point, or the supplied heading when there is no point',()=>{
  const s=bladeSetup('near'),side=Math.PI/2
  for(const action of ['spike','slide']){
    const cast=beginBlade(s,action,{yaw:side})
    assert.ok(Math.abs(cast.player.targetX-s.player.x-cast.player.skill.range)<1e-6)
    assert.ok(Math.abs(cast.player.targetZ-s.player.z)<1e-6)
    const front=beginBlade(s,action,{yaw:side,x:s.rival.x,z:s.rival.z})
    assert.equal(front.player.yaw,0)
    assert.equal(front.player.targetX,s.rival.x)
    if(action==='spike')assert.equal(front.player.targetZ,s.rival.z)
    else assert.ok(front.player.targetZ<s.rival.z)
  }
})

test('Defrost can turn freely and both its cancel and a slide slash take fresh click directions',()=>{
  const free=beginBlade(bladeSetup('center'),'defrost',{yaw:1.2})
  assert.equal(free.player.yaw,1.2)
  const turned=stepFrost(free,90,{yaw:-.4})
  assert.equal(turned.player.yaw,-.4)
  const burst=beginBlade(turned,'burst',{yaw:0})
  assert.equal(burst.defrostFrom,90)
  assert.equal(stepFrost(burst,250,{yaw:Math.PI}).lastPlayerEvent.type,'hit')
  const ride=stepFrost(beginBlade(turned,'slide',{yaw:0}),120,{yaw:Math.PI})
  assert.equal(ride.player.yaw,0)
  for(const yaw of [0,Math.PI]){
    const slash=beginBlade(ride,'light',{yaw})
    const hit=stepFrost(slash,slash.player.skill.windup,{yaw:Math.PI-yaw})
    assert.equal(slash.player.mode,'slideCut')
    assert.equal(hit.player.yaw,yaw)
    assert.equal(hit.lastPlayerEvent.type,yaw===0?'down':'miss')
    assert.equal(hit.player.z,ride.player.z)
  }
})

test('Dry Ice → Crystal Sword → Shard Revolver at standard speed preserves the thaw launch',()=>{
  let cast=beginBlade(bladeSetup('center'),'freeze')
  assert.equal(bladeReview(cast,449).rival.mode,'idle')
  assert.equal(bladeReview(cast,450).rival.modeUntil,2250)
  const offCooldown=bladeReview(cast,1000)
  assert.equal(beginBlade(offCooldown,'freeze'),offCooldown)
  cast=beginBlade(offCooldown)
  assert.equal(bladeReview(cast,800).rival.mode,'frozen')
  cast=beginBlade(bladeReview(cast,800),'burst')
  const s=bladeReview(cast,322)
  assert.equal(s.rival.hp,1800-54-26-78-12)
  assert.equal(s.rival.mode,'frozen')
  assert.equal(s.lastPlayerEvent.combo,true)
  assert.equal(bladeReview(cast,450).rival.mode,'launch')
  assert.equal(bladeReview(cast,reviewLength(cast)).rival.mode,'idle')
})

test('Iceberg score uses the chosen ground point and can lift a down target',()=>{
  const start=bladeSetup('down')
  const cast=beginBlade(start,'spike')
  assert.equal(bladeReview(cast,299).rival.mode,'down')
  assert.equal(bladeReview(cast,300).rival.mode,'launch')
  assert.equal(bladeReview(cast,300).rival.hp,1760)
  assert.equal(bladeReview(cast,reviewLength(cast)).rival.mode,'idle')
  const miss=beginBlade(start,'spike',{x:1,z:start.rival.z})
  assert.equal(bladeReview(miss,300).lastPlayerEvent.reason,'range')
  assert.equal(bladeReview(beginBlade(start,'freeze'),450).lastPlayerEvent.reason,'down')
})

test('all seven 3D actions delegate to the same combat engine without changing its input or skill rules',()=>{
  assert.deepEqual([...actions].sort(),['burst','freeze','grab','light','slide','spike','ultimate'])
  for(const action of actions){
    const start=bladeSetup(action==='grab'?'touch':'center')
    const original=structuredClone(start)
    const cast=beginBlade(start,action)
    const target=['slide','spike'].includes(action)?{aimX:start.rival.x,aimZ:start.rival.z}:{}
    const direct=stepFrost(start,0,{action,...target})
    for(const ms of [...impactTimes(cast),reviewLength(cast)]){
      assert.deepEqual(bladeReview(cast,ms),stepFrost(direct,ms))
    }
    assert.deepEqual(start,original)
    assert.equal(beginBlade(start,'slideCut'),start)
  }
})

test('hidden Defrost has a pose marker but no hit or cooldown, and refreshing it does not restart it',()=>{
  assert.equal(actions.includes('defrost'),false)
  const start=stepFrost(bladeSetup('center'),4000)
  const cast=beginBlade(start,'defrost')
  assert.equal(cast.player.mode,'defrost')
  assert.deepEqual(impactTimes(cast),[350])
  assert.ok(Number.isFinite(reviewLength(cast)) && reviewLength(cast)>=800)
  const holding=bladeReview(cast,350)
  assert.equal(bladeEvent(holding,cast),null)
  assert.equal(holding.playerImpacts,null)
  assert.equal(holding.rival.hp,1800)
  const again=beginBlade(holding,'defrost')
  assert.equal(again.player.defrostUntil,holding.now+90000)
  assert.equal(again.player.modeSince,cast.player.modeSince)
  assert.equal(again.player.modeUntil,cast.player.modeUntil)
  assert.deepEqual(again.cooldowns,start.cooldowns)
  assert.equal(stepFrost(again,450).player.mode,'ready')
  const sword=beginBlade(again,'light')
  assert.equal(sword.defrostFrom,350)
  assert.equal(bladeReview(sword,250).rival.hp,1800-36)
  // Damage is locked on cast even when the 90-second buff expires before impact.
  const late=stepFrost(again,89999)
  assert.equal(bladeReview(beginBlade(late,'light'),250).rival.hp,1800-36)
  const expired=stepFrost(again,90000)
  assert.equal(bladeReview(beginBlade(expired,'light'),250).rival.hp,1800-26)
})

test('every available attack cancels Defrost immediately at any point, without changing its timing',()=>{
  const defrost=beginBlade(stepFrost(bladeSetup('touch'),914),'defrost')
  const damage={light:[36],burst:[27,10,51],spike:[50],freeze:[64],slide:[36],ultimate:[370],grab:[58]}
  for(const ms of [0,93,350,634,799]){
    const state=bladeReview(defrost,ms)
    for(const action of actions){
      const cast=beginBlade(state,action)
      assert.equal(cast.player.mode,action)
      assert.equal(cast.player.modeSince,state.now)
      assert.equal(cast.defrostFrom,ms)
      assert.equal(cast.player.defrostUntil,defrost.player.defrostUntil)
      assert.equal(cast.cooldowns[action],state.now+FROST_RULES.skills[action].cooldown)
      assert.equal(beginBlade(cast,'defrost'),cast)
      if(ms===350)assert.deepEqual(stepFrost(cast,800).playerImpacts.map(hit=>hit.damage),damage[action])
    }
  }
  const slide=beginBlade(beginBlade(bladeSetup('center'),'defrost'),'slide')
  const cut=beginBlade(stepFrost(slide,180),'light')
  assert.equal(cut.defrostFrom,undefined)
  assert.equal(stepFrost(cut,440).lastPlayerEvent.damage,94)
  const ready=stepFrost(beginBlade(bladeSetup('touch'),'burst'),800)
  const active=stepFrost(beginBlade(ready,'defrost'),175)
  assert.equal(beginBlade(active,'burst'),active)
  assert.equal(beginBlade(active,'slideCut'),active)
  assert.equal(beginBlade(active,'light').defrostFrom,175)
})

test('Defrost on the rail or during a drop permits airborne follow-ups and skips landing lock',()=>{
  const start=bladeSetup('high')
  const move={moveZ:-1}
  const unassisted=stepFrost(start,300,move)
  assert.equal(unassisted.player.drop.defrost,false)
  for(const action of actions)assert.equal(beginBlade(unassisted,action),unassisted)
  const touchdown=stepFrost(unassisted,485)
  assert.equal(touchdown.player.mode,'landing')
  assert.equal(beginBlade(touchdown,'light'),touchdown)
  const rescued=beginBlade(touchdown,'defrost')
  assert.equal(rescued.player.mode,'defrost')
  assert.equal(rescued.landingFrom,touchdown.now-touchdown.player.modeSince)
  const falling=beginBlade(unassisted,'defrost')
  assert.equal(falling.fallFrom,unassisted.now-unassisted.player.drop.at)
  assert.equal(beginBlade(stepFrost(falling,76),'defrost').fallFrom,falling.fallFrom)
  assert.equal(beginBlade(falling,'burst').fallFrom,undefined)
  for(const active of [beginBlade(unassisted,'defrost'),stepFrost(beginBlade(start,'defrost'),300,move)]){
    assert.equal(active.player.drop.defrost,true)
    assert.equal(active.player.y,unassisted.player.y)
    assert.equal(active.player.z,unassisted.player.z)
    for(const action of actions){
      const cast=beginBlade(active,action)
      assert.equal(cast.player.mode,action)
      assert.equal(cast.player.y,active.player.y)
      assert.equal(cast.defrostFrom,active.now-active.player.modeSince)
    }
    const aim=beginBlade(active,'ultimate')
    assert.equal(aim.player.airCast,true)
    assert.equal(bladeReview(aim,300).rival.hp,1430)
    const landed=stepFrost(active,485)
    assert.equal(landed.player.y,0)
    assert.equal(landed.player.mode,'defrost')
    assert.equal(beginBlade(landed,'light').player.mode,'light')
  }
})

test('moving Defrost replays its fall and the next cast seeks from its own start',()=>{
  const clip=captureCast(beginBlade(bladeSetup('high'),'defrost'))
  let live=clip.seed
  for(const dt of [65,74,56,88,67]){
    const control={moveZ:-1,moveX:dt===56 ? .25 : 0}
    live=stepFrost(live,dt,control)
    clip.frames.push({state:live,control})
  }
  assert.deepEqual(replayTimes(clip),[350])
  assert.equal(replayCast(clip,350).state,live)
  assert.ok(live.player.y>0 && live.player.drop.defrost)
  const mid=stepFrost(clip.frames[1].state,31,clip.frames[2].control)
  assert.deepEqual(replayCast(clip,170).state,mid)
  const storm=captureCast(beginBlade(live,'ultimate'),clip)
  assert.equal(storm.seed.defrostFrom,350)
  assert.equal(storm.offset,0)
  assert.deepEqual(replayTimes(storm),[300])
  assert.equal(replayCast(storm,299).state.rival.hp,1800)
  assert.equal(replayCast(storm,300).state.rival.hp,1430)
  assert.equal(replayCast(storm,0).state.player.y,live.player.y)
  assert.equal(replayCast(clip,350).state.rival.hp,1800)
})

test('slide contact is separate from travel; wall, frozen, down and missed approaches retain their rules',()=>{
  for(const place of ['run','wall','frozen','down','edge']){
    const cast=beginBlade(bladeSetup(place),'slide')
    const path=cast.slidePath, end=path.endsAt-cast.now
    assert.equal(end,place==='wall'?590:800)
    assert.equal(bladeEvent(cast,cast),null)
    assert.equal(canCut(bladeReview(cast,end-1)),true)
    const finish=bladeReview(cast,end)
    assert.equal(canCut(finish),false)
    const target=finish.slidePath
    assert.ok(Math.hypot(finish.player.x-target.targetX,finish.player.z-target.targetZ)<1e-6)
    if(place==='wall'){
      assert.ok(finish.player.z>finish.rival.z)
      const ready=bladeReview(cast,cast.player.skill.duration)
      for(const action of ['light','burst','grab']){
        const next=beginBlade(ready,action)
        assert.notEqual(bladeReview(next,next.player.skill.windup).lastPlayerEvent.type,'miss')
      }
    }else assert.equal(target,path)
    if(place==='edge'){
      assert.equal(finish.rival.hp,1800)
      assert.equal(bladeEvent(finish,cast),null)
      assert.deepEqual(impactTimes(cast),[end])
    }else{
      const [hit]=impactTimes(cast)
      assert.ok(hit<end)
      assert.equal(bladeEvent(bladeReview(cast,hit),cast).damage,36)
      assert.equal(finish.rival.hp,1764)
      assert.equal(finish.rival.mode,place==='frozen'?'frozen':'launch')
    }
  }
})

test('a click on the board stops travel immediately; dual blades resolve once 440 ms later',()=>{
  for(const [place,when,before,damage,mode] of [
    ['center',180,0,84,'down'],['center',251,36,84,'down'],
    ['frozen',180,0,84,'frozen'],['down',180,0,0,'down'],
  ]){
    const ride=bladeReview(beginBlade(bladeSetup(place),'slide'),when)
    const cut=beginBlade(ride,'light')
    assert.deepEqual(cut,stepFrost(ride,0,{action:'light'}))
    assert.equal(cut.player.mode,'slideCut')
    assert.equal(cut.slideStopped,true)
    assert.equal(cut.cooldowns.slide,ride.cooldowns.slide)
    assert.deepEqual(impactTimes(cut),[440])
    assert.equal(bladeEvent(bladeReview(cut,439),cut),null)
    const s=bladeReview(cut,440)
    assert.equal(s.rival.hp,1800-before-damage)
    assert.equal(s.rival.mode,mode)
    if(!damage)assert.equal(bladeEvent(s,cut).reason,'down')
    const end=bladeReview(cut,reviewLength(cut))
    assert.equal(end.player.z,ride.player.z)
    assert.equal(end.player.x,ride.player.x)
    assert.equal(end.rival.hp,s.rival.hp)
  }
})

test('the cut replay includes the interrupted glide and its original contact time',()=>{
  const ride=captureCast(beginBlade(bladeSetup('center'),'slide'))
  let live=ride.seed
  for(const dt of [136,61.5,19,12,17,9]){
    live=stepFrost(live,dt)
    ride.frames.push({state:live})
  }
  assert.equal(live.slideHasHit,true)
  const cut=captureCast(beginBlade(live,'light'),ride)
  const [contact,swipe]=replayTimes(cut)
  assert.equal(contact,live.lastPlayerEvent.at-ride.seed.now)
  assert.equal(swipe,cut.offset+440)
  assert.equal(replayCast(cut,swipe).state.rival.hp,1680)
  assert.equal(replayCast(cut,contact).state.rival.hp,1764)
  assert.equal(replayCast(cut,cut.offset).state.player.mode,'slideCut')
  assert.equal(replayCast(cut,100).state.player.mode,'slide')
  assert.equal(replayCast(cut,0).state.rival.hp,1800)
})

test('Permafrost reaches down from the rail, raises prone targets and respects its radial limit',()=>{
  for(const place of ['high','down','outside','run']){
    const cast=beginBlade(bladeSetup(place),'ultimate')
    assert.deepEqual(impactTimes(cast),[300])
    assert.equal(bladeReview(cast,299).rival.hp,1800)
    const s=bladeReview(cast,300)
    if(place==='run'){
      assert.equal(bladeEvent(s,cast).reason,'range')
      assert.equal(s.rival.hp,1800)
    }else{
      assert.equal(s.rival.hp,1440)
      assert.equal(s.rival.freezePose,'standing')
      assert.equal(bladeReview(cast,2299).rival.mode,'frozen')
      assert.equal(bladeReview(cast,2300).rival.mode,'idle')
    }
    assert.equal(bladeReview(cast,reviewLength(cast)).rival.mode,'idle')
  }
})

test('grab separates catch and hammer impact; frozen, down and out-of-reach targets differ',()=>{
  for(const place of ['touch','near','down','frozen']){
    const start=bladeSetup(place)
    if(['down','frozen'].includes(place))start.rival.z=start.player.z-1
    const cast=beginBlade(start,'grab')
    const catches=place==='touch'||place==='frozen'
    assert.deepEqual(impactTimes(cast),catches?[95,600]:[95])
    assert.equal(bladeEvent(bladeReview(cast,94),cast),null)
    const hold=bladeReview(cast,95)
    assert.equal(bladeReview(cast,599).rival.hp,1800)
    const s=bladeReview(cast,600)
    if(catches){
      assert.equal(hold.rival.mode,'held')
      assert.equal(bladeEvent(hold,cast).type,'grabHold')
      assert.equal(bladeEvent(s,cast).type,'grabImpact')
      assert.equal(s.rival.hp,1752)
      assert.equal(s.rival.mode,place==='frozen'?'frozen':'down')
      if(place==='frozen')assert.equal(s.rival.z,cast.rival.z)
    }else{
      assert.equal(bladeEvent(hold,cast).reason,place==='down'?'grabState':'range')
      assert.equal(s.rival.hp,1800)
    }
    assert.equal(bladeReview(cast,reviewLength(cast)).rival.mode,'idle')
  }
})

test('a long slide or close Iceberg can chain sword into an airborne grab without a reset',()=>{
  for(const [first,place,total] of [['slide','run',110],['spike','wall',114],['spike','near',114]]){
    const lift=bladeReview(beginBlade(bladeSetup(place),first),800)
    const sword=beginBlade(lift,'light')
    assert.equal(sword.player.mode,'light')
    const airborne=bladeReview(sword,800)
    assert.equal(airborne.rival.mode,'launch')
    assert.equal(airborne.rival.grabFollowUp,true)
    if(first==='spike')assert.equal(beginBlade(airborne,first),airborne)
    const grab=beginBlade(airborne,'grab')
    assert.deepEqual(impactTimes(grab),[95,600])
    assert.equal(bladeReview(grab,600).rival.hp,1800-total)
    assert.equal(bladeReview(grab,reviewLength(grab)).rival.mode,'idle')
  }
})

test('chained reviews include delayed thaw, suspended down-time, and recovery after a missed catch',()=>{
  for(const [place,first,next] of [
    ['touch','light','ultimate'],['near','spike','freeze'],['frozen','burst','ultimate'],
    ['center','spike','grab'],['down','ultimate','grab'],
  ]){
    const a=beginBlade(bladeSetup(place),first)
    const cast=beginBlade(bladeReview(a,a.player.skill.duration),next)
    const end=reviewLength(cast)
    const last=bladeReview(cast,end)
    assert.equal(last.rival.mode,'idle')
    assert.equal(last.player.mode,'ready')
    assert.deepEqual(bladeReview(cast,end+999),last)
    assert.deepEqual(bladeReview(cast,155),stepFrost(cast,155))
  }
})

test('review agrees with live irregular frames and does not carry stale hits into the next cast',()=>{
  const cast=beginBlade(bladeSetup('center'))
  let live=cast,impacts=0
  for(const ms of [23,199,53,320,455]){
    live=stepFrost(live,ms)
    impacts+=live.playerImpacts?.length??0
  }
  const seen=bladeReview(cast,1050)
  assert.equal(impacts,1)
  assert.equal(live.rival.mode,'down')
  assert.ok(Math.abs(live.rival.z-seen.rival.z)<1e-7)
  assert.ok(Math.abs(live.player.z-cast.player.z+1)<1e-7)
  const next=beginBlade(live)
  assert.equal(bladeEvent(next,next),null)
  assert.equal(bladeEvent(bladeReview(next,250),next).reason,'down')
  assert.equal(bladeReview(cast,reviewEnd).rival.mode,'idle')
})

test('3D floor outline follows the real widened arc at any yaw',()=>{
  for(const yaw of [0,.68,Math.PI]){
    const p={x:0,y:0,z:0,yaw}
    const project=(x,z)=>({ x:z*Math.sin(yaw)-x*Math.cos(yaw),y:0,z:-z*Math.cos(yaw)-x*Math.sin(yaw) })
    for(const [x,z] of bladeBoundary()){
      assert.equal(frostArcMissReason(p,project(x,z),blade),undefined)
      assert.ok(frostArcMissReason(p,project(x*1.001,z*1.001),blade))
    }
  }
})
