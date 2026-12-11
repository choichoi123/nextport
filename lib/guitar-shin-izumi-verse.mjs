import { fourBeatBar as bar, tabNote as note } from './guitar-score-notation.mjs'

const index = '검'
const middle = '중'
const ring = '약'
const pinky = '새'
const thumb = '엄'
const eOpen = note(1, 0)
const eFirst = note(1, 1, index)
const bOpen = note(2, 0)
const bFirst = note(2, 1, index)
const bThird = note(2, 3, ring)
const bFifth = note(2, 5, ring)
const gOpen = note(3, 0)
const gFirst = note(3, 1, index)
const gSecond = note(3, 2, ring)
const dOpen = note(4, 0)
const dSecond = note(4, 2, middle)
const aOpen = note(5, 0)
const aMute = note(5, 'x')
const lowEOpen = note(6, 0)
const lowEFirst = note(6, 1, thumb)
const lowEThird = note(6, 3, ring)
const lowEMute = note(6, 'x')
const f = [bFirst, note(3, 2, middle), note(4, 3, ring), lowEFirst]
const brushedF = [eOpen, ...f.slice(0, 3)]
const eSeventh = [bThird, gFirst, dOpen, lowEOpen]
const aMinor = [bFirst, gSecond, dSecond, aOpen]
const cSeventh = [bFirst, note(3, 3, pinky), dSecond, note(5, 3, ring)]
const held = notes => notes.map(position => ({ ...position, tied: true }))

const verseOpening = [
  [[24, [...brushedF, aOpen, lowEFirst], 'strum-down'],
    [24, [...brushedF, aOpen, lowEFirst], 'strum-up'], [48, []]],
  [[48, [lowEMute]], [48, [bFirst]]],
  [[72, eSeventh], [24, [bThird]]],
  [[48, [lowEMute]], [48, aMinor]],
]

const verseAnswer = [
  [[48, held(aMinor)], [48, [dSecond]]],
  [[24, [gSecond]], [24, [bFirst]], [48, [aOpen]]],
]

const lowEAnswer = [
  ...verseAnswer,
  [[48, [gSecond, dOpen, lowEOpen]], [48, [lowEOpen]]],
  [[48, [bOpen]], [48, [lowEOpen]]],
]

const verseBassVariation = [
  [[48, f], [48, [lowEFirst]]],
  [[48, [gOpen]], [48, [lowEFirst]]],
  [[72, [gOpen, dOpen, lowEThird]], [24, [gOpen]]],
  [[48, [aMute]], [48, aMinor]],
]

const refrainOpening = [
  [[48, [note(1, 3, pinky), bFirst, note(3, 2, middle), lowEFirst]], [48, [eFirst]]],
  [[48, brushedF, 'strum-down'], [48, [bThird]]],
]

const refrainEnding = [
  [[48, [bThird, note(3, 2, middle), note(4, 2, index), aOpen]], [24, [aOpen]], [24, [bFirst]]],
  [[24, [aMute]], [72, [bFifth, aOpen], 'slide-end']],
  [[48, [note(2, 3, index), note(3, 3, index), note(4, 3, index), note(6, 3, index)]],
    [24, [lowEMute]], [48, cSeventh]],
  [[24, cSeventh, 'strum-down'], [48, cSeventh, 'strum-up']],
]

// The video repeats this pair at bars 21–22.
export function shinIzumiChorusPair(number, startSeconds, secondStartSeconds) {
  return [
    bar(number, startSeconds, [
      ...refrainOpening,
      [[48, eSeventh], [24, [lowEOpen]], [24, [bFirst]]],
      [[24, [lowEMute]], [72, [bFifth, lowEOpen], 'slide-end']],
    ]),
    bar(number + 1, secondStartSeconds, refrainEnding),
  ]
}

const eMajor = [eOpen, bOpen, gFirst, lowEOpen]
const upperAm = [note(2, 5, ring), note(3, 5, ring), aOpen]

// Cue times are approximate. Notation and rhythms are from the six-line TAB in the video.
export const shinIzumiVerse = [
  bar(9, 19.5, verseOpening),
  bar(10, 21.8, [
    ...verseAnswer,
    [[48, cSeventh.filter(position => position.string !== 4)], [48, [bFirst]]],
    [[48, [bThird]], [48, [bFirst]]],
  ]),
  bar(11, 24, verseOpening),
  bar(12, 26.3, lowEAnswer),
  bar(13, 28.6, verseBassVariation),
  bar(14, 30.8, lowEAnswer),
  bar(15, 33.1, verseBassVariation),
  bar(16, 35.3, [
    [[48, held(aMinor)], [48, [bFirst]]],
    [[24, [bThird]], [48, [bFirst], 'pull-off'], [24, eMajor]],
    [[24, held(eMajor)], [24, [gFirst]], [48, [bOpen]]],
    [[48, [eOpen, bOpen, gFirst, dOpen], 'strum-down'], [48, [lowEOpen]]],
  ]),
  ...shinIzumiChorusPair(17, 37.6, 39.9),
  bar(19, 42.1, [
    ...refrainOpening,
    [[48, eSeventh], [48, [dSecond], 'slide-end']],
    [[48, [note(1, 5, pinky), note(2, 3, index), note(3, 4, middle)]], [48, [lowEOpen]]],
  ]),
  bar(20, 44.4, [
    [[24, [note(1, 3, index), ...upperAm]], [48, [note(1, 5, pinky)], 'hammer-on'], [24, [note(1, 3, index)]]],
    [[24, [aMute]], [72, [note(1, 5, pinky), ...upperAm]]],
    [[24, [eOpen, lowEThird]], [24, [bThird]], [24, [lowEMute]], [48, cSeventh]],
    [[24, cSeventh, 'strum-down'], [48, cSeventh, 'strum-up']],
  ]),
]
