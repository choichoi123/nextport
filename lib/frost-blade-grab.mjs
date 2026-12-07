import { stepBlade } from './frost-blade-drill.mjs'
import * as T from 'three'
import { FROST_RULES } from './playground-frost.mjs'

const { impact } = FROST_RULES.skills.grab
const smooth=T.MathUtils.smoothstep

// Each exterior facet belongs to a solid tetrahedron. At impact the actual
// hammer parts separate along their seams; there is no replacement sprite.
function stone() {
  const vertices=[],centres=[],seeds=[],edges=[]
  const noise=n=>T.MathUtils.euclideanModulo(Math.sin(n*34.153)*40573.86,1)
  let count=0
  function shard(a,b,c,d) {
    const center=new T.Vector3().add(a).add(b).add(c).add(d).multiplyScalar(.25)
    const seed=noise(++count)
    for(const face of [[a,b,c],[a,c,d],[a,d,b],[b,d,c]]) {
      edges.push(1,0,0, 0,1,0, 0,0,1)
      for(const p of face) {
        vertices.push(...p.toArray())
        centres.push(...center.toArray())
        seeds.push(seed)
      }
    }
  }
  const local=(x,y,z)=>new T.Vector3(x,y,z+.038)
  const radius=[.125,.164,.155,.117,.145,.168,.114]
  const height=[-.234,-.186,-.096,0,.13,.192,.241]
  const sides=8
  const ring=height.map((h,j)=>Array.from({length:sides},(_,i)=>{
    const a=i/sides*2*Math.PI+.18+.11*Math.cos(j)
    const r=radius[j]*(.93+.14*noise(i+j*19))
    return local(r*Math.cos(a),h+.015*(noise(i*7+j)-.5),r*Math.sin(a))
  }))
  for(let j=1;j<ring.length;j++) {
    const middle=local(0,(height[j]+height[j-1])/2,0)
    for(let i=0;i<sides;i++) {
      const next=(i+1)%sides
      const a=ring[j-1],b=ring[j]
      shard(a[i],a[next],b[i],middle)
      shard(b[i],a[next],b[next],middle)
      if(j===1)shard(a[i],local(0,height[0]-.005,0),a[next],middle)
      if(j===ring.length-1)shard(b[next],local(0,height[j]+.013,0),b[i],middle)
    }
  }
  // Splintered crystals growing along the knuckles and back towards the cuff.
  for(let i=0;i<15;i++){
    const x=(i%2?1:-1)*(.08+.038*noise(i))
    const y=.23*noise(i*4)-.074, z=.13*noise(i+7)-.08
    shard(local(x,y-.072,z),local(x*.3,y,z-.06),local(x,y+.047,z+.05),
      local(x*1.57,y+.089,z-.214*noise(i+15)))
  }
  const g=new T.BufferGeometry()
  for(const [name,array] of Object.entries({position:vertices,pivot:centres,seed:seeds,edge:edges})) {
    g.setAttribute(name,new T.Float32BufferAttribute(array,name==='seed'?1:3))
  }
  g.computeVertexNormals()
  return g
}

function hammer(uniforms) {
  return new T.Mesh(stone(),new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader:`
      attribute vec3 pivot,edge;
      attribute float seed;
      uniform float growth,age;
      varying vec3 n,eye,bary,p;
      varying float variation;
      vec3 turn(vec3 v,vec3 axis,float a){
        return v*cos(a)+cross(axis,v)*sin(a)+axis*dot(axis,v)*(1.-cos(a));
      }
      void main(){
        variation=seed;bary=edge;p=position;
        float s=max(0.,age), a=seed*180.;
        vec3 drift=vec3(sin(a),cos(a*1.83),cos(a));
        vec3 axis=normalize(vec3(drift.z,drift.x,drift.y));
        float spin=s*(7.+17.*seed);
        float shrink=1.-smoothstep(.02,.27+.17*seed,s);
        vec3 chip=pivot+shrink*turn(position-pivot,axis,spin);
        vec3 local=chip*growth;
        vec3 world=(modelMatrix*vec4(local,1.)).xyz;
        vec3 spray=normalize(mat3(modelMatrix)*(drift*.12+pivot-vec3(0.,0.,.038)));
        world+=spray*(.33+.78*seed)*(1.-exp(-6.5*s));
        world.y+=.74*s-4.9*s*s;
        n=mat3(modelMatrix)*turn(normal,axis,spin);
        eye=cameraPosition-world;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform float age;
      varying vec3 n,eye,bary,p;
      varying float variation;
      void main(){
        vec3 normal=normalize(n),view=normalize(eye);
        float edge=min(bary.x,min(bary.y,bary.z));
        float rim=pow(1.-abs(dot(normal,view)),2.);
        float gleam=pow(abs(dot(reflect(-view,normal),normalize(vec3(.27,.9,-.34)))),6.);
        float depth=.28*rim+.44*variation+abs(p.y)*1.34;
        vec3 color=mix(vec3(.09,.23,.48),vec3(.45,.97,1.),depth);
        float vein=sin(127.*p.y+55.*p.x+6.*cos(22.*p.z)+2.*sin(92.*p.z));
        float crack=exp(-abs(age)*22.);
        color+=(.39+.72*crack)*exp(-edge*26.)+.68*gleam+.24*crack;
        color+=vec3(.19,.24,.22)*pow(.5+.5*vein,19.);
        gl_FragColor=vec4(color,1.);
      }`,
  }))
}

