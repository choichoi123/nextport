import { FROST_RULES } from './playground-frost.mjs'

export const FROST_ILLUSTRATION = Object.freeze({
  url:'/images/playground/frost-training/louise-atlas.webp',
  tileWidth:320,
  tileHeight:352,
  columns:4,
  rows:6,
  footY:.125,
})

export const FROST_SKILL_ILLUSTRATION = Object.freeze({
  url:'/images/playground/frost-training/louise-skills.webp',
  tileWidth:320,
  tileHeight:352,
  columns:8,
  rows:6,
  footY:.125,
})

export const FROST_GRAB_ILLUSTRATION = Object.freeze({
  url:'/images/playground/frost-training/louise-grab.webp',
  tileWidth:320,
  tileHeight:352,
  columns:6,
  rows:1,
  footY:.125,
})

export const FROST_SKILL_TRANSITIONS = Object.freeze({
  ...FROST_SKILL_ILLUSTRATION,
  url:'/images/playground/frost-training/louise-skill-inbetweens.webp',
  columns:6,
})

export const FROST_GRAB_TRANSITIONS = Object.freeze({
  ...FROST_GRAB_ILLUSTRATION,
  url:'/images/playground/frost-training/louise-grab-inbetweens.webp',
})

export const FROST_DIRECTIONAL_RUN = Object.freeze({
  ...FROST_ILLUSTRATION,
  url:'/images/playground/frost-training/louise-directional-run.webp',
  rows:1,
})

export const FROST_DIRECTIONAL_SKILLS = Object.freeze({
  ...FROST_SKILL_ILLUSTRATION,
  url:'/images/playground/frost-training/louise-directional-skills.webp',
})

export const FROST_DIRECTIONAL_GRAB = Object.freeze({
  ...FROST_GRAB_ILLUSTRATION,
  url:'/images/playground/frost-training/louise-directional-grab.webp',
  rows:2,
})

export const FROST_DIRECTIONAL_SKILL_TRANSITIONS = Object.freeze({
  ...FROST_DIRECTIONAL_SKILLS,
  url:'/images/playground/frost-training/louise-directional-skill-inbetweens.webp',
  columns:6,
})

export const FROST_DIRECTIONAL_GRAB_TRANSITIONS = Object.freeze({
  ...FROST_DIRECTIONAL_GRAB,
  url:'/images/playground/frost-training/louise-directional-grab-inbetweens.webp',
})

export const FROST_DIRECTIONAL_BRAKE = Object.freeze({
  ...FROST_DIRECTIONAL_RUN,
  url:'/images/playground/frost-training/louise-directional-brake.webp',
  columns:2,
})

export const FROST_HIDDEN_ILLUSTRATION = Object.freeze({
  ...FROST_ILLUSTRATION,
  url:'/images/playground/frost-training/louise-defrost-landing.webp',
  columns:8,
  rows:2,
})

export const FROST_FRONT_VIEW = 2
export const FROST_FRONT_SKILLS = Object.freeze({
  ...FROST_ILLUSTRATION,
  url:'/images/playground/frost-training/louise-front-skills.webp',
})
export const FROST_FRONT_GRAB = Object.freeze({
  ...FROST_GRAB_ILLUSTRATION,
  url:'/images/playground/frost-training/louise-front-grab.webp',
  columns:3,
  rows:2,
})
export const FROST_FRONT_MOVEMENT = Object.freeze({
  ...FROST_DIRECTIONAL_RUN,
  url:'/images/playground/frost-training/louise-front-movement.webp',
  rows:2,
})
export const FROST_ANGULAR_HIDDEN = Object.freeze({
  ...FROST_HIDDEN_ILLUSTRATION,
  url:'/images/playground/frost-training/louise-angular-hidden.webp',
  columns:6,
  rows:3,
})

export const FROST_REACTION_ILLUSTRATION = Object.freeze({
  ...FROST_ILLUSTRATION,
  url:'/images/playground/frost-training/louise-reactions.webp',
  rows:4,
})

export const FROST_REACTION_RECOVERY_ILLUSTRATION = Object.freeze({
  ...FROST_REACTION_ILLUSTRATION,
  url:'/images/playground/frost-training/louise-down-recovery.webp',
  rows:1,
})

export const FROST_AIRBORNE_REACTION_ILLUSTRATION = Object.freeze({
  ...FROST_REACTION_ILLUSTRATION,
  url:'/images/playground/frost-training/louise-airborne-reaction.webp',
})

