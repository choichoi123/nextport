import { FROST_RULES,canStartFrostSkill,createFrost,stepFrost } from './playground-frost.mjs'
import { frostChordTiming } from './playground-frost-input.mjs'
import { mixGait } from './frost-blade-gait.mjs'
import { stepsGap,moveJactonTarget,trackJactonChase } from './frost-blade-jacton-steps.mjs'

const footwork={moveTarget:moveJactonTarget}
const practice={
  trackChase:trackJactonChase,
  onCutOff(state){
    state.cutOffFrom={...state.rival}
    state.cutOffMissAt=state.rival.mode!=='chase'&&state.lastRivalEvent?.type==='rivalMiss'?state.lastRivalEvent.at:null
  },
  // The slam clears the drop and replaces the landing clock. Keep only
  // the outgoing player state, also when a sword is ending over the edge.
  onParadoxSlam(state){
    const {player,now}=state
    state.paradoxFrom=player.mode==='landing'||(player.drop&&!player.drop.defrost)
      ?{at:now,player:{...player}}:null
  },
  // Capture the airborne/cast clocks before the engine clears them.
  // Exclude older captures so repeated grabs cannot retain an entire round.
  onMementoCatch(state){
    state.mementoFrom={...state,player:{...state.player},rival:{...state.rival},mementoFrom:null}
  },
  onMementoSlam(state){state.paradoxDownUntil=state.player.modeUntil},
}
export const rivalPractice=state=>Boolean(state.publicDuel||state.reaperOnly||state.paradoxDrill)
// A drop that ends during the cast already allows a regular follow-up.
// Use the same gravity as advanceFall to distinguish it from a fall
// that will still lock input after the cast's recovery.
export function fallsThroughRecovery({player:p,now}){
  if(!p.drop || p.drop.defrost)return false
  const dt=p.modeUntil-now
  return p.y+(p.velocityY-FROST_RULES.gravity*dt/2)*dt>p.groundY
}
export function stepBlade(state,dt,input) {
  return stepFrost(state,dt,input,state.footwork?footwork:rivalPractice(state)?practice:undefined)
}

export const blade = FROST_RULES.skills.light
const dry=FROST_RULES.skills.freeze
const cancelDryRules=Object.freeze({firstHit:120,damage:8,stagger:120})
export const reviewEnd = blade.windup + blade.launchTime + blade.downTime
export const placements = ['steps','touch','near','center','far','outside','edge','run','wall','high','frozen','down']
export const reaperPlacements = ['reaper','stationary']
export const paradoxPlacements = ['paradox','paradoxThenReaper','reaperThenParadox','paradoxLedge','paradoxDown']
export const mementoCombos = ['reaperMementoParadoxReaper','reaperParadoxReaperMemento']
export const mementoPlacements = ['memento',...mementoCombos,'mementoWall','mementoDown']
export const actions = ['light','burst','spike','freeze','slide','ultimate','grab']
export const thawDuration=320
const distances={steps:stepsGap,touch:1.02,center:2.32,edge:1.94,far:3.20,frozen:2.32,down:2.32,near:1.45,outside:4.30,run:7.14}

