import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene,Texture} from 'three'
import {actions,beginBlade,bladeEvent,bladeSetup,captureCast,castInterruption,recordCastFrame,
  replayCast,replayTimes,stepBlade} from '../lib/frost-blade-drill.mjs'
import {makeLouise} from '../lib/frost-blade-louise.mjs'
import {createBladeFx} from '../lib/frost-blade-fx.mjs'
import {createFrostBurst} from '../lib/frost-blade-burst.mjs'
import {createFrostSpike} from '../lib/frost-blade-spike.mjs'
import {createFrostFan} from '../lib/frost-blade-fan.mjs'
import {createFrostPermafrost} from '../lib/frost-blade-permafrost.mjs'
import {createFrostSlide} from '../lib/frost-blade-slide.mjs'
import {createFrostGrab} from '../lib/frost-blade-grab.mjs'
import {createFrostDefrost} from '../lib/frost-blade-defrost.mjs'
import {bladeVisualCast} from '../lib/frost-blade-scene.mjs'

const scene=new Scene(),camera=new PerspectiveCamera()
const actor=makeLouise(new Texture())
const effects=[createBladeFx,createFrostBurst,createFrostSpike,createFrostFan,
  createFrostPermafrost,createFrostSlide,createFrostGrab,createFrostDefrost].map(make=>make(scene,actor))
const ranges=scene.children.filter(mesh=>mesh.geometry?.type==='ShapeGeometry')

function draw(clip,time){
  const {state,seed,ms}=replayCast(clip,time)
  const at=castInterruption(state,seed,seed===clip.seed?clip.interruptedAt:null)
  const phase=bladeVisualCast(seed,ms),age=ms-(phase.now-seed.now)
  for(const fx of effects)fx(state,at==null?phase:null,age,at==null?bladeEvent(state,seed):null,camera,true,
    null,Boolean(seed.player.skill.cancelDry))
  return at
}
function record(clip){
  let state=clip.seed
  while(state.now<clip.seed.player.modeUntil&&state.phase==='active'){
    state=stepBlade(state,37)
    recordCastFrame(clip,state,{},null)
  }
  return clip
}

test('all Louise effects accept a hidden cast at interruption and rewind to the visible windup',()=>{
  for(const key of [...actions,'defrost','slideCut']){
    const start=stepBlade(bladeSetup('stationary'),['grab','slide'].includes(key)?1020:900)
    const glide=key==='slideCut'?captureCast(beginBlade(start,'slide')):null
    const seed=glide?beginBlade(stepBlade(glide.seed,35),'light'):beginBlade(start,key)
    const clip=record(captureCast(seed,glide))
    assert.equal(clip.interruptedAt,1070,key)
    const mark=1070-start.now
    assert.deepEqual(replayTimes(clip),[mark])
    for(const t of [mark-1,mark,mark+420,mark-1]){
      assert.equal(draw(clip,t),t<mark?null:1070,key)
      const hasRange=t<mark&&key!=='slide'&&key!=='defrost'
      assert.equal(ranges.filter(mesh=>mesh.visible).length,Number(hasRange),key)
      if(t>=mark)scene.traverseVisible(mesh=>assert.ok(!mesh.isMesh&&!mesh.isSprite,key))
    }
  }
})

test('a counter interrupts the cancel during the fan windup and rewinding shows it again',()=>{
  const start=stepBlade(bladeSetup('stationary'),700)
  const seed=beginBlade(start,'cancelDry',{cancelLeadMs:75,yaw:Math.PI})
  const clip=captureCast(seed),area=scene.getObjectByName('Dry Ice'),sword=actor.hand.getObjectByName('Crystal sword')
  let state=seed
  for(let i=0;i<15;i++){
    state=stepBlade(state,32)
    recordCastFrame(clip,state,{},null)
  }
  assert.deepEqual(replayTimes(clip),[45,370])
  for(const [ms,interrupted] of [[369,false],[370,true],[480,true],[369,false]]){
    assert.equal(draw(clip,ms),interrupted?1070:null)
    assert.equal(area.visible,!interrupted)
    assert.equal(sword.visible,false)
    if(interrupted)scene.traverseVisible(mesh=>assert.ok(!mesh.isMesh&&!mesh.isSprite))
  }
})

test('an earlier miss stays bookmarked while a later interruption hides the attack and range',()=>{
  const clip=record(captureCast(beginBlade(stepBlade(bladeSetup('reaper'),700),'light')))
  assert.deepEqual(replayTimes(clip),[250,370])
  assert.equal(draw(clip,250),null)
  assert.equal(draw(clip,370),1070)
  assert.ok(!ranges.some(mesh=>mesh.visible))
})

test('the Memento catch interrupts Permafrost before damage, even when seeking past the slam',()=>{
  const seed=beginBlade(stepBlade(bladeSetup('memento'),830),'ultimate')
  const clip=record(captureCast(seed))
  assert.deepEqual(replayTimes(clip),[85])
  assert.equal(draw(clip,84),null)
  assert.equal(draw(clip,85),915)
  assert.equal(draw(captureCast(seed),600),915)
  assert.ok(!ranges.some(mesh=>mesh.visible))
})

test('previewing a successful grab or another interrupted cast never changes the last cast',()=>{
  const source=stepBlade(bladeSetup('stationary'),900)
  const actual=record(captureCast(beginBlade(source,'freeze')))
  const grab=captureCast(beginBlade(source,'grab'))
  assert.deepEqual(replayTimes(grab),[95,600])
  assert.equal(draw(grab,600),null)
  assert.ok(ranges.some(mesh=>mesh.visible))
  const other=captureCast(beginBlade(source,'ultimate'))
  assert.equal(draw(other,300),1070)
  assert.equal(draw(other,169),null)
  assert.deepEqual(replayTimes(actual),[170])
  assert.equal(draw(actual,170),1070)
  const regular=record(captureCast(beginBlade(bladeSetup('center'),'burst')))
  assert.deepEqual(replayTimes(regular),[250,286])
  assert.equal(draw(regular,800),null)
})
