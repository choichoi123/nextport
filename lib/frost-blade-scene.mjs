import * as T from 'three'
import { stepBlade,actions,bladeSetup,beginBlade,bladeEvent,canCut,captureCast,castInterruption,recordCastFrame,replayCast,replayTimes,reviewLength,thawDuration,
  rivalPractice,reaperPlacements,paradoxPlacements,mementoPlacements } from './frost-blade-drill.mjs'
import { FROST_RULES,canStartFrostSkill,isFrostLightInHitArea } from './playground-frost.mjs'
import { createShoulderCamera,getStartPitch } from './frost-blade-camera.mjs'
import { createBladeFade } from './frost-blade-fade.mjs'
import { createEffectPreparation } from './frost-blade-prepare.mjs'
import { createBladeDetail } from './frost-blade-detail.mjs'
import { createBladeCapture,createBladeLook,isBladeMouseTarget } from './frost-blade-controls.mjs'
import { createBladeGraphics } from './frost-blade-renderer.mjs'
import { createFrostInput,pressFrostPointer,releaseFrostPointer,flushFrostPointer } from './playground-frost-input.mjs'
import { createFrostVoice,getFrostSkillVoice,getFrostJactonVoice } from './playground-frost-voice.mjs'
import { rivalRecorder,replayRival } from './frost-blade-reaper-review.mjs'
import { createReaperFx } from './frost-blade-reaper-fx.mjs'
import { makeLouise } from './frost-blade-louise.mjs'
import { idleGait,stepGait } from './frost-blade-gait.mjs'
import { createBladeBuffer } from './frost-blade-buffer.mjs'
import { makeJacton } from './frost-blade-jacton.mjs'
import { createBladeFx } from './frost-blade-fx.mjs'
import { createBladeStage } from './frost-blade-stage.mjs'
import { createFrostBurst,createShardSampler } from './frost-blade-burst.mjs'
import { createFrostFan } from './frost-blade-fan.mjs'
import { createFrostSpike } from './frost-blade-spike.mjs'
import { createFrostSlide } from './frost-blade-slide.mjs'
import { createFrostPermafrost } from './frost-blade-permafrost.mjs'
import { createFrostGrab } from './frost-blade-grab.mjs'
import { createFrostDefrost } from './frost-blade-defrost.mjs'

const angles={diagonal:1.02,profile:Math.PI/2,back:.26}
const storyEndingMs=900
const dryStarts=new WeakMap()

// The two casts have independent pose and effect clocks, including on a
// backwards seek. Sample the fan origin from the actual transition once.
export function bladeVisualCast(seed,elapsed){
  if(!seed?.player.skill?.cancelDry || elapsed<seed.player.skill.windup)return seed
  if(!dryStarts.has(seed))dryStarts.set(seed,stepBlade(seed,seed.player.skill.windup))
  const start=dryStarts.get(seed)
  return start.player.mode==='freeze'?start:seed
}