export const FROST_DIRECTIONAL_BRAKE_STEP_TIME = 60
export const FROST_DIRECTIONAL_BRAKE_DURATION = 124
export const FROST_DEFEAT_DISPLAY_DURATION = 650

const reactionColumns = {hurt:0,knockback:1,down:2,ko:3}
const reactionAngles = [0,-Math.PI/2,Math.PI/2,Math.PI]
const reactionMargin = 7*Math.PI/180
const defeatLandedAt = 390
const airContactPoseTime = 110

export function frostReactionIllustrationTile(mode,bearing,previousRow) {
  if(!Object.hasOwn(reactionColumns,mode)) return null
  const angle=Math.atan2(Math.sin(bearing),Math.cos(bearing))
  const side=Math.abs(angle)
  // The art rows face away, screen-left, screen-right, and toward the camera.
  const center=reactionAngles[previousRow]
  if(center!==undefined) {
    const offset=angle-center
    const turn=Math.abs(Math.atan2(Math.sin(offset),Math.cos(offset)))
    if(turn<Math.PI*.25+reactionMargin) return {column:reactionColumns[mode],row:previousRow,mirror:false}
  }
  const row=side<Math.PI*.25?0:side>=Math.PI*.75?3:angle<0?1:2
  return {column:reactionColumns[mode],row,mirror:false}
}

export function frostAirborneReactionTile(player,now,row) {
  const {mode,modeSince,modeUntil,launchApexAt,downFromLaunch}=player
  if(mode==='down'&&downFromLaunch&&now<modeSince+airContactPoseTime) return {column:3,row,mirror:false}
  if(mode!=='launch') return null
  const apex=Math.min(launchApexAt,modeUntil)
  const liftEnds=modeSince+(apex-modeSince)*.72
  const fallStarts=apex+(modeUntil-apex)*.18
  const column=now<liftEnds?0:now<fallStarts?1:2
  return {column,row,mirror:false}
}

export function frostDefeatPose(elapsed,reducedMotion) {
  if(reducedMotion||elapsed>=defeatLandedAt) return 'ko'
  if(elapsed>=220) return 'down'
  if(elapsed>=65) return 'knockback'
  return 'hurt'
}

export function frostDefeatElevation(player,elapsed=FROST_DEFEAT_DISPLAY_DURATION,reducedMotion=false) {
  const elevation=player.y??0
  if(player.mode!=='ko'||player.groundY==null||elevation<=player.groundY) return elevation
  const progress=reducedMotion?1:Math.max(0,Math.min(1,elapsed/defeatLandedAt))
  return elevation-(elevation-player.groundY)*progress**2
}

const walk=[1,2,3,2]
const stride=2*Math.PI/.016/walk.length
const {skills}=FROST_RULES
const skillRows={light:0,burst:1,freeze:2,spike:3,slide:4,ultimate:5}
const transitionOffset=6
const {windup:slideStart,travel:slideTravel,duration:slideDuration}=skills.slide
export const FROST_SLIDE_SETTLE_TIME=slideStart+slideTravel*.82
const skillKeyframeBuilders={
  light:({windup,duration})=>[[0,0],[windup*.30,1],[windup*.75,2],[windup,3],
    [windup+(duration-windup)*.45,2],[windup+(duration-windup)*.75,1],
    [windup+(duration-windup)*.94,0],[duration,null]],
  freeze:({windup,spread,duration})=>{
    const opening=windup-spread
    return [[0,0],[opening*.46,1],[opening,2],[windup,3],[duration,null]]
  },
  spike:({windup,duration})=>[[0,0],[windup*.38,1],[windup,2],[windup+(duration-windup)*.52,3],[duration,null]],
  slide:()=>[[0,0],[slideStart,1],[slideStart+slideTravel*.31,2],[FROST_SLIDE_SETTLE_TIME,3],[slideDuration,null]],
  ultimate:({windup,duration})=>[[0,0],[windup*.31,1],[windup*.82,2],[windup,3],[duration,null]],
}
const skillKeyframes=new WeakMap()
function keyframesFor(mode,skill) {
  if(!skillKeyframes.has(skill)) skillKeyframes.set(skill,skillKeyframeBuilders[mode](skill))
  return skillKeyframes.get(skill)
}
// Coordinates are measured from the top-left of the packed strike/release tile.
const gloves={light:[[.794,.253],[.798,.256]],burst:[[.620,.286],[.793,.302]]}
// Each view lists release-hand points by pose index in top-left image coordinates.
const skillGloves={
  light:[{1:[.834,.328],2:[.708,.275],3:[.292,.292]},
    {1:[.845,.314],2:[.779,.260],3:[.697,.266]}],
  burst:[{1:[.648,.286],2:[.632,.213],3:[.635,.322]},
    {1:[.701,.281],2:[.654,.201],3:[.634,.301]}],
}
const transitionGloves={
  light:[[[.760,.374],[.768,.307],[.279,.313]],
    [[.773,.356],[.831,.285],[.722,.271]]],
  burst:[[[.655,.291],[.629,.241],[.641,.306]],
    [[.652,.288],[.650,.208],[.603,.291]]],
}

