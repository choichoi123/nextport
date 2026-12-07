import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene,Group,Texture } from 'three'
import { makeJacton } from '../lib/frost-blade-jacton.mjs'
import { FROST_RULES,stepFrost } from '../lib/playground-frost.mjs'
import { bladeSetup,beginBlade,stepBlade,captureCast,replayCast,replayTimes } from '../lib/frost-blade-drill.mjs'
import { createFrostSlide } from '../lib/frost-blade-slide.mjs'

function aimAtRival({player,rival}) {
  return {x:rival.x,z:rival.z,yaw:Math.atan2(rival.x-player.x,player.z-rival.z),target:'rival'}
}

test('only a slide aimed at the fighter stops there, even if a free slide makes contact',()=>{
  const seed=bladeSetup('center'),mark=aimAtRival(seed)
  const locked=beginBlade(seed,'slide',mark)
  const free=beginBlade(seed,'slide',{x:mark.x,z:mark.z,yaw:mark.yaw})
  assert.equal(locked.slidePath.targetZ,mark.z)
  assert.equal(free.slidePath.targetZ,seed.player.z-FROST_RULES.skills.slide.range)
  for(const cast of [locked,free]){
    const end=stepBlade(cast,FROST_RULES.skills.slide.duration)
    assert.equal(end.slideHasHit,true)
    assert.equal(end.player.z,end.slidePath.targetZ)
    assert.equal(end.player.z>=mark.z,cast===locked)
  }
  const distant=bladeSetup('run')
  const limited=beginBlade(distant,'slide',aimAtRival(distant))
  assert.equal(limited.slidePath.targetZ,distant.player.z-FROST_RULES.skills.slide.range)
})

test('sword or Iceberg knockdown, targeted slide launch and all three revolver packets connect',()=>{
  const {light,spike,slide,burst}=FROST_RULES.skills
  for(const place of ['center','wall','story'])for(const opening of ['light','spike']){
    let state=bladeSetup(place)
    if(place==='story'){
      // Close the opening gap. Aim Iceberg when Jacton plants for Reaper,
      // or keep advancing to intercept the thrust with a sword.
      while(state.rival.mode==='chase'&&state.now<3000)state=stepBlade(state,10,{moveZ:-1})
      assert.equal(state.rival.jactonIntent,'reaper')
      if(opening==='light')state=stepBlade(state,170,{moveZ:-1})
    }
    const opener=opening==='light'?light:spike
    state=stepBlade(beginBlade(state,opening,aimAtRival(state)),opener.windup+opener.launchTime+1)
    assert.equal(state.rival.mode,'down')
    const downHp=state.rival.hp
    state=stepBlade(beginBlade(state,'slide',aimAtRival(state)),slide.duration)
    assert.equal(state.rival.hp,downHp-slide.damage)
    assert.equal(state.rival.mode,'launch')
    assert.equal(state.rival.launchAction,'slide')
    const along=(state.rival.x-state.player.x)*Math.sin(state.player.yaw)-(state.rival.z-state.player.z)*Math.cos(state.player.yaw)
    assert.ok(along>0 && along<burst.closeRange)
    const follow=stepBlade(beginBlade(state,'burst',{yaw:state.player.yaw}),burst.windup+2*burst.packetInterval)
    assert.deepEqual(follow.playerImpacts.map(hit=>hit.hitIndex),[1,2,3])
    assert.equal(follow.lastPlayerEvent.combo,true)
  }
})

test('the timeline and ice track follow actual slide contact and the interrupted route',()=>{
  const scene=new Scene(),actor={root:new Group(),hand:new Group(),leftHand:new Group(),pose(){}}
  actor.root.add(actor.hand,actor.leftHand)
  const draw=createFrostSlide(scene,actor)
  const glide=captureCast(beginBlade(bladeSetup('center'),'slide'))
  let state=glide.seed
  for(let i=0;i<16;i++){
    state=stepFrost(state,17)
    glide.frames.push({state})
  }
  assert.equal(state.rival.hp,1764)
  const cut=captureCast(beginBlade(state,'light'),glide)
  const [touch,slash]=replayTimes(cut)
  assert.equal(touch,state.lastPlayerEvent.at)
  assert.equal(slash,16*17+440)
  const track=scene.getObjectByName('Slide track')
  for(const t of [touch,cut.offset,slash,100]){
    const {state:s,seed,ms}=replayCast(cut,t)
    draw(s,seed,ms)
    if(t===touch)assert.equal(s.rival.hp,1764)
    if(t===cut.offset)assert.equal(track.material.uniforms.limit.value,state.slideProgress)
    if(t===slash){
      assert.equal(track.visible,false)
      assert.equal(actor.leftHand.children[0].visible,true)
      assert.equal(actor.hand.children[0].visible,true)
      assert.equal(s.rival.hp,1680)
    }
    if(t===100){
      assert.equal(track.visible,true)
      assert.equal(track.material.uniforms.limit.value,1)
      assert.equal(actor.leftHand.children[0].visible,false)
    }
  }
})

test('replaying an airborne ultimate preserves the moving impact origin',()=>{
  const clip=captureCast(beginBlade(bladeSetup('high'),'ultimate'))
  const control={moveZ:-1}
  let state=clip.seed
  for(let i=0;i<18;i++){
    state=stepFrost(state,17,control)
    clip.frames.push({state,control})
  }
  const impact=replayCast(clip,300).state
  assert.ok(impact.player.z<clip.seed.player.z)
  assert.deepEqual(impact.lastPlayerEvent.origin,state.lastPlayerEvent.origin)
  assert.equal(impact.rival.hp,1440)
})

test('slide previews and same-frame cancels preserve the first touch',()=>{
  const glide=captureCast(beginBlade(bladeSetup('center'),'slide'))
  const [at]=replayTimes(glide)
  assert.equal(replayCast(glide,at-1).state.rival.hp,1800)
  const impact=stepFrost(glide.seed,at)
  glide.frames.push({state:impact})
  const cut=captureCast(beginBlade(impact,'light'),glide)
  assert.equal(replayCast(cut,at).seed.player.mode,'slide')
  assert.equal(replayCast(cut,at+1).seed.player.mode,'slideCut')
})

test('sub-frame seeks around rolling contact do not recursively relaunch Jacton',()=>{
  const actor=makeJacton(new Texture())
  for(const area of ['run','down','center','wall'])for(const dt of [8,17,29]){
    const clip=captureCast(beginBlade(bladeSetup(area),'slide'))
    let state=clip.seed
    while(state.player.mode==='slide'){
      state=stepFrost(state,dt)
      clip.frames.push({state})
    }
    const [hit]=replayTimes(clip)
    for(const t of [hit+1,hit-1,hit]){
      const sample=replayCast(clip,t)
      assert.equal(sample.state.rival.hp,t<hit?1800:1764)
      actor.pose(sample.state,sample.seed)
    }
  }
})
