import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { FROST_RULES } from './playground-frost.mjs'
import { fitLeg } from './frost-blade-jacton-gait.mjs'
import { paradoxCuts, paradoxMiss, paradoxFeet } from './frost-blade-paradox-pose.mjs'
import { makeMementoPose } from './frost-blade-memento-pose.mjs'
import { makeCutOffPose } from './frost-blade-cut-off-pose.mjs'

const { DEG2RAD: rad, smoothstep: ease, lerp } = MathUtils
const rule=FROST_RULES.reaper
const offsets={
  reaperWindup:0,reaperThrust:rule.windup,reaperSlash:rule.impact,
  reaperMiss:rule.impact,paradoxWindup:0,paradoxLeap:FROST_RULES.paradox.windup,
  paradoxSlash:FROST_RULES.paradox.impact,paradoxMiss:FROST_RULES.paradox.impact,
  mementoReach:0,mementoCarry:FROST_RULES.memento.windup,mementoMiss:FROST_RULES.memento.windup,
  mementoSlam:FROST_RULES.memento.windup+FROST_RULES.memento.carryDuration,
}
const first=rule.impact+rule.slashHitOffset, second=first+rule.slashInterval, last=second+rule.slashInterval

// Pelvis X/Y/Z, torso twist and pitch, then the world-relative bearing and
// elevation of the wrist, elbow flex, arm roll, wrist pitch, off-arm swing
// and shoulder tilt.
// Jacton looks along local +Z; a negative bearing is his right.
const coil=[.024,.84,-.038,-22,11, -30,-63,108,24,15,-31,0]
const thrust=[-.018,.822,.118,45,19, 8,7,12,24,33,28,0]
// Open outside the shoulder, pass through the original impact pose, then
// shift onto the opposite hip. The last cut winds higher and finishes deeper.
const highR=[-.056,.854,.035,5,7, -53,40,37,22,23,-9,-4]
const centre=[-.022,.817,.093,43,19, 8,4,18,35,31,22,0]
const lowL=[.067,.768,.112,76,24, 65,-34,23,35,31,40,4]
const highL=[.061,.844,.063,76,8, 64,41,34,35,24,32,-7]
const lowR=[-.068,.779,.062,4,24, -54,-37,22,32,32,-8,6]
const lastHigh=[-.072,.85,.03,0,5, -62,46,33,21,22,-15,-6]
const lastLow=[.08,.748,.128,81,27, 70,-40,21,37,32,43,7]
const thrustKeys=[
  [0,coil],[rule.windup,coil],
  [rule.impact-60,[-.03,.847,.051,19,16, -2,-18,65,21,23,18,0]],
  [rule.impact,thrust],
]
const success=[
  ...thrustKeys,
  [first-55,highR],[first,centre],[first+55,lowL],
  [second-55,highL],[second,centre],[second+55,lowR],
  [last-55,lastHigh],[last,centre],[last+55,lastLow],
  [rule.duration,[.046,.783,.104,57,22, 35,-46,42,41,28,25,4]],
]
const miss=[
  ...thrustKeys,
  [rule.impact+76,[-.042,.777,.14,49,30, 10,-14,18,21,26,34,0]],
  [rule.impact+280,[-.018,.832,.04,15,13, -14,-49,71,26,11,-6,0]],
]

const Y=new Vector3(0,1,0), X=new Vector3(1,0,0), down=new Vector3(0,-1,0)
const boot=(side,angle)=>({side,angle,position:new Vector3(),from:new Vector3(),rotation:new Euler()})

function reaperFeet(ms,front,rear,stationary){
  const step=ease(ms,rule.windup,rule.impact)
  const lift=Math.sin(Math.PI*step)*(stationary?.32:1)
  // Right foot plants under the extending shoulder. Both footprints
  // stay put while the pelvis rotates over them for all three cuts.
  front.position.set(-.216,.133+.115*lift,lerp(.07,stationary?.31:.417,step))
  front.yaw=-.12
  front.pitch=-.25*lift
  rear.pitch=stationary?0:.27*step+.51*lift
  rear.yaw=stationary?.15:.43
  if(stationary)rear.position.set(.189,.133,.068)
  else rear.position.set(.255,.133*Math.cos(rear.pitch)+.225*Math.sin(rear.pitch)+.051*lift,
    lerp(-.149,-.276,step))
}

