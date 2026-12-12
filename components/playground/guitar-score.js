import { useEffect, useMemo, useRef, useState } from 'react'
import { groupGuitarMeasures, moveGuitarScorePosition } from '@/lib/guitar-study.mjs'
import styles from '@/styles/guitar-score.module.css'

const STRINGS = [1, 2, 3, 4, 5, 6]
const FINGERS = {
  엄: ['엄지', 'Thumb', 'T'], 검: ['검지', 'Index', 'I'], 중: ['중지', 'Middle', 'M'],
  약: ['약지', 'Ring', 'R'], 새: ['새끼', 'Pinky', 'P'],
}
const TECHNIQUES = {
  arpeggio: ['아르페지오', 'Arpeggio'],
  'strum-down': ['다운 스트로크', 'Downstroke'],
  'strum-up': ['업 스트로크', 'Upstroke'],
  'tap-harmonic': ['탭 하모닉스', 'Tapped harmonic'],
  staccato: ['스타카토', 'Staccato'],
  'hammer-on': ['해머온', 'Hammer-on'], 'pull-off': ['풀오프', 'Pull-off'],
  'slide-start': ['슬라이드 시작', 'Start slide'], 'slide-end': ['슬라이드 도착', 'End slide'],
  'slide-out-down': ['낮은 프렛 쪽으로 미끄러져 떼기', 'Slide down and release'],
  slide: ['슬라이드', 'Slide'], harmonic: ['하모닉스', 'Harmonic'], vibrato: ['비브라토', 'Vibrato'],
  bend: ['벤딩', 'Bend'], 'bend-half': ['반음 벤딩', 'Half-step bend'],
  release: ['벤딩 해제', 'Release bend'], tap: ['태핑', 'Tap'], 'let-ring': ['울림 유지', 'Let ring'],
}

function describeNote(note, en) {
  const description = describeFret(note, en)
  return note.tied ? description + (en ? ' · held' : ' · 이어 울림') : description
}

function describeFret(note, en) {
  const { string, fret, finger, fingerSource } = note
  const stringName = en ? 'String ' + string : string + '번 줄'
  if (fret === 'x') return stringName + (en ? ' muted' : ' 뮤트')
  if (fret.startsWith('<')) {
    return stringName + (en ? ' harmonic at fret ' + fret.slice(1, -1) : ' ' + fret.slice(1, -1) + '프렛 하모닉스')
  }
  const tapped = /^(\d+)<(\d+)>$/.exec(fret)
  const positionFret = tapped?.[1] ?? fret
  const position = stringName + (positionFret === '0' ? (en ? ' open' : ' 개방현')
    : en ? ', fret ' + positionFret : ' ' + positionFret + '프렛')
  const harmonic = tapped ? (en ? ' · tap at fret ' + tapped[2] : ' · ' + tapped[2] + '프렛 탭') : ''
  if (!FINGERS[finger]) return position + harmonic
  const fingerName = FINGERS[finger][en ? 1 : 0]
  const provenance = fingerSource === 'printed' ? (en ? 'in score' : '원본') : (en ? 'suggested' : '추천')
  return position + ' (' + fingerName + ' · ' + provenance + ')' + harmonic
}

function barLabel(measure, en) {
  const label = measure.numberPrinted === false
    ? (en ? 'Clip bar ' + measure.number : '구간 내 ' + measure.number + '마디')
    : (en ? 'Bar ' + measure.number : measure.number + '마디')
  return label + (measure.partial ? en ? ' · excerpt' : ' · 일부' : '')
}

function occurrenceLabel(measure, en) {
  const seconds = measure.startSeconds
  const time = !measure.cueApproximate && Number.isFinite(seconds)
    ? ' · ' + Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0') : ''
  return barLabel(measure, en) + time
}

function practiceGroupLabel(bars, en) {
  if (bars.length === 1) return occurrenceLabel(bars[0], en)
  const numbers = [...new Set(bars.map(bar => bar.number))]
  if (numbers.length === 1) {
    return occurrenceLabel(bars[0], en) + (en ? ' · played ' + bars.length + ' times' : ' · ' + bars.length + '회 연주')
  }
  return en ? 'Bars ' + numbers.join(', ') : numbers.join('·') + '마디'
}

