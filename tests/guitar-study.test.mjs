import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getCuratedGuitarScore, groupGuitarMeasures, mergeGuitarScanMeasures, moveGuitarScorePosition, parseYouTubeVideoId } from '../lib/guitar-study.mjs'

const id = 'tIl3YVEWF4c'

// An original, single-beat exercise with one interval and a resolving open string.
function practiceBar(number, startSeconds) {
  return { number, startSeconds, timeSignature: '1/4', steps: [
    { beat: 1, onsetTicks: 0, durationTicks: 48, notes: [
      {string: 5, fret: '3', finger: '약', fingerSource: 'printed'},
      {string: 3, fret: '0'},
    ] },
    { beat: 1, onsetTicks: 48, durationTicks: 48, notes: [{string: 2, fret: '0'}] },
  ] }
}

test('matching complete bars share one sheet and retain all original numbers and start times', () => {
  const first = practiceBar(1, 2)
  const middle = practiceBar(2, 5)
  middle.steps[1].notes[0].string = 1
  const repeat = practiceBar(3, 9)
  repeat.steps[0].notes.reverse()
  const groups = groupGuitarMeasures([first, middle, repeat, practiceBar(1, 70)])
  assert.deepEqual(groups.map(bars => bars.map(b => [b.number, b.startSeconds])), [[[1, 2], [3, 9], [1, 70]], [[2, 5]]])
  assert.equal(repeat.steps[0].notes[0].string, 3, 'comparison must not mutate the source')
})

test('partial or unverified rhythm, changed beat, note, technique or fingering keep bars apart', () => {
  const original = practiceBar(1, 0)
  for (const change of [
    bar => { bar.partial = true },
    bar => { delete bar.timeSignature },
    bar => { delete bar.steps[0].durationTicks },
    bar => { bar.steps[0].durationTicks = 24; bar.steps[1].onsetTicks = 24; bar.steps[1].durationTicks = 72 },
    bar => { bar.steps[1].durationTicks = 36 },
    bar => { bar.steps[0].onsetTicks = 12 },
    bar => { bar.timeSignature = '2/8' },
    bar => { bar.steps[1].beat = 2 },
    bar => { bar.steps[0].technique = 'slide' },
    bar => { bar.steps[0].notes[0].fret = '4' },
    bar => { bar.steps[0].notes[0].finger = '중' },
    bar => { bar.steps[0].notes[0].fingerSource = 'suggested' },
    bar => { bar.steps[0].notes.pop() },
  ]) {
    const other = practiceBar(3, 10)
    change(other)
    assert.equal(groupGuitarMeasures([original, other]).length, 2)
  }
  for (const unverified of [{...original, partial: true}, {...original, timeSignature: undefined}]) {
    assert.equal(groupGuitarMeasures([unverified, {...unverified, number: 10}]).length, 2)
  }
})

test('re-reading the same video instant is deduped while a later performance stays selectable', () => {
  const clipped = {...practiceBar(4, 31), partial: true}
  const complete = practiceBar(4, 30)
  const returnToBar = practiceBar(4, 75)
  const merged = mergeGuitarScanMeasures([clipped], [complete, returnToBar])
  assert.deepEqual(merged, [complete, returnToBar])
  assert.deepEqual(mergeGuitarScanMeasures([{ ...clipped, startSeconds: 30.45 }], [complete]), [complete])
  assert.deepEqual(mergeGuitarScanMeasures(merged, [returnToBar]), merged)
  const repeatedInOneSecond = [practiceBar(4, 30), practiceBar(4, 31)]
  assert.equal(mergeGuitarScanMeasures([clipped], repeatedInOneSecond).length, 2)
  assert.equal(mergeGuitarScanMeasures([complete], [practiceBar(4, 29.8), practiceBar(4, 30.5)]).length, 3)
  const conflicting = practiceBar(4, 30)
  conflicting.steps[0].notes[0].fret = '9'
  assert.equal(mergeGuitarScanMeasures([complete], [conflicting])[0].partial, true)
})

