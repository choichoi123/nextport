import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Matrix4, Ray, Texture, Vector3 } from 'three'
import { beginBlade, bladeSetup, stepBlade } from '../lib/frost-blade-drill.mjs'
import { makeJacton } from '../lib/frost-blade-jacton.mjs'
import { FROST_RULES } from '../lib/playground-frost.mjs'

const j = makeJacton(new Texture())
const part = name => j.root.getObjectByName(name)
const coat = part('Fir twill'), trousers = part('Slate drill')

test('the arena uniform keeps its detail within the triangle budget and every vertex follows the rig', () => {
  let count = 0
  for (const mesh of j.root.children.filter(o => o.isSkinnedMesh)) {
    count += mesh.geometry.index.count / 3
    const { skinWeight, normal } = mesh.geometry.attributes
    for (let i = 0; i < skinWeight.count; ++i) {
      const w = skinWeight.array.subarray(4*i, 4*i+4)
      assert.ok(Math.min(...w) >= 0 && Math.abs(w[0]+w[1]+w[2]+w[3]-1) < 1e-6)
      assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))-1) < .001)
    }
  }
  assert.ok(count < 70000)
  assert.ok(part('Middle signal') && part('Oxblood sateen'))
})

function* poses() {
  const walk = bladeSetup('steps')
  for (const phase of [Math.PI/2, 3*Math.PI/2]) {
    const motion = { since:0, phase, stride:1, x:0, z:1, run:1, turn:0, brake:0 }
    yield [{ ...walk, now:360, rival:{ ...walk.rival, motion } }]
  }
  const { reaper, paradox, memento, cutOff, skills } = FROST_RULES
  const seed = name => {
    const s = bladeSetup(name)
    return stepBlade(s, s.jactonCooldowns[name])
  }
  const thrust = seed('reaper')
  const whiff = stepBlade(thrust, reaper.impact, { moveX:1 })
  for (const [from, times] of [
    [thrust, [reaper.impact]],
    [seed('paradox'), [paradox.windup+paradox.leapDuration/2, paradox.impact]],
    [seed('memento'), [memento.windup+200, memento.windup+memento.carryDuration+memento.slamHitOffset]],
    [beginBlade(whiff,'burst'), [skills.burst.windup-cutOff.reactionLead+cutOff.backstep]],
  ]) {
    for (const t of times) yield [stepBlade(from,t), from]
  }
}

// Sample actual triangles at mid-thigh, excluding the opposite leg's
// flap. Cast from inside the trousers outwards, around to the rear vent.
function section(mesh, bone) {
  const { position, skinIndex } = mesh.geometry.attributes
  const slot = mesh === coat ? 2 : 1
  const index = mesh.skeleton.bones.indexOf(bone)
  const vertices = new Map()
  for (let i = 0; i < position.count; ++i) {
    if (Math.abs(position.getY(i)-.79) < .035 && skinIndex.array[4*i+slot] === index)
      vertices.set(i, mesh.getVertexPosition(i, new Vector3()))
  }
  const faces = [], ids = mesh.geometry.index.array
  for (let i = 0; i < ids.length; i += 3) {
    const a = vertices.get(ids[i]), b = vertices.get(ids[i+1]), c = vertices.get(ids[i+2])
    if (a && b && c) faces.push([a,b,c])
  }
  const hit = new Vector3()
  return ray => {
    let nearest = Infinity
    for (const [a,b,c] of faces)
      if (ray.intersectTriangle(a,b,c,false,hit))
        nearest = Math.min(nearest, hit.distanceTo(ray.origin))
    assert.ok(Number.isFinite(nearest))
    return nearest
  }
}

test('both cuffs meet the wrists and the split coat clears the thighs through strides, strikes and landings', () => {
  for (const [state,seed] of poses()) {
    j.pose(state,seed)
    j.root.updateMatrixWorld(true)
    for (const sign of [-1,1]) {
      const left = sign === 1, leg = part(left ? 'legL' : 'legR')
      const wrist = (left ? part('wristL') : j.blade.root).getWorldPosition(new Vector3())
      const pos = coat.geometry.attributes.position, centre = new Vector3()
      let n = 0
      for (let i = 0; i < pos.count; i++) {
        if (pos.getX(i)*sign > .24 && Math.abs(pos.getY(i)-(.938+.012*sign)) < 1e-5) {
          centre.add(coat.getVertexPosition(i,new Vector3()))
          n++
        }
      }
      assert.ok(n > 10 && centre.divideScalar(n).distanceTo(wrist) < .012)
      const pant = section(trousers,leg), skirt = section(coat,leg)
      const sk = coat.skeleton
      const pose = new Matrix4().multiplyMatrices(leg.matrixWorld, sk.boneInverses[sk.bones.indexOf(leg)])
      for (let i = 0; i <= 16; i++) {
        const a = .15 + i * (Math.PI-.15)/16
        const origin = new Vector3(.11*sign, .79, left ? .041 : -.006)
        const dir = new Vector3(sign*Math.sin(a), 0, Math.cos(a))
        const ray = new Ray(origin,dir).applyMatrix4(pose)
        assert.ok(skirt(ray)-pant(ray) > .005, `${state.rival.mode}, leg ${sign}, angle ${a}`)
      }
    }
  }
})
