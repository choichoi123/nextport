import assert from 'node:assert/strict'
import test from 'node:test'
import { createFrost, stepFrost } from '../lib/playground-frost.mjs'
import {
  createJactonSignalAudio,
  getJactonSignal,
  isJactonSignalCue,
} from '../lib/playground-frost-jacton-signal.mjs'

function roundWithRival(mode, now = 100, details = {}) {
  return {
    phase: 'active',
    now,
    ...details,
    rival: { mode, hp: 100, modeSince: 100, modeUntil: 300, ...details.rival },
  }
}

test('Jacton displays the approaching, warning, last warning and charge signals', () => {
  const warning = now => getJactonSignal(roundWithRival('tell', now), true)

  assert.deepEqual(getJactonSignal(roundWithRival('chase'), true), { level: 1, key: 'chase' })
  assert.deepEqual(warning(100), { level: 2, key: 'tell' })
  assert.equal(warning(229).level, 2)
  assert.deepEqual(warning(230), { level: 3, key: 'tellLate' })
  assert.strictEqual(warning(250), warning(270), 'the same signal remains stable during the warning')
  assert.deepEqual(getJactonSignal(roundWithRival('charge'), true), { level: 3, key: 'charge' })
})

test('a deadline of zero, an invalid tell duration or a stale clock cannot produce a final warning', () => {
  assert.equal(getJactonSignal(roundWithRival('tell', 0, { rival: { modeSince: 0, modeUntil: 100 } }), true).level, 2)
  for (const modeUntil of [0, 100, Infinity, NaN]) {
    assert.equal(getJactonSignal(roundWithRival('tell', 120, { rival: { modeUntil } }), true).level, 2)
  }
  assert.equal(getJactonSignal(roundWithRival('tell', -20), true).level, 2)
})

test('individual combat skills never use the charge lamps or their chime', () => {
  const approach = getJactonSignal(roundWithRival('chase'), true)
  for (const mode of [
    'reaperWindup','reaperThrust','reaperSlash','reaperMiss',
    'paradoxWindup','paradoxLeap','paradoxSlash','paradoxMiss',
    'mementoReach','mementoCarry','mementoSlam','mementoMiss','cutOff',
  ]) {
    const current = getJactonSignal(roundWithRival(mode, 250, { rival:{ cutOffArmorHit:{ at:249 } } }), true)
    assert.deepEqual(current, { level:0, key:'idle' }, mode)
    assert.equal(isJactonSignalCue(approach,current), false, mode)
  }
})

test('fixed practice and cancelled or completed attacks switch every signal cell off', () => {
  const idle = { level: 0, key: 'idle' }
  for (const mode of ['idle', 'recover', 'frozen', 'down', 'launch', 'held', 'ko']) {
    assert.deepEqual(getJactonSignal(roundWithRival(mode), true), idle)
  }
  assert.deepEqual(getJactonSignal(roundWithRival('charge'), false), idle)
  assert.deepEqual(getJactonSignal(roundWithRival('charge', 100, { passiveRival: true }), true), idle)
  assert.deepEqual(getJactonSignal(roundWithRival('charge', 100, { phase: 'loss' }), true), idle)
  assert.deepEqual(getJactonSignal(roundWithRival('charge', 100, { rival: { hp: 0 } }), true), idle)
})

test('one cue marks each attack even when sampling across the tell-to-charge boundary', () => {
  let state = createFrost('reaction')
  let previous = getJactonSignal(state, true)
  const signals = [previous.key]
  const cues = []

  while (state.now < 2000) {
    state = stepFrost(state, 20)
    const next = getJactonSignal(state, true)
    if (next.key !== previous.key) signals.push(next.key)
    if (isJactonSignalCue(previous, next)) cues.push(next.key)
    previous = next
  }

  assert.deepEqual(signals.slice(0, 6), ['chase', 'tell', 'tellLate', 'charge', 'idle', 'tell'])
  assert.deepEqual(cues, ['tellLate', 'tellLate'])
  const charge = getJactonSignal(roundWithRival('charge'), true)
  const tell = getJactonSignal(roundWithRival('tell'), true)
  assert.equal(isJactonSignalCue(tell, charge), true, 'a skipped late-warning sample still emits the cue')
  assert.equal(isJactonSignalCue(charge, charge), false, 'resuming the same attack does not emit it twice')
})

test('the optional cue unlocks from a gesture, plays a short quiet tap and releases its context', async () => {
  const hits = []
  const original = globalThis.AudioContext
  let audio

  class TestAudioContext {
    state = 'suspended'
    currentTime = 2
    destination = {}
    async resume() { this.state = 'running' }
    async close() { this.state = 'closed' }
    createOscillator() {
      const beat = {}
      hits.push(beat)
      return {
        frequency: { setValueAtTime() {} },
        connect: to => to,
        start: time => { beat.start = time },
        stop: time => { beat.end = time },
      }
    }
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          linearRampToValueAtTime: value => { hits.at(-1).peak = value },
          exponentialRampToValueAtTime() {},
        },
        connect() {},
      }
    }
    constructor() { audio = this }
  }

  try {
    globalThis.AudioContext = TestAudioContext
    const sound = createJactonSignalAudio()
    assert.equal(sound.play(), false)
    assert.equal(await sound.unlock(), true)
    assert.equal(sound.play(), true)
    assert.equal(hits.length, 3)
    assert.ok(hits.every(({ start, end }) => start === 2 && end - start < .13))
    assert.ok(hits.reduce((peak, beat) => peak + beat.peak, 0) < .06)
    sound.dispose()
    assert.equal(audio.state, 'closed')
    assert.equal(sound.play(), false)
    assert.equal(await sound.unlock(), false)
  } finally {
    if (original) globalThis.AudioContext = original
    else delete globalThis.AudioContext
  }
})
