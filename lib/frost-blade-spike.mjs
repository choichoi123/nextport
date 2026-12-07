import * as T from 'three'
import { FROST_RULES, frostFloorAt } from './playground-frost.mjs'

const {platform,skills,bound}=FROST_RULES
const lead=72, linger=365
const smooth=T.MathUtils.smoothstep

function makeFaults(){
  const positions=[],uv=[],indices=[]
  function vein(x,z,direction,length,width,seed,branch){
    const dx=Math.cos(direction),dz=Math.sin(direction)
    for(let j=0;j<=6;j++){
      const u=j/6
      const offset=j ? .047*length*Math.sin(seed*8.91+j*3.73) : 0
      const cx=x+dx*length*u-dz*offset, cz=z+dz*length*u+dx*offset
      const k=positions.length/3
      for(const sign of [-1,1]){
        const w=width*(1-.93*u)*sign
        positions.push(cx-dz*w,.025,cz+dx*w)
        uv.push(sign,Math.hypot(cx,cz))
      }
      if(j)indices.push(k-2,k-1,k,k,k-1,k+1)
    }
    if(branch)for(const j of [2,4]){
      const offset=.047*length*Math.sin(seed*8.91+j*3.73)
      vein(x+dx*length*j/6-dz*offset,z+dz*length*j/6+dx*offset,
        direction+(j===2?.74:-.83),length*(.47-.055*j),width*.38,seed+j,false)
    }
  }
  for(let i=0;i<10;i++)
    vein(0,0,Math.PI*i/5+.12*Math.sin(i*3.7),1.06+.14*Math.cos(i*5.2),.108,i,true)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  return new T.Mesh(g,new T.ShaderMaterial({
    side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,
    uniforms:{front:{value:0},gain:{value:0},
      ledge:{value:new T.Vector4(platform.x,platform.z,platform.width/2,platform.depth/2)},
      edge:{value:bound}},
    vertexShader:`varying vec2 st;
      varying vec3 world;
      void main(){
        st=uv;
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`varying vec2 st;
      varying vec3 world;
      uniform float front,gain,edge;
      uniform vec4 ledge;
      void main(){
        bool raised=all(lessThanEqual(abs(world.xz-ledge.xy),ledge.zw));
        float w=abs(st.x), aa=max(.015,fwidth(st.x));
        if(raised!=(world.y>.5) || max(abs(world.x),abs(world.z))>edge)discard;
        float visible=1.-smoothstep(front-.12,front,st.y);
        float rim=1.-smoothstep(.07,.12+aa,abs(w-.34));
        vec3 ice=mix(vec3(.012,.055,.14),vec3(.14,.59,.90),smoothstep(.26,.5,w));
        ice+=rim*vec3(.64,.92,1.);
        gl_FragColor=vec4(ice,gain*visible*(1.-smoothstep(.4,1.,w)));
      }`,
  }))
}

// Stagger the ridges and cut the crown at unequal heights. The side faces
// share a longitudinal highlight even where a broad facet is triangulated.
function makeCrystal(){
  const positions=[],uv=[]
  function ring(width,base,tilt,twist){
    return Array.from({length:6},(_,i)=>{
      const a=i*Math.PI/3+twist
      const s=width*(.94+.09*Math.sin(i*4.4))
      return [Math.cos(a)*s,base+tilt*Math.cos(a*2+twist),Math.sin(a)*s*.69]
    })
  }
  const base=ring(.85,0,0,0),waist=ring(1,.31,.10,.13),crown=ring(.62,.75,.095,.04)
  function tri(a,b,c,u,v,w){
    positions.push(...a,...b,...c)
    uv.push(u,a[1],v,b[1],w,c[1])
  }
  for(let i=0;i<6;i++){
    const j=(i+1)%6
    for(const [low,high] of [[base,waist],[waist,crown]]){
      tri(low[i],high[i],low[j],0,0,1)
      tri(low[j],high[i],high[j],1,0,1)
    }
    tri(crown[i],[.22,1,-.10],crown[j],0,.5,1)
    tri(base[j],[0,0,0],base[i],1,.5,0)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return g
}

function crystalSurface(){
  return new T.ShaderMaterial({
    transparent:true,uniforms:{gain:{value:1},spark:{value:0}},
    vertexShader:`varying vec2 st,grain;
      varying vec3 world;
      void main(){
        st=uv;
        grain=vec2(position.x*1.6+position.z,position.y*5.-position.x*.84);
        world=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`varying vec2 st,grain;
      varying vec3 world;
      uniform float gain,spark;
      // The two closest inclusions define a thin irregular internal fracture.
      float cracks(vec2 p){
        vec2 grid=floor(p),f=fract(p);
        float a=8.,b=8.;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec2 k=vec2(float(i),float(j)),s=grid+k;
          vec2 h=fract(vec2(dot(s,vec2(.75488,.56984)),dot(s,vec2(.43813,.61803))));
          vec2 q=f-k-h;
          float d=dot(q,q);
          b=min(b,max(d,a)); a=min(a,d);
        }
        return 1.-smoothstep(0.,.045,b-a);
      }
      void main(){
        vec3 n=normalize(cross(dFdx(world),dFdy(world)));
        vec3 v=normalize(cameraPosition-world);
        vec3 reflection=reflect(-v,n);
        float rim=pow(1.-min(1.,abs(dot(n,v))),1.6);
        float sheen=.5+.5*dot(reflection,normalize(vec3(.73,.55,-.36)));
        float tip=smoothstep(.72,1.,st.y);
        float edge=1.-smoothstep(0.,max(.034,fwidth(st.x)),min(st.x,1.-st.x));
        float interior=cracks(grain+.12*reflection.xz);
        vec3 ice=mix(vec3(.017,.13,.36),vec3(.13,.76,.90),sheen*.87);
        ice+=vec3(.28,.24,.49)*smoothstep(.48,.86,reflection.y);
        ice+=vec3(.18,.39,.51)*(interior+.7*spark);
        ice=mix(ice,vec3(.90,1.,1.),min(1.,edge*.89+rim*.91+tip*.82));
        gl_FragColor=vec4(ice,gain*(.85+.12*rim));
      }`,
  })
}

// The foremost teeth are low so the launched opponent stays readable.
// Coordinates are local to the cast, with -Z pointing away from Louise.
const pillars=[
  // x, z, height, base radius, outward lean, delay
  [-.06,-.12,1.97,.35,.39,0],
  [-.38,-.23,1.38,.24,.35,16],[.40,-.15,1.22,.23,.31,28],
  [-.31,.26,.81,.20,.30,42],[.28,.30,.63,.18,.32,56],
]
for(let i=0;i<14;i++){
  const a=i*2.4,r=.33+.081*(i%4)
  pillars.push([r*Math.cos(a),r*Math.sin(a),.20+.084*(i%5),.10+.024*(i%3),.24,32+i*4])
}

export function createFrostSpike(scene){
  const group=new T.Group(),faults=makeFaults()
  const crystals=new T.InstancedMesh(makeCrystal(),crystalSurface(),pillars.length+24)
  const dummy=new T.Object3D()
  crystals.instanceMatrix.setUsage(T.DynamicDrawUsage)
  crystals.frustumCulled=false
  group.name='iceberg'
  group.visible=false
  group.add(faults,crystals)
  scene.add(group)
  return (state,cast,t)=>{
    const p=cast?.player
    const age=t-(p?.skill?.windup??skills.spike.windup)
    group.visible=p?.mode==='spike' && t>=0 && age>-lead && age<linger
    if(!group.visible)return
    const y=frostFloorAt(p.targetX,p.targetZ)
    group.position.set(p.targetX,y,p.targetZ)
    group.rotation.y=-p.yaw
    const fade=1-smooth(age,208,linger)
    faults.material.uniforms.front.value=1.36*smooth(age,-lead,32)
    faults.material.uniforms.gain.value=1-smooth(age,273,linger)
    crystals.visible=age>=0
    if(!crystals.visible)return
    crystals.material.uniforms.gain.value=fade
    crystals.material.uniforms.spark.value=1-smooth(age,0,85)
    const sin=Math.sin(p.yaw),cos=Math.cos(p.yaw)
    let count=0
    for(let i=0;i<pillars.length;i++){
      const [x,z,height,width,lean,delay]=pillars[i]
      if(age<delay)continue
      const wx=p.targetX+x*cos-z*sin,wz=p.targetZ+x*sin+z*cos
      if(Math.max(Math.abs(wx),Math.abs(wz))>=bound)continue
      const growth=(.18+.82*smooth(age,delay,delay+(i===0?91:64)))*(.73+.27*fade)
      dummy.position.set(x,frostFloorAt(wx,wz)-y,z)
      dummy.rotation.set(0,i*2.43,0)
      dummy.scale.set(width,height*growth,width)
      dummy.updateMatrix()
      // Shear the pillar outwards without raising an edge of its foot.
      const slope=lean*growth/Math.hypot(x,z)
      dummy.matrix.elements[4]=x*slope
      dummy.matrix.elements[6]=z*slope
      crystals.setMatrixAt(count++,dummy.matrix)
    }
    // Ground debris follows a reversible ballistic arc even on a missed cast.
    for(let i=0;i<24;i++){
      const u=(age-i%5*7)/310
      if(u<=0 || u>=1)continue
      const radius=.31+u*(.57+i%3*.14),a=i*2.4
      const size=(.011+i%5*.005)*Math.min(1,u*18,6*(1-u))
      dummy.position.set(Math.cos(a)*radius,.05+u*(1-u)*(2.7+i%6*.49),Math.sin(a)*radius)
      dummy.rotation.set(a,u*3,5*u)
      dummy.scale.set(size,size*3.7,size)
      dummy.updateMatrix()
      crystals.setMatrixAt(count++,dummy.matrix)
    }
    crystals.count=count
    crystals.instanceMatrix.needsUpdate=true
  }
}
