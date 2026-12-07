import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useId, useRef, useState } from 'react'
import { FROST_SIGNAL_BRAND } from '@/lib/playground-frost-signal-brand.mjs'
import styles from '@/styles/playground-frost-signal-story.module.css'

const portraits = {
  louise: '/images/playground/frost-training/louise-concept.webp',
  jacton: '/images/playground/frost-training/jacton-concept.webp',
}

const story = {
  ko: {
    ...FROST_SIGNAL_BRAND.ko,
    name: '빙점',
    subtitle: '세 번째 신호',
    readyText: '대피소 전원이 끊겼다. 비상 전원 부품을 든 루이즈가 지하역에 도착한다.',
    louise: '루이즈',
    jacton: '잭턴',
    start2D: '2D로 플레이',
    start3D: '3D로 플레이',
    loading: '결투를 준비하고 있습니다.',
    loadError: '결투 화면을 불러오지 못했습니다.',
    reload: '다시 불러오기',
    controls: 'PC · WASD로 이동하고 마우스로 조준',
    introLabel: '첫 만남',
    winLabel: '임무 완료',
    lossLabel: '패배',
    pause: '일시정지',
    paused: '일시정지',
    resume: '계속하기',
    retry: '재도전',
    retryBattle: '재도전',
    leave: '놀이터로 돌아가기',
    next: '다음 장면',
    skip: '건너뛰기',
    enter: '결투 시작',
    replay: '결말 다시 보기',
    sceneNumber: (current, total) => `장면 ${current}/${total}`,
    intro: [
      {
        art: 'louise',
        location: '지하역 입구',
        title: '불이 꺼진 밤',
        body: '한파가 이어지던 밤, 대피소의 비상 전원이 나갔다. 루이즈는 수리 부품을 배달할 수 있는 마지막 지하 통로를 찾아 역 안으로 들어선다.',
        line: '이걸 건너편 대피소까지 가져가야 해요.',
      },
      {
        art: 'jacton',
        location: '폐쇄된 플랫폼',
        title: '신호수의 경고',
        body: '앞쪽 통로가 무너지는 것을 본 전직 신호수 잭턴은 선로를 막는다. 루이즈가 지나가려 하자 잭턴이 플랫폼 위에서 길을 가로막는다.',
        line: '폐쇄 구역이다. 물러서.',
      },
    ],
    win: [
      {
        art: 'louise',
        location: '폐쇄된 플랫폼',
        title: '흔들리는 발판',
        body: '잭턴이 쓰러진 뒤 무너진 통로의 발판이 다시 흔들린다. 루이즈는 얼음으로 발판을 받치고 잭턴에게 손을 내민다.',
      },
      {
        art: 'jacton',
        location: '비상 점검 통로',
        title: '길을 아는 사람',
        body: '잭턴은 단도를 거두고 붕괴를 피해 갈 수 있는 점검 통로를 연다. 두 사람은 함께 대피소로 향한다.',
        line: '길은 내가 안다. 따라와.',
      },
      {
        art: 'lights',
        location: '대피소',
        title: '다시 켜진 불',
        body: '루이즈가 가져온 부품으로 비상 전원이 돌아온다. 대피소 천장의 불이 하나씩 켜지고, 배달이 끝난다.',
      },
    ],
    loss: {
      art: 'jacton',
      location: '폐쇄된 플랫폼',
      title: '길은 아직 닫혀 있다',
      body: '잭턴은 입구를 지킨다. 부품을 든 채 물러선 루이즈는 다시 통로 앞에 선다.',
    },
  },
  en: {
    ...FROST_SIGNAL_BRAND.en,
    name: 'Frostline',
    subtitle: 'The Third Signal',
    readyText: 'The shelter has lost power. Louise reaches the subway station with a replacement part for its emergency supply.',
    louise: 'Louise',
    jacton: 'Jacton',
    start2D: 'Play in 2D',
    start3D: 'Play in 3D',
    loading: 'Preparing the duel…',
    loadError: 'The duel could not load.',
    reload: 'Try loading again',
    controls: 'Desktop · WASD to move, mouse to aim',
    introLabel: 'First encounter',
    winLabel: 'Delivery complete',
    lossLabel: 'Defeat',
    pause: 'Pause',
    paused: 'Paused',
    resume: 'Resume',
    retry: 'Retry',
    retryBattle: 'Retry duel',
    leave: 'Back to playground',
    next: 'Next scene',
    skip: 'Skip',
    enter: 'Start duel',
    replay: 'Replay ending',
    sceneNumber: (current, total) => `Scene ${current}/${total}`,
    intro: [
      {
        art: 'louise',
        location: 'Station entrance',
        title: 'When the lights went out',
        body: 'The emergency power fails on a bitterly cold night. Carrying a replacement part, Louise heads underground to reach the shelter through the last open connection.',
        line: 'I have to get this to the shelter across the tracks.',
      },
      {
        art: 'jacton',
        location: 'Closed platform',
        title: 'The signalman’s warning',
        body: 'Jacton saw part of the passage give way. The former signalman closes off the tracks and steps into Louise’s path as she tries to pass.',
        line: 'Track closed. Step back.',
      },
    ],
    win: [
      {
        art: 'louise',
        location: 'Closed platform',
        title: 'A foothold in the ice',
        body: 'After Jacton falls, a loose section of the walkway shifts. Louise braces it with ice and reaches out to help him up.',
      },
      {
        art: 'jacton',
        location: 'Maintenance passage',
        title: 'Someone who knows the way',
        body: 'Jacton puts away his blade and opens a maintenance passage around the collapse. They head to the shelter together.',
        line: 'I know the way. Follow me.',
      },
      {
        art: 'lights',
        location: 'Emergency shelter',
        title: 'Lights on again',
        body: 'Louise’s part brings emergency power back. The shelter lights come on one by one. The delivery is complete.',
      },
    ],
    loss: {
      art: 'jacton',
      location: 'Closed platform',
      title: 'The passage is still closed',
      body: 'Jacton holds the entrance. Louise steps back with the part still in her bag, then returns to the passage for another try.',
    },
  },
}

