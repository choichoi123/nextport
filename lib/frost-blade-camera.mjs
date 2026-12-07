import { Box3, MathUtils, Ray, Vector3 } from 'three'
import { FROST_RULES } from './playground-frost.mjs'

const {platform,skills}=FROST_RULES
const {clamp,smoothstep:ease}=MathUtils
const height=1.42, convergence=3.84, neutral=.17, pitchBias=.04
const assistSideSlope=Math.tan(MathUtils.degToRad(3))
const assistHeightSlope=Math.tan(MathUtils.degToRad(2))
const block=new Box3(
  new Vector3(platform.x-platform.width/2,0,platform.z-platform.depth/2),
  new Vector3(platform.x+platform.width/2,platform.height,platform.z+platform.depth/2))
const low=r=>r.mode==='down'||r.mode==='ko'||(r.mode==='frozen'&&r.freezePose==='down')

// Pitch follows the opponent only when placing the camera at reset.
export function getStartPitch({player:p,rival:r}){
  if(p.y===r.y&&!low(r))return neutral
  const depth=(r.x-p.x)*Math.sin(p.yaw)-(r.z-p.z)*Math.cos(p.yaw)
  if(depth<=0)return neutral
  return clamp(pitchBias+Math.atan2(p.y+height-r.y-(low(r)?.24:1.05),depth),-.48,1.17)
}

