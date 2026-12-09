import { fourBeatBar as bar, tabNote as note } from './guitar-score-notation.mjs'

const lowE = note(5, 7, '검')
const lowB = note(4, 9, '약')
const muteD = note(4, 'x')
const muteA = note(5, 'x')
const highB = note(1, 7, '중')
const openingBeat = [
  [32, [highB, lowE], 'vibrato'], [16, [note(1, 6, '검')]],
  [32, [highB, muteD]], [16, [note(1, 9, '새')]],
]
const secondBeat = [[48, [highB, lowB], 'vibrato'], [32, [muteD]], [16, [muteA]]]

function bassPulse(bass, ornament) {
  return [[48, [bass], ornament], [32, [muteD]], [16, [muteA]]]
}

function bassBeats(third, fourth, ornament) {
  return [
    bassPulse(third, ornament),
    [[48, [fourth], ornament], [48, [muteD]]],
  ]
}

// The 7th-fret riff in bars 3–5 returns with a changed bass in bar 6.
// In bars 8 and 9 the two bass vibratos disappear.
const openingRiff = [openingBeat, secondBeat, ...bassBeats(lowE, lowB, 'vibrato')]
const returningRiff = [openingBeat, secondBeat, ...bassBeats(lowE, lowB)]
export const verseMeasures = [
  bar(1, 0, [bassPulse(lowE, 'vibrato'), bassPulse(lowB, 'vibrato'), bassPulse(lowE, 'vibrato'), bassPulse(lowB, 'vibrato')]),
  bar(2, 4, [bassPulse(lowE, 'vibrato'), bassPulse(lowB, 'vibrato'), ...bassBeats(lowB, lowE)]),
  bar(3, 8, openingRiff),
  bar(4, 11, openingRiff),
  bar(5, 15, openingRiff),
  bar(6, 19, [openingBeat, secondBeat, ...bassBeats(lowB, lowE, 'vibrato')]),
  bar(7, 22, [
    [[32, [note(4, 8, '중'), note(6, 7, '검')]], [16, [note(4, 9, '약')], 'hammer-on'],
      [32, [note(2, 0), muteA]], [16, [note(4, 7, '중')], 'slide-start']],
    [[32, [note(3, 8, '약'), note(4, 8, '중')], 'slide-end'], [16, [note(2, 0)]], [48, [muteD]]],
    [[48, [note(4, 9, '약'), note(6, 7, '검')]], [48, [muteA]]],
    [[32, [note(3, 8, '중')]], [16, [note(1, '<19>')], 'harmonic'], [48, [muteD]]],
  ]),
  bar(8, 26, returningRiff),
  bar(9, 30, returningRiff),
]
