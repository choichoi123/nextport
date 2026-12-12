// Align in reading order without treating either draft as the reference.
function alignSequences(left, right, pairCost, gapCost) {
  const width = right.length + 1
  const cost = new Float64Array((left.length + 1) * width)
  const move = new Uint8Array(cost.length)
  const pair = 1
  const skipLeft = 2
  const skipRight = 3

  for (let i = left.length; i >= 0; i--) {
    for (let j = right.length; j >= 0; j--) {
      if (i === left.length && j === right.length) continue
      const index = i * width + j
      let best = Infinity
      if (i < left.length && j < right.length) {
        best = pairCost(left[i], right[j]) + cost[index + width + 1]
        move[index] = pair
      }
      if (i < left.length) {
        const skipped = gapCost(left[i]) + cost[index + width]
        if (skipped < best) {
          best = skipped
          move[index] = skipLeft
        }
      }
      if (j < right.length) {
        const skipped = gapCost(right[j]) + cost[index + 1]
        if (skipped < best) {
          best = skipped
          move[index] = skipRight
        }
      }
      cost[index] = best
    }
  }

  const aligned = []
  let i = 0
  let j = 0
  while (i < left.length || j < right.length) {
    const choice = move[i * width + j]
    if (choice === pair) aligned.push([left[i++], right[j++]])
    else if (choice === skipLeft) aligned.push([left[i++], null])
    else aligned.push([null, right[j++]])
  }
  return aligned
}

function printedNumber(measure) {
  return measure?.numberPrinted !== false && Number.isSafeInteger(measure?.number) && measure.number > 0
    ? measure.number
    : null
}

function measurePairCost(left, right) {
  const first = left.number
  const second = right.number
  if (first !== null && second !== null && first !== second) return Infinity
  const positionPenalty = !left.cueApproximate && !right.cueApproximate
    && Number.isFinite(left.startSeconds) && Number.isFinite(right.startSeconds)
    ? Math.min(Math.abs(left.startSeconds - right.startSeconds) / 5, 1) * 0.5
    : 0
  const notationPenalty = left.signature === right.signature ? 0 : 0.25
  return (first !== null && second !== null ? 0 : 0.75) + positionPenalty + notationPenalty
}

function describeMeasure(measure) {
  const events = []
  for (const [index, step] of measure.steps.entries()) {
    if (!step.notes.length) continue
    events.push({
      onset: step.onsetTicks,
      beat: step.beat,
      notes: new Map(step.notes.map(({ string, fret }) => [string, {
        string, fret: String(fret), beat: step.beat, step: index + 1,
      }])),
    })
  }
  const signature = events.map(event => [...event.notes.values()]
    .map(({ string, fret }) => string + ':' + fret).sort().join(',')).join('/')
  return {
    number: printedNumber(measure), events, signature,
    startSeconds: measure.startSeconds, cueApproximate: measure.cueApproximate,
  }
}

function eventPairCost(left, right) {
  let sharedStrings = 0
  let changedFrets = 0
  for (const [string, note] of left.notes) {
    const other = right.notes.get(string)
    if (!other) continue
    sharedStrings++
    if (note.fret !== other.fret) changedFrets++
  }
  if (!sharedStrings) return sameSingleNotePosition(left, right) ? 1.5 : Infinity
  const oneSided = left.notes.size + right.notes.size - 2 * sharedStrings
  // Beat hints break ties, but a missing or differently parsed beat must not shift every note.
  const hintPenalty = Number.isFinite(left.onset) && Number.isFinite(right.onset)
    ? Math.min(Math.abs(left.onset - right.onset) / 96, 1) * 0.05
    : Number.isFinite(left.beat) && Number.isFinite(right.beat) && left.beat !== right.beat ? 0.05 : 0
  return oneSided + changedFrets * 1.5 + hintPenalty
}

function sameSingleNotePosition(left, right) {
  return left?.notes.size === 1 && right?.notes.size === 1
    && Number.isFinite(left.onset) && left.onset === right.onset
}

export function compareGuitarReadings(openaiMeasures, geminiMeasures) {
  const changes = []
  const counts = { string: 0, fret: 0, openaiOnly: 0, geminiOnly: 0, matched: 0 }
  const measures = alignSequences(openaiMeasures.map(describeMeasure), geminiMeasures.map(describeMeasure),
    measurePairCost, () => 1)
  for (const [left, right] of measures) {
    const number = left?.number ?? right?.number ?? null
    const events = alignSequences(left?.events ?? [], right?.events ?? [], eventPairCost, event => event.notes.size)
    for (const [openai, gemini] of events) {
      const strings = new Set([...(openai?.notes.keys() ?? []), ...(gemini?.notes.keys() ?? [])])
      if (strings.size === 2 && sameSingleNotePosition(openai, gemini)) {
        counts.string++
        changes.push({ number, kind: 'string', openai: [...openai.notes.values()], gemini: [...gemini.notes.values()] })
        continue
      }
      for (const string of [...strings].sort((a, b) => a - b)) {
        const first = openai?.notes.get(string)
        const second = gemini?.notes.get(string)
        if (first && second && first.fret === second.fret) {
          counts.matched++
          continue
        }
        const kind = first && second ? 'fret' : first ? 'openai-only' : 'gemini-only'
        const count = first && second ? 'fret' : first ? 'openaiOnly' : 'geminiOnly'
        counts[count]++
        changes.push({ number, kind, openai: first ? [first] : [], gemini: second ? [second] : [] })
      }
    }
  }
  return { changes, counts }
}
