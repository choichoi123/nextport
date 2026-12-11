import assert from 'node:assert/strict'
import test from 'node:test'
import { createGuitarStudyPdf, guitarPdfFilename, paginateGuitarPdf } from '../lib/guitar-pdf.mjs'
import { getCuratedGuitarScore } from '../lib/guitar-study.mjs'

test('the printable score retains all 22 original occurrences on two pages', () => {
  const score = getCuratedGuitarScore('tIl3YVEWF4c')
  const pages = paginateGuitarPdf(score.measures)
  assert.deepEqual(pages.map(page => page.flatMap(row => row.sections.map(part => part.measure))), [
    score.measures.slice(0, 12), score.measures.slice(12),
  ])
  assert.equal(guitarPdfFilename(score.title), 'SpongeBob SquarePants OST - Fingerstyle - TAB.pdf')
})

test('long and partial AI readings retain every step and their original positions', () => {
  const steps = Array.from({ length: 128 }, (_, index) => ({
    beat: Math.floor(index / 32) + 1,
    notes: [{ string: 1, fret: index % 2 ? '<19>' : '10', finger: '약' }],
  }))
  const measures = [
    { number: 5, startSeconds: 10, partial: true, steps: steps.slice(0, 2) },
    { number: 7, startSeconds: 15, steps },
    { number: 7, startSeconds: 20, steps: [{ beat: 4, notes: [], rest: true }] },
  ]
  const pages = paginateGuitarPdf(measures)
  const rows = pages.flat()
  const sections = rows.flatMap(row => row.sections)
  const long = sections.filter(part => part.measure === measures[1])
  assert.ok(pages.length > 1 && long.length > 1)
  assert.deepEqual(long.flatMap(part => part.steps), steps)
  assert.deepEqual(long.map(part => part.index), steps.slice(0, long.length).map((_, index) => index))
  assert.ok(long.every(part => part.count === long.length))
  assert.equal(sections[0].measure, measures[0])
  assert.equal(sections.at(-1).measure, measures[2])
  assert.equal(sections.at(-1).steps[0].rest, true)
  assert.deepEqual(paginateGuitarPdf([]), [])
  assert.equal(guitarPdfFilename('연습: 기타/곡?'), '연습 기타 곡 - TAB.pdf')
})

function recordPageLabels(t) {
  const labels = []
  const ctx = {
    fillText: value => labels.push(value),
    measureText: value => ({ width: value.length * 4 }),
    scale() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
  }
  const canvas = {
    getContext: () => ctx,
    toBlob: callback => callback(new Blob([Uint8Array.of(0xff, 0xd8, 0xff, 0xd9)])),
  }
  globalThis.document = { createElement: () => canvas }
  t.after(() => { delete globalThis.document })
  return labels
}

test('loaded AI results render with the partial label and source links without network access', async t => {
  const labels = recordPageLabels(t)
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw new Error('PDF should not use the network') })
  const pdf = await createGuitarStudyPdf({
    source: { title: 'Practice', sourceUrl: 'https://www.youtube.com/watch?v=Z0YrlJ9Pw4M', license: 'cc-by' },
    language: 'en', status: 'interrupted',
    measures: [{ number: 4, startSeconds: 12, partial: true, steps: [{ beat: 1, notes: [{ string: 1, fret: '3' }] }] }],
  })
  assert.equal(pdf.type, 'application/pdf')
  assert.ok(labels.includes('Partial AI draft · Only readable bars are included.'))
  assert.ok(labels.includes('Bar 4 · partial'))
  assert.match(await pdf.text(), /creativecommons\.org\/licenses\/by\/4\.0/)
  assert.equal(fetch.mock.callCount(), 0)
})

test('source-checked PDFs label the intro excerpt and relative capo numbering in both languages', async t => {
  const labels = recordPageLabels(t)
  const source = { title: 'Practice', author: 'Shin Izumi', excerptEndSeconds: 19.5, capoFret: 3 }
  const measures = [{ number: 1, startSeconds: 1, timeSignature: '4/4', steps: [
    { beat: 1, technique: 'arpeggio', notes: [{ string: 1, fret: '10', tied: true }] },
  ] }]

  for (const [language, heading] of [
    ['ko', '4/4 · 원본 대조 · 도입부 발췌 · 카포 3프렛 (프렛 번호는 카포 기준)'],
    ['en', '4/4 · Source-checked intro excerpt · Capo at fret 3 (fret numbers relative to capo)'],
  ]) {
    labels.length = 0
    await createGuitarStudyPdf({ source, measures, language, status: 'curated' })
    assert.ok(labels.includes(heading))
    assert.ok(labels.includes('(10)'))
    assert.ok(labels.includes('arp.'))
  }
})

test('the full Shin Izumi PDF preserves every bar and renders the ending and tab techniques', async t => {
  const labels = recordPageLabels(t)
  const { measures, ...source } = getCuratedGuitarScore('i4TNs-BjiYE')
  const pages = paginateGuitarPdf(measures)
  assert.ok(pages.length > 1)
  assert.deepEqual([...new Set(pages.flatMap(page => page.flatMap(row => row.sections.map(part => part.measure))))], measures)
  await createGuitarStudyPdf({ source, measures, language: 'ko', status: 'curated' })
  assert.ok(labels.includes('4/4 · 원본 대조 악보 · 카포 3프렛 (프렛 번호는 카포 기준)'))
  assert.ok(labels.includes('마디 53'))
  for (const symbol of ['0<12>', '1<13>', 'TH', '↑', '↓']) assert.ok(labels.includes(symbol))
  assert.ok(!labels.some(label => label.includes('도입부 발췌')))
})
