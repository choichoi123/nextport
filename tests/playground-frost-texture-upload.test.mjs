import assert from 'node:assert/strict'
import test from 'node:test'
import { SRGBColorSpace,Texture } from 'three'
import { createFrostTextureUploader } from '../lib/playground-frost-texture-upload.mjs'

function fixture(t,options) {
  const frames=new Map(),calls=[],bitmaps=[],canvas=new EventTarget()
  let nextId=0
  const overrides={
    requestAnimationFrame:callback=>{frames.set(++nextId,callback);return nextId},
    cancelAnimationFrame:id=>frames.delete(id),
    createImageBitmap:async(image,options)=>{
      const bitmap={width:image.width,height:image.height,isBitmap:true,closed:false,close(){this.closed=true}}
      bitmaps.push({image,options,bitmap})
      return bitmap
    },
  }
  for(const [name,value] of Object.entries(overrides)) {
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true,writable:true})
    t.after(()=>descriptor?Object.defineProperty(globalThis,name,descriptor):delete globalThis[name])
  }
  const renderer={
    domElement:canvas,
    getContext:()=>({isContextLost:()=>false}),
    initTexture:texture=>{
      if(texture.image.isBitmap) assert.equal(texture.image.closed,false)
      calls.push([texture.name,texture.image.isBitmap?'bitmap':'source'])
    },
  }
  const uploader=createFrostTextureUploader(renderer,options)
  t.after(()=>uploader.dispose())
  async function paint() {
    assert.equal(frames.size,1)
    const [[id,callback]]=frames
    frames.delete(id)
    callback(id*16.7)
    await settled()
  }
  return {uploader,renderer,canvas,calls,frames,bitmaps,paint}
}

function makeAtlas(name) {
  const texture=new Texture({width:1300,height:1000})
  texture.name=name
  texture.generateMipmaps=false
  texture.colorSpace=SRGBColorSpace
  texture.needsUpdate=true
  return texture
}

const current=()=>true
const settled=()=>new Promise(setImmediate)

test('prioritises pending motion uploads while submitting one job each frame',async t=>{
  const {uploader,calls,paint}=fixture(t)
  let stale=false
  const old=uploader.prepare(makeAtlas('stale'),()=>!stale,{preferBitmap:false,priority:2})
  const statics=uploader.prepare(makeAtlas('static'),current,{preferBitmap:false})
  const active=uploader.prepare(makeAtlas('active'),current,{preferBitmap:false,priority:2})
  stale=true
  await paint()
  assert.deepEqual(calls,[['active','source']])
  await paint()
  assert.deepEqual(calls,[['active','source'],['static','source']])
  assert.deepEqual(await Promise.all([old,statics,active]),[false,true,true])
})

test('uses one asynchronously decoded atlas and restores its unchanged source after GPU submission',async t=>{
  const {uploader,calls,bitmaps,paint}=fixture(t)
  const texture=makeAtlas('pose'),image=texture.image,version=texture.version
  const ready=uploader.prepare(texture,current)
  await settled()
  assert.equal(texture.image,image)
  await paint()
  assert.equal(await ready,true)
  assert.deepEqual(calls,[['pose','bitmap']])
  assert.equal(bitmaps.length,1)
  assert.equal(bitmaps[0].image,image)
  assert.ok(bitmaps[0].bitmap.closed)
  assert.deepEqual(bitmaps[0].options,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'})
  assert.equal(texture.image,image)
  assert.equal(texture.version,version)
})

test('defers only background uploads and resumes them without restarting their request',async t=>{
  const {uploader,calls,paint}=fixture(t)
  let canSubmit=false
  const idle=uploader.prepare(makeAtlas('background'),current,{preferBitmap:false,canSubmit:()=>canSubmit})
  await paint()
  assert.deepEqual(calls,[])
  const motion=uploader.prepare(makeAtlas('cast'),current,{preferBitmap:false,priority:2})
  await paint()
  assert.equal(await motion,true)
  assert.deepEqual(calls,[['cast','source']])
  canSubmit=true
  await paint()
  assert.equal(await idle,true)
  assert.deepEqual(calls,[['cast','source'],['background','source']])
})

test('keeps a cold bitmap undecoded until its opening motion allows GPU work',async t=>{
  const {uploader,calls,bitmaps,paint}=fixture(t)
  let canSubmit=false
  const ready=uploader.prepare(makeAtlas('opening'),current,{deferBitmap:true,canSubmit:()=>canSubmit})
  await paint()
  assert.equal(bitmaps.length,0)
  assert.deepEqual(calls,[])
  canSubmit=true
  await paint()
  assert.equal(bitmaps.length,1)
  assert.deepEqual(calls,[])
  await paint()
  assert.equal(await ready,true)
  assert.deepEqual(calls,[['opening','bitmap']])
})

test('paces recovery uploads and checks the next action before resuming the queue',async t=>{
  const {uploader,calls,paint}=fixture(t,{recoverySpacingMs:()=>45})
  let active=false
  const options={preferBitmap:false,canSubmit:()=>!active}
  const first=uploader.prepare(makeAtlas('first'),current,options)
  const next=uploader.prepare(makeAtlas('next'),current,options)
  await paint()
  assert.equal(await first,true)
  await paint()
  await paint()
  assert.deepEqual(calls,[['first','source']])
  active=true
  await paint()
  assert.deepEqual(calls,[['first','source']])
  active=false
  await paint()
  assert.equal(await next,true)
  assert.deepEqual(calls,[['first','source'],['next','source']])
})

test('retries a failed bitmap upload with the original source and leaves mipmapped decoding unchanged',async t=>{
  const {uploader,renderer,calls,bitmaps,paint}=fixture(t)
  const init=renderer.initTexture
  renderer.initTexture=texture=>{
    init(texture)
    if(texture.image.isBitmap) throw Error('Rejected bitmap')
  }
  const pose=makeAtlas('pose'),version=pose.version
  const field=makeAtlas('mips');field.generateMipmaps=true
  const first=uploader.prepare(pose,current,{priority:2})
  const second=uploader.prepare(field,current)
  await settled()
  await paint()
  await paint()
  await paint()
  assert.deepEqual(await Promise.all([first,second]),[true,true])
  assert.deepEqual(calls,[['pose','bitmap'],['pose','source'],['mips','source']])
  assert.equal(pose.version,version+1)
  assert.equal(bitmaps.length,1)
  assert.ok(bitmaps[0].bitmap.closed)
})

test('falling back from unavailable bitmap decoding still serialises the original upload',async t=>{
  const {uploader,calls,paint}=fixture(t)
  globalThis.createImageBitmap=async()=>{throw Error('Unsupported bitmap')}
  const ready=uploader.prepare(makeAtlas('fallback'),current)
  await settled()
  await paint()
  assert.equal(await ready,true)
  assert.deepEqual(calls,[['fallback','source']])
})

test('closes a pending bitmap without an upload on context loss or disposal',async t=>{
  const {uploader,canvas,calls,frames,bitmaps}=fixture(t)
  for(const action of [()=>canvas.dispatchEvent(new Event('webglcontextlost')),()=>uploader.dispose()]) {
    const texture=makeAtlas('cancelled'),image=texture.image
    const ready=uploader.prepare(texture,current)
    await settled()
    assert.equal(frames.size,1)
    action()
    assert.equal(await ready,false)
    assert.equal(frames.size,0)
    assert.equal(texture.image,image)
    assert.ok(bitmaps.at(-1).bitmap.closed)
  }
  assert.deepEqual(calls,[])
})