// Set the test conditions, then let the same engine as the duel own every
// impact, cooldown and recovery. Other placements stay passive.
export function bladeSetup(placement) {
  if(placement==='story')return createFrost(undefined,{publicDuel:true})
  if(mementoPlacements.includes(placement)){
    const combo=mementoCombos.includes(placement)
    const duel=createFrost('memento',{jactonPattern:combo?placement:'memento'})
    duel.mementoDrill=duel.paradoxDrill=true
    const {player,rival,jactonCooldowns}=duel
    player.z=placement==='mementoWall'?7.6:-1.5
    rival.z=player.z-(combo?6.3:3.25)
    jactonCooldowns.reaper=jactonCooldowns.paradox=jactonCooldowns.memento=820
    if(placement==='mementoDown'){
      player.mode='down'
      duel.paradoxDownUntil=player.modeUntil=1460
      // Finish the opening chase, then idle so a successful second
      // grab cannot replace the missed grab the user selected.
      duel.passiveRival=true
    }
    return duel
  }
  if(paradoxPlacements.includes(placement)){
    const combo=placement==='paradoxThenReaper'||placement==='reaperThenParadox'
    const duel=createFrost('paradox',{jactonPattern:combo?placement:'paradox'})
    duel.paradoxDrill=true
    const {player,rival,jactonCooldowns}=duel
    player.z=2
    rival.z=player.z-(placement==='reaperThenParadox'?6.3:3.25)
    jactonCooldowns.reaper=jactonCooldowns.paradox=820
    if(placement==='paradoxDown'){
      player.mode='down'
      duel.paradoxDownUntil=player.modeUntil=1460
    }else if(placement==='paradoxLedge'){
      const {x,z,height,depth}=FROST_RULES.platform
      rival.x=player.x=x
      player.z=z
      player.y=player.groundY=height
      rival.z=z-depth/2-1.35
    }
    return duel
  }
  if(placement==='cutOff'||reaperPlacements.includes(placement)){
    const close=placement==='stationary'
    const duel=createFrost('reaper',close?{jactonPattern:'stationaryReaper'}:{})
    duel.reaperOnly=true
    duel.player.z=2
    Object.assign(duel.rival,{x:0,z:2-(close?1.08:6.3),yaw:Math.PI})
    // The counter exercise keeps the first attempt available until reset.
    if(placement==='cutOff')duel.passiveRival=true
    // Leave an opening to see the grip, turn the camera or start moving.
    duel.jactonCooldowns.reaper=820
    return duel
  }
  const state=createFrost(placement==='wall'?'wall':'charge',{passiveRival:true,rivalKind:'jacton'})
  if(placement==='wall')return state
  if(placement==='steps')state.footwork=true
  const {player,rival}=state
  player.z=1.16
  rival.z=player.z-(distances[placement]??distances.center)
  rival.x=placement==='edge'?1.7:0
  if(placement==='high'){
    player.x=rival.x=FROST_RULES.platform.x
    player.z=-1
    player.y=player.groundY=FROST_RULES.platform.height
    rival.z=-3.5
  }
  if(placement==='down' || placement==='frozen') {
    rival.mode=placement
    rival.fallBack=placement==='down'
    rival.freezePose='standing'
  }
  return state
}

export const canCut=state=>state.player.mode==='slide' && state.now<state.slidePath.endsAt

function start(state,input){
  const next=stepBlade(state,0,input)
  const {player,now}=state
  if(next===state||player.mode===next.player.mode)return next
  // Snapshot only the transition being played. The engine clears drop
  // on touchdown, which can be earlier than the arm transition ends.
  delete next.defrostFrom
  delete next.fallFrom
  delete next.landingFrom
  delete next.defrostExit
  if(player.mode==='defrost'){
    next.defrostFrom=now-player.modeSince
    // Preserve the source clocks, never the previous cast or a rendered
    // frame. An interrupted aerial gesture may still contain a fall/crouch.
    if(player.drop||state.fallFrom!=null||state.landingFrom!=null){
      next.defrostExit={ms:next.defrostFrom,fallFrom:state.fallFrom,landingFrom:state.landingFrom}
    }
  }else if(next.player.mode==='slideCut'&&state.defrostExit){
    next.defrostExit=state.defrostExit
  }else if(next.player.mode==='defrost'){
    if(player.mode==='landing')next.landingFrom=(now-player.modeSince)*
      (FROST_RULES.hiddenSkills.landing.duration/(player.modeUntil-player.modeSince))
    else if(player.drop&&!player.drop.defrost)next.fallFrom=now-player.drop.at
  }
  return next
}

