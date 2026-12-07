import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Texture, Vector3 } from 'three'
import { actions, beginBlade, bladeSetup, captureCast, replayCast } from '../lib/frost-blade-drill.mjs'
import { idleGait, stepGait } from '../lib/frost-blade-gait.mjs'
import { makeLouise } from '../lib/frost-blade-louise.mjs'
import { stepFrost } from '../lib/playground-frost.mjs'

const { root, pose, hand, leftHand } = makeLouise(new Texture())
const ankles = ['RightAnkle', 'LeftAnkle'].map(name => root.getObjectByName(name))
const legs = ['Right', 'Left'].map(side => ['Hip', 'Knee', 'Ankle'].map(joint => root.getObjectByName(side + joint)))
const directions = [[0,1], [1,1], [-1,1], [1,0], [-1,0], [1,-1], [-1,-1], [0,-1]]
  .map(([x,z]) => [x / Math.hypot(x,z), z / Math.hypot(x,z)])

function advance({ state, gait }, control, ms) {
  const next = stepFrost(state, ms, control)
  return { state: next, gait: stepGait(gait, state.player, next.player, ms), control }
}

function feet(gait, ms = -1, action = 'light', state, style = 0) {
  pose(ms, gait.walk, gait.stride, action, state, gait, ms, style)
  return ankles.map(ankle => ankle.position.clone())
}

test('all eight directions follow ground travel in the facing frame, and stop at a blocked position', () => {
  for (const yaw of [0, .73]) for (const [x,z] of directions) {
    const control = { yaw, moveX: -x*Math.cos(yaw) + z*Math.sin(yaw), moveZ: -x*Math.sin(yaw) - z*Math.cos(yaw) }
    let frame = { state: bladeSetup('run'), gait: idleGait() }
    for (let i=0; i<25; i++) frame = advance(frame, control, 16)
    const { gait, state: { player } } = frame
    assert.ok(Math.hypot(gait.x-x, gait.z-z) < .02 && gait.stride > .95)
    assert.ok(Math.abs(player.yaw-yaw) < 1e-6)
    let stopped = gait
    for (let i=0; i<25; i++) stopped = stepGait(stopped, player, player, 16)
    assert.ok(stopped.stride < .005 && gait.stride > .95)
  }
})

test('the second run folds the trailing shin, drives the knee and swings the arms farther', () => {
  const peaks = style => {
    const values = {heel:0,knee:0,arm:0}
    for (let i=0;i<64;i++) {
      const gait = {x:0,z:1,walk:2*Math.PI*i/64,stride:1}
      const [r] = feet(gait,-1,'light',null,style)
      if (r.z<-.14) values.heel = Math.max(values.heel,r.y)
      values.knee = Math.max(values.knee,legs[0][1].position.y)
      values.arm = Math.max(values.arm,hand.getWorldPosition(new Vector3()).z)
    }
    return values
  }
  const base = peaks(0), driven = peaks(1)
  assert.ok(driven.heel>base.heel+.14 && driven.knee>base.knee+.06 && driven.arm>base.arm+.04)
  assert.deepEqual(peaks(0),base)
})

test('both styles share planted soles and remain in reach during a switch', () => {
  for (const [x,z] of directions) for (let i=0;i<64;i++) {
    const walk = i*Math.PI/32, gait = {x,z,walk,stride:1}
    const base = feet(gait)
    for (const style of [.5,1]) {
      const run = feet(gait,-1,'light',null,style)
      for (const [k,[hip,knee,ankle]] of legs.entries()) {
        if (base[k].y===.118) assert.ok(run[k].distanceTo(base[k]) < 1e-6)
        assert.ok(Math.abs(hip.position.distanceTo(knee.position)-hip.length)<.001)
        assert.ok(Math.abs(knee.position.distanceTo(ankle.position)-knee.length)<.001)
      }
      assert.ok(run[1].x-run[0].x>.15)
      assert.ok(legs[0][1].position.distanceTo(legs[1][1].position)>.14)
    }
  }
})

test('lateral steps move sideways, backpedaling shortens the stride, and both legs retain their length', () => {
  const depth = []
  for (const [x,z] of directions) {
    const horizontal = [], forward = []
    for (let i=0; i<48; i++) {
      const [r,l] = feet({ x,z, stride: 1, walk: i*Math.PI/24 })
      assert.ok(Math.hypot(l.x-r.x, l.z-r.z) > .09)
      horizontal.push(r.x)
      forward.push(r.z)
      for (const [hip,knee,ankle] of legs) {
        assert.ok(Math.abs(hip.position.distanceTo(knee.position)-hip.length) < .001)
        assert.ok(Math.abs(knee.position.distanceTo(ankle.position)-knee.length) < .001)
      }
    }
    const span = values => Math.max(...values) - Math.min(...values)
    if (x) assert.ok(span(horizontal) > .10)
    if (z) assert.ok(span(forward) > .14)
    if (!x) depth.push(span(forward))
  }
  assert.ok(depth[1] < depth[0])
})

