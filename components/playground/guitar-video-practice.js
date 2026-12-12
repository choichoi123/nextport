import { useEffect, useId, useRef, useState } from 'react'
import GuitarTabComparison from '@/components/playground/guitar-tab-comparison'
import { createVideoLoop, formatVideoTime, videoLoopRange } from '@/lib/guitar-video-loop.mjs'
import styles from '@/styles/guitar-video-practice.module.css'

const copy = {
  ko: {
    heading: '원본 구간 반복', start: 'A · 시작', end: 'B · 끝', mark: '현재 시각', markStart: '현재 시각을 시작으로', markEnd: '현재 시각을 끝으로',
    repeat: '구간 반복 재생', stop: '반복 중지', loading: '플레이어 연결 중…', active: '반복 중',
    compare: '악보 비교', closeCompare: '비교 접기',
    range: '시작과 끝을 초 또는 분:초로 입력하세요. 구간은 0.5초 이상이어야 합니다.',
    pastEnd: '끝 시각이 영상 길이를 넘습니다.', apiError: '이 환경에서는 구간 반복을 연결할 수 없습니다.',
    videoError: '원본을 YouTube에서 열어 주세요.', blocked: '영상 안의 재생 버튼을 눌러 시작하세요.',
  },
  en: {
    heading: 'Loop the original', start: 'A · Start', end: 'B · End', mark: 'Use current', markStart: 'Set start to current time', markEnd: 'Set end to current time',
    repeat: 'Play loop', stop: 'Stop loop', loading: 'Connecting to player…', active: 'Looping',
    compare: 'Compare TABs', closeCompare: 'Hide comparison',
    range: 'Enter seconds or m:ss. Choose a section of at least 0.5 seconds.',
    pastEnd: 'The end time exceeds the video length.', apiError: 'Loop controls could not connect to the player.',
    videoError: 'Open the original on YouTube.', blocked: 'Press play inside the video to start.',
  },
}

let apiPending
function getPlayerApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (apiPending) return apiPending
  apiPending = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const previous = window.onYouTubeIframeAPIReady
    function cleanup() {
      window.clearTimeout(deadline)
      script.onerror = null
      if (window.onYouTubeIframeAPIReady === ready) window.onYouTubeIframeAPIReady = previous
    }
    function fail() {
      cleanup()
      script.remove()
      apiPending = undefined
      reject(new Error('YouTube iframe API unavailable'))
    }
    function ready() {
      cleanup()
      resolve(window.YT)
      previous?.()
    }
    const deadline = window.setTimeout(fail, 15000)
    window.onYouTubeIframeAPIReady = ready
    script.async = true
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = fail
    document.head.appendChild(script)
  })
  return apiPending
}

