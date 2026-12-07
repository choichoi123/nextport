const OPENING_IDLE_GRACE_MS = 350
const OPENING_QUIET_MS = 100
const COMBAT_QUIET_MS = 140
const LARGE_ATLAS_BYTES = 8 * 1024 * 1024

export function isLargeFrostAtlas(art) {
  const {columns, rows, tileWidth, tileHeight} = art ?? {}
  return columns * rows * tileWidth * tileHeight * 4 >= LARGE_ATLAS_BYTES
}

export function createFrostOpeningUploadGate() {
  let idleUntil = null
  let quietUntil = null
  let motionObserved = false

  function reset() {
    idleUntil = null
    quietUntil = null
    motionObserved = false
  }

  function completeIfQuiet(now) {
    if (quietUntil !== null && now >= quietUntil) reset()
  }

  return {
    start(now) {
      reset()
      idleUntil = now + OPENING_IDLE_GRACE_MS
    },
    reset,
    observe(now, active) {
      completeIfQuiet(now)
      if (idleUntil === null) return

      if (active) {
        motionObserved = true
        quietUntil = null
      } else if (motionObserved && quietUntil === null) {
        quietUntil = now + OPENING_QUIET_MS
      }
    },
    canSubmit(now) {
      completeIfQuiet(now)
      // A quiet start may upload while waiting for input. Keep observing until a motion has settled.
      return idleUntil === null || (!motionObserved && now >= idleUntil)
    },
  }
}

export function createFrostCombatUploadGuard() {
  let resumeAt=0
  return {
    observe(now,active) {
      if(active) resumeAt=now+COMBAT_QUIET_MS
    },
    canSubmit(now) {
      return now>=resumeAt
    },
    reset() {
      resumeAt=0
    },
  }
}
