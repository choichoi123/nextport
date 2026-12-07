import * as T from 'three'
import { FROST_RULES,isFrostJactonEnraged,jactonPatternLength } from './playground-frost.mjs'
import { rivalPractice } from './frost-blade-drill.mjs'
import { createParadoxSlam } from './frost-blade-paradox-fx.mjs'
import { createMementoFx } from './frost-blade-memento-fx.mjs'
import { createCutOffFx } from './frost-blade-cut-off-fx.mjs'

const rule=FROST_RULES.reaper
const fade=T.MathUtils.smoothstep
const vertexShader=`
varying vec2 p;
void main(){
  p=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
// Forked filaments taper behind a narrow white-hot edge. Geometry
// follows the wrist in depth, so the stroke foreshortens from the side.
const fragmentShader=`
uniform float cursor,power;
uniform vec3 tint;
varying vec2 p;
void main(){
  float age=cursor-p.x;
  if(age<0.)discard;
  float width=.32+.68*sin(3.14159*p.x);
  float d=(.76-p.y)/width;
  float edge=exp(-abs(d)*43.);
  float glow=exp(-abs(d)*7.);
  float veins=pow(.5+.5*cos(d*82.-10.*p.x-1.3*sin(14.*p.x+12.*d)),8.);
  float tail=exp(-3.*abs(d))*(.33+.52*veins)*smoothstep(-.05,.08,d);
  float ends=smoothstep(0.,.1,p.x)*(1.-smoothstep(.94,1.,p.x));
  float alpha=min(1.,edge+.78*glow+tail)*power*ends*(1.-smoothstep(1.7,3.2,age));
  gl_FragColor=vec4(mix(tint,vec3(1.),edge*.95+veins*.08),alpha);
  #include <colorspace_fragment>
}`

export function createReaperFx(scene,jacton){
  const root=new T.Group(), tint=new T.Color(), base=new T.Vector3(),tip=new T.Vector3()
  scene.add(root)
  const slam=createParadoxSlam(scene,jacton,tint)
  const memento=createMementoFx(scene,jacton,tint)
  const cutOff=createCutOffFx(scene,jacton,tint)
  function stroke(start,side,pose,sample,name){
    const pos=[],uv=[],index=[],steps=36
    let contactY
    for(let i=0;i<=steps;i++){
      const t=i/steps
      sample(pose,start+t*110,base,tip)
      if(t===.5)contactY=(base.y+tip.y)/2
      // At the outer edge (v=.76) the ribbon passes through the tip.
      // Curl the inner edge toward the centre for a readable frontal cut.
      const axis=tip.clone().sub(base)
      axis.x+=side*.1
      axis.y+=.14
      for(const v of [0,1]){
        pos.push(...tip.clone().addScaledVector(axis,(v-.76)*1.42).toArray())
        uv.push(t,v)
      }
      const k=2*i
      if(i<steps)index.push(k,k+1,k+2,k+1,k+3,k+2)
    }
    const shape=new T.BufferGeometry()
    shape.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    shape.setIndex(index)
    const uniforms={cursor:{value:0},power:{value:0},tint:{value:tint}}
    const material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,
      side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true})
    const mesh=new T.Mesh(shape,material)
    mesh.name=name
    root.add(mesh)
    return {start,mesh,uniforms,contactY}
  }
  function strokes(action,name,jactonStep=0){
    const {slashCount,impact,slashHitOffset,slashInterval}=FROST_RULES[action]
    const pose={mode:action+'Slash',jactonStep}
    const sample=action==='paradox'?jacton.sampleParadoxEdge:jacton.sampleReaperEdge
    return Array.from({length:slashCount},(_,i)=>
      stroke(impact+slashHitOffset+i*slashInterval-55,i%2?-1:1,pose,sample,name))
  }
  const reaper=strokes('reaper','Reaper trail')
  const airborne=strokes('reaper','Air Reaper trail',1)
  const rising=strokes('paradox','Paradox trail')
  const all=[reaper,airborne,rising]
  jacton.sampleReaperEdge({mode:'reaperThrust',jactonStep:1},rule.impact,base,tip)
  const airborneThrustY=tip.y
  const spark=new T.OctahedronGeometry(1)
  const mat=new T.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false})
  const motes=new T.InstancedMesh(spark,mat,23)
  const lines=new T.InstancedMesh(spark,mat.clone(),5)
  motes.frustumCulled=lines.frustumCulled=false
  motes.name='Reaper contact'
  lines.name='Reaper thrust'
  scene.add(motes)
  root.add(lines)
  const stamp=new T.Object3D(), dir=new T.Vector3(),axis=new T.Vector3(0,0,1)
  const hot=new T.Color(0xffebff)
  function write(mesh,i,bright){
    stamp.updateMatrix()
    mesh.setMatrixAt(i,stamp.matrix)
    mesh.setColorAt(i,bright?hot:tint)
  }
  return function draw(state,closeup){
    root.visible=motes.visible=false
    const {rival:r,player:p,lastRivalEvent:event,now}=state
    const show=rivalPractice(state)&&!closeup
    const ending=state.phase==='loss'&&(state.paradoxDrill||state.publicDuel)
    const attacking=show&&r.hp>0&&(state.phase==='active'||ending)
    const isParadox=r.mode.startsWith('paradox')||(r.mode==='recover'&&event?.action==='paradox')
    const action=isParadox?'paradox':'reaper'
    const ms=now-(state.jactonCooldowns[action]-FROST_RULES[action].cooldown)
    slam(r,attacking&&isParadox?ms:0,!(ending&&event?.stage==='slam'))
    if(show)tint.setHex(isFrostJactonEnraged(r)?0xff2951:0xba65ff)
    memento(state,attacking&&(state.mementoDrill||state.publicDuel))
    cutOff(state,show&&state.phase==='active')
    if(!show)return
    const thrust=r.mode==='reaperThrust'||r.mode==='reaperMiss'
    const sweep=r.mode==='paradoxSlash'||r.mode==='reaperSlash'||(r.mode==='recover'&&event?.stage==='slash')
    root.visible=(thrust||sweep)&&attacking
    if(root.visible){
      root.position.copy(jacton.root.position)
      root.quaternion.copy(jacton.root.quaternion)
      const cuts=isParadox?rising:r.jactonStep>0?airborne:reaper
      // Let the last stroke fade before the linked attack can turn the root.
      const link=r.jactonStep!=null&&r.jactonStep+1<jactonPatternLength(state)
      const end=FROST_RULES[action].duration
      const elapsed=ending?now-p.modeSince:0
      const power=ending?1-fade(elapsed,0,190):link?1-fade(ms,end-78,end):1
      for(const set of all)for(const {start,mesh,uniforms} of set){
        const t=(ms-elapsed-start)/110
        mesh.visible=sweep&&set===cuts&&t>0&&t<3.25&&power>0
        if(!mesh.visible)continue
        uniforms.cursor.value=t
        uniforms.power.value=power*(1-fade(t,1.72,3.25))
      }
      lines.visible=!isParadox&&ms>110&&ms<300
      if(lines.visible){
        jacton.sampleReaperEdge(r,Math.min(ms,rule.impact),base,tip)
        stamp.quaternion.identity()
        lines.material.opacity=.79*fade(ms,110,210)*(1-fade(ms,245,300))
        for(let i=0;i<lines.count;i++){
          const len=(r.reaperStationary?.24:.58)*(1-i*.12)
          stamp.position.copy(tip)
          stamp.position.x-=.04+i*.027
          stamp.position.y+=Math.sin(i*2.6)*.067
          stamp.position.z-=len+.09*i
          stamp.scale.set(.008,.009,len)
          write(lines,i,i===1)
        }
        lines.instanceMatrix.needsUpdate=lines.instanceColor.needsUpdate=true
      }
    }
    if(!event?.damage||event.action==='memento'||now-event.at>=245)return
    motes.visible=true
    const t=(now-event.at)/245,w=1-(1-t)**2
    const side=event.strike===2?-1:1
    // Air hits meet the blade at different heights. Keep the contact
    // point on the moving target during the short particle burst.
    let y=event.y+rule.thrustHeight
    if(event.action==='paradox'||event.y>p.groundY){
      const cuts=event.action==='paradox'?rising:airborne
      const height=event.stage==='slam'?.22:event.stage==='thrust'?airborneThrustY:cuts[event.strike-1].contactY
      const lift=p.mode==='ko'?T.MathUtils.lerp(p.y,p.groundY,fade(now-p.modeSince,0,400)):p.y
      y=lift+Math.max(.18,p.groundY+height-event.y)
    }
    motes.position.set(event.x-.15*Math.sin(event.yaw),y,event.z+.15*Math.cos(event.yaw))
    motes.rotation.y=Math.PI-event.yaw
    mat.opacity=1-fade(t,.28,1)
    for(let i=0;i<motes.count;i++){
      const a=i*2.399+event.strike*.73
      dir.set(Math.cos(a)*side,Math.sin(a)-.35*Math.cos(a),.65*Math.sin(i*3.7)).normalize()
      stamp.quaternion.setFromUnitVectors(axis,dir)
      stamp.position.copy(dir).multiplyScalar(.065+w*(.18+.055*(i%7)))
      stamp.position.y-=.27*t*t
      const size=.008+.004*(i%3)
      stamp.scale.set(size,.55*size,(.08+.027*(i%4))*(1-w*.81))
      write(motes,i,i%3===0)
    }
    motes.instanceMatrix.needsUpdate=motes.instanceColor.needsUpdate=true
  }
}