export function beginBlade(state,action='light',point) {
  const heading=Number.isFinite(point?.yaw)?point.yaw:null
  // A click can be resolved after the view has turned. Seed the cast
  // with its original heading, including casts out of free Defrost.
  const aimed=heading==null?state:{...state,player:{...state.player,yaw:heading}}
  // Hidden utility: let the engine decide whether the wheel press can
  // start/refresh Defrost. It doesn't wake a frozen or prone fixture.
  if(action==='defrost'){
    const next=start(aimed,{action})
    return state.phase==='active'&&next.player.mode==='defrost'?next:state
  }
  if(action==='light' && canCut(state))return start(state,{action,actionYaw:heading})
  let skillRules
  if(action==='cancelDry'){
    const lead=point?.cancelLeadMs
    if(!state.rival.hp || !Number.isFinite(lead) ||
      lead<frostChordTiming.minCancelLead || lead>=frostChordTiming.window ||
      !canStartFrostSkill(state,'freeze'))return state
    action='light'
    const windup=cancelDryRules.firstHit-lead
    skillRules={light:{...blade,cancelDry:true,cancelLeadMs:lead,windup,duration:windup,
      cooldown:blade.cooldown-lead,advanceDistance:0,damage:cancelDryRules.damage,stagger:cancelDryRules.stagger}}
  }
  if(!actions.includes(action)||!canStartFrostSkill(state,action)) return state
  let {rival}=state
  if(rival.modeUntil===Infinity && ['down','frozen'].includes(rival.mode)) {
    const duration=rival.mode==='down'?blade.downTime:FROST_RULES.skills.freeze.freezeTime
    rival={...rival,modeSince:state.now,modeUntil:state.now+duration}
  }
  // An explicit ground point determines the direction of Iceberg and
  // the slide. Without any aim, Iceberg still targets the current feet.
  const ground=Number.isFinite(point?.x)&&Number.isFinite(point?.z)?point:null
  let target=action==='spike'?ground??(heading==null?rival:null):null
  if(action==='slide'){
    const {player:p}=aimed
    const ahead=(rival.x-p.x)*Math.sin(p.yaw)-(rival.z-p.z)*Math.cos(p.yaw)
    // Curve only after the aimed plane, without turning toward a flank target.
    const distance=ahead>0?Math.min(FROST_RULES.skills.slide.range,ahead):FROST_RULES.skills.slide.range
    target=ground??{x:p.x+distance*Math.sin(p.yaw),z:p.z-distance*Math.cos(p.yaw)}
    if(!ground && state.drill==='wall')target=null
  }
  const slideAtRival=action==='slide' && ground?.target==='rival'
  const next=start({...aimed,rival},{action,aimX:target?.x,aimZ:target?.z,skillRules,slideAtRival})
  // Bursts and fans test the heading itself. Clamping their distant
  // reference point to a wall must not rotate the attack cone.
  if(heading!=null && (action==='burst'||action==='freeze'))next.player.yaw=heading
  return next
}

const reviewLengths=new WeakMap()
export function reviewLength(cast) {
  if(reviewLengths.has(cast))return reviewLengths.get(cast)
  const rule=cast.player.skill
  if(cast.player.mode==='defrost')return rule.duration
  const untilThaw=cast.rival.mode==='frozen'?cast.rival.modeUntil-cast.now:0
  const burst=cast.player.mode==='burst'
  const end=rule.cancelDry?rule.windup+dry.windup:
    burst?Math.max(untilThaw,rule.windup+(rule.packetDamage.length-1)*rule.packetInterval):
    cast.player.mode==='slide'?cast.slidePath.endsAt-cast.now:rule.impact??rule.windup
  const freezeTime=rule.cancelDry?dry.freezeTime:rule.freezeTime
  const recovery=freezeTime?freezeTime+Math.max(thawDuration,cast.rival.mode==='down'?blade.downTime:0):
    (rule.launchTime??0)+rule.downTime
  let length=Math.ceil(Math.max(untilThaw+thawDuration, end+recovery))
  // An earlier launch, suspended knockdown, or deferred burst can outlast
  // this cast's own recovery. Follow the engine's remaining transitions once
  // for the immutable seed, so seeking never truncates the get-up animation.
  if(['launch','down','frozen'].includes(cast.rival.mode)){
    let s=stepBlade(cast,length)
    while(s.phase==='active' && ['launch','down','frozen'].includes(s.rival.mode) &&
      Number.isFinite(s.rival.modeUntil) && s.rival.modeUntil>s.now){
      length=Math.ceil(s.rival.modeUntil-cast.now)
      s=stepBlade(s,s.rival.modeUntil-s.now)
    }
  }
  reviewLengths.set(cast,length)
  return length
}

export function impactTimes(cast) {
  const rule=cast.player.skill
  if(rule.cancelDry){
    const next=stepBlade(cast,rule.windup)
    return next.player.mode==='freeze'?[rule.windup,rule.windup+dry.windup]:[rule.windup]
  }
  // Bookmark the glove inspection; Defrost has no damage event.
  if(cast.player.mode==='defrost')return [350]
  if(cast.player.mode==='grab')return stepBlade(cast,rule.windup).grab?[rule.windup,rule.impact]:[rule.windup]
  if(cast.player.mode==='slide'){
    const end=cast.slidePath.endsAt-cast.now
    const event=stepBlade(cast,end).playerImpacts?.[0]
    return [Math.round(event?event.at-cast.now:end)]
  }
  if(cast.player.mode!=='burst')return [rule.windup]
  const end=rule.windup+(rule.packetDamage.length-1)*rule.packetInterval
  const events=stepBlade(cast,end).playerImpacts
  return events?events.map(e=>Math.round(e.at-cast.now)):[rule.windup]
}

