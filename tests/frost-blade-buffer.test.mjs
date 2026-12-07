import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createBladeBuffer } from '../lib/frost-blade-buffer.mjs'
import { actions, beginBlade, bladeSetup } from '../lib/frost-blade-drill.mjs'
import { FROST_RULES, stepFrost } from '../lib/playground-frost.mjs'

function drill(place, first, aim) {
  const buffer = createBladeBuffer(), casts = []
  let state = beginBlade(bladeSetup(place), first, aim)
  const step = dt => (state = stepFrost(state, dt))
  const cast = (action, point) => {
    casts.push([action, state.now])
    state = beginBlade(state, action, point)
    return state
  }
  return {
    buffer, casts, get state() { return state },
    queue: (action, point) => buffer.queue(state, action, point),
    advance(dt) { buffer.advance(state, dt, step, cast) },
  }
}

test('the first valid press in the final 140 ms fires once at recovery, even across a long frame', () => {
  for (const [first, duration] of [['spike',800], ['freeze',1000]]) {
    const d = drill('near', first)
    d.advance(duration - 141)
    assert.equal(d.queue('light'), false)
    d.advance(1)
    assert.equal(d.queue(first), false) // Still cooling down at recovery.
    assert.equal(d.queue('light'), true)
    assert.equal(d.queue('grab'), false)
    for (const dt of [33, 0, 44, 62]) d.advance(dt)
    assert.deepEqual(d.casts, [])
    assert.equal(d.buffer.action, 'light')
    d.advance(47)
    assert.equal(d.state.now, duration + 46)
    assert.equal(d.state.player.modeSince, duration)
    assert.equal(d.state.cooldowns.light, duration + 800)
    assert.equal(d.buffer.action, undefined)
    d.advance(800)
    assert.deepEqual(d.casts, [['light',duration]])
  }
})

test('an attack and wheel-up in the same falling frame work in either delivery order', () => {
  for (const elapsed of [300,780]) {
    const s = stepFrost(bladeSetup('high'), elapsed, {moveZ:-1})
    assert.ok(s.player.drop || s.player.mode==='landing')
    const wheel = beginBlade(s, 'defrost')
    for (const action of actions) {
      const b = createBladeBuffer()
      const aim = {x:s.rival.x,z:s.rival.z,yaw:0}
      assert.equal(beginBlade(s, action, aim), s)
      assert.equal(b.queue(s, action, aim), false)
      assert.equal(b.action, undefined)
      const first = beginBlade(wheel, action, aim)
      aim.yaw = Math.PI
      const follow = b.afterWheel(s)
      b.clear()
      const reversed = beginBlade(wheel, follow.action, follow.point)
      assert.deepEqual(reversed, first)
      assert.equal(reversed.player.mode, action)
      assert.equal(reversed.player.modeSince, elapsed)
      if (action==='ultimate') {
        assert.equal(reversed.player.airCast, elapsed===300)
        assert.equal(stepFrost(reversed, 299).rival.hp, 1800)
        assert.equal(stepFrost(reversed, 300).rival.hp, 1430)
      }
    }
  }
})

test('an unassisted fall, expired input, hurt or cooldown never grants an aerial cast', () => {
  const b = createBladeBuffer(), s = stepFrost(bladeSetup('high'), 300, {moveZ:-1})
  b.queue(s,'ultimate')
  b.advance(s,80,dt=>stepFrost(s,dt),()=>assert.fail('no wheel'))
  assert.equal(b.afterWheel(s), null)
  b.queue(s,'light')
  assert.equal(b.afterWheel(stepFrost(s,1)), null)
  b.clear()
  assert.equal(b.afterWheel(s), null)
  for (const blocked of [
    {...s,cooldowns:{...s.cooldowns,burst:s.now+1}},
    {...s,player:{...s.player,mode:'hurt'}},
  ]) {
    b.queue(blocked,'burst')
    assert.equal(b.afterWheel(blocked), null)
  }
})

