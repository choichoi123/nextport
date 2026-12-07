const gridSize = 1
const castTimes = Object.freeze({ standard:800, freeze:1000 })
const lightWindup = 250
const burstWindup = 250
const freezeWindup = 450
const freezeSpread = windup => Math.min(360,Math.round(windup*.75))
const slideWindup = castTimes.standard/8
const slideTravel = castTimes.standard-slideWindup
const shortKnockback = .24
const skills = Object.freeze({
  light: Object.freeze({ range:1.62, halfAngle:.75, sideReach:gridSize, windup:lightWindup, duration:castTimes.standard,
    cooldown:castTimes.standard, damage:26, advanceDistance:gridSize, advanceStart:Math.round(lightWindup*.60),
    knockback:gridSize, downTime:1150, launchTime:800, launchHeight:.26 }),
  burst: Object.freeze({ range:3.25, middleRange:2.48, closeRange:1.78, halfAngle:.66, sideReach:gridSize,
    windup:burstWindup, duration:castTimes.standard,
    cooldown:10000, packetDamage:Object.freeze([27,10,41]), packetInterval:Math.min(36,(castTimes.standard-burstWindup)/3),
    comboDamage:12, thawComboGrace:140,
    launchTime:300, downTime:615, knockback:Object.freeze([1.20,1.90,2.85]), launchHeight:.78 }),
  freeze: Object.freeze({ range:3.65, halfAngle:.67, sideReach:gridSize, windup:freezeWindup,
    spread:freezeSpread(freezeWindup), duration:castTimes.freeze,
    cooldown:8000, damage:54, freezeTime:1800 }),
  spike: Object.freeze({ range:5.4, radius:.82, windup:300, duration:castTimes.standard, cooldown:4000,
    damage:40, downTime:950, knockback:0, launchTime:1120, launchHeight:1.15 }),
  slide: Object.freeze({ range:7*gridSize, windup:slideWindup, travel:slideTravel, straightTravel:slideTravel*.7,
    duration:castTimes.standard, cooldown:castTimes.standard, bend:.82, knockback:gridSize, damage:36, launchTime:1000,
    launchHeight:.87, downTime:615 }),
  ultimate: Object.freeze({ range:4.55, riseLimit:1.30, dropLimit:2.35, windup:300,
    duration:castTimes.standard, cooldown:110000, damage:360, freezeTime:2000 }),
  grab: Object.freeze({ range:1.16, rangeUnits:100, halfAngle:.60, height:1.35, level:1,
    windup:Math.min(95,castTimes.standard*.2), impact:600, duration:castTimes.standard,
    missDuration:castTimes.standard, cooldown:5000, damage:48, knockback:gridSize, downTime:850 }),
})
const hiddenSkills = Object.freeze({
  slideCut:Object.freeze({ range:2.35, halfAngle:.95, windup:440, duration:castTimes.standard,
    damage:84, knockback:shortKnockback, downTime:1150 }),
  defrost:Object.freeze({ windup:0, duration:castTimes.standard, attackBonus:10, buffTime:90000 }),
  landing:Object.freeze({ windup:0, duration:300 }),
})
const jactonCuts = Object.freeze({
  slashCount:3, slashInterval:160, slashHitOffset:125, slashReach:2.35*gridSize,
  slashHalfWidth:2.25*gridSize, slashDamage:Object.freeze([28,28,50]),
  stagger:145, recover:690,
})
const reaperWindup = 70
const reaper = Object.freeze({
  ...jactonCuts,
  engageRange:4.2*gridSize, windup:reaperWindup, impact:skills.light.windup, duration:skills.light.duration,
  advanceDistance:3*gridSize, thrustDuration:skills.light.windup-reaperWindup, thrustReach:1.28*gridSize, thrustHalfWidth:.45*gridSize,
  thrustHeight:1.26, thrustDamage:36, verticalReach:.8,
  stationaryEngageRange:1.20*gridSize,
  airHang:160, airHangLimit:620, cooldown:2000,
})
const paradoxWindup = 45
const paradox = Object.freeze({
  ...jactonCuts,
  engageRange:1.20*gridSize, windup:paradoxWindup, impact:skills.burst.windup, duration:skills.burst.duration,
  leapDuration:skills.burst.windup-paradoxWindup, leapHeight:1.22, climbReach:3.2*gridSize,
  slamReach:1.68*gridSize, slamHalfWidth:1.40*gridSize, slamHeight:.68, slamDamage:44,
  slashHalfWidth:jactonCuts.slashHalfWidth+.5*gridSize,
  launchTime:960, landingTime:170, comboDownTime:650, verticalReach:1.12, cooldown:3800,
})
const mementoCarryDuration = 365
const memento = Object.freeze({
  engageRange:1.20*gridSize, range:1.45, halfAngle:.68, reachHeight:1.40,
  windup:skills.grab.windup, duration:castTimes.standard, carryDuration:mementoCarryDuration,
  slamDuration:castTimes.standard-skills.grab.windup-mementoCarryDuration, slamHitOffset:130,
  advanceDistance:reaper.advanceDistance, heldHeight:.65, damage:48, downTime:650, recover:690, cooldown:4000,
})
const cutOff = Object.freeze({ cooldown:1800, distance:1.8*gridSize, backstep:180,
  duration:360, height:.045, reactionLead:145, responseWindow:650 })
const jactonEnrage = Object.freeze({ hpRatio:.30, damageMultiplier:1.20 })
const jactonPatterns = {
  paradox:['paradox'],
  reaperThenParadox:['reaper','paradox'],
  paradoxThenReaper:['paradox','reaper'],
  stationaryReaper:['reaper'],
  memento:['memento'],
  reaperMementoParadoxReaper:['reaper','memento','paradox','reaper'],
  reaperParadoxReaperMemento:['reaper','paradox','reaper','memento'],
}
const jactonSkillRules = { reaper,paradox,memento }
const jactonDrills = new Set(['reaper','paradox','memento'])
const jactonLinkGap = 30
const jactonAirLinkMargin = 90
const publicJacton = Object.freeze({
  startingDistance:9.5*gridSize,
  tell:{reaper:220,paradox:240,memento:280}, linkTell:80, maxChain:3,
  recover:700, enragedRecover:575, missRecover:750, cutOffRecover:350, reactionDelay:120, missDodgeWindow:900,
})
const publicJactonLinks = {
  reaper:['memento','paradox'], paradox:['reaper','memento'], memento:['paradox'],
}

export const FROST_RULES = Object.freeze({
  bound:9,
  gridSize,
  castTimes,
  platform:Object.freeze({ x:5.5,z:0,width:3,depth:3,height:1.85 }),
  maxPlayerHp:1800,
  maxRivalHp:100,
  maxJactonHp:1800,
  skills,
  hiddenSkills,
  reaper,
  paradox,
  memento,
  cutOff,
  jactonEnrage,
  player:Object.freeze({ radius:.45, speed:.0048, hitStun:175,
    knockbackTime:190, knockbackDistance:.8, downKnockbackDistance:1.1, downTime:650,
    launchHitStun:85, launchTime:900, launchDistance:1.75 }),
  rival:Object.freeze({ radius:.46, speed:.0033, engageRange:3.8, chargeRange:4.45, hitRange:1.13,
    tell:565, charge:330, recover:520, damage:22, knockdownEvery:2 }),
  downTime:615,
  gravity:.0000088,
})

const { bound, platform, player:playerRules, rival:rivalRules, gravity } = FROST_RULES
const minGap = playerRules.radius+rivalRules.radius
const maxStep = 10
const clamp = (value,lower,upper) => Math.max(lower,Math.min(upper,value))
const finite = value => Number.isFinite(value) ? value : 0
const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
const direction = (a,b) => Math.atan2(b.x-a.x,a.z-b.z)
const frozen = (rival,now) => rival.mode === 'frozen' && now < rival.modeUntil
const isDowned = actor => actor.mode==='down' || (actor.mode==='frozen' && actor.freezePose==='down')
const canCombo = (rival,now) => now<rival.modeUntil &&
  (rival.mode==='launch' || (rival.mode==='frozen' && !isDowned(rival)))
const lerp = (start,end,progress) => start+(end-start)*progress
const jactonModes = new Set(['reaperWindup','reaperThrust','reaperSlash','reaperMiss','paradoxWindup','paradoxLeap','paradoxSlash','paradoxMiss',
  'mementoReach','mementoCarry','mementoSlam','mementoMiss'])
const rivalAttacking = rival => rival.mode==='tell' || rival.mode==='charge' || rival.mode==='jactonTell' || jactonModes.has(rival.mode)

function timingField(skill,property,min,max) {
  return Object.freeze({ skill,property,min,max,value:skills[skill][property] })
}

export const FROST_TIMING_FIELDS = Object.freeze({
  lightHit:timingField('light','windup',250,750),
  burstHit:timingField('burst','windup',200,skills.burst.duration-2*skills.burst.packetInterval-48),
  freezeHit:timingField('freeze','windup',250,950),
  spikeHit:timingField('spike','windup',200,750),
  ultimateHit:timingField('ultimate','windup',300,750),
  grabHit:timingField('grab','impact',250,750),
  freezeDuration:timingField('freeze','freezeTime',250,6000),
  ultimateFreezeDuration:timingField('ultimate','freezeTime',250,6000),
})

export function createFrostSkillRules(values) {
  const overrides={}
  for (const [field,{ skill,property,min,max,value }] of Object.entries(FROST_TIMING_FIELDS)) {
    const requested=values?.[field]
    if (!Number.isInteger(requested)) continue
    const adjusted=clamp(requested,min,max)
    if (adjusted===value) continue
    overrides[skill]??={...skills[skill]}
    overrides[skill][property]=adjusted
  }
  if (overrides.light) {
    overrides.light.advanceStart=Math.round(skills.light.advanceStart*overrides.light.windup/skills.light.windup)
  }
  if (overrides.freeze) overrides.freeze.spread=freezeSpread(overrides.freeze.windup)
  const changed=Object.values(overrides)
  if (!changed.length) return skills
  changed.forEach(Object.freeze)
  return Object.freeze({...skills,...overrides})
}

export function frostFloorAt(x,z) {
  return Math.abs(x-platform.x)<=platform.width/2 && Math.abs(z-platform.z)<=platform.depth/2 ? platform.height : 0
}

function fighter(x,z,yaw,maxHp,mode) {
  const y=frostFloorAt(x,z)
  return { x,y,z,groundY:y,velocityY:0,yaw,hp:maxHp,maxHp,mode,modeSince:0,modeUntil:Infinity,
    targetX:x,targetY:y,targetZ:z,pending:false,comboArmed:false }
}

