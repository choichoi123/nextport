import test from 'node:test'
import assert from 'node:assert/strict'
import { FROST_HIGH_MOTION_PACKS,frostPreparationMotionPlan } from '../lib/playground-frost-art-quality.mjs'

const cases=[
  ['charge',undefined,'playerMotion',['ultimate','freeze']],
  ['height',undefined,'playerMotion',['slide','ultimate']],
  ['approach',undefined,'playerMotion',['spike','slide']],
  ['wall',undefined,'playerMotion',['spike','grab']],
  ['reaper',undefined,'jactonMotion',['cutOff']],
  ['paradox','paradox','jactonMotion',['paradox']],
  ['paradox','reaperThenParadox','jactonMotion',['paradox']],
  ['paradox','paradoxThenReaper','jactonMotion',['paradox']],
  ['memento',undefined,'jactonMotion',['memento']],
  ['memento','reaperParadoxReaperMemento','jactonMotion',['paradox','memento']],
  ['memento','reaperMementoParadoxReaper','jactonMotion',['memento','paradox']],
]

test('prioritizes the relevant HD motions within the two-pack cache',()=>{
  for(const [drill,pattern,actor,keys] of cases) {
    const plan=frostPreparationMotionPlan(drill,pattern)
    assert.deepEqual(plan,keys.map(key=>({actor,key})),`${drill}/${pattern??'default'}`)
    assert.ok(plan.length<=2)
    assert.equal(new Set(plan.map(({key})=>key)).size,plan.length)
    for(const pack of plan) assert.ok(Object.hasOwn(FROST_HIGH_MOTION_PACKS,pack.key))
  }
})

test('skips optional attack packs for signal, reaction, launch and stationary Reaper',()=>{
  for(const drill of ['signal','reaction','launch','unknown','toString']) {
    assert.deepEqual(frostPreparationMotionPlan(drill),[])
  }
  assert.deepEqual(frostPreparationMotionPlan('paradox','stationaryReaper'),[])
})