function storyLocale(locale = 'ko') {
  return /^en(?:-|$)/i.test(locale) ? 'en' : 'ko'
}

export function frostSignalCopy(locale) {
  return story[storyLocale(locale)]
}

export function FrostSignalLoading({ error, retry }) {
  const locale = storyLocale(useRouter().locale)
  const text = story[locale]
  return <section className={`${styles.panel} ${styles.loading}`}>
    <div>
      <p role={error ? 'alert' : 'status'}>{error ? text.loadError : text.loading}</p>
      {error && <div className={styles.actions}>
        <StoryAction primary onClick={retry}>{text.reload}</StoryAction>
        <Link href="/playground" locale={locale} className={styles.action}>{text.leave}</Link>
      </div>}
    </div>
  </section>
}

function Portrait({ name }) {
  const image = <Image src={portraits[name]} alt="" fill unoptimized loading="eager"
    sizes="(max-width: 650px) 70vw, 55vw" />
  return name === 'louise' ? <div className={styles.louiseFront}>{image}</div> : image
}

function StoryPanel({ mode, headingId, panelRef, children, art }) {
  return <section ref={panelRef} className={styles.panel} data-frost-story={mode} data-story-art={art} aria-labelledby={headingId}>
    <div className={styles.scenery} aria-hidden="true">
      {mode === 'ready' ? <>
        <div className={styles.readyJacton}><Portrait name="jacton" /></div>
        <div className={styles.readyLouise}><Portrait name="louise" /></div>
      </> : portraits[art] && <div className={styles.portrait}><Portrait name={art} /></div>}
      {art === 'lights' && <div className={styles.shelter} />}
      <div className={styles.tint} />
    </div>
    {children}
  </section>
}

function StoryAction({ primary = false, onClick, children, disabled }) {
  return <button className={primary ? styles.primary : styles.action} type="button" onClick={onClick} disabled={disabled}>
    {children}
  </button>
}

function StorySequence({ text, locale, mode, onFinishIntro, onRetry, standalone }) {
  const [frame, setFrame] = useState(0)
  const headingId = useId()
  const heading = useRef(null)
  const panel = useRef(null)
  const scenes = mode === 'loss' ? [text.loss] : text[mode]
  const scene = scenes[frame]
  const lastFrame = frame === scenes.length - 1
  const label = mode === 'intro' ? text.introLabel : mode === 'win' ? text.winLabel : text.lossLabel
  const Heading = standalone ? 'h1' : 'h2'

  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0
    heading.current?.focus({ preventScroll: true })
  }, [frame])

  return <StoryPanel panelRef={panel} mode={mode} art={scene.art} headingId={headingId}>
    <div className={styles.sceneContent} key={frame}>
      <div className={styles.sceneMeta}>
        <span>{label}</span>
        <span>{scene.location}</span>
      </div>
      <Heading id={headingId} ref={heading} tabIndex={-1}>{scene.title}</Heading>
      <p className={styles.body}>{scene.body}</p>
      {scene.line && <p className={styles.line}>“{scene.line}”</p>}
      <div className={styles.actions}>
        {!lastFrame && <StoryAction primary onClick={()=>setFrame(frame + 1)}>{text.next} <span aria-hidden="true">→</span></StoryAction>}
        {mode === 'intro' ? lastFrame
          ? <StoryAction primary onClick={onFinishIntro}>{text.enter} <span aria-hidden="true">→</span></StoryAction>
          : <StoryAction onClick={onFinishIntro}>{text.skip}</StoryAction>
          : <>
            {mode === 'win' && lastFrame && <StoryAction onClick={()=>setFrame(0)}>{text.replay}</StoryAction>}
            {lastFrame && <StoryAction primary={mode === 'loss'} onClick={onRetry}>{text.retryBattle}</StoryAction>}
            <Link href="/playground" locale={locale} className={styles.action}>{text.leave}</Link>
          </>}
      </div>
      {scenes.length > 1 && <span className={styles.counter}>{text.sceneNumber(frame + 1, scenes.length)}</span>}
    </div>
  </StoryPanel>
}

export function FrostSignalStory({ locale, mode, onPrepare2D, onStart, onFinishIntro, onRetry, standalone = false }) {
  const text = frostSignalCopy(locale)
  const headingId = useId()
  if (mode !== 'ready') {
    return <StorySequence key={mode} text={text} locale={storyLocale(locale)} mode={mode}
      onFinishIntro={onFinishIntro} onRetry={onRetry} standalone={standalone} />
  }

  return <StoryPanel mode="ready" headingId={headingId}>
    <div className={styles.readyContent}>
      <p className={styles.matchup}>{text.louise} <span aria-hidden="true">/</span> {text.jacton}</p>
      <h1 className={styles.gameTitle} id={headingId}>{text.name}{' '}<span>{text.subtitle}</span></h1>
      <p className={styles.body}>{text.readyText}</p>
      <div className={styles.actions}>
        <Link href="/playground/frost-signal-3d" locale={storyLocale(locale)} className={styles.primary}>
          {text.start3D} <span aria-hidden="true">→</span>
        </Link>
        <button type="button" className={styles.action} onFocus={onPrepare2D} onPointerEnter={onPrepare2D}
          onClick={onStart}>{text.start2D}</button>
      </div>
      <p className={styles.controls}>{text.controls}</p>
    </div>
  </StoryPanel>
}