test('conflicting full readings stay partial across rescans even without a time signature or note lengths', () => {
  function withoutRhythm() {
    const bar = practiceBar(6, 30)
    delete bar.timeSignature
    for (const step of bar.steps) {
      delete step.onsetTicks
      delete step.durationTicks
    }
    return bar
  }
  for (const change of [
    bar => { bar.steps.pop() },
    bar => { bar.steps[0].notes.pop() },
    bar => { bar.steps[0].notes[0].string = 4 },
    bar => { bar.steps[0].notes[0].fret = '4' },
    bar => { bar.steps[0].technique = 'hammer-on' },
    bar => { bar.steps[0].notes[0].finger = '검' },
    bar => { bar.steps[0].notes[0].fingerSource = 'suggested' },
    bar => { bar.steps[0].beat = 2 },
  ]) {
    const first = withoutRhythm()
    const second = withoutRhythm()
    change(second)
    const result = mergeGuitarScanMeasures([first], [second])
    assert.equal(result.length, 1)
    assert.equal(result[0].partial, true)
    assert.equal(result[0].readingConflict, true)
    assert.equal(mergeGuitarScanMeasures(result, [first])[0].partial, true)
    assert.equal(mergeGuitarScanMeasures(result, [second])[0].partial, true)
    assert.equal(mergeGuitarScanMeasures([first], result)[0].partial, true)
    assert.equal(first.partial, undefined)
  }
  const same = withoutRhythm()
  same.steps[0].notes.reverse()
  const timed = practiceBar(6, 30)
  assert.deepEqual(mergeGuitarScanMeasures([withoutRhythm()], [same]), [withoutRhythm()])
  assert.deepEqual(mergeGuitarScanMeasures([same], [timed]), [timed])
})

test('score arrows and next/previous use unique bars and preserve the selected source occurrence within a bar', () => {
  const different = practiceBar(2, 8)
  different.steps[0].technique = 'slide'
  const groups = groupGuitarMeasures([practiceBar(1, 1), different, practiceBar(3, 14)])
  const start = { bar: 0, occurrence: 1, step: 0 }
  assert.equal(moveGuitarScorePosition(groups, start, -1), start)
  const secondStep = moveGuitarScorePosition(groups, start, 1)
  assert.deepEqual(secondStep, { bar: 0, occurrence: 1, step: 1 })
  const nextBar = moveGuitarScorePosition(groups, secondStep, 1)
  assert.deepEqual(nextBar, { bar: 1, occurrence: 0, step: 0 })
  assert.deepEqual(moveGuitarScorePosition(groups, nextBar, -1), { bar: 0, occurrence: 0, step: 1 })
  const last = moveGuitarScorePosition(groups, nextBar, 1)
  assert.equal(moveGuitarScorePosition(groups, last, 1), last)
})

test('YouTube share and playback URLs identify a single video', () => {
  for (const link of [
    'https://www.youtube.com/watch?v=' + id + '&list=PLexample&t=22s',
    'https://m.youtube.com/watch?v=' + id,
    'youtu.be/' + id + '?si=example',
    'https://youtube.com/shorts/' + id,
    'https://youtube.com/live/' + id,
    'https://www.youtube-nocookie.com/embed/' + id,
  ]) assert.equal(parseYouTubeVideoId(link), id, link)
})

test('invalid YouTube paths, playlist-only URLs, credentials and unrelated origins do not select a video', () => {
  for (const link of [
    id, 'https://youtube.com/playlist?list=example', 'https://youtube.com/watch?v=short',
    'https://youtube.com@elsewhere.example/watch?v=' + id, 'https://user@youtube.com/watch?v=' + id,
    'https://www.youtube.com.elsewhere.example/watch?v=' + id,
    'https://www.youtube.com:8080/watch?v=' + id, 'file://youtube.com/watch?v=' + id,
    'https://youtube-nocookie.com/watch?v=' + id, 'https://youtu.be/' + id + '/unrelated',
    'https://youtube.com\\@elsewhere.example/watch?v=' + id, null, {},
  ]) assert.equal(parseYouTubeVideoId(link), null)
})