export default function GuitarVideoPractice({ videoId, title, start = 0, end, duration, language, comparisonSource }) {
  const text = copy[language] || copy.ko
  const container = useRef(null)
  const player = useRef(null)
  const controller = useRef(null)
  const [status, setStatus] = useState('loading')
  const [startText, setStartText] = useState(() => formatVideoTime(start))
  const [endText, setEndText] = useState(() => Number.isFinite(end) ? formatVideoTime(end) : '')
  const [notice, setNotice] = useState('')
  const [loop, setLoop] = useState(null)
  const [comparisonOpen, setComparisonOpen] = useState(false)
  const [rangeRevision, setRangeRevision] = useState(0)
  const comparisonId = useId()

  useEffect(() => {
    const holder = container.current
    const frame = document.createElement('iframe')
    frame.src = 'https://www.youtube-nocookie.com/embed/' + videoId + '?' + new URLSearchParams({
      enablejsapi: '1', playsinline: '1', origin: window.location.origin, start: String(Math.floor(start)),
    })
    frame.title = title
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
    frame.allowFullscreen = true
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    holder.appendChild(frame)
    let mounted = true
    let instance
    const timer = window.setTimeout(() => { if (mounted) setStatus('apiError') }, 16000)
    getPlayerApi().then(YT => {
      if (!mounted) return
      instance = new YT.Player(frame, { events: {
        onReady({ target }) {
          if (!mounted) return
          clearTimeout(timer)
          player.current = target
          controller.current = createVideoLoop(target)
          setStatus('ready')
        },
        onStateChange({ data }) {
          if (!mounted) return
          if (data === 1) setNotice(current => current === 'blocked' ? '' : current)
          // The clock may still report PLAYING just after ENDED. The event is authoritative.
          controller.current?.tick(data)
        },
        onAutoplayBlocked() { if (mounted) setNotice('blocked') },
        onError() {
          if (!mounted) return
          clearTimeout(timer)
          controller.current?.clear()
          setLoop(null)
          setNotice('')
          setStatus('videoError')
        },
      } })
    }).catch(() => {
      if (mounted) { clearTimeout(timer); setStatus('apiError') }
    })
    return () => {
      mounted = false
      clearTimeout(timer)
      controller.current?.clear()
      controller.current = null
      player.current = null
      instance?.destroy()
      holder.replaceChildren()
    }
  }, [videoId, title, start])

  useEffect(() => {
    if (!loop) return
    const timer = window.setInterval(() => {
      if (player.current) controller.current?.tick(player.current.getPlayerState())
    }, 100)
    return () => clearInterval(timer)
  }, [loop])

  function updateTime(setValue, value) {
    controller.current?.clear()
    setLoop(null)
    setNotice('')
    setValue(value)
    setRangeRevision(revision => revision + 1)
  }
  function mark(setValue) {
    const time = player.current?.getCurrentTime()
    if (Number.isFinite(time)) updateTime(setValue, formatVideoTime(time))
  }
  function toggleLoop(event) {
    event.preventDefault()
    if (status !== 'ready') return
    if (loop) {
      controller.current.clear()
      player.current.pauseVideo()
      setLoop(null)
      setNotice('')
      return
    }
    const selected = videoLoopRange(startText, endText, player.current.getDuration() || duration)
    if (selected.error) { setNotice(selected.error); return }
    setNotice('')
    setLoop(selected)
    controller.current.start(selected)
  }

  return (
    <div className={styles.practice}>
      <div ref={container} className={styles.frame} />
      <form className={styles.form} onSubmit={toggleLoop}>
        <fieldset>
          <legend>{text.heading}</legend>
          <div className={styles.controls}>
            <div className={styles.pair}>
              <label htmlFor="guitar-loop-a">{text.start}</label>
              <div><input id="guitar-loop-a" inputMode="decimal" value={startText} placeholder="0:00" autoComplete="off"
                onChange={event => updateTime(setStartText, event.target.value)} />
                <button type="button" disabled={status !== 'ready'} aria-label={text.markStart} onClick={() => mark(setStartText)}>{text.mark}</button></div>
            </div>
            <div className={styles.pair}>
              <label htmlFor="guitar-loop-b">{text.end}</label>
              <div><input id="guitar-loop-b" inputMode="decimal" value={endText} placeholder="0:05" autoComplete="off"
                onChange={event => updateTime(setEndText, event.target.value)} />
                <button type="button" disabled={status !== 'ready'} aria-label={text.markEnd} onClick={() => mark(setEndText)}>{text.mark}</button></div>
            </div>
            <button type="submit" disabled={status !== 'ready'} className={styles.repeat}>{loop ? text.stop : text.repeat}</button>
            {comparisonSource && <button type="button" className={styles.compare} aria-expanded={comparisonOpen}
              aria-controls={comparisonOpen ? comparisonId : undefined}
              onClick={() => setComparisonOpen(open => !open)}>{comparisonOpen ? text.closeCompare : text.compare}</button>}
          </div>
        </fieldset>
        <p role="status">{status !== 'ready' ? text[status] : notice ? text[notice] : loop ? text.active + ' · ' + formatVideoTime(loop.start) + ' – ' + formatVideoTime(loop.end) : ''}</p>
      </form>
      {comparisonOpen && comparisonSource && <GuitarTabComparison id={comparisonId} source={comparisonSource}
        startText={startText} endText={endText} rangeRevision={rangeRevision} language={language} />}
    </div>
  )
}
