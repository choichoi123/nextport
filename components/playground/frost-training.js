import Link from 'next/link'
import Image from 'next/image'
import { useCallback, useEffect, useRef, useState } from 'react'
import { canStartFrostSkill, createFrost, createFrostSkillRules, FROST_RULES, FROST_TIMING_FIELDS, isFrostJactonEnraged, isFrostLightInHitArea, resetFrostPracticeResources, stepFrost } from '@/lib/playground-frost.mjs'
import { createFrostInput, flushFrostPointer, pressFrostPointer, releaseFrostPointer, rotateFrostMovement } from '@/lib/playground-frost-input.mjs'
import { FROST_DEFEAT_DISPLAY_DURATION } from '@/lib/playground-frost-illustration.mjs'
import { frostJactonArmorFlash } from '@/lib/playground-frost-jacton-art.mjs'
import { createJactonSignalAudio, getJactonSignal, isJactonSignalCue } from '@/lib/playground-frost-jacton-signal.mjs'
import { createFrostVoice, getFrostJactonVoice, getFrostSkillVoice } from '@/lib/playground-frost-voice.mjs'
import { prefersFrostHighArt } from '@/lib/playground-frost-art-quality.mjs'
import { createFrostScene } from '@/lib/playground-frost-scene.mjs'
import { FrostSignalStory, frostSignalCopy } from './frost-signal-story'
import styles from '@/styles/playground-frost-training.module.css'

const drills = ['charge', 'approach', 'wall', 'height', 'reaction', 'launch', 'signal', 'reaper', 'paradox', 'memento']
const jactonPatterns = {
  paradox:['paradox','reaperThenParadox','paradoxThenReaper','stationaryReaper'],
  memento:['memento','reaperMementoParadoxReaper','reaperParadoxReaperMemento'],
}
const jactonPortrait = '/images/playground/frost-training/jacton-concept.webp'
const jactonIntroDuration = 1800
const voiceCaptionDuration = 2450
const voiceStartWindow = 650
const skills = Object.keys(FROST_RULES.skills)
const moveCodes = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])
const keyboardActions = { KeyJ:'light', KeyK:'burst', KeyQ:'freeze', KeyG:'spike', KeyF:'grab', Space:'slide', KeyE:'ultimate' }
const homeCamera = { yaw:0, pitch:.17 }
const isDevelopment = process.env.NODE_ENV === 'development'
const castBufferTime = 140
const timingFields = isDevelopment ? Object.entries(FROST_TIMING_FIELDS) : []
const defaultTimings = Object.fromEntries(timingFields.map(([key,field])=>[key,field.value]))
const hitTimingFields = timingFields.filter(([key])=>key.endsWith('Hit'))
const freezeTimingFields = timingFields.filter(([key])=>key.endsWith('Duration'))

const timingCopy = isDevelopment ? {
  ko: {
    button:'판정 조정', title:'스킬 판정 조정', hits:'타격 시점', freezes:'빙결 지속 시간', baseline:'기본',
    description:'다음 시전부터 적용됩니다. 진행 중인 수련, 시전, 빙결은 유지됩니다.',
    normal:'일반 동작', freeze:'드라이아이스 동작', slide:'결정 슬라이드는 접촉할 때 판정합니다.',
    burstHit:'샤드리볼버 첫 탄', grabHit:'감람석 망치',
    restore:'기본값 적용', cancel:'닫기', apply:'적용',
  },
  en: {
    button:'Timing', title:'Skill timing', hits:'Hit timing', freezes:'Freeze duration', baseline:'Default',
    description:'Changes apply on the next cast. Current casts, freezes, and training progress are preserved.',
    normal:'Standard action', freeze:'Dry Ice action', slide:'Crystal Slide hits on contact.',
    burstHit:'Shard Revolver first shot', grabHit:'Olivine hammer',
    restore:'Apply defaults', cancel:'Close', apply:'Apply',
  },
} : null

