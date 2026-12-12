import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import PlaygroundShell from '@/components/playground/playground-shell'
import GuitarScore from '@/components/playground/guitar-score'
import GuitarVideoPractice from '@/components/playground/guitar-video-practice'
import GuitarPdfDownload from '@/components/playground/guitar-pdf-download'
import { parseYouTubeVideoId, getCuratedGuitarScore, mergeGuitarScanMeasures } from '@/lib/guitar-study.mjs'
import styles from '@/styles/guitar-study.module.css'

const copy = {
  ko: {
    name: '기타 공부', title: '기타 공부 | 최지훈 놀이터',
    description: 'YouTube 연주 영상의 TAB을 한 마디씩 펼쳐 보고 왼손 운지를 연습하세요.',
    label: 'YouTube 영상 주소', placeholder: '연습할 영상의 링크를 붙여 넣으세요',
    submit: '악보 열기', working: '불러오는 중', cancel: '취소', ready: '영상 판독 완료',
    scanFull: 'Gemini로 전체 악보 판독', scanCancelled: '전체 판독을 중지했습니다.',
    curatedReady: (count, excerpt) => (excerpt ? '원본 대조 발췌 악보' : '원본 대조 악보') + ' · ' + count + '마디',
    sourceStep: '영상 출처 확인 중',
    segmentStep: (done, total) => '악보 판독 중 · ' + done + '/' + total + '구간 완료',
    source: '원본 영상', original: 'YouTube에서 보기', show: '영상 펼치기', hide: '영상 접기',
    publisher: '편곡자 악보', license: 'CC BY 라이선스', youtubeLicense: 'YouTube 라이선스 안내', permission: '재사용 허락이 확인된 영상',
    excerptPermission: '발췌 악보 게시 허락 확인',
    curated: '원본 영상과 대조한 전체 TAB입니다. 음 아래의 왼손 운지는 연습용 추천입니다.',
    curatedExcerpt: '원본 영상과 대조한 도입부 발췌입니다. 음 아래의 왼손 운지는 연습용 추천입니다.',
    capo: fret => `카포는 ${fret}프렛에 끼우세요. TAB의 프렛 번호는 카포 기준입니다.`,
    complete: 'AI가 읽은 연습용 초안입니다. 줄 번호와 마지막 마디는 원본 영상에서 한 번 더 확인하세요.',
    partial: '부분 악보입니다. AI가 영상에서 읽은 마디만 원래 번호로 표시했습니다.',
    interrupted: '분석이 중간에 멈췄습니다. 완료한 구간에서 읽은 마디를 먼저 표시합니다.',
    no_tab: '영상에서 줄과 프렛이 표시된 TAB을 찾지 못했습니다.',
    unreadable: '화면에서 줄이나 프렛을 정확히 읽을 수 없어 악보를 만들지 못했습니다.',
    rights_unverified: '이 편곡의 전체 악보를 재사용할 수 있는지 확인되지 않았습니다. 아래에서 원본 영상을 보며 연습할 수 있습니다.',
    analysis_unavailable: '이 영상의 자동 악보 판독은 현재 이용할 수 없습니다. 아래에서 원본 영상을 열 수 있습니다.',
    too_long: '한 번에 판독할 수 있는 영상 길이를 초과했습니다. 아래에서 원본 영상을 열 수 있습니다.',
    invalid_url: 'YouTube 동영상 링크를 입력해 주세요.',
    video_unavailable: '영상에 접근할 수 없습니다. 주소와 공개 여부를 확인해 주세요.',
    source_unavailable: 'YouTube에서 영상 정보를 받지 못했습니다. 잠시 후 다시 시도해 주세요.',
    busy: '현재 분석 요청이 많습니다. 잠시 후 다시 시도해 주세요.',
    daily_quota: '오늘 사용할 수 있는 악보 판독 횟수를 모두 사용했습니다. 일일 한도가 갱신된 뒤 다시 시도해 주세요.',
    quota_unavailable: '현재 이 서비스에 할당된 악보 판독량이 없습니다. 아래에서 원본 영상을 열 수 있습니다.',
    analysis_failed: '악보 분석을 마치지 못했습니다. 잠시 후 다시 시도해 주세요.',
    network: '서버 응답을 받지 못했습니다. 연결을 확인하고 다시 시도해 주세요.',
  },
  en: {
    name: 'Guitar Study', title: 'Guitar Study | Jihoon’s Playground',
    description: 'Practice fretting one measure at a time with tablature from a YouTube performance.',
    label: 'YouTube video URL', placeholder: 'Paste the video link you want to practice',
    submit: 'Open TAB', working: 'Loading', cancel: 'Cancel', ready: 'Video scan complete',
    scanFull: 'Read full TAB with Gemini', scanCancelled: 'Full-video reading was stopped.',
    curatedReady: (count, excerpt) => (excerpt ? 'Source-checked TAB excerpt' : 'Source-checked TAB') + ' · ' + count + ' bars',
    sourceStep: 'Checking the video source',
    segmentStep: (done, total) => 'Reading TAB · ' + done + '/' + total + ' sections complete',
    source: 'Original video', original: 'Watch on YouTube', show: 'Show video', hide: 'Hide video',
    publisher: 'Arranger’s score', license: 'CC BY license', youtubeLicense: 'YouTube licensing guide', permission: 'Permission to reuse confirmed',
    excerptPermission: 'Permission to publish this excerpt confirmed',
    curated: 'This full TAB was checked against the original video. The left-hand fingerings under the notes are practice suggestions.',
    curatedExcerpt: 'This excerpt from the intro was checked against the original video. The left-hand fingerings under the notes are practice suggestions.',
    capo: fret => `Place the capo at fret ${fret}. TAB fret numbers are relative to the capo.`,
    complete: 'This is an AI-read practice draft. Check the string numbers and the final bar against the original video.',
    partial: 'Partial score. Measures the AI could read are shown with their original numbers.',
    interrupted: 'Analysis stopped before the end. The score shows measures from the completed sections.',
    no_tab: 'No TAB showing strings and fret numbers was found in the video.',
    unreadable: 'The strings or fret numbers could not be read clearly enough to make a score.',
    rights_unverified: 'Permission to reuse the full arrangement has not been confirmed. You can still practice with the original video below.',
    analysis_unavailable: 'Automatic TAB reading is currently unavailable for this video. You can open the original below.',
    too_long: 'This video exceeds the length limit for one analysis. You can open the original below.',
    invalid_url: 'Enter a YouTube video link.',
    video_unavailable: 'This video cannot be accessed. Check its URL and visibility.',
    source_unavailable: 'YouTube did not return the video details. Please try again in a moment.',
    busy: 'There are too many analysis requests right now. Please try again shortly.',
    daily_quota: 'The daily TAB reading allowance has been used up. Please try again after the daily limit resets.',
    quota_unavailable: 'This service currently has no TAB reading allowance. You can still open the original video below.',
    analysis_failed: 'The analysis did not finish. Please try again in a moment.',
    network: 'The server could not be reached. Check your connection and try again.',
  },
}