const emptyCooldowns = () => Object.fromEntries(Object.keys(skills).map(skill=>[skill,0]))
const emptyJactonCooldowns = () => ({reaper:0,paradox:0,memento:0,cutOff:0})

export function isFrostJactonEnraged(rival) {
  return rival?.kind==='jacton' && rival.hp>0 && rival.hp<rival.maxHp*jactonEnrage.hpRatio
}

export function createFrost(drill = 'charge', { publicDuel=false,passiveRival=false,jactonPattern=drill==='memento'?'memento':'paradox',
  rivalKind=jactonDrills.has(drill)?'jacton':'scout',
  rivalMaxHp=rivalKind==='jacton'?FROST_RULES.maxJactonHp:FROST_RULES.maxRivalHp } = {}) {
  const passive = !publicDuel && passiveRival
  const maxHp = publicDuel ? FROST_RULES.maxJactonHp : rivalMaxHp
  const approach = !publicDuel && drill === 'approach'
  const reactionPractice = !publicDuel && (drill === 'reaction' || drill === 'launch') && !passive
  let player = fighter(0,5,0,FROST_RULES.maxPlayerHp,'ready')
  let rival
  if(publicDuel) rival=fighter(0,player.z-publicJacton.startingDistance,Math.PI,maxHp,'chase')
  else if(passive) rival=fighter(0,player.z-(approach?4.70:1.45),Math.PI,maxHp,'idle')
  else rival=fighter(approach?2.4:0,approach?-3.4:.3,approach?Math.atan2(-2.4,-8.4):Math.PI,maxHp,'chase')
  if(reactionPractice) rival=fighter(-1.8,1.7,Math.PI,maxHp,'chase')
  const practiceLayout=passive && (drill==='wall'||drill==='height')
  if(practiceLayout) {
    const wall=drill==='wall'
    player=fighter(wall?0:platform.x,wall?-6.9:3.55,0,FROST_RULES.maxPlayerHp,'ready')
    rival=fighter(wall?0:platform.x,wall?-8.5:-2.95,Math.PI,maxHp,'idle')
  }
  rival.kind=publicDuel?'jacton':rivalKind
  return {
    ...(publicDuel?{publicDuel:true}:{}),
    drill:publicDuel?'duel':practiceLayout||reactionPractice||jactonDrills.has(drill)?drill:approach?'approach':'charge',
    passiveRival:passive, now:0, phase:'active', player, rival,
    jactonPattern:Object.hasOwn(jactonPatterns,jactonPattern)?jactonPattern:drill==='memento'?'memento':'paradox',
    cooldowns:emptyCooldowns(),jactonCooldowns:emptyJactonCooldowns(),
    lastEvent:null,lastPlayerEvent:null,lastRivalEvent:null,playerImpacts:null,jactonImpacts:null,
    comboCount:0,closeCount:0,burst:null,grab:null,thawLaunch:null,
    slidePath:null,slideProgress:0,slideStopped:false,slideHasHit:false,result:null,
  }
}

export function resetFrostPracticeResources(state) {
  const { player,rival } = state
  if (state.publicDuel || state.phase!=='active' || player.hp<=0 || rival.hp<=0) return state
  const restored={...rival,hp:rival.maxHp}
  if(rival.mode==='recover' && rival.pending) restored.modeUntil=Math.max(state.now,rival.jactonLinkAt)
  return { ...state,player:{...player,hp:player.maxHp},rival:restored,
    cooldowns:emptyCooldowns(),jactonCooldowns:emptyJactonCooldowns() }
}

function enter(actor,mode,now,duration=Infinity,pending=false) {
  if(actor.jactonIntent && mode!=='jactonTell') actor.jactonIntent=null
  actor.downFromLaunch = mode==='down' && actor.mode==='launch'
  actor.downFromHammer = mode==='down' && actor.mode==='held'
  actor.mode = mode
  actor.modeSince = now
  actor.modeUntil = now+duration
  actor.pending = pending
  actor.comboArmed = false
  if (actor.skill) actor.skill=null
  if (actor.attackBonus) actor.attackBonus=0
}

function move(actor,obstacle,dx,dz,radius,slide=true,allowRise=false) {
  let x = clamp(actor.x+dx,-bound+radius,bound-radius)
  let z = clamp(actor.z+dz,-bound+radius,bound-radius)
  if (obstacle && Math.abs(actor.y-obstacle.y)<1.35) {
    const awayX = x-obstacle.x, awayZ = z-obstacle.z
    const distance = Math.hypot(awayX,awayZ)
    // An open glide can finish in overlap. Resume blocking after separation.
    if (distance<minGap && gap(actor,obstacle)>=minGap-1e-7) {
      if (!slide || distance<.001) return false
      x = obstacle.x+minGap*awayX/distance
      z = obstacle.z+minGap*awayZ/distance
      if (Math.abs(x)>bound-radius || Math.abs(z)>bound-radius) return false
    }
  }
  const floor = frostFloorAt(x,z)
  if(!allowRise && floor>actor.y+.001) return false
  actor.x=x
  actor.z=z
  actor.groundY=floor
  return true
}

function moveForward(actor,obstacle,units,radius) {
  return move(actor,obstacle,Math.sin(actor.yaw)*units,-Math.cos(actor.yaw)*units,radius)
}

function aimPoint(actor,range,x,z,extend=false) {
  const explicit = Number.isFinite(x) && Number.isFinite(z) && Math.hypot(x-actor.x,z-actor.z)>.001
  const dx = explicit ? x-actor.x : Math.sin(actor.yaw)*range
  const dz = explicit ? z-actor.z : -Math.cos(actor.yaw)*range
  const aimedAtPlatform=explicit && frostFloorAt(x,z)>0
  const distance=Math.hypot(dx,dz)
  let scale = range/(extend && !aimedAtPlatform?distance:Math.max(range,distance))
  const limit=bound-playerRules.radius
  if(extend) {
    // Stop at the first wall along the aim direction, including diagonal approaches.
    const xLimit=dx?(Math.sign(dx)*limit-actor.x)/dx:Infinity
    const zLimit=dz?(Math.sign(dz)*limit-actor.z)/dz:Infinity
    scale=Math.max(0,Math.min(scale,xLimit,zLimit))
  }
  const xPos=clamp(actor.x+scale*dx,-limit,limit)
  const zPos=clamp(actor.z+scale*dz,-limit,limit)
  return { x:xPos,y:frostFloorAt(xPos,zPos),z:zPos }
}

function slideAxis(start,control,end,progress,bendStart) {
  if(progress<=bendStart) return lerp(start,end,progress)
  const t=(progress-bendStart)/(1-bendStart)
  const from=lerp(start,end,bendStart)
  return lerp(lerp(from,control,t),lerp(control,end,t),t)
}

function slideAimedAtWall(player,aimX,aimZ) {
  const {range}=skills.slide
  const x=Number.isFinite(aimX)?aimX:player.x+range*Math.sin(player.yaw)
  const z=Number.isFinite(aimZ)?aimZ:player.z-range*Math.cos(player.yaw)
  return Math.max(Math.abs(x),Math.abs(z))>=bound-playerRules.radius
}

export function previewFrostSlide(state,{aimX,aimZ,yaw=state.player.yaw,slideAtRival=false}={}) {
  const player={...state.player,yaw}
  // The 3D reticle can identify a fighter. Use the position captured by that
  // press, even if the rival moves before a buffered slide actually starts.
  const atFeet=slideAtRival && Math.hypot(aimX-player.x,aimZ-player.z)<=.001
  const end=atFeet?{x:player.x,y:player.groundY,z:player.z}:aimPoint(player,skills.slide.range,aimX,aimZ,!slideAtRival)
  return {...end,straight:slideAimedAtWall(player,aimX,aimZ)}
}

export function sampleFrostSlide(path,progress) {
  const p=clamp(progress,0,1)
  if(path.brake) {
    const {route,stop}=path.brake
    return sampleFrostSlide(route,p*stop)
  }
  const x=slideAxis(path.startX,path.controlX,path.targetX,p,path.bendStart)
  const z=slideAxis(path.startZ,path.controlZ,path.targetZ,p,path.bendStart)
  const ground=frostFloorAt(x,z)
  let y=lerp(path.startY,path.landHeight,p)
  if(path.platformEntry!==null) {
    if(p<path.platformEntry) y=lerp(path.startY,platform.height,p/path.platformEntry)
    else if(p>path.platformExit) y=lerp(platform.height,path.landHeight,(p-path.platformExit)/(1-path.platformExit))
    else y=platform.height
  }
  return { x,y:Math.max(y,ground),z }
}

function makeSlidePath(player,target,now,aimX,aimZ) {
  const { range,windup,travel,straightTravel,bend }=skills.slide
  const {straight}=target
  const span=gap(player,target)
  const aimDistance=Math.hypot(aimX-player.x,aimZ-player.z)
  // Cross a nearby aimed point before adding the ordinary outward curve.
  const bendStart=!straight&&aimDistance>.001&&aimDistance<span?aimDistance/span:0
  const bow=straight?0:bend*Math.min(1,span/range)*(1-bendStart)
  const middle=(1+bendStart)/2
  const limit=bound-playerRules.radius
  const controlX=clamp(lerp(player.x,target.x,middle)+bow*Math.cos(player.yaw),-limit,limit)
  const controlZ=clamp(lerp(player.z,target.z,middle)+bow*Math.sin(player.yaw),-limit,limit)
  const startY=Math.max(player.groundY,player.y+(player.velocityY-gravity*windup/2)*windup)
  const path={ startX:player.x,startY,startZ:player.z,targetX:target.x,targetZ:target.z,controlX,controlZ,bendStart,
    straight,startsAt:now+windup,endsAt:now+windup+(straight?straightTravel:travel),landHeight:target.y,
    platformEntry:null,platformExit:null }
  const samples=64
  for(let i=0;i<=samples;i++) {
    const p=i/samples
    const {x,z}=sampleFrostSlide(path,p)
    if(frostFloorAt(x,z)===0) continue
    path.platformEntry??=p
    path.platformExit=p
  }
  if(path.platformEntry>0) path.platformEntry=Math.max(0,path.platformEntry-1/samples)
  if(path.platformExit!==null && path.platformExit<1) path.platformExit=Math.min(1,path.platformExit+1/samples)
  return path
}

function beginDefrost(player,now) {
  if (!['ready','landing','defrost'].includes(player.mode)) return
  const skill=hiddenSkills.defrost
  player.defrostUntil=now+skill.buffTime
  if (player.drop && !player.drop.defrost) player.drop={ ...player.drop,defrost:true }
  if (player.mode!=='defrost') {
    enter(player,'defrost',now,skill.duration)
    player.skill=skill
  }
}

