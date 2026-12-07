import { frostReactionIllustrationTile } from './playground-frost-illustration.mjs'

const poseCell = { tileWidth:320, tileHeight:352, columns:4, footY:.125 }

export const FROST_JACTON_HOLD = Object.freeze({ ...poseCell, rows:2,
  url:'/images/playground/frost-training/jacton-hold-atlas.webp' })
export const FROST_JACTON_REACTIONS = Object.freeze({ ...poseCell, rows:4,
  url:'/images/playground/frost-training/jacton-reaction-atlas.webp' })
export const FROST_JACTON_RUN = Object.freeze({ ...poseCell, rows:4,
  url:'/images/playground/frost-training/jacton-run-atlas.webp' })
export const FROST_JACTON_REAPER = Object.freeze({ ...poseCell, rows:5,
  url:'/images/playground/frost-training/jacton-reaper-atlas.webp' })
export const FROST_JACTON_CUT_OFF = Object.freeze({ ...poseCell, rows:3,
  url:'/images/playground/frost-training/jacton-cutoff-atlas.webp' })
export const FROST_JACTON_PARADOX = Object.freeze({ ...poseCell, rows:3,
  url:'/images/playground/frost-training/jacton-paradox-atlas.webp' })
export const FROST_JACTON_MEMENTO = Object.freeze({ ...poseCell, rows:4,
  url:'/images/playground/frost-training/jacton-memento-atlas.webp' })

// Louise's bearing helper orders rear, left, right, front. Jacton's atlas swaps front and rear.
const facingOrder = [3,1,2,0]
const holdingModes = new Set(['idle','chase','tell','charge','recover','jactonTell','reaperWindup','reaperThrust','reaperSlash','reaperMiss','cutOff',
  'paradoxWindup','paradoxLeap','paradoxSlash','mementoReach','mementoCarry','mementoSlam','mementoMiss'])

const poseBlendTime=42
const runFrameDistance=.36
const strideBlendDistance=.11

function poseMix(elapsed,reducedMotion) {
  const blend=reducedMotion?1:Math.min(1,Math.max(0,elapsed/poseBlendTime))
  return blend*blend*(3-2*blend)
}

export function frostJactonRunMotion(unit,previous,time,distance) {
  const grounded=(unit.y??0)<=(unit.groundY??0)+.01
  if(unit.mode==='chase' && grounded && distance>1e-5) {
    if(previous?.stoppedAt===null) return {...previous,lastMovingAt:time,travel:previous.travel+distance}
    return {startedAt:time,lastMovingAt:time,travel:distance,stoppedAt:null}
  }
  if(!previous) return null
  const stoppedAt=previous.stoppedAt??time
  return time-stoppedAt<poseBlendTime?{...previous,stoppedAt}:null
}

export function frostJactonRunFrames(motion,time,reducedMotion,stanceAtlas) {
  const step=Math.floor(motion.travel/runFrameDistance)
  const elapsed=(motion.stoppedAt===null?time:motion.lastMovingAt)-motion.startedAt
  const row=step%FROST_JACTON_RUN.rows
  const previousRow=step===0?0:(step-1)%FROST_JACTON_RUN.rows
  const mix=poseMix(step===0?elapsed:(motion.travel%runFrameDistance)/strideBlendDistance*poseBlendTime,reducedMotion)
  if(motion.stoppedAt!==null) {
    if(step===0&&mix<.5) return null
    return {atlas:stanceAtlas,row:0,previousAtlas:'run',previousRow:mix<.5?previousRow:row,
      mix:poseMix(time-motion.stoppedAt,reducedMotion)}
  }
  if(reducedMotion) return {atlas:'run',row:0,mix:1}
  return {atlas:'run',row,previousAtlas:step===0?stanceAtlas:'run',previousRow,mix}
}

export function frostJactonReaperFrames(unit, time, rules, reducedMotion) {
  if(!rules) return null
  let row = 0
  let elapsed = time-unit.modeSince
  if(unit.mode==='reaperThrust') row = 1
  else if(unit.mode==='reaperSlash' || unit.mode==='paradoxSlash') {
    const {slashInterval,slashCount}=rules
    const stroke = Math.min(slashCount-1,Math.floor(Math.max(0,elapsed)/slashInterval))
    row = 2+stroke
    elapsed -= stroke*slashInterval
  } else if(unit.mode!=='reaperWindup') return null
  return { row,previousRow:row-1,mix:poseMix(elapsed,reducedMotion) }
}