test('a wheel tick arriving just before a ledge slide recovers is applied at 800 ms', () => {
  const d = drill('center','slide',FROST_RULES.platform)
  d.advance(659)
  assert.equal(d.queue('defrost'), false)
  d.advance(1)
  assert.equal(d.state.player.y, FROST_RULES.platform.height)
  assert.equal(d.queue('defrost'), true)
  assert.equal(d.queue('defrost'), false)
  assert.equal(d.buffer.action, undefined) // hidden utility
  d.advance(139)
  assert.equal(d.state.player.mode, 'slide')
  d.advance(80)
  assert.deepEqual(d.casts,[['defrost',800]])
  const falling = stepFrost(d.state,400,{moveZ:-1})
  assert.ok(falling.player.drop.defrost)
  assert.ok(beginBlade(falling,'ultimate').player.airCast)
  const floor = drill('run','slide')
  floor.advance(720)
  assert.equal(floor.queue('defrost'), false)
})

test('buffering a fighter-targeted slide retains the clicked position without tracking a moving rival',()=>{
  const d=drill('near','light')
  d.advance(660)
  const r=d.state.rival, clickedZ=r.z
  const point={x:r.x,z:clickedZ,yaw:0,target:'rival'}
  assert.equal(d.queue('slide',point),true)
  point.z-=2
  delete point.target
  d.advance(140)
  assert.equal(d.state.player.mode,'slide')
  assert.notEqual(d.state.rival.z,clickedZ)
  assert.equal(d.state.slidePath.targetZ,clickedZ)
})

test('late airborne wheel plus attack keeps the cast lock until the exact recovery boundary', () => {
  const d = drill('high','light')
  d.advance(740)
  assert.ok(d.state.player.drop)
  assert.equal(d.queue('defrost'), true)
  assert.equal(d.queue('burst'), true)
  assert.equal(d.queue('grab'), false)
  d.advance(80)
  assert.deepEqual(d.casts,[['defrost',800],['burst',800]])
  assert.equal(d.state.player.mode,'burst')
  assert.equal(d.state.player.attackBonus,10)
  assert.equal(d.state.player.drop.defrost,true)
})

test('reverse-order aerial recovery needs a wheel in the same frame and keeps the original aim',()=>{
  for (const gap of [0,1]) {
    const d=drill('high','light')
    d.advance(740)
    assert.ok(d.state.player.drop)
    assert.equal(d.queue('burst',{yaw:1}),false)
    if(gap)d.advance(gap)
    assert.equal(d.queue('defrost'),true)
    d.advance(60-gap)
    assert.equal(d.state.player.mode,gap?'defrost':'burst')
    if(!gap)assert.equal(d.state.player.yaw,1)
  }
})

test('an attack becoming ready exactly at recovery qualifies, but one millisecond later does not', () => {
  const d = drill('near', 'light')
  d.advance(799)
  const late = {...d.state, cooldowns:{...d.state.cooldowns, light:801}}
  assert.equal(d.buffer.accepts(late, 'light'), false)
  assert.equal(d.queue('light'), true)
  d.advance(1)
  assert.deepEqual(d.casts, [['light',800]])
})

test('an aimed Iceberg retains the selected ground point', () => {
  const d = drill('near', 'freeze')
  d.advance(900)
  const point = {x:1.8,z:-1.2}
  assert.equal(d.queue('spike', point), true)
  point.x = -3
  d.advance(100)
  assert.equal(d.state.player.mode, 'spike')
  assert.ok(Math.hypot(d.state.player.targetX-1.8, d.state.player.targetZ+1.2)<1e-6)
})

