import test from 'node:test'
import assert from 'node:assert/strict'
import { createFrost, FROST_RULES, resetFrostPracticeResources, stepFrost } from '../lib/playground-frost.mjs'
import { createFrostVoice, getFrostJactonVoice, getFrostSkillVoice } from '../lib/playground-frost-voice.mjs'

const practice = () => createFrost('charge', { passiveRival:true })
const { skills } = FROST_RULES

test('windup voices play on accepted casts only', () => {
  for (const action of ['light', 'freeze', 'spike', 'ultimate']) {
    const ready = practice()
    const casting = stepFrost(ready, 16, { action })
    assert.equal(getFrostSkillVoice(ready, casting), action)
    assert.equal(getFrostSkillVoice(casting, stepFrost(casting, 16, { action })), null)
    assert.equal(getFrostSkillVoice(casting, stepFrost(casting, skills[action].windup)), null)
  }
})

test('burst speaks once at the first shot, including a shot that misses', () => {
  for (const aim of [{}, { aimX:10, aimZ:0 }]) {
    const ready = practice()
    const casting = stepFrost(ready, 0, { action:'burst', ...aim })
    assert.equal(getFrostSkillVoice(ready, casting), null)
    const firstShot = stepFrost(casting, skills.burst.windup)
    assert.equal(getFrostSkillVoice(casting, firstShot), 'burst')
    assert.equal(getFrostSkillVoice(firstShot, stepFrost(firstShot, skills.burst.packetInterval * 2)), null)
  }
})

test('slide voice starts with travel and does not repeat on slide cut', () => {
  const ready = practice()
  const windup = stepFrost(ready, skills.slide.windup, { action:'slide' })
  assert.equal(getFrostSkillVoice(ready, windup), null)
  const travelling = stepFrost(windup, 16)
  assert.equal(getFrostSkillVoice(windup, travelling), 'slide')
  assert.equal(getFrostSkillVoice(travelling, stepFrost(travelling, 16)), null)
  const cutting = stepFrost(travelling, 16, { action:'light' })
  assert.equal(cutting.player.mode, 'slideCut')
  assert.equal(getFrostSkillVoice(travelling, cutting), null)
})

test('hammer voice waits for the actual impact and excludes a missed grab', () => {
  const ready = practice()
  const missed = stepFrost(ready, skills.grab.impact, { action:'grab' })
  assert.equal(missed.lastPlayerEvent.type, 'miss')
  assert.equal(getFrostSkillVoice(ready, missed), null)

  const close = { ...ready, rival:{ ...ready.rival, z:ready.player.z - .8 } }
  const held = stepFrost(close, skills.grab.impact - 1, { action:'grab' })
  assert.equal(held.lastPlayerEvent.type, 'grabHold')
  assert.equal(getFrostSkillVoice(close, held), null)
  const struck = stepFrost(held, 1)
  assert.equal(struck.lastPlayerEvent.type, 'grabImpact')
  assert.equal(getFrostSkillVoice(held, struck), 'grab')
  assert.equal(getFrostSkillVoice(struck, stepFrost(struck, 16)), null)

  const weak = { ...close, rival:{ ...close.rival, hp:skills.grab.damage } }
  const lethal = stepFrost(weak, skills.grab.impact, { action:'grab' })
  assert.equal(getFrostSkillVoice(weak, lethal), 'grab')
  const won = stepFrost(lethal, skills.grab.duration - skills.grab.impact)
  assert.equal(won.phase, 'win')
})

test('player impacts are reported once at contact, including all shards and slide contact', () => {
  const ready = practice()
  const aim = { aimX:ready.rival.x, aimZ:ready.rival.z }
  for (const action of ['light', 'freeze', 'spike', 'ultimate']) {
    const windup = stepFrost(ready, skills[action].windup - 1, { action, ...aim })
    assert.equal(windup.playerImpacts, null, action)
    const contact = stepFrost(windup, 1)
    assert.deepEqual(contact.playerImpacts, [contact.lastPlayerEvent], action)
    assert.equal(contact.playerImpacts[0].action, action)
    assert.equal(stepFrost(contact, 16).playerImpacts, null)
  }

  const burst = stepFrost(ready, skills.burst.windup + skills.burst.packetInterval * 2, { action:'burst', ...aim })
  assert.deepEqual(burst.playerImpacts.map(({ at, hitIndex })=>[at, hitIndex]), [1,2,3].map(index=>
    [skills.burst.windup + (index - 1) * skills.burst.packetInterval, index]))
  assert.equal(stepFrost(resetFrostPracticeResources(burst), 1).playerImpacts, null)

  const slideStart = stepFrost(ready, 0, { action:'slide', ...aim })
  assert.equal(slideStart.lastPlayerEvent.type, 'slide')
  assert.equal(slideStart.playerImpacts, null)
  const finishedSlide = stepFrost(slideStart, skills.slide.duration)
  assert.deepEqual(finishedSlide.playerImpacts.map(({ action, damage })=>[action, damage]), [['slide', skills.slide.damage]])

  const cutoff = { ...ready, rival:{ ...ready.rival, z:1.6 } }
  const gliding = stepFrost(cutoff, 240, { action:'slide', aimX:0, aimZ:1.6 })
  const slice = stepFrost(gliding, 440, { action:'light', actionYaw:0 })
  assert.deepEqual(slice.playerImpacts.map(({ action })=>action), ['slideCut'])

  const missed = stepFrost(ready, skills.grab.impact, { action:'grab' })
  assert.equal(missed.lastPlayerEvent.type, 'miss')
  assert.equal(missed.playerImpacts, null)
  const close = { ...ready, rival:{ ...ready.rival, z:ready.player.z - .8, hp:1 } }
  const hold = stepFrost(close, skills.grab.impact - 1, { action:'grab' })
  assert.equal(hold.playerImpacts, null)
  const finish = stepFrost(hold, skills.grab.duration)
  assert.equal(finish.phase, 'win')
  assert.deepEqual(finish.playerImpacts.map(({ type })=>type), ['grabImpact'])
})

