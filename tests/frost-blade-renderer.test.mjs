import test from 'node:test'
import assert from 'node:assert/strict'
import { ACESFilmicToneMapping } from 'three'
import { createBladeGraphics } from '../lib/frost-blade-renderer.mjs'

function setup(saved){
  const env={released:0,drivers:[],children:new Set(),unsupported:false,blocked:false}
  const view={get localStorage(){
    if(env.blocked)throw new Error('Storage disabled')
    return {getItem:()=>saved,setItem:(_,choice)=>{saved=choice}}
  }}
  const surface={ownerDocument:{defaultView:view},appendChild:el=>env.children.add(el)}
  class Renderer {
    constructor({antialias}){
      if(env.failed)throw new Error('Context unavailable')
      this.aa=antialias&&!env.unsupported
      this.domElement={setAttribute(){},remove:()=>env.children.delete(this.domElement)}
      env.drivers.push(this)
    }
    getContext(){return {getContextAttributes:()=>({antialias:this.aa})}}
    dispose(){this.disposed=true}
    forceContextLoss(){
      assert.ok(this.disposed)
      assert.ok(!env.children.has(this.domElement))
      this.lost=true
    }
  }
  env.mount=()=>createBladeGraphics(surface,()=>{env.released++},Renderer)
  return env
}

test('performance by default, change only the active renderer, remember quality',()=>{
  const env=setup('invalid')
  const graphics=env.mount()
  assert.equal(graphics.quality,'performance')
  assert.equal(graphics.renderer.aa,false)
  assert.equal(graphics.select('performance'),false)
  assert.equal(graphics.select('other'),false)
  for(const mode of ['quality','performance','quality']){
    const prior=graphics.renderer
    assert.equal(graphics.select(mode),true)
    assert.equal(graphics.renderer.aa,mode==='quality')
    assert.equal(graphics.renderer.toneMapping,ACESFilmicToneMapping)
    assert.ok(prior.lost)
    assert.deepEqual([...env.children],[graphics.renderer.domElement])
  }
  graphics.dispose()
  assert.equal(env.released,4)
  assert.equal(env.children.size,0)
  const next=env.mount()
  assert.equal(next.quality,'quality')
  next.dispose()
})

test('unavailable quality leaves the original context intact and allows retry',()=>{
  const env=setup('quality')
  env.unsupported=true
  const graphics=env.mount()
  const prior=graphics.renderer
  assert.equal(graphics.quality,'performance')
  assert.equal(graphics.error,true)
  assert.ok(env.drivers[0].lost)
  for(const failed of [false,true]){
    env.failed=failed
    assert.equal(graphics.select('quality'),false)
    assert.equal(graphics.renderer,prior)
    assert.equal(env.released,0)
    assert.deepEqual([...env.children],[prior.domElement])
  }
  env.unsupported=env.failed=false
  assert.equal(graphics.select('quality'),true)
  assert.equal(graphics.error,false)
  graphics.dispose()
})

test('blocked local preferences do not prevent changing MSAA',()=>{
  const env=setup()
  env.blocked=true
  const graphics=env.mount()
  assert.equal(graphics.quality,'performance')
  assert.equal(graphics.select('quality'),true)
  assert.ok(graphics.renderer.aa)
  graphics.dispose()
})
