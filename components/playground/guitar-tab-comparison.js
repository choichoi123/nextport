import { useEffect, useId, useRef, useState } from 'react'
import GuitarScore from '@/components/playground/guitar-score'
import GuitarPdfDownload from '@/components/playground/guitar-pdf-download'
import { readGuitarComparisonFrames } from '@/lib/guitar-comparison-frames.mjs'
import { compareGuitarReadings } from '@/lib/guitar-tab-comparison.mjs'
import { readVideoTime } from '@/lib/guitar-video-loop.mjs'
import styles from '@/styles/guitar-tab-comparison.module.css'

const PROVIDERS = [
  { id: 'openai', name: 'OpenAI' },
  { id: 'gemini', name: 'Gemini' },
]

const copy = {
  ko: {
    title: '선택 구간 악보 비교',
    guide: 'A·B에서 0.5~5초를 지정하세요. 원본과 시작 시각이 같은 영상 파일 1개 또는 구간의 TAB 이미지 1~4장을 재생 순서대로 선택하세요.',
    transfer: '판독이 허용된 자료를 사용하세요. 선택 구간의 이미지만 OpenAI와 Gemini에 보냅니다.',
    files: '원본 영상 파일 또는 TAB 이미지',
    scan: '두 모델로 판독', scanned: '판독 완료', retry: '다시 판독', cancel: '취소',
    preparing: '선택 구간 이미지 준비 중…', scanning: 'OpenAI와 Gemini가 TAB을 읽는 중…',
    complete: '연습용 초안', partial: '부분 판독 초안',
    no_tab: '이 구간에서 TAB을 찾지 못했습니다.',
    unreadable: '이 구간의 TAB을 확실히 읽지 못했습니다.',
    select: name => name + ' 초안 사용', selected: name => name + ' 초안을 연습에 사용 중입니다.',
    result: (start, end) => start + '–' + end + ' 판독 결과',
    changes: '두 판독본에서 다른 음',
    matched: count => '일치 ' + count + '개',
    strings: count => '줄 차이 ' + count + '개',
    frets: count => '프렛 차이 ' + count + '개',
    only: (name, count) => name + '에만 ' + count + '개',
    differences: '차이는 원본과 대조해 확인하세요. 판독본 아래의 왼손 운지는 원본 표기 또는 연습용 추천입니다.',
    noDifference: '비교한 줄과 프렛 표기가 일치합니다.',
    noComparison: '두 판독본 모두에 TAB이 있어야 줄·프렛 차이를 비교할 수 있습니다.',
    number: number => number == null ? '번호 미확인 마디' : number + '마디',
    step: ({ string, fret, step }) => step + '번째 열 · ' + string + '번 줄 · ' + fret,
    reasons: { string: '같은 박자에서 줄 다름', fret: '프렛 다름', 'openai-only': 'OpenAI에만 있음', 'gemini-only': 'Gemini에만 있음' },
    errors: {
      invalid_range: 'A·B를 영상 범위 안에서 0.5~5초로 지정하세요.',
      invalid_frames: '판독용 이미지 크기나 형식을 확인해 주세요.',
      rights_unverified: '이 영상의 악보를 판독할 수 있는 권한을 확인하지 못했습니다.',
      range_unavailable: '판독이 허용된 구간 안에서 A·B를 지정해 주세요.',
      analysis_unavailable: '선택 구간 판독을 현재 이용할 수 없습니다.',
      busy: '판독 요청이 많습니다. 잠시 후 다시 시도해 주세요.',
      provider_quota: '이 모델의 판독 사용량 한도에 도달했습니다.',
      analysis_failed: '악보 판독을 완료하지 못했습니다.',
      source_unavailable: '원본 영상의 정보를 확인하지 못했습니다.',
      video_unavailable: '원본 영상에 접근하지 못했습니다.',
      comparison_file: '영상 1개 또는 JPG·PNG 이미지 1~4장을 선택하세요.',
      comparison_video: '영상 파일을 읽지 못했습니다. 브라우저에서 재생되는 파일을 선택하세요.',
      comparison_duration: '선택한 구간이 파일 길이를 벗어납니다. 원본과 시작 시각이 같은 전체 영상 파일을 사용하세요.',
      comparison_frames: '선택 구간의 이미지를 준비하지 못했습니다.',
      network: '서버에 연결하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.',
    },
  },
  en: {
    title: 'Compare TAB for this section',
    guide: 'Set A and B to a 0.5–5 second section. Choose one video file with the same start as the original, or 1–4 TAB images from the section in playback order.',
    transfer: 'Use material authorized for analysis. Only the selected section’s images are sent to OpenAI and Gemini.',
    files: 'Original video file or TAB images',
    scan: 'Read with both models', scanned: 'Reading complete', retry: 'Try again', cancel: 'Cancel',
    preparing: 'Preparing images from the selected section…', scanning: 'OpenAI and Gemini are reading the TAB…',
    complete: 'Practice draft', partial: 'Partial practice draft',
    no_tab: 'No TAB was found in this section.',
    unreadable: 'The TAB in this section could not be read clearly.',
    select: name => 'Use ' + name + ' draft', selected: name => 'Using the ' + name + ' draft for practice.',
    result: (start, end) => 'Results for ' + start + '–' + end,
    changes: 'Notes that differ',
    matched: count => count + ' matching',
    strings: count => count + ' different strings',
    frets: count => count + ' different frets',
    only: (name, count) => count + ' only in ' + name,
    differences: 'Check differences against the original. The left-hand fingering below the TAB comes from the score or is a practice suggestion.',
    noDifference: 'The compared string and fret positions match.',
    noComparison: 'Both drafts need readable TAB to compare string and fret positions.',
    number: number => number == null ? 'Unnumbered bar' : 'Bar ' + number,
    step: ({ string, fret, step }) => 'Column ' + step + ' · string ' + string + ' · ' + fret,
    reasons: { string: 'Different string at the same rhythm position', fret: 'Different fret', 'openai-only': 'OpenAI only', 'gemini-only': 'Gemini only' },
    errors: {
      invalid_range: 'Set A and B 0.5–5 seconds apart within the video.',
      invalid_frames: 'Check the format and size of the submitted images.',
      rights_unverified: 'Permission to read TAB for this video could not be confirmed.',
      range_unavailable: 'Set A and B within the section authorized for analysis.',
      analysis_unavailable: 'Reading selected sections is currently unavailable.',
      busy: 'Too many reading requests. Please try again shortly.',
      provider_quota: 'This model has reached its reading allowance.',
      analysis_failed: 'The TAB reading could not finish.',
      source_unavailable: 'The original video details could not be confirmed.',
      video_unavailable: 'The original video could not be accessed.',
      comparison_file: 'Choose one video file or 1–4 JPG or PNG images.',
      comparison_video: 'Could not read the video file. Select a file your browser can play.',
      comparison_duration: 'The time range is outside the file. Use the full video with the same start as the original.',
      comparison_frames: 'Could not prepare images from the selected section.',
      network: 'Could not reach the server. Check your connection and try again.',
    },
  },
}

