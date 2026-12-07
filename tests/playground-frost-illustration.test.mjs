import assert from 'node:assert/strict'
import test from 'node:test'
import {
  FROST_AIRBORNE_REACTION_ILLUSTRATION,
  FROST_DEFEAT_DISPLAY_DURATION,
  frostAirborneReactionTile,
  frostDefeatElevation,
  frostDefeatPose,
  frostReactionIllustrationTile,
} from '../lib/playground-frost-illustration.mjs'

test('each reaction uses the authored cell for its attack bearing', () => {
  const modes = ['hurt', 'knockback', 'down', 'ko']
  const bearings = [0, -Math.PI / 2, Math.PI / 2, Math.PI]
  for (const [column, mode] of modes.entries()) {
    for (const [row, bearing] of bearings.entries()) {
      assert.deepEqual(frostReactionIllustrationTile(mode, bearing), { column, row, mirror: false })
    }
  }
  assert.equal(frostReactionIllustrationTile('ready', 0), null)
  assert.equal(frostReactionIllustrationTile('down', Math.PI * 1.5).row, 1)
  assert.equal(frostReactionIllustrationTile('down', -Math.PI * 1.5).row, 2)
})

test('lift, apex, fall, and contact select the matching cell in each camera row', () => {
  const motion = { mode:'launch', modeSince:1000, launchApexAt:1450, modeUntil:1900 }
  const contact = { mode:'down', modeSince:1900, downFromLaunch:true }
  for (let row=0;row<FROST_AIRBORNE_REACTION_ILLUSTRATION.rows;row++) {
    for (const [time,column] of [[1000,0],[1323,0],[1324,1],[1450,1],[1530,1],[1531,2],[1899,2]]) {
      assert.deepEqual(frostAirborneReactionTile(motion,time,row),{column,row,mirror:false})
    }
    for (const time of [1900,2009]) assert.deepEqual(frostAirborneReactionTile(contact,time,row),{column:3,row,mirror:false})
    assert.equal(frostAirborneReactionTile(contact,2010,row),null)
    assert.equal(frostAirborneReactionTile({...contact,downFromLaunch:false},1900,row),null)
    assert.equal(frostAirborneReactionTile({...contact,mode:'ko'},1900,row),null)
  }
})

test('falling artwork follows the actual apex and predicted contact on a lower floor', () => {
  const motion = { mode:'launch', modeSince:1000, launchApexAt:1450, modeUntil:2230 }
  assert.equal(frostAirborneReactionTile(motion,1580,0).column,1)
  assert.equal(frostAirborneReactionTile(motion,1610,0).column,2)
  assert.equal(frostAirborneReactionTile(motion,2229,0).column,2)
})

test('reaction views stay steady near camera boundaries and still follow deliberate rotation', () => {
  const bearing = degrees => degrees * Math.PI / 180
  const view = (degrees, row) => frostReactionIllustrationTile('down', bearing(degrees), row).row
  for (const [near, row, next, nextRow] of [[44, 0, 54, 2], [46, 2, 35, 0], [-45, 0, -54, 1], [136, 2, 147, 3]]) {
    assert.equal(view(near - .8, row), row)
    assert.equal(view(near + .8, row), row)
    assert.equal(view(next, row), nextRow)
  }
  assert.equal(view(-179, 3), 3)
  assert.equal(view(47), 2)
})

test('defeat advances through recoil and a fall before holding the KO pose', () => {
  const beats = [0, 65, 220, 390, FROST_DEFEAT_DISPLAY_DURATION]
  assert.deepEqual(beats.map(elapsed => frostDefeatPose(elapsed, false)), ['hurt', 'knockback', 'down', 'ko', 'ko'])
  assert.ok(beats.every(elapsed => frostDefeatPose(elapsed, true) === 'ko'))
})

test('airborne defeat lands visually before the settled pose without changing the fighter', () => {
  const fighter = Object.freeze({ mode:'ko', y:2, groundY:.5 })
  assert.equal(frostDefeatElevation(fighter, 0), 2)
  assert.equal(frostDefeatElevation(fighter, 195), 1.625)
  assert.equal(frostDefeatElevation(fighter, 390), .5)
  assert.equal(frostDefeatElevation(fighter, Infinity), .5)
  assert.equal(frostDefeatElevation(fighter, 0, true), .5)
  assert.equal(frostDefeatElevation({ ...fighter, mode:'down' }, 390), 2)
  assert.equal(fighter.y, 2)
})