// Rows use the same screen-right, screen-left order as the authored packs.
const directionalGloves={
  light:[{1:[.6844,.4773],2:[.8156,.2869],3:[.8125,.3068]},
    {1:[.7156,.4091],2:[.175,.287],3:[.275,.3324]}],
  burst:[{1:[.7844,.2955],2:[.6656,.2131],3:[.6781,.3239]},
    {1:[.1969,.2898],2:[.3281,.2131],3:[.3063,.3267]}],
  grab:[{1:[.3844,.1818],2:[.8469,.3438]},
    {1:[.5469,.1818],2:[.2031,.2216]}],
}

const directionalTransitionGloves={
  light:[[[.6344,.5028],[.7937,.3494],[.7937,.3324]],
    [[.6594,.4034],[.1844,.3153],[.2313,.3466]]],
  burst:[[[.6875,.3125],[.6969,.2443],[.6906,.3125]],
    [[.2844,.3324],[.2906,.2443],[.2938,.3324]]],
  grab:[{2:[.4313,.1818]},{2:[.5063,.1847]}],
}

// Louise faces the camera here, so anatomical left is normally screen-right.
const frontSkillGloves={
  light:[[.3006,.6096],[.1705,.4011],[.2791,.2723],[.6912,.4069]],
  burst:[[.5004,.3664],[.4637,.3363],[.4054,.2502],[.4648,.3897]],
  grab:[[.3871,.4311],[.3679,.2007],[.4864,.4281]],
}
const frontSplitHands=[
  [[.4269,.3112],[.5646,.3091]],[[.4298,.3947],[.5555,.3819]],
  [[.7102,.3707],[.2648,.394]],[[.8072,.351],[.1663,.3574]],
]
const angularDefrostLeftGloves=[
  [[.3845,.3032],[.3528,.3382],[.2809,.5038]],
  [[.6158,.2954],[.6498,.3197],[.7188,.5093]],
  [[.5983,.2979],[.6444,.3222],[.7416,.4905]],
]

function bottomUp(point) {
  return point?[point[0],1-point[1]]:null
}

export function frostFrontGlove(mode,pose) {
  return bottomUp(frontSkillGloves[mode]?.[pose])
}

export function frostFrontOpenHands(pose) {
  const pair=frontSplitHands[pose]
  return pair?{left:bottomUp(pair[0]),right:bottomUp(pair[1])}:null
}

export function frostAngularDefrostGlove(tile) {
  return bottomUp(angularDefrostLeftGloves[tile.row]?.[tile.column])
}

// The split ice blades follow the visible wrists in the Permafrost artwork.
// Entries are ordered left / right on the sprite, with Y measured from the top.
const openHands={
  rear:{ 2:[[.28,.355],[.71,.345]],3:[[.16,.326],[.84,.327]],8:[[.285,.35],[.715,.345]] },
  diagonal:{ 2:[[.35,.35],[.725,.35]],3:[[.23,.327],[.805,.327]],8:[[.295,.359],[.72,.355]] },
  right:{ 2:[[.34,.345],[.705,.355]],3:[[.215,.341],[.79,.341]],8:[[.275,.373],[.765,.373]] },
  left:{ 2:[[.285,.355],[.665,.355]],3:[[.19,.336],[.805,.332]],8:[[.24,.368],[.735,.359]] },
}
const defrostLeftGloves=[[.3719,.5341],[.3344,.4403],[.3156,.3580],[.3344,.3125],
  [.3156,.3040],[.2625,.3551],[.3125,.4716],[.3781,.5284]]
const defrostBeats=[0,.10,.21,.33,.48,.63,.75,.88]
const descentBeats=[0,85,185]
const landingBeats=[0,.15,.34,.58,.81]

