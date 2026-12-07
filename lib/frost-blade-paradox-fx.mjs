import * as T from 'three'
import { FROST_RULES,advanceParadoxLeap } from './playground-frost.mjs'

const {paradox,platform}=FROST_RULES
const apex=paradox.windup+paradox.leapDuration/2
const ease=T.MathUtils.smoothstep

// The centre follows a curve in 3D. Only its width faces the camera,
// so the steep part of the plunge stays legible in side view.
const streakVertex=`
attribute float travel;
uniform vec2 approach;
varying vec2 st;
void main(){
  st=uv;
  vec4 v=modelMatrix*vec4(position,1.);
  v.xz+=approach*travel;
  v=viewMatrix*v;
  v.x+=uv.y;
  gl_Position=projectionMatrix*v;
}`
const streakFragment=`
varying vec2 st;
uniform vec3 tint;
uniform float cursor,gain,span;
void main(){
  float age=cursor-st.x;
  if(age<0.)discard;
  float taper=sqrt(max(.001,sin(3.14159*st.x)));
  float w=st.y/(span*taper);
  float ink=1.-smoothstep(.02,.50,abs(w-.19));
  float hot=exp(-23.*abs(w));
  float rim=exp(-19.*abs(w+.46+.24*sin(9.*st.x)));
  float glow=exp(-3.8*abs(w));
  vec3 color=tint*(.04+1.45*glow+.94*rim)+vec3(.84,.44,.69)*hot;
  float body=min(1.,ink+.74*rim+.81*glow);
  gl_FragColor=vec4(color,body*gain*(1.-smoothstep(.83,1.65,age)));
  #include <colorspace_fragment>
}`

function streaks(name,tint,span,count,point){
  const pos=[],uv=[],travel=[],indices=[],v=new T.Vector3(),steps=32
  for(let i=0;i<count;i++)for(let j=0;j<=steps;j++){
    const u=j/steps, k=pos.length/3
    const offset=point(v,u,i)
    for(const y of [-span,span]){
      pos.push(v.x,v.y,v.z)
      uv.push(u,y)
      travel.push(offset)
    }
    if(j)indices.push(k-2,k-1,k,k-1,k+1,k)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('travel',new T.Float32BufferAttribute(travel,1))
  g.setIndex(indices)
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    vertexShader:streakVertex,fragmentShader:streakFragment,
    uniforms:{tint:{value:tint},span:{value:span},approach:{value:new T.Vector2()},
      gain:{value:0},cursor:{value:0}},
    side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,
  }))
  mesh.name=name
  mesh.frustumCulled=false
  return mesh
}

function impact(tint){
  const mesh=new T.Mesh(new T.PlaneGeometry(3.4,3.4),new T.ShaderMaterial({
    uniforms:{tint:{value:tint},front:{value:0},gain:{value:0},
      ledge:{value:new T.Vector4(platform.x,platform.z,platform.width/2,platform.depth/2)}},
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 p;
      varying vec3 world;
      void main(){
        p=position.xy;
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      varying vec3 world;
      uniform vec3 tint;
      uniform float front,gain;
      uniform vec4 ledge;
      void main(){
        bool raised=all(lessThanEqual(abs(world.xz-ledge.xy),ledge.zw));
        if(raised!=(world.y>.5))discard;
        float r=length(p),a=atan(p.y,p.x+.00001);
        float sector=11.*a/6.28318;
        float ray=floor(sector+.5);
        float phase=ray*7.8;
        float zig=abs(fract(r*3.7+phase)-.5)-.25;
        float stem=(sector-ray-.16*sin(phase))*r*.57+.13*zig;
        float branch=max(0.,r-.48-.2*cos(phase));
        float d=min(abs(stem),abs(stem+.34*branch)+.025*branch);
        float end=1.05+.24*sin(phase);
        float vein=(1.-smoothstep(end*.59,end,r))*exp(-26.*d);
        float ripple=exp(-34.*abs(r-front+.035*sin(7.*a)))*(.47+.32*sin(4.*a));
        float light=vein+ripple+exp(-8.*r);
        vec3 color=tint*(.04+light)+.74*vec3(1.,.53,.8)*pow(min(1.,light),5.);
        float mask=(1.-smoothstep(front,front+.1,r))*gain;
        gl_FragColor=vec4(color,mask*min(1.,light*2.));
        #include <colorspace_fragment>
      }`,
  }))
  mesh.rotation.x=-Math.PI/2
  mesh.name='Paradox impact'
  return mesh
}

export function createParadoxSlam(scene,jacton,tint){
  const root=new T.Group(),base=new T.Vector3(),tip=new T.Vector3()
  // Unit travel yields the remaining fraction at each sample. From
  // the apex down, the leap height is relative to the landing level.
  const sample={mode:'paradoxLeap',modeSince:paradox.windup,
    paradoxTakeoff:{x:1,y:0,z:0},paradoxLanding:{x:0,y:0,z:0}}
  const plunge=streaks('Paradox descent',tint,.26,1,(v,u)=>{
    const ms=T.MathUtils.lerp(apex,paradox.impact,u)
    advanceParadoxLeap(sample,ms)
    jacton.sampleParadoxEdge(sample,ms,base,tip)
    v.copy(tip)
    v.y+=sample.y
    return sample.x
  })
  const ground=impact(tint)
  ground.position.set(tip.x,.026,tip.z)
  const jets=streaks('Paradox rise',tint,.097,11,(v,u,i)=>{
    const a=i*2.399+.32*u*u
    const r=.21+.1*Math.sin(i*4.13)+.68*(1-(1-u)**3)
    v.set(r*Math.cos(a),u*(1.18+.71*Math.sin(i*5.79)),r*Math.sin(a))
    return 0
  })
  jets.position.copy(ground.position)
  root.add(plunge,ground,jets)
  scene.add(root)
  return (r,ms,launched)=>{
    const dt=ms-paradox.impact
    root.visible=ms>apex&&dt<390&&!!r.paradoxLanding&&
      (r.mode==='paradoxLeap'||r.mode==='paradoxMiss'||r.mode==='paradoxSlash')
    if(!root.visible)return
    const from=r.paradoxTakeoff,to=r.paradoxLanding
    root.position.set(to.x,to.y,to.z)
    root.rotation.y=Math.PI-r.yaw
    plunge.visible=dt<130
    if(plunge.visible){
      const u=plunge.material.uniforms
      u.approach.value.set(from.x-to.x,from.z-to.z)
      u.cursor.value=(ms-apex)/(paradox.impact-apex)
      u.gain.value=1-ease(dt,15,130)
    }
    ground.visible=dt>=0
    if(ground.visible){
      const u=ground.material.uniforms
      u.front.value=.27+1.24*(1-(1-dt/390)**3)
      u.gain.value=1-ease(dt,150,390)
    }
    jets.visible=launched&&r.mode==='paradoxSlash'&&dt>=0&&dt<260
    if(jets.visible){
      const u=jets.material.uniforms
      u.cursor.value=.12+dt/128
      u.gain.value=.91*(1-ease(dt,92,260))
    }
  }
}
