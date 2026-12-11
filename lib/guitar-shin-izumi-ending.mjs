import { fourBeatBar as bar, tabNote as note } from './guitar-score-notation.mjs'

const index = '검'
const middle = '중'
const ring = '약'
const pinky = '새'
const thumb = '엄'
const openA = note(5, 0)
const openE = note(6, 0)
const lowF = note(6, 1, thumb)
const firstB = note(2, 1, index)
const secondG = note(3, 2, middle)
const thirdA = note(5, 3, ring)
const eBass = [note(3, 1, index), note(4, 0), note(5, 2, middle), openE]
const fBass = [firstB, secondG, note(4, 3, ring), lowF]
const c7 = [note(1, 0), firstB, note(3, 3, pinky)]
const highFifth = [1, 2, 3].map(string => note(string, 5, ring))
const highF = [...highFifth, note(4, 3, index)]
const am7 = [2, 3, 4, 6].map(string => note(string, 5, index))
const mutedAm7 = [2, 3, 4, 6].map(string => note(string, 'x'))
const held = position => ({ ...position, tied: true })

// The video shows bars 51–53 together on its last system.
export const shinIzumiEnding = [
  bar(45, 101, [
    [[24, [note(1, 3, index), note(2, 5, ring), note(3, 5, ring), openA]],
      [48, [note(1, 5, pinky)], 'hammer-on'], [24, [note(1, 3, index)]]],
    [[24, [note(5, 'x')]], [24, [...highFifth, openA]], [48, [note(1, 3, index)], 'pull-off']],
    [[48, [note(1, 5, ring), note(2, 5, ring), thirdA], 'slide-start'],
      [48, [note(1, 8, ring)], 'slide-end']],
    [[24, [note(6, 'x')]], [24, [note(2, 5, ring)], 'slide-start'], [48, [note(2, 3, ring)], 'slide-end']],
  ]),
  bar(46, 103.3, [
    [[48, fBass], [48, [lowF]]],
    [[48, [note(1, 0), ...fBass.slice(0, 3)], 'strum-down'], [48, [openE]]],
    [[24, eBass], [48, [secondG], 'hammer-on'], [24, [note(2, 0)]]],
    [[24, []], [24, [note(2, 3, ring)]], [24, []], [24, [firstB]]],
  ]),
  bar(47, 105.55, [
    [[24, [openA]], [24, [note(4, 2, middle)]], [24, [note(3, 2, ring)]], [24, [firstB]]],
    [[24, [note(5, 'x')]], [24, [note(3, 'x')]], [48, [note(5, 2, middle)]]],
    [[24, [thirdA]], [24, [note(2, 3, pinky), note(3, 3, pinky), note(4, 2, index)]],
      [24, []], [24, [thirdA]]],
    [[48, c7], [48, [openE]]],
  ]),
  bar(48, 107.8, [
    [[48, highF], [24, [note(4, 3, index)]], [24, highFifth]],
    [[24, []], [72, highF]],
    [[48, [note(2, 3, middle), note(3, 4, ring), note(4, 2, index)]],
      [24, [note(6, 'x')]], [24, [openE]]],
    [[24, [note(3, 5, index), note(4, 5, index)], 'slide-start'],
      [48, [note(3, 7, index), note(4, 7, index)], 'slide-end'], [24, [note(1, 0)]]],
  ]),
  bar(49, 110.05, [
    [[24, [held(note(1, 0)), note(6, 5, index)]], [24, [note(4, 5, index)]],
      [24, [note(3, 5, index)]], [24, [note(2, 5, index)]]],
    [[24, []], [24, [note(6, 5, index)], 'slide-start'], [48, [note(6, 4, index)], 'slide-end']],
    [[24, [note(6, 3, index)]], [24, [note(2, 3, index), note(3, 3, index), note(4, 3, index)]],
      [24, []], [24, [thirdA]]],
    [[48, c7], [48, [openE]]],
  ]),
  bar(50, 112.35, [
    [[48, fBass], [24, [lowF]], [24, [note(3, 0)]]],
    [[24, [secondG], 'hammer-on'], [24, [firstB]], [48, [lowF]]],
    [[16, [openE]], [16, [note(4, 0)]], [16, [note(3, 1, index)]],
      [16, [note(2, 0)]], [16, [note(2, 3, ring)], 'hammer-on'], [16, [note(2, 5, ring)], 'slide-end']],
    [[24, [note(1, 3, index)]], [24, [note(1, 5, ring)], 'slide-start'],
      [24, [note(1, 7, ring)], 'slide-end'], [24, [note(1, 8, pinky)]]],
  ]),
  bar(51, 114.6, [
    [[24, [held(note(1, 8, pinky)), openA]], [24, [note(3, 5, index)]],
      [24, [note(2, 5, index)]], [24, [note(1, 8, pinky)]]],
    [[24, []], [24, [note(1, 7, ring), note(2, 5, index), note(3, 5, index), openA]],
      [24, [note(1, 8, pinky)], 'hammer-on'], [24, []]],
    [[16, [note(1, 8, index), note(2, 8, index), note(3, 9, middle), note(4, 8, index)]],
      [16, [note(1, 10, pinky)], 'hammer-on'], [32, [note(1, 8, index)], 'pull-off'],
      [32, [note(2, 10, pinky)]]],
    [[32, [note(2, 8, index)], 'pull-off'], [32, [note(3, 9, middle)]], [32, [note(4, 8, index)]]],
  ]),
  bar(52, 116.85, [
    [[48, fBass], [24, [lowF]], [24, [note(3, 0)]]],
    [[24, [secondG], 'hammer-on'], [24, [firstB]], [48, [lowF]]],
    [[48, [note(2, 3, ring), note(3, 1, index), note(4, 0), openE]], [24, [openE]], [24, [firstB]]],
    [[24, [note(6, 'x')]], [72, [note(2, 3, ring), note(3, 1, index), note(4, 0), openE]]],
  ]),
  bar(53, 119.1, [
    [[24, am7, 'strum-down'], [24, am7, 'strum-up'], [48, mutedAm7]],
    [[48, mutedAm7], [24, am7, 'strum-down'], [24, am7, 'strum-up']],
    [[192, am7.map(held), 'let-ring']],
  ]),
]
