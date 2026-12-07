import * as T from 'three'
import { FROST_RULES } from './playground-frost.mjs'

const {platform,bound,skills}=FROST_RULES, skill=skills.ultimate
const radius=skill.range, hold=1050, linger=1560
// Include the platform shell and a tolerance for GPU rounding at the rim.
const fringe=.005
const smooth=T.MathUtils.smoothstep
const noise=i=>T.MathUtils.euclideanModulo(Math.sin(i*42.714)*17321.79,1)

// Low central scree and a broken skyline of large, outward leaning crags.
// The origin of each crystal is shared by all its vertices during growth.
function makeForest(){
  const verts=[],roots=[],uv=[],indices=[]
  for(let i=0;i<158;i++){
    const a=i*2.399963
    const distance=.49+3.86*Math.sqrt((i+.5)/158)
    const height=.30+.48*noise(i)+smooth(distance,2.5,3.95)*(.19+1.26*noise(i+90))
    for(let j=0;j<5;j++){
      const n=5*i+j, t=a+j*2.399963
      const step=j?.18*height:0
      const x=distance*Math.cos(a)+step*Math.cos(t),z=distance*Math.sin(a)+step*Math.sin(t)
      const h=height*(j?.32+.36*noise(n+104):1)
      if(Math.hypot(x,z)>radius-.06)continue
      const w=.047+.19*h,lean=j?.59:.22
      function point(y,phase,r){
        const px=x+lean*Math.cos(t)*y+r*w*Math.cos(phase)
        const pz=z+lean*Math.sin(t)*y+r*w*.82*Math.sin(phase)
        const scale=Math.min(1,(radius-.007)/Math.hypot(px,pz))
        return [px*scale,y,pz*scale]
      }
      const tip=point(h,t,.17)
      const ring=Array.from({length:5},(_,k)=>{
        const phase=t+k*.4*Math.PI
        return [point(0,phase,1),point(h*(.59+.16*Math.cos(phase+n)),phase+.14,.70)]
      })
      // Keep the UV seam at each facet, sharing its corners across the
      // three triangles. The tip has the same UV even across facets.
      const peak=verts.length/3
      verts.push(...tip)
      roots.push(x,z,h)
      uv.push(.5,1)
      for(let k=0;k<5;k++){
        const [l,u]=ring[k],[r,v]=ring[(k+1)%5]
        const first=verts.length/3
        for(const p of [l,u,r,v]){
          verts.push(...p)
          roots.push(x,z,h)
        }
        uv.push(0,0,0,.60,1,0,1,.60)
        indices.push(first,first+1,first+2, first+2,first+1,first+3, first+1,peak,first+3)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  g.setAttribute('base',new T.Float32BufferAttribute(roots,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return g
}

const rules=`
  uniform vec3 center;
  uniform vec2 altitude;
  uniform vec4 ledge;
  uniform float front,age,melt;
  uniform bool platformShown;
  const float deck=${platform.height.toFixed(3)};
  bool elevated(vec2 p){return all(lessThanEqual(abs(p-ledge.xy),ledge.zw));}
  float floorAt(vec2 p){return elevated(p)?deck:0.;}
  bool supported(vec2 p,float y){
    return max(abs(p.x),abs(p.y))<=${bound.toFixed(3)} &&
      y>=altitude.x && y<=altitude.y && (platformShown || y<.001);
  }`
const frost=`
  uniform sampler2D ice;
  uniform float textured;
  vec3 grain(vec2 p){
    return textured>.5?texture2D(ice,p).rgb:vec3(.07,.42,.68);
  }`

const deckVertex=`
  varying vec3 world,surface;
  void main(){
    world=(modelMatrix*vec4(position,1.)).xyz;
    surface=normal;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`
const deckFragment=rules+frost+`
  varying vec3 world,surface;
  void main(){
    bool wall=abs(surface.y)<.1;
    float y=wall?world.y:world.y>.5?deck:0.;
    if(!supported(world.xz,y) || (!wall && abs(floorAt(world.xz)-y)>.1)) discard;
    vec2 p=world.xz-center.xz;
    float d=length(p);
    if(d>=front)discard;
    // World projection joins the cracks on the floor to the platform sides.
    vec2 tile=(p+surface.xz*y)*.217+vec2(.14,.35);
    vec3 sheet=grain(tile+.057*grain(tile.yx*.68).rg);
    vec3 rgb=sheet*vec3(.75,.95,1.16);
    float border=front-d;
    float burst=exp(-abs(border-.09*sheet.r)*11.);
    float wave=exp(-abs(d-.019*age-.12*sheet.r)*13.);
    rgb+=vec3(.40,.87,1.)*(burst+.56*wave+.09*exp(-border));
    float alpha=smoothstep(0.,.03,border)*(wall?.89:.97);
    gl_FragColor=vec4(rgb,alpha*(1.-melt));
  }`

const forestVertex=rules+`
  attribute vec3 base;
  uniform vec3 player,rival;
  varying vec3 world;
  varying vec2 st;
  varying float light;
  // Lower a ridge if it lies between the camera and a fighter. This keeps
  // a low foreground bed of ice when orbiting, with no popped silhouettes.
  float clearance(vec3 foot,vec3 target){
    vec3 axis=cameraPosition-target;
    float k=clamp(dot(foot.xz-target.xz,axis.xz)/max(.01,dot(axis.xz,axis.xz)),0.,1.);
    vec3 ray=target+axis*k;
    float gap=length(ray.xz-foot.xz);
    float high=clamp((.13+.67*(ray.y-foot.y))/base.z,.06,1.);
    return mix(high,1.,smoothstep(.48+.25*base.z,1.03+.42*base.z,gap));
  }
  void main(){
    vec2 foot=center.xz+base.xy;
    float y=floorAt(foot);
    float distanceToFront=front-length(base.xy);
    vec3 root=vec3(foot.x,y,foot.y);
    float rise=smoothstep(0.,.55,distanceToFront+max(0.,age)*.008);
    float visibility=min(clearance(root,player),clearance(root,rival));
    rise*=supported(foot,y)?(1.-smoothstep(270.,1010.,age)):0.;
    vec2 xz=foot+(position.xz-base.xy)*rise;
    world=vec3(xz.x,y+.004+position.y*rise*visibility,xz.y);
    light=1.-smoothstep(0.,.86,distanceToFront+max(0.,age)*.006);
    st=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`
const forestFragment=frost+`
  varying vec3 world;
  varying vec2 st;
  varying float light;
  void main(){
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    vec3 v=normalize(cameraPosition-world);
    vec3 ray=reflect(-v,n);
    float sky=.5+.5*dot(ray,normalize(vec3(.7,.45,-.5)));
    vec3 inclusion=grain(world.xz*.53+vec2(.6,-.42)*world.y+n.xz*.048);
    vec3 rgb=mix(vec3(.04,.11,.37),vec3(.06,.57,.8),sky);
    rgb+=.75*(inclusion-vec3(.06,.26,.44));
    rgb+=vec3(.28,.16,.24)*smoothstep(.25,.8,ray.y);
    float bevel=.5-abs(st.x-.5)-max(0.,st.y-.60)*1.25;
    float edge=exp(-max(0.,bevel)*39.);
    float rim=pow(max(0.,1.-abs(dot(v,n))),1.85);
    float frost=.60*smoothstep(.63,1.,st.y)+.37*light+.58*rim+.83*edge;
    gl_FragColor=vec4(mix(rgb,vec3(.93,1.,1.),min(1.,frost)),1.);
  }`

// Shimmer converges on the chest, then fans out above the growing ice.
function makeSnow(){
  const pos=[],uv=[]
  for(let i=0;i<182;i++){
    const d=.4+4.06*Math.sqrt(noise(i+35)),a=i*2.39996
    for(const [x,y] of [[0,0],[1,0],[0,1],[1,0],[1,1],[0,1]]){
      pos.push(Math.cos(a)*d,.25+1.96*noise(i+142),Math.sin(a)*d)
      uv.push(x,y)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return g
}
const snowVertex=rules+`
  varying vec2 st;
  varying float power;
  void main(){
    st=uv*2.-1.;
    vec2 p=center.xz+position.xz;
    float y=floorAt(p);
    float u=smoothstep(-130.,160.,age);
    float k=smoothstep(-260.,-95.,age);
    vec3 from=center+vec3(0.,1.27,0.)+position*(.04+.19*(1.-k));
    vec3 to=vec3(p.x,y+position.y+.00041*age,p.y);
    vec3 pos=mix(from,to,u);
    float twinkle=pow(abs(sin(dot(position,vec3(8.,6.,4.))+.003*age)),6.);
    power=k*(.17+.83*twinkle)*(1.-smoothstep(260.,780.,age));
    if(!supported(p,y))power=0.;
    vec4 eye=viewMatrix*vec4(pos,1.);
    eye.xy+=st*(.015+.041*twinkle);
    gl_Position=projectionMatrix*eye;
  }`
const snowFragment=`
  varying vec2 st;
  varying float power;
  void main(){
    float l=max(0.,1.-length(st));
    float shine=exp(-65.*abs(st.x*st.y))*l;
    gl_FragColor=vec4(vec3(.14,.64,1.)*l*l+vec3(.84,.95,1.)*shine,power);
  }`

export function createFrostPermafrost(scene){
  const root=new T.Group()
  root.name='Permafrost'
  root.visible=false
  scene.add(root)
  const fan=scene.getObjectByName('Ice shelf')?.material.uniforms
  const uniforms={
    center:{value:new T.Vector3()},altitude:{value:new T.Vector2()},platformShown:{value:true},
    ledge:{value:new T.Vector4(platform.x,platform.z,platform.width/2,platform.depth/2)},
    age:{value:0},front:{value:0},melt:{value:0},
    player:{value:new T.Vector3()},rival:{value:new T.Vector3()},
    ice:fan?.ice??{value:null},textured:fan?.textured??{value:0},
  }
  function add(name,geometry,material){
    const mesh=new T.Mesh(geometry,material)
    mesh.name=name
    mesh.frustumCulled=false
    root.add(mesh)
    return mesh
  }
  const surface=new T.ShaderMaterial({uniforms,vertexShader:deckVertex,fragmentShader:deckFragment,
    transparent:true,depthWrite:false})
  // Circumscribe the growing disk. Its exact edge and world-space grain
  // still come from the fragment shader, including between adjacent spokes.
  const sides=32
  const floor=add('Permafrost floor',new T.CircleGeometry(1/Math.cos(Math.PI/sides),sides).rotateX(-Math.PI/2),surface)
  const wall=add('Permafrost platform',
    new T.BoxGeometry(platform.width+.008,platform.height+.008,platform.depth+.008),surface)
  wall.position.set(platform.x,platform.height/2,platform.z)
  floor.frustumCulled=wall.frustumCulled=true
  floor.renderOrder=wall.renderOrder=-1
  const forest=add('Permafrost forest',makeForest(),
    new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:forestVertex,fragmentShader:forestFragment}))
  const snow=add('Permafrost snow',makeSnow(),
    new T.ShaderMaterial({uniforms,vertexShader:snowVertex,fragmentShader:snowFragment,
      transparent:true,blending:T.AdditiveBlending,depthWrite:false}))

  return (state,cast,t,event,camera)=>{
    const active=cast?.player.mode==='ultimate'
    // A follow-up carries its starting event. Never cache a different replay
    // or let a reset fighter inherit a previous round's ice.
    const previous=cast?.lastPlayerEvent
    const after=previous?.action==='ultimate' && previous.origin && state.cooldowns.ultimate>state.now
    const age=active?t-(cast.player.skill??skill).windup:after?state.now-previous.at:-Infinity
    root.visible=t>=0 && (active?age>=-260:age>=0) && age<linger
    if(!root.visible)return
    const {player,rival}=state
    const impact=event??state.lastPlayerEvent
    const origin=active?(age>=0 && impact?.origin ? impact.origin : player):previous.origin
    uniforms.center.value.copy(origin)
    uniforms.altitude.value.set(origin.y-skill.dropLimit,origin.y+skill.riseLimit)
    uniforms.age.value=age
    const front=radius*smooth(age,-185,0)
    uniforms.front.value=front
    uniforms.melt.value=smooth(age,hold,linger)
    uniforms.player.value.copy(player)
    uniforms.rival.value.copy(rival)
    uniforms.platformShown.value=!(camera?.position.x>3.7 && player.x<4 && rival.x<4)
    floor.position.set(origin.x,.004,origin.z)
    floor.scale.setScalar(front+fringe)
    floor.visible=front>0 && uniforms.altitude.value.x<=fringe && uniforms.altitude.value.y>=-fringe
    const dx=Math.max(0,Math.abs(origin.x-platform.x)-platform.width/2-fringe)
    const dz=Math.max(0,Math.abs(origin.z-platform.z)-platform.depth/2-fringe)
    wall.visible=uniforms.platformShown.value && front>0 && dx*dx+dz*dz<=front*front
    forest.visible=age>-185 && age<1010
    snow.visible=age<780
  }
}