test('a buffered blade or revolver keeps the click heading even after further view input', () => {
  for (const action of ['light','burst']) {
    const d = drill('near', 'freeze')
    d.advance(900)
    const aim = {yaw:Math.PI}
    assert.equal(d.queue(action,aim),true)
    aim.yaw = 0
    assert.equal(d.queue(action,aim),false)
    d.advance(100)
    assert.equal(d.state.player.yaw,Math.PI)
    const impact = stepFrost(d.state,d.state.player.skill.windup,{yaw:0})
    assert.equal(impact.lastPlayerEvent.type,'miss')
    assert.equal(impact.player.yaw,Math.PI)
  }
})

test('clearing the queue or leaving the casting state discards the follow-up', () => {
  const d = drill('near', 'light')
  d.advance(680)
  assert.equal(d.queue('grab'), true)
  d.buffer.clear()
  d.advance(121)
  assert.deepEqual(d.casts, [])
  assert.equal(d.state.player.mode, 'ready')
  const ride = drill('run', 'slide')
  ride.advance(710)
  assert.equal(ride.queue('grab'), true)
  const cut = beginBlade(ride.state, 'light')
  assert.equal(cut.player.mode, 'slideCut')
  ride.buffer.advance(cut, 130, dt => stepFrost(cut, dt), () => assert.fail('stale grab'))
  assert.equal(ride.buffer.action, undefined)
})

test('Defrost and a moving slide keep immediate interrupts, while wall-slide recovery can queue a sword', () => {
  for (const [first, next] of [['defrost','light'], ['slide','slideCut']]) {
    const d = drill('run', first)
    d.advance(700)
    assert.equal(d.queue('light'), false)
    const cast = beginBlade(d.state, 'light')
    assert.equal(cast.player.mode, next)
    assert.equal(cast.player.modeSince, 700)
  }
  const d = drill('wall', 'slide')
  d.advance(700)
  assert.equal(d.queue('light'), true)
  d.advance(100)
  assert.equal(d.state.player.mode, 'light')
})

test('a sword that ends mid-fall cannot queue a skill, but Defrost still unlocks an aerial cast', () => {
  const d = drill('high', 'light')
  d.advance(660)
  assert.ok(d.state.player.drop)
  assert.equal(d.queue('spike'), false)
  d.advance(140)
  assert.equal(beginBlade(d.state, 'spike'), d.state)
  const free = beginBlade(d.state, 'defrost')
  assert.ok(free.player.drop.defrost)
  assert.equal(beginBlade(free, 'spike').player.mode, 'spike')

  // Stepping off earlier leaves enough time to land during the sword.
  const edge = stepFrost(bladeSetup('high'), 98, {moveZ:-1})
  const early = stepFrost(beginBlade(edge, 'light'), 660)
  assert.ok(early.player.drop)
  assert.equal(createBladeBuffer().accepts(early, 'spike'), true)
  assert.equal(beginBlade(stepFrost(early,140), 'spike').player.mode, 'spike')
})

test('walking off the edge after queuing during the ultimate rechecks the cast at recovery', () => {
  const d = drill('high', 'ultimate')
  d.advance(660)
  assert.equal(d.queue('light'), true)
  const step = dt => stepFrost(d.state,dt,{moveZ:-1})
  assert.ok(step(140).player.drop)
  d.buffer.advance(d.state,140,step,()=>assert.fail('cannot attack during an unassisted fall'))
  assert.equal(d.buffer.action, undefined)
})

test('on level ground and at a wall, early sword and grab preserve the airborne combo and both grab checks', () => {
  for (const place of ['near','wall']) {
    const d = drill(place, 'spike')
    d.advance(660)
    assert.equal(d.queue('light'), true)
    d.advance(154)
    d.advance(785)
    assert.equal(d.queue('grab'), true) // 799 ms into the sword.
    d.advance(95)
    assert.deepEqual(d.casts, [['light',800],['grab',1600]])
    assert.ok(!d.state.grab)
    d.advance(1)
    assert.equal(d.state.grab.caughtAt, 1695)
    d.advance(504)
    assert.equal(d.state.rival.hp, 1800-40-26)
    d.advance(1)
    assert.equal(d.state.rival.hp, 1800-40-26-48)
  }
})
