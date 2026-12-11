import { verseMeasures } from './guitar-solacoustic-verse.mjs'
import { middleMeasures } from './guitar-solacoustic-middle.mjs'
import { endingMeasures } from './guitar-solacoustic-ending.mjs'
import { shinIzumiIntro } from './guitar-shin-izumi-intro.mjs'
import { shinIzumiVerse } from './guitar-shin-izumi-verse.mjs'
import { shinIzumiMiddle } from './guitar-shin-izumi-middle.mjs'
import { shinIzumiReprise } from './guitar-shin-izumi-reprise.mjs'
import { shinIzumiEnding } from './guitar-shin-izumi-ending.mjs'

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'])
const EMBED_HOSTS = new Set(['youtube-nocookie.com', 'www.youtube-nocookie.com'])
const VIDEO_ID = /^[a-zA-Z0-9_-]{11}$/

export function parseYouTubeVideoId(input) {
  if (typeof input !== 'string') return null
  const value = input.trim()
  if (!value || value.length > 2048 || /[\\\s]/.test(value)) return null
  let url
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : 'https://' + value)
  } catch {
    return null
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null

  const path = url.pathname.replace(/\/$/, '')
  let id
  if (url.hostname === 'youtu.be' || url.hostname === 'www.youtu.be') {
    id = path.slice(1)
  } else if (YOUTUBE_HOSTS.has(url.hostname)) {
    id = path === '/watch' ? url.searchParams.get('v') : /^\/(?:shorts|embed|live)\/([^/]+)$/.exec(path)?.[1]
  } else if (EMBED_HOSTS.has(url.hostname)) {
    id = /^\/embed\/([^/]+)$/.exec(path)?.[1]
  }
  return typeof id === 'string' && VIDEO_ID.test(id) ? id : null
}

const solacousticScore = {
  title: 'SpongeBob SquarePants OST - Fingerstyle (TAB)',
  author: 'Solacoustic',
  authorUrl: 'https://www.youtube.com/@solacousticguitar',
  scoreUrl: 'https://mymusic.st/solacoustic/143818',
  durationSeconds: 82,
  measures: [...verseMeasures, ...middleMeasures, ...endingMeasures],
}

const curatedScores = new Map([
  ['tIl3YVEWF4c', solacousticScore],
  ['i4TNs-BjiYE', {
    title: 'Marunouchi Sadistic (丸の内サディスティック)',
    author: 'Shin Izumi',
    authorUrl: 'https://www.youtube.com/@ShinIzumi',
    scoreUrl: 'https://www.mymusic5.com/shin_izumi/66585',
    durationSeconds: 124.64,
    barLoopEndSeconds: 124.6,
    capoFret: 3,
    measures: [...shinIzumiIntro, ...shinIzumiVerse, ...shinIzumiMiddle, ...shinIzumiReprise, ...shinIzumiEnding],
  }],
])

export function getCuratedGuitarScore(id) {
  return curatedScores.get(id) ?? null
}

function stepNotation(step) {
  const notes = [...step.notes].sort((left, right) => left.string - right.string)
  return [step.beat, Boolean(step.rest), step.technique ?? null, notes.map(note => [
    note.string, note.fret, note.finger ?? null, note.fingerSource ?? null, Boolean(note.tied),
  ])]
}

// The reader emits these ticks only for fully legible notation, using 96 ticks per quarter note.
function repeatKey(measure) {
  if (measure.partial || !measure.steps.length) return null
  const meter = /^(\d{1,2})\/(1|2|4|8|16|32)$/.exec(measure.timeSignature || '')
  if (!meter) return null
  const barLength = Number(meter[1]) * 384 / Number(meter[2])
  const events = []
  let nextTick = 0
  for (const step of measure.steps) {
    if (step.onsetTicks !== nextTick || !Number.isInteger(step.durationTicks) || step.durationTicks < 1) return null
    events.push([step.onsetTicks, step.durationTicks, stepNotation(step)])
    nextTick += step.durationTicks
  }
  if (nextTick !== barLength) return null
  return JSON.stringify([measure.timeSignature, events])
}

export function groupGuitarMeasures(measures) {
  const groups = []
  const byNotation = new Map()
  for (const measure of measures) {
    const key = repeatKey(measure)
    const existing = byNotation.get(key)
    if (existing) {
      existing.push(measure)
    } else {
      const group = [measure]
      groups.push(group)
      if (key) byNotation.set(key, group)
    }
  }
  return groups
}

export function moveGuitarScorePosition(groups, position, direction) {
  const { bar, occurrence, step } = position
  const nextStep = step + direction
  if (nextStep >= 0 && nextStep < groups[bar][occurrence].steps.length) return { ...position, step: nextStep }
  const nextBar = bar + direction
  if (!groups[nextBar]) return position
  return { bar: nextBar, occurrence: 0, step: direction > 0 ? 0 : groups[nextBar][0].steps.length - 1 }
}

function readingsConflict(old, candidate) {
  if (old.steps.length !== candidate.steps.length) return true
  const disagree = (a, b) => a != null && b != null && a !== b
  if (disagree(old.timeSignature, candidate.timeSignature)) return true
  return old.steps.some((step, index) => {
    const other = candidate.steps[index]
    return disagree(step.onsetTicks, other.onsetTicks) || disagree(step.durationTicks, other.durationTicks)
      || JSON.stringify(stepNotation(step)) !== JSON.stringify(stepNotation(other))
  })
}

function preferredReading(old, candidate) {
  // Another automated scan is not verification of which conflicting reading was right.
  if (old.readingConflict) return old
  if (candidate.readingConflict) return candidate
  if (!old.partial && !candidate.partial && readingsConflict(old, candidate)) {
    return { ...old, partial: true, readingConflict: true }
  }
  if (Boolean(old.partial) !== Boolean(candidate.partial)) return old.partial ? candidate : old
  if (old.steps.length !== candidate.steps.length) return candidate.steps.length > old.steps.length ? candidate : old
  return !repeatKey(old) && repeatKey(candidate) ? candidate : old
}

// Overlapping video scans can see the same performance twice. A later performance
// of the same printed measure stays in the score even when its number is unchanged.
export function mergeGuitarScanMeasures(collected, additions) {
  const merged = [...collected]
  const byNumber = new Map()
  collected.forEach((measure, index) => {
    if (!byNumber.has(measure.number)) byNumber.set(measure.number, new Map())
    byNumber.get(measure.number).set(measure.startSeconds, index)
  })
  const matched = new Set()
  for (const candidate of additions) {
    const previous = byNumber.get(candidate.number)
    let index = previous?.get(candidate.startSeconds)
    if (previous && index === undefined) {
      // Scans can put the same onset on neighboring frames. Ambiguous repeats stay separate.
      const nearby = [...previous.values()].filter(i =>
        !matched.has(i) && Math.abs(collected[i].startSeconds - candidate.startSeconds) <= 1)
      if (nearby.length === 1) {
        const instant = collected[nearby[0]].startSeconds
        const ambiguous = additions.some(other => other !== candidate && other.number === candidate.number
          && Math.abs(other.startSeconds - instant) <= 1)
        if (!ambiguous) index = nearby[0]
      }
    }
    if (index === undefined || matched.has(index)) {
      merged.push(candidate)
      continue
    }
    matched.add(index)
    merged[index] = preferredReading(merged[index], candidate)
  }
  return merged.sort((left, right) => left.startSeconds - right.startSeconds || left.number - right.number)
}
