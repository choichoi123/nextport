import * as T from 'three'
import { FROST_RULES } from './playground-frost.mjs'

const {bound,platform}=FROST_RULES

// World-space clipping also applies to debris and the descending ribbons
// when the camera hides the platform to keep the fighters in view.
export function ink(tint,paint){
  return new T.ShaderMaterial({
    side:T.DoubleSide,forceSinglePass:true,depthWrite:false,transparent:true,
    uniforms:{tint:{value:tint},gain:{value:0},front:{value:0},floorY:{value:0},wall:{value:bound},
      ledge:{value:new T.Vector4(platform.x,platform.z,platform.width/2,platform.depth/2)}},
    vertexShader:`
      varying vec2 st;
      varying vec3 world,chip;
      void main(){
        st=uv;
        vec4 p=vec4(position,1.);
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;
        #endif
        #ifdef USE_INSTANCING_COLOR
          chip=instanceColor;
        #endif
        world=(modelMatrix*p).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform float gain,front,floorY,wall;
      uniform vec4 ledge;
      uniform vec3 tint;
      varying vec2 st;
      varying vec3 world,chip;
      void main(){
        bool raised=all(lessThanEqual(abs(world.xz-ledge.xy),ledge.zw));
        if(raised!=(floorY>0.)||max(abs(world.x),abs(world.z))>wall)discard;
        ${paint}
        gl_FragColor.a*=gain;
        #include <colorspace_fragment>
      }`,
  })
}

// Split luminous edges around a broad dark stroke. All curves run along
// the flanks, leaving the hands and the centre of the hold unobstructed.
export function ribbons(name,tint,falling=false){
  const pos=[],uv=[],index=[],steps=32
  for(const s of [-1,1])for(let i=0;i<(falling?2:3);i++)for(let j=0;j<=steps;j++){
    const u=j/steps,bow=Math.sin(Math.PI*u),k=pos.length/3
    for(const v of [-1,1]){
      const w=bow**.6*v*(.14-.036*i)
      if(falling){
        pos.push(s*(.43+.24*bow+.17*i+.7*w),
          .06+(1-u)*(1.98-.35*i),-.27+.45*bow+.47*u-.21*i+w)
      }else{
        pos.push(s*(.42+.12*i+bow*(.11+.12*i)+.65*w),
          1.31-.46*i-.26*u+.24*bow*(i===1?-1:1)+w,-u*(1-.135*i))
      }
      uv.push(u,v)
    }
    if(j)index.push(k-2,k-1,k,k-1,k+1,k)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  const mesh=new T.Mesh(g,ink(tint,`
    float reveal=smoothstep(st.x-.04,st.x+.04,front);
    float core=exp(-18.*abs(st.y-.32));
    float haze=exp(-6.*abs(st.y-.32));
    float fork=exp(-28.*abs(st.y+.82-.62*st.x*st.x));
    float dark=1.-smoothstep(.16,.53,abs(st.y));
    vec3 color=tint*(.013+1.9*haze)+vec3(1.,.62,.78)*core+vec3(.96,.025,.19)*fork;
    gl_FragColor=vec4(color,reveal*min(1.,.83*dark+haze+fork));
  `))
  mesh.name=name
  return mesh
}

export function show(mesh,floorY,gain,front=1.05){
  const u=mesh.material.uniforms
  u.front.value=front
  u.floorY.value=floorY
  u.gain.value=gain
  mesh.visible=gain>0
}