function attackBonus(player,now) {
  return now<player.defrostUntil?hiddenSkills.defrost.attackBonus:0
}

export function canStartFrostSkill(state,action) {
  const { player,now } = state
  return state.phase==='active' && Object.hasOwn(skills,action) && state.cooldowns[action]<=now &&
    (player.mode==='defrost' || (player.mode==='ready' && (!player.drop || player.drop.defrost)))
}

function startSkill(state,action,{aimX,aimZ,actionYaw,skillRules,slideAtRival}={}) {
  const { player,rival,now } = state
  if (action==='defrost') {
    beginDefrost(player,now)
    return
  }
  if (action==='light' && player.mode==='slide' && now<state.slidePath.endsAt) {
    const skill=hiddenSkills.slideCut
    state.slideStopped=true
    if (Number.isFinite(actionYaw)) player.yaw=actionYaw
    enter(player,'slideCut',now,skill.duration,true)
    player.skill=skill
    player.attackBonus=attackBonus(player,now)
    return
  }
  if (!canStartFrostSkill(state,action)) return
  const skill = skillRules?.[action]??skills[action]
  // Contact attacks follow the view heading independently of the ground cursor.
  const contact = action==='light' || action==='grab'
  if (contact && Number.isFinite(actionYaw)) player.yaw=actionYaw
  const target = action==='slide' ? previewFrostSlide(state,{aimX,aimZ,slideAtRival})
    : action==='ultimate' ? player
    : aimPoint(player,skill.range,contact?undefined:aimX,contact?undefined:aimZ)
  if (!contact && gap(player,target)>.001) player.yaw = direction(player,target)
  const slidePath=action==='slide'?makeSlidePath(player,target,now,aimX,aimZ):null
  enter(player,action,now,skill.duration,!slidePath)
  player.skill=skill
  player.attackBonus=attackBonus(player,now)
  player.targetX=target.x
  player.targetY=target.y
  player.targetZ=target.z
  player.airCast=action==='ultimate' && player.y>.15
  player.comboArmed=action==='burst' && canCombo(rival,now)
  player.comboArmedInFreeze=action==='burst' && frozen(rival,now) && !isDowned(rival)
  state.cooldowns[action]=now+skill.cooldown
  if(slidePath) {
    if(slideAtRival)slidePath.aimedAtRival=true
    state.slidePath=slidePath
    state.slideProgress=0
    state.slideStopped=false
    state.slideHasHit=false
    state.lastEvent={ type:'slide',action,at:now,x:player.x,y:player.y,z:player.z,targetX:target.x,targetZ:target.z,path:slidePath }
    state.lastPlayerEvent=state.lastEvent
  }
}

function inArc(actor,other,halfAngle,distance,yaw=actor.yaw) {
  const heading = (other.x-actor.x)*Math.sin(yaw)-(other.z-actor.z)*Math.cos(yaw)
  return heading >= distance*Math.cos(halfAngle)
}

export function frostArcMissReason(player,rival,skill,yaw=player.yaw) {
  if (Math.abs(rival.y-player.y)>1.5) return 'range'
  if (!skill.sideReach) {
    const distance=gap(player,rival)
    if (distance>skill.range) return 'range'
    if (!inArc(player,rival,skill.halfAngle,distance,yaw)) return 'angle'
    return
  }
  const dx=rival.x-player.x,dz=rival.z-player.z
  const sin=Math.sin(yaw),cos=Math.cos(yaw)
  const forward=dx*sin-dz*cos
  const side=Math.max(0,Math.abs(dx*cos+dz*sin)-skill.sideReach)
  // Translate the original arc only along the lateral axis, keeping its forward edge.
  const distance=Math.hypot(forward,side)
  if (distance>skill.range+1e-7) return 'range'
  if (forward<-1e-7 || forward+1e-7<distance*Math.cos(skill.halfAngle)) return 'angle'
}

export function isFrostLightInHitArea(state,yaw=state.player.yaw) {
  const { player,rival } = state
  return state.phase==='active' && player.hp>0 && rival.hp>0 && !isDowned(rival) &&
    !frostArcMissReason(player,rival,skills.light,yaw)
}

function pushRival(state,travel,angle=direction(state.player,state.rival)) {
  const { player,rival }=state
  if(travel>0) move(rival,player,Math.sin(angle)*travel,-Math.cos(angle)*travel,rivalRules.radius,false)
}

function launchRival(state,action,travel,angle=direction(state.player,state.rival)) {
  const { player,rival,now } = state
  const skill=skills[action]
  const limit=bound-rivalRules.radius
  rival.targetX=clamp(rival.x+travel*Math.sin(angle),-limit,limit)
  rival.targetZ=clamp(rival.z-travel*Math.cos(angle),-limit,limit)
  rival.launchDistance=Math.hypot(rival.targetX-rival.x,rival.targetZ-rival.z)
  rival.grabFollowUp=action==='light' && rival.mode==='launch' && (rival.launchAction==='spike' || rival.launchAction==='slide')
  rival.launchAction=action
  rival.launchFromY=rival.y
  rival.launchLandY=rival.groundY
  rival.fallBack=true
  rival.yaw=direction(rival,player)
  enter(rival,'launch',now,skill.launchTime)
}

function freezeRival(state,action,freezeTime) {
  const { now,rival }=state
  // The backstep's small lift is a grounded dodge. Cancel it at the
  // current floor so thawing cannot turn it into an airborne knockdown.
  if(rival.mode==='cutOff') rival.y=rival.groundY
  if(action==='ultimate' && isDowned(rival)) {
    rival.y=rival.groundY
    rival.freezePose='standing'
    rival.freezeRecovery=0
    state.thawLaunch=null
  } else if(rival.mode!=='frozen') {
    rival.freezePose=['down','launch'].includes(rival.mode)?rival.mode:'standing'
    rival.freezeRecovery=rival.mode==='down'?Math.max(0,rival.modeUntil-now):0
  }
  rival.velocityY=0
  enter(rival,'frozen',now,freezeTime)
}

function markCutOffArmor(state) {
  const {rival,player,now}=state
  if(rival.mode!=='cutOff' || now>=rival.modeUntil) return false
  rival.cutOffArmorHit={at:now,x:rival.x,y:rival.y,z:rival.z,yaw:player.yaw}
  return true
}

function recordPlayerImpact(state,event) {
  state.lastEvent=state.lastPlayerEvent=event
  const impacts=state.playerImpacts??=[]
  impacts.push(event)
}

function applyBurstPacket(state) {
  const { burst,player,rival,now } = state
  if(isDowned(rival)) {
    state.burst=null
    return
  }
  const { packetDamage,packetInterval,comboDamage,knockback } = player.skill??skills.burst
  const { hits,hitIndex,combo,close,comboExpired,distance } = burst
  const lastPacket=hitIndex===hits
  const packet=packetDamage[hitIndex-1]
  const finalHit=lastPacket || rival.hp<=packet
  const damage=packet+(lastPacket&&combo?comboDamage:0)+(finalHit?player.attackBonus??0:0)
  rival.hp=Math.max(0,rival.hp-damage)
  const armored=markCutOffArmor(state)
  if(finalHit) {
    state.burst=null
    if(rival.hp>0 && !armored) {
      const angle=direction(player,rival)
      if(frozen(rival,now)) state.thawLaunch={travel:knockback[hits-1],angle}
      else launchRival(state,'burst',knockback[hits-1],angle)
    }
  } else {
    const nextAt=now+packetInterval
    state.burst={ ...burst,hitIndex:hitIndex+1,nextAt }
    if(!armored && !canCombo(rival,now)) enter(rival,'hurt',now,packetInterval)
  }
  recordPlayerImpact(state,{ type:'hit',action:'burst',at:now,x:rival.x,y:rival.y,z:rival.z,yaw:player.yaw,distance,
    damage,hits,hitIndex,remainingHits:finalHit?0:hits-hitIndex,finalHit,combo,close,comboExpired,
    interrupted:!armored && burst.interrupted && hitIndex===1,...(armored?{armored}:{}) })
}

function catchRival(state,distance) {
  const { player,rival,now } = state
  const { range,halfAngle,height,impact,missDuration,level } = player.skill??skills.grab
  const event = { action:'grab',at:now,x:rival.x,y:rival.y,z:rival.z,distance,level }
  player.pending=false

  let reason
  if (distance>range || Math.abs(rival.y-player.y)>height) reason='range'
  else if (!inArc(player,rival,halfAngle,distance)) reason='angle'
  else if (!rival.hp || isDowned(rival) || ['held','ko'].includes(rival.mode) ||
    (rival.mode==='launch' && !['spike','slide','light'].includes(rival.launchAction)) || (rival.grabImmunity??0)>=level) reason='grabState'
  if(reason) {
    player.modeUntil=player.modeSince+missDuration
    state.lastEvent=state.lastPlayerEvent={ ...event,type:'miss',reason }
    return
  }

  const impactAt=player.modeSince+impact
  const interrupted=rivalAttacking(rival)
  const frozenUntil=frozen(rival,now)?rival.modeUntil:0
  state.grab={ caughtAt:now,impactAt,endAt:player.modeUntil,x:rival.x,y:rival.y,z:rival.z,struck:false,frozenUntil }
  state.thawLaunch=null
  player.yaw=direction(player,rival)
  rival.yaw=direction(rival,player)
  enter(rival,'held',now,impactAt-now)
  state.lastEvent=state.lastPlayerEvent={ ...event,type:'grabHold',interrupted }
}

function advanceGrab(state,duration) {
  const { grab,rival,player,now } = state
  if (!grab.struck && now>=grab.impactAt) {
    const { damage:baseDamage,downTime,level } = player.skill??skills.grab
    const damage=baseDamage+(player.attackBonus??0)
    rival.hp=Math.max(0,rival.hp-damage)
    if(now<grab.frozenUntil) enter(rival,'frozen',now,grab.frozenUntil-now)
    else putRivalDown(state,downTime)
    state.grab={ ...grab,struck:true }
    recordPlayerImpact(state,{ type:'grabImpact',action:'grab',at:now,x:rival.x,y:rival.y,z:rival.z,yaw:player.yaw,
      damage,distance:gap(player,rival),hits:1,level })
  } else if (grab.struck && rival.downFromHammer) {
    // Carry the downed rival away from the contact point during the hammer's follow-through.
    const travelTime=grab.endAt-grab.impactAt
    const remaining=clamp((grab.endAt-now)/travelTime,0,1)
    const before=clamp((grab.endAt-now+duration)/travelTime,0,1)
    const {knockback}=player.skill??skills.grab
    pushRival(state,knockback*(before**2-remaining**2),player.yaw)
  }
  if (now>=grab.endAt) state.grab=null
}

