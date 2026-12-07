import * as T from 'three'
import { FROST_RULES } from './playground-frost.mjs'

const { range, sideReach, halfAngle } = FROST_RULES.skills.freeze
const smooth = T.MathUtils.smoothstep

// The middle strip ends on a straight line. Only the two outer lobes
// describe arcs (frostArcMissReason translates those laterally).
function rim(u) {
  const along = Math.abs(u)*(range*halfAngle+sideReach)
  const angle = Math.max(0,along-sideReach)/range
  return [Math.sign(u)*(Math.min(along,sideReach)+range*Math.sin(angle)),range*Math.cos(angle)]
}

function geometry(position, uv, seed) {
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('seed',new T.Float32BufferAttribute(seed,3))
  return g
}

// All the ice is authored once. Source, radius and release are uniforms,
// so scrubbing the cast does not regenerate geometry or reroll particles.
function crystals() {
  const v=[], uv=[], seeds=[]
  const random=n=>T.MathUtils.euclideanModulo(Math.sin(n*13.71)*52547.31,1)
  for (let i=0;i<80;i++) {
    const edge=i<18
    const u=edge ? (i+.47+.62*(random(i)-.5))/9-1 : 1.95*(random(i)-.5)
    const [x,z]=rim(u)
    const length=edge ? .84+.07*random(i+130) : .09+.71*Math.sqrt(random(i+130))
    const h=edge ? (.26+.39*random(i+260))*(.7+.45*Math.abs(u)) : .086+.22*random(i+260)
    const stretch=Math.abs(u)*.46+1
    for (let j=0;j<4;j++) {
      const phase=i*7+j*2.39996
      const size=j ? h*(.36+.39*random(phase)) : h
      const width=size*.20
      const sx=Math.sin(phase), sz=Math.cos(phase)
      const baseX=x*length+(j ? .24*h*sx : 0)
      const baseZ=z*length+(j ? .14*h*sz : 0)
      const leanX=.35*u*stretch+sx*(j ? .57 : .21)
      const leanZ=.42+sz*(j ? .32 : .14)
      const point=(a,y,r)=>[baseX+y*leanX+r*Math.sin(a),y,baseZ+y*leanZ+r*Math.cos(a)]
      const tip=point(phase,size,width*.16)
      const ring=Array.from({length:5},(_,n)=>{
        const a=n*Math.PI*.4+phase
        return [point(a,0,width),point(a,size*(.53+.13*Math.cos(a)),width*.74)]
      })
      // Keep every point inside the footprint, including long outer tips.
      const inside=([px,,pz])=>{
        const side=Math.max(0,Math.abs(px)-sideReach)
        return side<=pz*Math.tan(halfAngle) && Math.hypot(side,pz)<=range
      }
      if (!inside(tip)||!ring.every(pair=>pair.every(inside))) continue
      for(let n=0;n<5;n++) {
        const [a,b]=ring[n],[c,d]=ring[(n+1)%5]
        for(const p of [a,c,b,b,c,d,b,d,tip]) {
          v.push(...p)
          seeds.push(baseX,baseZ,random(phase+n))
        }
        uv.push(0,0,1,0,0,.63, 0,.63,1,0,1,.63, 0,.63,1,.63,.5,1)
      }
    }
  }
  const g=geometry(v,uv,seeds)
  g.computeVertexNormals()
  return g
}

const fieldGLSL=`
  uniform vec3 zone;
  uniform float growth, melt;
  float border(vec2 p){
    float side=max(0.,abs(p.x)-zone.y*growth);
    return min(zone.x*growth-length(vec2(side,p.y)),p.y*zone.z-side);
  }`

const deck=FROST_RULES.platform
const surfaceGLSL=`
  uniform vec4 platform;
  uniform sampler2D ice;
  uniform float altitude, textured;
  varying vec3 world;
  bool supported(){
    bool elevated=all(lessThan(abs(world.xz-platform.xy),platform.zw));
    return abs(altitude-(elevated ? ${deck.height.toFixed(3)} : 0.))<.1;
  }
  vec3 grain(vec2 p){
    if(textured<.5)return vec3(.08,.51,.73);
    return texture2D(ice,p).rgb;
  }`

