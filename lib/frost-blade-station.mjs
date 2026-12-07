import * as T from 'three'
import { FROST_RULES } from './playground-frost.mjs'

export const stationFloor = `varying vec3 world;
  void main(){
    vec2 p=world.xz;
    vec2 slab=vec2(p.x*.62+mod(floor(p.y*.85),2.)*.5,p.y*.85);
    vec2 joint=abs(fract(slab+.5)-.5)/max(fwidth(slab),vec2(.002));
    float grout=1.-smoothstep(0.,1.4,min(joint.x,joint.y));
    float frost=.5+.5*sin(p.x*2.7+sin(p.y*2.))*cos(p.y*3.2+sin(p.x));
    vec3 tile=mix(vec3(.16,.23,.26),vec3(.24,.31,.34),frost)-vec3(.043)*grout;
    float edge=max(abs(p.x),abs(p.y));
    float stripe=1.-smoothstep(.045,.045+max(fwidth(edge),.002),abs(edge-${FROST_RULES.bound.toFixed(1)}));
    tile=mix(tile,vec3(.65,.51,.29),stripe*.88);
    gl_FragColor=vec4(mix(tile,vec3(.12,.19,.23),smoothstep(8.,28.,length(cameraPosition-world))),1.);
  }`

// All scenery is static. Rails sit below the deck and the walls clear the shoulder camera.
export function createSignalStation(blade) {
  const parts=[]
  function box(x,y,z,w,h,d,color) { parts.push([x,y,z,w,h,d,color]) }
  const deckEdge=FROST_RULES.bound+.32
  const iron=0x425761, tunnel=0x1c303a, light=0xb6d4d8
  box(0,-.28,0,deckEdge*2,.52,34,0x46565b)
  for (const side of [-1,1]) {
    box(side*12.5,-.83,0,6.3,.28,35,0x182329)
    for(let z=-16;z<=16;z+=.75) box(side*11.6,-.56,z,2.35,.14,.24,0x594e43)
    for(const x of [10.86,12.34]){
      box(side*x,-.42,0,.105,.2,35,iron)
      box(side*x,-.28,0,.16,.085,35,0x85949a)
    }
    box(side*15.8,4,0,.5,10,35,tunnel)
    box(side*15.49,2.6,0,.06,.17,34,0x81765b)
    for(let z=-14;z<=14;z+=4){
      box(side*15.4,4.1,z,.44,9.3,.45,iron)
      box(side*14.94,4.75,z,.14,.28,1.7,light)
    }
    // End wall, closed shutter and its horizontal slats.
    box(0,4,side*17,32,10,.54,tunnel)
    box(0,2.15,side*16.54,8.3,4.3,.22,0x12232d)
    for(let y=.12;y<4.2;y+=.32) box(0,y,side*16.37,8.1,.16,.10,0x36464d)
    for(const x of [-4.3,4.3]) box(x,2.2,side*16.34,.3,4.65,.39,iron)
    box(0,4.55,side*16.34,8.9,.27,.39,iron)
    box(0,5.22,side*16.54,3.8,.12,.22,light)
  }
  for(let z=-16;z<=16;z+=4){
    box(0,9.4,z,32,.34,.44,iron)
    for(const x of [-6.6,6.6]) box(x,9.15,z,2.9,.11,.3,light)
  }
  // The third lamp is the one still powered on the sealed platform.
  const lamps=[[],[],[]]
  const dimSignal=[0x516461,0x55615f,0xffb451], dimPath=0x47616a
  box(4.95,1.95,-14.9,.18,3.9,.18,iron)
  box(4.95,3.65,-14.72,.83,1.88,.38,0x14242d)
  for(const [i,color] of dimSignal.entries()){
    const y=4.19-i*.54
    box(4.95,y+.17,-14.45,.57,.1,.25,0x454b47)
    lamps[i].push(parts.length)
    box(4.95,y,-14.48,.37,.27,.10,color)
    for(const side of [-1,1]){
      lamps[i].push(parts.length)
      box(side*2.2,.012,-2-i*4,.10,.02,1.3,dimPath)
    }
  }
  const batch=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),parts.length)
  batch.name='Third signal platform'
  const transform=new T.Object3D(), color=new T.Color()
  for(const [i,[x,y,z,w,h,d,hex]] of parts.entries()){
    transform.position.set(x,y,z)
    transform.scale.set(w,h,d)
    transform.updateMatrix()
    batch.setMatrixAt(i,transform.matrix)
    batch.setColorAt(i,color.setHex(hex))
  }
  // Light the existing metal facets. A solid marker around the wrist
  // obscures the knife in close-up and can linger in a paused combo.
  const steel=blade.prop.material
  steel.emissive.setHex(0xffae73)
  steel.emissiveIntensity=0
  let lit=0,wonAt=null
  function update(rival,now){
    if(rival.hp>0 && rival.mode==='jactonTell'){
      const progress=T.MathUtils.clamp((now-rival.modeSince)/Math.max(1,rival.modeUntil-rival.modeSince),0,1)
      steel.emissiveIntensity=.20+.48*progress
    }else steel.emissiveIntensity=0
    if(rival.hp>0) wonAt=null
    else if(wonAt===null) wonAt=now
    const level=wonAt===null?0:Math.min(3,1+Math.floor((now-wonAt)/300))
    if(lit===level) return
    for(const [i,indices] of lamps.entries()){
      for(const [j,index] of indices.entries()){
        batch.setColorAt(index,color.setHex(i<level?0xb6efc7:j===0?dimSignal[i]:dimPath))
        batch.instanceColor.addUpdateRange(index*3,3)
      }
    }
    batch.instanceColor.needsUpdate=true
    lit=level
  }
  return {scenery:batch,update}
}
