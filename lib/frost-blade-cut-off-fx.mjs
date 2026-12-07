import * as T from 'three'
import { FROST_RULES } from './playground-frost.mjs'
import { frostJactonArmorFlash } from './playground-frost-jacton-art.mjs'
import { ink,ribbons,show } from './frost-blade-jacton-ribbons.mjs'

const {backstep,duration}=FROST_RULES.cutOff
const fade=T.MathUtils.smoothstep

// Capture the same skinned uniform, head and visible props as the main
// pass. A single silhouette avoids seams between the many outfit meshes.
function armor(root,tint){
  const mask=new T.WebGLRenderTarget(512,512,{depthTexture:new T.DepthTexture(512,512)})
  const depth=new T.MeshDepthMaterial({colorWrite:false,side:T.DoubleSide})
  const zoom=new T.PerspectiveCamera(),crop=new T.Matrix4(),center=new T.Vector3()
  const rect=new T.Vector4(),swaps=new Map()
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{rect:{value:rect},depthMap:{value:mask.depthTexture},tint:{value:tint},
      gain:{value:0},pulse:{value:0}},
    vertexShader:`
      uniform vec4 rect;
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=vec4(rect.xy+position.xy*rect.zw,0.,1.);
      }`,
    fragmentShader:`
      uniform sampler2D depthMap;
      uniform float gain,pulse;
      uniform vec3 tint;
      varying vec2 st;
      void main(){
        if(texture2D(depthMap,st).r<1.)discard;
        vec2 dir=vec2(.008+.004*pulse,0.);
        vec3 cover=vec3(0.);
        float z=1.;
        for(int i=0;i<8;i++){
          vec3 sampleZ=vec3(texture2D(depthMap,st+dir*.45).r,
            texture2D(depthMap,st+dir).r,texture2D(depthMap,st+dir*1.75).r);
          z=min(z,min(sampleZ.x,min(sampleZ.y,sampleZ.z)));
          cover+=1.-step(vec3(1.),sampleZ);
          dir=.707107*vec2(dir.x-dir.y,dir.x+dir.y);
        }
        if(z>=1.)discard;
        // Respect other opaque surfaces, particularly Louise in front.
        gl_FragDepth=z;
        float core=min(1.,cover.x*.67);
        float band=min(1.,cover.y*.51);
        float glow=cover.z*.08;
        vec3 color=mix(tint*(.83+.57*band),vec3(1.),core*(.32+.62*pulse));
        gl_FragColor=vec4(color,gain*min(1.,core+band+glow));
        #include <colorspace_fragment>
      }`,
  })
  const rim=new T.Mesh(new T.PlaneGeometry(2,2),material)
  rim.name='Cut Off armor'
  rim.frustumCulled=false
  rim.renderOrder=5
  rim.visible=false
  rim.onBeforeRender=(renderer,scene,camera)=>{
    // Render a small square around the body. The crop changes only x/y;
    // depths still match the main camera, even while orbiting or seeking.
    root.getWorldPosition(center)
    center.y+=.93
    center.applyMatrix4(camera.matrixWorldInverse)
    const scale=1.85/-center.z
    const proj=camera.projectionMatrix
    center.applyMatrix4(proj)
    rect.set(center.x,center.y,scale*proj.elements[0],scale*proj.elements[5])
    crop.set(1/rect.z,0,0,-rect.x/rect.z,0,1/rect.w,0,-rect.y/rect.w,0,0,1,0,0,0,0,1)
    zoom.copy(camera,false)
    zoom.projectionMatrix.premultiply(crop)
    zoom.projectionMatrixInverse.copy(zoom.projectionMatrix).invert()
    const previous=renderer.getRenderTarget()
    try{
      root.traverseVisible(o=>{
        if(o.isMesh&&o.material.visible){
          swaps.set(o,o.material)
          o.material=depth
        }
      })
      renderer.setRenderTarget(mask)
      renderer.render(root,zoom)
    }finally{
      for(const [o,m] of swaps)o.material=m
      swaps.clear()
      renderer.setRenderTarget(previous)
    }
  }
  material.addEventListener('dispose',()=>{
    mask.dispose()
    depth.dispose()
  })
  return rim
}

export function createCutOffFx(scene,jacton,tint){
  const rim=armor(jacton.root,tint)
  const wake=ribbons('Cut Off wake',tint)
  const ring=new T.Mesh(new T.PlaneGeometry(2.5,2.5),ink(tint,`
    vec2 p=2.5*(st-.5);
    float a=atan(p.y,p.x+.00001);
    float d=length(p)-front+.065*sin(2.*a);
    float edge=exp(-67.*abs(d));
    float wing=pow(.5+.5*cos(2.*a-1.54),3.4);
    float echo=exp(-48.*abs(d+.13+.08*sin(2.*a)));
    vec3 color=tint*(.025+1.18*edge)+vec3(1.,.64,.78)*edge*edge+vec3(.9,.11,.24)*echo;
    gl_FragColor=vec4(color,wing*min(1.,1.65*exp(-21.*abs(d))+.72*echo));
  `))
  ring.name='Cut Off landing'
  ring.rotation.order='YXZ'
  ring.rotation.x=-Math.PI/2
  scene.add(wake,ring,rim)
  return ({rival:r,lastRivalEvent:event,now},active)=>{
    rim.visible=wake.visible=ring.visible=false
    if(!active||r.mode!=='cutOff'||event?.action!=='cutOff')return
    const t=now-r.modeSince
    if(t<0||t>=duration)return
    const hit=r.cutOffArmorHit,gain=frostJactonArmorFlash(hit,now)
    if(gain>0&&hit.at>=r.modeSince){
      rim.visible=true
      rim.material.uniforms.gain.value=gain
      // Every packet re-ignites the hot edge, even while the rim persists.
      rim.material.uniforms.pulse.value=1-fade(now-hit.at,0,FROST_RULES.skills.burst.packetInterval)
    }
    // A lethal hit is still armored, but interrupts the backstep.
    if(!r.hp)return
    const travel=Math.hypot(r.x-event.x,r.z-event.z)
    // Keep the lowest stroke just above the tiles and the highest one
    // at knee level. The paired arcs flare beside the boots as they brace.
    wake.position.set(r.x,r.groundY-.014,r.z)
    wake.rotation.y=-r.yaw
    wake.scale.set(.85,.32,travel)
    show(wake,r.groundY,.63*fade(travel,0,.42)*(1-fade(t,backstep-27,backstep+64)))
    if(t>=backstep){
      ring.position.set(r.x,r.groundY+.027,r.z)
      ring.rotation.y=Math.PI-r.yaw
      const u=(t-backstep)/(duration-backstep)
      show(ring,r.groundY,.67*(1-fade(u,.1,.83)),.56+.35*(1-(1-u)**3))
    }
  }
}