test('the leading foot lifts first and the planted boot stays in place through mid-stance', () => {
  for (const [x,z] of directions) {
    const state = bladeSetup('run')
    const control = { moveX: -x, moveZ: -z }
    if (x) {
      const [r,l] = feet(advance({ state, gait: idleGait() }, control, 16).gait)
      assert.ok(x > 0 ? l.y > r.y : r.y > l.y)
    }
    // Right support at half a cycle, left at zero. At yaw 0, local X and Z
    // both have the opposite sign from the ground axes.
    for (const [index,walk] of [[0,Math.PI], [1,0]]) {
      const gait = { x,z, walk, stride: 1 }
      const plant = feet(gait)[index]
      const next = advance({ state, gait }, control, 12)
      const delta = feet(next.gait)[index].sub(plant)
      assert.ok(Math.hypot(delta.x-next.state.player.x+state.player.x,
        delta.z-next.state.player.z+state.player.z, delta.y) < .003)
    }
  }
})

test('all seven attacks inherit either running foot and recover the original pose by 70 ms', () => {
  for (const action of actions) {
    const target = feet(idleGait(), 70, action)
    const glove = hand.getWorldPosition(new Vector3())
    for (const [x,z] of directions) for (const walk of [.54, 3.68, 4.6]) for (const style of [0,1]) {
      const gait = { x,z, walk, stride: 1 }
      const sample = ms => feet(gait, ms, action, null, style)
      const start = sample(-1)
      sample(0).forEach((p,i) => assert.ok(p.distanceTo(start[i]) < 1e-6))
      if (action === 'light') {
        const guard = hand.getWorldPosition(new Vector3())
        sample(17).forEach((p,i) => assert.ok(p.distanceTo(start[i]) < .12))
        const lift = hand.getWorldPosition(new Vector3())
        assert.ok(lift.y > guard.y && lift.x < guard.x)
      }
      sample(70).forEach((p,i) => assert.ok(p.distanceTo(target[i]) < 1e-6))
      assert.ok(hand.getWorldPosition(new Vector3()).distanceTo(glove) < 1e-6)
    }
  }
})

test('reversing diagonally keeps the cycle running, then eases into a stationary guard', () => {
  let frame = { state: bladeSetup('run'), gait: idleGait() }
  for (let i=0; i<12; i++) frame = advance(frame, {moveX:1,moveZ:-1}, 16)
  const old = frame.gait
  frame = advance(frame, {moveX:-1,moveZ:1}, 16)
  assert.ok(frame.gait.walk > old.walk && frame.gait.x > old.x && frame.gait.x < 0)
  const start = feet(frame.gait)
  frame = advance(frame, {}, 16)
  feet(frame.gait).forEach((p,i) => assert.ok(p.distanceTo(start[i]) < .03))
  frame = advance(frame, {}, 155)
  assert.equal(frame.gait.stride, 0)
})

test('the mouse anticipation lifts the sword without advancing the foot transition', () => {
  const gait = { x: -.8, z: .6, stride: .82, walk: 4.3 }
  const before = feet(gait)
  const y = hand.getWorldPosition(new Vector3()).y
  pose(60, gait.walk, gait.stride, 'light', null, gait, 0)
  assert.ok(hand.getWorldPosition(new Vector3()).y > y)
  ankles.forEach((a,i) => assert.ok(a.position.distanceTo(before[i]) < 1e-6))
})

test('cutting a slide in the first step keeps the original stride and its elapsed blend', () => {
  const gait = { x: -.8, z: .6, stride: .92, walk: 1.1 }
  const slide = captureCast(beginBlade(bladeSetup('run'), 'slide'), null, gait)
  const state = stepFrost(slide.seed, 24)
  const before = feet(gait, 24, 'slide', state)
  const cut = captureCast(beginBlade(state, 'light'), slide, idleGait())
  assert.equal(cut.seed.player.mode, 'slideCut')
  const frame = replayCast(cut, 24)
  feet(frame.gait, 0, 'slideCut', frame.state).forEach((p,i) => assert.ok(p.distanceTo(before[i]) < 1e-6))
})

test('Defrost review interpolates a change of direction and retains the departing stride on cancel', () => {
  const seed = beginBlade(bladeSetup('run'), 'defrost')
  let frame = { state: seed, gait: idleGait() }
  const clip = captureCast(seed, null, frame.gait)
  for (let i=0; i<20; i++) {
    frame = advance(frame, { moveZ: -1, moveX: i < 10 ? -1 : 1 }, 16)
    clip.frames.push(frame)
  }
  const mid = replayCast(clip, 168)
  assert.ok(mid.gait.x < clip.frames[9].gait.x && mid.gait.x > clip.frames[10].gait.x)
  assert.deepEqual(replayCast(clip, 320).gait, frame.gait)
  feet(frame.gait, 320, 'defrost', frame.state)
  assert.ok(leftHand.getWorldDirection(new Vector3()).y > .9)
  const sword = captureCast(beginBlade(frame.state, 'light'), clip, frame.gait)
  assert.equal(sword.seed.defrostFrom, 320)
  assert.deepEqual(replayCast(sword, 25).gait, frame.gait)
  assert.deepEqual(replayCast(clip, 168).gait, mid.gait)
})
