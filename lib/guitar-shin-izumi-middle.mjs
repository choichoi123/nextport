import { fourBeatBar as bar, tabNote as note } from './guitar-score-notation.mjs'
import { shinIzumiChorusPair, shinIzumiVerse } from './guitar-shin-izumi-verse.mjs'

const index = '검'
const middle = '중'
const ring = '약'
const pinky = '새'
const thumb = '엄'
const openA = note(5, 0)
const openLowE = note(6, 0)
const muteA = note(5, 'x')
const muteLowE = note(6, 'x')
const firstB = note(2, 1, index)
const fMajorBass = [note(1, 0), firstB, note(3, 2, middle), note(4, 3, ring), openA, note(6, 1, thumb)]
const eSeventhBass = [note(2, 0), note(3, 1, index), note(4, 0), openLowE]
const aMinor = [firstB, note(3, 2, ring), note(4, 2, middle), openA]
const upperAMinor = [note(2, 5, ring), note(3, 5, ring), openA]
const minorSeventh = fret => [2, 3, 4, 6].map(string => note(string, fret, index))
const chorusTurnaround = shinIzumiVerse.find(measure => measure.number === 19)

function soloAccompaniment(lastBeat = [[48, [muteA]], [48, aMinor]]) {
  return [
    [[24, fMajorBass, 'strum-down'], [24, fMajorBass, 'strum-up'], [48, []]],
    [[96, [muteLowE]]],
    [[72, eSeventhBass], [24, eSeventhBass]],
    lastBeat,
  ]
}

// Approximate cue points follow the original video's system changes.
// All fret numbers are relative to capo 3, and finger labels are suggestions.
export const shinIzumiMiddle = [
  ...shinIzumiChorusPair(21, 46.7, 49),
  { ...chorusTurnaround, number: 23, startSeconds: 51.2 },
  bar(24, 53.5, [
    [[24, [note(1, 3, index), ...upperAMinor]], [48, [note(1, 5, pinky)], 'hammer-on'], [24, [note(1, 3, index)]]],
    [[24, [muteA]], [24, [note(1, 5, pinky), ...upperAMinor]], [48, [note(1, 3, index)], 'pull-off']],
    [[48, [note(1, 5, ring), note(2, 5, ring), note(5, 3, index)], 'slide-start'],
      [48, [note(1, 8, ring)], 'slide-end']],
    [[24, [muteLowE]], [24, [note(2, 5, ring)], 'slide-start'], [48, [note(2, 3, ring)], 'slide-end']],
  ]),
  bar(25, 55.7, soloAccompaniment()),
  bar(26, 58, [
    [[24, []], [12, [note(5, 5, index)]], [12, [note(5, 6, middle)], 'hammer-on'],
      [24, [note(5, 7, ring)], 'hammer-on'], [24, [note(4, 5, index)]]],
    [[24, [note(4, 7, ring)]], [24, [note(3, 5, index)]], [24, [note(3, 7, ring)]], [24, [note(3, 5, index)]]],
    [[16, [note(3, 7, ring)], 'slide-start'], [16, [note(3, 8, ring)], 'slide'],
      [16, [note(3, 7, ring)], 'slide-end'], [24, [note(3, 5, index)]], [24, [note(4, 6, ring)], 'slide-start']],
    [[24, [note(4, 7, ring)], 'slide-end'], [24, [note(5, 7, ring)]], [48, []]],
  ]),
  bar(27, 60.3, soloAccompaniment()),
  bar(28, 62.5, [
    [[24, []], [24, [note(4, 2, ring)], 'slide-start'], [16, [note(4, 10, ring)], 'slide-end'],
      [16, [note(3, 9, middle)]], [16, [note(2, 8, index)]]],
    [[24, [note(1, 7, index)]], [24, [note(1, 8, middle)], 'hammer-on'],
      [24, [note(1, 7, index)], 'pull-off'], [24, [note(2, 8, middle)]]],
    [[24, [note(3, 7, index)]], [24, [note(3, 8, middle)], 'hammer-on'],
      [24, [note(3, 7, index)], 'pull-off'], [24, [note(4, 9, ring)], 'slide-start']],
    [[24, [note(4, 10, ring)], 'slide-end'], [24, [note(2, 8, index)]], [48, []]],
  ]),
  bar(29, 64.8, soloAccompaniment()),
  bar(30, 67.1, [
    [[24, []], [48, [note(1, 10, pinky)], 'slide-end'], [12, [note(1, 9, ring)], 'pull-off'],
      [12, [note(1, 8, middle)], 'pull-off']],
    [[24, [note(1, 7, index)], 'pull-off'], [12, [note(2, 8, middle)], 'slide-start'],
      [12, [note(2, 9, middle)], 'slide'], [24, [note(2, 8, middle)], 'slide-end'], [24, [note(3, 9, ring)]]],
    [[24, [note(2, 8, index)], 'slide-start'], [24, [note(2, 10, index)], 'slide-end'],
      [24, [note(1, 8, index)]], [24, [note(1, 10, ring)]]],
    [[24, [note(1, 12, pinky)]], [24, [note(1, 12, pinky)]], [48, []]],
  ]),
  bar(31, 69.3, soloAccompaniment([[48, [muteLowE]], [48, [muteLowE], 'slide-start']])),
  bar(32, 71.6, [
    [[24, minorSeventh(5), 'staccato'], [24, []], [24, minorSeventh(4), 'staccato'], [24, []]],
    [[24, minorSeventh(3), 'staccato'], [72, []]],
    [[96, [note(3, 2, index)], 'slide-end']],
    [[96, [note(2, 0)]]],
  ]),
]