const blank = { source: null, measures: [], status: '', error: '', progress: null }
const sourceModes = ['rights_unverified', 'analysis_unavailable', 'too_long']
const errorKeys = ['invalid_url', 'video_unavailable', 'source_unavailable', 'analysis_unavailable', 'rights_unverified', 'too_long', 'busy', 'daily_quota', 'quota_unavailable', 'analysis_failed']

async function requestStudy(endpoint, body, signal) {
  const response = await fetch('/api/playground/guitar/' + endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  })
  const data = await response.json()
  if (!response.ok) throw Object.assign(new Error('Guitar study request failed'), { code: data.error })
  return data
}

function readingStatus(measures, uncertain) {
  if (!measures.length) return uncertain ? 'unreadable' : 'no_tab'
  const numbers = new Set(measures.map(measure => measure.number))
  const partial = measures.some(measure => measure.partial || measure.number > numbers.size)
  return uncertain || partial ? 'partial' : 'complete'
}

function VideoSource({ source, player, setPlayer, text, excerpt, language }) {
  const start = player?.start ?? 0
  const url = 'https://www.youtube.com/watch?v=' + source.videoId
  const videoRef = useRef(null)
  useEffect(() => {
    if (player?.fromScore) videoRef.current?.scrollIntoView({ block: 'nearest' })
  }, [player])
  return (
    <section className={styles.source} aria-label={text.source}>
      <div className={styles.sourceTop}>
        <div>
          <p className={styles.sourceLabel}>{text.source}</p>
          <h2>{source.title || 'YouTube'}</h2>
          {source.author && <p className={styles.author}>{source.authorUrl
            ? <a href={source.authorUrl} rel="noreferrer" target="_blank">{source.author}</a>
            : source.author}</p>}
        </div>
        <button type="button" className={styles.sourceButton} aria-expanded={Boolean(player)}
          onClick={() => setPlayer(player ? null : { start: 0, count: 0 })}>{player ? text.hide : text.show}</button>
      </div>
      {player && <div ref={videoRef}><GuitarVideoPractice key={source.videoId + '-' + player.count}
        videoId={source.videoId} title={source.title || text.source} start={start} end={player.end}
        duration={source.durationSeconds} language={language}
        comparisonSource={['permission', 'cc-by'].includes(source.license) && source.durationSeconds > 0 ? source : null} /></div>}
      <div className={styles.references}>
        <a href={url + (start >= 1 ? '&t=' + Math.floor(start) + 's' : '')} target="_blank" rel="noreferrer">{text.original} ↗</a>
        {source.sheetUrl && <a href={source.sheetUrl} target="_blank" rel="noreferrer">{text.publisher} ↗</a>}
        {source.license === 'cc-by' && <>
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">{text.license} ↗</a>
          <a href="https://support.google.com/youtube/answer/2797468" target="_blank" rel="noreferrer">{text.youtubeLicense} ↗</a>
        </>}
        {source.license === 'permission' && <span>{excerpt ? text.excerptPermission : text.permission}</span>}
      </div>
    </section>
  )
}

