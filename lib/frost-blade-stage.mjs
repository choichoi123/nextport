import * as T from 'three'
import { FROST_RULES } from './playground-frost.mjs'
import { createSignalStation, stationFloor } from './frost-blade-station.mjs'

function shadow(scene) {
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 v;
      void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;
      void main(){gl_FragColor=vec4(.01,.02,.06,.82*exp(-16.*dot(v,v)));}`,
  })
  const patch=new T.Mesh(new T.PlaneGeometry(1.65,1.05),material)
  patch.rotation.x=-Math.PI/2
  scene.add(patch)
  return patch
}

function signalTowers(){
  // A ring of signal towers. All objects stay beyond the playable boundary.
  const parts=[]
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12
    const add=(radius,y,w,h,d,color,dx=0)=>parts.push([radius,a,dx,y,w,h,d,color])
    add(16,4.2,.42,8.4,1,0x182939)
    add(16,0.56,4.4,1.1,.62,0x192835)
    add(16,6.4,4.4,1.7,.72,0x172234)
    add(15.43,3.9,.075,2.9,.13,0x87defa)
    add(15.45,1.1,4.05,.025,.05,0x79c1e5)
    for(let j=0;j<3;j++)add(15.39,2.13-j*.205,.14,.12,.13, j===1?0xffae63:0x586675)
    for(let j=1;j<4;j++)add(16.4,3.4,.075,4.6,.11,0x233446,j*1.04)
    add(22,2,2.8,4+Math.sin(i*73)*2,3.7,0x0a2335)
  }
  const frame=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),parts.length)
  const temp=new T.Object3D()
  parts.forEach(([r,a,dx,y,w,h,d,c],i)=>{
    temp.rotation.y=a
    temp.position.set(r*Math.sin(a)+dx*Math.cos(a),y,r*Math.cos(a)-dx*Math.sin(a))
    temp.scale.set(w,h,d)
    temp.updateMatrix()
    frame.setMatrixAt(i,temp.matrix)
    frame.setColorAt(i,new T.Color(c))
  })
  return frame
}

export function createBladeStage(scene,louise,jacton,{story=false}={}) {
  scene.background=new T.Color(story?0x1e303a:0x496479)
  scene.fog=new T.Fog(story?0x263d48:0x426077,6,27)
  scene.add(new T.HemisphereLight(0xe9faff,0xa3bdde,1.62))
  for (const [color,intensity,x,y,z] of [
    [0xffecd7,2.5,3,4,1.8],[0xbbebff,3.7,-4,2,1],[0xbfdcff,2.25,.2,1,-3]
  ]) {
    const light=new T.DirectionalLight(color,intensity)
    light.position.set(x,y,z)
    scene.add(light)
  }
  const material=new T.ShaderMaterial({
    vertexShader:`varying vec3 world;
      void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
    fragmentShader:story?stationFloor:`varying vec3 world;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*41783.45);}
      void main(){
        vec2 p=world.xz;
        vec2 aa=max(fwidth(p),vec2(.002));
        vec2 d=abs(p-floor(p+.5));
        float line=1.-smoothstep(.0,1.,min(d.x/aa.x,d.y/aa.y));
        float bolt=1.-smoothstep(.003,.016,length(d));
        float grain=hash(floor(p*150.))*.023+hash(floor(p))*.018;
        vec3 col=vec3(.085,.15,.20)+grain;
        col+=vec3(.054,.104,.13)*exp(-length(p)*.27);
        col+=vec3(.43,.65,.7)*(line*.36+bolt*.7);
        float dist=max(abs(p.x),abs(p.y));
        col+=vec3(.46,.78,.95)*exp(-abs(dist-9.)*42.);
        float rad=length(p);
        float track=abs(rad-4.);
        col+=vec3(.12,.19,.26)*exp(-track*100.);
        if(track<=.057)col+=vec3(.09,.18,.22)*pow(.5+.5*cos(atan(p.y,p.x)*180.),18.);
        gl_FragColor=vec4(mix(col,vec3(.26,.37,.46),smoothstep(4.,28.,length(cameraPosition-world))),1.);
      }`,
  })
  const floor=new T.Mesh(story?new T.PlaneGeometry(2*(FROST_RULES.bound+.32),34):new T.PlaneGeometry(66,66),material)
  // Shade the grid only where the opaque fighters, ledge and ice leave it visible.
  floor.renderOrder=1
  floor.rotation.x=-Math.PI/2
  scene.add(floor)
  const platform=FROST_RULES.platform
  const wall=new T.Mesh(new T.BoxGeometry(platform.width,platform.height,platform.depth),
    new T.MeshStandardMaterial({color:0x314852}))
  wall.position.set(platform.x,platform.height/2,platform.z)
  wall.add(new T.LineSegments(new T.EdgesGeometry(wall.geometry),new T.LineBasicMaterial({color:story?0x91aaa9:0x81d7ea})))
  scene.add(wall)
  const station=story?createSignalStation(jacton.blade):null
  scene.add(station?.scenery??signalTowers())
  const flakes=new T.BufferGeometry()
  const xyz=[]
  for(let i=1;i<360;i++)
    xyz.push(12*Math.sin(i*12.345),5*(i/360),12*Math.sin(i*33.71))
  flakes.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  const snow=new T.Points(flakes,new T.PointsMaterial({color:0xc2edff,size:.014,transparent:true,opacity:.48}))
  scene.add(snow)
  const left=shadow(scene),right=shadow(scene)
  const feet=[]
  for(const actor of [louise,jacton]){
    actor.root.traverse(bone=>{
      if(bone.isBone && /ankle/i.test(bone.name))
        feet.push({actor,bone,patch:shadow(scene)})
    })
  }
  return ({player,rival,now},camera,inspectRival=false,shoulder=false)=>{
    station?.update(rival,now)
    for(const {actor,bone,patch} of feet){
      const a=actor===louise?player:rival
      const point=patch.position
      point.set(0,-.085,.044)
      bone.localToWorld(point)
      const weight=1-T.MathUtils.smoothstep(point.y-a.groundY,.02,.31)
      patch.visible=actor.root.visible&&weight>.01
      patch.scale.set(.19*weight,.52*weight,1)
      patch.rotation.z=-a.yaw
      point.y=a.groundY+.01
    }
    // Fade the raised platform when the orbit camera would look through it.
    wall.visible=shoulder || !(camera.position.x>3.7 && player.x<4 && rival.x<4) &&
      !(inspectRival && player.x<2.5 && rival.x<2.5)
    left.visible=louise.root.visible
    left.position.set(player.x,player.groundY+.008,player.z)
    right.position.set(rival.x,rival.groundY+.008,rival.z)
    const drop=rival.mode==='down'?Math.min(1,(rival.modeUntil-now)/360):
      rival.mode==='launch'?Math.min(1,(now-rival.modeSince)/720):0
    right.scale.y=1+drop*1.15
    right.rotation.z=-rival.yaw
    right.position.x-=Math.sin(rival.yaw)*drop*.38
    right.position.z+=Math.cos(rival.yaw)*drop*.38
    snow.rotation.y=now*.000015
  }
}