function putRivalDown(state,downTime,knockback=0) {
  const { player,rival,now }=state
  pushRival(state,knockback)
  rival.yaw=direction(rival,player)
  rival.fallBack=true
  enter(rival,'down',now,downTime)
}

function playerAttack(state) {
  const { player,rival,now } = state
  const action = player.mode
  const skill = player.skill??skills[action]
  const distance = gap(player,rival)
  if (action==='grab') {
    catchRival(state,distance)
    return
  }
  let reason
  if (isDowned(rival) && action!=='spike' && action!=='ultimate') {
    reason='down'
  } else if (action==='spike') {
    const target = { x:player.targetX,z:player.targetZ }
    if (gap(target,rival)>skill.radius) reason='range'
  } else if (action==='ultimate') {
    const height=rival.y-player.y
    if (distance>skill.range || height>skill.riseLimit || height< -skill.dropLimit) reason='range'
  } else {
    reason=frostArcMissReason(player,rival,skill)
  }
  player.pending=false
  const combo = action==='burst' && (canCombo(rival,now) ||
    (player.comboArmedInFreeze && (now===rival.modeUntil && rival.mode==='frozen' ||
      now-(rival.lastThawedAt??-Infinity)<=skill.thawComboGrace)))
  const result = { action,at:now,x:rival.x,y:rival.y,z:rival.z,distance,comboExpired:player.comboArmed && !combo }
  if(skill.cancelDry) result.cancelDry=true
  if(action==='ultimate') result.origin={x:player.x,y:player.y,z:player.z}
  if(reason) {
    state.lastEvent=state.lastPlayerEvent={ ...result,type:'miss',reason }
    return
  }
  const attacking=rivalAttacking(rival)
  if(action==='burst') {
    const close=distance<=skill.closeRange
    const hits=close?3:distance<=skill.middleRange?2:1
    if(combo) state.comboCount++
    if(close) state.closeCount++
    state.burst={ distance,comboExpired:result.comboExpired,hits,hitIndex:1,combo,close,interrupted:attacking,nextAt:now }
    applyBurstPacket(state)
    return
  }
  const freezing=action==='freeze' || action==='ultimate'
  const locked=frozen(rival,now)
  const damage=skill.damage+(player.attackBonus??0)
  rival.hp=Math.max(0,rival.hp-damage)
  const armored=!freezing && markCutOffArmor(state)
  let type='hit'
  if(freezing) {
    freezeRival(state,action,skill.freezeTime)
    type='frozen'
  } else if(!locked && !armored) {
    if(skill.cancelDry) {
      // Catch an airborne rival without replacing the original arc or landing clock.
      if(rival.mode!=='launch'){
        enter(rival,'hurt',now,skill.stagger)
        type='stagger'
      }
    } else if(action==='spike' || action==='light') {
      launchRival(state,action,skill.knockback)
      type='launch'
    } else if(action==='slideCut') {
      putRivalDown(state,skill.downTime,skill.knockback)
      type='down'
    }
  }
  recordPlayerImpact(state,{ ...result,type,damage,hits:1,combo:false,close:false,
    interrupted:attacking && type!=='hit',...(armored?{armored}:{}) })
}

function hurtPlayer(state,damage,reaction,stun,hang=false) {
  const { rival,player,now }=state
  player.hp=Math.max(0,player.hp-damage)
  player.hitsTaken=(player.hitsTaken??0)+1
  player.reactionYaw=gap(player,rival)>.001?direction(player,rival):rival.yaw+Math.PI
  if(player.hp && reaction==='stagger' && player.mode==='launch' && player.launchInPlace) {
    // Air hits preserve the ground position. Reaper can briefly hold the vertical arc for the next link.
    player.airStaggerUntil=now+stun
    if(hang) {
      if(player.reaction==='launch') player.launchEndsDown=true
      const heldUntil=Math.max(now,player.airHangUntil)
      const extra=clamp(now+reaper.airHang-heldUntil,0,reaper.airHangLimit-player.airHangAdded)
      player.airHangUntil=heldUntil+extra
      player.airHangAdded+=extra
      player.modeUntil+=extra
    }
    return reaction
  }
  if(player.hp || player.mode!=='launch') player.launchEndsDown=false
  player.reaction=player.hp?reaction:'ko'
  if(player.hp) enter(player,'hurt',now,stun)
  return player.reaction
}

function getRivalDamage(rival,baseDamage) {
  return isFrostJactonEnraged(rival)?Math.round(baseDamage*jactonEnrage.damageMultiplier):baseDamage
}

function inJactonArea(state,reach,halfWidth,verticalReach,{hitsDowned=false}={}) {
  const { rival,player }=state
  if(state.grab || !player.hp || (!hitsDowned && isDowned(player)) ||
    Math.abs(player.y-rival.y)>verticalReach) return false
  const dx=player.x-rival.x, dz=player.z-rival.z
  const forward=dx*Math.sin(rival.yaw)-dz*Math.cos(rival.yaw)
  const side=dx*Math.cos(rival.yaw)+dz*Math.sin(rival.yaw)
  return forward>=-1e-7 && forward<=reach+1e-7 && Math.abs(side)<=halfWidth+1e-7
}

function recordJactonImpact(state,event) {
  const impacts=state.jactonImpacts??=[]
  impacts.push(event)
}

function jactonEvent(state,action,stage,strike,damage=0,reaction,details) {
  const { rival,player,now }=state
  const hit=Boolean(damage || details?.caught)
  const mark=hit?player:rival
  const event={
    type:hit?'rivalHit':'rivalMiss', action, stage, strike, at:now, damage, reaction,
    x:mark.x, y:mark.y, z:mark.z, yaw:rival.yaw, ...details,
  }
  if(stage==='slam') event.origin={x:rival.x,y:rival.groundY,z:rival.z}
  state.lastEvent=state.lastRivalEvent=event
  if(damage>0) recordJactonImpact(state,event)
}

const jactonSoloReaper = ['reaper']

function jactonSequence(state) {
  if(state.drill==='reaper') return jactonSoloReaper
  if(jactonDrills.has(state.drill)) return jactonPatterns[state.jactonPattern]
}

export const jactonPatternLength=state=>jactonSequence(state)?.length??0

function canClimbToPlayer(state) {
  return state.player.groundY>state.rival.groundY && (state.publicDuel || jactonSequence(state)?.includes('paradox'))
}

function rivalEngageRange(state) {
  const opening=jactonSequence(state)?.[0]
  if((state.drill==='paradox'||state.reaperOnly) && state.jactonPattern==='stationaryReaper') return reaper.stationaryEngageRange
  if(canClimbToPlayer(state)) return paradox.engageRange
  return jactonSkillRules[opening]?.engageRange??rivalRules.engageRange
}

function paradoxClimbLanding(state) {
  const {rival,player}=state
  if(!canClimbToPlayer(state)) return null
  const distance=gap(rival,player)
  const offset=paradox.engageRange
  const preferred=distance>.001
    ? [(rival.x-player.x)*offset/distance,(rival.z-player.z)*offset/distance]
    : [0,0]
  const inset=.12*gridSize
  const halfWidth=platform.width/2-inset, halfDepth=platform.depth/2-inset
  let landing=null, best=Infinity
  for(const [dx,dz] of [preferred,[-offset,0],[offset,0],[0,-offset],[0,offset]]) {
    const x=clamp(player.x+dx,platform.x-halfWidth,platform.x+halfWidth)
    const z=clamp(player.z+dz,platform.z-halfDepth,platform.z+halfDepth)
    const point={x,y:platform.height,z}
    const separation=gap(point,player)
    const travel=gap(point,rival)
    if(separation<minGap || separation>paradox.slamReach || travel>paradox.climbReach) continue
    if(travel<best) {
      landing=point
      best=travel
    }
  }
  return landing
}

function jactonReadyAt(state,step) {
  const sequence=jactonSequence(state)
  const action=sequence[step]
  const readyAt=state.jactonCooldowns[action]
  if(action!=='paradox' || sequence[step+1]!=='reaper') return readyAt
  // Pace a queued slam to leave time for the next Reaper to connect before touchdown.
  const airborneWindow=paradox.impact+paradox.launchTime-reaper.impact-jactonAirLinkMargin
  return Math.max(readyAt,state.jactonCooldowns.reaper-airborneWindow)
}

function nextJactonCooldown(state) {
  if(state.rival.mode!=='chase' || !state.rival.hp) return Infinity
  if(state.publicDuel) {
    const {reaper,paradox,memento}=state.jactonCooldowns
    return Math.min(...[reaper,paradox,memento].filter(deadline=>deadline>state.now))
  }
  if(!jactonSequence(state)) return Infinity
  const opening=jactonReadyAt(state,0)
  const climb=canClimbToPlayer(state)?state.jactonCooldowns.paradox:Infinity
  return Math.min(opening>state.now?opening:Infinity,climb>state.now?climb:Infinity)
}

function aimJactonAttack(state,action,climb) {
  const {rival,player}=state
  rival.paradoxLanding=action==='paradox'
    ? climb??paradoxClimbLanding(state)??{x:rival.x,y:rival.groundY,z:rival.z}
    : null
  rival.yaw=direction(rival.paradoxLanding??rival,player)
  rival.targetX=player.x
  rival.targetZ=player.z
}

function castJactonAttack(state,action) {
  const {rival,now}=state
  const rules=jactonSkillRules[action]
  state.jactonCooldowns={...state.jactonCooldowns,[action]:now+rules.cooldown}
  enter(rival,action==='memento'?'mementoReach':`${action}Windup`,now,rules.windup)
}

function beginJactonAttack(state,step=0,climb=null) {
  const {rival}=state
  const action=step===null?'paradox':jactonSequence(state)[step]
  aimJactonAttack(state,action,climb)
  rival.reaperStationary=action==='reaper' && (step>0 || state.jactonPattern==='stationaryReaper' ||
    (state.reaperOnly===true && gap(rival,state.player)<=reaper.stationaryEngageRange+1e-7))
  rival.jactonStep=step
  castJactonAttack(state,action)
}

function publicJactonTellTime(state,action,after) {
  if(!after) return publicJacton.tell[action]
  const {player,now,jactonCooldowns}=state
  // Telegraph the stationary finisher while its cooldown expires; the cast still waits for it.
  if(action==='reaper' && after==='paradox' && player.mode==='launch' && player.launchInPlace)
    return Math.max(publicJacton.linkTell,jactonCooldowns.reaper-now)
  // Keep the original narrow airborne catch after stationary Reaper.
  return action==='memento' && player.mode==='launch'?jactonLinkGap:publicJacton.linkTell
}

