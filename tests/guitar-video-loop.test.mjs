import assert from 'node:assert/strict'
import test from 'node:test'
import { createVideoLoop, formatVideoTime, readVideoTime, videoLoopRange } from '../lib/guitar-video-loop.mjs'

test('practice times accept seconds and minute:seconds and prevent invalid ranges', () => {
  assert.equal(readVideoTime('1:05.25'), 65.25)
  assert.equal(readVideoTime('22'), 22)
  assert.equal(formatVideoTime(59.99), '1:00')
  assert.equal(formatVideoTime(22.53), '0:22.5')
  for (const bad of ['-1', '0:60', '1:', '1.2.3', '', 'Infinity', '0:']) assert.equal(readVideoTime(bad), null)
  assert.deepEqual(videoLoopRange('22', '0:24.5', 81), { start: 22, end: 24.5 })
  assert.deepEqual(videoLoopRange('22', '22.49', 81), { error: 'range' })
  assert.deepEqual(videoLoopRange('8', '83', 81), { error: 'pastEnd' })
})

test('A/B repeats during playback and at the video end; pause and cleanup do not restart', () => {
  let now = 0
  let currentTime = 0
  const calls = []
  const loop = createVideoLoop({
    getCurrentTime: () => currentTime,
    seekTo: (seconds, allowSeekAhead) => calls.push([seconds, allowSeekAhead]),
    playVideo: () => calls.push('play'),
  }, () => now)
  loop.start({ start: 22, end: 26 })
  assert.deepEqual(calls, [[22, true], 'play'])
  now = 500
  currentTime = 25.9
  loop.tick(1)
  currentTime = 26.1
  loop.tick(2)
  loop.tick(3)
  assert.equal(calls.length, 2)
  loop.tick(1)
  loop.tick(0)
  assert.equal(calls.length, 4)
  now = 4000
  loop.tick(0)
  assert.deepEqual(calls.slice(4), [[22, true], 'play'])
  loop.clear()
  now = 5000
  loop.tick(0)
  assert.equal(calls.length, 6)
})
