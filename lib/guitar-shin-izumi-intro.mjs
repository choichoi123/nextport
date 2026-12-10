import { fourBeatBar as bar, tabNote as note } from './guitar-score-notation.mjs'

const index = '검'
const middle = '중'
const ring = '약'
const pinky = '새'
const thumb = '엄'
const openHighE = note(1, 0)
const openA = note(5, 0)
const openLowE = note(6, 0)
const firstB = note(2, 1, index)
const secondG = note(3, 2, ring)
const thirdA = note(5, 3, ring)
const aMinorBass = [secondG, note(4, 2, middle), openA]
const eMajor = [openHighE, note(2, 0), note(3, 1, index), openLowE]
const cNinth = [note(2, 3, pinky), note(3, 3, pinky), note(4, 2, index)]
const cSeventh = [openHighE, firstB, note(3, 3, pinky)]
const highFifth = [1, 2, 3].map(string => note(string, 5, ring))
const fMajorSeventh = [...highFifth, note(4, 3, index)]
const held = notes => notes.map(position => ({ ...position, tied: true }))

function openingPhrase(firstChord) {
  return [
    [[24, firstChord], [24, []], [48, [secondG], 'slide-end']],
    [[24, [firstB]], [48, [secondG]], [24, eMajor]],
    [[48, held(eMajor)], [12, [note(2, 3, ring)]], [12, [note(2, 4, pinky)], 'hammer-on'],
      [12, [note(2, 3, ring)], 'pull-off'], [12, [firstB], 'pull-off']],
    [[48, [note(2, 3, ring)], 'hammer-on'], [24, [firstB], 'pull-off'], [24, aMinorBass]],
  ]
}

function minorSeventhBass(fret) {
  return [2, 3, 4, 6].map(string => note(string, fret, index))
}

// Standard tuning. Fret numbers are relative to the capo at fret 3.
// Times are approximate cue points from the original video, and all fingerings are suggestions.
export const shinIzumiIntro = [
  bar(1, 0, openingPhrase([note(1, 3, pinky), firstB, note(3, 2, middle), note(6, 1, thumb)])),
  bar(2, 2.7, [
    [[24, held(aMinorBass)], [24, [note(4, 2, ring)], 'slide-start'],
      [16, [note(4, 10, ring)], 'slide-end'], [16, [note(3, 9, middle)]], [16, [note(2, 8, index)]]],
    [[24, [note(1, 7, index)]], [24, [note(1, 8, middle)], 'hammer-on'],
      [24, [note(1, 7, index)], 'pull-off'], [24, [note(2, 8, middle)]]],
    [[24, [note(2, 7, index)]], [24, [note(2, 8, middle)], 'hammer-on'],
      [24, [note(2, 7, index)], 'pull-off'], [24, [note(4, 9, ring)], 'slide-start']],
    [[24, [note(4, 10, ring)], 'slide-end'], [24, [note(2, 8, index)]], [48, []]],
  ]),
  bar(3, 5.3, openingPhrase([openHighE, firstB, note(3, 2, middle), note(6, 1, thumb)])),
  bar(4, 7.8, [
    [[48, held(aMinorBass)], [48, [openA]]],
    [[48, [openHighE, firstB, ...aMinorBass], 'arpeggio'], [24, [openA]], [24, [note(5, 2, ring)], 'slide-start']],
    [[24, [thirdA], 'slide-end'], [24, cNinth], [24, []], [24, [thirdA]]],
    [[48, cSeventh], [48, [thirdA]]],
  ]),
  bar(5, 10.3, [
    [[48, [firstB, note(3, 2, middle), note(4, 3, ring), note(6, 1, thumb)]],
      [24, [note(6, 1, thumb)]], [24, [note(3, 0)]]],
    [[24, [secondG], 'hammer-on'], [24, [firstB]], [48, [note(6, 1, thumb)]]],
    [[24, [note(3, 1, index), note(4, 0), note(5, 2, middle), openLowE]],
      [48, [secondG], 'hammer-on'], [24, [note(2, 0)]]],
    [[24, []], [24, [note(2, 3, ring)]], [24, []], [24, [firstB]]],
  ]),
  bar(6, 12.6, [
    [[24, [...held([firstB]), openA]], [24, [note(4, 2, middle)]], [24, [secondG]], [24, [firstB]]],
    [[24, [note(5, 'x')]], [24, [note(3, 'x')]], [48, [note(5, 2, middle)]]],
    [[24, [thirdA]], [24, cNinth], [24, []], [24, [thirdA]]],
    [[48, cSeventh], [48, [openLowE]]],
  ]),
  bar(7, 14.9, [
    [[48, fMajorSeventh], [24, [note(4, 3, index)]], [24, highFifth]],
    [[24, []], [24, fMajorSeventh], [48, [note(4, 3, index)]]],
    [[48, [note(2, 3, middle), note(3, 4, ring), note(4, 2, index)]],
      [24, [note(6, 'x')]], [24, [openLowE]]],
    [[24, [note(3, 5, index), note(4, 5, index)], 'slide-start'],
      [72, [note(3, 7, index), note(4, 7, index)], 'slide-end']],
  ]),
  bar(8, 17.2, [
    [[24, minorSeventhBass(5)], [24, []], [24, minorSeventhBass(4)], [24, []]],
    [[24, minorSeventhBass(3)], [72, []]],
    [[48, [firstB]], [48, [firstB]]],
    [[48, [note(2, 3, ring)]], [48, [firstB]]],
  ]),
]