function publicJactonAction(state,after,climb) {
  const {rival,player,now}=state
  if(state.grab || !player.hp || rival.y>rival.groundY+.001) return null
  const cooldowns=state.jactonCooldowns
  if(climb) return cooldowns.paradox<=now && (!after || after==='memento' || after==='reaper')?'paradox':null
  if(player.groundY!==rival.groundY || !publicFloorPathClear(rival,player)) return null

  const distance=gap(rival,player)
  const downed=isDowned(player)
  const airborne=player.mode==='launch'
  const close=distance<=memento.engageRange+.001
  const canUse={
    reaper:!downed && distance<=(after?reaper.thrustReach+1e-7:reaper.engageRange+.001),
    paradox:distance<=paradox.engageRange+.001,
    memento:!downed && close,
  }
  const heightLimits={reaper:reaper.verticalReach,paradox:paradox.slamHeight,memento:memento.reachHeight}
  const order=after?publicJactonLinks[after]:airborne || rival.jactonLastAction==='paradox' || player.mode==='landing'
    ? ['memento','paradox','reaper'] : ['paradox','reaper','memento']
  return order.find(action=>{
    if(!canUse[action]) return false
    const tell=publicJactonTellTime(state,action,after)
    const airFinisher=after==='paradox' && action==='reaper' && airborne && player.launchInPlace
    if(!airFinisher && cooldowns[action]>now) return false
    const {impact,windup}=jactonSkillRules[action]
    const timeToHit=tell+(impact??windup)
    if(airborne && now+timeToHit>=player.modeUntil) return false
    // A linked strike meets the observed airborne arc after a short tell and the existing windup.
    const fallTime=airborne?Math.max(0,timeToHit-Math.max(0,player.airHangUntil-now)):0
    const height=player.y+(player.velocityY-gravity*fallTime/2)*fallTime
    return Math.abs(height-rival.y)<=heightLimits[action]
  })
}

function beginPublicJactonTell(state,after=null) {
  const {rival,player,now}=state
  const climb=paradoxClimbLanding(state)
  const action=publicJactonAction(state,after,climb)
  if(!action) return false
  // A third-skill Paradox can spend exactly one additional slot on its airborne finisher.
  if(after && rival.jactonChainLength>=publicJacton.maxChain &&
    !(rival.jactonChainLength===publicJacton.maxChain && after==='paradox' && action==='reaper' &&
      player.mode==='launch' && player.launchInPlace)) return false

  aimJactonAttack(state,action,climb)
  rival.reaperStationary=action==='reaper' && (after!==null || gap(rival,player)<=reaper.stationaryEngageRange)
  rival.jactonIntent=action
  rival.jactonChainLength=after?rival.jactonChainLength+1:1
  enter(rival,'jactonTell',now,publicJactonTellTime(state,action,after))
  return true
}

function finishJactonAttack(state,action,hit) {
  const { rival,now }=state
  if(state.publicDuel) {
    const airborneSlam=action==='paradox' && state.player.mode==='launch' && state.player.launchInPlace
    const connected=hit && state.lastRivalEvent?.action===action && (state.lastRivalEvent.type==='rivalHit'||airborneSlam)
    if(connected && beginPublicJactonTell(state,action)) return
    const recovery=connected
      ? (isFrostJactonEnraged(rival)?publicJacton.enragedRecover:publicJacton.recover) : publicJacton.missRecover
    enter(rival,'recover',now,recovery)
    return
  }
  const link=hit && rival.jactonStep!==null && Boolean(jactonSequence(state)?.[rival.jactonStep+1])
  if(link) {
    rival.jactonLinkAt=now+jactonLinkGap
    const due=Math.max(rival.jactonLinkAt,jactonReadyAt(state,rival.jactonStep+1))
    enter(rival,'recover',now,due-now,true)
  } else enter(rival,'recover',now,jactonSkillRules[action].recover)
}

function nextJactonImpact(rival) {
  if(rival.hp<=0) return Infinity
  if(rival.mode==='mementoSlam' && rival.pending) return rival.modeSince+memento.slamHitOffset
  const rules=rival.mode==='reaperSlash'?reaper:rival.mode==='paradoxSlash'?paradox:null
  return rules && rival.jactonStrikes<rules.slashCount
    ? rival.modeSince+rival.jactonStrikes*rules.slashInterval+rules.slashHitOffset : Infinity
}

function beginJactonCuts(state,action) {
  const {rival,now}=state
  const {duration,impact}=jactonSkillRules[action]
  rival.jactonStrikes=0
  enter(rival,`${action}Slash`,now,duration-impact)
}

function advanceJactonCuts(state,action) {
  const {rival,now}=state
  const rules=jactonSkillRules[action]
  if(now>=nextJactonImpact(rival)) {
    const strike=++rival.jactonStrikes
    if(inJactonArea(state,rules.slashReach,rules.slashHalfWidth,rules.verticalReach)) {
      const damage=getRivalDamage(rival,rules.slashDamage[strike-1])
      const reaction=hurtPlayer(state,damage,'stagger',rules.stagger,action==='reaper')
      jactonEvent(state,action,'slash',strike,damage,reaction)
    } else jactonEvent(state,action,'slash',strike)
  }
  if(now>=rival.modeUntil) finishJactonAttack(state,action,true)
}

function cutOffReactionAt(state) {
  const {rival,player,now,lastRivalEvent}=state
  if(!rival.hp || !player.hp || !player.pending)return Infinity
  if(state.publicDuel) {
    const pursuing=rival.mode==='chase'
    if(!pursuing) {
      const missed=rival.mode==='reaperMiss'||rival.mode==='paradoxMiss'||rival.mode==='mementoMiss'||
        (rival.mode==='recover'&&!rival.pending)
      if(!missed||lastRivalEvent?.type!=='rivalMiss'||lastRivalEvent.stage==='slash'||
        now>=lastRivalEvent.at+publicJacton.missDodgeWindow)return Infinity
    }
    const observedAt=Math.max(player.modeSince,pursuing?rival.modeSince:lastRivalEvent.at)
    return Math.max(observedAt+publicJacton.reactionDelay,state.jactonCooldowns.cutOff)
  }
  if((rival.mode!=='reaperMiss' && (rival.mode!=='recover' || rival.pending)) ||
    lastRivalEvent?.type!=='rivalMiss' || lastRivalEvent.action!=='reaper' ||
    lastRivalEvent.stage!=='thrust' || now>=lastRivalEvent.at+cutOff.responseWindow) return Infinity
  const hitAt=player.modeSince+(player.skill??skills[player.mode]).windup
  const reactAt=Math.max(hitAt-cutOff.reactionLead,state.jactonCooldowns.cutOff??0)
  return now<hitAt && reactAt<hitAt?reactAt:Infinity
}

function isCutOffThreat(player,rival,publicDuel) {
  const { mode,skill }=player
  const distance=gap(player,rival)
  const height=rival.y-player.y
  if(mode==='spike') return publicDuel?distance<=skill.range+skill.radius && inArc(player,rival,.50,distance)
    :gap({x:player.targetX,z:player.targetZ},rival)<=skill.radius
  if(mode==='ultimate') return distance<=skill.range && height<=skill.riseLimit && height>=-skill.dropLimit
  if(mode==='grab') return distance<=skill.range && Math.abs(height)<=skill.height && inArc(player,rival,skill.halfAngle,distance)
  // The blade still advances after its windup begins, so allow the remaining lunge.
  if(mode==='light') return !frostArcMissReason(player,rival,{...skill,range:skill.range+skill.advanceDistance})
  return !frostArcMissReason(player,rival,skill)
}

function tryCutOff(state,reactAt,practice) {
  const { rival,player,now }=state
  if(now<reactAt || rival.y>rival.groundY+.001 || !isCutOffThreat(player,rival,state.publicDuel)) return
  const yaw=direction(rival,player)
  const x=-Math.sin(yaw), z=Math.cos(yaw)
  const distance=Math.min(cutOff.distance,wallClearance(rival,x,z,rivalRules.radius),floorClearance(rival,x,z))
  if(state.publicDuel && distance<.45*gridSize) return
  practice?.onCutOff?.(state)
  rival.yaw=yaw
  rival.cutOffPath={x:x*distance,z:z*distance}
  rival.cutOffArmorHit=null
  state.jactonCooldowns={...state.jactonCooldowns,cutOff:now+cutOff.cooldown}
  enter(rival,'cutOff',now,cutOff.duration)
  state.lastEvent=state.lastRivalEvent={type:'rivalDodge',action:'cutOff',stage:'backstep',at:now,x:rival.x,y:rival.y,z:rival.z}
}

function reaperAction(state,practice) {
  const { rival,now }=state
  if(now<rival.modeUntil) return
  if(rival.mode==='reaperWindup') {
    enter(rival,'reaperThrust',now,reaper.thrustDuration)
    return
  }
  if(inJactonArea(state,reaper.thrustReach,reaper.thrustHalfWidth,reaper.verticalReach)) {
    const damage=getRivalDamage(rival,reaper.thrustDamage)
    const reaction=hurtPlayer(state,damage,'stagger',reaper.stagger,true)
    jactonEvent(state,'reaper','thrust',0,damage,reaction)
    beginJactonCuts(state,'reaper')
  } else {
    jactonEvent(state,'reaper','thrust',0)
    enter(rival,'reaperMiss',now,reaper.duration-reaper.impact)
    tryCutOff(state,cutOffReactionAt(state),practice)
  }
}

function paradoxAction(state,practice) {
  const {rival,player,now}=state
  if(now<rival.modeUntil) return
  if(rival.mode==='paradoxWindup') {
    rival.paradoxTakeoff={x:rival.x,y:rival.y,z:rival.z}
    enter(rival,'paradoxLeap',now,paradox.leapDuration)
    return
  }
  if(inJactonArea(state,paradox.slamReach,paradox.slamHalfWidth,paradox.slamHeight,{hitsDowned:true})) {
    practice?.onParadoxSlam?.(state)
    const damage=getRivalDamage(rival,paradox.slamDamage)
    const reaction=hurtPlayer(state,damage,'launch',0)
    if(player.hp) launchPlayer(player,now,{inPlace:true,endsDown:true})
    jactonEvent(state,'paradox','slam',0,damage,reaction)
    beginJactonCuts(state,'paradox')
  } else {
    jactonEvent(state,'paradox','slam',0)
    enter(rival,'paradoxMiss',now,paradox.duration-paradox.impact)
  }
}