test('Jacton reports only confirmed damage, including every cut and the lethal hit', () => {
  for (const [drill, expected] of [
    ['reaper', [['thrust', 0, 36], ['slash', 1, 28], ['slash', 2, 28], ['slash', 3, 50]]],
    ['paradox', [['slam', 0, 44], ['slash', 1, 28], ['slash', 2, 28], ['slash', 3, 50]]],
    ['memento', [['slam', 0, 48]]],
  ]) {
    const ready = createFrost(drill, { rivalKind:'jacton' })
    const result = stepFrost(ready, 1900)
    assert.deepEqual(result.jactonImpacts.map(({ stage,strike,damage })=>[stage,strike,damage]), expected, drill)
    assert.equal(stepFrost(result, 1).jactonImpacts, null)
  }

  const grab = stepFrost(createFrost('memento', { rivalKind:'jacton' }), 1500)
  assert.equal(grab.lastRivalEvent.stage, 'catch')
  assert.equal(grab.jactonImpacts, null)

  const reaper = createFrost('reaper', { rivalKind:'jacton' })
  const whiff = stepFrost(stepFrost(reaper, 160), FROST_RULES.reaper.impact, { moveX:1 })
  assert.equal(whiff.lastRivalEvent.type, 'rivalMiss')
  assert.equal(whiff.jactonImpacts, null)
  const armor = stepFrost(whiff, skills.burst.windup, { action:'burst' })
  assert.equal(armor.lastRivalEvent.type, 'rivalDodge')
  assert.equal(armor.jactonImpacts, null)
  assert.deepEqual(armor.playerImpacts.map(({ armored })=>armored), [true])

  const loss = stepFrost({ ...reaper, player:{ ...reaper.player, hp:1 } }, 900)
  assert.equal(loss.phase, 'loss')
  assert.deepEqual(loss.jactonImpacts.map(({ stage })=>stage), ['thrust'])

  const charge = stepFrost(createFrost('charge', { rivalKind:'jacton' }), 1200)
  assert.deepEqual(charge.jactonImpacts.map(({ action })=>action), ['charge'])
  assert.equal(stepFrost(createFrost('charge'), 1200).jactonImpacts, null)
})

test('Jacton cues follow the initial thrust and slams without repeating on follow-up hits', () => {
  for (const [drill, jactonPattern, cue, mode, dodge] of [
    ['reaper', undefined, 'reaper', 'reaperThrust', false],
    ['reaper', undefined, 'reaper', 'reaperThrust', true],
    ['paradox', 'stationaryReaper', 'reaper', 'reaperThrust', false],
    ['paradox', undefined, 'paradox', 'paradoxSlash', false],
    ['memento', undefined, 'memento', 'mementoSlam', false],
  ]) {
    let state = createFrost(drill, { rivalKind:'jacton', jactonPattern })
    const cues = []
    for (let t = 0; t < 1900; t += 16) {
      const moveX = dodge && state.rival.mode.startsWith('reaper') ? 1 : 0
      const next = stepFrost(state, 16, { moveX })
      const voice = getFrostJactonVoice(state, next)
      if (voice) cues.push([voice, next.rival.mode])
      state = next
    }
    assert.deepEqual(cues, [[cue, mode]], `${drill} ${jactonPattern ?? ''} ${dodge}`)
    if (dodge) assert.equal(state.lastRivalEvent.type, 'rivalMiss')
  }

  for (const [drill, windupMode, cue] of [
    ['paradox', 'paradoxLeap', 'paradox'],
    ['memento', 'mementoReach', null],
  ]) {
    let state = createFrost(drill, { rivalKind:'jacton' })
    for (let t = 0; t < 1900 && state.rival.mode !== windupMode; t += 16) state = stepFrost(state, 16)
    assert.equal(state.rival.mode, windupMode)
    const moved = { ...state, player:{ ...state.player, x:8 } }
    const miss = stepFrost(moved, moved.rival.modeUntil - moved.now)
    assert.equal(miss.lastRivalEvent.type, 'rivalMiss')
    assert.equal(getFrostJactonVoice(moved, miss), cue)
    assert.equal(getFrostJactonVoice(miss, stepFrost(miss, 16)), null)
  }

  const full = createFrost('memento', { rivalKind:'jacton' })
  const aboutToFall = { ...full, player:{ ...full.player, hp:1 } }
  const lost = stepFrost(aboutToFall, 1900)
  assert.equal(lost.phase, 'loss')
  assert.equal(getFrostJactonVoice(aboutToFall, lost), 'memento')
  assert.equal(getFrostJactonVoice(lost, lost), null)
})

