export const frostChordTiming = Object.freeze({ minCancelLead: 40, window: 110 })
const mouseActions = { 0: 'light', 2: 'burst' }

export function createFrostInput() {
  return { buttons: new Set(), pending: null, chordLocked: false, ready: [] }
}

function aimedAction(action, aim) {
  return { action, aim: aim == null ? aim : { ...aim } }
}

export function pressFrostPointer(input, button, { shift = false, immediateLight = false, allowCancelDry = false, now, aim }) {
  if ((button !== 0 && button !== 2) || input.buttons.has(button)) return null
  input.buttons.add(button)
  if (input.chordLocked) return null

  if (immediateLight && button === 0 && !shift) {
    input.pending = null
    input.ready.length = 0
    input.chordLocked = true
    return aimedAction('light', aim)
  }

  const first = input.pending
  const chord = first && now < first.deadline
    && first.button !== button && input.buttons.has(first.button)
  input.pending = null

  if (first && !chord) input.ready.push(first.command)
  if (shift && button === 0) {
    input.ready.push(aimedAction('spike', aim))
  } else if (chord) {
    input.chordLocked = true
    const elapsed = now - first.pressedAt
    if (allowCancelDry && first.button === 0 && elapsed >= frostChordTiming.minCancelLead) {
      input.ready.push({
        action: 'cancelDry',
        aim: { ...first.command.aim, cancelLeadMs: elapsed },
        freezeAim: aim == null ? aim : { ...aim },
      })
    } else {
      input.ready.push(aimedAction('freeze', aim))
    }
  } else {
    input.pending = { button, pressedAt: now, deadline: now + frostChordTiming.window, command: aimedAction(mouseActions[button], aim) }
  }

  return input.ready.shift() ?? null
}

export function releaseFrostPointer(input, button, { resolveSingle = false } = {}) {
  input.buttons.delete(button)
  if (input.buttons.size === 0) input.chordLocked = false
  if (resolveSingle && input.pending?.button === button) {
    input.ready.push(input.pending.command)
    input.pending = null
  }
}

export function flushFrostPointer(input, now) {
  if (input.pending && now >= input.pending.deadline) {
    input.ready.push(input.pending.command)
    input.pending = null
  }
  return input.ready.shift() ?? null
}

export function rotateFrostMovement(side, forward, yaw) {
  const length = Math.max(1, Math.hypot(side, forward))
  const cos = Math.cos(yaw) / length
  const sin = Math.sin(yaw) / length
  return { moveX: side * cos + forward * sin, moveZ: side * sin - forward * cos }
}