export default function GuitarScore({ measures, language = 'ko', onSeek }) {
  const en = language === 'en'
  const groups = useMemo(() => groupGuitarMeasures(measures || []), [measures])
  const [position, setPosition] = useState({ bar: 0, step: 0, occurrence: 0 })
  const viewport = useRef(null)
  const activeButton = useRef(null)
  const gutter = useRef(null)
  const moveFocus = useRef(false)
  const barIndex = Math.min(position.bar, Math.max(0, groups.length - 1))
  const group = groups[barIndex]
  const occurrence = Math.min(position.occurrence, (group?.length || 1) - 1)
  const measure = group?.[occurrence]
  const stepIndex = Math.min(position.step, (measure?.steps.length || 1) - 1)
  const step = measure?.steps[stepIndex]

  useEffect(() => {
    const pane = viewport.current
    const selected = activeButton.current
    if (!pane || !selected) return
    const reveal = () => {
      const bounds = pane.getBoundingClientRect()
      const column = selected.getBoundingClientRect()
      const left = bounds.left + gutter.current.offsetWidth
      if (column.left < left) pane.scrollLeft += column.left - left
      else if (column.right > bounds.right) pane.scrollLeft += column.right - bounds.right
    }
    reveal()
    if (moveFocus.current) selected.focus({ preventScroll: true })
    moveFocus.current = false
    const observer = new ResizeObserver(reveal)
    observer.observe(pane)
    return () => observer.disconnect()
  }, [barIndex, stepIndex, measures])

  if (!step) return null

  function navigate(direction, focusNote = false) {
    const current = { bar: barIndex, occurrence, step: stepIndex }
    const next = moveGuitarScorePosition(groups, current, direction)
    if (next !== current) {
      moveFocus.current = focusNote
      setPosition(next)
    }
  }

  function navigateWithArrows(event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    navigate(event.key === 'ArrowLeft' ? -1 : 1, true)
  }

  const technique = TECHNIQUES[step.technique]?.[en ? 1 : 0] || step.technique
  const orderedNotes = notes => [...notes].sort((a, b) => a.string - b.string)
  const noteSummary = entry => entry.rest ? (en ? 'Rest' : '쉼표')
    : orderedNotes(entry.notes).map(note => describeNote(note, en)).join(' + ')

  return (
    <section className={styles.score} aria-label={en ? 'Practice tablature' : '연습 타브 악보'}>
      <div className={styles.toolbar}>
        <label className={styles.barPicker}>
          {en ? 'Practice bar' : '연습할 마디'}
          <select value={barIndex} onChange={event => setPosition({ bar: Number(event.target.value), step: 0, occurrence: 0 })}>
            {groups.map((bars, i) => <option key={i} value={i}>
              {practiceGroupLabel(bars, en)}
            </option>)}
          </select>
        </label>
        {group.length > 1 && <label className={styles.barPicker}>
          {en ? 'Occurrence in video' : '영상에서 반복된 마디'}
          <select value={occurrence} onChange={event => setPosition({ bar: barIndex, step: stepIndex, occurrence: Number(event.target.value) })}>
            {group.map((bar, i) => <option key={i} value={i}>{occurrenceLabel(bar, en)}</option>)}
          </select>
        </label>}
        {onSeek && !measure.cueApproximate && Number.isFinite(measure.startSeconds) && (
          <button type="button" className={styles.watch} onClick={() => onSeek(measure.startSeconds)}>
            {en ? 'Watch this bar' : '원본에서 이 마디 보기'} <span aria-hidden="true">↗</span>
          </button>
        )}
      </div>
      <div className={styles.viewport} ref={viewport}>
        <div className={styles.stave} style={{ '--steps': measure.steps.length }} role="group" aria-label={barLabel(measure, en)}>
          <div className={styles.gutter} ref={gutter} aria-hidden="true">
            <small>{en ? 'Beat' : '박'}</small>
            {STRINGS.map(string => <span key={string}>{en ? 'String ' + string : string + '번 줄'}</span>)}
            <small>{en ? 'L. hand' : '왼손'}</small>
          </div>
          {measure.steps.map((entry, i) => {
            const active = i === stepIndex
            const firstInBeat = i === 0 || measure.steps[i - 1].beat !== entry.beat
            const notes = orderedNotes(entry.notes)
            return (
              <button type="button" className={styles.column} key={i} aria-pressed={active}
                aria-label={(en ? 'Step ' + (i + 1) : (i + 1) + '번째') + ' · ' + noteSummary(entry)}
                ref={active ? activeButton : null} tabIndex={active ? 0 : -1}
                onKeyDown={navigateWithArrows} onClick={() => setPosition({ bar: barIndex, step: i, occurrence })}>
                <span className={styles.beat} aria-hidden="true">
                  {firstInBeat && entry.beat > 0 && (en ? entry.beat : entry.beat + '박')}
                </span>
                <span className={styles.strings} aria-hidden="true">
                  {entry.rest && <b className={styles.rest}>{en ? 'Rest' : '쉼'}</b>}
                  {notes.map(note => <b key={note.string} style={{ '--string-number': note.string }}>
                    {note.tied ? '(' + note.fret + ')' : note.fret === 'x' ? '×' : note.fret}
                  </b>)}
                </span>
                <span className={styles.fingers} aria-hidden="true">
                  {notes.map(note => <span key={note.string} data-origin={note.fingerSource}>
                    {note.finger ? en ? FINGERS[note.finger]?.[2] : note.finger : '—'}
                  </span>)}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <div className={styles.status} aria-live="polite" aria-atomic="true">
        <span className={styles.counter}>{stepIndex + 1} / {measure.steps.length}</span>
        <span>{technique && <strong>{technique} · </strong>}{noteSummary(step)}</span>
      </div>
      <div className={styles.actions}>
        <button type="button" disabled={barIndex === 0 && stepIndex === 0} onClick={() => navigate(-1)}>
          <span aria-hidden="true">←</span> {en ? 'Previous' : '이전'}
        </button>
        <button type="button" disabled={barIndex === groups.length - 1 && stepIndex === measure.steps.length - 1}
          onClick={() => navigate(1)}>{en ? 'Next' : '다음'} <span aria-hidden="true">→</span></button>
      </div>
    </section>
  )
}