export function frostOpenHands(pose,side,diagonal) {
  const bank=side<0?openHands.left:side>0?openHands.right:diagonal?openHands.diagonal:openHands.rear
  const points=bank[pose]
  return points?{left:[points[0][0],1-points[0][1]],right:[points[1][0],1-points[1][1]]}:null
}

export function frostHiddenIllustrationTile(mode,elapsed,duration) {
  const findBeat=(beats,time)=>Math.max(0,beats.findLastIndex(beat=>time>=beat))
  if(mode==='defrost') return {column:findBeat(defrostBeats,elapsed/duration),row:0,mirror:false}
  if(mode==='drop') return {column:findBeat(descentBeats,elapsed),row:1,mirror:false}
  return {column:3+findBeat(landingBeats,elapsed/duration),row:1,mirror:false}
}

export function frostDefrostGlove(column) {
  const [x,y]=defrostLeftGloves[column]
  return [x,1-y]
}

export function frostScreenView(sideways,ahead,previousSide=0) {
  const distance=Math.hypot(sideways,ahead)
  if(distance<.001) return 0
  const frontThreshold=previousSide===FROST_FRONT_VIEW?.59:.75
  if(ahead<-distance*frontThreshold) return FROST_FRONT_VIEW
  const side=Math.sign(sideways)
  const threshold=side===previousSide?.34:.45
  return Math.abs(sideways)>=distance*threshold?side:0
}

export function frostDirectionalRunTile(time,side,moving) {
  const step=Math.floor(Math.max(0,time)/83)%walk.length
  return {column:moving?walk[step]:0,row:0,mirror:side<0}
}

export function frostDirectionalBrakeTile(time,side) {
  return {column:Number(time>=FROST_DIRECTIONAL_BRAKE_STEP_TIME),row:0,mirror:side<0}
}

export function frostFrontMovementTile(time,moving,braking=false) {
  if(braking) return {column:Number(time>=FROST_DIRECTIONAL_BRAKE_STEP_TIME),row:1,mirror:false}
  return frostDirectionalRunTile(time,1,moving)
}

export function frostFrontSkillTile(mode,pose) {
  if(mode==='grab') return {column:pose%3,row:Math.floor(pose/3),mirror:false}
  return {column:pose,row:skillRows[mode],mirror:false}
}

export function frostAngularHiddenTile(mode,elapsed,duration,side) {
  const detail=frostHiddenIllustrationTile(mode,elapsed,duration)
  const column=mode==='defrost'?(detail.column<3?0:detail.column<5?1:2)
    :mode==='drop'?3:detail.column<6?4:5
  return {column,row:side===FROST_FRONT_VIEW?2:Number(side>0),mirror:false}
}

export function frostDirectionalSkillTile(mode,pose,side) {
  if(!Number.isInteger(pose)||pose<0) return null
  const transition=pose>=transitionOffset
  const column=transition?pose-transitionOffset:pose
  if(mode==='grab') return column<6?{column,row:Number(side<0),mirror:false,transition}:null
  const columns=transition?3:4
  if(!Object.hasOwn(skillRows,mode)||column>=columns) return null
  return {column:column+(side<0?columns:0),row:skillRows[mode],mirror:false,transition}
}

export function frostDirectionalGlove(mode,pose,side) {
  const view=Number(side<0)
  const point=pose>=transitionOffset?directionalTransitionGloves[mode]?.[view]?.[pose-transitionOffset]
    :directionalGloves[mode]?.[view]?.[pose]
  return point?[point[0],1-point[1]]:null
}

export function frostIllustrationGlove(mode,diagonal,mirror) {
  const point=gloves[mode]?.[Number(diagonal)]
  if(!point) return null
  const [x,y]=point
  return [mirror?1-x:x,1-y]
}

export function frostIllustrationPose(mode,time,burstEnd=skills.burst.windup+2*skills.burst.packetInterval) {
  const skill=skills[mode]
  if(mode==='walk') return walk[Math.floor(Math.max(0,time)/stride)%walk.length]
  if(mode==='hurt') return 7
  if(!skill||time>=skill.duration-16) return 0
  if(mode==='slide') return time<skill.windup?8:time<skill.windup+skill.travel?10:7
  if(time<skill.windup) {
    if(time<skill.windup*.24) return 0
    return mode==='light'||mode==='spike'?4:8
  }
  const age=time-skill.windup
  switch(mode) {
    case 'light': return age<34?5:age<83?6:7
    case 'burst': return time<burstEnd+39?9:7
    case 'freeze': return age<skill.spread?9:7
    case 'spike': return age<58?5:7
    case 'ultimate': return age<195?11:7
    default: return 0
  }
}