export function makeJactonAttackPose(b,head,blade,track) {
  const reaper={rule,hit:track(success),miss:track(miss),feet:reaperFeet}
  const paradox={rule:FROST_RULES.paradox,hit:track(paradoxCuts),miss:track(paradoxMiss),feet:paradoxFeet}
  const memento=makeMementoPose(b,head,blade,track)
  const cutOff=makeCutOffPose(b,track)
  const actions={reaper,paradox,memento}
  const p=new Float64Array(thrust.length)
  const align=v=>new Quaternion().setFromUnitVectors(v.clone().normalize(),down)
  const upperBind=align(b.elbowR.position), lowerBind=align(blade.root.position)
  const hips=new Vector3(),wrist=new Vector3(),e=new Euler()
  const hip=new Quaternion(),torso=new Quaternion(),ribs=new Quaternion()
  const upper=new Quaternion(),lower=new Quaternion(),hand=new Quaternion()
  const frame=new Quaternion(),q=new Quaternion()
  const anchors=[blade.base,blade.tip].map(node=>blade.root.worldToLocal(node.getWorldPosition(new Vector3())))
  const boots=[boot('R',-.53),boot('L',.15)]
  const joints=[...Object.values(b),head,blade.root]
  const original=joints.map(()=>new Quaternion()),position=new Vector3()
  const delta=new Vector3(), rotation=new Quaternion()

  // Blend the footprints in attacker space, not the individual knee
  // angles: interpolating those alone sends the soles through the floor.
  function getBoot(foot){
    foot.from.copy(b.hips.position)
    rotation.copy(b.hips.quaternion)
    for(const name of ['leg','knee','ankle']){
      const joint=b[name+foot.side]
      foot.from.add(delta.copy(joint.position).applyQuaternion(rotation))
      rotation.multiply(joint.quaternion)
    }
    rotation.multiply(q.setFromAxisAngle(Y,foot.angle))
    foot.rotation.setFromQuaternion(rotation,'YXZ')
  }

  // Work in attacker space so twist and lean never pull the arm off its
  // arc. A single hinge plane controls both segments. The fist and blade
  // share a wrist transform; the mesh never slides through the hand.
  function upperBody(action,rival,ms,missed){
    const sample=missed?action.miss:action.hit
    sample(ms,p)
    // The stationary Reaper in a chain meets Louise on the way down.
    // Raise the thrust and cutting plane without moving the feet.
    if(action===reaper && rival.jactonStep>0){
      const raised=ease(ms,rule.windup,rule.impact)
      p[6]+=18*raised
      p[4]-=5*raised
    }
    const [, , ,twist,pitch,yaw,elevation,bend,roll,flex]=p
    hips.set(p[0],p[1],p[2])
    hip.setFromEuler(e.set(pitch*.34*rad,twist*.42*rad,0,'XYZ'))
    torso.setFromEuler(e.set(pitch*rad,twist*rad,p[11]*rad,'XYZ'))
    ribs.copy(hip).invert().multiply(torso)
    frame.setFromEuler(e.set((-90-elevation)*rad,yaw*rad,0,'YXZ'))
      .multiply(q.setFromAxisAngle(Y,roll*rad))
    upper.copy(frame).multiply(q.setFromAxisAngle(X,bend*.5*rad)).multiply(upperBind)
    lower.copy(frame).multiply(q.setFromAxisAngle(X,-bend*.5*rad)).multiply(lowerBind)
    hand.setFromAxisAngle(X,flex*rad)
  }

  // Independent forward solve for the blade ribbon. No live bones or
  // world matrices are changed when the effects sample a past stroke.
  function edge(action,rival,ms,base,tip){
    upperBody(action,rival,ms,rival.mode.endsWith('Miss'))
    wrist.copy(blade.root.position).applyQuaternion(lower)
    wrist.add(hips)
    base.copy(b.chest.position).applyQuaternion(hip)
    wrist.add(base)
    base.copy(b.armR.position).applyQuaternion(torso)
    wrist.add(base)
    base.copy(b.elbowR.position).applyQuaternion(upper)
    wrist.add(base)
    q.multiplyQuaternions(lower,hand)
    base.copy(anchors[0]).applyQuaternion(q).add(wrist)
    tip.copy(anchors[1]).applyQuaternion(q).add(wrist)
  }

  function cuts(action,r,ms,missed){
    upperBody(action,r,ms,missed)
    b.hips.position.copy(hips)
    b.hips.quaternion.copy(hip)
    b.chest.quaternion.copy(ribs)
    b.armR.quaternion.copy(torso).invert().multiply(upper)
    b.elbowR.quaternion.copy(upper).invert().multiply(lower)
    blade.root.quaternion.copy(hand)
    // Gaze stays on the target while the off arm balances the rotation.
    const {rule}=action
    const gaze=action===cutOff?p[4]*.29:action===paradox?lerp(5,37,ease(ms,rule.windup,rule.impact-80))-
      (missed?32:51)*ease(ms,rule.impact,rule.impact+205):r.jactonStep>0?-9:5
    head.quaternion.copy(torso).invert().multiply(q.setFromEuler(e.set(gaze*rad,p[3]*.16*rad,0,'YXZ')))
    b.armL.rotation.set(p[10]*rad,0,(13+Math.abs(p[10])*.27)*rad,'ZXY')
    b.elbowL.rotation.set((-34+p[10]*.52)*rad,0,0)
    b.wristL.quaternion.identity()
    if(action===cutOff)cutOff.brace(ms,torso)
    action.feet(ms,boots[0],boots[1],r.reaperStationary)
  }

  function attack(action,r,ms,missed,ending,state,louise){
    const {rule}=action
    const grab=action===memento
    const last=grab?memento.slam:rule.impact+rule.slashHitOffset+(rule.slashCount-1)*rule.slashInterval
    const fade=missed?ease(ms,(grab?rule.windup:rule.impact)+230,rule.duration):ease(ms,last+55,rule.duration+145)
    const mix=ease(ms,0,grab?memento.open:rule.windup)*(1-fade)*ending
    overlay(action,r,ms,missed,mix,ms<=rule.windup,state,louise)
  }

  function overlay(action,r,ms,missed,mix,entering,state,louise){
    if(!mix)return
    if(mix<1){
      position.copy(b.hips.position)
      joints.forEach((joint,i)=>original[i].copy(joint.quaternion))
      boots.forEach(getBoot)
    }
    if(action===memento)memento.pose(state,ms,missed,boots,louise)
    else cuts(action,r,ms,missed)
    const front=boots[0]
    if(mix<1){
      b.hips.position.lerp(position,1-mix)
      joints.forEach((joint,i)=>joint.quaternion.slerp(original[i],1-mix))
      for(const foot of boots){
        // Release the trailing heel first, then lift the lead toe on
        // the way back. Windup takes over whichever foot was mid-step.
        const w=entering?mix:foot===front?ease(mix,0,.72):ease(mix,.28,1)
        foot.position.lerp(foot.from,1-w)
        foot.yaw=lerp(foot.rotation.y,foot.yaw,w)
        foot.pitch=lerp(foot.rotation.x,foot.pitch,w)
        // Cut Off already lifts both soles along its engine arc.
        if(entering&&action===cutOff)continue
        if(!r.reaperStationary||foot===front||action===cutOff)
          foot.position.y+=(entering?.016:.047)*Math.sin(Math.PI*w)
      }
    }
    for(const foot of boots)fitLeg(b,foot)
  }

  function retreat(state,louise){
    const {rival:r,now,cutOffFrom:from}=state
    const ms=now-r.modeSince
    const pivot=ease(ms,0,cutOff.push)
    if(pivot<1 && from){
      // Keep the missed attack's follow-through as the backstep pivots.
      if(from.mode.endsWith('Miss')){
        const action=actions[from.mode.slice(0,-4)]
        if(action)attack(action,from,r.modeSince-from.modeSince+offsets[from.mode],true,1,state,louise)
      }
      q.setFromAxisAngle(Y,r.yaw-from.yaw)
      b.hips.position.applyQuaternion(q)
      b.hips.quaternion.premultiply(q)
    }
    const mix=pivot*(1-ease(ms,cutOff.release,cutOff.rule.duration))
    overlay(cutOff,r,ms,false,mix,pivot<1,state)
    b.hips.position.y+=r.y-r.groundY
  }

  function apply(state,louise){
    const {rival:r,player,phase,now,lastRivalEvent:event}=state
    if(r.mode==='cutOff')return retreat(state,louise)
    const previous=actions[event?.action]
    const recover=r.mode==='recover'
    const offset=recover?previous?.rule.duration:offsets[r.mode]
    if(offset==null)return
    const action=recover?previous:r.mode.startsWith('memento')?memento:r.mode.startsWith('paradox')?paradox:reaper
    const stop=phase==='loss'?player.modeSince:now
    const ms=stop-r.modeSince+offset
    const missed=r.mode.endsWith('Miss')||(recover&&event.stage!==(action===memento?'slam':'slash'))
    // A linked windup overlaps the preceding recovery. Reconstruct
    // that follow-through from the cast clock, including on a seek.
    if(offset===0&&r.jactonStep>0&&previous&&action!==previous){
      const start=state.jactonCooldowns[event.action]-previous.rule.cooldown
      attack(previous,{jactonStep:r.jactonStep-1,reaperStationary:previous===reaper&&r.jactonStep>1},
        stop-start,false,1,state,louise)
    }
    attack(action,r,ms,missed,1-ease(now-stop,0,320),state,louise)
    // The scene root stays on the floor, as it does for knock-ups.
    // Add the ballistic height once, after solving the boots.
    if(r.mode==='paradoxLeap')b.hips.position.y+=r.y-r.groundY
    return action===memento && !recover && now-stop<250
  }
  return {apply,gripPosition:memento.gripPosition,
    sampleReaperEdge:edge.bind(null,reaper),sampleParadoxEdge:edge.bind(null,paradox)}
}
