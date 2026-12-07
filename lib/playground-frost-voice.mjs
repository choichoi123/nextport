const audioPath = '/audio/playground/frost-training'
const windupVoices = new Set(['light', 'freeze', 'spike', 'ultimate'])
const skillVoices = [...windupVoices, 'burst', 'slide', 'grab']
const jactonVoices = {
  reaper:'jacton-voice-reaper.wav',
  paradox:'jacton-voice-paradox.wav',
  memento:'jacton-voice-memento.wav',
}
const impactClips = {
  light:['louise-impact-light', .54],
  burst:['louise-impact-burst', .32],
  freeze:['louise-impact-freeze', .48],
  spike:['louise-impact-spike', .52],
  slide:['louise-impact-slide', .46],
  slideCut:['louise-impact-slide-slash', .56],
  ultimate:['louise-impact-ultimate', .54],
  grab:['louise-impact-grab', .58],
  charge:['jacton-impact-reaper-thrust', .41],
  'reaper:thrust':['jacton-impact-reaper-thrust', .52],
  'reaper:slash':['jacton-impact-reaper-slash', .44],
  'paradox:slam':['jacton-impact-paradox-land', .56],
  'paradox:slash':['jacton-impact-paradox-slash', .46],
  'memento:slam':['jacton-impact-memento-slam', .58],
  'cutOff:armor':['jacton-impact-cutoff-armor', .5],
}

export function getFrostSkillVoice(before, next) {
  if (next.phase !== 'active') return null
  if (next.lastPlayerEvent !== before.lastPlayerEvent && next.lastPlayerEvent?.type === 'grabImpact') return 'grab'

  const { player } = next
  if (player.mode === 'slide' && before.slideProgress === 0 && next.slideProgress > 0) return 'slide'
  if (player.mode === 'burst' && before.player.mode === 'burst' && before.player.pending && !player.pending) return 'burst'
  if (windupVoices.has(player.mode) && (player.mode !== before.player.mode || player.modeSince !== before.player.modeSince)) {
    return player.mode
  }
  return null
}

export function getFrostJactonVoice(before, next) {
  if (before.phase !== 'active' || next.rival.kind !== 'jacton' || next.phase === 'win') return null
  if (next.rival.mode === 'reaperThrust' && before.rival.mode !== 'reaperThrust') return 'reaper'

  const event = next.lastRivalEvent
  if (!event || event === before.lastRivalEvent || event.stage !== 'slam') return null
  if (event.action === 'paradox' || (event.action === 'memento' && event.type === 'rivalHit')) return event.action
  return null
}

export function createFrostVoice(onlySkills = null) {
  let context = null
  const clips = new Map()
  const requests = new Map()
  const sources = new Map()
  const impactSources = new Map()

  function loadClip(audio, key, filename) {
    if (clips.has(key)) return Promise.resolve(clips.get(key))
    if (!requests.has(key)) {
      requests.set(key, fetch(`${audioPath}/${filename}`)
        .then(response => {
          if (!response.ok) throw new Error('Frostline audio is unavailable')
          return response.arrayBuffer()
        })
        .then(bytes => audio.decodeAudioData(bytes))
        .then(clip => {
          if (context === audio) clips.set(key, clip)
          return clip
        })
        .catch(() => null)
        .finally(() => requests.delete(key)))
    }
    return requests.get(key)
  }

  function stopChannel(channel) {
    const source = sources.get(channel)
    if (!source) return
    source.onended = null
    source.stop()
    source.disconnect()
    sources.delete(channel)
  }

  function stop({ finishHammer = false } = {}) {
    for (const channel of sources.keys()) {
      if (!finishHammer || channel !== 'hammer') stopChannel(channel)
    }
  }

  function play(clip, channel = 'speech') {
    if (!clip || context?.state !== 'running') return false
    stopChannel(channel)
    if (channel === 'hammer') stopChannel('speech')
    const voice = context.createBufferSource()
    voice.buffer = clip
    voice.connect(context.destination)
    voice.onended = () => {
      voice.disconnect()
      if (sources.get(channel) === voice) sources.delete(channel)
    }
    voice.start()
    sources.set(channel, voice)
    return true
  }

  function disconnectImpact(source) {
    source.disconnect()
    impactSources.get(source)?.disconnect()
    impactSources.delete(source)
  }

  function stopImpacts() {
    for (const source of impactSources.keys()) {
      source.onended = null
      source.stop()
      disconnectImpact(source)
    }
  }

  return {
    async prepare(includeIntro = false, { voices = true, impacts = false, preload = false } = {}) {
      const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!AudioContext) return null

      try {
        const audio = context ??= new AudioContext()
        // Use the button gesture, even when the rival intro delays playback.
        const ready = preload || audio.state === 'running' ? undefined : audio.resume()
        const intro = includeIntro ? loadClip(audio, 'intro', 'louise-intro-ko.wav') : null
        if (voices) {
          for (const skill of skillVoices) {
            if(!onlySkills || onlySkills.includes(skill))void loadClip(audio,skill,`louise-skill-${skill}-ko.wav`)
          }
          for(const [action,filename] of Object.entries(jactonVoices)){
            if(!onlySkills||onlySkills.some(key=>key.startsWith(action+':')))void loadClip(audio,filename,filename)
          }
        }
        if (impacts) {
          for (const [filename] of onlySkills?onlySkills.map(skill=>impactClips[skill]):Object.values(impactClips)) {
            void loadClip(audio, filename, `${filename}.wav`)
          }
        }
        const [clip] = await Promise.all([intro, ready])
        return clip
      } catch {
        return null
      }
    },
    play,
    playSkill(skill) {
      const channel = skill === 'grab' ? 'hammer' : skill === 'light' ? 'swing' : 'speech'
      play(clips.get(skill), channel)
    },
    playJacton(action) {
      return play(clips.get(jactonVoices[action]), 'jacton')
    },
    playImpacts(playerImpacts, jactonImpacts) {
      if (!(playerImpacts?.length || jactonImpacts?.length) || context?.state !== 'running') return
      const startAt = context.currentTime
      const firstAt = Math.min(playerImpacts?.[0]?.at ?? Infinity, jactonImpacts?.[0]?.at ?? Infinity)
      const impacts = playerImpacts && jactonImpacts ? [...playerImpacts, ...jactonImpacts] : playerImpacts ?? jactonImpacts
      for (const { action, at, stage, armored } of impacts) {
        const key = armored ? 'cutOff:armor' : stage ? `${action}:${stage}` : action
        const [filename, level] = impactClips[key] ?? []
        const buffer = clips.get(filename)
        if (!buffer) continue
        const source = context.createBufferSource()
        const gain = context.createGain()
        source.buffer = buffer
        gain.gain.value = level
        source.connect(gain)
        gain.connect(context.destination)
        impactSources.set(source, gain)
        source.onended = () => disconnectImpact(source)
        // Keep the timing of separate contacts when a frame resolves more than one.
        source.start(startAt + (at - firstAt) / 1000)
      }
    },
    stop,
    stopImpacts,
    dispose() {
      stop()
      stopImpacts()
      if (context && context.state !== 'closed') void context.close().catch(() => {})
      context = null
      clips.clear()
      requests.clear()
    },
  }
}
