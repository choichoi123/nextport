import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { FROST_RULES } from '@/lib/playground-frost.mjs'
import { actions, placements, reaperPlacements, paradoxPlacements, mementoPlacements, mementoCombos } from '@/lib/frost-blade-drill.mjs'
import { mountBlade } from '@/lib/frost-blade-scene.mjs'
import s from '@/styles/frost-blade.module.css'

function Crest() {
  return <svg viewBox="0 0 44 48" fill="none" aria-hidden="true">
    <path d="M22 1 30 20 22 43 14 20Z" fill="#a1eafa"/>
    <path d="M22 1 22 43 14 20Z" fill="#52a1d3"/>
    <path d="m3 13 10 10 5 13-11-9Zm38 0L31 23l-5 13 11-9Z" fill="#70bfea"/>
    <path d="m7 31 15 15 15-15M22 1v42" stroke="#edffff"/>
  </svg>
}

const glyphs={
  light:'M6 28L10 18L29 3L20 21Z M5 15L17 27L14 28L4 18Z',
  burst:'M3 18L9 10L22 4L13 14Z M9 24L16 13L31 5L20 19Z M15 29L20 22L31 17L23 26Z',
  spike:'M2 26L4 11L11 26Z M10 24L16 2L22 24L17 29Z M22 26L29 13L30 26Z',
  freeze:'M16 27L12 10L16 2L20 10Z M13 26L4 14L5 7L10 12Z M19 26L28 14L27 7L22 12Z M11 28L2 23L1 18Z M21 28L30 23L31 18Z',
  slide:'M2 27L24 18L30 14L26 22Z M7 21L19 7L28 4L25 12L19 13Z M3 20L9 13L12 12Z',
  slideCut:'M3 3L14 9L26 27L20 23Z M29 3L28 12L6 27L17 13Z M16 2L18 6L16 10L14 6Z',
  ultimate:'M16 1L20 13L16 23L12 13Z M5 7L10 12L12 22L7 17Z M27 7L22 12L20 22L25 17Z M2 20L16 26L30 20L26 25L16 30L6 25Z',
  grab:'M4 25L16 13L19 16L7 29Z M11 8L17 2L30 15L24 21Z M11 3L14 1L9 7Z M25 24L30 19L29 23Z',
}
const keys={light:'J',burst:'K',spike:'G',freeze:'Q',slide:'Space',ultimate:'E',grab:'F'}

function Meter({name,hp,max,rival}) {
  return <div className={s.meter} data-rival={rival}>
    <div><strong>{name}</strong><span>{hp} <small>/ {max}</small></span></div>
    <div className={s.bar}><i style={{width:100*hp/max+'%'}}/></div>
  </div>
}

// Keep a separate pointer from the canvas so the other thumb can aim.
function MovePad({api}) {
  const pointer=useRef(null)
  useEffect(()=>{
    const scene=api.current
    return ()=>{if(pointer.current!=null)scene.movePad(0,0)}
  },[api])
  function move(e){
    if(e.pointerId!==pointer.current)return
    const pad=e.currentTarget,rect=pad.getBoundingClientRect()
    const x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2
    const radius=rect.width*.32,d=Math.hypot(x,y)
    const scale=d<radius*.09?0:1/Math.max(d,radius)
    pad.style.setProperty('--stick-x',x*scale*radius+'px')
    pad.style.setProperty('--stick-y',y*scale*radius+'px')
    api.current.movePad(x*scale,-y*scale)
  }
  function stop(e){
    if(e.pointerId!==pointer.current)return
    pointer.current=null
    e.currentTarget.style.removeProperty('--stick-x')
    e.currentTarget.style.removeProperty('--stick-y')
    api.current.movePad(0,0)
  }
  return <div className={s.movePad} aria-hidden="true"
    onPointerDown={e=>{
      if(pointer.current!=null||e.button!==0)return
      e.preventDefault()
      pointer.current=e.pointerId
      e.currentTarget.setPointerCapture(e.pointerId)
      move(e)
    }}
    onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}>
    <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M44 14l6-6 6 6M44 86l6 6 6-6M14 44l-6 6 6 6M86 44l6 6-6 6"/>
    </svg>
  </div>
}

