import test from 'node:test'
import assert from 'node:assert/strict'
import { createFrostDrawingBuffer,createFrostRenderResolution } from '../lib/playground-frost-render-resolution.mjs'

const fhd=[1920,923]
const qhd=[2560,1283]
const rasterPixels=(resolution,[width,height]=fhd)=>Math.round(width*height*resolution.pixelRatio(width,height)**2)

function feed(resolution,count,interval) {
  return Array.from({length:count},()=>resolution.sample(interval)).filter(Boolean).length
}

test('caps desktop pixel area independent of CSS size and preserves standard DPR in narrow mode',()=>{
  const resolution=createFrostRenderResolution()
  assert.equal(rasterPixels(resolution,fhd),950_000)
  assert.equal(rasterPixels(resolution,qhd),950_000)
  assert.equal(resolution.pixelRatio(390,844,3,false),1.65)
  assert.equal(resolution.pixelRatio(640,360,1),1)
})

test('isolated long intervals and an incomplete window do not lower resolution',()=>{
  const resolution=createFrostRenderResolution()
  assert.equal(feed(resolution,1,90),0)
  assert.equal(feed(resolution,1,400),0)
  assert.equal(feed(resolution,27,16.7),0)
  assert.equal(feed(resolution,27,33.3),0)
  assert.equal(rasterPixels(resolution),950_000)
  resolution.resetSamples()
  assert.equal(feed(resolution,12,33.3),0)
  assert.equal(feed(resolution,16,16.7),1)
  assert.equal(rasterPixels(resolution),780_000)
})

test('reduces raster area under sustained load, and raises it only after stable recovery',()=>{
  const resolution=createFrostRenderResolution()
  assert.equal(feed(resolution,28*4,33.3),2)
  assert.equal(rasterPixels(resolution),650_000)
  assert.equal(feed(resolution,28*6,20.0),0)
  assert.equal(feed(resolution,28*6-1,16.7),0)
  assert.equal(feed(resolution,1,16.7),1)
  assert.equal(rasterPixels(resolution),780_000)
  assert.equal(feed(resolution,28*18,16.7),3)
  assert.equal(rasterPixels(resolution),1_450_000)
  assert.equal(feed(resolution,28*6,16.7),0)
})

function bufferFixture(supportsCrop=true) {
  const properties=new Map(),sizes=[],viewports=[],scissors=[]
  const canvas={width:300,height:150,style:{
    getPropertyValue:name=>properties.get(name)??'',setProperty:(name,value)=>properties.set(name,value),
  }}
  let pixelRatio=1,scissored=false
  const physical=rect=>rect.map(value=>Math.round(value*pixelRatio))
  const renderer={domElement:canvas,setDrawingBufferSize(width,height,ratio) {
    pixelRatio=ratio
    canvas.width=Math.floor(width*ratio)
    canvas.height=Math.floor(height*ratio)
    sizes.push([canvas.width,canvas.height])
  },setViewport:(...rect)=>viewports.push(physical(rect)),setScissor:(...rect)=>scissors.push(physical(rect)),
  setScissorTest:enabled=>{scissored=enabled}}
  return {buffer:createFrostDrawingBuffer(renderer,supportsCrop),canvas,properties,sizes,viewports,scissors,
    scissorEnabled:()=>scissored}
}

test('reuses the desktop canvas and shows the tracked top-left viewport at reduced resolution',()=>{
  const {buffer,canvas,properties,sizes,viewports,scissors,scissorEnabled}=bufferFixture()
  buffer.resize(1920,923,.7,true)
  buffer.resize(1920,923,.6,true)
  assert.deepEqual(sizes,[[1344,646]])
  assert.deepEqual([canvas.width,canvas.height],[1344,646])
  assert.deepEqual(viewports.at(-1),[0,93,1152,553])
  assert.deepEqual(scissors.at(-1),viewports.at(-1))
  assert.equal(scissorEnabled(),true)
  assert.equal(properties.get('object-view-box'),'inset(0 192px 93px 0)')
  buffer.resize(1920,923,.6,true)
  assert.equal(viewports.length,2)
  buffer.resize(1920,923,.7,true)
  assert.deepEqual(viewports.at(-1),[0,0,1344,646])
  assert.equal(properties.get('object-view-box'),'')
  assert.equal(scissorEnabled(),false)
  assert.equal(sizes.length,1)
})

test('resizes for a larger tier or viewport change and keeps the mobile path uncropped',()=>{
  const {buffer,sizes,properties,scissorEnabled}=bufferFixture()
  buffer.resize(1920,923,.7,true)
  buffer.resize(1920,923,.75,true)
  buffer.resize(1920,923,.7,true)
  assert.equal(scissorEnabled(),true)
  buffer.resize(390,844,1.65,false)
  assert.deepEqual(sizes,[[1344,646],[1440,692],[643,1392]])
  assert.equal(properties.get('object-view-box'),'')
  assert.equal(scissorEnabled(),false)
})

test('keeps the standard buffer resize on browsers without canvas cropping support',()=>{
  const {buffer,sizes,properties}=bufferFixture(false)
  buffer.resize(1920,923,.7,true)
  buffer.resize(1920,923,.6,true)
  assert.deepEqual(sizes,[[1344,646],[1152,553]])
  assert.equal(properties.has('object-view-box'),false)
})
