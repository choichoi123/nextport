const signal = Object.freeze({
  idle: Object.freeze({ level: 0, key: 'idle' }),
  chase: Object.freeze({ level: 1, key: 'chase' }),
  tell: Object.freeze({ level: 2, key: 'tell' }),
  tellLate: Object.freeze({ level: 3, key: 'tellLate' }),
  charge: Object.freeze({ level: 3, key: 'charge' }),
})
const finalWarningProgress = .65

export function getJactonSignal(state, enabled) {
  if (!enabled || state?.phase !== 'active' || state.passiveRival || !state.rival?.hp) return signal.idle

  const { mode, modeSince, modeUntil } = state.rival
  if (mode !== 'tell') return signal[mode] ?? signal.idle

  const duration = modeUntil - modeSince
  const finalWarningAt = modeSince + duration * finalWarningProgress
  return Number.isFinite(duration) && duration > 0 && Number.isFinite(state.now) && state.now >= finalWarningAt
    ? signal.tellLate
    : signal.tell
}

export function isJactonSignalCue(previous, next) {
  return next?.level === 3 && (previous?.level ?? 0) < 3
}

export function createJactonSignalAudio() {
  let context = null
  let disposed = false

  return {
    async unlock() {
      if (disposed) return false
      const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!AudioContext) return false

      try {
        const audio = context ??= new AudioContext()
        if (audio.state !== 'running') await audio.resume()
        return !disposed && audio.state === 'running'
      } catch {
        return false
      }
    },
    play() {
      if (context?.state !== 'running') return false
      try {
        const at = context.currentTime
        // One struck-metal cue with three inharmonic partials and a short tail.
        for (const [frequency, volume, decay] of [[827, .033, .125], [1293, .017, .093], [2311, .007, .057]]) {
          const tone = context.createOscillator()
          const envelope = context.createGain()
          tone.frequency.setValueAtTime(frequency, at)
          envelope.gain.setValueAtTime(.0001, at)
          envelope.gain.linearRampToValueAtTime(volume, at + .004)
          envelope.gain.exponentialRampToValueAtTime(.0001, at + decay)
          tone.connect(envelope).connect(context.destination)
          tone.onended = () => {
            tone.disconnect()
            envelope.disconnect()
          }
          tone.start(at)
          tone.stop(at + decay)
        }
        return true
      } catch {
        return false
      }
    },
    dispose() {
      disposed = true
      const audio = context
      context = null
      if (audio && audio.state !== 'closed') void audio.close().catch(() => {})
    },
  }
}