function mementoAction(state,practice) {
  const {rival,player,now}=state
  if(rival.mode==='mementoSlam' && rival.pending && now>=nextJactonImpact(rival)) {
    rival.pending=false
    const damage=getRivalDamage(rival,memento.damage)
    player.hp=Math.max(0,player.hp-damage)
    player.hitsTaken=(player.hitsTaken??0)+1
    player.y=player.groundY
    player.velocityY=0
    player.reaction=player.hp?'down':'ko'
    enter(player,'down',now,memento.downTime)
    practice?.onMementoSlam?.(state)
    jactonEvent(state,'memento','slam',0,damage,player.reaction,{grabbedAirborne:rival.grabbedAirborne})
  }
  if(now<rival.modeUntil) return

  if(rival.mode==='mementoReach') {
    const distance=gap(rival,player)
    const caught=!state.grab && player.hp>0 && !isDowned(player) &&
      Math.abs(player.y-rival.y)<=memento.reachHeight && distance<=memento.range && inArc(rival,player,memento.halfAngle,distance)
    if(!caught) {
      jactonEvent(state,'memento','catch',0)
      enter(rival,'mementoMiss',now,memento.duration-memento.windup)
      return
    }
    practice?.onMementoCatch?.(state)
    rival.grabbedAirborne=player.y>player.groundY+.001
    rival.mementoCatchHeight=player.y-player.groundY
    jactonEvent(state,'memento','catch',0,0,'held',{caught:true,grabbedAirborne:rival.grabbedAirborne})
    player.reactionYaw=direction(player,rival)
    player.velocityY=0
    player.drop=null
    player.launchInPlace=false
    player.launchEndsDown=false
    player.launchFromY=null
    player.launchApexAt=null
    enter(player,'mementoHeld',now)
    enter(rival,'mementoCarry',now,memento.carryDuration)
  } else if(rival.mode==='mementoCarry') enter(rival,'mementoSlam',now,memento.slamDuration,true)
  else finishJactonAttack(state,'memento',rival.mode==='mementoSlam')
}

function rivalAction(state,practice) {
  const { rival,player,now } = state
  if(rival.mode==='jactonTell') {
    if(now>=rival.modeUntil) {
      rival.jactonLastAction=rival.jactonIntent
      castJactonAttack(state,rival.jactonIntent)
    }
    return
  }
  if(rival.mode==='cutOff') {
    if(now>=rival.modeUntil) enter(rival,'recover',now,state.publicDuel?publicJacton.cutOffRecover:jactonLinkGap)
    return
  }
  if(rival.mode==='reaperSlash') return advanceJactonCuts(state,'reaper')
  if(rival.mode==='paradoxSlash') return advanceJactonCuts(state,'paradox')
  if(rival.mode==='reaperWindup' || rival.mode==='reaperThrust') return reaperAction(state,practice)
  if(rival.mode==='paradoxWindup' || rival.mode==='paradoxLeap') return paradoxAction(state,practice)
  if(rival.mode==='mementoReach' || rival.mode==='mementoCarry' || rival.mode==='mementoSlam' || rival.mode==='mementoMiss') return mementoAction(state,practice)
  if(rival.mode==='reaperMiss' || rival.mode==='paradoxMiss') {
    if(now>=rival.modeUntil) finishJactonAttack(state,rival.mode==='reaperMiss'?'reaper':'paradox',false)
    return
  }
  const distance = gap(rival,player)
  const launchPractice = state.drill==='launch'
  const canCharge = !launchPractice ||
    (!['hurt','launch','down'].includes(player.mode) && Math.abs(player.y-rival.y)<1.35)
  if(canCharge && !isDowned(player) && !state.grab && rival.mode==='charge' && rival.pending &&
    distance<=rivalRules.hitRange && inArc(rival,player,1.0,distance)) {
    rival.pending=false
    const down=((player.hitsTaken??0)+1)%rivalRules.knockdownEvery===0
    const damage=getRivalDamage(rival,rivalRules.damage)
    const reaction=hurtPlayer(state,damage,launchPractice?'launch':down?'down':'knockback',
      launchPractice?playerRules.launchHitStun:playerRules.hitStun)
    state.lastEvent={ type:'rivalHit',action:'charge',reaction,at:now,x:player.x,y:player.y,z:player.z,damage }
    if(rival.kind==='jacton') recordJactonImpact(state,state.lastEvent)
  }
  if(now>=rival.modeUntil) {
    if(rival.mode==='frozen') rival.lastThawedAt=now
    if(rival.mode==='tell') enter(rival,'charge',now,rivalRules.charge,true)
    else if(rival.mode==='charge') {
      if(rival.pending) state.lastEvent={ type:'rivalMiss',action:'charge',at:now,x:rival.x,z:rival.z }
      enter(rival,'recover',now,rivalRules.recover)
    } else if(rival.mode==='launch') enter(rival,'down',now,skills[rival.launchAction]?.downTime??FROST_RULES.downTime)
    else if(rival.mode==='frozen' && state.thawLaunch) {
      const {travel,angle}=state.thawLaunch
      state.thawLaunch=null
      launchRival(state,'burst',travel,angle)
      state.lastEvent={ type:'launch',action:'burst',at:now,x:rival.x,y:rival.y,z:rival.z }
    } else if(rival.mode==='frozen' && (rival.freezeRecovery || rival.y>rival.groundY)) {
      enter(rival,'down',now,rival.freezeRecovery || FROST_RULES.downTime)
    } else if(rival.mode==='recover' && rival.pending) return beginJactonAttack(state,rival.jactonStep+1)
    else enter(rival,state.passiveRival?'idle':'chase',now)
  }
  if(!canCharge || rival.mode!=='chase') return
  if(state.publicDuel) {
    beginPublicJactonTell(state)
    return
  }
  const sequence=jactonSequence(state)
  if(sequence) {
    if(now>=state.jactonCooldowns.paradox) {
      const climb=paradoxClimbLanding(state)
      if(climb) {
        if(sequence[0]!=='paradox') return beginJactonAttack(state,null,climb)
        if(now>=jactonReadyAt(state,0)) return beginJactonAttack(state,0,climb)
      }
    }
    if(!canClimbToPlayer(state) && distance<=rivalEngageRange(state)+.001 && now>=jactonReadyAt(state,0)) beginJactonAttack(state)
  } else if(distance<=rivalEngageRange(state)+.001) {
    rival.yaw=direction(rival,player)
    rival.targetX=player.x
    rival.targetZ=player.z
    enter(rival,'tell',now,rivalRules.tell+(state.drill==='approach'?45:0))
  }
}

function endRound(state) {
  const victory = state.rival.hp===0 ? 100 : 0
  const combo = victory && state.comboCount ? 20 : 0
  const close = victory && state.closeCount ? 20 : 0
  enter(victory?state.rival:state.player,'ko',state.now)
  state.phase=victory?'win':'loss'
  state.result={ points:victory+combo+close,victory,combo,close }
}

function timeToFloor(y,velocityY,floor) {
  const elevation = Math.max(0,y-floor)
  return (velocityY+Math.sqrt(velocityY**2+2*gravity*elevation))/gravity
}

function launchPlayer(player,now,{inPlace=false,endsDown=false}={}) {
  const duration=inPlace?paradox.launchTime:playerRules.launchTime
  const velocityY=gravity*duration/2
  enter(player,'launch',now,timeToFloor(player.y,velocityY,player.groundY))
  player.launchInPlace=inPlace
  player.launchEndsDown=endsDown
  player.airStaggerUntil=0
  player.airHangUntil=now
  player.airHangAdded=0
  player.launchFromY=player.y
  player.launchApexAt=now+velocityY/gravity
  player.velocityY=velocityY
  player.drop=null
}

function recoverPlayer(player,now) {
  if(player.mode==='hurt' && player.reaction==='launch') launchPlayer(player,now)
  else if(player.mode==='hurt' && player.reaction!=='stagger') enter(player,'knockback',now,playerRules.knockbackTime)
  else if(player.mode==='launch') {
    player.y=player.groundY
    player.velocityY=0
    player.launchApexAt=null
    if(player.launchInPlace) {
      player.launchInPlace=false
      player.launchFromY=null
      if(player.launchEndsDown) {
        player.airStaggerUntil=0
        player.reaction='down'
        enter(player,'down',now,paradox.comboDownTime)
        return
      }
      player.reaction=null
      player.reactionYaw=null
      const duration=Math.max(paradox.landingTime,player.airStaggerUntil-now)
      player.airStaggerUntil=0
      enter(player,'landing',now,duration)
    } else enter(player,'down',now,playerRules.downTime)
  } else if(player.mode==='knockback' && player.reaction==='down') enter(player,'down',now,playerRules.downTime)
  else {
    enter(player,'ready',now)
    player.launchEndsDown=false
    if(player.reaction==='launch') player.launchFromY=null
    if(player.reaction) {
      player.reaction=null
      player.reactionYaw=null
    }
  }
}

function advancePlayerLaunch(state,duration) {
  const {player,rival,now}=state
  const fromFloor=player.groundY
  if(player.launchInPlace) duration=Math.max(0,now+duration-Math.max(now,player.airHangUntil))
  const height=player.y+(player.velocityY-gravity*duration/2)*duration
  player.velocityY-=gravity*duration
  if(player.launchInPlace) {
    player.y=Math.max(fromFloor,height)
    return
  }
  // Decelerate horizontally without forcing the same landing time from raised terrain.
  const remaining=1-clamp((now-player.modeSince)/playerRules.launchTime,0,1)
  const after=Math.max(0,remaining-duration/playerRules.launchTime)
  const travel=playerRules.launchDistance*(remaining**2-after**2)
  player.y=Math.max(fromFloor,height)
  if(travel>0) move(player,rival,-Math.sin(player.reactionYaw)*travel,Math.cos(player.reactionYaw)*travel,playerRules.radius,false)
  player.y=Math.max(player.groundY,height)
  if(player.groundY!==fromFloor) player.modeUntil=now+duration+timeToFloor(player.y,player.velocityY,player.groundY)
}

function advanceLaunch(state,duration,guided) {
  const { rival,player,now } = state
  const skill=skills[rival.launchAction]??skills.burst
  const target={ x:rival.targetX,z:rival.targetZ }
  const remaining=gap(rival,target)
  const progress=(now-rival.modeSince)/skill.launchTime
  const end=clamp((now+duration-rival.modeSince)/skill.launchTime,0,1)
  const travel=Math.min(remaining,rival.launchDistance*((1-progress)**2-(1-end)**2))
  const blend=Math.sin(Math.PI*end)
  rival.y=Math.max(rival.groundY,lerp(rival.launchFromY,rival.launchLandY,end)+blend*skill.launchHeight)
  const obstacle=guided && rival.launchAction==='slide'?null:player
  if(travel>0) move(rival,obstacle,(target.x-rival.x)*travel/remaining,(target.z-rival.z)*travel/remaining,rivalRules.radius,false)
}