function ComparisonDifferences({ readings, text }) {
  const { openai, gemini } = readings
  if (!openai?.measures?.length || !gemini?.measures?.length) return <p>{text.noComparison}</p>
  const { changes, counts } = compareGuitarReadings(openai.measures, gemini.measures)
  return (
    <div className={styles.differences}>
      <h4>{text.changes}</h4>
      <p>{text.matched(counts.matched)} · {text.strings(counts.string)} · {text.frets(counts.fret)} · {text.only('OpenAI', counts.openaiOnly)} · {text.only('Gemini', counts.geminiOnly)}</p>
      {changes.length === 0 ? <p>{text.noDifference}</p> : <ul className={styles.changeList}>
        {changes.map((change, index) => <li key={index}>
          <strong>{text.number(change.number)} · {text.reasons[change.kind]}</strong>
          {PROVIDERS.map(provider => change[provider.id].length > 0 && <span key={provider.id}>
            {provider.name} · {change[provider.id].map(text.step).join(' / ')}
          </span>)}
        </li>)}
      </ul>}
    </div>
  )
}

function sectionTime(seconds) {
  const hundredths = Math.round(seconds * 100)
  const minutes = Math.floor(hundredths / 6000)
  const remainder = ((hundredths % 6000) / 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
  return minutes + ':' + (Number(remainder) < 10 ? '0' : '') + remainder
}

export default function GuitarTabComparison({ id, source, startText, endText, rangeRevision, language }) {
  const text = copy[language] || copy.ko
  const titleId = useId()
  const filesId = useId()
  const pending = useRef(null)
  const [files, setFiles] = useState([])
  const [run, setRun] = useState(null)
  const scope = source.videoId + '-' + rangeRevision
  const visibleRun = run?.scope === scope ? run : null
  const stage = visibleRun?.stage
  const result = visibleRun?.result
  const completed = result && PROVIDERS.every(({ id }) => result.results[id]?.status && result.results[id].status !== 'error')
  const selected = PROVIDERS.find(provider => provider.id === visibleRun?.selected)

  useEffect(() => () => {
    pending.current?.abort()
    pending.current = null
  }, [scope])

  function cancel() {
    pending.current?.abort()
    pending.current = null
    setRun(null)
  }

  function updateFiles(event) {
    cancel()
    setFiles(Array.from(event.target.files || []))
  }

  async function compare(event) {
    event.preventDefault()
    if (pending.current || completed) return
    const startSeconds = readVideoTime(startText)
    const endSeconds = readVideoTime(endText)
    const durationMs = Math.round((endSeconds - startSeconds) * 1000)
    if (startSeconds === null || endSeconds === null || durationMs < 500 || durationMs > 5000 || endSeconds > source.durationSeconds) {
      setRun({ scope, error: 'invalid_range' })
      return
    }
    if (Number.isFinite(source.excerptEndSeconds) && endSeconds > source.excerptEndSeconds) {
      setRun({ scope, error: 'range_unavailable' })
      return
    }
    if (!files.length || files.length > 4) {
      setRun({ scope, error: 'comparison_file' })
      return
    }
    const controller = new AbortController()
    pending.current = controller
    setRun({ scope, stage: 'preparing' })
    try {
      const times = { startSeconds, endSeconds }
      const frames = await readGuitarComparisonFrames(files.length === 1 ? files[0] : files, times, controller.signal)
      if (controller.signal.aborted) return
      setRun({ scope, stage: 'scanning' })
      const response = await fetch('/api/playground/guitar/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: source.sourceUrl, ...times, frames }),
        signal: controller.signal,
      })
      const payload = await response.json().catch(() => null)
      if (controller.signal.aborted) return
      if (!response.ok || !payload?.results) {
        setRun({ scope, error: payload?.error || (response.status === 413 ? 'invalid_frames' : 'analysis_failed') })
        return
      }
      setRun({ scope, result: payload })
    } catch (error) {
      if (!controller.signal.aborted) {
        const code = Object.hasOwn(text.errors, error?.message) ? error.message : error instanceof TypeError ? 'network' : 'analysis_failed'
        setRun({ scope, error: code })
      }
    } finally {
      if (pending.current === controller) pending.current = null
    }
  }

  return (
    <section id={id} className={styles.panel} aria-labelledby={titleId}>
      <h3 id={titleId}>{text.title}</h3>
      <p>{text.guide}</p>
      <form onSubmit={compare}>
        <label htmlFor={filesId}>{text.files}</label>
        <input type="file" id={filesId} accept="video/*,image/jpeg,image/png" multiple onChange={updateFiles}
          aria-describedby={filesId + '-hint'} />
        <p className={styles.hint} id={filesId + '-hint'}>{text.transfer}</p>
        <div className={styles.actions}>
          <button type="submit" className={styles.primary} disabled={Boolean(stage || completed)}>
            {completed ? text.scanned : result ? text.retry : text.scan}
          </button>
          {stage && <button type="button" onClick={cancel}>{text.cancel}</button>}
        </div>
      </form>
      {stage && <p role="status">{text[stage]}</p>}
      {visibleRun?.error && <p className={styles.error} role="alert">{text.errors[visibleRun.error] || text.errors.analysis_failed}</p>}
      {result && <div className={styles.results}>
        <h4 role="status">{text.result(sectionTime(result.startSeconds), sectionTime(result.endSeconds))}</h4>
        {selected && <p role="status">{text.selected(selected.name)}</p>}
        <p>{text.differences}</p>
        <div className={styles.providerGrid}>
          {PROVIDERS.map(provider => {
            const reading = result.results[provider.id]
            const isSelected = visibleRun.selected === provider.id
            const measures = reading?.measures
            return <section key={provider.id} className={styles.provider} aria-label={provider.name} data-selected={isSelected}>
              <h4>{provider.name}</h4>
              <p>{reading?.status === 'error' || !reading ? text.errors[reading?.error] || text.errors.analysis_failed : text[reading.status]}</p>
              {measures?.length > 0 && <>
                <GuitarScore measures={measures} language={language} />
                <div className={styles.actions}>
                  <button type="button" aria-pressed={isSelected}
                    onClick={() => setRun({ ...visibleRun, selected: provider.id })}>
                    {text.select(provider.name)}
                  </button>
                  {isSelected && <GuitarPdfDownload source={{ ...source, title: (source.title || 'YouTube') + ' · ' + provider.name }}
                    measures={measures} status={reading.status} language={language} />}
                </div>
              </>}
            </section>
          })}
        </div>
        <ComparisonDifferences readings={result.results} text={text} />
      </div>}
    </section>
  )
}
