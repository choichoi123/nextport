import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene,Group } from 'three'
import { createFrost,stepFrost,FROST_RULES } from '../lib/playground-frost.mjs'
import { createFrostPermafrost } from '../lib/frost-blade-permafrost.mjs'
import { createFrostFan } from '../lib/frost-blade-fan.mjs'

const start=()=>createFrost('charge',{passiveRival:true,rivalKind:'jacton'})
const {range,windup}=FROST_RULES.skills.ultimate

test('Permafrost uses the fan ice map, fills its whole disk at impact, and rewinds',()=>{
  const scene=new Scene()
  createFrostFan(scene,{hand:new Group()})
  const draw=createFrostPermafrost(scene)
  const root=scene.getObjectByName('Permafrost')
  const field=scene.getObjectByName('Permafrost floor').material.uniforms
  assert.equal(field.ice,scene.getObjectByName('Ice shelf').material.uniforms.ice)
  const cast=stepFrost(start(),0,{action:'ultimate'})
  function seek(t){
    const state=stepFrost(cast,t)
    draw(state,cast,t,state.lastPlayerEvent)
  }
  seek(90)
  assert.equal(field.front.value,0)
  seek(windup-1)
  assert.ok(field.front.value<range)
  seek(windup)
  assert.equal(field.front.value,range)
  assert.deepEqual(field.altitude.value.toArray(),[-2.35,1.3])
  const pos=scene.getObjectByName('Permafrost forest').geometry.attributes.position
  const quadrants=new Set()
  let height=0
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),distance=Math.hypot(x,z)
    assert.ok(distance<=range)
    if(distance>range-.03)quadrants.add(Math.sign(x)+2*Math.sign(z))
    height=Math.max(height,pos.getY(i))
  }
  assert.equal(quadrants.size,4)
  assert.ok(height>1.8)
  seek(windup+1200)
  assert.ok(field.melt.value>0)
  seek(windup+1560)
  assert.equal(root.visible,false)
  seek(windup)
  assert.equal(root.visible,true)
  assert.equal(field.melt.value,0)
})

test('air cast stays anchored at impact through a linked cast, never across unrelated reviews',()=>{
  const scene=new Scene(),draw=createFrostPermafrost(scene)
  const uniforms=scene.getObjectByName('Permafrost forest').material.uniforms
  const root=scene.getObjectByName('Permafrost')
  const initial=start()
  Object.assign(initial.player,{y:FROST_RULES.platform.height,drop:{defrost:true}})
  const cast=stepFrost(initial,0,{action:'ultimate'})
  const sample=stepFrost(cast,510,{moveX:1})
  const {x,y,z}=sample.lastPlayerEvent.origin
  assert.notEqual(x,sample.player.x)
  assert.notEqual(y,sample.player.y)
  draw(sample,cast,510,sample.lastPlayerEvent)
  assert.deepEqual(uniforms.center.value.toArray(),[x,y,z])
  assert.ok(uniforms.altitude.value.x<0 && uniforms.altitude.value.y>FROST_RULES.platform.height)
  const follow=stepFrost(stepFrost(sample,290),0,{action:'light'})
  draw(stepFrost(follow,320),follow,320)
  assert.equal(root.visible,true)
  assert.deepEqual(uniforms.center.value.toArray(),[x,y,z])
  const other=stepFrost(start(),0,{action:'light'})
  draw(stepFrost(other,320),other,320)
  assert.equal(root.visible,false)
  draw(sample,cast,510,sample.lastPlayerEvent)
  draw(start(),null,-1)
  assert.equal(root.visible,false)
})

test('the rasterized floor covers the full advancing circle and keeps partial ledge hits',()=>{
  const scene=new Scene(),draw=createFrostPermafrost(scene)
  const floor=scene.getObjectByName('Permafrost floor')
  const wall=scene.getObjectByName('Permafrost platform')
  const {platform}=FROST_RULES
  const initial=start()
  Object.assign(initial.player,{x:platform.x-platform.width/2-range+.01,z:platform.z})
  const cast=stepFrost(initial,0,{action:'ultimate'})
  const seek=t=>draw(cast,cast,t)
  const pos=floor.geometry.attributes.position
  seek(windup-200)
  assert.ok(!floor.visible&&!wall.visible)
  for(const t of [windup-170,windup-90,windup,windup-90]){
    seek(t)
    const front=floor.material.uniforms.front.value
    assert.ok(floor.visible)
    assert.equal(wall.visible,t===windup)
    assert.equal(floor.scale.x,floor.scale.z)
    // Shortest distance to every polygon edge must exceed shader radius.
    for(let i=1;i<pos.count-1;i++){
      const x=pos.getX(i),z=pos.getZ(i)
      const dx=pos.getX(i+1)-x,dz=pos.getZ(i+1)-z
      assert.ok(floor.scale.x*Math.abs(x*dz-z*dx)/Math.hypot(dx,dz)>=front)
    }
  }
})

test('crystal facets share corners without changing winding or UV seams',()=>{
  const scene=new Scene()
  createFrostPermafrost(scene)
  const {attributes:{position,uv},index}=scene.getObjectByName('Permafrost forest').geometry
  const facets=index.count/9
  assert.ok(index.array instanceof Uint16Array)
  assert.equal(position.count,facets*4+facets/5)
  const u=[0,0,1,1,0,1,0,.5,1],v=[0,.6,0,0,.6,.6,.6,1,.6]
  for(let i=0;i<index.count;i++){
    const k=index.getX(i)
    assert.equal(uv.getX(k),u[i%9])
    assert.equal(uv.getY(k),Math.fround(v[i%9]))
  }
})