function advanceFall(actor,duration) {
  if(actor.y<=actor.groundY) {
    actor.y=actor.groundY
    actor.velocityY=0
    return
  }
  actor.y=Math.max(actor.groundY,actor.y+(actor.velocityY-gravity*duration/2)*duration)
  actor.velocityY=actor.y>actor.groundY?actor.velocityY-gravity*duration:0
}

function advancePlayerFall(player,now,duration,guided) {
  if (!guided) {
    if (!player.drop && player.y>player.groundY) {
      player.drop={ at:now,defrost:player.mode==='defrost' }
    }
    advanceFall(player,duration)
  }
  if (!player.drop || player.y>player.groundY) return
  const assisted=player.drop.defrost
  player.drop=null
  if (!assisted && player.mode==='ready') {
    const skill=hiddenSkills.landing
    enter(player,'landing',now+duration,skill.duration)
    player.skill=skill
  }
}

function slideContacts(point,rival) {
  return gap(point,rival)<=minGap && Math.abs(point.y-rival.y)<1.35
}

// At a wall or an explicitly aimed opponent, finish on the incoming
// side if the destination would overlap them. A free slide in open
// space continues through contact. Ice and feet use the same route.
function brakeAtSlideTarget(state,contact,launches) {
  const {player,rival,slidePath:route}=state
  const edge=bound-playerRules.radius
  if(!route.aimedAtRival && Math.max(Math.abs(route.targetX),Math.abs(route.targetZ))<edge-1e-7)return
  // A touch resolves at the end of a simulation step. Use its geometric
  // time and reserve one step of clearance independent of frame cadence.
  const remaining=(1-contact)*(route.endsAt-route.startsAt)
  const elapsed=clamp((remaining-maxStep)/skills.slide.launchTime,0,1)
  const drift=1-(1-elapsed)**2
  const landing=launches?{
    x:lerp(rival.x,rival.targetX,drift),z:lerp(rival.z,rival.targetZ,drift),
  }:rival
  if(Math.hypot(route.targetX-landing.x,route.targetZ-landing.z)>=minGap)return
  let stop=contact,high=1
  for(let i=0;i<32;i++) {
    const p=(stop+high)/2
    if(gap(sampleFrostSlide(route,p),landing)<minGap)high=p
    else stop=p
  }
  const end=sampleFrostSlide(route,stop)
  if(end.y!==route.landHeight)return
  const from=stop>0&&state.now<route.endsAt?contact/stop:1
  state.slidePath={...route,targetX:end.x,targetZ:end.z,brake:{route,stop,from,at:state.now}}
  state.slideProgress=from
  const point=sampleFrostSlide(state.slidePath,from)
  player.x=point.x
  player.y=point.y
  player.z=point.z
  player.groundY=frostFloorAt(point.x,point.z)
}

function advanceSlide(state,duration) {
  const { player,rival,slidePath:path,slideProgress }=state
  const start=path.brake?.at??path.startsAt
  const t=state.now+duration>=path.endsAt?1:clamp((state.now+duration-start)/(path.endsAt-start),0,1)
  const next=path.brake?lerp(path.brake.from,1,t):t
  if(state.slideStopped || next<=slideProgress) return null
  const point=sampleFrostSlide(path,next)
  let contact=null
  if(!state.slideHasHit && slideContacts(point,rival)) {
    // Resolve the first touch for knockback without stopping the player on the path.
    let lower=slideProgress, upper=next
    for(let i=0;i<26;i++) {
      const middle=(lower+upper)/2
      if(slideContacts(sampleFrostSlide(path,middle),rival)) upper=middle
      else lower=middle
    }
    const impact=sampleFrostSlide(path,upper)
    contact={ angle:direction(impact,rival),distance:gap(impact,rival),progress:upper }
  }
  state.slideProgress=next
  const {x,y,z}=point
  player.x=x
  player.y=y
  player.z=z
  player.groundY=frostFloorAt(x,z)
  player.velocityY=0
  return contact
}

function slideHit(state,{ angle,distance,progress }) {
  const { now,rival }=state
  const {damage,knockback}=skills.slide
  const locked=frozen(rival,now)
  const interrupted=!locked && (rival.mode==='tell' || rival.mode==='charge')
  rival.hp=Math.max(0,rival.hp-damage)
  const armored=markCutOffArmor(state)
  const launches=rival.hp>0 && !locked && !armored
  if(launches) launchRival(state,'slide',knockback,angle)
  if(!armored)brakeAtSlideTarget(state,progress,launches)
  state.slideHasHit=true
  recordPlayerImpact(state,{ type:launches?'launch':'hit',action:'slide',at:now,x:rival.x,y:rival.y,z:rival.z,
    distance,damage,hits:1,interrupted,...(armored?{armored}:{}) })
}

function lungePlayer(player,rival,travel,skill) {
  const x=Math.sin(player.yaw), z=-Math.cos(player.yaw)
  const dx=rival.x-player.x,dz=rival.z-player.z
  const along=dx*x+dz*z
  const clearance=minGap**2-(dx**2+dz**2-along**2)
  if(along>0 && clearance>0 && Math.abs(player.y-rival.y)<1.35) {
    travel=clamp(along-Math.sqrt(clearance)-1e-7,0,travel)
  }
  if(rival.hp>0 && !frostArcMissReason(player,rival,skill)) {
    // A close flank target inside the sweep should remain ahead of the blade as we advance.
    const side=Math.max(0,Math.abs(dz*x-dx*z)-skill.sideReach)
    travel=clamp(along-side/Math.tan(skill.halfAngle),0,travel)
  }
  if(travel>0) move(player,rival,x*travel,z*travel,playerRules.radius,false)
}

function advanceGrabFollowUp(player,rival,duration,skill) {
  if (rival.mode!=='launch' || !rival.grabFollowUp) return
  const distance=gap(player,rival)
  if (distance<=minGap || distance>skill.range+gridSize || Math.abs(player.y-rival.y)>skill.height ||
    !inArc(player,rival,skill.halfAngle,distance)) return
  // Use the reach animation to close the extra space from the knockback before the normal grab check.
  const fraction=Math.min(gridSize*duration/skill.windup,distance-minGap)/distance
  move(player,rival,(rival.x-player.x)*fraction,(rival.z-player.z)*fraction,playerRules.radius,false)
}

function wallClearance(actor,x,z,radius) {
  const limit=bound-radius
  const xClearance=Math.abs(x)>1e-7?(Math.sign(x)*limit-actor.x)/x:Infinity
  const zClearance=Math.abs(z)>1e-7?(Math.sign(z)*limit-actor.z)/z:Infinity
  return Math.max(0,Math.min(xClearance,zClearance))
}

function advanceReaperThrust(rival,player,duration) {
  const x=Math.sin(rival.yaw), z=-Math.cos(rival.yaw)
  const travel=Math.min(wallClearance(rival,x,z,rivalRules.radius),reaper.advanceDistance*duration/reaper.thrustDuration)
  if(travel) move(rival,player,x*travel,z*travel,rivalRules.radius,false)
}

export function advanceParadoxLeap(rival,now) {
  const from=rival.paradoxTakeoff
  const to=rival.paradoxLanding
  const progress=clamp((now-rival.modeSince)/paradox.leapDuration,0,1)
  // Cross the platform face only after the leap clears its top.
  const approach=clamp((progress-.34)/.54,0,1)
  const travel=approach**2*(3-2*approach)
  rival.x=lerp(from.x,to.x,travel)
  rival.z=lerp(from.z,to.z,travel)
  rival.groundY=frostFloorAt(rival.x,rival.z)
  const apex=Math.max(from.y,to.y)+paradox.leapHeight
  const edge=progress<.5?from.y:to.y
  rival.y=lerp(apex,edge,(2*progress-1)**2)
}

function advanceCutOff(rival,player,now,duration) {
  const before=clamp((now-rival.modeSince)/cutOff.backstep,0,1)
  const after=clamp((now+duration-rival.modeSince)/cutOff.backstep,0,1)
  // Most of the distance is covered in the push; slow down into the landing.
  const travel=(1-before)**2-(1-after)**2
  if(travel>0) move(rival,player,rival.cutOffPath.x*travel,rival.cutOffPath.z*travel,rivalRules.radius,false)
  rival.y=rival.groundY+4*cutOff.height*after*(1-after)
}

function platformInterval(position,heading,center,half) {
  const low=center-half,high=center+half
  if(Math.abs(heading)<1e-7) return position>=low&&position<=high?[-Infinity,Infinity]:[Infinity,-Infinity]
  const a=(low-position)/heading,b=(high-position)/heading
  return [Math.min(a,b),Math.max(a,b)]
}

function floorClearance(actor,x,z) {
  const [xEntry,xExit]=platformInterval(actor.x,x,platform.x,platform.width/2)
  const [zEntry,zExit]=platformInterval(actor.z,z,platform.z,platform.depth/2)
  const entry=Math.max(xEntry,zEntry),exit=Math.min(xExit,zExit)
  if(entry>exit || exit<0) return Infinity
  const edge=actor.groundY===platform.height?exit:entry
  return Math.max(0,edge-1e-7)
}

const publicRouteMargin=.3*gridSize
const publicRouteCorners=[-1,1].flatMap(x=>[-1,1].map(z=>({
  x:platform.x+x*(platform.width/2+publicRouteMargin),z:platform.z+z*(platform.depth/2+publicRouteMargin),
})))

function publicFloorPathClear(from,to) {
  const distance=gap(from,to)
  return from.groundY===platform.height || distance<=.001 ||
    floorClearance(from,(to.x-from.x)/distance,(to.z-from.z)/distance)+.001>=distance
}