test('caches and schedules Louise and Jacton hits independently of voices', async t => {
  const requests = []
  const playback = []
  class AudioContext {
    state = 'suspended'
    currentTime = 1
    async resume() {
      this.state = 'running'
    }
    async decodeAudioData(bytes) {
      return { filename:new TextDecoder().decode(bytes) }
    }
    createBufferSource() {
      return {
        connect() {},
        disconnect() {},
        start(at) {
          const event = ['start', this.buffer.filename]
          if (at !== undefined) event.push(Math.round(at * 1000) / 1000)
          playback.push(event)
        },
        stop() { playback.push(['stop', this.buffer.filename]) },
      }
    }
    createGain() { return { gain:{ value:1 }, connect() {}, disconnect() {} } }
    async close() {
      this.state = 'closed'
    }
  }
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext')
  Object.defineProperty(globalThis, 'AudioContext', { value:AudioContext, configurable:true })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'AudioContext', descriptor)
    else delete globalThis.AudioContext
  })
  t.mock.method(globalThis, 'fetch', async url => {
    const filename = url.split('/').at(-1)
    requests.push(filename)
    return { ok:true, arrayBuffer:async () => new TextEncoder().encode(filename).buffer }
  })
  const voice = createFrostVoice()
  const intro = await voice.prepare(true)
  assert.equal(requests.length, 11)
  await voice.prepare()
  assert.equal(requests.length, 11)
  assert.equal(voice.play(intro), true)
  voice.playSkill('grab')
  voice.playSkill('light')
  voice.playSkill('burst')
  voice.stop({ finishHammer:true })
  assert.deepEqual(playback, [
    ['start', 'louise-intro-ko.wav'],
    ['stop', 'louise-intro-ko.wav'],
    ['start', 'louise-skill-grab-ko.wav'],
    ['start', 'louise-skill-light-ko.wav'],
    ['start', 'louise-skill-burst-ko.wav'],
    ['stop', 'louise-skill-light-ko.wav'],
    ['stop', 'louise-skill-burst-ko.wav'],
  ])
  voice.stop()
  assert.deepEqual(playback.slice(7), [['stop', 'louise-skill-grab-ko.wav']])

  await voice.prepare(false, { voices:false, impacts:true })
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(requests.length, 25)
  await voice.prepare(false, { voices:false, impacts:true })
  assert.equal(requests.length, 25)
  voice.playSkill('burst')
  voice.playImpacts([{ action:'burst', at:250 }, { action:'burst', at:286 }])
  voice.stopImpacts()
  voice.playImpacts([{ action:'slideCut', at:590 }])
  voice.stop()
  voice.stopImpacts()
  assert.deepEqual(playback.slice(8), [
    ['start', 'louise-skill-burst-ko.wav'],
    ['start', 'louise-impact-burst.wav', 1],
    ['start', 'louise-impact-burst.wav', 1.036],
    ['stop', 'louise-impact-burst.wav'],
    ['stop', 'louise-impact-burst.wav'],
    ['start', 'louise-impact-slide-slash.wav', 1],
    ['stop', 'louise-skill-burst-ko.wav'],
    ['stop', 'louise-impact-slide-slash.wav'],
  ])

  voice.playImpacts([{ action:'burst', at:290, armored:true }], [
    { action:'reaper', stage:'thrust', at:250 },
    { action:'reaper', stage:'slash', at:360 },
    { action:'paradox', stage:'slam', at:410 },
    { action:'paradox', stage:'slash', at:540 },
    { action:'memento', stage:'slam', at:610 },
  ])
  assert.deepEqual(playback.slice(-6), [
    ['start', 'jacton-impact-cutoff-armor.wav', 1.04],
    ['start', 'jacton-impact-reaper-thrust.wav', 1],
    ['start', 'jacton-impact-reaper-slash.wav', 1.11],
    ['start', 'jacton-impact-paradox-land.wav', 1.16],
    ['start', 'jacton-impact-paradox-slash.wav', 1.29],
    ['start', 'jacton-impact-memento-slam.wav', 1.36],
  ])
  voice.playSkill('freeze')
  assert.equal(voice.playJacton('reaper'), true)
  assert.equal(voice.playJacton('paradox'), true)
  voice.stop()
  assert.deepEqual(playback.slice(-6), [
    ['start', 'louise-skill-freeze-ko.wav'],
    ['start', 'jacton-voice-reaper.wav'],
    ['stop', 'jacton-voice-reaper.wav'],
    ['start', 'jacton-voice-paradox.wav'],
    ['stop', 'louise-skill-freeze-ko.wav'],
    ['stop', 'jacton-voice-paradox.wav'],
  ])
  voice.dispose()
})
