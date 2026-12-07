import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { FROST_RULES } from './playground-frost.mjs'

const {clamp,lerp,smoothstep:ease,DEG2RAD:rad}=MathUtils
const rule=FROST_RULES.memento
const reach=rule.windup, hoist=reach+rule.carryDuration
const release=hoist+rule.slamHitOffset*.53, slam=hoist+rule.slamHitOffset
const open=reach*.43
const fist=.108, down=new Vector3(0,-1,0), up=new Vector3(0,1,0)

// Pelvis X/Y/Z, lean, shoulder tilt, gaze, then half-span, height and
// forward reach of the fists. The actual lapels take over at contact.
const start=[
  [open,[-.018,.769,-.06, 7,-6,3, .555,1.25,.226]],
  [reach,[.012,.816,.138, 31,4,9, .092,1.31,.914]],
]
const carry=[
  ...start,
  [reach+122,[-.047,.913,.101, 23,-6,-5, .08,1.78,.62]],
  [reach+215,[.009,.856,.14, 24,5,-8, .08,1.73,.66]],
  [hoist,[-.054,.933,.147, 9,-5,-16, .08,1.92,.56]],
  [release,[-.013,.78,.156, 38,3,31, .08,1.28,.97]],
  [slam,[.053,.622,.159, 67,8,60, .196,.438,.858]],
  [slam+41,[.061,.594,.124, 71,6,65, .263,.392,.789]],
  [slam+159,[-.021,.795,.047, 25,-4,30, .294,.783,.418]],
]
const empty=[
  ...start,
  [reach+83,[.015,.717,.174, 47,9,22, .075,.863,1.077]],
  [reach+176,[.043,.659,.145, 57,11,43, .126,.615,.938]],
  [reach+324,[-.034,.741,.046, 29,-6,18, .294,.829,.418]],
]

// Two driving strides. The planted ankle moves back exactly as far as
// the pair travels. At a wall, finish the airborne step and brace early.
function drive(boots,d,brake,ms){
  const front=ease(ms,open,reach)
  for(const foot of boots){
    const right=foot.side==='R'
    const planted=right?lerp(.155,.402,front):-.246
    let z=planted, pitch=right?0:.41, lift=0
    if(d>0 && brake<1){
      const swing=right?ease(d,.61,3):ease(d,0,1.4)
      lift=Math.sin(Math.PI*swing)
      if(right){
        z=planted-Math.min(.61,d)+.61*swing-.41*lift
        pitch=.96*lift
      }else if(d<1.4){
        z=lerp(planted,.365,swing)-.34*lift
        pitch=pitch*(1-swing)+.82*lift
      }else{
        z=.365-Math.min(.611,d-1.4)
        pitch*=ease(d,1.78,2.49)
        lift=.7*Math.sin(Math.PI*ease(d,2,3))
        pitch+=.92*lift
        z-=.32*lift
      }
      lift=lerp(lift,0,brake)+Math.abs(z-planted)*.7*Math.sin(Math.PI*brake)
      z=lerp(z,planted,brake)
      pitch=lerp(pitch,right?0:.41,brake)
    }
    foot.pitch=pitch
    foot.yaw=right?-.19:.32
    foot.position.set(right?-.228:.247,
      .133*Math.cos(pitch)+.225*Math.sin(pitch)+.235*lift+
        (right?.044*Math.sin(Math.PI*front):0),z)
  }
}