function publicChaseTarget(rival,player) {
  if(publicFloorPathClear(rival,player)) return player
  if(player.groundY>rival.groundY) {
    // Get within reach of an edge while Paradox is on cooldown or the upper landing is too far away.
    const edgeX=platform.width/2+publicRouteMargin, edgeZ=platform.depth/2+publicRouteMargin
    const x=clamp(player.x,platform.x-edgeX,platform.x+edgeX)
    const z=clamp(player.z,platform.z-edgeZ,platform.z+edgeZ)
    const approaches=[{x:platform.x-edgeX,z},{x:platform.x+edgeX,z},{x,z:platform.z-edgeZ},{x,z:platform.z+edgeZ}]
    return approaches.filter(point=>publicFloorPathClear(rival,point)).sort((a,b)=>gap(rival,a)-gap(rival,b))[0]??rival
  }

  // A straight path blocked by the rectangle needs one corner or two adjacent ones.
  let waypoint=rival, best=Infinity
  for(const corner of publicRouteCorners) {
    const toCorner=gap(rival,corner)
    if(toCorner<.01 || !publicFloorPathClear(rival,corner)) continue
    const remaining=publicFloorPathClear(corner,player)?gap(corner,player):Math.min(...publicRouteCorners
      .filter(other=>other!==corner && publicFloorPathClear(corner,other) && publicFloorPathClear(other,player))
      .map(other=>gap(corner,other)+gap(other,player)))
    if(toCorner+remaining<best) {
      best=toCorner+remaining
      waypoint=corner
    }
  }
  return waypoint
}

function advancePublicJactonChase(state,duration) {
  const {rival,player,now}=state
  const target=publicChaseTarget(rival,player)
  const distance=gap(rival,target)
  if(distance<=.001) return
  rival.yaw=direction(rival,target)
  const standOff=target===player?minGap+.08:0
  const travel=Math.min(rivalRules.speed*duration,Math.max(0,distance-standOff))
  if(!travel)return
  // Face Louise while leading with alternating feet. Use the simulation
  // clock so the approaches and their replays follow the same path.
  const room=target===player && rival.groundY===player.groundY
    ?clamp((distance-paradox.engageRange)/(2*gridSize),0,1):0
  if(room>0){
    const side=.65*room*Math.sin((now+duration/2)*Math.PI/850)
    const heading=rival.yaw+side
    const x=Math.sin(heading),z=-Math.cos(heading)
    // Straighten before a wall or platform lip; don't cut a route corner.
    const clearance=Math.min(wallClearance(rival,x,z,rivalRules.radius),floorClearance(rival,x,z))
    if(clearance>.55*gridSize && move(rival,player,x*travel,z*travel,rivalRules.radius))return
  }
  moveForward(rival,player,travel,rivalRules.radius)
}

function advanceMementoHold(state,duration) {
  const {rival,player,now}=state
  if(rival.mode==='mementoCarry') {
    const x=Math.sin(rival.yaw), z=-Math.cos(rival.yaw)
    const travel=Math.min(memento.advanceDistance*duration/memento.carryDuration,
      wallClearance(rival,x,z,rivalRules.radius),wallClearance(player,x,z,playerRules.radius),
      floorClearance(rival,x,z),floorClearance(player,x,z))
    rival.x+=x*travel
    rival.z+=z*travel
    player.x+=x*travel
    player.z+=z*travel
    const lift=clamp((now+duration-rival.modeSince)/120,0,1)
    player.y=player.groundY+lerp(rival.mementoCatchHeight,memento.heldHeight,lift)
  } else {
    const drop=clamp((now+duration-rival.modeSince)/memento.slamHitOffset,0,1)
    player.y=player.groundY+memento.heldHeight*(1-drop**2)
  }
}

function releaseMementoHold(state) {
  const {rival,player,now}=state
  if(player.mode!=='mementoHeld' || (rival.hp && (rival.mode==='mementoCarry' || rival.mode==='mementoSlam'))) return
  const time=timeToFloor(player.y,0,player.groundY)
  enter(player,time>0?'launch':'ready',now,time>0?time:Infinity)
  if(time>0) {
    player.launchInPlace=true
    player.launchFromY=player.y
    player.launchApexAt=now
    player.airStaggerUntil=now
    player.airHangUntil=now
    player.airHangAdded=0
    player.velocityY=0
  }
}

function advance(state,duration,moveX,moveZ,yaw,practice) {
  const { player,rival } = state
  const skill=player.skill??skills[player.mode]
  let slideContact=null
  let guided=false
  const moving=player.mode==='ready' || player.mode==='defrost'
  if(moving || (player.mode==='ultimate' && player.airCast)) {
    if(moving) player.yaw=yaw
    if(moveX || moveZ) move(player,rival,moveX*playerRules.speed*duration,moveZ*playerRules.speed*duration,playerRules.radius)
  } else if(player.mode==='launch') {
    advancePlayerLaunch(state,duration)
  } else if(player.mode==='knockback') {
    const remaining=(player.modeUntil-state.now)/playerRules.knockbackTime
    const after=remaining-duration/playerRules.knockbackTime
    const distance=player.reaction==='down'?playerRules.downKnockbackDistance:playerRules.knockbackDistance
    const travel=distance*(remaining**2-after**2)
    move(player,rival,-Math.sin(player.reactionYaw)*travel,Math.cos(player.reactionYaw)*travel,playerRules.radius,false)
  } else if(player.mode==='slide') {
    const progress=state.slideProgress
    slideContact=advanceSlide(state,duration)
    guided=state.slideProgress>progress && !state.slideStopped
  } else if(player.mode==='light') {
    const {advanceStart,advanceDistance,windup}=skill
    const elapsed=state.now-player.modeSince
    const travelTime=Math.min(elapsed+duration,windup)-Math.max(elapsed,advanceStart)
    if(travelTime>0) lungePlayer(player,rival,advanceDistance*travelTime/(windup-advanceStart),skill)
  } else if(player.mode==='grab' && player.pending) {
    advanceGrabFollowUp(player,rival,duration,skill)
  }
  if(player.mode==='mementoHeld') advanceMementoHold(state,duration)
  else if(player.mode!=='launch') advancePlayerFall(player,state.now,duration,guided)
  // An optional practice target uses normal collision before hit resolution.
  if(practice?.moveTarget && state.passiveRival && rival.hp>0 && rival.mode==='idle')
    practice.moveTarget(state,duration,move)
  else if(state.publicDuel && rival.mode==='chase') {
    const {x,z,yaw}=rival
    advancePublicJactonChase(state,duration)
    practice?.trackChase?.(state,duration,x,z,yaw)
  }
  else if(rival.mode==='chase') {
    const x=rival.x,z=rival.z,heading=rival.yaw
    rival.yaw=direction(rival,player)
    const speed = rivalRules.speed*(state.drill==='approach'?.83:1)
    const travel = Math.min(speed*duration,Math.max(0,gap(rival,player)-rivalEngageRange(state)))
    moveForward(rival,player,travel,rivalRules.radius)
    practice?.trackChase?.(state,duration,x,z,heading)
  } else if(rival.mode==='charge') moveForward(rival,player,rivalRules.chargeRange*duration/rivalRules.charge,rivalRules.radius)
  else if(rival.hp>0 && rival.mode==='reaperThrust' && !rival.reaperStationary) advanceReaperThrust(rival,player,duration)
  if(rival.mode==='launch') advanceLaunch(state,duration,guided)
  else if(rival.mode==='paradoxLeap') advanceParadoxLeap(rival,state.now+duration)
  else if(rival.mode==='cutOff') advanceCutOff(rival,player,state.now,duration)
  else if(rival.mode!=='held' && rival.mode!=='frozen') advanceFall(rival,duration)
  state.now+=duration
  if(!state.publicDuel) tryCutOff(state,cutOffReactionAt(state),practice)
  // Keep the break at the frozen position even when a hit starts knockback on the same tick.
  if(rival.hp>0 && rival.mode==='frozen' && state.now>=rival.modeUntil) {
    rival.thawEffect={ at:rival.modeUntil,x:rival.x,y:rival.y,z:rival.z,down:rival.freezePose==='down' }
  }
  if(slideContact) slideHit(state,slideContact)
  if(state.burst && state.now>=state.burst.nextAt) applyBurstPacket(state)
  if(player.pending && state.now>=player.modeSince+skill.windup) playerAttack(state)
  if(state.grab) advanceGrab(state,duration)
  if(state.now>=player.modeUntil) {
    const followDry=player.mode==='light' && skill?.cancelDry && rival.hp>0 && player.hp>0
    const castYaw=player.yaw
    recoverPlayer(player,state.now)
    if(followDry && canStartFrostSkill(state,'freeze')){
      startSkill(state,'freeze')
      // Cast along the original aim, including when its far point is clamped at a wall.
      player.yaw=castYaw
    }
  }
  if(state.publicDuel) tryCutOff(state,cutOffReactionAt(state),practice)
  if(rival.hp>0) rivalAction(state,practice)
  releaseMementoHold(state)
  if(player.mode!=='burst') state.burst=null
  if(!player.hp || (!rival.hp && player.mode==='ready')) endRound(state)
}

/** Advance one round. A supplied action is a single press, and input movement is in world axes.
 * A new state reports only the player and Jacton impacts resolved during this step.
 */
export function stepFrost(state,deltaMs,input={},practice) {
  const {moveX=0,moveZ=0,yaw,action}=input
  if(state.phase!=='active' || !Number.isFinite(deltaMs) || deltaMs<0) return state
  const next = { ...state, playerImpacts:null, jactonImpacts:null,
    player:{ ...state.player }, rival:{ ...state.rival }, cooldowns:{ ...state.cooldowns } }
  releaseMementoHold(next)
  const x=clamp(finite(moveX),-1,1), z=clamp(finite(moveZ),-1,1)
  const magnitude=Math.max(1,Math.hypot(x,z))
  const facing = Number.isFinite(yaw)?yaw:next.player.yaw
  if(next.player.mode==='ready') next.player.yaw=facing
  startSkill(next,action,input)
  if(!next.publicDuel) tryCutOff(next,cutOffReactionAt(next),practice)
  const end=next.now+deltaMs
  while(next.now<end && next.phase==='active') {
    const actor = next.player
    const activeAt=actor.modeSince+(actor.skill?.windup??skills[actor.mode]?.windup??0)
    const grabImpact=next.grab && !next.grab.struck ? next.grab.impactAt : Infinity
    const slideEnd=actor.mode==='slide'?next.slidePath.endsAt:Infinity
    const rivalBoundary=next.rival.hp>0?next.rival.modeUntil:Infinity
    const reactionAt=cutOffReactionAt(next)
    const boundary = Math.min(end,next.now+maxStep,actor.modeUntil,rivalBoundary,next.burst?.nextAt??Infinity,grabImpact,
      nextJactonImpact(next.rival),nextJactonCooldown(next),
      activeAt>next.now?activeAt:Infinity,slideEnd>next.now?slideEnd:Infinity,reactionAt>next.now?reactionAt:Infinity)
    advance(next,boundary-next.now,x/magnitude,z/magnitude,facing,practice)
  }
  return next
}
