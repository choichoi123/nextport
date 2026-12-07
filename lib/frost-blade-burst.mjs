import { stepBlade } from './frost-blade-drill.mjs'
import * as T from 'three'
import { FROST_RULES } from './playground-frost.mjs'
import { splinter,splinterTip,starTexture } from './frost-blade-fx.mjs'

const rule=FROST_RULES.skills.burst
const smooth=T.MathUtils.smoothstep
const forward=new T.Vector3(0,0,1)
const glow={transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}
const coreCount=19
// Decorative tips: fraction along the bolt, rise, sideways drift, size.
const spray=[[.65,.34,-.12,.29],[.86,.53,.02,.48],[.95,.38,.14,.32]]

// Sample before the normal scene pose. A skipped packet or a backwards
// seek must aim at the chest at contact, not at its current position.
export function createShardSampler(jacton,louise){
  const cache=new WeakMap()
  const chest=jacton?.root.getObjectByName('chest')
  return cast=>{
    if(cast?.player.mode!=='burst')return null
    if(cache.has(cast))return cache.get(cast)
    const hits=[]
    let frame=cast
    for(let j=0;j<rule.packetDamage.length;j++){
      frame=stepBlade(frame,j?rule.packetInterval:rule.windup)
      const ev=frame.playerImpacts?.[0]
      if(ev?.action!=='burst'||ev.hitIndex!==j+1)break
      const point=new T.Vector3(ev.x,ev.y+1.17,ev.z)
      if(chest){
        const r=frame.rival
        jacton.root.position.set(r.x,r.groundY,r.z)
        jacton.root.rotation.y=Math.PI-r.yaw
        jacton.pose(frame,cast,louise)
        chest.localToWorld(point.set(0,.08,0))
      }
      hits.push({point,upper:Math.max(ev.y+1.17,point.y)})
      if(ev.finalHit)break
    }
    cache.set(cast,hits)
    return hits
  }
}

// Layer a core, a torn spiral and thin striations along the bolt.
const pulseMaterial=()=>new T.ShaderMaterial({
  ...glow,side:T.DoubleSide,uniforms:{power:{value:0}},
  vertexShader:`varying vec2 p;
    void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float power;varying vec2 p;
    void main(){
      float spiral=pow(.5+.5*sin(p.x*18.85+p.y*8.),20.);
      float strand=pow(.5+.5*cos(p.x*132.+p.y*4.),12.);
      float a=(.19+.67*spiral+.32*strand)*power;
      gl_FragColor=vec4(vec3(.18,.64,1.)+spiral*.25,a*sin(3.14*p.y));
    }`,
})

function makeShot(scene,shape,ice){
  const group=new T.Group()
  const shards=new T.InstancedMesh(shape,ice,coreCount+spray.length)
  const rays=new T.Mesh(new T.CylinderGeometry(.27,.05,1,40,1,true)
    .rotateX(Math.PI/2).translate(0,0,.5),pulseMaterial())
  // One interrupted pressure ring per shot. Its axis follows the shot in 3D.
  const ring=new T.Mesh(new T.TorusGeometry(1,.016,6,72,5.18),
    new T.MeshBasicMaterial({...glow,color:0x95f7ff}))
  group.add(shards,rays,ring)
  scene.add(group)
  shards.frustumCulled=false
  return {group,rays,shards,ring}
}