export function bladeReview(cast,ms) {
  return stepBlade(cast,Math.min(reviewLength(cast),Math.max(0,ms)))
}

// Replay the observed step boundaries for a moving caster or a contact hit.
// Only the most recent cast (and the interrupted glide) is retained.
export function captureCast(seed,previous,gait) {
  const glide=seed.player.mode==='slideCut'?previous:null
  return {seed,gait:glide?.gait??gait,frames:[],glide,offset:glide?seed.now-glide.seed.now:0}
}

// A later hit, miss or recovery can replace lastRivalEvent. Keep the
// first interruption with this clip, and respect the clock on a rewind.
export function castInterruption(state,seed,observedAt){
  if(observedAt!=null)return state.now>=observedAt?observedAt:null
  if(!seed||!rivalPractice(state)||state.player.mode===seed.player.mode)return null
  // A simulated preview can cross both the catch and slam in one step.
  // The catch cancels the cast but does not generate a damage packet.
  const caught=state.mementoFrom
  const followUp=seed.player.skill?.cancelDry
  if(caught && ((caught.player.mode===seed.player.mode && caught.player.modeSince===seed.now) ||
    (followUp && caught.player.mode==='freeze' && caught.player.modeSince===seed.player.modeUntil)))return caught.now
  const hit=state.jactonImpacts?.[0]??state.lastRivalEvent
  const end=seed.player.modeUntil+(followUp?dry.duration:0)
  return hit?.type==='rivalHit'&&hit.at>=seed.now&&hit.at<end?hit.at:null
}

export function recordCastFrame(clip,state,control,gait){
  clip.interruptedAt??=castInterruption(state,clip.seed)
  clip.frames.push({state,control,gait})
}

export function replayCast(clip,time) {
  const sameFrame=clip.glide && clip.seed.slideHasHit && clip.seed.lastPlayerEvent.at===clip.seed.now
  if(time<clip.offset||(sameFrame&&time===clip.offset))return replayCast(clip.glide,time)
  const {seed,frames}=clip,ms=time-clip.offset
  const at=seed.now+ms
  let state=seed,next,gait=clip.gait
  for(const frame of frames){
    if(frame.state.now>at){next=frame;break}
    state=frame.state
    gait=frame.gait??gait
  }
  if(state.now===at)return {seed,ms,state,gait}
  if(gait&&next?.gait){
    const w=(at-state.now)/(next.state.now-state.now)
    gait=mixGait(gait,next.gait,w)
  }
  // A partial display frame must not turn an overlap into an early hit.
  const beforeHit=seed.player.mode==='slide' && !state.slideHasHit &&
    (next ? next.state.slideHasHit && at<next.state.lastPlayerEvent.at : at<clip.projectedContact)
  state=stepBlade(beforeHit?{...state,slideHasHit:true}:state,at-state.now,next?.control)
  if(beforeHit)state.slideHasHit=false
  return {seed,ms,state,gait}
}

function castTimes(clip){
  const {seed,glide,offset}=clip
  const contact=c=>c.frames.find(frame=>frame.state.slideHasHit)?.state.lastPlayerEvent
  if(glide){
    const hit=contact(glide)
    return [...(hit?[hit.at-glide.seed.now]:[]),offset+seed.player.skill.windup]
  }
  if(seed.player.mode==='slide'){
    const hit=contact(clip)
    if(hit)return [hit.at-seed.now]
    const latest=clip.frames.at(-1)?.state??seed
    const end=seed.slidePath.endsAt
    clip.projectedContact=stepBlade(latest,Math.max(0,end-latest.now)).playerImpacts?.[0]?.at
    return [(clip.projectedContact??end)-seed.now]
  }
  return impactTimes(seed)
}

export function replayTimes(clip){
  const times=castTimes(clip)
  if(clip.interruptedAt==null)return times
  const at=clip.offset+clip.interruptedAt-clip.seed.now
  return [...times.filter(ms=>ms<at),at]
}

// Fade and impact fragments are tied to this cast only, even on consecutive swings.
export function bladeEvent(state,cast) {
  const event=state.lastPlayerEvent
  if(!cast || !event || event.type==='slide' || event.at<cast.now)return null
  if(cast.player.skill?.cancelDry && event.action==='freeze' && event.at===cast.player.modeUntil+dry.windup)return event
  return event.action===cast.player.mode?event:null
}