export default function GuitarStudyPage() {
  const language = useRouter().locale === 'en' ? 'en' : 'ko'
  const text = copy[language]
  const [input, setInput] = useState('')
  const [study, setStudy] = useState(blank)
  const [player, setPlayer] = useState(null)
  const pending = useRef(null)
  const inputRef = useRef(null)
  useEffect(() => () => pending.current?.abort(), [])

  function reset() {
    pending.current?.abort()
    pending.current = null
    setStudy(blank)
    setPlayer(null)
  }

  async function submit(event) {
    event.preventDefault()
    reset()
    const id = parseYouTubeVideoId(input.trim())
    if (!id) {
      setStudy({ ...blank, error: 'invalid_url' })
      inputRef.current?.focus()
      return
    }
    const controller = new AbortController()
    pending.current = controller
    const url = 'https://www.youtube.com/watch?v=' + id
    let source = { videoId: id }
    setStudy({ ...blank, progress: { percent: 0, stage: 'sourceStep' } })
    try {
      source = await requestStudy('source', { url }, controller.signal)
      if (controller.signal.aborted) return
      if (source.mode === 'curated') {
        const score = getCuratedGuitarScore(source.videoId)
        if (!score?.measures?.length) throw Object.assign(new Error('Missing curated score'), { code: 'analysis_unavailable' })
        setStudy({ ...blank, source, measures: score.measures, status: 'curated' })
      } else if (sourceModes.includes(source.mode)) {
        setStudy({ ...blank, source, status: source.mode })
      } else if (source.mode === 'analyze' && Number.isInteger(source.segmentCount) && source.segmentCount > 0) {
        setStudy({ ...blank, source })
      } else {
        throw Object.assign(new Error('Invalid analysis plan'), { code: 'analysis_failed' })
      }
    } catch (error) {
      if (controller.signal.aborted) return
      const code = errorKeys.includes(error.code) ? error.code : error instanceof TypeError ? 'network' : 'source_unavailable'
      setStudy({ ...blank, source, error: code })
    } finally {
      if (pending.current === controller) pending.current = null
    }
  }

  async function scanFull() {
    const source = study.source
    if (pending.current || source?.mode !== 'analyze') return
    const controller = new AbortController()
    pending.current = controller
    const url = 'https://www.youtube.com/watch?v=' + source.videoId
    let measures = []
    let uncertain = false
    const total = source.segmentCount
    try {
      for (let segment = 0; segment < total; segment++) {
        setStudy({ ...blank, source, progress: { percent: Math.floor(100 * segment / total), done: segment, total } })
        const result = await requestStudy('analyze', { url, segment }, controller.signal)
        if (controller.signal.aborted) return
        measures = mergeGuitarScanMeasures(measures, result.measures)
        uncertain ||= result.status === 'partial' || result.status === 'unreadable'
      }
      setStudy({ ...blank, source, measures, status: readingStatus(measures, uncertain) })
    } catch (error) {
      if (controller.signal.aborted) return
      const code = errorKeys.includes(error.code) ? error.code : error instanceof TypeError ? 'network' : 'analysis_failed'
      setStudy({ ...blank, source, measures, status: measures.length ? 'interrupted' : '', error: code })
    } finally {
      if (pending.current === controller) pending.current = null
    }
  }

  const { progress, source, status, error, measures } = study
  const excerpt = status === 'curated' && Number.isFinite(source.excerptEndSeconds)
  const capoFret = status === 'curated' ? source.capoFret : null
  const scoreEnd = status === 'curated' ? source.excerptEndSeconds ?? source.barLoopEndSeconds : undefined
  const message = excerpt ? text.curatedExcerpt : status && text[status]
  const progressLabel = progress && (progress.stage ? text[progress.stage] : text.segmentStep(progress.done, progress.total))

  function cancelMainRequest() {
    if (progress?.stage) {
      reset()
      inputRef.current?.focus()
      return
    }
    pending.current?.abort()
    pending.current = null
    setStudy(current => ({ ...current, progress: null, status: 'scanCancelled' }))
  }

  function watchMeasure(seconds) {
    const hasBarLoop = Number.isFinite(scoreEnd)
    const start = Math.max(0, hasBarLoop ? seconds : Math.floor(seconds))
    const end = hasBarLoop ? measures.find(measure => measure.startSeconds > start
      && measure.startSeconds < scoreEnd)?.startSeconds ?? scoreEnd : undefined
    setPlayer(previous => ({ start, end, count: (previous?.count || 0) + 1, fromScore: true }))
  }

  return (
    <PlaygroundShell title={text.title} description={text.description}>
      <div className={styles.page}>
        <section className={styles.entry} aria-labelledby="guitar-study-title">
          <div className={styles.staff} aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
          <h1 id="guitar-study-title">{text.name}</h1>
          <form onSubmit={submit} noValidate>
            <label htmlFor="guitar-video-url">{text.label}</label>
            <div className={styles.inputRow}>
              <input ref={inputRef} id="guitar-video-url" type="text" inputMode="url" autoCapitalize="none"
                spellCheck={false} autoComplete="url" value={input} placeholder={text.placeholder}
                onChange={event => { if (study !== blank) reset(); setInput(event.target.value) }}
                aria-invalid={error === 'invalid_url'} aria-describedby={error ? 'guitar-study-error' : undefined} />
              <button type="submit" className={styles.submit} disabled={Boolean(progress)}>
                {progress ? text.working : text.submit}<span aria-hidden="true">→</span>
              </button>
            </div>
          </form>
          {error && <p id="guitar-study-error" className={styles.error} role="alert">{text[error]}</p>}
          {progress && <div className={styles.progress}>
            <div className={styles.progressTop}>
              <span role="status">{progressLabel}</span>
              <b>{progress.percent}%</b>
              <button type="button" onClick={cancelMainRequest}>{text.cancel}</button>
            </div>
            <progress aria-label={progressLabel} max="100" value={progress.percent} />
          </div>}
        </section>
        {source && <div className={styles.results}>
          {measures.length > 0 && status !== 'interrupted' && <small className={styles.ready}>
            {status === 'curated' ? text.curatedReady(measures.length, excerpt) : text.ready + ' · 100%'}
          </small>}
          {message && <p className={styles.notice} role="status">{message}{capoFret > 0 && ' ' + text.capo(capoFret)}</p>}
          {measures.length > 0 && <>
            <GuitarPdfDownload key={source.videoId + '-' + language} source={source} measures={measures} status={status} language={language} />
            <GuitarScore key={source.videoId} measures={measures} language={language} onSeek={watchMeasure} />
          </>}
          <VideoSource source={source} player={player} setPlayer={setPlayer} text={text} excerpt={excerpt} language={language} />
          {source.mode === 'analyze' && !progress && !measures.length && <div>
            <button type="button" className={styles.sourceButton} onClick={scanFull}>{text.scanFull}</button>
          </div>}
        </div>}
      </div>
    </PlaygroundShell>
  )
}
