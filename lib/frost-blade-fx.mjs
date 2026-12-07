import * as T from 'three'
import { stepBlade,actions, blade, thawDuration } from './frost-blade-drill.mjs'
import { FROST_RULES } from './playground-frost.mjs'

const fade=(x,a,b)=>T.MathUtils.smoothstep(x,a,b)
export const splinterTip=Object.freeze([-.022,0,.96])

// Horizontal section of frostArcMissReason, in the figure's +Z frame.
export function bladeBoundary({sideReach=0,halfAngle,range,radius}=blade){
  if(!halfAngle && !radius)radius=range
  if(radius)return Array.from({length:96},(_,i)=>[radius*Math.sin(i*Math.PI/48),radius*Math.cos(i*Math.PI/48)])
  const half=[[sideReach,0]]
  for(let i=0;i<=40;i++){
    const a=halfAngle*(1-i/40)
    half.push([sideReach+range*Math.sin(a),range*Math.cos(a)])
  }
  return [...half.map(([x,z])=>[-x,z]),...half.reverse()]
}

function makeBoundary(scene,skill){
  const points=bladeBoundary(skill).map(([x,z])=>new T.Vector2(x,z))
  const geometry=new T.ShapeGeometry(new T.Shape(points)).rotateX(Math.PI/2)
  const area=new T.Mesh(geometry,new T.MeshBasicMaterial({
    color:0x4cbdff,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide,toneMapped:false,
  }))
  area.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(points.map(p=>new T.Vector3(p.x,.002,p.y))),
    new T.LineBasicMaterial({color:0x81eaff,transparent:true,opacity:.79,toneMapped:false})))
  scene.add(area)
  let previous
  return (cast,watching,origin,opener)=>{
    area.visible=watching&&(opener?skill===blade:
      cast?.player.skill===skill || (skill===blade && cast?.player.skill?.cancelDry===true))
    if(!area.visible)return
    if(origin && skill===FROST_RULES.skills.ultimate) {
      area.position.set(origin.x,origin.y+.012,origin.z)
      previous=null
      return
    }
    if(cast===previous)return
    previous=cast
    const p=opener?cast.player:stepBlade(cast,cast.player.skill.windup).player
    if(skill.radius)area.position.set(p.targetX,p.targetY+.012,p.targetZ)
    else area.position.set(p.x,p.y+.012,p.z)
    area.rotation.y=Math.PI-cast.player.yaw
  }
}
export function splinter(seed=0) {
  const geo=new T.BufferGeometry(), vertices=[], colors=[]
  const palette=[0x2784d9,0x70ecff,0xb9fcff,0x397ad0,0xdafdff,0x56abf3,0x9aecff]
  const ring=(z,x,y,offset=0)=>[[x+offset,0,z],[offset,y,z+.045],[-x+offset,0,z+.013],[offset,-y,z-.01]]
  const rings=[ring(-.105,.005,.004),ring(.11,.092,.046),ring(.23,.068,.039,.012),ring(.62,.048,.026),Array(4).fill(splinterTip)]
  function tri(a,b,c,tint) {
    const color=new T.Color(palette[(tint+seed)%palette.length])
    vertices.push(...a,...b,...c)
    for(const p of [a,b,c]) colors.push(...color.clone().lerp(new T.Color(0xe5ffff),p[2]>.9?.8:0).toArray())
  }
  for(let r=1;r<rings.length;r++) for(let i=0;i<4;i++) {
    const a=rings[r-1],b=rings[r],j=(i+1)%4
    tri(a[i],a[j],b[i],i*2+r)
    if(r<rings.length-1)tri(b[i],a[j],b[j],i*2+r+2)
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  return geo
}

export function makeRibbon(count) {
  const geo=new T.PlaneGeometry(1,1,count,1)
  const material=new T.ShaderMaterial({
    side:T.DoubleSide, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    uniforms:{gain:{value:1}},
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;
    uniform float gain;
    void main(){
      float t=st.x, v=st.y;
      float border=.83+.025*sin(6.*t);
      float edge=abs(v-border);
      float band=exp(-edge*15.)+.35*exp(-edge*6.);
      float vein=pow(.5+.5*sin(56.*v+10.*t+sin(9.*t)),14.);
      float veil=smoothstep(.0,.32,v)*(1.-smoothstep(.78,.96,v));
      float threads=.25*exp(-abs(v-.95+.024*sin(7.*t))*100.)+.25*exp(-abs(v-.33-t*.09)*80.);
      vec3 rgb=vec3(.04,.36,1.)*veil*(.56+.4*vein)+vec3(.28,.94,1.)*(band+threads)
              +vec3(.92,1.,1.)*exp(-edge*74.);
      gl_FragColor=vec4(rgb*gain*smoothstep(0.,.65,t),1.);
    }`,
  })
  const mesh=new T.Mesh(geo,material)
  mesh.frustumCulled=false
  return mesh
}

// Capture the animated wrist once. A ribbon sample is transformed by the
// actual lunge at the same timestamp, including obstruction at close range.
export function createBladeFx(scene,actor) {
  const count=32, ribbon=makeRibbon(count)
  const boundaries=actions.filter(key=>key!=='slide').map(key=>makeBoundary(scene,FROST_RULES.skills[key]))
  boundaries.push(makeBoundary(scene,FROST_RULES.hiddenSkills.slideCut))
  scene.add(ribbon)
  const ice=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  const shape=splinter(), sword=new T.Group()
  sword.name='Crystal sword'
  ribbon.name='Crystal ribbon'
  actor.hand.add(sword)
  const main=new T.Mesh(shape,ice)
  sword.add(main)
  main.add(new T.LineSegments(new T.EdgesGeometry(shape,18),new T.LineBasicMaterial({color:0xdcffff,transparent:true,opacity:.72})))
  for(let i=0;i<8;i++) {
    const x=Math.cos(i*2.4),y=Math.sin(i*2.4), spur=new T.Mesh(shape,ice)
    spur.position.set(.055*x,.035*y,-.016*i)
    spur.rotation.set(-.22*y,.29*x,i)
    spur.scale.set(.39,.37,.19+.10*(i%3))
    sword.add(spur)
  }
  const glow=new T.PointLight(0x79eaff,0,1.5,1.5)
  scene.add(glow)
  const shell=ice.clone()
  shell.transparent=true
  const fragments=new T.InstancedMesh(shape,ice,48), freeze=new T.InstancedMesh(shape,shell,31)
  scene.add(fragments,freeze)
  fragments.frustumCulled=freeze.frustumCulled=false
  const flare=new T.Sprite(new T.SpriteMaterial({map:starTexture(),blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}))
  scene.add(flare)
  const root=actor.root
  const track=[]
  for(let t=0;t<=blade.duration;t+=10) {
    actor.pose(t,null)
    actor.hand.updateWorldMatrix(true,false)
    track.push([.14,1.10].map(z=>new T.Vector3(0,0,z).applyMatrix4(actor.hand.matrixWorld)))
  }
  actor.pose(-1,null)
  const dummy=new T.Object3D(),tmp=new T.Vector3(),worldTrack=[]
  let lastCast
  function setTrack(cast) {
    lastCast=cast
    let s=cast
    for(let i=0;i<track.length;i++) {
      const p=s.player
      dummy.rotation.set(0,Math.PI-p.yaw,0)
      dummy.position.set(p.x,p.y,p.z)
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      worldTrack[i]=track[i].map(v=>v.clone().applyMatrix4(dummy.matrix))
      s=stepBlade(s,10)
    }
  }
  function updateTrail(t,cast) {
    ribbon.visible=t>=160 && t<510
    if(!ribbon.visible)return
    if(cast!==lastCast)setTrack(cast)
    const end=Math.min(362,t),start=Math.max(155,t-205)
    const attr=ribbon.geometry.attributes.position
    for(let i=0;i<=count;i++) {
      const s=(start+(end-start)*i/count)/10,j=Math.floor(s)
      for(let k=0;k<2;k++) {
        tmp.lerpVectors(worldTrack[j][k],worldTrack[j+1][k],s-j)
        attr.setXYZ((1-k)*(count+1)+i,tmp.x,tmp.y,tmp.z)
      }
    }
    attr.needsUpdate=true
    ribbon.material.uniforms.gain.value=1-fade(t,360,505)
  }
  return (state,cast,t,event,camera,watching,shardHits,cancelDry)=>{
    const atOpener=cast?.player.mode==='freeze' && cancelDry && t===0 && event?.cancelDry
    for(const show of boundaries)show(cast,watching,event?.origin,atOpener)
    const action=cast?.player.mode
    const r=state.rival
    const locked=r.mode==='frozen'
    const thaw=r.thawEffect
    const breakAge=thaw?state.now-thaw.at:Infinity
    freeze.visible=locked || breakAge<thawDuration
    if(freeze.visible){
      const breakUp=locked?0:Math.sqrt(breakAge/thawDuration)
      const pos=locked?r:thaw
      const prone=locked?r.freezePose==='down':thaw.down
      shell.opacity=(prone?.53:.71)*(1-breakUp*breakUp)
      for(let i=0;i<freeze.count;i++){
        const a=i*2.4, radius=.30+.06*Math.sin(i)+breakUp*(.42+.21*(i%3))
        const base=prone||i<18?0:.61
        const along=prone?(i%5)*.32-.42:0
        dummy.position.set(pos.x+radius*Math.cos(a)-Math.sin(r.yaw)*along,pos.y+base+breakUp*(2.23-2.02*breakUp),pos.z+radius*Math.sin(a)+Math.cos(r.yaw)*along)
        dummy.rotation.set(-1.53+.15*Math.sin(i)+breakUp*i,.24*Math.cos(i),a)
        dummy.scale.set(1.07,1.61,(.36+.16*(i%5))*(prone?.57:1)).multiplyScalar(1-breakUp*.98)
        dummy.updateMatrix()
        freeze.setMatrixAt(i,dummy.matrix)
      }
      freeze.instanceMatrix.needsUpdate=true
    }
    const power=cancelDry && action==='light' ? (t<cast.player.skill.windup ? fade(t+cast.player.skill.cancelLeadMs,-4,110) : 0) :
      cancelDry && action==='freeze' ? 1-fade(t,0,75) :
      action==='light'?fade(t,-4,110)*(1-fade(t,426,695)):0
    sword.visible=t>=0 && power>.001
    sword.scale.setScalar(Math.max(.001,power))
    glow.intensity=sword.visible?.75*power:0
    if(sword.visible){
      root.updateMatrix()
      glow.position.set(0,.06,.34)
      actor.hand.localToWorld(glow.position)
    }
    updateTrail(action==='light'&&!cancelDry?t:-1,cast)
    const age=event?.damage&&action!=='grab'?state.now-event.at:-1
    fragments.visible=age>=0 && age<470
    flare.visible=age>=0 && age<190
    if(!fragments.visible)return
    const low=action==='spike'||action==='slide'||r.mode==='frozen'&&r.freezePose==='down'
    const contact=action==='burst'&&shardHits?.[event.hitIndex-1]?.point
    if(contact)flare.position.copy(contact)
    else flare.position.set(event.x,event.y+(low?.42:1.20),event.z)
    const {x,y,z}=flare.position
    tmp.subVectors(camera.position,flare.position).normalize()
    flare.position.addScaledVector(tmp,.30)
    flare.scale.setScalar((action==='light'?1:.73)+.38*fade(age,0,90))
    flare.material.opacity=1-fade(age,30,190)
    glow.position.copy(flare.position)
    glow.intensity+=3*(1-fade(age,0,170))
    for(let i=0;i<fragments.count;i++){
      const a=i*2.39996, progress=(age+32)/450
      const f=1-Math.exp(-progress*2.5),size=1-fade(age,140+(i%8)*14,470)
      const dist=(.45+.16*(i%6))*f
      dummy.position.set(x+dist*Math.cos(a),y+dist*Math.sin(i*7.4)*.78-progress**2*.76,z+dist*Math.sin(a))
      dummy.rotation.set(a+4*f,1.9*i,4*f)
      const scale=size*(i%3===0?.19:.072)
      dummy.scale.set(scale,scale*1.35,scale*.67)
      dummy.updateMatrix()
      fragments.setMatrixAt(i,dummy.matrix)
    }
    fragments.instanceMatrix.needsUpdate=true
  }
}

export function starTexture(){
  const data=new Uint8Array(128*128*4)
  for(let i=0;i<128**2;i++){
    const x=(i%128)/64-1,y=Math.floor(i/128)/64-1,r=Math.hypot(x,y)
    const rays=Math.pow(Math.abs(Math.cos(Math.atan2(y,x)*3+.7)),70)
    const v=Math.exp(-r*7)*(1+3*rays)+.95*rays*Math.max(0,1-r)**3
    data.set([Math.min(255,67+v*230),238,255,Math.min(255,v*400)],4*i)
  }
  const tex=new T.DataTexture(data,128,128)
  tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}
