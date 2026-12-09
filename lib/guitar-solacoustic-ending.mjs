import { verseMeasures } from './guitar-solacoustic-verse.mjs'
import { middleMeasures } from './guitar-solacoustic-middle.mjs'
import { tabNote as note } from './guitar-score-notation.mjs'

function event(beat, onsetTicks, durationTicks, notes, technique) {
  return {
    beat, onsetTicks, ...(durationTicks !== null && { durationTicks }), notes,
    ...(!notes.length && { rest: true }), ...(technique && { technique }),
  }
}

function repeat(measures, original, number, startSeconds) {
  return { ...measures.find(bar => bar.number === original), number, startSeconds }
}

const bar8 = verseMeasures.find(bar => bar.number === 8)
const bar14 = middleMeasures.find(bar => bar.number === 14)
const inner13 = [note(2, 13, '검'), note(3, 13, '검')]
const upper16 = note(1, 16, '새')
const upper14 = note(1, 14, '중')
const upper7 = note(1, 7, '중')
const muteD = note(4, 'x')
const muteA = note(5, 'x')

export const endingMeasures = [
  repeat(verseMeasures, 7, 16, 56.3),
  repeat(verseMeasures, 8, 17, 60.0),
  repeat(verseMeasures, 9, 18, 63.7),
  {
    number: 19, startSeconds: 67.4, timeSignature: '4/4',
    steps: [
      ...bar14.steps.filter(step => step.beat <= 2),
      event(3, 192, 32, [upper16, ...inner13]),
      event(3, 224, 16, [upper16]),
      event(3, 240, 32, [upper14, ...inner13]),
      event(3, 272, 16, [upper16]),
      event(4, 288, 48, [upper14, ...inner13], 'slide-out-down'),
      event(4, 336, 48, [note(3, 'x')]),
    ],
  },
  repeat(middleMeasures, 15, 20, 71.1),
  {
    number: 21, startSeconds: 74.7, timeSignature: '4/4',
    steps: [
      ...bar8.steps.filter(step => step.onsetTicks < 176),
      event(2, 176, 16, []),
      event(3, 192, 32, [upper7, note(4, 9, '약')]),
      event(3, 224, 16, [note(1, 6, '검')]),
      event(3, 240, 32, [upper7, muteD]),
      event(3, 272, 16, [note(1, 9, '새')]),
      // The 3rd string sustains independently under the next high note.
      event(4, 288, null, [upper7, note(3, 8, '약')], 'let-ring'),
      event(4, 336, 48, [note(1, 11, '약')]),
    ],
  },
  {
    number: 22, startSeconds: 78.4, timeSignature: '4/4',
    steps: [
      // The upper voice bends a semitone over the separate lower rhythm.
      event(1, 0, null, [note(1, 11, '약'), note(6, 0)], 'bend-half'),
      event(1, 48, 48, [muteD]),
      event(2, 96, 48, [note(4, 9, '약')], 'vibrato'),
      event(2, 144, 32, [muteD]),
      event(2, 176, 16, [muteA]),
      event(3, 192, 48, [note(5, 7, '검')], 'vibrato'),
      event(3, 240, 24, [muteA]),
      event(3, 264, 24, [muteD]),
      event(4, 288, 96, []),
    ],
  },
]