export function makeMementoPose(b,head,blade,track){
  const hit=track(carry),miss=track(empty), p=new Float64Array(9)
  const e=new Euler(), facing=new Quaternion(), hip=new Quaternion(), torso=new Quaternion()
  const upper=new Quaternion(),lower=new Quaternion()
  const axis=new Vector3(),pole=new Vector3(),delta=new Vector3()
  const lapels=[new Vector3(),new Vector3()]
  const align=v=>new Quaternion().setFromUnitVectors(v.clone().normalize(),down)
  const arms=[-1,1].map(s=>{
    const key=s<0?'R':'L',arm=b['arm'+key],elbow=b['elbow'+key]
    const wrist=s<0?blade.root:b.wristL
    return {s,arm,elbow,wrist,a:elbow.position.length(),l:wrist.position.length()+fist,
      upperBind:align(elbow.position),lowerBind:align(wrist.position),
      shoulder:new Vector3(),target:new Vector3()}
  })
  const gripPosition=(s,out)=>arms[s<0?0:1].wrist.localToWorld(out.set(0,-fist,0))
  function aim(q,v){
    return q.setFromEuler(e.set(Math.atan2(-v.z,-v.y),0,Math.atan2(v.x,Math.hypot(v.y,v.z)),'XYZ'))
  }
  function grasp({arm,elbow,wrist,s,a,l,upperBind,lowerBind,shoulder,target}){
    delta.copy(target).sub(b.hips.position).sub(shoulder)
    const d=clamp(delta.length(),l-a+.001,l+a-.0001)
    axis.copy(delta).normalize()
    const along=(d*d+a*a-l*l)/(2*d)
    // Elbows flare below and outside the two fists. Include the hand
    // in the lower link so the curled fingers land on the fabric.
    pole.set(s*.79,-1,-.17)
    pole.addScaledVector(axis,-pole.dot(axis)).normalize()
      .multiplyScalar(Math.sqrt(Math.max(0,a*a-along*along))).addScaledVector(axis,along)
    aim(upper,pole).multiply(upperBind)
    aim(lower,delta.sub(pole)).multiply(lowerBind)
    arm.quaternion.copy(torso).invert().multiply(upper)
    elbow.quaternion.copy(upper).invert().multiply(lower)
    wrist.quaternion.copy(lowerBind).invert()
  }

  function pose(state,ms,missed,boots,louise){
    const {rival:r,player:v,lastRivalEvent:event}=state
    const sample=missed?miss:hit
    sample(ms,p)
    const dx=v.x-r.x,dz=v.z-r.z,gap=Math.hypot(dx,dz)
    const yaw=Math.atan2(dx,dz)-(Math.PI-r.yaw)
    const angle=Math.atan2(Math.sin(yaw),Math.cos(yaw))
    const turn=clamp(angle,-rule.halfAngle,rule.halfAngle)
    const close=ease(ms,open,reach)
    const lock=close*(1-ease(ms,missed?reach:release,missed?reach+80:slam-20))
    const bearing=turn*close*(1-ease(ms,missed?reach:slam,missed?reach+132:rule.duration))
    facing.setFromAxisAngle(up,bearing)
    // A downed or departing opponent shouldn't drag the arms beyond
    // the grab arc. On a successful carry both targets are in range.
    const attend=v.mode==='down'||v.mode==='ko'?0:
      (1-ease(gap,rule.range,rule.range+.23))*
      (1-ease(Math.abs(angle),rule.halfAngle,rule.halfAngle+.21))
    const weight=lock*attend
    const actual=weight>0&&louise?.collarPosition
    if(actual){
      for(let i=0;i<2;i++){
        const point=louise.collarPosition(i===0?-1:1,lapels[i])
        // An interruption can be sampled from a previous engine
        // position, even while the live root is already airborne.
        point.sub(delta.set(r.x,r.groundY,r.z)).applyAxisAngle(up,r.yaw-Math.PI-bearing)
      }
    }
    const air=(v.mode==='mementoHeld'?r.mementoCatchHeight:v.y-v.groundY)*
      weight*(1-ease(ms,reach,reach+122))
    const pitch=p[3]-24*air
    hip.setFromEuler(e.set(pitch*.38*rad,0,-p[4]*.25*rad))
    torso.setFromEuler(e.set(pitch*rad,0,p[4]*rad))
    b.hips.position.set(p[0],p[1]+.19*air,p[2])
    for(const {s,arm,shoulder,target} of arms){
      shoulder.copy(arm.position).applyQuaternion(torso)
        .add(delta.copy(b.chest.position).applyQuaternion(hip))
      target.set(s*p[6],p[7],p[8])
      // Stay on the same piece of fabric even if she turns mid-catch.
      if(actual)target.lerp(lapels[s<0?1:0],weight)
      else{
        target.z+=weight*(gap-1.03)*(1-ease(ms,reach,reach+122))
        target.y+=air
      }
    }
    // Lunge or spring into a long/airborne catch without stretching
    // either sleeve. Shoulder offsets include both the lean and tilt.
    for(const {shoulder,target,a,l} of arms){
      delta.copy(target).sub(b.hips.position).sub(shoulder)
      const d=delta.length(),limit=a+l-.016
      if(d>limit)b.hips.position.addScaledVector(delta,1-limit/d)
    }
    arms.forEach(grasp)
    b.hips.position.applyQuaternion(facing)
    b.hips.quaternion.copy(facing).multiply(hip)
    b.chest.quaternion.copy(hip).invert().multiply(torso)
    head.quaternion.copy(torso).invert().multiply(upper.setFromEuler(e.set((p[5]-23*air)*rad,0,0)))

    const d=event?.caught?Math.hypot(v.x-event.x,v.z-event.z):0
    const stopped=ms-reach-rule.carryDuration*d/rule.advanceDistance
    const brake=Math.max(ease(stopped,0,93),ease(ms,hoist,release))
    drive(boots,d,brake,ms)
    for(const foot of boots){
      // Rise onto the toe when straightening the supporting knee.
      // Otherwise the leg solve falls short and lifts a flat boot.
      const key=foot.side
      delta.copy(b['leg'+key].position).applyQuaternion(b.hips.quaternion)
        .add(b.hips.position).sub(foot.position)
      const len=b['knee'+key].position.length()+b['ankle'+key].position.length()-.005
      const lift=delta.y-Math.sqrt(Math.max(0,len*len-delta.x*delta.x-delta.z*delta.z))
      if(lift<=0)continue
      const old=.133*Math.cos(foot.pitch)+.225*Math.sin(foot.pitch)
      const height=Math.min(.258,old+lift)
      if(height<=old)continue
      foot.pitch=Math.asin(height/Math.hypot(.133,.225))-Math.atan2(.133,.225)
      foot.position.y+=height-old
    }
  }
  return {rule,pose,gripPosition,open,slam}
}
