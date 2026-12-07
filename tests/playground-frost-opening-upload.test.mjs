import assert from 'node:assert/strict'
import test from 'node:test'
import { createFrostCombatUploadGuard, createFrostOpeningUploadGate, isLargeFrostAtlas } from '../lib/playground-frost-opening-upload.mjs'

test('allows preparation uploads and bounds the initial wait for input', () => {
  const gate = createFrostOpeningUploadGate()
  assert.equal(gate.canSubmit(0), true)

  gate.start(100)
  gate.observe(200, false)
  assert.equal(gate.canSubmit(449), false)
  assert.equal(gate.canSubmit(450), true)
})

test('waits for the first motion even if it starts after the idle grace', () => {
  const gate = createFrostOpeningUploadGate()
  gate.start(0)
  assert.equal(gate.canSubmit(500), true)

  gate.observe(510, true)
  assert.equal(gate.canSubmit(5100), false)
  gate.observe(5200, false)
  gate.observe(5250, false)
  assert.equal(gate.canSubmit(5299), false)
  assert.equal(gate.canSubmit(5300), true)

  gate.observe(5310, true)
  assert.equal(gate.canSubmit(5310), true)
})

test('protects chains of opening motions until there is a neutral gap', () => {
  const gate = createFrostOpeningUploadGate()
  gate.start(0)
  gate.observe(50, true)
  assert.equal(gate.canSubmit(700), false)

  gate.observe(850, false)
  gate.observe(949, true)
  assert.equal(gate.canSubmit(950), false)
  gate.observe(1749, false)
  assert.equal(gate.canSubmit(1848), false)

  gate.observe(1849, true)
  assert.equal(gate.canSubmit(1849), true)
})

test('can reset and restart for a fresh entry', () => {
  const gate = createFrostOpeningUploadGate()
  gate.start(0)
  gate.observe(100, true)
  gate.reset()
  gate.observe(120, true)
  assert.equal(gate.canSubmit(120), true)

  gate.start(200)
  assert.equal(gate.canSubmit(549), false)
  assert.equal(gate.canSubmit(550), true)
})

test('resumes after each motion and gives a new action priority over waiting uploads', () => {
  const guard = createFrostCombatUploadGuard()
  assert.equal(guard.canSubmit(0), true)
  guard.observe(80, true)
  guard.observe(180, false)
  assert.equal(guard.canSubmit(219), false)
  assert.equal(guard.canSubmit(220), true)

  guard.observe(240, true)
  guard.observe(330, true)
  assert.equal(guard.canSubmit(370), false)
  assert.equal(guard.canSubmit(470), true)
  guard.observe(480, true)
  guard.reset()
  assert.equal(guard.canSubmit(480), true)
})

test('measures large atlases by decoded RGBA size including every tile', () => {
  const boundary = {columns: 4, rows: 2, tileWidth: 512, tileHeight: 512}
  assert.equal(isLargeFrostAtlas(boundary), true)
  assert.equal(isLargeFrostAtlas({...boundary, tileHeight: 511}), false)
  assert.equal(isLargeFrostAtlas({...boundary, rows: 3}), true)
  assert.equal(isLargeFrostAtlas({columns: 4, rows: 4, tileWidth: 480, tileHeight: 528}), true)
  assert.equal(isLargeFrostAtlas(null), false)
})
