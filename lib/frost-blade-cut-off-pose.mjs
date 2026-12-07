import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { FROST_RULES } from './playground-frost.mjs'

const {smoothstep:ease,DEG2RAD:rad}=MathUtils
const rule=FROST_RULES.cutOff
const land=rule.backstep, glide=land*.5, release=land+43
const push=glide*.67

// Same coordinates as Reaper. Sink behind the extended lead heel,
// draw the blade back past the shoulder and brake on the free hand.
const retreat=[
  [push*.52,[.024,.681,-.042, 22,26, -21,8,73,17,21, -31,-4]],
  [glide,[.046,.605,-.093, -16,34, -58,17,81,26,17, -49,-11]],
  [land-38,[-.018,.584,-.038, -30,48, -93,12,42,18,26, -52,-12]],
  [land,[-.051,.505,.009, -38,72, -114,9,25,15,37, -51,-12]],
  [land+21,[-.064,.47,.032, -42,75, -122,17,23,13,31, -53,-14]],
  [release,[-.064,.51,.031, -40,73, -111,13,32,16,22, -46,-12]],
  [land+104,[-.027,.73,.016, -16,31, -49,-32,55,24,11, -17,-7]],
]

function feet(ms,front,rear){
  // Only the engine's shallow arc lifts the soles. Roll the front
  // boot onto the heel and the trailing boot onto the toe.
  const extend=1-ease(ms,glide,land)
  front.yaw=-.61+.35*extend
  front.pitch=-.096*extend
  front.position.set(-.346+.089*extend,
    .133*Math.cos(front.pitch)-.087*Math.sin(front.pitch),.358+.146*extend)
  rear.pitch=.74-.394*extend
  rear.yaw=.54
  rear.position.set(.372-.086*extend,
    .133*Math.cos(rear.pitch)+.220*Math.sin(rear.pitch),-.404-.079*extend)
}

export function makeCutOffPose(b,track){
  const {armL:arm,elbowL:elbow,wristL:wrist}=b
  const a=elbow.position.length(),l=wrist.position.length()
  const upper=elbow.position.clone().normalize(),lower=wrist.position.clone().normalize()
  const axis=new Vector3(),bend=new Vector3(),delta=new Vector3()
  const armQ=new Quaternion(),foreQ=new Quaternion(),q=new Quaternion()
  // Undo the relaxed glove's bind rotation. With the back of the hand
  // up and the fingers pitched forwards, the lowest tip lies 124 mm
  // below the wrist. Keep that footprint while the elbow absorbs impact.
  const palm=new Quaternion().setFromEuler(new Euler(-55*rad,0,0))
    .multiply(q.setFromEuler(new Euler(-.18,.77,-.061,'ZXY')).invert())
  function brace(ms,torso){
    arm.rotation.z+=32*rad*(1-ease(ms,glide,land))
    const w=ease(ms,glide,land-8)*(1-ease(ms,release,land+104))
    if(!w)return
    axis.set(.145,.124,.458).sub(b.hips.position)
      .sub(delta.copy(b.chest.position).applyQuaternion(b.hips.quaternion))
      .sub(delta.copy(arm.position).applyQuaternion(torso))
    const d=Math.min(axis.length(),a+l-.009)
    const along=(d*d+a*a-l*l)/(2*d)
    axis.normalize()
    bend.set(.83,0,-.46)
    bend.addScaledVector(axis,-bend.dot(axis)).normalize()
      .multiplyScalar(Math.sqrt(Math.max(0,a*a-along*along))).addScaledVector(axis,along)
    foreQ.setFromUnitVectors(lower,axis.multiplyScalar(d).sub(bend).normalize())
    armQ.setFromUnitVectors(upper,bend.normalize())
    arm.quaternion.slerp(q.copy(torso).invert().multiply(armQ),w)
    elbow.quaternion.slerp(q.copy(armQ).invert().multiply(foreQ),w)
    wrist.quaternion.slerp(q.copy(foreQ).invert().multiply(palm),w)
  }
  return {rule,hit:track(retreat),feet,brace,push,release}
}
