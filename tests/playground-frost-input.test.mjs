import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createFrostInput,
  flushFrostPointer,
  pressFrostPointer,
  releaseFrostPointer,
  rotateFrostMovement,
} from '../lib/playground-frost-input.mjs'

test('a single press casts at its original aim after the chord window', () => {
  const input = createFrostInput()
  const aim = { x: 2, z: -1, yaw: .5 }
  assert.equal(pressFrostPointer(input, 0, { now: 10, aim }), null)
  assert.equal(pressFrostPointer(input, 0, { now: 12 }), null)
  releaseFrostPointer(input, 0)
  aim.x = 5
  aim.yaw = Math.PI
  assert.equal(flushFrostPointer(input, 119), null)
  assert.deepEqual(flushFrostPointer(input, 120), { action: 'light', aim: { x: 2, z: -1, yaw: .5 } })
  assert.equal(flushFrostPointer(input, 121), null)
})

test('either press order forms one freeze and requires both buttons to be released', () => {
  for (const [first, second] of [[0, 2], [2, 0]]) {
    const input = createFrostInput()
    const aim = { x: -1, z: 3 }
    assert.equal(pressFrostPointer(input, first, { now: 0 }), null)
    assert.deepEqual(pressFrostPointer(input, second, { now: 55, aim }), { action: 'freeze', aim })
    releaseFrostPointer(input, first)
    assert.equal(pressFrostPointer(input, first, { now: 60 }), null)
    assert.equal(flushFrostPointer(input, 300), null)
    releaseFrostPointer(input, first)
    releaseFrostPointer(input, second)
    assert.equal(pressFrostPointer(input, first, { now: 310 }), null)
    assert.deepEqual(pressFrostPointer(input, second, { now: 320, aim }), { action: 'freeze', aim })
  }
})

test('training cancels a held left sword only from 40 ms up to but excluding 110 ms', () => {
  const swordAim = { yaw: .2 }, dryAim = { yaw: .6 }
  for (const elapsed of [0, 39.99, 40, 70, 109.99, 110, 111]) {
    const input = createFrostInput()
    pressFrostPointer(input, 0, { now: 500, aim: swordAim, allowCancelDry: true })
    const command = pressFrostPointer(input, 2, { now: 500 + elapsed, aim: dryAim, allowCancelDry: true })
    if (elapsed < 40) {
      assert.deepEqual(command, { action: 'freeze', aim: dryAim })
    } else if (elapsed < 110) {
      assert.equal(command.action, 'cancelDry')
      assert.equal(command.aim.yaw, swordAim.yaw)
      assert.ok(Math.abs(command.aim.cancelLeadMs - elapsed) < 1e-8)
      assert.deepEqual(command.freezeAim, dryAim)
      releaseFrostPointer(input, 2, { resolveSingle: true })
      assert.equal(pressFrostPointer(input, 2, { now: 610, allowCancelDry: true }), null)
    } else {
      assert.deepEqual(command, { action: 'light', aim: swordAim })
      assert.deepEqual(flushFrostPointer(input, 800), { action: 'burst', aim: dryAim })
    }
    assert.equal(flushFrostPointer(input, 1000), null)
  }
})

test('held-right chords, a released sword and a slide cut keep their original training inputs', () => {
  const aim = { yaw: 1 }
  const press = (input, button, now, options = {}) =>
    pressFrostPointer(input, button, { now, aim, allowCancelDry: true, ...options })
  const reverse = createFrostInput()
  press(reverse, 2, 0)
  assert.deepEqual(press(reverse, 0, 109), { action: 'freeze', aim })
  const released = createFrostInput()
  press(released, 0, 0)
  releaseFrostPointer(released, 0, { resolveSingle: true })
  assert.deepEqual(press(released, 2, 60), { action: 'light', aim })
  assert.deepEqual(flushFrostPointer(released, 170), { action: 'burst', aim })
  const slide = createFrostInput()
  assert.deepEqual(press(slide, 0, 0, { immediateLight: true }), { action: 'light', aim })
  assert.equal(press(slide, 2, 70), null)
  assert.equal(flushFrostPointer(slide, 200), null)
})

