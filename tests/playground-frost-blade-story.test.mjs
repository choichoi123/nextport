import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Texture } from 'three'
import { createFrost, stepFrost } from '../lib/playground-frost.mjs'
import { bladeSetup, beginBlade, stepBlade } from '../lib/frost-blade-drill.mjs'
import { createShoulderCamera } from '../lib/frost-blade-camera.mjs'
import { createBladeBuffer } from '../lib/frost-blade-buffer.mjs'
import { makeLouise } from '../lib/frost-blade-louise.mjs'
import { makeJacton } from '../lib/frost-blade-jacton.mjs'

test('the 3D duel shares the 2D AI and damage clocks, including an uninterrupted loss', () => {
  let duel=bladeSetup('story'), reference=createFrost(undefined,{publicDuel:true})
  assert.deepEqual(duel,reference)
  assert.equal(duel.player.hp,1800)
  assert.equal(duel.rival.hp,1800)
  assert.equal(bladeSetup('center').passiveRival,true)
  const intents=new Set()
  const poses=new Set(), louise=makeLouise(new Texture()), jacton=makeJacton(new Texture())
  let moving=false,held=false
  for(let tick=0;duel.phase==='active'&&tick<6000;tick++){
    duel=stepBlade(duel,16)
    reference=stepFrost(reference,16)
    const {player,rival}=duel
    assert.equal(duel.phase,reference.phase)
    for(const key of ['x','z','hp','mode','modeSince','modeUntil']){
      assert.equal(player[key],reference.player[key])
      assert.equal(rival[key],reference.rival[key])
    }
    if(rival.mode==='jactonTell')intents.add(rival.jactonIntent)
    moving||=rival.mode==='chase'&&rival.motion?.stride>.05
    held||=player.mode==='mementoHeld'&&!!duel.mementoFrom
    const pose=player.mode+'/'+(rival.jactonIntent??rival.mode)
    if(!poses.has(pose)){
      poses.add(pose)
      louise.pose(player.mode==='ready'?-1:duel.now-player.modeSince,null,0,player.mode,duel)
      jacton.pose(duel,null,louise)
      for(const actor of [louise,jacton]){
        actor.root.updateMatrixWorld(true)
        actor.root.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite),pose+' '+node.name))
      }
    }
  }
  assert.equal(duel.phase,'loss')
  assert.deepEqual(intents,new Set(['reaper','memento','paradox']))
  assert.ok(moving&&held)
  assert.equal(stepBlade(duel,2000),duel)
})

test('the 3D story can animate Cut Off during pursuit before any attack has missed', () => {
  const duel=bladeSetup('story')
  duel.player.z=4.7
  duel.rival.z=0
  const before=stepBlade(beginBlade(duel,'ultimate'),119)
  assert.equal(before.lastRivalEvent,null)
  const dodge=stepBlade(before,1)
  assert.equal(dodge.rival.mode,'cutOff')
  assert.equal(dodge.cutOffFrom.mode,'chase')
  const jacton=makeJacton(new Texture())
  for(const ms of [0,40,120]){
    jacton.pose(stepBlade(dodge,ms),before)
    jacton.root.updateMatrixWorld(true)
    jacton.root.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite),node.name))
  }
})

test('regular sighted attacks win from full health and a fresh attempt clears the previous duel', () => {
  let state=bladeSetup('story')
  const original=structuredClone(state)
  const sight=createShoulderCamera(new PerspectiveCamera(48,16/9,.05,65))
  const buffer=createBladeBuffer()
  const cast=(action,point)=>(state=beginBlade(state,action,point))
  cast('defrost',sight.aim(state,'defrost',0,.17))
  // One new sword press every 120 ms, aimed through the normal shoulder camera.
  // Recovery, interruption, buffering, HP and damage are the gameplay values.
  for(let tick=0;state.phase==='active'&&tick<1000;tick++){
    const yaw=Math.atan2(state.rival.x-state.player.x,state.player.z-state.rival.z)
    const point=sight.aim(state,'light',yaw,.17)
    const previous=state
    if(cast('light',point)===previous)buffer.queue(state,'light',point)
    else buffer.clear()
    buffer.advance(state,120,dt=>(state=stepBlade(state,dt,{yaw})),cast)
  }
  assert.equal(state.phase,'win')
  assert.equal(state.rival.hp,0)
  assert.equal(state.rival.mode,'ko')
  assert.ok(state.player.hp>0)
  assert.deepEqual(bladeSetup('story'),original)
})