const copy = {
  ko: {
    title:'빙점 수련장', back:'놀이터', you:'루이즈', rival:'연습 상대',
    introLine:'극한의 추위를 안겨주겠어', voiceToggle:'캐릭터 음성', voiceOn:'음성 켜짐', voiceOff:'음성 꺼짐', aiVoice:'AI 음성',
    impactToggle:'전투 타격음', impactOn:'타격음 켜짐', impactOff:'타격음 꺼짐',
    drill:{ charge:'근접 수련', approach:'지면 공격 수련', wall:'벽 연계 수련', height:'높이차 수련',
      reaction:'피격 수련', launch:'공중 피격 수련', signal:'잭턴 신호 수련', reaper:'잭턴 리퍼 수련',
      paradox:'잭턴 패러독스 수련', memento:'잭턴 메멘토 수련' },
    tip:{ charge:'드라이아이스로 얼린 뒤 결정검과 샤드리볼버를 이어보세요.',
      approach:'아이스버그로 상대를 띄운 뒤 Space로 접근해 F나 우클릭을 이어보세요.',
      wall:'벽 앞의 상대에게 아이스버그 → 결정검 → 감람석을 이어보세요.',
      height:'Space로 단상에 오른 뒤, E를 누르고 단상 밖으로 이동해 보세요.',
      reaction:'상대가 돌진합니다. 시점을 돌려 다른 각도의 피격 자세를 확인해 보세요.',
      launch:'돌진을 맞으면 공중에 뜹니다. 시점을 돌려 추락과 다운 자세를 확인해 보세요.',
      signal:'잭턴의 가슴과 체력바 옆을 보세요. 켜진 칸이 늘면 돌진이 가까워집니다.',
      reaper:'잭턴이 단도를 세우면 옆으로 피하세요. 찌르기가 맞으면 넓은 사선 베기 세 번이 이어집니다.',
      stationaryReaper:'잭턴은 상대가 사거리에 들어오면 그 자리에서 리퍼를 사용합니다.',
      paradox:'바닥에 표시된 내려찍기 지점에서 벗어나세요. 연계를 고르면 첫 기술 적중 후 다음 기술이 이어집니다.',
      memento:'잭턴이 양손을 뻗는 자세를 보세요. 메멘토는 공중에서도 잡을 수 있습니다.' },
    jacton:{ name:'잭턴', title:'지하선로의 신호수', line:'폐쇄 구역이다. 물러서.', skip:'건너뛰기',
      holding:'단도 자세', loading:'잭턴 이미지를 불러오는 중입니다. 기존 상대와 바로 수련할 수 있습니다.',
      fallback:'잭턴 이미지를 불러오지 못해 기존 상대가 표시됩니다.', retry:'잭턴 이미지 다시 불러오기',
      mute:'신호음 끄기', unmute:'신호음 켜기', patternLabel:'잭턴의 기술',
      enraged:bonus=>`격앙 · 공격력 +${bonus}%`,
      intent:{reaper:'리퍼 준비',paradox:'패러독스 준비',memento:'메멘토 준비'},
      patterns:{paradox:'패러독스',reaperThenParadox:'리퍼 → 패러독스',paradoxThenReaper:'패러독스 → 리퍼',stationaryReaper:'제자리 리퍼',
        memento:'메멘토',reaperMementoParadoxReaper:'리퍼 → 메멘토 → 패러독스 → 제자리 리퍼',
        reaperParadoxReaperMemento:'리퍼 → 패러독스 → 제자리 리퍼 → 메멘토'},
      signal:{idle:'대기·회복',chase:'경계',tell:'진입 예고',tellLate:'진입 직전',charge:'돌진 중'},
      slashes:'사선 베기', armor:'슈퍼아머' },
    start:'수련 시작', restart:'다시 시작', resume:'이어서 수련', paused:'일시정지', win:'수련 성공', loss:'수련 실패',
    controls:'WASD 이동 · 마우스 시점 · Esc 일시정지', resetPractice:'R 쿨타임 초기화·체력 회복',
    artLoading:'캐릭터와 스킬 효과를 준비하는 중',
    artError:'루이즈 이미지를 불러오지 못했습니다.',
    lock:'마우스 고정', release:'커서 되찾기', lockTip:'커서를 화면에 고정해 시점을 계속 돌릴 수 있습니다.',
    lockUnavailable:'이 환경에서는 마우스 고정이 지원되지 않습니다.',
    lockError:'마우스를 고정하지 못했습니다. 경기장 안에서 계속 조준할 수 있습니다.',
    tell:'돌진 예고', charge:'돌진 중', recover:'반격할 틈', frozen:'빙결', down:'다운', launch:'공중에 뜸',
    ultimateCast:'영구동토 시전 중',
    grabAttempt:'잡는 중', held:'붙잡힘', grabHit:'감람석 적중 · 다운',
    grabRange:'잡기에는 거리가 멉니다.', grabAngle:'정면에 잡을 상대가 없습니다.', grabState:'현재 자세의 상대는 잡을 수 없습니다.',
    link:'연계 적중', precision:'근접 정타', late:'타격 전에 제압이 풀렸습니다.',
    missAngle:'조준 방향이 벗어났습니다.', missGround:'바닥에 찍힌 범위를 벗어났습니다.',
    hit:'명중', dodge:'돌진을 피했습니다.', hurt:'피격', knockedBack:'넉백', knockedDown:'다운', airborne:'공중 피격',
    reaperEvade:'리퍼 찌르기를 피했습니다.',
    glide:'결정 슬라이드', slideCut:'결정 슬라이드 · 베기',
    score:'연습 점수', winPoints:'승리', combo:'제압 연계', close:'근접 적중', loading:'수련장 준비 중',
    videoError:'이 브라우저에서 3D 경기장을 열 수 없습니다.', tryVideo:'다시 불러오기',
    label:'빙점 수련장 3인칭 전투 화면', drillLabel:'수련 상황',
    ability:{ light:'결정검', burst:'샤드리볼버', freeze:'드라이아이스', spike:'아이스버그', slide:'결정 슬라이드', ultimate:'영구동토', grab:'감람석' },
    keys:{ light:'좌클릭 / J', burst:'우클릭 / K', freeze:'양클릭 / Q', spike:'Shift + 좌클릭 / G', slide:'Space', ultimate:'E', grab:'F' },
  },
  en: {
    title:'Frostline', back:'Playground', you:'Louise', rival:'Practice target',
    introLine:'I’ll show you what bitter cold feels like.', voiceToggle:'Character voices', voiceOn:'Voice on', voiceOff:'Voice off', aiVoice:'AI voice',
    impactToggle:'Combat hit sounds', impactOn:'Hits on', impactOff:'Hits off',
    drill:{ charge:'Close-range practice', approach:'Ground strike practice', wall:'Wall combo', height:'Elevation practice',
      reaction:'Hit reaction practice', launch:'Airborne hit practice', signal:'Jacton signal practice',
      reaper:'Jacton Reaper practice', paradox:'Jacton Paradox practice', memento:'Jacton Memento practice' },
    tip:{ charge:'Freeze the target with Dry Ice, then follow up with Crystal Sword and Shard Revolver.',
      approach:'Lift the target with Iceberg, glide in with Space, then press F or right-click.',
      wall:'Try Iceberg → Crystal Sword → Olivine against the target by the wall.',
      height:'Use Space to glide onto the platform. Press E, then step off the edge.',
      reaction:'The rival charges. Turn the camera to see hit reactions from different angles.',
      launch:'Let the rival’s charge launch you. Turn the camera to see the fall and knockdown from different angles.',
      signal:'Watch Jacton’s badge and health display. More lit segments mean the charge is closer.',
      reaper:'Sidestep when Jacton raises his knife. If the thrust connects, three wide diagonal slashes follow.',
      stationaryReaper:'Once you are in range, Jacton uses Reaper without lunging.',
      paradox:'Step away from the marked landing spot. In a combo, landing the opening hit sets up the next skill.',
      memento:'Watch for Jacton reaching with both hands. Memento can catch you in the air.' },
    jacton:{ name:'Jacton', title:'Track Signalman', line:'Track closed. Step back.', skip:'Skip intro',
      holding:'Knife stance', loading:'Jacton’s art is loading. You can start with the practice target.',
      fallback:'Jacton’s art could not load. The practice target is shown.', retry:'Retry Jacton art',
      mute:'Mute signal', unmute:'Unmute signal', patternLabel:'Jacton’s attacks',
      enraged:bonus=>`Enraged · +${bonus}% damage`,
      intent:{reaper:'Reaper incoming',paradox:'Paradox incoming',memento:'Memento incoming'},
      patterns:{paradox:'Paradox',reaperThenParadox:'Reaper → Paradox',paradoxThenReaper:'Paradox → Reaper',stationaryReaper:'Stationary Reaper',
        memento:'Memento',reaperMementoParadoxReaper:'Reaper → Memento → Paradox → Stationary Reaper',
        reaperParadoxReaperMemento:'Reaper → Paradox → Stationary Reaper → Memento'},
      signal:{idle:'Standby / recovery',chase:'Alert',tell:'Charge warning',tellLate:'Charge imminent',charge:'Charging'},
      slashes:'Slashes', armor:'Super armor' },
    start:'Start training', restart:'Restart', resume:'Resume training', paused:'Paused', win:'Drill cleared', loss:'Defeated',
    controls:'WASD to move · Mouse to look · Esc to pause', resetPractice:'R resets cooldowns and restores health',
    artLoading:'Preparing the character and skill effects',
    artError:'Louise’s sprites could not load.',
    lock:'Capture mouse', release:'Release mouse', lockTip:'Capture the cursor to turn freely.',
    lockUnavailable:'Mouse capture is unavailable in this environment.',
    lockError:'Mouse capture failed. You can still aim inside the arena.',
    tell:'Charge incoming', charge:'Charging', recover:'Rival open', frozen:'Frozen', down:'Knocked down', launch:'Launched',
    ultimateCast:'Casting Permafrost',
    grabAttempt:'Reaching for the target', held:'Grabbed', grabHit:'Olivine hit · Knocked down',
    grabRange:'The target is too far to grab.', grabAngle:'No target to grab ahead.', grabState:'The target cannot be grabbed in this state.',
    link:'Follow-up hit', precision:'Point-blank hit', late:'The rival recovered before impact.',
    missAngle:'Aim missed the rival.', missGround:'The rival avoided the impact area.',
    hit:'Hit', dodge:'Charge avoided.', hurt:'Hit taken', knockedBack:'Knocked back', knockedDown:'Knocked down', airborne:'Launched',
    reaperEvade:'Reaper thrust avoided.',
    glide:'Crystal Slide', slideCut:'Crystal Slide · Slash',
    score:'Drill score', winPoints:'Victory', combo:'Follow-up', close:'Point-blank hit', loading:'Preparing the arena',
    videoError:'The 3D arena could not start in this browser.', tryVideo:'Reload',
    label:'Frostline third-person combat arena', drillLabel:'Training drill',
    ability:{ light:'Crystal Sword', burst:'Shard Revolver', freeze:'Dry Ice', spike:'Iceberg', slide:'Crystal Slide', ultimate:'Permafrost', grab:'Olivine' },
    keys:{ light:'LMB / J', burst:'RMB / K', freeze:'LMB + RMB / Q', spike:'Shift + LMB / G', slide:'Space', ultimate:'E', grab:'F' },
  },
}

