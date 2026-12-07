import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,PerspectiveCamera,Scene,Texture,Vector3} from 'three'
import {createReaperFx} from '../lib/frost-blade-reaper-fx.mjs'
import {makeJacton} from '../lib/frost-blade-jacton.mjs'
import {beginBlade,bladeSetup,stepBlade} from '../lib/frost-blade-drill.mjs'
import {FROST_RULES} from '../lib/playground-frost.mjs'

const actor=makeJacton(new Texture()),scene=new Scene()
scene.add(actor.root)
const draw=createReaperFx(scene,actor)
const [wake,ring,rim]=['wake','landing','armor'].map(k=>scene.getObjectByName('Cut Off '+k))
const none=()=>assert.ok(!wake.visible&&!ring.visible&&!rim.visible)
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,`${a} != ${b}`)
const {cutOff,skills}=FROST_RULES
const whiff=stepBlade(stepBlade(bladeSetup('reaper'),820),FROST_RULES.reaper.impact,{moveX:1})
const retreat=stepBlade(beginBlade(whiff,'burst'),skills.burst.windup-cutOff.reactionLead)

test('Cut Off follows the real backstep and touchdown, without flashing on a successful evade',()=>{
  const start=stepBlade(beginBlade(whiff,'spike'),skills.spike.windup-cutOff.reactionLead)
  assert.equal(start.rival.mode,'cutOff')
  for(const t of [cutOff.backstep,cutOff.backstep/2,cutOff.backstep]){
    const s=stepBlade(start,t)
    draw(s)
    assert.ok(wake.visible&&!rim.visible)
    const origin=wake.localToWorld(new Vector3(0,0,-1))
    near(origin.x,start.rival.x)
    near(origin.z,start.rival.z)
    const band=new Box3().setFromObject(wake)
    assert.ok(band.min.y>s.rival.groundY&&band.min.y<s.rival.groundY+.045)
    assert.ok(band.max.y<s.rival.groundY+.51)
    assert.equal(ring.visible,t===cutOff.backstep)
    if(ring.visible){
      near(ring.position.x,s.rival.x)
      near(ring.position.y,s.rival.groundY+.027)
      near(ring.position.z,s.rival.z)
    }
  }
  draw(stepBlade(start,cutOff.duration))
  none()
  draw(whiff)
  none()
})

test('when the ledge cuts the slide short, the low trail stays above that floor and inside the actual path',()=>{
  const {x,z,height,depth}=FROST_RULES.platform
  const edge={x,z:z-depth/2+.1,y:height,groundY:height}
  const raised={...whiff,rival:{...whiff.rival,...edge},player:{...whiff.player,...edge,z:edge.z+1}}
  const s=stepBlade(beginBlade(raised,'burst'),skills.burst.windup-cutOff.reactionLead+cutOff.backstep)
  draw(s)
  assert.ok(wake.visible&&ring.visible)
  near(wake.scale.z,.1)
  assert.ok(wake.material.uniforms.gain.value<.1)
  const band=new Box3().setFromObject(wake)
  assert.ok(band.min.y>height&&band.max.y<height+.51)
  near(band.min.z,s.rival.z)
  near(band.max.z,edge.z)
  near(ring.material.uniforms.floorY.value,height)
})

test('each armored packet re-ignites the edge, even against the wall without horizontal travel',()=>{
  const z=-FROST_RULES.bound+FROST_RULES.rival.radius
  const pinned={...whiff,rival:{...whiff.rival,x:0,z},player:{...whiff.player,x:0,z:z+1.1}}
  const cast=beginBlade(pinned,'burst')
  for(const packet of [0,1,2,0]){
    const t=skills.burst.windup+packet*skills.burst.packetInterval
    draw(stepBlade(cast,t-1))
    if(packet===0)assert.ok(!rim.visible)
    else assert.ok(rim.material.uniforms.pulse.value<.01)
    const hit=stepBlade(cast,t)
    assert.equal(hit.lastPlayerEvent.armored,true)
    draw(hit)
    assert.ok(rim.visible&&!wake.visible)
    near(rim.material.uniforms.pulse.value,1)
    near(rim.material.uniforms.gain.value,1)
    draw({...hit,rival:{...hit.rival,hp:1}})
    assert.equal(rim.material.uniforms.tint.value.getHex(),0xff2951)
    draw(hit,true)
    none()
  }
  const hit=stepBlade(retreat,cutOff.reactionLead)
  draw(hit)
  assert.ok(rim.visible)
  draw(stepBlade(hit,175))
  assert.ok(!rim.visible)
  for(const mode of ['frozen','held','launch','ko']){
    draw({...hit,rival:{...hit.rival,mode}})
    none()
  }
  const lethal=stepBlade({...retreat,rival:{...retreat.rival,hp:1}},cutOff.reactionLead)
  draw(stepBlade(lethal,40))
  assert.ok(rim.visible&&!ring.visible&&!wake.visible)
  draw(stepBlade(lethal,176))
  none()
})

test('the local depth pass shares the posed meshes and camera depth, and restores materials and target',()=>{
  const s=stepBlade(retreat,cutOff.reactionLead)
  actor.root.position.set(s.rival.x,s.rival.groundY,s.rival.z)
  actor.root.rotation.y=Math.PI-s.rival.yaw
  actor.pose(s)
  draw(s)
  assert.ok(rim.visible&&rim.material.depthTest&&!rim.material.depthWrite)
  const materials=new Map(),camera=new PerspectiveCamera(36,1.6,.05,65)
  actor.root.traverseVisible(mesh=>{if(mesh.isMesh)materials.set(mesh,mesh.material)})
  camera.position.set(4,2.4,2)
  camera.lookAt(0,1,0)
  camera.updateMatrixWorld()
  let target=null,skinned=0,depth
  const renderer={
    getRenderTarget:()=>target,
    setRenderTarget:value=>{target=value},
    render:(root,zoom)=>{
      assert.equal(target.depthTexture,rim.material.uniforms.depthMap.value)
      assert.equal(root,actor.root)
      const rect=rim.material.uniforms.rect.value
      root.traverseVisible(o=>{
        if(o.isMesh)assert.ok(o.material.isMeshDepthMaterial)
        if(o.isSkinnedMesh){
          skinned++
          depth=o.material
        }
        if(!o.isBone)return
        const point=o.getWorldPosition(new Vector3())
        const screen=point.clone().project(camera),local=point.project(zoom)
        near(screen.z,local.z)
        near(screen.x,rect.x+local.x*rect.z)
        near(screen.y,rect.y+local.y*rect.w)
        assert.ok(Math.abs(local.x)<1&&Math.abs(local.y)<1)
      })
    },
  }
  rim.onBeforeRender(renderer,scene,camera)
  assert.ok(skinned>0)
  for(const [mesh,material] of materials)assert.equal(mesh.material,material)
  assert.equal(target,null)
  renderer.render=()=>{throw Error('lost context')}
  assert.throws(()=>rim.onBeforeRender(renderer,scene,camera),/lost context/)
  for(const [mesh,material] of materials)assert.equal(mesh.material,material)
  assert.equal(target,null)
  const owned=[depth,rim.material.uniforms.depthMap.value.renderTarget]
  let disposed=0
  for(const item of owned)item.addEventListener('dispose',()=>disposed++)
  rim.material.dispose()
  assert.equal(disposed,owned.length)
})