export default function BladeLab({en,story=false,onFinish,storyCapture,entryAudio}) {
  const surface=useRef(null),api=useRef(null)
  const pauseDialog=useRef(null)
  const reported=useRef(false)
  const [hud,setHud]=useState(null)
  const [error,setError]=useState(false)
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    let tool
    const failed=()=>{storyCapture?.release();setError(true)}
    try{tool=mountBlade(surface.current,setHud,failed,{story,storyCapture,entryAudio});api.current=tool}
    catch{failed()}
    return ()=>{api.current=null;tool?.dispose()}
  },[attempt,story,storyCapture,entryAudio])
  const t=(ko,english)=>en?english:ko
  const h=hud||{}, watching=h.review!=null
  const live=hud&&!error&&!watching&&!h.won&&!h.lost
  const paused=Boolean(hud&&!error&&h.menuOpen)
  useEffect(()=>{
    if(story&&h.storyResult&&!reported.current){
      reported.current=true
      onFinish(h.storyResult)
    }
  },[story,h.storyResult,onFinish])
  useEffect(()=>{
    if(!paused)return
    const dialog=pauseDialog.current
    dialog.showModal()
    return ()=>dialog.close()
  },[paused])
  const aiming=live&&!paused&&h.view==='shoulder'
  const graphics=hud&&!error&&<div className={s.graphics}>
    {(!story||paused)&&<select aria-label={t('그래픽 설정','Graphics')} value={h.quality}
      title={t('화질 우선은 가장자리 보정(MSAA)을 켭니다.','Quality enables edge smoothing (MSAA).')}
      onChange={e=>{api.current.setQuality(e.target.value);e.target.blur()}}>
      <option value="performance">{t('성능 우선','Performance')}</option>
      <option value="quality">{t('화질 우선','Quality')}</option>
    </select>}
    {story&&!paused&&live&&<button type="button" className={s.capture} onClick={()=>api.current.capture()}>{t('마우스 고정','Lock mouse')}</button>}
    {story&&paused&&<button type="button" aria-pressed={!h.mute} onClick={()=>api.current.mute()}>
      {h.mute?t('소리 꺼짐','Sound off'):t('소리 켜짐','Sound on')}
    </button>}
    {!paused&&<button type="button" className={s.pauseButton}
      aria-label={t('일시정지','Pause')} aria-haspopup="dialog" onClick={()=>api.current.pause()}>
      <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
        <rect x="4" y="2" width="3.5" height="14" rx="1"/><rect x="10.5" y="2" width="3.5" height="14" rx="1"/>
      </svg>
    </button>}
    {h.graphicsError&&<small role="alert">{t('그래픽 설정을 변경할 수 없습니다.','Graphics mode unavailable.')}</small>}
  </div>
  const captureError=t('마우스를 고정할 수 없습니다. 방향키나 휠 버튼 드래그로 조준하세요.',
    'Mouse lock failed. Aim with the arrow keys or drag with the middle button.')
  const lockLabel=h.captured?t('고정 중 · Esc','Locked · Esc'):t('마우스 고정','Lock mouse')
  const aimHint=t('파란 조준선은 결정검 범위','Blue means in sword range')
  const paradox=paradoxPlacements.includes(h.placement)
  const memento=mementoPlacements.includes(h.placement)
  const cutOff=h.placement==='cutOff'
  const rival=cutOff||memento||paradox||reaperPlacements.includes(h.placement)
  const combo=mementoCombos.includes(h.placement)||['reaperThenParadox','paradoxThenReaper'].includes(h.placement)
  const reaperName=t('리퍼','Reaper')
  const paradoxName=t('패러독스','Paradox')
  const mementoName=t('메멘토','Memento')
  const cutOffName=t('컷 오프','Cut Off')
  const rivalSkill=h.counterReady||h.rivalAction==='cutOff'?cutOffName:
    h.rivalAction==='memento'?mementoName:h.rivalAction==='paradox'?paradoxName:reaperName
  const reviewLabel=h.hasDodge||cutOff&&!h.hasRivalClip?t('컷 오프 복기','Cut Off'):
    combo?t('연계 복기','Combo'):memento?t('메멘토 복기','Memento'):paradox?t('패러독스 복기','Paradox'):t('리퍼 복기','Reaper')
  const mementoPlaces={
    memento:mementoName,reaperMementoParadoxReaper:t('지상 잡기 연계','Ground combo'),
    reaperParadoxReaperMemento:t('공중 잡기 연계','Air combo'),
    mementoWall:t('벽 앞 잡기','Wall grab'),mementoDown:t('다운 잡기 실패','Prone miss'),
  }
  const stationary=t('제자리 리퍼','Stationary Reaper')
  const sequences={
    reaperMementoParadoxReaper:[reaperName,mementoName,paradoxName,stationary].join(' → '),
    reaperParadoxReaperMemento:[reaperName,paradoxName,stationary,mementoName].join(' → '),
  }
  const paradoxPlaces={
    paradox:paradoxName,paradoxThenReaper:paradoxName+' → '+reaperName,
    reaperThenParadox:reaperName+' → '+paradoxName,
    paradoxLedge:t('난간 추격','Ledge chase'),paradoxDown:t('다운된 루이즈','Louise down'),
  }
  const runStyle=h.dynamicRun?t('역동','Dynamic'):t('기존','Original')
  const switchRun=h.dynamicRun?t('기존 달리기로 전환','Switch to original run'):t('역동 달리기로 전환','Switch to dynamic run')
  const names=en?
    {light:'Crystal Sword',burst:'Shard Revolver',spike:'Iceberg',freeze:'Dry Ice',slide:'Crystal Slide',ultimate:'Permafrost',grab:'Olivine',slideCut:'Slide Slash'}:
    {light:'결정검',burst:'샤드리볼버',spike:'아이스버그',freeze:'드라이아이스',slide:'결정 슬라이드',ultimate:'영구동토',grab:'감람석',slideCut:'슬라이드 베기'}
  const short=en?{light:'Sword',burst:'Shard',slide:'Slide',slideCut:'Slash'}:
    {burst:'샤드',slide:'슬라이드',slideCut:'베기'}
  const skill=h.cancelDry?t('평캔드라이','Sword Cancel → Dry Ice'):h.action==='defrost'?t('수련장','Arena'):names[h.action??'light']
  const mouseNames=en?{light:'Left',burst:'Right',spike:'Shift + left',freeze:'Both',slide:'Ctrl + left'}:
    {light:'좌클릭',burst:'우클릭',spike:'Shift + 좌클릭',freeze:'양클릭',slide:'Ctrl + 좌클릭'}
  const places=en?
    {touch:'Grab range',near:'Near',center:'Mid',far:'Distant',outside:'Far out',edge:'Flank',run:'Slide end',wall:'Wall',high:'Ledge',frozen:'Frozen',down:'Down'}:
    {touch:'잡기 거리',near:'근거리',center:'중거리',far:'원거리',outside:'초원거리',edge:'측면 끝',run:'활주 끝',wall:'벽 앞',high:'난간 위',frozen:'빙결',down:'다운'}
  const miss=h.action==='grab'?t('잡기 실패','Grab missed'):t('빗나감','Miss')
  const hit=h.action==='slide'?t('접촉','Contact'):h.action==='slideCut'?t('베기 적중','Slash hit'):t('적중','Hit')
  const result={
    stagger:t('결정검 1타 · 경직','Sword opener · stagger'),
    launch:hit,hit:h.action==='burst'?
      (h.combo?t('연계 · ','Combo · '):'')+h.count+t('탄 적중',h.count===1?' hit':' hits'):
      (h.cancelDry?t('결정검 1타 적중','Sword opener hit'):hit)+(h.mode==='frozen'?t(' · 빙결 유지',' · still frozen'):''),frozen:t('빙결','Frozen'),
    down:h.damage>0?hit:t('다운 · 피해 없음','Down · no damage'),
    grabHold:t('잡기 성공','Grab secured'),grabImpact:t('망치 적중','Hammer hit'),
    range:miss,angle:miss,grabState:miss,
  }
  const nextTime=watching?(h.times.find(ms=>ms>h.review)??h.times[0]):0
  const hitLabel=h.rivalHit?.strike?t('사선 베기','Slash')+' '+h.rivalHit.strike+'/3':
    h.rivalHit?.stage==='slam'?t('내려찍기','Slam'):t('찌르기','Thrust')
  const catchLabel=h.rivalHit?.caught?(h.rivalHit.airborne?t('공중 잡기','Air grab'):result.grabHold):t('잡기 실패','Grab missed')
  const playback=h.playing?t('복기 일시정지','Pause replay'):
    h.paused?t('복기 이어보기','Continue replay'):t('처음부터 느리게 재생','Replay in slow motion')
  const impactLabel=nextTime===h.interruptMs?t('중단 순간','Interruption'):
    h.cancelDry&&!h.watchRival?(nextTime===h.times?.[0]?t('결정검 1타','Sword opener'):t('드라이아이스','Dry Ice')):
    h.watchRival?(memento||h.hasDodge?t('다음 판정','Next cue'):t('다음 타격','Next hit')):h.action==='defrost'?t('결정 확인','Inspect ice'):h.chain?t('다음 판정','Next impact'):h.action==='grab'?
    (nextTime===FROST_RULES.skills.grab.impact?t('내려치기','Hammer'):t('잡기','Grab')):
    h.action==='burst'&&h.times?.length>1?t('다음 탄','Next shot'):t('타격','Impact')
  return <section className={s.lab} data-story={story||undefined}>
    <div className={s.stage}>
      <div ref={surface} className={s.surface} role="group" key={attempt} data-review={watching} tabIndex={paused?-1:0} aria-label={
        (story?t('3D 결투','3D duel'):t('3D 수련장','3D arena'))+t('. WASD로 이동, 방향키로 조준, J, K, G, Q, Space, E, F로 시전',
        '. WASD to move, arrow keys to aim, J, K, G, Q, Space, E or F to cast')}/>
      {aiming&&<div className={s.crosshair} data-in-range={h.inRange} aria-hidden="true"><span/></div>}
      {aiming&&!h.captured&&<MovePad api={api} key={h.placement}/>}
      <header className={s.hud}>
        <Meter name={t('루이즈','Louise')} hp={h.playerHp??FROST_RULES.maxPlayerHp} max={FROST_RULES.maxPlayerHp}/>
        <div className={s.title}><Crest/><div><small>FROSTLINE · 3D</small><h1>{story?t('세 번째 신호','The Third Signal'):
          h.watchRival||rival&&!watching&&(!h.casting||h.mode==='cutOff')?rivalSkill:skill}</h1></div></div>
        <Meter rival name={t('잭턴','Jacton')} hp={h.hp??FROST_RULES.maxJactonHp} max={FROST_RULES.maxJactonHp}/>
      </header>
      {!paused&&!h.captured&&graphics}
      <output className={s.result} aria-live="polite">
        {watching && <small>{h.watchRival?reviewLabel:h.preview?t('미리보기','Preview'):t('최근 시전 복기','Last cast')}
          {!h.watchRival&&h.interrupted&&t(' · 시전 중단',' · Interrupted')}</small>}
        {story&&h.won?<b>{t('승리','Victory')}</b>:h.lost?<b>{t('패배','Defeat')}</b>:
          h.counterReady?<b>{t('리퍼 빗나감 · 반격 선택','Reaper missed · Counter now')}</b>:
          h.rivalHit?.stage==='catch'&&!h.won?<b>{catchLabel}</b>:
          h.rivalHit&&!h.won?<b>{hitLabel} · {h.rivalHit.damage?'−'+h.rivalHit.damage:t('빗나감','Miss')}</b>:
          h.result && <b>{h.won?t('승리','Victory'):h.armored?t('슈퍼아머','Super armor'):
            h.evaded?t('회피 성공','Dodged'):result[h.result]} {h.damage>0 && '−'+h.damage}</b>}
      </output>
      {paused?<dialog ref={pauseDialog} className={s.pause} aria-labelledby="blade-pause-title"
        onCancel={event=>event.preventDefault()}>
        <h2 id="blade-pause-title">{t('일시정지','Paused')}</h2>
        <div className={s.pauseActions}>
          <button type="button" className={s.primary} onClick={event=>{
            pauseDialog.current.close()
            api.current.resume(event)
          }}>{t('계속하기','Resume')}</button>
          <Link className={s.exit} href="/playground">{t('놀이터로 돌아가기','Back to playground')}</Link>
        </div>
        {graphics}
      </dialog>:live&&h.captureError&&<div role="alert" className={s.captureError}>{captureError}</div>}
    </div>
    {(!hud||error)?<div className={s.loading} role="status">
      <Crest/>{error?t('3D 화면을 열 수 없습니다.','Could not load the 3D scene.'):story?t('결투 준비 중','Preparing the duel'):t('수련장 준비 중','Preparing the arena')}
      {error&&<button onClick={event=>{storyCapture?.enter(event);setHud(null);setError(false);retry(attempt+1)}}>{t('다시 시도','Retry')}</button>}
      {error&&story&&<Link className={s.exit} href="/playground/frost-signal">{t('모드 선택','Choose a mode')}</Link>}
      {error&&<Link className={s.exit} href="/playground">{t('놀이터로 돌아가기','Back to playground')}</Link>}
    </div>:<div className={s.dock}>
      <div className={s.skills} role="group" aria-label={t('기술','Skills')}>
        {actions.map((key,i)=>{
          const cut=key==='light'&&!watching&&h.cut
          const shown=cut?'slideCut':key
          const wait=watching||cut?0:h.cooldowns[i]
          const queued=h.queued===key
          const queueable=h.queueable.includes(key)
          const input=keys[key]+(mouseNames[key]?' · '+mouseNames[key]:'')
          return <button key={key} aria-label={names[shown]} aria-keyshortcuts={keys[key]} title={names[shown]+' · '+input}
            data-selected={key===h.action||key==='slide'&&h.action==='slideCut'} data-cut={cut} data-queued={queued}
            disabled={Boolean(paused)}
            aria-disabled={!watching && (paused||h.locked||h.won||h.lost||(!queueable && (h.casting&&!cut||wait>0)))}
            onClick={()=>api.current.strike(key)}>
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d={glyphs[shown]}/></svg>
            <span className={s.skillText} data-compact={short[shown]??names[shown]}>
              <span>{names[shown]}</span>
              {queued?<em>{t('예약','Queued')}</em>:wait>0?<em>{(wait/10).toFixed(1)}s</em>:<small>{input}</small>}
            </span>
            <i style={{width:100*(1-wait*100/FROST_RULES.skills[key].cooldown)+'%'}}/>
          </button>
        })}
      </div>
      {!story&&<><div className={s.tools}>
        <label>{t('상대','Target')}
          <select value={h.placement} onChange={e=>{api.current.reset(e.target.value);e.target.blur()}}>
            <optgroup label={reaperName}>
              <option value="reaper">{t('전진 리퍼','Lunge')}</option>
              <option value="stationary">{t('제자리 리퍼','In place')}</option>
              <option value="cutOff">{cutOffName}</option>
            </optgroup>
            <optgroup label={paradoxName}>
              {paradoxPlacements.map(id=><option value={id} key={id}>{paradoxPlaces[id]}</option>)}
            </optgroup>
            <optgroup label={mementoName}>
              {mementoPlacements.map(id=><option value={id} key={id} title={sequences[id]}>{mementoPlaces[id]}</option>)}
            </optgroup>
            {placements.map(area=><option value={area} key={area}>{area==='steps'?t('잭턴 이동','Footwork'):places[area]}</option>)}
          </select>
          {paradox&&combo&&<span className={s.pair} aria-hidden="true">{paradoxPlaces[h.placement].replace(' → ','\n→ ')}</span>}
        </label>
        {watching?<div role="group" aria-label={t('시점','Camera')} className={s.views}>
          {Object.entries({diagonal:t('사선','Angle'),profile:t('측면','Side'),back:h.watchRival?t('정면','Front'):t('후방','Back')}).map(([id,name])=>
            <button key={id} aria-pressed={h.view===id} onClick={()=>api.current.camera(id)}>{name}</button>)}
        </div>:<button type="button" className={s.capture} aria-pressed={Boolean(h.captured)}
          aria-label={t('마우스 고정','Lock mouse')} disabled={!live||Boolean(paused)}
          title={t('어깨 시점에서 마우스로 조준 · Esc로 해제','Over-the-shoulder mouse aim · Esc to release')}
          onClick={()=>api.current.capture()}>
          <svg width="18" height="20" viewBox="0 0 18 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <rect x="3" y="1" width="12" height="18" rx="6"/><path d="M9 4v4"/>
          </svg>{lockLabel}
        </button>}
        {h.watchRival?<button type="button" className={s.runStyle} aria-pressed={h.closeup}
          onClick={()=>api.current.zoomGrip()}>{t('손 확대','Grip')}</button>:
        <button type="button" className={s.runStyle} data-dynamic={h.dynamicRun} title={switchRun}
          aria-label={t('달리기','Run')+' · '+runStyle+'. '+switchRun} onClick={()=>api.current.toggleRun()}>
          <span>{t('달리기','Run')}</span>{runStyle}
        </button>}
        <button onClick={()=>api.current.mute()} aria-pressed={!h.mute} aria-label={t('소리','Sound')}>
          <svg width="20" height="18" viewBox="0 0 20 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 6h3l5-4v14l-5-4H2Z"/><path d={h.mute?'m13 6 6 6m0-6-6 6':'M13 5q4 4 0 8m3-11q7 7 0 14'}/>
          </svg>
        </button>
      </div>
      {watching?<div className={s.review}>
        {h.watchRival&&<button type="button" onClick={()=>api.current.playRival()} title={playback}
          aria-label={playback} aria-pressed={h.playing}>{h.playing?'Ⅱ':'▶'} ¼×</button>}
        <button onClick={()=>api.current.inspect(nextTime)}>{impactLabel}</button>
        <input type="range" min="0" max={h.reviewMax} step="1" value={h.review}
          onChange={e=>api.current.inspect(Number(e.target.value))} aria-label={t('시전 후 시간','Time after cast')}/>
        <strong>{Math.round(h.review)} ms</strong>
        <button className={s.primary} onClick={()=>api.current.inspect(null)}>{t('수련 복귀','Resume')}</button>
      </div>:<div className={s.actions}>
        <button onClick={()=>api.current.reset()}>{t('초기화','Reset')} <kbd>R</kbd></button>
        <button onClick={()=>api.current.slow()} aria-pressed={h.slow} aria-label={t('느리게 재생','Slow motion')}>¼×</button>
        {(!rival||h.hasCast)&&<button className={rival?undefined:s.primary} onClick={()=>api.current.inspect()}>{rival?t('내 기술','My cast'):t('판정 보기','Inspect')}</button>}
        {rival&&<button className={s.primary} aria-disabled={!h.hasRivalClip} onClick={()=>api.current.inspectRival()}>{reviewLabel}</button>}
      </div>}</>}
      <p>{cutOff&&!watching?t('G 아이스버그로 회피 확인 · K 샤드로 슈퍼아머 확인 · R 재시도','G Iceberg for dodge · K Shard for armor · R retry'):
        h.watchRival?sequences[h.placement]??t('정면은 잭턴 단독 · 손 확대 · 드래그로 회전','Front isolates Jacton · Grip to zoom · Drag to orbit'):
        watching&&h.action==='defrost'?t('시간 막대로 왼손 동작 확인 · 드래그로 회전','Scrub to inspect the left hand · Drag to orbit'):
        watching?t('기술을 눌러 비교 · 드래그로 회전 · 바닥 윤곽은 공격 범위','Pick a skill to compare · Drag to orbit · Outline shows reach'):
        <><span>{t('WASD 이동','WASD to move')} · {h.captured?t('마우스로 조준','Mouse to aim'):
          t('방향키 또는 휠 버튼 드래그로 조준','Arrow keys or middle drag to aim')} · {aimHint} · {t('G·Space는 조준점으로 · Esc 일시정지',
          'G and Space use the reticle · Esc to pause')}</span>
        <span>{t('왼쪽 이동 · 오른쪽 드래그 조준','Left stick to move · Drag right side to aim')} · {aimHint}</span></>}</p>
    </div>}
  </section>
}