function glow(shader,uniforms) {
  return new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,forceSinglePass:true,side:T.DoubleSide,uniforms,
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:'uniform float age,growth; varying vec2 st;'+shader,
  })
}

// Cache the moving wrist, including its orientation, in Louise's space.
// Impact and post-impact seeks then work without ever mutating the live rig.
function downswing(actor,uniforms,base) {
  const track=new T.PlaneGeometry(1,1,20,1)
  const mat=new T.Matrix4(), v=new T.Vector3()
  for(let i=0;i<=20;i++) {
    actor.pose(impact-120+i*6,null,1,'grab',{grab:{}})
    actor.hand.updateWorldMatrix(true,false)
    mat.copy(actor.root.matrixWorld).invert().multiply(actor.hand.matrixWorld)
    for(let j=0;j<2;j++) {
      v.set(0,.035,-.136+j*.33).applyMatrix4(mat)
      track.attributes.position.setXYZ(j*21+i,v.x,v.y,v.z)
    }
  }
  actor.pose(-1)
  const ribbon=new T.Mesh(track,glow(`
    void main(){
      float t=age+.12*(1.-st.x);
      float f=step(0.,t)*(1.-smoothstep(.0,.14,t))*smoothstep(.0,.29,st.x);
      float y=st.y+.027*sin(10.*st.x);
      vec3 col=vec3(.14,.55,1.)*exp(-3.*abs(y-.31));
      col+=.96*exp(-37.*abs(y-.11))+.47*exp(-67.*abs(y-.64));
      gl_FragColor=vec4(col,f);
    }`,uniforms))
  base.add(ribbon)
  return {ribbon,mat}
}

export function createFrostGrab(scene,actor) {
  const base=new T.Group()
  base.name='Olivine'
  base.visible=false
  scene.add(base)
  const uniforms={growth:{value:0},age:{value:0}}
  const fist=hammer(uniforms)
  fist.name='Olivine shards'
  fist.frustumCulled=false
  fist.matrixAutoUpdate=false
  const flare=new T.Mesh(new T.PlaneGeometry(1.8,1.8),glow(`
    void main(){
      vec2 p=st*2.-1.;
      float r=length(p),a=atan(p.y,p.x);
      float burst=step(0.,age)*(1.-smoothstep(.0,.19,age));
      float ray=pow(abs(cos(5.*a+.53)),53.);
      float halo=exp(-abs(r-.14-age*3.6)*52.);
      vec3 col=vec3(.07,.41,1.)*growth*exp(-7.*r)*(1.-smoothstep(.0,.16,age));
      col+=burst*(vec3(.3,.86,1.)*(halo+exp(-4.*r))+
                   vec3(.94,1.,1.)*(exp(-11.*r)+ray*pow(max(0.,1.-r),3.)));
      gl_FragColor=vec4(col,1.);
    }`,uniforms))
  base.add(fist,flare)
  const {ribbon,mat}=downswing(actor,uniforms,base)
  const position=new T.Vector3(),q=new T.Quaternion()
  let previous,anchor
  return (state,cast,t,event,camera)=>{
    const landed=event?.type==='grabImpact'
    base.visible=cast?.player.mode==='grab' && (landed||event?.type==='grabHold') &&
      t>=296 && t<impact+440
    if(!base.visible)return
    if(previous!==cast) {
      previous=cast
      anchor=stepBlade(cast,impact).player
    }
    const player=landed?anchor:state.player
    base.position.set(player.x,player.y,player.z)
    base.rotation.y=Math.PI-player.yaw
    base.updateWorldMatrix(true,false)
    if(landed)fist.matrix.copy(mat)
    else {
      actor.hand.updateWorldMatrix(true,false)
      fist.matrix.copy(base.matrixWorld).invert().multiply(actor.hand.matrixWorld)
    }
    fist.matrixWorldNeedsUpdate=true
    uniforms.age.value=(t-impact)/1000
    uniforms.growth.value=smooth(t,296,460)
    ribbon.visible=t>=impact-120&&t<impact+140
    flare.visible=t<impact+190
    if(!flare.visible)return
    flare.position.set(0,landed?-.12:0,.038).applyMatrix4(fist.matrix)
    base.getWorldQuaternion(q).invert()
    flare.quaternion.copy(q).multiply(camera.quaternion)
    base.worldToLocal(position.copy(camera.position))
    position.sub(flare.position).normalize()
    flare.position.addScaledVector(position,landed?.34:.045)
  }
}
