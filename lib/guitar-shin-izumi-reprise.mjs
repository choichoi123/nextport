import { fourBeatBar as bar, tabNote as note } from './guitar-score-notation.mjs'

const index = '검'
const middle = '중'
const ring = '약'
const pinky = '새'
const thumb = '엄'
const firstE = note(1, 1, index)
const firstB = note(2, 1, index)
const secondG = note(3, 2, middle)
const thirdB = note(2, 3, ring)
const lowF = note(6, 1, thumb)
const lowG = note(6, 3, ring)
const openE = note(6, 0)
const openA = note(5, 0)
const openD = note(4, 0)
const openG = note(3, 0)
const mutedE = note(6, 'x')
const mutedA = note(5, 'x')
const fMajor = [firstB, secondG, note(4, 3, ring), lowF]
const aMinorBass = [note(3, 2, ring), note(4, 2, middle), openA]
const aMinor = [firstB, ...aMinorBass]
const held = notes => notes.map(position => ({ ...position, tied: true }))
const bridgePhrase = [
  [[48, fMajor], [48, [lowF]]],
  [[96, [openG]]],
  [[72, [openG, openD, lowG]], [72, [openG]]],
  [[48, aMinor]],
]
const eMajor = [note(1, 0), note(2, 0), note(3, 1, index), openE]
const eSeventh = [note(1, 0), note(2, 0), note(3, 1, index), openD, note(5, 2, middle), openE]
const eSeventhHarmonics = eSeventh.map(position => ({
  ...position, fret: position.fret + '<' + (Number(position.fret) + 12) + '>',
}))
const strumMute = Array.from({ length: 5 }, (_, i) => note(i + 1, 'x'))

const highF = [note(1, 3, pinky), firstB, secondG, lowF]
const highFmaj7 = [note(1, 0), firstB, secondG, note(4, 3, ring)]
const highE7 = [note(2, 3, pinky), note(3, 1, index), openD, openE]
const cSeventh = [firstB, note(3, 3, pinky), note(4, 2, middle), note(5, 3, ring)]
const cSeventhStrums = [[24, cSeventh, 'strum-down'], [48, cSeventh, 'strum-up']]
const gMinorSeventh = [2, 3, 4, 6].map(string => note(string, 3, index))
const slideB = note(2, 5, ring)

const chorusOpening = [
  [[48, highF], [48, [firstE]]],
  [[48, highFmaj7, 'strum-down'], [48, [thirdB]]],
  [[48, highE7], [24, [openE]], [24, [firstB]]],
  [[24, [mutedE]], [72, [slideB, openE], 'slide-end']],
]
const chorusAnswer = [
  [[48, [thirdB, ...aMinorBass]], [24, [openA]], [24, [firstB]]],
  [[24, [mutedA]], [72, [slideB, openA], 'slide-end']],
  [[48, gMinorSeventh], [24, [mutedE]], [48, cSeventh]],
  cSeventhStrums,
]
const chorusVariation = [
  [[48, highF], [48, [firstE]]],
  [[48, highFmaj7, 'strum-down'], [48, [thirdB]]],
  [[48, highE7], [48, [note(4, 2, middle)], 'slide-end']],
  [[48, [note(1, 5, pinky), note(2, 3, index), note(3, 4, middle)]], [48, [openE]]],
]

// Approximate video cue times. The position of a note in a beat follows the printed beaming.
export const shinIzumiReprise = [
  bar(33, 74, bridgePhrase),
  bar(34, 76.3, [
    [[48, held(aMinor)], [48, [note(4, 2, middle)]]],
    [[24, [secondG]], [72, [firstB]]],
    [[48, [secondG, openD, openE]], [48, [openE]]],
    [[96, [note(2, 0)]]],
  ]),
  bar(35, 78.6, bridgePhrase),
  bar(36, 80.9, [
    [[48, held(aMinor)], [48, [firstB]]],
    [[24, [thirdB]], [48, [firstB]], [24, eMajor]],
    [[48, held(eMajor)], [48, [openD]]],
    [[48, [note(3, 1, index)]], [48, [note(2, 0)]]],
  ]),
  bar(37, 83.2, [
    [[24, eSeventh, 'strum-down'], [24, eSeventh, 'strum-up'], [48, strumMute]],
    [[48, strumMute], [24, eSeventh, 'strum-down'], [24, eSeventh, 'strum-up']],
    [[48, strumMute], [48, [openE]]],
    [[96, eSeventhHarmonics, 'tap-harmonic']],
  ]),
  bar(38, 85.4, chorusOpening),
  bar(39, 87.7, chorusAnswer),
  bar(40, 90, chorusVariation),
  bar(41, 92.2, [
    [[24, [note(1, 3, index), note(2, 5, ring), note(3, 5, ring), openA]],
      [48, [note(1, 5, pinky)], 'hammer-on'], [24, [note(1, 3, index)]]],
    [[24, [mutedA]], [72, [note(1, 5, ring), note(2, 5, ring), note(3, 5, ring), openA]]],
    [[24, [note(1, 0), lowG]], [24, [thirdB]], [24, [mutedE]], [48, cSeventh]],
    cSeventhStrums,
  ]),
  bar(42, 94.5, chorusOpening),
  bar(43, 96.8, chorusAnswer),
  bar(44, 99, chorusVariation),
]
