import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Texture, Vector3 } from 'three'
import { bladeSetup, stepBlade } from '../lib/frost-blade-drill.mjs'
import { FROST_RULES, stepFrost } from '../lib/playground-frost.mjs'
import { makeJacton } from '../lib/frost-blade-jacton.mjs'
import { jactonStride } from '../lib/frost-blade-jacton-gait.mjs'

const { root, pose, sampleReaperEdge, sampleParadoxEdge } = makeJacton(new Texture())
const base = bladeSetup('steps')
const walking = { since: 0, phase: 0, stride: 1, x: 0, z: 1, run: 0, turn: 0, brake: 0 }
const soles = root.getObjectByName('Carbon rubber')
const joint = name => root.getObjectByName(name).getWorldPosition(new Vector3())
function sample(motion) {
  pose({ ...base, now: 360, rival: { ...base.rival, motion: { ...walking, ...motion } } })
  root.updateMatrixWorld(true)
}

test('both boots plant in world space at steady speed in eight directions', () => {
  const v = new Vector3()
  for (let i = 0; i < 8; i++) {
    const x = Math.sin(i * Math.PI / 4), z = Math.cos(i * Math.PI / 4)
    for (const run of [0, 1]) {
      const strideLength = jactonStride(run, x, z)
      const direction = new Vector3(x, 0, z)
      for (const [name, phase] of [['ankleL', 0], ['ankleR', Math.PI]]) {
        sample({ phase, run, x, z })
        const planted = joint(name)
        for (const t of [-.105, .105]) {
          sample({ phase: phase + 2 * Math.PI * t, run, x, z })
          const ankle = joint(name).addScaledVector(direction, strideLength * t)
          assert.ok(ankle.distanceTo(planted) < .001)
          assert.ok(Math.abs(ankle.y - .133) < .001)
        }
      }
      for (let step = 0; step < 16; step++) {
        sample({ phase: step * Math.PI / 8, run, x, z })
        const left = joint('ankleL'), right = joint('ankleR')
        assert.ok(left.distanceTo(right) > .15)
        if (!run) assert.ok(Math.min(left.y, right.y) < .134)
        for (let j = 0; j < soles.geometry.attributes.position.count; j += 233)
          assert.ok(soles.getVertexPosition(j, v).y > -.002)
      }
    }
  }
})

test('pivot lifts the free boot, braking lowers the hips and seeks reproduce the same pose', () => {
  sample({ stride: 0 })
  const idle = joint('hips')
  sample({ stride: 0, brake: 1 })
  assert.ok(joint('hips').y < idle.y - .04)
  sample({ stride: 0, turn: 1 })
  const lifted = joint('ankleR')
  assert.ok(lifted.y > .18)
  sample({ phase: Math.PI, stride: 0, turn: -1 })
  assert.ok(joint('ankleL').y > .18)
  sample({ stride: 0, turn: 1 })
  assert.ok(joint('ankleR').distanceTo(lifted) < 1e-6)
})

test('the knee eases from the planted get-up into the breathing stance', () => {
  const state = { ...bladeSetup('down'), footwork: base.footwork }
  state.rival.modeUntil = 1200
  pose({ ...state, now: 996 })
  const knee = joint('kneeR'), ankle = joint('ankleR')
  pose({ ...state, now: 997 })
  assert.ok(joint('kneeR').distanceTo(knee) < .003)
  assert.ok(joint('ankleR').distanceTo(ankle) < .001)
})

// Apply the same root placement as the scene to measure the pivot in
// world coordinates, including the engine's instantaneous change of yaw.
function outline(state) {
  pose(state)
  const { yaw, x, groundY, z } = state.rival
  const up = new Vector3(0, 1, 0), origin = new Vector3(x, groundY, z)
  return ['ankleR', 'ankleL', 'Head', 'Signal tip'].map(name =>
    joint(name).applyAxisAngle(up, Math.PI-yaw).add(origin))
}

test('after a sidestep the chest leads the feet into pursuit without changing engine aim or travel', () => {
  for (const place of ['reaper', 'paradox', 'memento']) {
    const setup=bladeSetup(place), seed=stepBlade(setup,setup.jactonCooldowns[place])
    const control={moveX:1}
    const at=t=>stepBlade(seed,t,control)
    const resume=at(FROST_RULES[place].duration).rival.modeUntil-seed.now
    const before=outline(at(resume-.001)), start=at(resume+.001)
    assert.equal(start.rival.mode,'chase')
    const delta=r=>Math.atan2(Math.sin(r.yaw-r.motion.heading),Math.cos(r.yaw-r.motion.heading))
    const turn=Math.abs(delta(start.rival))
    assert.ok(turn>=Math.PI/4-.001)
    outline(start).forEach((v,i)=>assert.ok(v.distanceTo(before[i])<.001))
    const pivot=at(resume+65), sample=outline(pivot)
    const facing=name=>{
      const v=root.getObjectByName(name).getWorldDirection(new Vector3())
      return Math.atan2(v.x,v.z)
    }
    assert.ok(facing('Head')-facing('hips')>.16*turn)
    if(place==='reaper')assert.ok(facing('chest')>facing('hips')+.03)
    const later=at(resume+325)
    assert.ok(Math.abs(delta(later.rival))<.09)
    const normal=stepFrost(seed,resume+325,control)
    for(const key of ['yaw','x','y','z','mode'])assert.equal(later.rival[key],normal.rival[key])
    outline(later)
    outline(at(resume+65)).forEach((v,i)=>assert.ok(v.distanceTo(sample[i])<1e-8))
  }
})

test('a direct windup inherits the outgoing facing and meets the blade trail at impact',()=>{
  const seed=stepBlade(bladeSetup('reaperThenParadox'),1501)
  const at=t=>stepBlade(seed,t-seed.now,{moveX:1})
  for(const [action,edge] of [['paradox',sampleParadoxEdge],['reaper',sampleReaperEdge]]){
    const time=at(action==='paradox'?1630:2500).rival.modeUntil
    const old=at(time-.001),cast=at(time)
    assert.equal(cast.rival.mode,action+'Windup')
    assert.notEqual(cast.rival.yaw,old.rival.yaw)
    const before=outline(old)
    outline(cast).forEach((v,i)=>assert.ok(v.distanceTo(before[i])<.001))
    const impact=FROST_RULES[action].impact,hit=at(time+impact)
    pose(hit)
    const tip=new Vector3()
    edge(hit.rival,impact,new Vector3(),tip)
    assert.ok(tip.distanceTo(joint('Signal tip'))<1e-6)
    assert.equal(hit.lastRivalEvent.type,action==='paradox'?'rivalHit':'rivalMiss')
  }
})