export function mountBlade(surface,display,failed,{story=false,storyCapture,entryAudio}={}) {
  const graphics=createBladeGraphics(surface,releaseResources)
  let renderer=graphics.renderer
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.05,65)
  const held=new Set(),aim=new T.Vector3(),focus=new T.Vector3()
  const buffer=createBladeBuffer()
  const abort=new AbortController()
  const on=(obj,name,fn,options)=>obj.addEventListener(name,fn,{...options,signal:abort.signal})
  const voice=entryAudio?.voice??createFrostVoice([...actions,'slideCut','reaper:thrust','reaper:slash','paradox:slam','paradox:slash','memento:slam','cutOff:armor'])
  let pendingIntro=null
  void voice.prepare(false,{impacts:true,preload:true})
  let mouse=createFrostInput(),pressedAt=0
  let beforeCast,recent,times,selected='light',fraction=0
  let louise,jacton,detail,stage,fx,iceField,sampleShards,cast,reviewCast,live,frame,drag,lastOutput
  let review=null,slow=false,mute=false,placement='center',view='diagonal',angle=angles[view]
  let pitch=.19,running=idleGait(),last=0,settled=false,ending=0,dolly=0,idle=false
  let dynamicRun=true,runMix=1
  let recorder,reaperFx,watchRival=false,closeup=false,solo=false,playing=false
  let resumeAt=null
  let counterAt=null
  let paused=false,resumeWithLock=false,padSide=0,padForward=0
  const look=createBladeLook(),shoulder=createShoulderCamera(camera)
  const capture=storyCapture??createBladeCapture(surface,on,{
    available:()=>!!fx&&review===null&&live.phase==='active'&&!abort.signal.aborted,
    pause:()=>pause(true),resume,wake,
  })
  let detachCapture
  let playerFade,preparation
  const sight=action=>shoulder.aim(live,action,look.yaw,look.pitch)
  const assistError=(yaw,pitch)=>shoulder.assistYawError(live,yaw,pitch)
  const bladeTip=new T.Vector3()
  function silence(){
    pendingIntro=null
    voice.stop()
    voice.stopImpacts()
  }
  function clearInput(){
    buffer.clear()
    look.clearAssist()
    held.clear()
    padSide=padForward=0
    mouse=createFrostInput()
    drag=null
    silence()
  }
  function stop(){
    resumeAt=null
    if(playing){playing=false;wake()}
    clearInput()
  }
  function pause(wasLocked=capture.captured){
    if(paused||!fx)return
    paused=true
    resumeWithLock=wasLocked
    capture.release()
    clearInput()
    last=0
    wake()
  }
  function resume(){
    paused=false
    resumeWithLock=false
    capture.clearError()
    surface.focus({preventScroll:true})
    last=0
    wake()
  }
  function wake(idling=false){
    idle=idling
    if(fx && !frame && !document.hidden && !abort.signal.aborted)frame=requestAnimationFrame(render)
  }
  function reset(name=placement){
    placement=name
    stop()
    live=bladeSetup(name)
    paused=false
    if(!storyCapture)capture.clearError()
    look.set(live.player.yaw,getStartPitch(live))
    counterAt=name==='cutOff'?live.jactonCooldowns.reaper+FROST_RULES.reaper.impact:null
    if(view in angles)angle=angles[view]*(rivalPractice(live)?-1:1)
    recorder=story?null:rivalRecorder()
    watchRival=closeup=solo=false
    if(rivalPractice(live) && !mute && fx)void voice.prepare(false,{impacts:true})
    cast=recent=reviewCast=review=beforeCast=null
    times=[]
    running=idleGait()
    last=ending=fraction=0
    settled=false
    wake()
  }
  function strike(action,point,lead=0,buffered=false){
    if(!fx||paused||live.phase!=='active'&&review===null)return
    if(review!==null){inspect(undefined,action);return}
    point??=sight(action)
    const next=beginBlade(live,action,point)
    if(next===live){
      if(!buffered && buffer.queue(live,action,point))wake()
      return
    }
    const defrost=action==='defrost'
    const follow=defrost&&buffer.afterWheel(live)
    // A legal interrupt always takes precedence over a queued follow-up.
    buffer.clear()
    if(defrost && live.player.mode==='defrost'){
      // Repeated wheel ticks refresh the buff but never rewind the pose or replay.
      live=next
      return
    }
    const previous=live
    counterAt=null
    recent=captureCast(next,recent,running)
    recorder?.record(previous,next,{},running,recent)
    recent.lead=previous.player.mode==='ready'?lead:0
    if(defrost){
      beforeCast=next
    }else if(!recent.glide){beforeCast=live;selected=action==='cancelDry'?'light':action}
    live=cast=next
    if(!mute&&!defrost){
      const cue=getFrostSkillVoice(previous,cast)
      void voice.prepare(false,{impacts:true}).then(()=>{
        if(cue && cast===next && review===null && !paused && !mute && !document.hidden)voice.playSkill(cue)
      })
    }
    if(!buffered&&!story)last=0
    if(follow)strike(follow.action,follow.point,0,true)
    wake()
  }
  function inspect(ms,action=cast?.player.mode??selected){
    if(story)return
    if(ms===null){
      reviewCast=null
      watchRival=closeup=solo=false
      if(rivalPractice(live)&&!mute)void voice.prepare(false,{impacts:true})
    }
    else if(watchRival&&ms!==undefined)times=recorder.clip.times
    else if(!reviewCast||ms===undefined){
      // Alternative casts are read-only previews from the same starting pose.
      const source=beforeCast??live
      const candidate=cast?.player.mode===action || (recent?.glide&&action==='slide')?recent:captureCast(beginBlade({
        ...source,cooldowns:{...source.cooldowns,[action]:source.now},
      },action),null,(recent?.glide??recent)?.gait??running)
      if(candidate!==recent && candidate.seed.player.mode!==action)return
      watchRival=closeup=solo=false
      reviewCast=candidate
      times=replayTimes(reviewCast)
      ms??=reviewCast.interruptedAt!=null||reviewCast.glide||action==='grab'?times.at(-1):times[0]
    }
    stop()
    if(review===null&&ms!==null)capture.release()
    review=ms
    if(review===null)resume()
    settled=false
    last=0
    wake()
  }
  function castBuffered(action,point){
    strike(action,point,0,true)
    return live
  }
  function advanceLive(dt){
    if(live.phase!=='active'){
      ending+=dt
      running=stepGait(running,live.player,live.player,dt)
      return live
    }
    const control=look.control(dt,held,padSide,padForward)
    // In the counter drill only, sidestep a real thrust and pause at
    // its miss. Movement or a cast takes control of the simulation.
    if(held.size||padSide||padForward)counterAt=null
    if(counterAt!=null){
      const sideAt=counterAt-160
      if(live.now===counterAt)return live
      if(live.now<sideAt && live.now+dt>sideAt){
        const first=sideAt-live.now
        advanceLive(first)
        return advanceLive(dt-first)
      }
      if(live.now>=sideAt)control.moveX=1
      dt=Math.min(dt,counterAt-live.now)
    }
    const next=stepBlade(live,dt,control)
    if(next.phase!=='active')capture.release()
    recorder?.record(live,next,control,running,recent)
    running=stepGait(running,live.player,next.player,dt)
    const freeCast=cast?.player.mode==='defrost'
    if(story&&recent)recent.interruptedAt??=castInterruption(next,cast)
    else if(dt && recent && live.now-cast.now<cast.player.skill.duration+(cast.player.skill.cancelDry?FROST_RULES.skills.freeze.duration:0) &&
      (rivalPractice(live)||live.footwork||freeCast||cast.player.mode==='slide'||cast.player.airCast))
      recordCastFrame(recent,next,control,freeCast?running:null)
    if(!mute){
      const cue=getFrostSkillVoice(live,next)
      if(cue)voice.playSkill(cue)
      const rivalCue=getFrostJactonVoice(live,next)
      if(rivalCue)voice.playJacton(rivalCue)
      if(next.playerImpacts||next.jactonImpacts)voice.playImpacts(next.playerImpacts,next.jactonImpacts)
    }
    live=next
    return next
  }
  function render(time){
    frame=null
    if(document.hidden)return
    // Only update the cooldown readout at rest. Input and resizes wake
    // the full scene immediately, even during Permafrost's 110 s cooldown.
    if(idle&&time-last<98){wake(true);return}
    const draw=!idle
    if(mouse.pending||mouse.ready.length)command(flushFrostPointer(mouse,time))
    const delta=last&&!paused?Math.min(idle?250:80,time-last):0
    last=time
    // Carry fractional frame time, keeping contact/cancel times addressable
    // on the millisecond review slider, even in quarter-speed playback.
    fraction+=delta*((playing||slow) ? .25 : 1)
    const dt=Math.floor(fraction)
    fraction-=dt
    const watching=review!==null
    if(playing&&!paused){
      review=Math.min(recorder.clip.duration,review+dt)
      if(review>=recorder.clip.duration)playing=false
    }
    if(!watching&&!paused){
      look.settleMouse(delta,assistError)
      buffer.advance(live,dt,advanceLive,castBuffered)
    }
    const {seed,ms:elapsed,state:sim,gait}=watchRival?replayRival(recorder.clip,review):watching?replayCast(reviewCast,review):
      {seed:cast,ms:cast?live.now-cast.now+ending:-1,state:live}
    const state=sim.phase!=='active'?{...sim,now:watching?(seed?seed.now+elapsed:sim.now):sim.now+ending}:sim
    const {player:p,rival:r}=state
    const cancelDry=Boolean(seed?.player.skill?.cancelDry)
    const visualCast=bladeVisualCast(seed,elapsed)
    const ms=visualCast===seed?elapsed:elapsed-(visualCast.now-seed.now)
    const action=visualCast?.player.mode??selected,rule=visualCast?.player.skill??FROST_RULES.skills[action]
    const casting=ms>=0 && ms<rule.duration && (!rivalPractice(sim)||p.mode===action)
    const event=bladeEvent(state,seed)
    const shardHits=sampleShards(seed)
    for(const [actor,a] of [[louise,p],[jacton,r]]){
      actor.root.position.set(a.x,a===r?a.groundY:a.y,a.z)
      actor.root.rotation.y=Math.PI-a.yaw
    }
    const fall=p.mode==='ready'&&p.drop&&!p.drop.defrost
    const landing=p.mode==='landing'
    const hurt=p.mode==='hurt'||p.mode==='ko'||p.mode==='launch'||p.mode==='down'||p.mode==='mementoHeld'
    const gripping=r.mode.startsWith('memento')
    louise.root.visible=!solo&&(!closeup||gripping)
    if(p.mode==='ko')louise.root.position.y=T.MathUtils.lerp(p.y,p.groundY,T.MathUtils.smoothstep(state.now-p.modeSince,0,400))
    const readyLeft=mouse.pending?.button===0 && !casting && !fall && !landing && !hurt && sim.phase==='active'
    const lead=action==='light'&&!cancelDry?((watching?reviewCast:recent)?.lead??0)*Math.max(0,1-ms/145):0
    const poseTime=hurt?state.now-p.modeSince:fall?sim.now-p.drop.at:landing?sim.now-p.modeSince:
      casting?ms+lead:readyLeft?Math.min(70,Math.max(0,time-pressedAt)):-1
    const poseAction=hurt?p.mode:fall?'fall':landing?'landing':readyLeft?'light':action
    const motion=watching ? (watchRival||casting||action==='defrost'?gait:null)
      : casting&&action!=='defrost' ? recent.gait : running
    // Reuse the same phase and replay clock for both styles. While moving,
    // ease across the two poses without resetting the current step.
    runMix=watching||!motion?.stride ? Number(dynamicRun) :
      T.MathUtils.clamp(runMix+(dynamicRun?1:-1)*delta/150,0,1)
    louise.pose(poseTime,motion?.walk??null,motion?.stride??0,poseAction,state,motion,
      readyLeft?0:casting?elapsed:poseTime,T.MathUtils.smoothstep(runMix,0,1),seed)
    jacton.pose(state,seed,louise)

    const clip=watching&&!watchRival?reviewCast:recent
    const interrupted=castInterruption(sim,seed,clip?.seed===seed?clip?.interruptedAt:null)!=null
    const frost=action==='ultimate'&&ms>=0&&!interrupted?1-T.MathUtils.smoothstep(ms,950,1650):0
    let inRange=false
    if(watching){
      if(camera.fov!==36){camera.fov=36;camera.updateProjectionMatrix()}
      playerFade.set(1)
      frameReview(state,action,casting,ms,frost,rule,delta)
    }else{
      const {fade}=shoulder.place(state,look.yaw,look.pitch)
      playerFade.set(fade)
      louise.root.visible=fade>.001
      inRange=state.phase==='active'&&isFrostLightInHitArea(state,sight('light').yaw)
      scene.fog.near=6
      scene.fog.far=27
    }
    stage(state,camera,watchRival,!watching)
    if(draw)detail(!watching&&graphics.quality==='performance',camera,renderer.domElement.height)
    playerFade.prepare(renderer,camera,scene)
    const hideCast=interrupted||closeup||solo
    for(const effect of fx)effect(state,hideCast?null:visualCast,ms,hideCast?null:event,camera,watching&&!watchRival,shardHits,cancelDry)
    reaperFx(state,closeup)
    if(draw)renderer.render(scene,camera)
    preparation??=createEffectPreparation(renderer,camera,scene,()=>!document.hidden&&(!frame||idle))
    const cooldowns=actions.map(key=>Math.max(0,Math.ceil((sim.cooldowns[key]-sim.now)/100)))
    const rivalEvent=state.lastRivalEvent
    const reaperAt=sim.jactonCooldowns.reaper-FROST_RULES.reaper.cooldown
    const paradoxAt=sim.jactonCooldowns.paradox-FROST_RULES.paradox.cooldown
    const mementoAt=sim.jactonCooldowns.memento-FROST_RULES.memento.cooldown
    const dodgeAt=sim.jactonCooldowns.cutOff-FROST_RULES.cutOff.cooldown
    const latest=Math.max(reaperAt,paradoxAt,mementoAt,dodgeAt)
    const rivalAction=latest<0?
      (placement.startsWith('reaper')?'reaper':sim.drill):
      latest===dodgeAt?'cutOff':latest===mementoAt?'memento':latest===paradoxAt?'paradox':'reaper'
    const counterReady=!watching&&counterAt===live.now
    const dodgeResult=rivalAction==='cutOff'&&event?.at>=dodgeAt&&event.at<dodgeAt+FROST_RULES.cutOff.duration
    const output={placement,view:watching?view:'shoulder',mute,slow,dynamicRun,review,times,action,cancelDry,preview:watching&&reviewCast!==recent,
      captured:capture.captured,captureError:capture.error,inRange,menuOpen:paused,
      quality:graphics.quality,graphicsError:graphics.error,
      interrupted,interruptMs:watching&&!watchRival&&reviewCast.interruptedAt!=null?times.at(-1):null,
      watchRival,playing,paused:watching?resumeAt!=null:paused,rivalAction,closeup,hasRivalClip:!!recorder?.clip,hasCast:!!cast,playerHp:p.hp,
      counterReady,hasDodge:recorder?.clip?.dodge!=null,armored:!!event?.armored,
      evaded:dodgeResult&&event.type==='miss',
      rivalHit:rivalEvent&&rivalEvent.type!=='rivalDodge'&&rivalEvent.at>=Math.max(0,latest)&&
        (watchRival||state.now-rivalEvent.at<470 && rivalEvent.at>=(event?.at??0))?
        {damage:rivalEvent.damage,strike:rivalEvent.strike,stage:rivalEvent.stage,
          caught:rivalEvent.caught,airborne:rivalEvent.grabbedAirborne}:null,
      queued:buffer.action,queueable:!watching&&casting?actions.filter(key=>buffer.accepts(sim,key)):[],
      chain:!!reviewCast?.glide,cut:!watching&&canCut(sim),hp:r.hp,mode:r.mode,
      reviewMax:watchRival?recorder.clip.duration:watching?reviewCast.offset+reviewLength(reviewCast.seed):0,
      result:event?.reason??event?.type??(action==='slide'&&seed&&state.now>=state.slidePath.endsAt?'range':null),
      damage:event?.damage?seed.rival.hp-r.hp:0,
      count:event?.hitIndex,combo:event?.combo,casting:casting&&action!=='defrost',
      locked:!!fall||landing||hurt,cooldowns,won:sim.phase==='win',lost:sim.phase==='loss',
      storyResult:story&&sim.phase!=='active'&&ending>=storyEndingMs?sim.phase:null}
    const key=JSON.stringify(output)
    if(key!==lastOutput){display(output);lastOutput=key}
    if(paused||(!watching&&counterReady&&!look.settling&&!mouse.pending&&!mouse.ready.length))last=0
    else if(!watching && (look.settling || mouse.pending || mouse.ready.length || held.size || padSide || padForward || running.stride ||
      (story&&sim.phase!=='active'?ending<storyEndingMs:sim.phase==='loss'?ending<900:sim.phase==='win'?ms<rule.duration+250:
        rivalPractice(live)||live.footwork||p.mode!=='ready'||p.y>p.groundY||Number.isFinite(r.modeUntil)||state.now-r.thawEffect?.at<thawDuration||
        (seed&&ms<rule.duration+445)||frost>0||iceField.visible)))wake()
    else if(playing)wake()
    else if(!watching && sim.phase==='active' && (cooldowns.some(Boolean)||p.defrostUntil>sim.now))wake(true)
    else last=0
    preparation.resume()
  }

  function frameReview(state,action,casting,ms,frost,rule,delta){
    const {player:p,rival:r}=state
    const gripping=r.mode.startsWith('memento')
    const targetGap=Math.hypot(p.x-r.x,p.z-r.z)
    // Look across Jacton's shoulder so Louise's hood doesn't hide both
    // fists. Keep the offset during a manual orbit and through the link.
    const gripOffset=closeup&&state.mementoDrill&&view==='diagonal'?1.18:0
    const azimuth=solo?angle+Math.PI-r.yaw:angle-p.yaw-gripOffset
    const aspect=camera.aspect
    // Keep room for both the backswing and the falling opponent.
    const across=Math.abs((p.x-r.x)*Math.cos(azimuth)-(p.z-r.z)*Math.sin(azimuth))
    const falling=r.mode==='launch'||r.mode==='down'||p.mode==='down'||gripping||!r.hp||!p.hp
    const padding=falling && (r.mode!=='launch'||ms>540)?2.45:1.76
    const air=Math.max(0,r.y-r.groundY-.27)
    const raised=Math.abs(p.y-r.groundY)
    let radius=Math.max(4.68+air*1.14+raised*1.96,targetGap*.56+3.28,(across+padding)/(.62*aspect))
    aim.set((p.x+r.x)*.5,.93+(p.y+r.groundY)*.5+air*.38,(p.z+r.z)*.5)
    const leap=state.paradoxDrill&&r.mode.startsWith('paradox')
    if(leap){
      // Frame the apex from takeoff, including a rise onto the ledge.
      // Tracking the feet instead would jerk the camera at the platform lip.
      const age=state.now-(state.jactonCooldowns.paradox-FROST_RULES.paradox.cooldown)
      const wide=1-T.MathUtils.smoothstep(age,185,410)
      const top=r.paradoxLanding.y
      const rise=Math.max(0,top-(r.mode==='paradoxWindup'?r.y:r.paradoxTakeoff.y))*
        (1-T.MathUtils.smoothstep(age,FROST_RULES.paradox.windup,116))
      aim.y=T.MathUtils.lerp(aim.y,top+1.82-rise*.45,wide)
      radius=T.MathUtils.lerp(radius,Math.max(7.65+rise*1.5,(across+2)/(.61*aspect)),wide)
    }
    if(frost){
      radius+=Math.max(0,8.4-radius)*frost
      if(targetGap<rule.range){
        aim.x+=.54*(p.x-aim.x)*frost
        aim.z+=.54*(p.z-aim.z)*frost
      }
    }
    if(action==='slide'&&casting){
      const {targetX,targetZ}=state.slidePath
      const forward=Math.max(0,Math.hypot(p.x-targetX,p.z-targetZ)-targetGap)
      radius+=forward*.76
      if(forward>0){aim.x+=(targetX-r.x)*.35;aim.z+=(targetZ-r.z)*.35}
    }
    if(solo&&!closeup){
      aim.set(r.x,(state.paradoxDrill?1.14:.96)+r.y,r.z)
      if(r.mode==='cutOff'){
        // Keep the planted glove above the result caption. Follow the
        // crouch only after the apex, then ease back up with the torso.
        const {backstep,duration}=FROST_RULES.cutOff,age=state.now-r.modeSince
        aim.y-=.34*T.MathUtils.smoothstep(age,backstep*.50,backstep)*
          (1-T.MathUtils.smoothstep(age,backstep+48,duration))
      }
      // Leave room for both ends of the crossing strokes on narrow screens.
      radius=Math.max(state.paradoxDrill?4.98:4.04,3.48/aspect)
    }else if(closeup&&gripping){
      jacton.gripPosition(-1,aim)
      jacton.gripPosition(1,bladeTip)
      aim.lerp(bladeTip,.5)
      radius=Math.max(1.68,1.38/aspect)
    }else if(closeup){
      jacton.blade.base.getWorldPosition(aim)
      aim.lerp(jacton.blade.tip.getWorldPosition(bladeTip),.18)
      radius=Math.max(1.13,1.1/aspect)
    }
    const blend=settled && playing && !closeup?
      1-Math.exp(-delta*(leap&&r.mode!=='paradoxSlash'?.032:.012)):1
    dolly=T.MathUtils.lerp(dolly,radius,blend)
    focus.lerp(aim,gripping?Math.max(blend,1-Math.exp(-delta*.04)):blend)
    settled=true
    camera.position.set(Math.sin(azimuth)*Math.cos(pitch),Math.sin(pitch),Math.cos(azimuth)*Math.cos(pitch))
      .multiplyScalar(dolly).add(focus)
    scene.fog.near=dolly+1
    scene.fog.far=dolly+22
    camera.lookAt(focus)
  }

  function resize(){
    const w=surface.clientWidth,h=surface.clientHeight
    if(!w||!h)return
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(4000000/(w*h))))
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    wake()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(surface)
  function command(cmd){
    if(!cmd)return
    if(cmd.action==='cancelDry'){
      const light=canStartFrostSkill(live,'light'),freeze=canStartFrostSkill(live,'freeze')
      if(light&&freeze)strike('cancelDry',cmd.aim)
      else if(light)strike('light',cmd.aim,Math.min(70,cmd.aim.cancelLeadMs))
      else strike('freeze',cmd.freezeAim)
      return
    }
    strike(cmd.action,cmd.aim,cmd.action==='light'?Math.min(70,performance.now()-pressedAt):0)
  }
  // Snapshot the sight on press, even when waiting to resolve a two-button
  // chord. Orbiting is exclusive to review, so right drag cannot eat a cast.
  on(capture.target,'mousedown',e=>{
    if(!fx || paused || review!==null || (e.button!==0&&e.button!==2) || !isBladeMouseTarget(e,surface,capture))return
    const now=e.timeStamp
    if(!mute)void voice.prepare(false,{impacts:true})
    if(e.button===0&&e.ctrlKey&&!canCut(live)){
      e.preventDefault()
      strike('slide')
      return
    }
    if(e.button===0)pressedAt=now
    command(pressFrostPointer(mouse,e.button,{
      now,immediateLight:canCut(live),shift:e.shiftKey,allowCancelDry:true,
      aim:sight(e.button===2?'burst':e.shiftKey?'spike':'light'),
    }))
    if(mouse.chordLocked)drag=null
    wake()
  })
  on(window,'mouseup',e=>{
    if(!mouse.buttons.has(e.button))return
    releaseFrostPointer(mouse,e.button,{resolveSingle:true})
    command(flushFrostPointer(mouse,e.timeStamp))
    wake()
  })
  on(capture.target,'contextmenu',e=>{if(isBladeMouseTarget(e,surface,capture))e.preventDefault()})
  on(capture.target,'wheel',e=>{
    if(!fx||paused||e.deltaY>=0||e.ctrlKey||e.metaKey||review!==null||!isBladeMouseTarget(e,surface,capture))return
    e.preventDefault()
    strike('defrost')
  },{passive:false})
  on(document,'mousemove',e=>{
    if(!capture.captured||paused||review!==null)return
    look.move(e.movementX,e.movementY,true)
    wake()
  })
  on(surface,'pointerdown',e=>{
    if(!fx||paused||capture.captured)return
    if(e.pointerType!=='mouse')look.clearAssist()
    // A thumb already on the movement pad does not own the view gesture.
    if(drag&&e.pointerId!==drag.id){
      if(e.pointerType==='touch' && drag?.touch && !drag.moved && review===null){
        // Both fingertips on the arena: suppress the first tap's sword on release.
        e.preventDefault()
        drag=null
        strike('defrost')
      }
      return
    }
    surface.focus({preventScroll:true})
    if(e.pointerType==='mouse' && e.button!==1 && review===null)return
    e.preventDefault()
    surface.setPointerCapture(e.pointerId)
    const fromGrip=closeup&&live.mementoDrill&&view==='diagonal'
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle:angle-(fromGrip?1.18:0),pitch,
      moved:false,touch:e.pointerType==='touch',mouse:e.pointerType==='mouse'}
  })
  on(surface,'pointermove',e=>{
    if(drag?.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!drag.moved && Math.hypot(dx,dy)>5){
      drag.moved=true
    }
    if(!drag.moved)return
    if(review===null){
      const gain=drag.touch?1.65:1
      look.move(dx*gain,dy*gain,drag.mouse)
      drag.x=e.clientX
      drag.y=e.clientY
    }else{
      view='orbit'
      angle=drag.angle-dx*.008
      pitch=T.MathUtils.clamp(drag.pitch+dy*.005,.02,1.15)
    }
    wake()
  })
  on(surface,'pointerup',e=>{
    if(drag?.id===e.pointerId && !drag.moved && e.pointerType!=='mouse' && review===null)strike('light')
  })
  on(surface,'pointercancel',()=>{drag=null;mouse=createFrostInput();wake()})
  on(surface,'lostpointercapture',e=>{if(drag?.id===e.pointerId)drag=null})
  on(window,'keydown',e=>{
    if(!fx||e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented||
      !(e.target===document.body || e.target===capture.target || surface.parentElement.parentElement.contains(e.target)))return
    if(paused)return
    if(e.code==='Escape'){
      if(!e.repeat)pause()
      return
    }
    if(e.target.matches('select,input'))return
    if(e.code==='KeyR'){if(!story&&!e.repeat)reset();return}
    if(review!==null||(e.code==='Space'&&e.target.closest('button')))return
    const action={KeyJ:'light',KeyK:'burst',KeyG:'spike',KeyQ:'freeze',Space:'slide',KeyE:'ultimate',KeyF:'grab',PageUp:'defrost'}[e.code]
    if(action){
      e.preventDefault()
      if(!e.repeat)strike(action)
    }
    if(/^(Key[WASD]|Arrow(Left|Right|Up|Down))$/.test(e.code)){
      e.preventDefault()
      if(e.code.startsWith('Arrow'))look.clearAssist()
      held.add(e.code)
      wake()
    }
  })
  on(window,'keyup',e=>held.delete(e.code))
  function suspend(){
    pause()
    last=0
  }
  on(window,'blur',suspend)
  on(document,'visibilitychange',()=>{if(document.hidden)suspend();else wake()})
  on(surface,'webglcontextlost',()=>{capture.release();stop();failed()},{capture:true})
  const target=new URLSearchParams(window.location.search).get('target')
  reset(story?'story':['steps','cutOff',...reaperPlacements,...paradoxPlacements,...mementoPlacements].includes(target)?target:'center')
  const maps=[]
  // dispose releases GPU buffers and context-specific listeners. The scene's
  // CPU arrays and poses are reused on the next draw after a preset change.
  function releaseResources(){
    preparation?.dispose()
    preparation=null
    const resources=new Set(maps)
    scene.traverse(node=>{
      if(node.isInstancedMesh)resources.add(node)
      if(node.skeleton)resources.add(node.skeleton)
      if(node.geometry)resources.add(node.geometry)
      for(const m of [].concat(node.material??[])){
        resources.add(m)
        for(const t of Object.values(m))if(t?.isTexture)resources.add(t)
      }
    })
    for(const item of resources)item.dispose()
  }
  const loader=new T.TextureLoader()
  Promise.all(['louise','jacton'].map(async id=>{
    const tex=await loader.loadAsync('/images/playground/frost-atelier/'+id+'.jpg')
    tex.colorSpace=T.SRGBColorSpace
    if(abort.signal.aborted)tex.dispose()
    else maps.push(tex)
    return tex
  })).then(([l,j])=>{
    if(abort.signal.aborted)return
    louise=makeLouise(l)
    playerFade=createBladeFade(louise.root)
    scene.add(louise.root)
    jacton=makeJacton(j)
    scene.add(jacton.root)
    stage=createBladeStage(scene,louise,jacton,{story})
    detail=createBladeDetail(louise.root,jacton.root)
    reaperFx=createReaperFx(scene,jacton)
    sampleShards=createShardSampler(jacton,louise)
    fx=[createBladeFx,createFrostBurst,createFrostSpike,createFrostFan,
      createFrostPermafrost,createFrostSlide,createFrostGrab,createFrostDefrost].map(make=>make(scene,louise))
    iceField=scene.getObjectByName('Permafrost')
    detachCapture=storyCapture?.attach({pause:()=>pause(true),resume,wake})
    resize()
    pendingIntro=entryAudio?.takeIntro()
    pendingIntro?.then(clip=>{
      if(pendingIntro && !document.hidden && !paused && !mute && !cast && live.phase==='active')voice.play(clip)
      pendingIntro=null
    })
  }).catch(()=>{if(!abort.signal.aborted)failed()})
  return {
    strike,reset,inspect,pause,
    resume(event){
      if(storyCapture){storyCapture.continue(event);return}
      const relock=resumeWithLock
      resume()
      if(relock)capture.request()
    },
    setQuality(choice){
      if(!graphics.select(choice)){wake();return}
      renderer=graphics.renderer
      last=0
      resize()
    },
    capture(){if(capture.captured)pause();else capture.request()},
    movePad(side,forward){
      if(review!==null||paused)return
      padSide=side
      padForward=forward
      wake()
    },
    inspectRival(){
      if(!recorder?.clip)return
      watchRival=true
      solo=view==='back'
      reviewCast=null
      inspect(recorder.clip.counter??recorder.clip.dodge??recorder.clip.times[0])
    },
    playRival(){
      if(!watchRival)return
      playing=!playing
      if(playing){
        review=resumeAt??0
        settled=false
        resumeAt=null
      }else resumeAt=review
      last=fraction=0
      wake()
    },
    zoomGrip(){closeup=watchRival&&!closeup;wake()},
    camera(name){
      view=name
      solo=watchRival&&name==='back'
      angle=angles[name]*(rivalPractice(live)?-1:1)
      pitch=solo?.11:name==='back'?.28:.19
      wake()
    },
    slow(){slow=!slow;wake()},
    toggleRun(){dynamicRun=!dynamicRun;wake()},
    mute(){mute=!mute;if(mute)silence();wake()},
    dispose(){
      if(storyCapture)detachCapture?.()
      else capture.release()
      abort.abort()
      observer.disconnect()
      cancelAnimationFrame(frame)
      stop()
      if(!entryAudio)voice.dispose()
      graphics.dispose()
    },
  }
}