function glacier(add) {
  const full=2*(sideReach+range*Math.sin(halfAngle))
  add('Ice shelf',new T.PlaneGeometry(full,range).rotateX(-Math.PI/2).translate(0,.026,range*.5),
    `varying vec3 world;varying vec2 p;
    void main(){
      world=(modelMatrix*vec4(position,1.)).xyz;
      p=position.xz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fieldGLSL+surfaceGLSL+`
    varying vec2 p;
    void main(){
      float d=border(p);
      if(d<0.||!supported())discard;
      vec3 sheet=grain(p*.32+vec2(.37,.12));
      float frost=grain(p.yx*.95+sheet.rg*.09).g;
      float wave=exp(-11.*abs(d-.09*frost));
      vec3 col=sheet*vec3(.83,.89,1.)+.09*vec3(.1,.63,.9)*frost;
      col+=vec3(.64,.9,1.)*(wave+.18*exp(-3.*d));
      float alpha=.91*(1.-melt)*smoothstep(.0,.028,d);
      gl_FragColor=vec4(col,alpha);
    }`,'alpha')
  add('Ice ridge',crystals(),
    fieldGLSL+`
    attribute vec3 seed;
    varying vec3 world,n;
    varying vec2 st;
    varying float facet,flash;
    void main(){
      float d=border(seed.xy);
      float lift=smoothstep(0.,.24,d)*(1.-melt*melt);
      vec3 base=vec3(seed.x,0.,seed.y);
      vec3 p=mix(base,position,lift);
      p.y+=.022;
      n=mat3(modelMatrix)*normal;
      facet=seed.z;st=uv;flash=1.-smoothstep(.06,.43,d);
      world=(modelMatrix*vec4(p,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
    surfaceGLSL+`
    varying vec3 n;varying vec2 st;varying float facet,flash;
    void main(){
      if(!supported())discard;
      vec3 N=normalize(n), V=normalize(cameraPosition-world);
      float rim=pow(1.-abs(dot(N,V)),2.);
      float lit=.5+.5*dot(N,normalize(vec3(.4,.35,.5)));
      vec3 flecks=grain(world.xz*.9+world.y*.42+N.xz*.14);
      float depth=lit*lit*.65+rim*.38+facet*.3;
      vec3 c=mix(vec3(.03,.16,.42),vec3(.42,.94,1.),depth);
      c+=.41*(flecks-vec3(.22,.48,.61));
      float bevel=.5-abs(st.x-.5)-max(0.,st.y-.63)*1.351;
      float glint=exp(-max(0.,bevel)*42.);
      float flare=flash*.28+glint*.56+smoothstep(.54,1.,st.y)*.54;
      gl_FragColor=vec4(mix(c,vec3(.87,1.,1.),min(flare,1.)),1.);
    }`,'solid')
}

// Curved frost streams descend from the glove as the arm unfolds. The
// sparse centre leaves the target's silhouette readable through the spray.
function spray(add) {
  const v=[],uv=[],seeds=[]
  for(let i=0;i<18;i++) {
    const u=(i/17*2-1)*.975
    const [x,z]=rim(u)
    for(let j=0;j<24;j++) {
      for(const [s,w] of [[j,0],[j,1],[j+1,0],[j,1],[j+1,1],[j+1,0]]){
        v.push(x,.34+.22*Math.cos(i*9.7),z)
        uv.push(s/24,w)
        seeds.push(u,i,Math.sin(i*5.4))
      }
    }
  }
  add('Freezing wind',geometry(v,uv,seeds),`
    attribute vec3 seed;
    uniform vec3 source;
    uniform float growth;
    varying vec2 st;varying vec3 tint;
    void main(){
      float u=uv.x*growth;
      st=vec2(u,uv.y-.5);tint=seed;
      vec3 p=mix(source,position,u);
      float bend=sin(u*3.14159);
      p.y+=(.15+.23*seed.z)*bend;
      p.x+=.16*bend*sin(7.*u+seed.y);
      p.y+=st.y*(.20+.45*u);
      p.x+=st.y*seed.z*.21;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,`
    varying vec2 st;varying vec3 tint;
    uniform float growth,drift;
    void main(){
      float age=growth-st.x+drift;
      float f=smoothstep(.0,.04,growth-st.x)*(1.-smoothstep(.19,1.,age));
      float line=st.y+.09*sin(11.*st.x+tint.y);
      float mist=exp(-abs(line)*6.)*(.7+.3*sin(61.*line+9.*age));
      vec3 col=vec3(.19,.67,1.)*mist;
      col+=vec3(.83,1.,1.)*exp(-abs(line)*50.);
      col+=vec3(.52,.92,1.)*.27*exp(-abs(line+.16)*72.);
      gl_FragColor=vec4(col,f*(.23+.57*abs(tint.x))*smoothstep(.0,.06,st.x));
    }`,'add')
}

function glints(add) {
  const v=[],uv=[],seeds=[]
  for(let i=0;i<90;i++) {
    const [x,z]=rim(Math.sin(29.51*i)*.92)
    const distance=.18+.79*(.5+.5*Math.cos(i*18.27))
    for(const [s,t] of [[0,0],[1,0],[0,1],[1,0],[1,1],[0,1]]) {
      v.push(x*distance,.15+1.35*(.5+.5*Math.cos(4.31*i)),z*distance)
      uv.push(s,t)
      seeds.push(distance,i,i%11===0?.22:.08)
    }
  }
  add('Diamond dust',geometry(v,uv,seeds),`
    attribute vec3 seed;
    uniform float growth,drift,charge,melt;
    uniform vec3 source;
    varying vec2 pt;
    varying float power;
    void main(){
      pt=uv*2.-1.;
      float size;
      vec3 p;
      if(seed.y==0.){
        p=source;size=.78;
        power=charge*(1.-smoothstep(.55,1.,growth));
      }else{
        float dist=seed.x;
        float time=growth-dist+drift;
        p=mix(source,position,smoothstep(0.,dist+.1,growth));
        p.y+=.19*sin(.6*seed.y+growth*3.)+.18*drift;
        size=seed.z;
        power=(.61+.39*sin(time*8.+seed.y))*smoothstep(-.25,.16,time)*(1.-melt);
      }
      vec4 view=modelViewMatrix*vec4(p,1.);
      view.xy+=pt*size*.5;
      gl_Position=projectionMatrix*view;
    }`,`
    varying vec2 pt;varying float power;
    void main(){
      vec2 p=abs(pt);
      float r=length(p);
      float core=exp(-9.*r)+exp(-58.*p.x*p.y)*max(0.,1.-r);
      vec3 col=vec3(.28,.77,1.)*exp(-4.*r)+core*vec3(.9,1.,1.);
      gl_FragColor=vec4(col,power);
    }`,'add')
}

export function createFrostFan(scene,actor) {
  const root=new T.Group()
  root.name='Dry Ice'
  root.visible=false
  scene.add(root)
  const uniforms={
    growth:{value:0},melt:{value:0},drift:{value:0},charge:{value:0},altitude:{value:0},
    platform:{value:new T.Vector4(deck.x,deck.z,deck.width/2,deck.depth/2)},
    zone:{value:new T.Vector3(range,sideReach,Math.tan(halfAngle))},
    source:{value:new T.Vector3()},ice:{value:null},textured:{value:0},
  }
  if (typeof document!=='undefined') {
    // Optional detail layer from the 2D game. In the absence of the image
    // the silhouette, facets and advancing wave are fully procedural.
    const map=new T.TextureLoader().load('/images/playground/frost-training/permafrost-ice-field.webp',
      ()=>{uniforms.textured.value=1})
    map.wrapS=map.wrapT=T.MirroredRepeatWrapping
    map.anisotropy=4
    uniforms.ice.value=map
  }
  function add(name,g,vertexShader,fragmentShader,blend) {
    const material=new T.ShaderMaterial({
      vertexShader,fragmentShader,uniforms,side:T.DoubleSide,toneMapped:false,
      transparent:blend!=='solid',depthWrite:blend==='solid',forceSinglePass:true,
      blending:blend==='add' ? T.AdditiveBlending : T.NormalBlending,
    })
    material.iceMap=uniforms.ice.value
    const m=new T.Mesh(g,material)
    m.name=name
    m.frustumCulled=false
    m.renderOrder=blend==='add'?2:0
    root.add(m)
  }
  glacier(add)
  spray(add)
  glints(add)
  return (state,cast,t)=>{
    const p=cast?.player
    const skill=p?.skill??FROST_RULES.skills.freeze
    const age=t-skill.windup
    root.visible=p?.mode==='freeze' && age>=-skill.spread && age<390
    if(!root.visible)return
    root.position.set(p.x,p.y,p.z)
    root.rotation.y=Math.PI-p.yaw
    const glove=uniforms.source.value
    actor.hand.getWorldPosition(glove)
    root.worldToLocal(glove)
    uniforms.altitude.value=p.y
    uniforms.charge.value=smooth(age,-skill.spread,-skill.spread*.52)
    uniforms.growth.value=smooth(age,-skill.spread*.49,0)
    uniforms.drift.value=smooth(age,0,180)
    uniforms.melt.value=smooth(age,85,390)
  }
}