test('the source-checked score preserves bar order, chord positions, and suggested fingering', () => {
  assert.equal(getCuratedGuitarScore('RIG8W7chpeE'), null)
  const { measures, durationSeconds } = getCuratedGuitarScore(id)
  assert.equal(measures.length, 22)
  assert.deepEqual(measures.map(m => m.number), Array.from({ length: measures.length }, (_, i) => i + 1))
  assert.ok(measures.every((m, i) => m.startSeconds < durationSeconds && (!i || measures[i - 1].startSeconds < m.startSeconds)))
  for (const { steps } of measures) {
    for (const { notes } of steps) {
      assert.equal(new Set(notes.map(n => n.string)).size, notes.length)
      for (const note of notes) {
        assert.ok(note.string >= 1 && note.string <= 6)
        assert.match(note.fret, /^(?:\d+|x|<\d+>)$/)
        if (note.finger) assert.equal(note.fingerSource, 'suggested')
        if (note.fret === '0' || note.fret === 'x' || note.fret.startsWith('<')) assert.equal(note.finger, undefined)
      }
    }
  }
  const groups = groupGuitarMeasures(measures)
  const groupOf = number => groups.find(group => group.some(bar => bar.number === number))
  for (const numbers of [[3, 4, 5], [7, 16], [8, 9, 17, 18], [15, 20]]) {
    assert.deepEqual(groupOf(numbers[0]).map(m => m.number), numbers)
  }
  assert.notEqual(groupOf(5), groupOf(6))
  assert.notEqual(groupOf(5), groupOf(8))
  assert.notEqual(groupOf(14), groupOf(19))
  assert.equal(measures.find(m => m.number === 14).steps.filter(step => step.rest).length, 1)
  const seventh = measures.find(m => m.number === 7).steps
  assert.deepEqual(seventh.map(s => s.beat), [1,1,1,1,2,2,2,3,3,4,4,4])
  assert.deepEqual(seventh[2].notes.map(n => [n.string, n.fret]), [[2, '0'], [5, 'x']])
  assert.equal(seventh[10].notes[0].fret, '<19>')
  const tenth = measures.find(m => m.number === 10).steps
  assert.deepEqual(tenth[8].notes.map(n => [n.string, n.fret]), [[1,'9'], [4,'9']])
})

test('Shin Izumi score keeps all 53 bars, their cues, repeats, and ending in source order', () => {
  const score = getCuratedGuitarScore('i4TNs-BjiYE')
  assert.equal(score.capoFret, 3)
  assert.equal(score.author, 'Shin Izumi')
  assert.deepEqual(score.measures.map(bar => bar.number), Array.from({ length: 53 }, (_, index) => index + 1))
  assert.ok(score.measures.at(-1).startSeconds < score.barLoopEndSeconds)
  assert.ok(score.barLoopEndSeconds <= score.durationSeconds)
  assert.equal(score.excerptEndSeconds, undefined)
  const groups = groupGuitarMeasures(score.measures)
  assert.ok(groups.some(group => [17, 21].every(number => group.some(bar => bar.number === number))))
  const [first, second, , , fifth, sixth, , eighth] = score.measures
  assert.deepEqual(first.steps[0].notes.map(({ string, fret }) => [string, fret]), [[1, '3'], [2, '1'], [3, '2'], [6, '1']])
  assert.equal(first.steps[1].rest, true)
  assert.ok(second.steps[0].notes.every(note => note.tied))
  assert.deepEqual(second.steps.filter(step => step.beat === 3).slice(0, 3).map(step => step.notes[0].string), [3, 3, 3])
  assert.deepEqual(fifth.steps[0].notes.map(({ string, fret }) => [string, fret]), [[2, '1'], [3, '2'], [4, '3'], [6, '1']])
  assert.equal(fifth.steps.at(-1).notes[0].fret, sixth.steps[0].notes[0].fret)
  assert.deepEqual(sixth.steps[0].notes.map(note => Boolean(note.tied)), [true, false])
  assert.deepEqual(eighth.steps[0].notes.map(note => note.string), [2, 3, 4, 6])
  const harmonics = score.measures[36].steps.find(step => step.technique === 'tap-harmonic')
  assert.deepEqual(harmonics.notes.map(note => note.fret), ['0<12>', '0<12>', '1<13>', '0<12>', '2<14>', '0<12>'])
  const ending = score.measures.at(-1).steps
  assert.deepEqual(ending.slice(0, 2).map(step => step.technique), ['strum-down', 'strum-up'])
  assert.ok(ending.at(-1).notes.every(note => note.tied))
  for (const [index, bar] of score.measures.entries()) {
    assert.ok(!index || score.measures[index - 1].startSeconds < bar.startSeconds)
    let ticks = 0
    for (const step of bar.steps) {
      assert.equal(step.onsetTicks, ticks)
      assert.equal(step.beat, Math.floor(ticks / 96) + 1)
      ticks += step.durationTicks
      assert.equal(new Set(step.notes.map(note => note.string)).size, step.notes.length)
      for (const note of step.notes) {
        assert.ok(note.string >= 1 && note.string <= 6)
        assert.match(note.fret, /^(?:x|\d+(?:<\d+>)?|<\d+>)$/)
        if (/^(?:0(?:<\d+>)?|x|<\d+>)$/.test(note.fret)) assert.equal(note.finger, undefined)
        else assert.equal(note.fingerSource, 'suggested')
      }
    }
    assert.equal(ticks, 384)
  }
})