test('a Defrost follow-up resolves a released single click without losing held mouse chords', () => {
  const aim = { x:2,z:-1,yaw:.5 }
  for(const [button,action] of [[0,'light'],[2,'burst']]) {
    const input=createFrostInput()
    assert.equal(pressFrostPointer(input,button,{now:0,aim}),null)
    assert.equal(flushFrostPointer(input,15),null)
    releaseFrostPointer(input,button,{resolveSingle:true})
    assert.deepEqual(flushFrostPointer(input,16),{action,aim})
    assert.equal(flushFrostPointer(input,110),null)
  }

  const held=createFrostInput()
  assert.equal(pressFrostPointer(held,0,{now:0}),null)
  assert.deepEqual(pressFrostPointer(held,2,{now:45,aim}),{action:'freeze',aim})
  releaseFrostPointer(held,0,{resolveSingle:true})
  releaseFrostPointer(held,2,{resolveSingle:true})
  assert.equal(flushFrostPointer(held,110),null)
})

test('separated presses and missed frames retain independent single commands in order', () => {
  const aim = { x: 2, z: 1 }
  const laterAim = { x: 3, z: 2 }
  const input = createFrostInput()
  pressFrostPointer(input, 0, { now: 0, aim })
  assert.deepEqual(pressFrostPointer(input, 2, { now: 110, aim: laterAim }), { action: 'light', aim })
  assert.deepEqual(flushFrostPointer(input, 220), { action: 'burst', aim: laterAim })

  const rapidTaps = createFrostInput()
  pressFrostPointer(rapidTaps, 0, { now: 0, aim })
  releaseFrostPointer(rapidTaps, 0)
  assert.deepEqual(pressFrostPointer(rapidTaps, 2, { now: 40, aim: laterAim }), { action: 'light', aim })
  assert.deepEqual(flushFrostPointer(rapidTaps, 150), { action: 'burst', aim: laterAim })
  assert.equal(flushFrostPointer(createFrostInput(), 200), null)
})

test('Shift+left casts a spike immediately and takes precedence over an open chord', () => {
  const aim = { x: 4, z: -2 }
  const input = createFrostInput()
  assert.equal(pressFrostPointer(input, 1, { now: 0, aim }), null)
  assert.equal(pressFrostPointer(input, 2, { now: 0 }), null)
  assert.deepEqual(pressFrostPointer(input, 0, { shift: true, now: 45, aim }), { action: 'spike', aim })
  assert.equal(flushFrostPointer(input, 200), null)

  const expired = createFrostInput()
  pressFrostPointer(expired, 2, { now: 0, aim })
  assert.deepEqual(pressFrostPointer(expired, 0, { shift: true, now: 115, aim }), { action: 'burst', aim })
  assert.deepEqual(flushFrostPointer(expired, 115), { action: 'spike', aim })
  assert.equal(flushFrostPointer(expired, 115), null)
})

test('a sliding left click immediately replaces a pending chord without repeating', () => {
  const aim = { x:1,z:-4,yaw:.4 }
  const input = createFrostInput()
  assert.equal(pressFrostPointer(input, 2, { now:0 }),null)
  assert.deepEqual(pressFrostPointer(input, 0, { now:30,aim,immediateLight:true }),{ action:'light',aim })
  assert.equal(pressFrostPointer(input, 0, { now:40,immediateLight:true }),null)
  assert.equal(flushFrostPointer(input, 300),null)
  releaseFrostPointer(input, 0)
  releaseFrostPointer(input, 2)
  assert.equal(pressFrostPointer(input, 0, { now:310,aim }),null)
  assert.deepEqual(flushFrostPointer(input, 420),{ action:'light',aim })
})

test('keyboard movement follows facing and limits diagonal speed', () => {
  assert.deepEqual(rotateFrostMovement(0, 1, 0), { moveX: 0, moveZ: -1 })
  assert.deepEqual(rotateFrostMovement(1, 0, 0), { moveX: 1, moveZ: 0 })
  const east = rotateFrostMovement(0, 1, Math.PI / 2)
  assert.equal(east.moveX, 1)
  assert.ok(Math.abs(east.moveZ) < 1e-12)
  const diagonal = rotateFrostMovement(1, -1, Math.PI / 3)
  assert.ok(Math.abs(Math.hypot(diagonal.moveX, diagonal.moveZ) - 1) < 1e-12)
  assert.deepEqual(rotateFrostMovement(0, 0, 0), { moveX: 0, moveZ: 0 })
})
