import { formatVideoTime } from './guitar-video-loop.mjs'
import { createGuitarPdfDocument, GUITAR_PDF_PAGE_HEIGHT as HEIGHT, GUITAR_PDF_PAGE_WIDTH as WIDTH } from './guitar-pdf-document.mjs'

const LEFT = 43
const RIGHT = WIDTH - 39
const TAB_START = LEFT + 26
const FIRST_ROW = 118
const FOOTER_TOP = 767
const RESOLUTION = 3
const SANS = 'system-ui, "Malgun Gothic", "Yu Gothic", sans-serif'
const MONO = 'ui-monospace, Consolas, monospace'
const INK = '#192725'
const MUTED = '#465754'
const PAPER = '#ffffff'
const TECHNIQUES = {
  'hammer-on': 'H', 'pull-off': 'P', 'slide-start': 'sl.', 'slide-end': '↗', slide: 'sl.',
  'slide-out-down': 'sl↓', vibrato: '~', bend: 'B', 'bend-half': '½B',
  release: 'rel.', tap: 'T', 'let-ring': 'l.r.', arpeggio: 'arp.',
  'strum-down': '↑', 'strum-up': '↓', 'tap-harmonic': 'TH', staccato: '•',
}
const FINGER_ABBREVIATIONS = { 엄: 'T', 검: 'I', 중: 'M', 약: 'R', 새: 'P' }

const copy = {
  ko: {
    title: '기타 타브 악보', score: '6줄 기타 TAB', curated: '원본 대조 악보', draft: 'AI 연습용 초안 · 원본과 대조해 주세요.',
    excerpt: '원본 대조 · 도입부 발췌', capo: fret => `카포 ${fret}프렛 (프렛 번호는 카포 기준)`,
    partialDraft: 'AI 부분 악보 · 판독한 마디만 표시합니다.', bar: '마디', clipBar: '구간 내 마디', partialBar: '일부', fingers: '운지', rest: '쉼',
    note: '같은 세로 열의 음은 함께 연주합니다. 왼손 운지는 원본 표기를 진하게 표시합니다.',
    arrangedNote: '같은 열의 음은 함께 연주합니다. 펼쳐 치기와 스트로크는 기호를 따릅니다. 왼손 운지는 연습용 추천입니다.',
    handLegend: '왼손 운지  엄 엄지 · 검 검지 · 중 중지 · 약 약지 · 새 새끼손가락',
    symbolLegend: '× 뮤트 · < > 하모닉스 · ~ 비브라토 · H 해머온 · P 풀오프 · sl. 슬라이드 · ½B 반음 벤딩',
    arrangedLegend: '( ) 이어 울림 · arp. 펼쳐 치기 · ↑ 다운 · ↓ 업 · TH 탭 하모닉스 · • 스타카토',
    original: '원본 연주 영상', publisher: '편곡자 악보', license: 'CC BY 라이선스',
  },
  en: {
    title: 'Guitar Tablature', score: 'Six-string guitar TAB', curated: 'Source-checked TAB', draft: 'AI practice draft · Check against the original.',
    excerpt: 'Source-checked intro excerpt', capo: fret => `Capo at fret ${fret} (fret numbers relative to capo)`,
    partialDraft: 'Partial AI draft · Only readable bars are included.', bar: 'Bar', clipBar: 'Clip bar', partialBar: 'partial', fingers: 'L. hand', rest: 'Rest',
    note: 'Play notes in the same column together. Bold left-hand fingers appear in the original.',
    arrangedNote: 'Play notes in one column together unless marked for arpeggio or strumming. Fingerings are suggestions.',
    handLegend: 'Left hand  T thumb · I index · M middle · R ring · P pinky',
    symbolLegend: '× mute · < > harmonic · ~ vibrato · H hammer-on · P pull-off · sl. slide · ½B half-step bend',
    arrangedLegend: '( ) held · arp. arpeggio · ↑ downstroke · ↓ upstroke · TH tapped harmonic · • staccato',
    original: 'Original video', publisher: 'Arranger’s score', license: 'CC BY license',
  },
}

const STAFF_WIDTH = RIGHT - TAB_START
const ROW_PADDING = 12

function fretLabel(note) {
  const fret = note.fret === 'x' ? '×' : String(note.fret)
  return note.tied ? `(${fret})` : fret
}

function columnWidth(step) {
  if (step.rest) return 22
  if (step.notes.some(note => fretLabel(note).length >= 5)) return 32
  return step.notes.some(note => fretLabel(note).length >= 3) ? 24 : 14
}

function splitMeasure(measure) {
  const chunks = []
  let chunk = { steps: [], width: 0 }
  for (const step of measure.steps) {
    const width = columnWidth(step)
    if (chunk.width + width > STAFF_WIDTH - 2 * ROW_PADDING) {
      chunks.push(chunk)
      chunk = { steps: [], width: 0 }
    }
    chunk.steps.push(step)
    chunk.width += width
  }
  if (chunk.steps.length) chunks.push(chunk)
  return chunks.map((part, index) => ({ ...part, measure, index, count: chunks.length }))
}