function describeEvent(event, t) {
  if (!event) return ''
  if (event.type === 'miss') {
    if (event.action === 'grab') {
      if (event.reason === 'angle') return t.grabAngle
      if (event.reason === 'range') return t.grabRange
      return t.grabState
    }
    if (event.reason === 'angle') return t.missAngle
    return event.action === 'spike' ? t.missGround : ''
  }
  if (event.type === 'frozen') return t.frozen
  if (event.type === 'down') return t.down
  if (event.type === 'launch') return t.launch
  if (event.type === 'rivalHit') return t.hurt
  if (event.type === 'rivalMiss') return event.action === 'reaper'
    ? (event.stage === 'thrust' ? t.reaperEvade : '')
    : t.dodge
  if (event.type === 'slide') return t.glide
  if (event.action === 'slideCut' && event.damage) return t.slideCut
  if (event.type === 'grabHold') return t.held
  if (event.type === 'grabImpact') return t.grabHit
  if (event.comboExpired) return t.late
  if (event.combo) return t.link
  if (event.close) return t.precision
  if (event.action === 'burst' && event.finalHit) return t.launch
  return event.type === 'hit' ? t.hit : ''
}

function formatCooldown(ms) {
  if (ms >= 10000) return `${Math.ceil(ms / 1000)}s`
  return `${(Math.ceil(ms / 100) / 10).toFixed(1)}s`
}

function createPractice(drill, rivalLook, jactonPattern) {
  const passiveRival = !['reaction','launch'].includes(drill) && !isJactonCombatDrill(drill)
  const rivalMaxHp = rivalLook === 'jacton' ? FROST_RULES.maxJactonHp : FROST_RULES.maxRivalHp
  return createFrost(drill === 'signal' ? 'charge' : drill, { passiveRival,rivalMaxHp,jactonPattern,rivalKind:rivalLook })
}

function isJactonCombatDrill(drill) {
  return drill === 'signal' || drill === 'reaper' || Object.hasOwn(jactonPatterns, drill)
}

function isJactonDrill(drill) {
  return drill === 'charge' || isJactonCombatDrill(drill)
}

function HealthBar({ label, value, max, rival = false, effectColor, children }) {
  return (
    <div className={styles.health} data-rival={rival} data-effect-color={effectColor}>
      <div className={styles.healthText}><strong>{label}</strong><span>{Math.ceil(value)} / {max}</span></div>
      <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className={styles.healthMeter}
        style={{'--health-fill':`${value / max * 100}%`}}>
        <span />
      </div>
      {children}
    </div>
  )
}

function JactonSignal({ signal, labels }) {
  return (
    <div className={styles.jactonSignal} role="status" data-signal-level={signal.level}>
      <div className={styles.jactonSignalSlots} aria-hidden="true">
        {[1,2,3].map(slot=><i key={slot} data-lit={slot <= signal.level} />)}
      </div>
      <span>{labels[signal.key]}</span>
    </div>
  )
}

function FrostTimingDialog({ dialog, locale, abilities, draft, setDraft, onClose, onApply }) {
  const t = timingCopy[locale]
  return (
    <dialog id="frost-timing-dialog" ref={dialog} className={styles.timingDialog} aria-labelledby="frost-timing-title"
      aria-describedby="frost-timing-description" onClose={onClose}>
      <form onSubmit={event=>{
        event.preventDefault()
        onApply(Object.fromEntries(timingFields.map(([key])=>[key,Number(draft[key])])))
      }}>
        <h2 id="frost-timing-title">{t.title}</h2>
        <p id="frost-timing-description">{t.description}</p>
        <p className={styles.timingDurations}>
          <span>{t.normal} <strong>{FROST_RULES.castTimes.standard} ms</strong></span>
          <span>{t.freeze} <strong>{FROST_RULES.castTimes.freeze} ms</strong></span>
        </p>
        {[[t.hits,hitTimingFields],[t.freezes,freezeTimingFields]].map(([legend,fields])=>(
          <fieldset className={styles.timingGroup} key={legend}>
            <legend>{legend}</legend>
            {fields.map(([key,field])=>(
              <div className={styles.timingField} key={key}>
                <label htmlFor={`frost-timing-${key}`}>{t[key] ?? abilities[field.skill]}</label>
                <div className={styles.timingInput}>
                  <input id={`frost-timing-${key}`} name={key} type="number" inputMode="numeric" step="1" required
                    min={field.min} max={field.max} value={draft[key]} aria-describedby={`frost-timing-${key}-help`}
                    onChange={event=>{
                      const value=event.currentTarget.value
                      setDraft(values=>({...values,[key]:value}))
                    }} />
                  <span aria-hidden="true">ms</span>
                </div>
                <small id={`frost-timing-${key}-help`}>{t.baseline} {field.value} ms · {field.min}–{field.max} ms</small>
              </div>
            ))}
          </fieldset>
        ))}
        <p>{t.slide}</p>
        <div className={styles.timingActions}>
          <button type="button" className={styles.secondary} onClick={()=>onApply(defaultTimings)}>{t.restore}</button>
          <button type="button" className={styles.secondary} onClick={()=>dialog.current.close()}>{t.cancel}</button>
          <button type="submit" className={styles.primary}>{t.apply}</button>
        </div>
      </form>
    </dialog>
  )
}

