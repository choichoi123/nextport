import * as T from 'three'
import { FROST_RULES } from './playground-frost.mjs'
import { ink,ribbons,show } from './frost-blade-jacton-ribbons.mjs'

const {memento:rule}=FROST_RULES
const fade=T.MathUtils.smoothstep

function rupture(tint){
  const mesh=new T.Mesh(new T.PlaneGeometry(5,5),ink(tint,`
    vec2 p=(st-.5)*5.;
    float r=length(p),a=atan(p.y,p.x+.00001);
    float sector=16.*a/6.283185;
    float id=floor(sector+.5),phase=mod(id,16.)*17.27;
    float bend=abs(fract(2.1*r+phase)-.5)-.25;
    float spine=(sector-id+.11*cos(phase))*r*.393+bend*.18;
    float split=max(0.,r-.54-.19*sin(phase));
    float d=min(abs(spine),abs(spine-.31*split)+split*.026);
    float end=1.51+.51*sin(phase);
    float fissure=(1.-smoothstep(end*.7,end,r))*(1.-smoothstep(front,front+.04,r));
    float hot=exp(-46.*d)*fissure;
    float chasm=exp(-12.*d)*fissure;
    // Broken concentric rims run ahead of the furrows.
    float rim=r-front+.037*sin(a*6.);
    float crest=exp(-31.*abs(rim))*(.65+.35*sin(a*9.+r));
    float echo=exp(-48.*abs(rim+.17))*max(0.,cos(a*5.-r));
    float flash=exp(-2.6*r)*(1.-smoothstep(.4,1.8,front));
    float glow=hot+crest+flash;
    vec3 color=tint*(.009+1.55*glow)+vec3(.91,.025,.16)*echo+
      vec3(.93,.56,.65)*pow(min(1.,glow),4.);
    gl_FragColor=vec4(color,min(1.,3.15*chasm+1.7*glow+echo));
  `))
  mesh.name='Memento rupture'
  mesh.rotation.x=-Math.PI/2
  return mesh
}

export function createMementoFx(scene,jacton,tint){
  const rush=ribbons('Memento rush',tint),drop=ribbons('Memento descent',tint,true),ground=rupture(tint)
  const chips=new T.InstancedMesh(new T.OctahedronGeometry(1),ink(tint,'gl_FragColor=vec4(chip,1.);'),48)
  chips.name='Memento sparks'
  chips.frustumCulled=false
  const hot=new T.Color(0xffdfed),ember=new T.Color(0xfa2552),black=new T.Color(0x241632)
  const stamp=new T.Object3D(),axis=new T.Vector3(0,0,1),dir=new T.Vector3()
  const grips=[new T.Vector3(),new T.Vector3()]
  scene.add(rush,drop,ground,chips)
  return ({now,player:p,rival:r,lastRivalEvent:e},active)=>{
    rush.visible=drop.visible=ground.visible=chips.visible=false
    if(!active||e?.action!=='memento'||e.type!=='rivalHit')return
    const held=p.mode==='mementoHeld'&&(r.mode==='mementoCarry'||r.mode==='mementoSlam')
    const dt=now-e.at
    const hit=e.stage==='slam'&&e.damage>0
    if(dt<0||(!hit&&!held))return
    if(held){
      // A stopped carry still runs for the full duration. Measure its
      // displacement from the catch so seeking needs no prior frame.
      const travel=Math.hypot(p.x-e.x,p.z-e.z)
      const stopped=dt-rule.carryDuration*travel/rule.advanceDistance
      rush.rotation.y=Math.PI-e.yaw
      rush.position.set(r.x,r.groundY,r.z)
      rush.scale.z=travel
      show(rush,r.groundY,fade(travel,0,.48)*(1-fade(stopped,0,120)))
    }
    if(r.mode==='mementoSlam'&&(!hit||dt<100)){
      const t=hit?1:(now-r.modeSince)/rule.slamHitOffset
      drop.position.set(p.x,p.groundY,p.z)
      drop.rotation.y=Math.atan2(p.x-r.x,p.z-r.z)
      show(drop,p.groundY,hit?1-fade(dt,0,100):fade(t,0,.26),.1+.95*t*t)
    }
    if(hit&&dt<410){
      ground.position.set(e.x,e.y+.028,e.z)
      show(ground,e.y,1-fade(dt,130,410),.73+1.51*(1-(1-dt/410)**4))
    }
    const t=dt/(hit?370:142)
    if(t>=1)return
    show(chips,hit?e.y:p.groundY,1-fade(t,.43,1))
    if(!hit){
      jacton.gripPosition(-1,grips[0])
      jacton.gripPosition(1,grips[1])
    }
    chips.count=hit?48:16
    const spread=1-(1-t)**2
    for(let i=0;i<chips.count;i++){
      const a=i*2.39996,rock=hit&&i%4===0
      if(hit){
        const h=.18+.067*(i%8),range=.81+.17*(i%7)
        dir.set(Math.cos(a),0,Math.sin(a))
        stamp.position.set(e.x,e.y+.07+4*h*t*(1-t),e.z).addScaledVector(dir,.47+range*spread)
        dir.y=2*h*(1-2*t)/range
      }else{
        // Spray outward from the two glove sockets, clear of the grip.
        dir.subVectors(grips[i%2],grips[1-i%2]).normalize()
        dir.applyAxisAngle(T.Object3D.DEFAULT_UP,.82*Math.sin(a))
        dir.y=1.23*Math.cos(a)
        stamp.position.copy(grips[i%2]).addScaledVector(dir.normalize(),.12+spread*(.24+.06*(i%3)))
      }
      stamp.quaternion.setFromUnitVectors(axis,dir.normalize())
      if(rock)stamp.rotateX(i+6*t)
      const size=(rock?.043:hit?.018:.013)*(1-.52*t)
      stamp.scale.set(size,size*.69,size*(rock?1.6:hit?9:5))
      stamp.updateMatrix()
      chips.setMatrixAt(i,stamp.matrix)
      chips.setColorAt(i,rock?black:i%3===0?hot:i%3===1?tint:ember)
    }
    chips.instanceMatrix.needsUpdate=chips.instanceColor.needsUpdate=true
  }
}