export function createFrostBurst(scene,actor){
  const group=new T.Group()
  scene.add(group)
  const shape=splinter(3),ice=new T.MeshBasicMaterial({
    vertexColors:true,side:T.DoubleSide,toneMapped:false,
  })
  const crown=new T.InstancedMesh(shape,ice,9)
  crown.frustumCulled=false
  const flash=new T.Sprite(new T.SpriteMaterial({...glow,map:starTexture()}))
  group.add(crown,flash)
  const shots=rule.packetDamage.map(()=>makeShot(group,shape,ice))
  // The following packets reuse the first packet's shader variants.
  shots[0].group.name='Shard first shot'
  const dummy=new T.Object3D(),dir=new T.Vector3()
  const up=new T.Vector3(),side=new T.Vector3(),inverse=new T.Quaternion()
  const launchPoints=shots.map((_,i)=>{
    actor.pose(rule.windup+i*rule.packetInterval-22,null,0,'burst')
    const from=actor.hand.getWorldPosition(new T.Vector3())
    return actor.root.worldToLocal(from)
  })
  actor.pose(-1,null)
  const fallback=createShardSampler(),tip=new T.Vector3()
  return (state,cast,t,event,camera,watching,shardHits)=>{
    group.visible=cast?.player.mode==='burst'&&t>20 && t<560
    if(!group.visible)return
    const hits=shardHits??fallback(cast)
    actor.hand.getWorldPosition(flash.position)
    const {player:p}=state
    const energy=smooth(t,40,175)*(1-smooth(t,345,480))
    const pressure=smooth(t,190,236)*(1-smooth(t,324,388))
    flash.scale.setScalar(.27*energy+.72*pressure)
    crown.position.copy(flash.position)
    crown.rotation.y=Math.PI-p.yaw
    for(let i=0;i<crown.count;i++){
      const a=i*2.4+t*.011, x=Math.sin(a),y=Math.cos(a)
      dummy.position.set(.065*x,.065*y,-.04)
      dummy.rotation.set(-.26*y,.26*x,a)
      dummy.scale.set(.35,.45,.26+.075*(i%3)).multiplyScalar(energy)
      dummy.updateMatrix()
      crown.setMatrixAt(i,dummy.matrix)
    }
    crown.instanceMatrix.needsUpdate=true
    for(let j=0;j<shots.length;j++){
      const {group:shot,shards,rays,ring}=shots[j]
      const hit=hits[j],age=t-rule.windup-j*rule.packetInterval
      shot.visible=!!(hit||!j) && age>=-35 && age<208
      if(!shot.visible)continue
      actor.root.localToWorld(shot.position.copy(launchPoints[j]))
      if(hit)dir.copy(hit.point)
      else dir.set(p.x+Math.sin(p.yaw)*rule.range,p.y+1.20,p.z-Math.cos(p.yaw)*rule.range)
      dir.sub(shot.position)
      const length=dir.length()
      shot.quaternion.setFromUnitVectors(forward,dir.normalize())
      const flight=smooth(age,-36,0),tail=1-smooth(age,22,180)
      const spread=smooth(age,-33,180)
      ring.rotation.z=j*1.74+1.5*spread
      ring.scale.setScalar(.105+.40*spread)
      ring.position.z=(.11+.66*spread)*length
      ring.material.opacity=flight*tail*.73
      rays.rotation.z=j*2.41+spread*1.85
      rays.scale.z=length*flight
      rays.material.uniforms.power.value=flight*tail
      for(let i=0;i<coreCount;i++){
        const a=i*2.39996+j*.62
        const frac=i?.39+.61*(i*11%19)/19:1
        const rad=i?(.05+.07*(i%5)+spread*.32)*flight*frac:0
        const size=tail*(i===0?.92:i<7?.47:.23)*flight
        const len=size*Math.min(1.1,length)
        dummy.position.set(Math.cos(a)*rad,Math.sin(a)*rad,frac*flight*length-len*.88)
        dummy.rotation.set(-Math.sin(a)*rad,Math.cos(a)*rad,a+.26*spread)
        dummy.scale.set(size*.93,size*1.30,len)
        if(!i){
          tip.fromArray(splinterTip).multiply(dummy.scale).applyQuaternion(dummy.quaternion)
          dummy.position.set(0,0,flight*length).sub(tip)
        }
        dummy.updateMatrix()
        shards.setMatrixAt(i,dummy.matrix)
      }
      // The shot's rotation can roll near -Z. Resolve world up in its
      // local frame so the extra shards always peel upward from the bolt.
      up.set(0,1,0).applyQuaternion(inverse.copy(shot.quaternion).invert())
      side.crossVectors(up,forward).normalize()
      const lift=1+.45*smooth(age,-8,120)
      for(let i=0;i<spray.length;i++){
        const [reach,rise,drift,weight]=spray[i]
        // Keep the three decorative shards high as the core dives to
        // meet a crouched or reclining target.
        const extra=hit?Math.max(0,hit.upper-T.MathUtils.lerp(shot.position.y,hit.point.y,reach)):0
        dir.set(0,0,reach*length+.1*spread)
          .addScaledVector(up,rise*lift+extra)
          .addScaledVector(side,(drift+.055*Math.sin(j*2.4+i))*lift)
        const size=weight*tail*flight
        const len=size*Math.min(1.25,dir.length())
        dummy.position.copy(dir).multiplyScalar(flight)
        dir.normalize()
        dummy.position.addScaledVector(dir,-.96*len)
        dummy.quaternion.setFromUnitVectors(forward,dir)
        dummy.rotateZ(i*1.9+j*.79+spread*.6)
        dummy.scale.set(size,size*1.24,len)
        dummy.updateMatrix()
        shards.setMatrixAt(coreCount+i,dummy.matrix)
      }
      shards.instanceMatrix.needsUpdate=true
    }
  }
}