export default function FrostTraining({ locale, publicDuel = false }) {
  const t = copy[locale]
  const story = publicDuel ? frostSignalCopy(locale) : null
  const jacton = t.jacton
  const tuning = publicDuel ? null : timingCopy?.[locale]
  const [drill, setDrill] = useState('charge')
  const [view, setView] = useState(() => publicDuel ? createFrost(undefined,{publicDuel:true}) : createPractice('charge'))
  const [mode, setMode] = useState('ready')
  const [graphics, setGraphics] = useState('loading')
  const [artStatus, setArtStatus] = useState('loading')
  const [jactonArtStatus, setJactonArtStatus] = useState('loading')
  const [rivalLook, setRivalLook] = useState(publicDuel ? 'jacton' : 'scout')
  const [holding, setHolding] = useState(false)
  const [signalMuted, setSignalMuted] = useState(false)
  const [voiceMuted, setVoiceMuted] = useState(false)
  const [impactMuted, setImpactMuted] = useState(false)
  const [voiceCaption, setVoiceCaption] = useState(null)
  const [captured, setCaptured] = useState(false)
  const [canCapture, setCanCapture] = useState(false)
  const [captureError, setCaptureError] = useState(false)
  const [appliedTimings, setAppliedTimings] = useState(defaultTimings)
  const [timingDraft, setTimingDraft] = useState(defaultTimings)
  const timingDialog = useRef(null)
  const timingButton = useRef(null)
  const startButton = useRef(null)
  const skipButton = useRef(null)
  const resumeAfterTiming = useRef(false)
  const skillRules = useRef(undefined)
  const canvas = useRef(null)
  const crosshair = useRef(null)
  const scene = useRef(null)
  const redraw = useRef(false)
  const current = useRef(view)
  const camera = useRef({...homeCamera})
  const phase = useRef('ready')
  const selectedDrill = useRef('charge')
  const selectedJactonPatterns = useRef({paradox:'paradox',memento:'memento'})
  const jactonReady = useRef(false)
  const currentLook = useRef(publicDuel ? 'jacton' : 'scout')
  const holdingPreview = useRef(false)
  const muted = useRef(false)
  const signalAudio = useRef(null)
  const voiceAudio = useRef(null)
  const voiceMutedRef = useRef(false)
  const impactMutedRef = useRef(false)
  const voiceEntry = useRef(null)
  const voiceCaptionUntil = useRef(0)
  const introUntil = useRef(0)
  const introPlayed = useRef(false)
  const resetClock = useRef(false)
  const keys = useRef(new Set())
  const clicks = useRef(null)
  const actions = useRef([])

  const clearInput = useCallback(() => {
    keys.current.clear()
    clicks.current = createFrostInput()
    actions.current = []
    redraw.current = true
  }, [])

  const loadPlayerArt = useCallback(async () => {
    const renderer = scene.current
    if (!renderer) return
    setArtStatus('loading')
    const loaded = await renderer.loadPlayerArt()
    if (scene.current !== renderer) return
    setArtStatus(loaded ? 'ready' : 'error')
    redraw.current = true
  }, [])

  const preparePractice = useCallback(nextDrill => {
    const look = publicDuel || (isJactonDrill(nextDrill) && jactonReady.current) ? 'jacton' : 'scout'
    current.current = publicDuel ? createFrost(undefined,{publicDuel:true})
      : createPractice(nextDrill,look,selectedJactonPatterns.current[nextDrill])
    currentLook.current = look
    setRivalLook(look)
    setView(current.current)
    redraw.current = true
    return look
  }, [publicDuel])

  const loadJactonArt = useCallback(async () => {
    const renderer = scene.current
    if (!renderer) return
    setJactonArtStatus('loading')
    const loaded = await renderer.loadJactonArt().catch(()=>false)
    if (scene.current !== renderer) return
    jactonReady.current = loaded
    if (phase.current === 'ready') preparePractice(selectedDrill.current)
    setJactonArtStatus(loaded ? 'ready' : 'error')
  }, [preparePractice])

  const stopVoice = useCallback((options) => {
    voiceEntry.current = null
    voiceAudio.current?.stop(options)
    voiceCaptionUntil.current = 0
    setVoiceCaption(null)
  }, [])

  const playRound = useCallback(() => {
    scene.current?.setPreparationDrill(null)
    clearInput()
    resetClock.current = true
    phase.current = 'playing'
    setMode('playing')
    canvas.current?.focus({ preventScroll:true })
    const entry = voiceEntry.current
    if (entry) {
      const now = performance.now()
      voiceCaptionUntil.current = now + voiceCaptionDuration
      setVoiceCaption('caption')
      void entry.clip?.then(clip => {
        if (voiceEntry.current !== entry || phase.current !== 'playing' || voiceMutedRef.current ||
          performance.now() - now > voiceStartWindow) return
        if (voiceAudio.current?.play(clip)) setVoiceCaption('playing')
      })
    }
  }, [clearInput])

  const finishIntro = useCallback(() => {
    if (phase.current !== 'intro') return
    introPlayed.current = true
    playRound()
  }, [playRound])

  const pause = useCallback(() => {
    if (publicDuel && phase.current === 'intro') return
    stopVoice()
    voiceAudio.current?.stopImpacts()
    if (phase.current === 'intro') {
      clearInput()
      phase.current = 'ready'
      setMode('ready')
      return
    }
    if (phase.current !== 'playing') return
    clearInput()
    phase.current = 'paused'
    setMode('paused')
    setView(current.current)
    if (document.pointerLockElement === canvas.current) document.exitPointerLock()
  }, [clearInput, publicDuel, stopVoice])

  useEffect(() => {
    if (!publicDuel && mode === 'intro') skipButton.current?.focus({ preventScroll:true })
    if (publicDuel && mode === 'paused' && document.hasFocus()) startButton.current?.focus({preventScroll:true})
  }, [mode, publicDuel])

  useEffect(() => {
    const field = canvas.current
    const desktopPointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    const wantsHighArt = (dpr) => prefersFrostHighArt({
      finePointer:desktopPointer.matches,
      viewportWidth:window.innerWidth, viewportHeight:window.innerHeight,
      screenWidth:window.screen.width, screenHeight:window.screen.height,
      pixelRatio:dpr,
    })
    let renderer
    try {
      renderer = createFrostScene(field, { signalStation:publicDuel, onArtChange:()=>{ redraw.current = true },
        antialias:!wantsHighArt(window.devicePixelRatio || 1) })
      if (!renderer) throw new Error('WebGL unavailable')
    } catch {
      setGraphics('unavailable')
      return
    }
    scene.current = renderer
    renderer.setPreparationDrill(publicDuel ? 'memento' : selectedDrill.current,
      publicDuel ? 'reaperMementoParadoxReaper' : selectedJactonPatterns.current[selectedDrill.current])
    clearInput()
    setCanCapture(typeof field.requestPointerLock === 'function' && typeof document.exitPointerLock === 'function')
    setGraphics('ready')
    void loadPlayerArt()
    void loadJactonArt()
    const portrait = new window.Image()
    portrait.src = jactonPortrait
    let raf = 0, previousTime = 0, lastUiRefresh = 0
    let dirty = true, lastState = null, sampling = false
    let mouseSwordAt = null
    let defeatStartedAt = 0
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')

    function resize() {
      const {width, height} = field.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const useHighArt = wantsHighArt(dpr)
      renderer.resize(Math.max(1,width), Math.max(1,height), dpr, useHighArt)
      renderer.setHighArt(useHighArt)
      dirty = true
    }
    const observer = new ResizeObserver(resize)
    observer.observe(field)
    resize()

    function frame(now) {
      if (resetClock.current) {
        previousTime = now
        resetClock.current = false
        renderer.resetFrameSamples()
      }
      const elapsed = previousTime ? now - previousTime : 0
      const dt = Math.min(40, elapsed)
      previousTime = now
      const playing = phase.current === 'playing'
      if (playing && sampling) renderer.sampleFrame(elapsed)
      else if (sampling) renderer.resetFrameSamples()
      sampling = playing
      if (voiceCaptionUntil.current && now >= voiceCaptionUntil.current) {
        voiceCaptionUntil.current = 0
        setVoiceCaption(null)
      }
      const signalDrill = currentLook.current === 'jacton' && selectedDrill.current === 'signal'
      if (phase.current === 'intro' && now >= introUntil.current) finishIntro()
      else if (phase.current === 'playing' && dt > 0) {
        const held = keys.current
        const side = Number(held.has('KeyD')) - Number(held.has('KeyA'))
        const forward = Number(held.has('KeyW') || held.has('ArrowUp')) - Number(held.has('KeyS') || held.has('ArrowDown'))
        const turn = Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'))
        camera.current.yaw += turn * dt * .0026
        const click = flushFrostPointer(clicks.current, now)
        if (click) actions.current.push(click)
        const before = current.current
        const queued = actions.current[0]
        const playerMode = before.player.mode
        const interruptsMotion = (queued?.action === 'light' && playerMode === 'slide' && before.now < before.slidePath.endsAt) ||
          playerMode === 'defrost'
        const waitsForRecovery = queued && playerMode !== 'ready' && playerMode !== 'landing' && !interruptsMotion &&
          before.player.modeUntil - before.now <= castBufferTime &&
          before.cooldowns[queued.action] <= before.player.modeUntil
        if (waitsForRecovery && actions.current.length > 1) actions.current.length = 1
        const input = waitsForRecovery ? null : actions.current.shift()
        const point = input && (input.aim ?? renderer.aimAt(before, { ...camera.current, aimAtRival:input.action === 'spike',
          forSlide:input.action === 'slide',
          reducedMotion:reduce.matches }))
        const next = stepFrost(before, dt, {
          ...rotateFrostMovement(side, forward, camera.current.yaw),
          yaw:camera.current.yaw, aimX:point?.x, aimZ:point?.z, action:input?.action,
          actionYaw:input?.aim?.yaw ?? camera.current.yaw,
          skillRules:skillRules.current,
        })
        if (next.player.mode === 'light' && playerMode !== 'light') {
          mouseSwordAt = input?.action === 'light' && input.aim ? next.player.modeSince : null
        }
        current.current = next
        const skillVoice = voiceMutedRef.current ? null : getFrostSkillVoice(before, next)
        if (skillVoice) {
          voiceEntry.current = null
          voiceAudio.current?.playSkill(skillVoice)
        }
        const jactonVoice = voiceMutedRef.current ? null : getFrostJactonVoice(before, next)
        if (next !== before && !impactMutedRef.current) {
          if (next.phase === 'loss') voiceAudio.current?.stopImpacts()
          if (next.playerImpacts || next.jactonImpacts) {
            voiceAudio.current?.playImpacts(next.playerImpacts, next.jactonImpacts)
          }
        }
        const previousSignal = getJactonSignal(before, signalDrill)
        const nextSignal = getJactonSignal(next, signalDrill)
        if (!muted.current && isJactonSignalCue(previousSignal,nextSignal)) signalAudio.current?.play()
        if (now - lastUiRefresh >= 70 || next.lastEvent !== before.lastEvent ||
          next.rival.mode !== before.rival.mode || next.player.mode !== before.player.mode || nextSignal.key !== previousSignal.key) {
          setView(next)
          lastUiRefresh = now
        }
        if (next.phase !== 'active') {
          // The hammer line starts at impact, shortly before the victory screen.
          stopVoice({ finishHammer:next.phase === 'win' })
          clearInput()
          const showDefeat = (publicDuel || next.phase === 'loss') && !reduce.matches
          defeatStartedAt = now
          phase.current = showDefeat ? 'defeat' : 'result'
          setMode(phase.current)
          setView(next)
          if (document.pointerLockElement === field) document.exitPointerLock()
        }
        // An impact that ends the round still gets its short effort sound.
        if (jactonVoice) voiceAudio.current?.playJacton(jactonVoice)
      }
      const state = current.current
      const showingDefeat = phase.current === 'defeat'
      const defeatElapsed = showingDefeat ? Math.min(now - defeatStartedAt, FROST_DEFEAT_DISPLAY_DURATION) : undefined
      if (phase.current === 'playing' || showingDefeat || state !== lastState || dirty || redraw.current) {
        const reticle = crosshair.current
        if (reticle && phase.current === 'playing') {
          const inRange = String(isFrostLightInHitArea(state,camera.current.yaw))
          if (reticle.dataset.inRange !== inRange) reticle.dataset.inRange = inRange
        }
        const pending = clicks.current.pending?.command
        const {player} = state
        const canRaiseSword = phase.current === 'playing' && pending?.action === 'light' && canStartFrostSkill(state,'light')
        renderer.render(state, {
          ...camera.current,reducedMotion:reduce.matches,
          defeatElapsed:state.phase === 'loss' ? defeatElapsed : undefined,
          rivalDefeatElapsed:publicDuel && state.phase === 'win' ? defeatElapsed : undefined,
          pendingSwordYaw:canRaiseSword ? pending.aim.yaw : null,
          mouseSword:player.mode === 'light' && player.modeSince === mouseSwordAt,
          rivalLook:currentLook.current,
          jactonHolding:publicDuel || isJactonCombatDrill(selectedDrill.current) || holdingPreview.current,
          jactonSignal:getJactonSignal(state,signalDrill && phase.current !== 'ready').level,
        })
        lastState = state
        dirty = false
        redraw.current = false
      }
      if (showingDefeat && (reduce.matches || defeatElapsed >= FROST_DEFEAT_DISPLAY_DURATION)) {
        phase.current = 'result'
        setMode('result')
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    function onVisibility() {
      if (document.hidden) pause()
    }
    let wasCaptured = false
    function onPointerLockChange() {
      const locked = document.pointerLockElement === field
      if (locked && phase.current !== 'playing') {
        document.exitPointerLock()
        return
      }
      if (!locked && wasCaptured && phase.current === 'playing') pause()
      if (locked) setCaptureError(false)
      wasCaptured = locked
      setCaptured(locked)
    }
    function onPointerLockError() {
      setCaptureError(true)
    }
    function onMouseUp(event) {
      releaseFrostPointer(clicks.current, event.button, {
        resolveSingle:phase.current === 'playing' && current.current.player.mode === 'defrost',
      })
    }
    function onWheel(event) {
      if (phase.current !== 'playing' || event.ctrlKey || event.deltaY >= 0) return
      event.preventDefault()
      if (!actions.current.some(input=>input.action === 'defrost')) actions.current.unshift({action:'defrost'})
    }
    function onPointerCancel() {
      clearInput()
    }
    function onContextLost(event) {
      event.preventDefault()
      pause()
      setGraphics('unavailable')
    }
    field.addEventListener('blur', pause)
    field.addEventListener('wheel', onWheel, {passive:false})
    field.addEventListener('webglcontextlost', onContextLost)
    document.addEventListener('pointerlockchange', onPointerLockChange)
    document.addEventListener('pointerlockerror', onPointerLockError)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', pause)
    desktopPointer.addEventListener('change', resize)
    window.addEventListener('resize', resize)
    window.addEventListener('nextport:playground-menu-open', pause)
    window.addEventListener('mouseup', onMouseUp)
    window.addEventListener('pointercancel', onPointerCancel)
    return () => {
      clearInput()
      cancelAnimationFrame(raf)
      observer.disconnect()
      field.removeEventListener('blur', pause)
      field.removeEventListener('wheel', onWheel)
      field.removeEventListener('webglcontextlost', onContextLost)
      document.removeEventListener('pointerlockchange', onPointerLockChange)
      document.removeEventListener('pointerlockerror', onPointerLockError)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', pause)
      desktopPointer.removeEventListener('change', resize)
      window.removeEventListener('resize', resize)
      window.removeEventListener('nextport:playground-menu-open', pause)
      window.removeEventListener('mouseup', onMouseUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      if (document.pointerLockElement === field) document.exitPointerLock()
      signalAudio.current?.dispose()
      signalAudio.current = null
      voiceEntry.current = null
      voiceCaptionUntil.current = 0
      voiceAudio.current?.dispose()
      voiceAudio.current = null
      jactonReady.current = false
      scene.current = null
      renderer.dispose()
    }
  }, [clearInput, finishIntro, loadJactonArt, loadPlayerArt, pause, publicDuel, stopVoice])

  function start(nextDrill = drill, resume = false) {
    if (publicDuel && !canPlay) return
    setCaptureError(false)
    const entering = !resume && phase.current === 'ready'
    const voices = !voiceMutedRef.current
    const impacts = !impactMutedRef.current
    const audio = voices || impacts ? (voiceAudio.current ??= createFrostVoice()) : null
    const clip = audio?.prepare(entering && voices, { voices, impacts })
    if (!resume) {
      stopVoice()
      audio?.stopImpacts()
      if (entering) voiceEntry.current = { clip }
      camera.current = {...homeCamera}
      const look = preparePractice(nextDrill)
      if (!publicDuel && look === 'jacton' && nextDrill === 'charge' && entering && !introPlayed.current) {
        clearInput()
        introUntil.current = performance.now() + jactonIntroDuration
        phase.current = 'intro'
        setMode('intro')
        return
      }
    }
    if (nextDrill === 'signal' && currentLook.current === 'jacton' && !muted.current) unlockSignalAudio()
    playRound()
  }

  function unlockSignalAudio() {
    signalAudio.current ??= createJactonSignalAudio()
    void signalAudio.current.unlock()
  }

  function toggleSignalMute() {
    muted.current = !muted.current
    setSignalMuted(muted.current)
    if (!muted.current) unlockSignalAudio()
  }

  function toggleVoiceMute() {
    voiceMutedRef.current = !voiceMutedRef.current
    setVoiceMuted(voiceMutedRef.current)
    if (voiceMutedRef.current) {
      if (voiceEntry.current) voiceEntry.current = { clip:null }
      voiceAudio.current?.stop()
      setVoiceCaption(value=>value ? 'caption' : null)
    } else {
      const voice = voiceAudio.current ??= createFrostVoice()
      void voice.prepare()
    }
  }

  function toggleImpactMute() {
    impactMutedRef.current = !impactMutedRef.current
    setImpactMuted(impactMutedRef.current)
    if (impactMutedRef.current) voiceAudio.current?.stopImpacts()
    else {
      const audio = voiceAudio.current ??= createFrostVoice()
      void audio.prepare(false, { voices:false, impacts:true })
    }
  }

  function toggleHolding() {
    holdingPreview.current = !holdingPreview.current
    setHolding(holdingPreview.current)
    redraw.current = true
    if (phase.current === 'playing') canvas.current?.focus({ preventScroll:true })
  }

  function openTiming() {
    const dialog=timingDialog.current
    if (!dialog || dialog.open) return
    resumeAfterTiming.current=phase.current==='playing'
    pause()
    setTimingDraft(appliedTimings)
    dialog.showModal()
  }

  function closeTiming() {
    if (resumeAfterTiming.current && phase.current==='paused') start(drill,true)
    else timingButton.current?.focus({preventScroll:true})
    resumeAfterTiming.current=false
  }

  function applyTiming(values) {
    skillRules.current=createFrostSkillRules(values)
    setAppliedTimings(values)
    timingDialog.current.close()
  }

  function selectDrill(next) {
    stopVoice()
    voiceAudio.current?.stopImpacts()
    setDrill(next)
    selectedDrill.current = next
    clearInput()
    camera.current = {...homeCamera}
    phase.current = 'ready'
    scene.current?.setPreparationDrill(next,selectedJactonPatterns.current[next])
    setMode('ready')
    preparePractice(next)
  }

  function selectJactonPattern(next) {
    selectedJactonPatterns.current[drill] = next
    scene.current?.setPreparationDrill(drill,next)
    preparePractice(drill)
  }

  function keyDown(event) {
    if (phase.current !== 'playing' || event.ctrlKey || event.altKey || event.metaKey || event.nativeEvent?.isComposing) return
    if (!publicDuel && isDevelopment && event.code === 'KeyR') {
      event.preventDefault()
      if (!event.repeat) {
        voiceAudio.current?.stopImpacts()
        current.current = resetFrostPracticeResources(current.current)
        setView(current.current)
      }
      return
    }
    if (event.code === 'Escape') {
      event.preventDefault()
      pause()
      return
    }
    const action = keyboardActions[event.code]
    if (!moveCodes.has(event.code) && !action && (publicDuel || event.code !== 'KeyT')) return
    event.preventDefault()
    if (moveCodes.has(event.code)) keys.current.add(event.code)
    else if (!event.repeat && action) actions.current.push({action})
    else if (!event.repeat) start()
  }

  function look(event) {
    if (phase.current !== 'playing' || event.pointerType === 'touch') return
    camera.current.yaw += (event.movementX || 0) * .0036
    camera.current.pitch = Math.max(-.04, Math.min(.66, camera.current.pitch + (event.movementY || 0) * .0026))
  }

  function mouseDown(event) {
    if (phase.current !== 'playing' || event.nativeEvent.sourceCapabilities?.firesTouchEvents || (event.button !== 0 && event.button !== 2)) return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll:true })
    const aim = { ...scene.current.aimAt(current.current, { ...camera.current, aimAtRival:event.shiftKey && event.button === 0 }), yaw:camera.current.yaw }
    const state = current.current
    const slideCut = event.button === 0 && !event.shiftKey && state.player.mode === 'slide' && state.now < state.slidePath.endsAt
    const click = pressFrostPointer(clicks.current, event.button, {
      shift:event.shiftKey, immediateLight:slideCut, now:performance.now(), aim,
    })
    if (click && slideCut) actions.current.unshift(click)
    else if (click) actions.current.push(click)
  }

  function toggleCapture() {
    const field = canvas.current
    if (!canCapture || !field || phase.current === 'intro') return
    if (document.pointerLockElement === field) {
      document.exitPointerLock()
      return
    }
    if (mode === 'paused') start(drill, true)
    else if (mode !== 'playing' && !publicDuel) start()
    if (phase.current !== 'playing') return
    setCaptureError(false)
    try {
      // Current implementations return a promise. Older ones report rejection
      // with a pointerlockerror event instead.
      field.requestPointerLock()?.catch(()=>setCaptureError(true))
    } catch {
      setCaptureError(true)
    }
  }

  const canPlay = graphics === 'ready' && artStatus === 'ready' && (!publicDuel || jactonArtStatus === 'ready')
  const result = view.result
  const rivalMode = ['tell', 'charge', 'recover', 'frozen', 'down', 'launch', 'held'].includes(view.rival.mode) ? t[view.rival.mode] : ''
  const event = view.lastEvent
  const showEvent = event && view.now - event.at < 1450 && (event.type !== 'frozen' || view.rival.mode === 'frozen')
  const eventText = showEvent ? describeEvent(event, t) : ''
  const activeWindup = view.player.skill?.windup ?? FROST_RULES.skills[view.player.mode]?.windup
  const preparingUltimate = view.player.mode === 'ultimate' && view.now < view.player.modeSince + activeWindup
  const preparingGrab = view.player.mode === 'grab' && view.now < view.player.modeSince + activeWindup
  const playerReaction = view.player.mode === 'hurt' ? t.hurt
    : view.player.mode === 'knockback' ? t.knockedBack : view.player.mode === 'launch' ? t.airborne
    : view.player.mode === 'down' ? t.knockedDown : ''
  const status = playerReaction || (preparingGrab ? t.grabAttempt : view.player.mode === 'slideCut' ? t.slideCut
    : view.rival.mode === 'tell' ? rivalMode : preparingUltimate ? t.ultimateCast : eventText || rivalMode)
  const burstHit = eventText && status === eventText && event?.action === 'burst' && event.hitIndex > 0 ? event : null
  const pregame = mode === 'ready'
  const patternChoices = jactonPatterns[drill]
  const drillTip = t.tip[drill === 'paradox' && view.jactonPattern === 'stationaryReaper' ? 'stationaryReaper' : drill]
  const jactonOnStage = rivalLook === 'jacton'
  const jactonEnraged = isFrostJactonEnraged(view.rival)
  const showChargeSignal = jactonOnStage && drill === 'signal'
  const jactonSignal = getJactonSignal(view, showChargeSignal && !pregame)
  const slash = view.rival.mode === 'reaperSlash' ? FROST_RULES.reaper
    : view.rival.mode === 'paradoxSlash' ? FROST_RULES.paradox : null
  const rivalEvent = view.lastRivalEvent
  const rivalStrike = slash && rivalEvent?.stage === 'slash' && rivalEvent.at >= view.rival.modeSince ? rivalEvent.strike : 0
  const showArmor = jactonOnStage && view.rival.mode === 'cutOff' && frostJactonArmorFlash(view.rival.cutOffArmorHit,view.now) > 0
  const holdingButton = (!publicDuel && drill === 'charge' && jactonOnStage) && (
    <button type="button" className={styles.secondary} aria-pressed={holding}
      onPointerDown={event=>event.preventDefault()} onClick={toggleHolding}>{jacton.holding}</button>
  )
  const signalButton = showChargeSignal && (
    <button type="button" className={styles.secondary}
      onPointerDown={event=>event.preventDefault()} onClick={toggleSignalMute}>
      {signalMuted ? jacton.unmute : jacton.mute}
    </button>
  )
  const publicStoryMode = publicDuel && canPlay && (
    pregame ? 'intro' : mode === 'result' ? view.phase : null
  )
  const rivalIntent = publicDuel && mode === 'playing' && view.rival.mode === 'jactonTell'
    ? jacton.intent[view.rival.jactonIntent] : null

  return (
    <section className={styles.page} data-frost-mode={mode} data-frost-variant={publicDuel ? 'signal' : undefined}
      data-player-motion={view.player.mode}
      data-player-falling={Boolean(view.player.drop)} data-player-art={canPlay ? 'sprite' : undefined}
      data-rival-look={rivalLook} data-jacton-holding={jactonOnStage && (publicDuel || isJactonCombatDrill(drill) || holding)}>
      <header className={styles.top}>
        <div className={styles.title}>
          <Link href="/playground" aria-label={t.back}>← <span>{t.back}</span></Link>
          <h1>{story?.title ?? t.title}</h1>
        </div>
        <div className={styles.topActions}>
          {mode === 'playing' && <button type="button" onPointerDown={event=>event.preventDefault()}
            onClick={publicDuel ? pause : ()=>start()}>{story?.pause ?? t.restart}</button>}
          {(mode === 'playing' || mode === 'paused') && <>{holdingButton}{signalButton}</>}
          <button type="button" aria-label={t.voiceToggle} aria-pressed={!voiceMuted}
            onPointerDown={event=>event.preventDefault()} onClick={toggleVoiceMute}>{voiceMuted ? t.voiceOff : t.voiceOn}</button>
          <button type="button" aria-label={t.impactToggle} aria-pressed={!impactMuted}
            onPointerDown={event=>event.preventDefault()} onClick={toggleImpactMute}>{impactMuted ? t.impactOff : t.impactOn}</button>
          {tuning && <button ref={timingButton} type="button" aria-haspopup="dialog" aria-controls="frost-timing-dialog"
            data-custom-timing={timingFields.some(([key,field])=>appliedTimings[key]!==field.value)}
            disabled={mode === 'intro'}
            onPointerDown={event=>event.preventDefault()} onClick={openTiming}>{tuning.button}</button>}
          <button type="button" disabled={!canPlay || !canCapture || mode === 'defeat' || mode === 'intro' ||
            (publicDuel && mode !== 'playing' && mode !== 'paused')}
            onPointerDown={event=>event.preventDefault()} onClick={toggleCapture} aria-pressed={captured}
            title={canCapture ? t.lockTip : t.lockUnavailable}>{captured ? t.release : t.lock}</button>
        </div>
      </header>
      <div className={styles.stage}>
        <canvas ref={canvas} role="application" aria-label={story?.title ?? t.label} aria-describedby="frost-controls"
          className={styles.canvas} tabIndex={mode === 'playing' ? 0 : -1} onKeyDown={keyDown}
          onKeyUp={event=>keys.current.delete(event.code)} onPointerMove={look} onMouseDown={mouseDown}
          onContextMenu={event=>{ if (phase.current === 'playing') event.preventDefault() }} />
        <div className={styles.hud} data-grab-active={view.player.mode === 'grab'} hidden={!!publicStoryMode}>
          <HealthBar label={t.you} value={view.player.hp} max={view.player.maxHp} />
          <HealthBar label={jactonOnStage ? jacton.name : t.rival} value={view.rival.hp} max={view.rival.maxHp} rival
            effectColor={jactonOnStage ? (jactonEnraged ? 'crimson' : 'violet') : undefined}>
            {showChargeSignal && <JactonSignal signal={jactonSignal} labels={jacton.signal} />}
            {rivalIntent && <div className={styles.rivalIntent} role="status">{rivalIntent}</div>}
            {jactonOnStage && rivalStrike > 0 && <div className={styles.jactonSkillStatus} role="status">
              {jacton.slashes} <strong>{rivalStrike}/{slash.slashCount}</strong>
            </div>}
            {showArmor && <div className={styles.jactonSkillStatus} role="status">{jacton.armor}</div>}
            {jactonOnStage && <div className={styles.jactonEnrage} role="status">
              {jactonEnraged && jacton.enraged(Math.round((FROST_RULES.jactonEnrage.damageMultiplier - 1) * 100))}
            </div>}
          </HealthBar>
        </div>
        {mode === 'playing' && <>
          <div ref={crosshair} className={styles.crosshair} aria-hidden="true"><span /></div>
          {voiceCaption && <p className={styles.voiceCaption} role="status"><strong>{t.you}</strong>{t.introLine}
            {voiceCaption === 'playing' && <small aria-hidden="true">{t.aiVoice}</small>}</p>}
          {captureError && <p className={styles.captureNotice} role="status">{t.lockError}</p>}
          <div className={styles.status} role="status" data-target={view.rival.mode}>
            {status}{burstHit && <strong> · {burstHit.hitIndex}/{burstHit.hits} · −{burstHit.damage}</strong>}
          </div>
          {isJactonDrill(drill) && !jactonOnStage && jactonArtStatus === 'error' &&
            <p className={styles.jactonFallback}>{jacton.fallback}</p>}
        </>}
        {!publicDuel && mode === 'intro' && canPlay && (
          <section className={styles.jactonIntro} aria-labelledby="frost-jacton-name"
            onKeyDown={event=>{
              if (event.key !== 'Escape') return
              event.preventDefault()
              pause()
              requestAnimationFrame(()=>startButton.current?.focus({preventScroll:true}))
            }}>
            <div className={styles.jactonIntroPortrait}>
              <Image src={jactonPortrait} alt="" fill unoptimized sizes="(max-width: 650px) 100vw, 50vw" />
            </div>
            <div className={styles.jactonIntroCopy}>
              <h2 id="frost-jacton-name">{jacton.name}</h2>
              <p>{jacton.title}</p>
              <p className={styles.jactonLine}>{jacton.line}</p>
            </div>
            <button ref={skipButton} type="button" className={styles.secondary} onClick={finishIntro}>{jacton.skip}</button>
          </section>
        )}
        {publicStoryMode && <div className={styles.storyOverlay}>
          <FrostSignalStory key={publicStoryMode} locale={locale} mode={publicStoryMode}
            onFinishIntro={()=>start()} onRetry={()=>start()} />
        </div>}
        {!publicStoryMode && ((mode !== 'playing' && mode !== 'defeat' && mode !== 'intro') || !canPlay) && (
          <div className={styles.overlay}>
            <div className={styles.card} data-attack-options={pregame && Boolean(patternChoices)}>
              {graphics === 'unavailable' ? <>
                <h2>{t.videoError}</h2>
                <button type="button" className={styles.primary} onClick={()=>window.location.reload()}>{t.tryVideo}</button>
              </> : artStatus === 'error' ? <>
                <h2 role="status">{t.artError}</h2>
                <button type="button" className={styles.primary} onClick={loadPlayerArt}>{t.tryVideo}</button>
              </> : publicDuel && jactonArtStatus === 'error' ? <>
                <h2 role="status">{locale === 'en' ? 'Jacton’s sprites could not load.' : '잭턴 이미지를 불러오지 못했습니다.'}</h2>
                <button type="button" className={styles.primary} onClick={loadJactonArt}>{jacton.retry}</button>
              </> : !canPlay ? <>
                <h2 role="status">{graphics === 'loading' ? t.loading : t.artLoading}</h2>
              </> : <>
                <h2>{pregame ? t.drill[drill] : mode === 'paused' ? (story?.paused ?? t.paused) : t[view.phase]}</h2>
                {pregame && !publicDuel && <>
                  <div className={styles.drills} role="group" aria-label={t.drillLabel}>
                    {drills.map(value=><button type="button" key={value} onClick={()=>selectDrill(value)} aria-pressed={value === drill}>{t.drill[value]}</button>)}
                  </div>
                  {patternChoices && (
                    <label className={styles.jactonPattern} data-wide={drill === 'memento'}>
                      <span>{jacton.patternLabel}</span>
                      <select value={view.jactonPattern} onChange={event=>selectJactonPattern(event.currentTarget.value)}>
                        {patternChoices.map(value=><option key={value} value={value}>{jacton.patterns[value]}</option>)}
                      </select>
                    </label>
                  )}
                  <p>{drillTip}</p>
                  {(holdingButton || signalButton) && <div className={styles.jactonSettings}>{holdingButton}{signalButton}</div>}
                  {isJactonDrill(drill) && jactonArtStatus !== 'ready' && <>
                    <p role="status">{jactonArtStatus === 'loading' ? jacton.loading : jacton.fallback}</p>
                    {jactonArtStatus === 'error' && (
                      <div className={styles.jactonSettings}><button type="button" className={styles.secondary}
                        onClick={loadJactonArt}>{jacton.retry}</button></div>
                    )}
                  </>}
                </>}
                {!publicDuel && mode === 'result' && result && <>
                  <dl className={styles.result}>
                    <div><dt>{t.score}</dt><dd>{result.points}</dd></div>
                    <div><dt>{t.winPoints}</dt><dd>+{result.victory}</dd></div>
                    <div><dt>{t.combo}</dt><dd>+{result.combo}</dd></div>
                    <div><dt>{t.close}</dt><dd>+{result.close}</dd></div>
                  </dl>
                  <p>{drillTip}</p>
                </>}
                <div className={styles.cardActions}>
                  <button ref={startButton} type="button" className={styles.primary}
                    disabled={pregame && isJactonDrill(drill) && jactonArtStatus === 'loading'}
                    onClick={()=>start(drill, mode === 'paused')}>
                    {mode === 'paused' ? (story?.resume ?? t.resume) : pregame ? t.start : t.restart}<span aria-hidden="true">→</span>
                  </button>
                  {publicDuel ? <button type="button" className={styles.secondary} onClick={()=>start()}>{story.retry}</button>
                    : !pregame && <button type="button" className={styles.secondary} onClick={()=>selectDrill(drill)}>{t.drillLabel}</button>}
                </div>
              </>}
            </div>
          </div>
        )}
        <ul className={styles.skills} hidden={!!publicStoryMode} aria-label={locale === 'ko' ? '기술과 재사용 대기시간' : 'Abilities and cooldowns'}>
          {skills.map(skill => {
            const cooldown = Math.max(0,(view.cooldowns[skill] ?? 0) - view.now)
            return <li key={skill} data-skill={skill} data-cooling={cooldown > 0} data-casting={view.player.mode === skill}>
              <span aria-hidden="true" className={styles.glyph} />
              <div><strong>{t.ability[skill]}</strong><kbd>{t.keys[skill]}</kbd></div>
              {cooldown > 0 && <span className={styles.cooldown}>{formatCooldown(cooldown)}</span>}
              <i aria-hidden="true" style={{width:`${100 - cooldown / FROST_RULES.skills[skill].cooldown * 100}%`}} />
            </li>
          })}
        </ul>
        <footer className={styles.foot} hidden={!!publicStoryMode}>
          <p id="frost-controls">{t.controls}{isDevelopment && !publicDuel && ` · ${t.resetPractice}`}</p>
        </footer>
      </div>
      {tuning && <FrostTimingDialog dialog={timingDialog} locale={locale} abilities={t.ability}
        draft={timingDraft} setDraft={setTimingDraft} onClose={closeTiming} onApply={applyTiming} />}
    </section>
  )
}
