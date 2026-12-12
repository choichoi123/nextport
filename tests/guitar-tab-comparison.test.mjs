import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compareGuitarReadings } from '../lib/guitar-tab-comparison.mjs'

const note = (string, fret, fingering) => ({ string, fret, finger: fingering })
const step = (beat, ...notes) => ({ beat, notes })
const bar = (number, startSeconds, ...steps) => ({ number, startSeconds, steps })

test('compares chord notes by string and distinguishes changed frets from one-sided notes', () => {
  const openai = [bar(2, 1, step(1, note(2, '3', '약'), note(6, '0'), note(3, 'x')))]
  const gemini = [bar(2, 1, step(1, note(4, '1'), note(2, '3', '중'), note(6, '1')))]
  assert.deepEqual(compareGuitarReadings(openai, gemini), {
    changes: [
      { number: 2, kind: 'openai-only', openai: [{ string: 3, fret: 'x', beat: 1, step: 1 }], gemini: [] },
      { number: 2, kind: 'gemini-only', openai: [], gemini: [{ string: 4, fret: '1', beat: 1, step: 1 }] },
      {
        number: 2, kind: 'fret',
        openai: [{ string: 6, fret: '0', beat: 1, step: 1 }],
        gemini: [{ string: 6, fret: '1', beat: 1, step: 1 }],
      },
    ],
    counts: { string: 0, fret: 1, openaiOnly: 1, geminiOnly: 1, matched: 1 },
  })
})

test('does not shift all later notes by an omitted step, and keeps original step indices', () => {
  const openai = [bar(14, 0, step(1, note(1, '3')), step(1), step(2, note(1, '5')), step(3, note(1, '7')))]
  const gemini = [bar(14, 0, step(1, note(1, '3')), step(2, note(1, '7')))]
  assert.deepEqual(compareGuitarReadings(openai, gemini), {
    changes: [{
      number: 14, kind: 'openai-only',
      openai: [{ string: 1, fret: '5', beat: 2, step: 3 }], gemini: [],
    }],
    counts: { string: 0, fret: 0, openaiOnly: 1, geminiOnly: 0, matched: 2 },
  })
})

test('does not pair notes when the drafts report different printed measures', () => {
  const openai = [bar(2, 0, step(1, note(1, '3'))), bar(3, 2, step(1, note(1, '7')))]
  const gemini = [bar(1, 0, step(1, note(1, '3'))), bar(3, 2, step(1, note(1, '7')))]
  const result = compareGuitarReadings(openai, gemini)
  assert.deepEqual(result.counts, { string: 0, fret: 0, openaiOnly: 1, geminiOnly: 1, matched: 1 })
  assert.deepEqual(result.changes.map(({ number, kind }) => [number, kind]).sort((a, b) => a[0] - b[0]), [
    [1, 'gemini-only'], [2, 'openai-only'],
  ])
})

test('prefers the closest reliable occurrence of a repeated printed measure', () => {
  const early = bar(8, 0, step(1, note(2, '3')))
  const late = bar(8, 3, step(1, note(2, '3')), step(2, note(2, '1')))
  const nearEnd = bar(8, 2.99, step(1, note(2, '3')))
  const { changes, counts } = compareGuitarReadings([early, late], [nearEnd])
  assert.deepEqual(changes.map(({ kind, openai }) => [kind, openai[0].fret]), [
    ['openai-only', '3'], ['openai-only', '1'],
  ])
  assert.equal(counts.matched, 1)
})

test('uses the notation to find a repeated occurrence when video cues are uncertain', () => {
  const uncertain = item => ({ ...item, cueApproximate: true })
  const early = uncertain(bar(8, 0, step(1, note(2, '1'))))
  const late = uncertain(bar(8, 3, step(1, note(2, '3'))))
  const { changes, counts } = compareGuitarReadings([early, late], [{ ...late, startSeconds: 0 }])
  assert.deepEqual(changes.map(({ kind, openai }) => [kind, openai[0].fret]), [['openai-only', '1']])
  assert.equal(counts.matched, 1)
})

test('keeps inferred measure labels distinct from source numbering', () => {
  const openai = { ...bar(1, 0, step(1, note(6, '0'))), numberPrinted: false, cueApproximate: true }
  const gemini = { ...bar(2, 0, step(1, note(6, '1'))), numberPrinted: false, cueApproximate: true }
  assert.equal(compareGuitarReadings([openai], [gemini]).changes[0].number, null)
  assert.equal(compareGuitarReadings([openai], [bar(14, 1, step(1, note(6, '1')))]).changes[0].number, 14)
})

test('handles both unavailable and one empty reading without fabricating matching notes', () => {
  assert.deepEqual(compareGuitarReadings([], []), {
    changes: [], counts: { string: 0, fret: 0, openaiOnly: 0, geminiOnly: 0, matched: 0 },
  })
  const result = compareGuitarReadings([], [bar(7, 0, step(1, note(5, '12')))])
  assert.equal(result.counts.geminiOnly, 1)
  assert.deepEqual(result.changes[0].openai, [])
})

test('identifies a string discrepancy only when isolated notes share a rhythmic position', () => {
  const openai = { ...step(2, note(2, '7')), onsetTicks: 96 }
  const gemini = { ...step(2, note(3, '3')), onsetTicks: 96 }
  const { changes, counts } = compareGuitarReadings([bar(4, 0, openai)], [bar(4, 0, gemini)])
  assert.equal(counts.string, 1)
  assert.deepEqual(changes.map(({ kind, openai: first, gemini: second }) => [kind, first[0].string, second[0].string]), [['string', 2, 3]])
  const differentTimes = compareGuitarReadings([bar(4, 0, openai)], [bar(4, 0, { ...gemini, onsetTicks: 144 })])
  assert.deepEqual(differentTimes.counts, { string: 0, fret: 0, openaiOnly: 1, geminiOnly: 1, matched: 0 })
})