// Long readings continue on a new line without shrinking the TAB.
export function paginateGuitarPdf(measures) {
  const sections = measures.flatMap(splitMeasure)
  const pages = []
  let page = []
  let y = FIRST_ROW
  for (let index = 0; index < sections.length; index++) {
    const first = sections[index]
    const second = sections[index + 1]
    const canPair = section => section?.count === 1 && section.width <= STAFF_WIDTH / 2 - 2 * ROW_PADDING
    const pair = canPair(first) && canPair(second) ? [first, second] : [first]
    if (pair.length === 2) index++
    const fingers = Math.max(1, ...pair.flatMap(section => section.steps.map(step => step.notes.filter(note => note.finger).length)))
    const rowHeight = 108 + 8 * Math.max(0, fingers - 2)
    if (y + rowHeight > FOOTER_TOP && page.length) {
      pages.push(page)
      page = []
      y = FIRST_ROW
    }
    page.push({ y, sections: pair })
    y += rowHeight
  }
  if (page.length) pages.push(page)
  return pages
}

function write(ctx, value, x, y, { size = 9, weight = 400, font = SANS, color = INK, align = 'left' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.fillText(value, x, y)
}

function rule(ctx, x1, y1, x2, y2, { color = '#676f6d', width = 0.55 } = {}) {
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

function fit(ctx, value, width) {
  if (ctx.measureText(value).width <= width) return value
  const letters = Array.from(value)
  while (letters.length && ctx.measureText(letters.join('') + '…').width > width) letters.pop()
  return letters.join('') + '…'
}

function renderBar(ctx, section, left, right, y, text, english) {
  const { measure, steps, index, count } = section
  const heading = [
    (measure.numberPrinted === false ? text.clipBar : text.bar) + ' ' + measure.number,
    count > 1 ? `(${index + 1}/${count})` : '',
    measure.partial ? '· ' + text.partialBar : '',
  ].filter(Boolean).join(' ')
  write(ctx, heading, left + 10, y + 13, { weight: 700 })
  if (!measure.cueApproximate && Number.isFinite(measure.startSeconds)) {
    write(ctx, formatVideoTime(measure.startSeconds), right - 8, y + 13, { color: MUTED, size: 8, align: 'right' })
  }

  const weights = steps.map(step => 1 + Math.min(1, (step.durationTicks ?? 32) / 96) * 0.65)
  const total = weights.reduce((sum, value) => sum + value, 0)
  const surplus = right - left - 2 * ROW_PADDING - section.width
  let x = left + ROW_PADDING
  steps.forEach((step, i) => {
    const width = columnWidth(step) + surplus * weights[i] / total
    const center = x + width / 2
    x += width
    if (step.beat && step.beat !== steps[i - 1]?.beat) {
      write(ctx, String(step.beat), center, y + 27, { size: 7, color: MUTED, align: 'center' })
    }
    if (TECHNIQUES[step.technique]) {
      write(ctx, TECHNIQUES[step.technique], center, y + 38, { size: 7, color: MUTED, align: 'center' })
    }
    if (step.rest) {
      ctx.fillStyle = PAPER
      ctx.fillRect(center - 9, y + 57, 18, 11)
      write(ctx, text.rest, center, y + 65, { size: 8, color: MUTED, align: 'center' })
    }
    const notes = [...step.notes].sort((a, b) => a.string - b.string)
    let fingerIndex = 0
    for (const note of notes) {
      const fret = fretLabel(note)
      const row = y + 46 + (note.string - 1) * 8
      const size = fret.length >= 3 ? 8 : 10
      ctx.font = `700 ${size}px ${MONO}`
      const width = ctx.measureText(fret).width + 1.5
      ctx.fillStyle = PAPER
      ctx.fillRect(center - width / 2, row - 4.5, width, 9)
      write(ctx, fret, center, row + 3, { weight: 700, size, font: MONO, align: 'center' })
      if (note.finger) {
        write(ctx, english ? FINGER_ABBREVIATIONS[note.finger] : note.finger, center, y + 98 + 8 * fingerIndex, {
          weight: note.fingerSource === 'printed' ? 700 : 400, size: 8, align: 'center',
        })
        fingerIndex++
      }
    }
  })
}

function renderRow(ctx, { y, sections }, text, english, finalRow) {
  const middle = (TAB_START + RIGHT) / 2
  const borders = sections.length === 2 ? [TAB_START, middle, RIGHT] : [TAB_START, RIGHT]
  for (let i = 0; i < 6; i++) {
    const row = y + 46 + i * 8
    rule(ctx, TAB_START, row, RIGHT, row)
    write(ctx, String(i + 1), TAB_START - 8, row + 3, { size: 7, color: MUTED, align: 'right' })
  }
  for (const border of borders) rule(ctx, border, y + 46, border, y + 86, { color: INK, width: 0.75 })
  if (finalRow) rule(ctx, RIGHT - 3, y + 46, RIGHT - 3, y + 86, { color: INK, width: 0.75 })
  write(ctx, text.fingers, TAB_START - 6, y + 98, { size: 7, color: MUTED, align: 'right' })
  sections.forEach((section, index) => renderBar(ctx, section, borders[index], borders[index + 1], y, text, english))
}

function renderPage(ctx, page, { source, status, language, pageNumber, total }) {
  const english = language === 'en'
  const text = copy[english ? 'en' : 'ko']
  const checked = status === 'curated'
  const excerpt = checked && Number.isFinite(source.excerptEndSeconds)
  const capo = checked && source.capoFret > 0 && text.capo(source.capoFret)
  const arrangedNotation = excerpt || capo
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  ctx.font = `700 22px ${SANS}`
  write(ctx, fit(ctx, source.title || text.title, RIGHT - LEFT), LEFT, 52, { size: 22, weight: 700 })
  ctx.font = `400 10px ${SANS}`
  write(ctx, fit(ctx, [text.score, source.author].filter(Boolean).join(' · '), RIGHT - LEFT), LEFT, 72, { size: 10 })
  const meter = page[0].sections[0].measure.timeSignature
  const uniformMeter = meter && page.every(row => row.sections.every(section => section.measure.timeSignature === meter))
  const tag = checked ? (excerpt ? text.excerpt : text.curated)
    : ['partial', 'interrupted'].includes(status) ? text.partialDraft : text.draft
  write(ctx, [uniformMeter && meter, tag, capo].filter(Boolean).join(' · '), LEFT, 89, { size: 8.5, color: MUTED })
  rule(ctx, LEFT, 98, RIGHT, 98, { color: INK, width: 0.8 })
  write(ctx, arrangedNotation ? text.arrangedNote : text.note, LEFT, 111, { size: 8.5, color: MUTED })

  page.forEach((row, index) => renderRow(ctx, row, text, english, !excerpt && pageNumber === total && index === page.length - 1))

  rule(ctx, LEFT, FOOTER_TOP, RIGHT, FOOTER_TOP, { color: '#cbd3d1' })
  write(ctx, text.handLegend, LEFT, 781, { size: 8 })
  write(ctx, text.symbolLegend, LEFT, 795, { size: 8 })
  if (arrangedNotation) write(ctx, text.arrangedLegend, LEFT, 808, { size: 8 })
  const linkBaseline = arrangedNotation ? 827 : 815
  write(ctx, pageNumber + ' / ' + total, RIGHT, linkBaseline, { size: 9, align: 'right', color: MUTED })
  const links = [
    [text.original, source.sourceUrl],
    [text.publisher, source.sheetUrl],
    [text.license, source.license === 'cc-by' ? 'https://creativecommons.org/licenses/by/4.0/' : null],
  ]
  let x = LEFT
  return links.filter(([, url]) => url).map(([label, url]) => {
    write(ctx, label, x, linkBaseline, { size: 9, weight: 700 })
    const width = ctx.measureText(label).width
    rule(ctx, x, linkBaseline + 2, x + width, linkBaseline + 2, { color: INK, width: 0.45 })
    const link = { url, x, y: linkBaseline - 12, width, height: 16 }
    x += width + 22
    return link
  })
}

export async function createGuitarStudyPdf({ source, status, measures, language, signal }) {
  const pages = paginateGuitarPdf(measures)
  if (!pages.length) throw new Error('No score pages')
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(WIDTH * RESOLUTION)
  canvas.height = Math.round(HEIGHT * RESOLUTION)
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.scale(canvas.width / WIDTH, canvas.height / HEIGHT)
  const images = []
  try {
    for (const [index, page] of pages.entries()) {
      signal?.throwIfAborted()
      const links = renderPage(ctx, page, { source, status, language, pageNumber: index + 1, total: pages.length })
      const jpeg = await new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PDF page could not be rendered')), 'image/jpeg', 0.94)
      })
      images.push({ bytes: new Uint8Array(await jpeg.arrayBuffer()), width: canvas.width, height: canvas.height, links })
    }
    signal?.throwIfAborted()
    return createGuitarPdfDocument(images)
  } finally {
    canvas.width = canvas.height = 1
  }
}

export function guitarPdfFilename(title) {
  const clean = String(title || '').replace(/\s+\(TAB\)\s*$/i, '')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  return (Array.from(clean).slice(0, 85).join('').replace(/[. ]+$/, '') || 'Guitar Study') + ' - TAB.pdf'
}
