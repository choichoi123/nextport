// A quarter note is 96 ticks. An empty note list is a printed rest, not a muted string.
export function tabNote(string, fret, finger) {
  const position = { string, fret: String(fret) }
  return finger ? { ...position, finger, fingerSource: 'suggested' } : position
}

export function fourBeatBar(number, startSeconds, beats) {
  const steps = []
  let onsetTicks = 0
  for (const [index, events] of beats.entries()) {
    for (const [durationTicks, notes, technique] of events) {
      steps.push({
        beat: index + 1, onsetTicks, durationTicks, notes,
        ...(notes.length === 0 && { rest: true }),
        ...(technique && { technique }),
      })
      onsetTicks += durationTicks
    }
  }
  return { number, startSeconds, timeSignature: '4/4', steps }
}