export function frostIllustrationTile(pose,heading) {
  const angle=Math.atan2(Math.sin(heading),Math.cos(heading))
  const diagonal=Math.abs(angle)>Math.PI/7
  return {column:pose%4,row:Math.floor(pose/4)+(diagonal?3:0),diagonal,mirror:diagonal&&angle<0}
}

function sampleSkillKeyframes(keyframes,time,withTransitions) {
  for(let index=1;index<keyframes.length;index++) {
    const [end,next]=keyframes[index]
    if(time>=end) continue
    const [start,pose]=keyframes[index-1]
    if(withTransitions&&next!==null&&time>=start+(end-start)*.50) return transitionOffset+Math.min(pose,next)
    return pose
  }
  return null
}

export function frostSkillIllustrationPose(mode,time,burstEnd,withTransitions=false,skill=skills[mode]) {
  if(!Object.hasOwn(skillRows,mode)||!Number.isFinite(time)||time<0) return null
  if(mode!=='burst') return sampleSkillKeyframes(keyframesFor(mode,skill),time,withTransitions)
  const {windup,duration,packetInterval}=skill
  if(time>=duration) return null
  if(time<windup) return withTransitions&&time>=windup*.52?transitionOffset:0

  const lastShot=Math.max(windup,burstEnd??(windup+2*packetInterval))
  const recoilStart=lastShot+packetInterval/3
  const settleStart=recoilStart+(duration-recoilStart)*.53
  // Keep the release pose through the last pellet. Interpolate as the arm recoils.
  if(withTransitions&&time>lastShot&&time<Math.min(recoilStart+22,settleStart)) return transitionOffset+1
  if(time<recoilStart) return 1
  if(time>=settleStart) return 3
  return withTransitions&&time>=settleStart-Math.min((settleStart-recoilStart)/2,36)?transitionOffset+2:2
}

export function frostSkillIllustrationTile(mode,pose,heading) {
  const transition=pose>=transitionOffset
  const index=transition?pose-transitionOffset:pose
  if(!Object.hasOwn(skillRows,mode)||!Number.isInteger(pose)||index<0||index>(transition?2:3)) return null
  const angle=Math.atan2(Math.sin(heading),Math.cos(heading))
  // The authored opposite-side fallback keeps the right-handed action on the right arm.
  const diagonal=angle>Math.PI/7
  return {column:index+(diagonal?(transition?3:4):0),row:skillRows[mode],diagonal,mirror:false,transition}
}

export function frostSkillIllustrationGlove(mode,pose,diagonal) {
  const view=Number(diagonal)
  const point=pose>=transitionOffset?transitionGloves[mode]?.[view]?.[pose-transitionOffset]:skillGloves[mode]?.[view]?.[pose]
  return point?[point[0],1-point[1]]:null
}

export function frostGrabIllustrationPose(time,held,hit,withTransitions=false,skill=skills.grab) {
  const {windup,impact,duration,missDuration}=skill
  if(time<windup) return 4
  if(!held) {
    const recover=windup+(missDuration-windup)*.52
    if(withTransitions&&time<windup+(recover-windup)*.40) return transitionOffset+4
    if(time<recover) return 5
    return withTransitions&&time<recover+(missDuration-recover)*.51?transitionOffset+5:3
  }
  if(!hit) {
    // Compress the approach and swing together when the hammer hits sooner.
    const prepScale=Math.min(1,(impact-windup)/250)
    if(withTransitions&&time<windup+28*prepScale) return transitionOffset
    if(time<windup+58*prepScale) return 0
    if(withTransitions&&time<windup+104*prepScale) return transitionOffset+1
    if(withTransitions&&time>=impact-109*prepScale&&time<impact-68*prepScale) return transitionOffset+2
    return time<impact-68*prepScale?1:2
  }
  const recover=impact+(duration-impact)*.54
  if(withTransitions&&time>=recover-Math.min(52,(recover-impact)*.67)&&time<recover) return transitionOffset+3
  return time<recover?2:3
}

export function frostGrabIllustrationTile(pose) {
  const transition=pose>=transitionOffset
  return {column:transition?pose-transitionOffset:pose,row:0,diagonal:false,mirror:false,transition}
}

export function frostGrabIllustrationGlove(pose) {
  const point=pose===1?[.6043,.2050]:pose===2?[.3158,.2152]:pose===transitionOffset+2?[.575,.190]:null
  return point?[point[0],1-point[1]]:null
}
