import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, InstancedMesh, Mesh, Scene, PerspectiveCamera } from 'three'
import { createFrostBurst } from '../lib/frost-blade-burst.mjs'
import { createBladeFx } from '../lib/frost-blade-fx.mjs'
import { createEffectPreparation } from '../lib/frost-blade-prepare.mjs'

test('prepare shared and instanced ice on idle frames without changing effect visibility',async()=>{
  const camera=new PerspectiveCamera(),scene=new Scene()
  const floor=new Mesh(),field=new Group(),shelf=new Mesh()
  const chips=new InstancedMesh(floor.geometry,floor.material,3)
  field.name='Permafrost'
  shelf.name='Ice shelf'
  shelf.material.iceMap={image:null}
  field.visible=shelf.visible=chips.visible=false
  field.add(floor,floor.clone())
  scene.add(new Mesh(),chips,field,shelf)
  const callbacks=[],calls=[]
  let idle=true
  const renderer={
    compileAsync:(...params)=>calls.push(params),
    initTexture:texture=>calls.push(texture),
  }
  const queue=createEffectPreparation(renderer,camera,scene,()=>idle,fn=>callbacks.push(fn))
  queue.resume()
  idle=false // input arrived after scheduling
  await callbacks.shift()()
  assert.equal(calls.length,0)
  idle=true
  queue.resume()
  queue.resume()
  assert.equal(callbacks.length,1)
  await callbacks.shift()()
  shelf.material.iceMap.image={}
  while(callbacks.length)await callbacks.shift()()
  assert.deepEqual(calls,[
    [floor,camera,scene],shelf.material.iceMap,[chips,camera,scene],[shelf,camera,scene],
  ])
  assert.equal(field.visible,false)
  assert.equal(floor.parent,field)
})

test('inspect linked programs once between compiles including fade and both sides',async()=>{
  const scene=new Scene(),field=new Group()
  field.name='Permafrost'
  field.visible=false
  const floor=new Mesh(),snow=new Mesh()
  snow.name='Permafrost snow'
  field.add(floor,snow)
  scene.add(field)
  const callbacks=[],calls=[]
  let ready=false
  const programs=[{isReady:()=>ready,getUniforms:()=>calls.push('body')}]
  const renderer={
    info:{programs},
    compileAsync(node){
      calls.push(node)
      if(node===snow)programs.push(
        {getUniforms:()=>calls.push('back')},{getUniforms:()=>calls.push('front')})
    },
  }
  const queue=createEffectPreparation(renderer,new PerspectiveCamera(),scene,()=>true,fn=>callbacks.push(fn))
  queue.resume()
  await callbacks.shift()()
  assert.equal(calls.length,0)
  ready=true
  while(callbacks.length){
    const before=calls.length
    await callbacks.shift()()
    assert.equal(calls.length,before+1)
  }
  assert.deepEqual(calls,['body',snow,'front','back',floor])
})

test('prepare the first Shard and both sword effects before guides and repeated shots',async()=>{
  const scene=new Scene(),guide=new Mesh(),fan=new Mesh()
  const actor={root:new Group(),hand:new Group(),pose(){}}
  actor.root.add(actor.hand)
  scene.add(guide,actor.root)
  createBladeFx(scene,actor)
  createFrostBurst(scene,actor)
  fan.name='Dry Ice'
  scene.add(fan)
  for(const node of scene.children)node.visible=false

  const callbacks=[],calls=[]
  const renderer={compileAsync:node=>calls.push(node)}
  const queue=createEffectPreparation(renderer,new PerspectiveCamera(),scene,()=>true,fn=>callbacks.push(fn))
  queue.resume()
  while(callbacks.length)await callbacks.shift()()
  const shot=scene.getObjectByName('Shard first shot')
  const sword=scene.getObjectByName('Crystal sword')
  const ribbon=scene.getObjectByName('Crystal ribbon')
  const priorities=[fan,...shot.children,sword.children[0],ribbon,guide]
  let previous=-1
  for(const node of priorities){
    const index=calls.indexOf(node)
    assert.ok(index>previous)
    previous=index
  }
})

test('batch cached lookups within the idle budget and yield on a slow lookup or input',async t=>{
  let now=0,count=0,idle=true
  t.mock.method(performance,'now',()=>now)
  const callbacks=[]
  const programs=Array.from({length:8},()=>({
    getUniforms(){
      count++
      if(count===6)now+=1
      if(count===7)idle=false
    },
  }))
  const queue=createEffectPreparation({info:{programs}},new PerspectiveCamera(),new Scene(),
    ()=>idle,fn=>callbacks.push(fn))
  const run=remaining=>callbacks.shift()({timeRemaining:()=>remaining})
  queue.resume()
  await run(10)
  assert.equal(count,4)
  await run(3)
  assert.equal(count,5)
  await run(10)
  assert.equal(count,6)
  await run(10)
  assert.equal(count,7)
  assert.equal(callbacks.length,0)
  idle=true
  queue.resume()
  await run(10)
  assert.equal(count,8)
  assert.equal(callbacks.length,0)
})

test('a timed-out idle callback respects input and takes only one lookup at rest',async t=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'requestIdleCallback')
  t.after(()=>{
    if(prior)Object.defineProperty(globalThis,'requestIdleCallback',prior)
    else delete globalThis.requestIdleCallback
  })
  const slots=[]
  globalThis.requestIdleCallback=(fn,options)=>{
    assert.equal(options.timeout,16)
    slots.push(()=>fn({didTimeout:true,timeRemaining:()=>0}))
  }
  let idle=true,lookups=0
  const programs=Array.from({length:2},()=>({getUniforms:()=>lookups++}))
  const queue=createEffectPreparation({info:{programs}},new PerspectiveCamera(),new Scene(),()=>idle)
  queue.resume()
  idle=false
  await slots.shift()()
  assert.equal(lookups,0)
  assert.equal(slots.length,0)
  idle=true
  queue.resume()
  await slots.shift()()
  assert.equal(lookups,1)
  queue.dispose()
  await slots.shift()()
  assert.equal(lookups,1)
})

test('a preset change during linking retires the previous renderer queue',async()=>{
  const scene=new Scene(),group=new Group()
  group.visible=false
  group.add(new Mesh(),new Mesh())
  scene.add(group)
  const callbacks=[]
  let resolve
  const renderer={compileAsync:()=>new Promise(done=>{resolve=done})}
  const queue=createEffectPreparation(renderer,new PerspectiveCamera(),scene,()=>true,fn=>callbacks.push(fn))
  queue.resume()
  const compiling=callbacks.shift()()
  queue.resume()
  assert.equal(callbacks.length,0)
  queue.dispose()
  resolve()
  await compiling
  assert.equal(callbacks.length,0)
})
