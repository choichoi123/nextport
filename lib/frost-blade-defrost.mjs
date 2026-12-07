import * as T from 'three'
import { FROST_RULES } from './playground-frost.mjs'
import { splinter, starTexture } from './frost-blade-fx.mjs'

const duration=FROST_RULES.hiddenSkills.defrost.duration
const release=540, cancelFade=85
const smooth=T.MathUtils.smoothstep

// Short, forked pieces of the same raw ice as the slide claws. The glove
// points along +Z in its own frame, even as Louise turns her palm over.
function makeCluster(hand,shape,material){
  const cluster=new T.Group()
  cluster.name='Defrost glove'
  cluster.visible=false
  const blades=new T.InstancedMesh(shape,material,15)
  const piece=new T.Object3D()
  for(let i=0;i<blades.count;i++){
    const a=i*2.39996, x=Math.cos(a), y=Math.sin(a)
    const radius=i?.038+.002*i:0
    const lean=i?.17+.027*i:.026
    piece.position.set(x*radius,y*radius,.026-.007*i)
    piece.rotation.set(-y*lean,x*lean,a+.2)
    const length=i?.36-.016*i+.050*Math.cos(i*4.3):.45
    piece.scale.set(length*1.62,length*2.64,length)
    piece.updateMatrix()
    blades.setMatrixAt(i,piece.matrix)
  }
  const gleam=new T.Sprite(new T.SpriteMaterial({
    map:starTexture(),blending:T.AdditiveBlending,toneMapped:false,depthWrite:false,
  }))
  gleam.position.set(.012,.006,.445)
  cluster.add(blades,gleam)
  hand.add(cluster)
  return {cluster,gleam}
}

export function createFrostDefrost(scene,actor){
  const shape=splinter(4)
  const material=new T.MeshBasicMaterial({
    vertexColors:true,side:T.DoubleSide,toneMapped:false,transparent:true,forceSinglePass:true,
  })
  const {cluster,gleam}=makeCluster(actor.leftHand,shape,material)
  const chips=new T.InstancedMesh(shape,material.clone(),21)
  chips.name='Defrost chips'
  chips.visible=false
  chips.frustumCulled=false
  chips.instanceMatrix.setUsage(T.DynamicDrawUsage)
  actor.root.add(chips)
  // Sample the release pose once. Chips depart the glove at the same
  // position even if the timeline jumps into the middle of the flick.
  actor.pose(release,null,0,'defrost')
  const launch=actor.root.worldToLocal(actor.leftHand.localToWorld(new T.Vector3(0,0,.22)))
  actor.pose(-1,null)
  const shard=new T.Object3D()
  return (state,cast,t)=>{
    const active=cast?.player.mode==='defrost'
    const elapsed=active?t:cast?.defrostFrom
    const visible=Number.isFinite(elapsed) && elapsed>=0 && elapsed<duration &&
      t>=0 && (active || t<cancelFade)
    cluster.visible=chips.visible=false
    if(!visible)return

    // Interrupts retain the shape at the point of cancellation but never
    // start a flick that hasn't happened yet. No gameplay timer is changed.
    const alpha=active?1:1-smooth(t,0,cancelFade)
    const form=smooth(elapsed,65,255)
    const shed=smooth(elapsed,release-18,release+85)
    const power=form*(1-shed)
    cluster.visible=power*alpha>.004
    if(cluster.visible){
      cluster.scale.set(.38+.62*power,.38+.62*power,power)
      material.opacity=alpha*power
      const glint=Math.sin(Math.PI*smooth(elapsed,246,420))
      gleam.scale.setScalar(.13+.20*glint)
      gleam.material.opacity=material.opacity*(.39+.60*glint)
    }

    if(elapsed<release)return
    const age=elapsed-release+(active?0:t)
    const span=duration-release
    chips.visible=age<span
    if(!chips.visible)return
    const u=age/span
    chips.material.opacity=alpha*(1-smooth(u,.56,1))
    for(let i=0;i<chips.count;i++){
      const a=i*2.39996, x=Math.cos(a), z=Math.sin(a)
      // Body +X is Louise's left. Fragments leave the hand outwards,
      // spread in depth and drop away rather than following the wrist back.
      shard.position.set(launch.x+.04*x+(.48+.31*x)*u,
        Math.max(.04,launch.y+.07*z+(.34*Math.cos(4.7*i)-.35)*u-.55*u*u),
        launch.z+.058*z+(.23+.29*z)*u)
      shard.rotation.set(a+.85*u,a+4*u,2.81*i+u)
      const size=(i%5===0?.125:.038+.010*(i%3))*(1-.64*smooth(u,.44,1))
      shard.scale.set(size*2.2,size*3.1,size)
      shard.updateMatrix()
      chips.setMatrixAt(i,shard.matrix)
    }
    chips.instanceMatrix.needsUpdate=true
  }
}