export function frostJactonCutOffFrames(unit,time,rules,reducedMotion) {
  if(unit.mode!=='cutOff'||!rules) return null
  const elapsed=time-unit.modeSince
  const backstepPoseAt=rules.backstep*.28
  const settleAt=rules.duration-64
  if(elapsed<backstepPoseAt) {
    return {atlas:'cutOff',row:0,previousAtlas:'hold',previousRow:0,mix:poseMix(elapsed*1.5,reducedMotion)}
  }
  if(elapsed<rules.backstep) {
    return {atlas:'cutOff',row:1,previousAtlas:'cutOff',previousRow:0,mix:poseMix(elapsed-backstepPoseAt,reducedMotion)}
  }
  if(elapsed<settleAt) {
    return {atlas:'cutOff',row:2,previousAtlas:'cutOff',previousRow:1,mix:poseMix(elapsed-rules.backstep,reducedMotion)}
  }
  return {atlas:'hold',row:0,previousAtlas:'cutOff',previousRow:2,mix:poseMix((elapsed-settleAt)*.66,reducedMotion)}
}

export function frostJactonArmorFlash(hit,time,reducedMotion=false) {
  if(!hit||!Number.isFinite(hit.at)) return 0
  const age=time-hit.at
  const duration=reducedMotion?135:175
  if(!Number.isFinite(age)||age<0||age>=duration) return 0
  const progress=Math.max(0,age-24)/(duration-24)
  return 1-progress*progress*(3-2*progress)
}

export function frostJactonParadoxFrames(unit,time,rules,reducedMotion,dedicatedArt) {
  if(!rules) return null
  const atlas=dedicatedArt?'paradox':'reaper'
  const apex=dedicatedArt?1:3
  const landing=2
  const elapsed=time-unit.modeSince
  if(unit.mode==='paradoxWindup') {
    return {atlas,row:0,previousAtlas:'hold',previousRow:0,mix:poseMix(elapsed,reducedMotion)}
  }
  if(unit.mode==='paradoxLeap') {
    const descendAt=rules.leapDuration*.64
    return elapsed<descendAt
      ?{atlas,row:apex,previousAtlas:atlas,previousRow:0,mix:poseMix(elapsed,reducedMotion)}
      :{atlas,row:landing,previousAtlas:atlas,previousRow:apex,mix:poseMix(elapsed-descendAt,reducedMotion)}
  }
  if(unit.mode==='paradoxSlash') {
    const frames=frostJactonReaperFrames(unit,time,rules,reducedMotion)
    return frames.row===2
      ?{...frames,atlas:'reaper',previousAtlas:atlas,previousRow:landing}
      :{...frames,atlas:'reaper',previousAtlas:'reaper'}
  }
  return null
}

export function frostJactonMementoFrames(unit,time,rules,reducedMotion,dedicatedArt) {
  if(!rules) return null
  const atlas=dedicatedArt?'memento':'reaper'
  const reach=0, carry=1, slam=2, miss=dedicatedArt?3:2
  const elapsed=time-unit.modeSince
  switch(unit.mode) {
    case 'mementoReach':
      return {atlas,row:reach,previousAtlas:'hold',previousRow:0,mix:poseMix(elapsed,reducedMotion)}
    case 'mementoCarry':
      return {atlas,row:carry,previousAtlas:atlas,previousRow:reach,mix:poseMix(elapsed,reducedMotion)}
    case 'mementoSlam': {
      const remaining=unit.modeUntil-time
      if(remaining<=84) return {atlas:'hold',row:0,previousAtlas:atlas,previousRow:slam,mix:poseMix((84-remaining)*.5,reducedMotion)}
      return {atlas,row:slam,previousAtlas:atlas,previousRow:carry,mix:poseMix(elapsed-rules.slamHitOffset*.42,reducedMotion)}
    }
    case 'mementoMiss': {
      const remaining=unit.modeUntil-time
      if(remaining<=120) return {atlas:'hold',row:0,previousAtlas:atlas,previousRow:miss,mix:poseMix((120-remaining)*.35,reducedMotion)}
      return {atlas,row:miss,previousAtlas:atlas,previousRow:reach,mix:poseMix(elapsed*.68,reducedMotion)}
    }
    default:
      return null
  }
}

export function frostJactonMementoVictimTile(unit,rivalMode,reaction,now) {
  if(unit.mode!=='mementoHeld') return null
  const column=rivalMode==='mementoSlam'?2:Number(now-unit.modeSince>=72)
  return {column,row:reaction.row,mirror:false}
}

// Collar positions in the four airborne views, measured in tile UVs.
const mementoVictimCollars=[
  [[.490,.688],[.406,.684],[.548,.712],[.449,.718]],
  [[.395,.565],[.305,.568],[.609,.567],[.410,.579]],
  [[.509,.604],[.470,.572],[.550,.576],[.432,.586]],
]

