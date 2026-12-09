export function readVideoTime(input) {
  const value = String(input).trim()
  const parts = /^(?:(\d+):([0-5]\d(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?))$/.exec(value)
  if (!parts) return null
  const seconds = parts[1] === undefined ? Number(parts[3]) : Number(parts[1]) * 60 + Number(parts[2])
  return Number.isFinite(seconds) && seconds <= Number.MAX_SAFE_INTEGER ? seconds : null
}

export function formatVideoTime(seconds) {
  const tenths = Math.round(seconds * 10)
  const fraction = tenths % 10
  return Math.floor(tenths / 600) + ':' + String(Math.floor(tenths / 10) % 60).padStart(2, '0') + (fraction ? '.' + fraction : '')
}

export function videoLoopRange(inputA, inputB, duration) {
  const start = readVideoTime(inputA)
  const end = readVideoTime(inputB)
  if (start === null || end === null || end - start < 0.5) return { error: 'range' }
  if (duration > 0 && end > duration) return { error: 'pastEnd' }
  return { start, end }
}

// The YouTube player reports seconds and delivers an ENDED event at the end of the video.
// Pausing in the native controls leaves the selection armed without restarting playback.
export function createVideoLoop(player, now = () => performance.now()) {
  let range = null
  let lastSeek = -Infinity

  function restart() {
    lastSeek = now()
    player.seekTo(range.start, true)
    player.playVideo()
  }

  return {
    start(selection) {
      range = selection
      restart()
    },
    tick(state) {
      if (!range || now() - lastSeek < 350) return
      const time = player.getCurrentTime()
      if (state === 0 || (state === 1 && Number.isFinite(time) && time >= range.end)) restart()
    },
    clear() {
      range = null
    },
  }
}
