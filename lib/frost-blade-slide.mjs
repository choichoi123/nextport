import * as T from 'three'
import { FROST_RULES,sampleFrostSlide } from './playground-frost.mjs'
import { splinter,makeRibbon } from './frost-blade-fx.mjs'

const smooth=T.MathUtils.smoothstep
const {slide}=FROST_RULES.skills
const {slideCut}=FROST_RULES.hiddenSkills

function iceTrack(scene,shape,ice){
  const segments=96
  const geometry=new T.PlaneGeometry(1,1,segments,1)
  const material=new T.ShaderMaterial({
    uniforms:{gain:{value:1},limit:{value:1},foot:{value:0}},
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec2 p;
      void main(){p=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
      uniform float gain,limit,foot;
      void main(){
        if(p.x>limit) discard;
        float side=abs(p.y-.5)*2.;
        float flow=sin(66.*p.y+7.*p.x+sin(18.*p.x));
        float vein=pow(.5+.5*flow,9.);
        float fault=abs(sin(35.*p.x+p.y*3.+.6*sin(8.*p.y+17.*p.x)));
        float glint=exp(-abs(p.x-foot)*10.);
        float edge=exp(-abs(side-.92)*42.)+exp(-abs(limit-p.x)*240.);
        float cracks=exp(-fault*38.);
        vec3 rgb=mix(vec3(.07,.36,.67),vec3(.12,.69,.93),side*side);
        rgb+=vec3(.62,.94,1.)*(.18*vein+.26*cracks+.77*edge+.43*glint);
        gl_FragColor=vec4(rgb,gain*(.83+.13*side));
      }`,
  })
  const track=new T.Mesh(geometry,material)
  const ridges=new T.InstancedMesh(shape,ice,90)
  track.name='Slide track'
  track.frustumCulled=ridges.frustumCulled=false
  scene.add(track,ridges)
  const dummy=new T.Object3D()
  let lastPath,points
  function bake(path){
    lastPath=path
    points=Array.from({length:segments+1},(_,i)=>sampleFrostSlide(path,i/segments))
    const pos=geometry.attributes.position
    points.forEach((v,i)=>{
      const from=points[Math.max(0,i-1)],to=points[Math.min(segments,i+1)]
      v.yaw=Math.atan2(to.x-from.x,to.z-from.z)
      for(let j=0;j<2;j++){
        const w=(j?1:-1)*(.43+.009*Math.sin(i*19+j))
        pos.setXYZ(j*(segments+1)+i,v.x+w*Math.cos(v.yaw),v.y+.025,v.z-w*Math.sin(v.yaw))
      }
    })
    pos.needsUpdate=true
  }
  return (state,cast,t)=>{
    const {slidePath:path,slideProgress:foot}=state
    const mode=cast?.player.mode
    const cutting=mode==='slideCut'
    const length=path?Math.hypot(path.targetX-path.startX,path.targetZ-path.startZ):0
    const age=cutting?t:path?state.now-path.endsAt:Infinity
    const gain=1-smooth(age,85,425)
    track.visible=ridges.visible=(mode==='slide'||cutting)&&length>.025&&gain>0
    if(!track.visible)return
    if(path!==lastPath)bake(path)
    // Reveal the full destination during windup. A cancel cuts off the
    // untraveled section immediately; only the ice underfoot dissolves.
    const limit=cutting?foot:Math.max(.01,smooth(t,0,slide.windup))
    material.uniforms.gain.value=gain
    material.uniforms.limit.value=limit
    material.uniforms.foot.value=foot
    const n=Math.min(45,Math.ceil(length*6))
    let count=0
    for(let i=0;i<n;i++) for(const side of [-1,1]){
      const u=(i+.5+side*.22)/n
      if(u>limit)continue
      const p=points[Math.round(u*segments)],a=p.yaw
      const edge=side*(.406+.035*Math.cos(27*i))
      dummy.position.set(p.x+edge*Math.cos(a),p.y+.027,p.z-edge*Math.sin(a))
      dummy.rotation.set(-.58+.21*Math.sin(i*7),a+side*.24,i,'YXZ')
      const wake=1+.75*Math.exp(-18*Math.abs(u-foot))
      dummy.scale.set(.57,.65,.12+.052*(i%4)).multiplyScalar(wake*gain)
      dummy.updateMatrix()
      ridges.setMatrixAt(count++,dummy.matrix)
    }
    ridges.count=count
    ridges.instanceMatrix.needsUpdate=true
  }
}

function makeClaws(actor,shape,ice){
  const steps=32
  const sides=[actor.hand,actor.leftHand].map(socket=>{
    const claw=new T.InstancedMesh(shape,ice,11),dummy=new T.Object3D()
    claw.frustumCulled=false
    for(let i=0;i<11;i++){
      const a=i*2.4,r=i?.06:0
      const x=r*Math.sin(a),y=r*Math.cos(a)
      dummy.position.set(x,y,-i*.012)
      dummy.rotation.set(-3.6*y,x*3.6,a)
      dummy.scale.set(i?.6:1.33,i?1.24:1.7,i?.23+.135*(i%5):1.03)
      dummy.updateMatrix()
      claw.setMatrixAt(i,dummy.matrix)
    }
    const trace=makeRibbon(steps)
    socket.add(claw)
    actor.root.add(trace)
    return {socket,claw,trace,poses:[]}
  })
  // Cache the two trajectories in actor space. The hands and ribbons
  // rotate with the figure when it faces a different direction.
  for(let t=0;t<=slideCut.duration;t+=10){
    actor.pose(t,null,0,'slideCut')
    for(const {socket,poses} of sides){
      poses.push([.06,1.18].map(z=>actor.root.worldToLocal(socket.localToWorld(new T.Vector3(0,0,z)))))
    }
  }
  actor.pose(-1,null)
  const tmp=new T.Vector3()
  return (cast,t)=>{
    const active=cast?.player.mode==='slideCut'
    const hit=slideCut.windup
    const power=active?smooth(t,184,hit-92)*(1-smooth(t,hit+85,691)):0
    for(const {claw,trace,poses} of sides){
      claw.visible=power>.001
      claw.scale.setScalar(Math.max(.001,power))
      trace.visible=active && t>hit-126 && t<hit+193
      if(!trace.visible)continue
      const end=Math.min(t,hit+62),start=Math.max(hit-140,t-197)
      const attr=trace.geometry.attributes.position
      for(let i=0;i<=steps;i++){
        const index=T.MathUtils.lerp(start,end,i/steps)/10,j=Math.floor(index)
        for(let k=0;k<2;k++){
          tmp.lerpVectors(poses[j][k],poses[j+1][k],index-j)
          attr.setXYZ((1-k)*(steps+1)+i,tmp.x,tmp.y,tmp.z)
        }
      }
      trace.material.uniforms.gain.value=1.14*(1-smooth(t,hit+32,hit+193))
      attr.needsUpdate=true
    }
  }
}

export function createFrostSlide(scene,actor){
  const shape=splinter(4)
  const ice=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide})
  const track=iceTrack(scene,shape,ice),claws=makeClaws(actor,shape,ice)
  return (state,cast,t)=>{
    track(state,cast,t)
    claws(cast,t)
  }
}