export function createShoulderCamera(camera){
  const forward=new Vector3(),right=new Vector3(),pivot=new Vector3()
  const axis=new Vector3(),back=new Vector3(),point=new Vector3(),ledge=new Vector3(),ray=new Ray()
  const target=new Vector3(),towardTarget=new Vector3()
  const view={fade:1}

  // Shorten the boom at the solid raised deck. The outer square on
  // the stage is a painted line; the nearest towers start at radius 15.
  function clearance(origin,dir,max){
    ray.set(origin,dir)
    if(ray.intersectBox(block,point))max=Math.min(max,Math.max(0,origin.distanceTo(point)-.12))
    if(dir.y<0)max=Math.min(max,(origin.y-.16)/-dir.y)
    const a=dir.x**2+dir.z**2, b=origin.x*dir.x+origin.z*dir.z
    const room=14.9**2-origin.x**2-origin.z**2
    return Math.min(max,(Math.sqrt(b*b+a*room)-b)/a)
  }

  function place(state,yaw=state.player.yaw,pitch=neutral){
    const {player:p,rival:r}=state
    if(camera.fov!==48){
      camera.fov=48
      camera.updateProjectionMatrix()
    }
    forward.set(Math.sin(yaw),0,-Math.cos(yaw))
    right.set(Math.cos(yaw),0,Math.sin(yaw))
    const narrow=1-ease(camera.aspect,.42,.94)
    const angle=clamp(pitch,-.48,1.17)-pitchBias
    const y=p.mode==='ko'?MathUtils.lerp(p.y,p.groundY,ease(state.now-p.modeSince,0,400)):p.y
    pivot.set(p.x,y+height,p.z)
    const offset=clearance(pivot,right,.44-.14*narrow)
    pivot.addScaledVector(right,offset)
    // Rotate about the shoulder rather than pitching around a fixed
    // eye. Looking down can reach nearby feet without looking behind.
    axis.copy(forward).addScaledVector(right,-offset/convergence)
    axis.y=-Math.tan(angle)
    axis.normalize()
    const distance=clearance(pivot,back.copy(axis).negate(),3.86+.46*narrow)
    camera.position.copy(pivot).addScaledVector(axis,-distance)
    camera.lookAt(point.copy(pivot).add(axis))
    camera.updateMatrixWorld()
    ray.set(camera.position,axis)

    // Fade only when close to the model, or when its upper body
    // obscures the reticle or the line of sight to the rival.
    const dx=r.x-camera.position.x,dz=r.z-camera.position.z
    const px=p.x-camera.position.x,pz=p.z-camera.position.z
    const t=(dx*px+dz*pz)/Math.max(.001,dx*dx+dz*dz)
    let visibility=ease(offset,.16,.30)
    if(t>0&&t<1){
      const side=Math.hypot(dx*t-px,dz*t-pz)
      const h=MathUtils.lerp(camera.position.y,r.y+(low(r)?.24:1.18),t)-y
      visibility=Math.min(visibility,Math.max(ease(side,.12,.29),ease(h,1.60,1.88)))
    }
    view.fade=ease(distance,.42,1.62)*(.4+.6*visibility)
    return view
  }

  function aim(state,action,yaw=state.player.yaw,pitch=neutral){
    place(state,yaw,pitch)
    const {player:p,rival:r}=state
    const ground=action==='slide'||action==='spike'
    const reach=skills[action]?.range??convergence
    const obstacle=ray.intersectBox(block,ledge)?ray.origin.distanceTo(ledge):Infinity
    const floor=axis.y<-.001?-ray.origin.y/axis.y:Infinity
    const nearest=Math.min(obstacle,floor)
    const ahead=v=>(v.x-p.x)*forward.x+(v.z-p.z)*forward.z
    const result=v=>({x:v.x,z:v.z,yaw:Math.atan2(v.x-p.x,p.z-v.z)})
    // Test the same upright or prone target volume as the 2D arena,
    // ignoring a target behind the caster or behind solid scenery.
    const depth=((r.x-ray.origin.x)*axis.x+(r.z-ray.origin.z)*axis.z)/(axis.x**2+axis.z**2)
    if(depth>0&&depth<=nearest&&ahead(r)>.05){
      ray.at(depth,point)
      const lateral=Math.hypot(point.x-r.x,point.z-r.z),radius=FROST_RULES.rival.radius
      const y=point.y-r.y,top=low(r)?.56:1.9
      if(lateral<=radius&&y>=0&&y<=top){
        if(ground){
          const hit=result(r)
          if(action==='slide')hit.target='rival'
          return hit
        }
        // Shoot through the sight at this depth, not at the centre
        // of the rival. Fade parallax correction at the silhouette.
        const w=(1-ease(lateral,.65*radius,radius))*ease(y,0,.1)*(1-ease(y,top-.1,top))
        const side=(point.x-p.x)*right.x+(point.z-p.z)*right.z
        yaw+=w*Math.atan2(side,Math.max(.46,ahead(point)))
      }
    }
    if(ground&&Number.isFinite(nearest)){
      ray.at(nearest,point)
      if(obstacle<=floor)point.clamp(block.min,block.max)
      if(ahead(point)>.05)return result(point)
    }
    return {x:p.x+reach*Math.sin(yaw),z:p.z-reach*Math.cos(yaw),yaw}
  }
  // Return only a horizontal camera correction. Test the silhouette at
  // the current sight height so a prone target never pulls a high aim down.
  function assistYawError(state,yaw,pitch){
    const {player:p,rival:r}=state
    if(state.phase!=='active'||r.hp<=0)return 0
    const dx=r.x-p.x,dz=r.z-p.z,distance=Math.hypot(dx,dz)
    if(distance<.5||distance>skills.slide.range)return 0
    place(state,yaw,pitch)
    const ahead=dx*forward.x+dz*forward.z,side=dx*right.x+dz*right.z
    if(ahead<=0)return 0
    const depth=((r.x-ray.origin.x)*axis.x+(r.z-ray.origin.z)*axis.z)/(axis.x**2+axis.z**2)
    if(depth<=0)return 0
    ray.at(depth,point)
    const top=r.y+(low(r)?.56:1.9)
    const sidePadding=depth*assistSideSlope, heightPadding=depth*assistHeightSlope
    if(Math.hypot(point.x-r.x,point.z-r.z)>FROST_RULES.rival.radius+sidePadding||
      point.y<r.y-heightPadding||point.y>top+heightPadding)return 0
    target.set(r.x,clamp(point.y,r.y+.01,top-.01),r.z)
    towardTarget.subVectors(target,camera.position)
    const sightDistance=towardTarget.length()
    ray.set(camera.position,towardTarget.normalize())
    if(ray.intersectBox(block,ledge)&&camera.position.distanceTo(ledge)<sightDistance)return 0

    // The offset shoulder converges at a fixed depth. Rotating the
    // player directly toward the rival would leave close targets off-centre.
    const offset=(pivot.x-p.x)*right.x+(pivot.z-p.z)*right.z
    const slope=offset/convergence
    return Math.atan2(side,ahead)+Math.atan(slope)-Math.asin(clamp(offset/(distance*Math.hypot(1,slope)),-1,1))
  }
  return {place,aim,assistYawError}
}
