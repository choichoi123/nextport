import { fourBeatBar as bar, tabNote as note } from './guitar-score-notation.mjs'

const high12 = note(1, 12, '새')
const high11 = note(1, 11, '약')
const high9 = note(1, 9, '검')
const bass9 = note(4, 9, '검')
const openLowE = note(6, 0)
const muteD = note(4, 'x')
const b10 = note(2, 10, '중')

// Each pair below is an eighth and a sixteenth inside a triplet (32 + 16 ticks).
function firstTwoBeats(bass, innerNote) {
  return [
    [[32, [high12, bass]], [16, [high11]], [32, [high9, muteD]], [16, [high12]]],
    [[32, [high11, innerNote]], [16, [high9]], [32, [high12, muteD]], [16, [high11]]],
  ]
}

function rollingEnding(bass, innerNote) {
  return [
    [[32, [high9, bass]], [16, [high12]], [32, [high11, muteD]], [16, [high9]]],
    [[32, [high12, innerNote]], [16, [high11]], [48, [high9, muteD]]],
  ]
}

function eighthNoteEnding(bass, innerNote) {
  return [
    [[48, [high9, bass]], [48, [muteD]]],
    [[48, [innerNote]], [48, [muteD]]],
  ]
}

const low12 = note(6, 12, '새')
const upper12s = [note(1, 12, '새'), note(2, 12, '약')]
const chordAt12 = [...upper12s, note(3, 9, '검'), note(4, 9, '검')]
const chordAt15 = [note(1, 15, '약'), note(2, 14, '검'), note(3, 14, '검')]
const chordEntry = [[48, [low12]], [24, [...upper12s, note(5, 'x')]], [24, []]]
const high16 = note(1, 16, '새')
const high14 = note(1, 14, '검')

export const middleMeasures = [
  bar(10, 34.17, [...firstTwoBeats(bass9, b10), ...rollingEnding(bass9, b10)]),
  bar(11, 37.84, [...firstTwoBeats(bass9, b10), ...eighthNoteEnding(bass9, b10)]),
  bar(12, 41.53, [...firstTwoBeats(openLowE, bass9), ...rollingEnding(openLowE, bass9)]),
  bar(13, 45.21, [...firstTwoBeats(openLowE, bass9), ...eighthNoteEnding(openLowE, bass9)]),
  bar(14, 48.91, [
    chordEntry,
    [[48, chordAt12], [48, [muteD]]],
    [[32, [high16, note(2, 'x'), note(3, 'x')]], [16, [high16]], [32, [high14]], [16, [high16]]],
    [[48, [high14], 'slide-out-down'], [48, [note(3, 'x')]]],
  ]),
  bar(15, 52.58, [
    chordEntry,
    [[48, chordAt12], [32, [muteD]], [16, [high14]]],
    [[32, chordAt15], [16, []], [32, chordAt15], [16, []]],
    [[32, chordAt15], [16, [high14]], [48, [note(1, 12, '검')]]],
  ]),
]