export function frostJactonMementoVictimCollar(tile) {
  return mementoVictimCollars[tile.column]?.[tile.row]
}

// Measured grip centers in tile coordinates, followed by the signal's screen angle.
const reaperGrips=[
  [[.415,.322,2.26],[.333,.333,2.15],[.472,.317,.66],[.723,.318,.89]],
  [[.383,.332,-2.88],[.251,.339,Math.PI],[.697,.329,.08],[.737,.333,.17]],
  [[.660,.572,-.78],[.629,.569,-.65],[.621,.568,-.28],[.586,.539,-.62]],
  [[.358,.215,2.28],[.355,.210,2.33],[.696,.208,.63],[.684,.220,.84]],
  [[.214,.519,-2.50],[.215,.530,-2.47],[.298,.519,-2.51],[.794,.528,-.60]],
]

export function frostJactonReaperGrip(column,row) {
  const grip=reaperGrips[row]?.[column]
  return grip ? { point:[grip[0],1-grip[1]],angle:grip[2] } : null
}

const paradoxGrips=[
  [[.449,.46,2.10],[.364,.465,2.25],[.517,.453,.87],[.632,.464,1.05]],
  [[.455,.897,1.69],[.427,.867,1.76],[.599,.891,1.34],[.556,.895,1.48]],
  [[.384,.273,-1.41],[.269,.278,-1.82],[.50,.281,-1.22],[.638,.324,-1.17]],
]

export function frostJactonAttackGrip(atlas,column,row) {
  if(atlas==='reaper') return frostJactonReaperGrip(column,row)
  const grip=atlas==='paradox'?paradoxGrips[row]?.[column]:null
  return grip?{point:[grip[0],grip[1]],angle:grip[2]}:null
}

const mementoPalms=[
  [[.516,.599],[.354,.587],[.633,.589],[.496,.611]],
  [[.504,.576],[.382,.580],[.584,.573],[.514,.557]],
  [[.502,.308],[.373,.311],[.602,.313],[.504,.316]],
]

export function frostJactonMementoPalms(atlas,column,row) {
  return atlas==='memento'?mementoPalms[row]?.[column]:null
}

export function frostJactonPose(unit,bearing,previousColumn,holding) {
  const view = frostReactionIllustrationTile('hurt',bearing,facingOrder[previousColumn])
  const mode = unit.mode==='frozen'?unit.freezePose:unit.mode
  const row = mode==='launch'?1:mode==='down'?2:mode==='ko'?3:0
  return { column:facingOrder[view.row],row,holding:holding&&holdingModes.has(unit.mode) }
}

export function frostJactonHoldMix(time,reducedMotion) {
  if(reducedMotion) return 0
  const cycle=Math.max(0,time)%2600
  if(cycle<1100) return 0
  const progress=cycle<1300?(cycle-1100)/200:cycle<2400?1:(2600-cycle)/200
  return progress*progress*(3-2*progress)
}

// Values are measured from the upper-left corner of a tile, then projected onto the sprite.
// The fourth column is rear-facing and has no visible chest badge.
const signalWindows = {
  idle: [
    [[.5342,.315],[.5443,.315],[.5545,.315]],
    [[.4945,.3123],[.5047,.3105],[.5149,.3086]],
    [[.5537,.315],[.5618,.3187],[.5699,.3205]],
  ],
  hold: [
    [[.5408,.3209],[.5524,.3209],[.5641,.3209]],
    [[.4743,.3153],[.4836,.3143],[.4917,.3143]],
    [[.5585,.3212],[.5631,.3222],[.5677,.3233]],
  ],
  holdAlt: [
    [[.5397,.3191],[.5513,.3201],[.5629,.3201]],
    [[.4807,.3164],[.4888,.3164],[.4969,.3153]],
    [[.5627,.3224],[.5685,.3235],[.5732,.3246]],
  ],
}

const headCenters = [
  [[.4955,.2061],[.4803,.207],[.5009,.2116],[.5011,.2024]],
  [[.4793,.2886],[.3863,.2968],[.435,.2845],[.5443,.2845]],
  [[.4688,.5243],[.416,.5163],[.6124,.5205],[.5195,.4868]],
  [[.4908,.8128],[.3035,.8092],[.6689,.7926],[.5019,.6737]],
]

export function frostJactonHead(column,row) {
  return headCenters[row][column]
}

export function frostJactonSignalWindows(column,holding,mix) {
  if(!holding||!mix) return signalWindows[holding?'hold':'idle'][column]
  const first=signalWindows.hold[column],second=signalWindows.holdAlt[column]
  return first?.map((window,index)=>window.map((value,axis)=>value+(second[index][axis]-value)*mix))
}
