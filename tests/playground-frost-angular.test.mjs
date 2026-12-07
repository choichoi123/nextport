import assert from 'node:assert/strict'
import test from 'node:test'
import {
  FROST_ANGULAR_HIDDEN,
  FROST_FRONT_GRAB,
  FROST_FRONT_MOVEMENT,
  FROST_FRONT_SKILLS,
  FROST_FRONT_VIEW,
  frostAngularDefrostGlove,
  frostAngularHiddenTile,
  frostFrontGlove,
  frostFrontMovementTile,
  frostFrontOpenHands,
  frostFrontSkillTile,
  frostScreenView,
  frostSkillIllustrationPose,
} from '../lib/playground-frost-illustration.mjs'
import { FROST_RULES } from '../lib/playground-frost.mjs'

const actions = ['light', 'burst', 'freeze', 'spike', 'slide', 'ultimate']
const viewAt = (degree, prior) => {
  const angle = degree * Math.PI / 180
  return frostScreenView(Math.sin(angle), Math.cos(angle), prior)
}

test('camera-relative views stay stable near angle changes and wrap through the front', () => {
  assert.deepEqual([0, 90, 180, 270, 360].map(degree => viewAt(degree)), [0, 1, FROST_FRONT_VIEW, -1, 0])
  assert.equal(viewAt(-179), FROST_FRONT_VIEW)
  assert.equal(viewAt(130, 1), 1)
  assert.equal(viewAt(130, FROST_FRONT_VIEW), FROST_FRONT_VIEW)
  assert.equal(viewAt(23, 1), 1)
  assert.equal(viewAt(23, 0), 0)
})

test('the front view has each timed skill keyframe and both outcomes of grab', () => {
  assert.equal(FROST_FRONT_SKILLS.rows, actions.length)
  for (const [row, action] of actions.entries()) {
    const skill = FROST_RULES.skills[action]
    const totalAt = skill.duration
    const beats = Array.from({ length: totalAt }, (_, time) => frostSkillIllustrationPose(action, time))
    assert.deepEqual([...new Set(beats)].sort(), [0, 1, 2, 3])
    assert.equal(frostSkillIllustrationPose(action, totalAt), null)
    for (let column = 0; column < FROST_FRONT_SKILLS.columns; column++) {
      assert.deepEqual(frostFrontSkillTile(action, column), { column, row, mirror: false })
    }
  }
  for (let number = 0; number < FROST_FRONT_GRAB.columns * FROST_FRONT_GRAB.rows; number++) {
    const tile = frostFrontSkillTile('grab', number)
    assert.equal(tile.column + tile.row * FROST_FRONT_GRAB.columns, number)
    assert.equal(tile.mirror, false)
  }
})

test('front movement includes idle, stride and both brake frames', () => {
  const stand = frostFrontMovementTile(0, false)
  assert.deepEqual(stand, { column: 0, row: 0, mirror: false })
  assert.deepEqual([0, 83, 166, 249].map(time => frostFrontMovementTile(time, true).column), [1, 2, 3, 2])
  for (const [column, time] of [0, 60].entries()) {
    assert.deepEqual(frostFrontMovementTile(time, false, true), { column, row: FROST_FRONT_MOVEMENT.rows - 1, mirror: false })
  }
})

test('three new hidden views cover defrost, falling and landing', () => {
  const motions = [['defrost', 0], ['defrost', 300], ['defrost', 560],
    ['drop', 160], ['landing', 0], ['landing', 230]]
  const sides = [-1, 1, FROST_FRONT_VIEW]
  assert.equal(FROST_ANGULAR_HIDDEN.rows, sides.length)
  assert.equal(FROST_ANGULAR_HIDDEN.columns, motions.length)
  for (const [row, side] of sides.entries()) {
    for (const [column, [motion, time]] of motions.entries()) {
      const duration = motion === 'defrost' ? 800 : 300
      const tile = frostAngularHiddenTile(motion, time, duration, side)
      assert.deepEqual(tile, { column, row, mirror: false })
      assert.equal(Boolean(frostAngularDefrostGlove(tile)), motion === 'defrost')
    }
  }
  assert.deepEqual(frostFrontGlove('light', 2), [.2791, 1 - .2723])
  assert.deepEqual(frostFrontGlove('burst', 1), [.4637, 1 - .3363])
  assert.deepEqual(frostFrontGlove('grab', 1), [.3679, 1 - .2007])
  const { left, right } = frostFrontOpenHands(3)
  assert.ok(left[0] > right[0])
})
