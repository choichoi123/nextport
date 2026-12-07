import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createBladeCapture,createBladeLook,createStoryBladeCapture,isBladeMouseTarget,usesBladeMouse } from '../lib/frost-blade-controls.mjs'
import { beginBlade,bladeSetup,stepBlade } from '../lib/frost-blade-drill.mjs'

test('the mouse turns the camera during a swing, then W and the pad move along the new heading',()=>{
  const look=createBladeLook(),keys=new Set(['KeyW'])
  const start=beginBlade(bladeSetup('center'),'light',{yaw:look.yaw})
  look.move(Math.PI/(2*.0036),0)
  const input=look.control(16,keys,0,0)
  assert.deepEqual(input,look.control(16,new Set(),0,1))
  assert.ok(input.moveX>.999 && Math.abs(input.moveZ)<1e-6)
  const hit=stepBlade(start,250,input)
  assert.equal(hit.player.yaw,0)
  assert.ok(hit.rival.hp<1800)
  const finish=stepBlade(hit,550,input)
  const move=stepBlade(finish,50,input)
  assert.ok(move.player.x>finish.player.x)
  assert.equal(move.player.yaw,look.yaw)
  look.move(10000,-10000)
  assert.ok(Math.abs(look.yaw)<=Math.PI)
  assert.equal(look.pitch,-.48)
  look.control(2000,new Set(['ArrowDown']),0,0)
  assert.equal(look.pitch,1.17)
})

function fixture(){
  const doc=new EventTarget(),events=[]
  const canvas={ownerDocument:doc,requestPointerLock:()=>events.push('request')&&undefined}
  const change=element=>{
    doc.pointerLockElement=element
    doc.dispatchEvent(new Event('pointerlockchange'))
  }
  doc.exitPointerLock=()=>change(null)
  const lock=createBladeCapture(canvas,(target,name,fn)=>target.addEventListener(name,fn),{
    available:()=>true,pause:()=>events.push('pause'),resume:()=>events.push('resume'),wake:()=>{},
  })
  return {lock,doc,canvas,change,events}
}

test('only a deliberate mouse aim may settle, and moving away or ending input releases it',()=>{
  const look=createBladeLook()
  const tick=()=>look.settleMouse(16,()=>.13)
  look.move(1,0)
  const touch=look.yaw
  tick()
  assert.equal(look.yaw,touch)
  look.move(1,0,true)
  const toward=look.yaw
  tick()
  assert.ok(look.yaw>toward)
  look.move(-1,0,true)
  const away=look.yaw
  tick()
  assert.equal(look.yaw,away)
  assert.equal(look.settling,false)
  look.move(1,0,true)
  look.clearAssist()
  look.settleMouse(16,()=>assert.fail('suspended input must not consult the target'))
  look.move(0,1,true)
  look.settleMouse(400,()=>.12)
  assert.equal(look.settling,false)
  look.settleMouse(16,()=>assert.fail('stationary sight must stop tracking after the settle window'))
})

test('Esc or browser unlock pauses once, but entering review releases the mouse without resuming',()=>{
  const {lock,canvas,change,events}=fixture()
  lock.request()
  lock.request()
  change(canvas)
  assert.equal(lock.captured,true)
  change(null)
  change(null)
  assert.deepEqual(events,['request','resume','pause'])
  lock.request()
  change(canvas)
  lock.release()
  assert.equal(lock.captured,false)
  assert.deepEqual(events.slice(3),['request','resume'])
})

test('a late grant after blur is released, and a refusal never unpauses play',async()=>{
  const {lock,doc,canvas,change,events}=fixture()
  lock.request()
  lock.release()
  change(canvas)
  assert.equal(lock.captured,false)
  assert.deepEqual(events,['request'])
  canvas.requestPointerLock=()=>Promise.reject(new Error('denied'))
  lock.request()
  await Promise.resolve()
  doc.dispatchEvent(new Event('pointerlockerror'))
  assert.equal(lock.error,true)
  assert.deepEqual(events,['request'])
  lock.clearError()
  assert.equal(lock.error,false)
})

function storyFixture(fine=true){
  const doc=new EventTarget(),view=new EventTarget(),calls=[]
  doc.defaultView=view
  doc.hidden=false
  doc.pointerLockElement=null
  view.matchMedia=()=>({matches:fine})
  const target=new EventTarget()
  target.ownerDocument=doc
  target.requestPointerLock=()=>{calls.push('request')}
  const change=element=>{
    doc.pointerLockElement=element
    doc.dispatchEvent(new Event('pointerlockchange'))
  }
  doc.exitPointerLock=()=>change(null)
  const hooks={pause:()=>calls.push('pause'),resume:()=>calls.push('resume'),wake:()=>{}}
  const capture=createStoryBladeCapture(target)
  return {capture,target,doc,view,change,calls,hooks}
}

test('story requests lock in the entry gesture and keeps it as the duel finishes loading',()=>{
  const {capture,target,change,calls,hooks}=storyFixture()
  capture.enter({nativeEvent:{pointerType:'mouse'}})
  assert.deepEqual(calls,['request'])
  change(target)
  capture.attach(hooks)
  assert.equal(capture.captured,true)
  assert.equal(calls.filter(call=>call==='request').length,1)
  change(null)
  assert.equal(calls.at(-1),'pause')
  capture.continue({nativeEvent:{pointerType:'mouse'}})
  assert.equal(calls.filter(call=>call==='request').length,2)
  change(target)
  assert.equal(capture.captured,true)
  capture.dispose()
  assert.equal(capture.captured,false)
})

test('losing story lock before the scene attaches opens the pause menu when it is ready',()=>{
  const {capture,target,change,hooks,calls}=storyFixture()
  capture.enter({pointerType:'mouse'})
  change(target)
  change(null)
  capture.attach(hooks)
  assert.ok(calls.includes('pause'))
  assert.equal(capture.captured,false)
  assert.equal(calls.filter(call=>call==='request').length,1)
  capture.dispose()
})

test('switching away during loading releases an outstanding grant and keeps the duel paused on return',()=>{
  const {capture,target,view,change,hooks,calls}=storyFixture()
  capture.enter({pointerType:'mouse'})
  view.dispatchEvent(new Event('blur'))
  change(target)
  capture.attach(hooks)
  assert.equal(capture.captured,false)
  assert.deepEqual(calls,['request','pause'])
  view.dispatchEvent(new Event('focus'))
  assert.deepEqual(calls,['request','pause'])
  capture.dispose()
})

test('a denied story entry leaves manual play available and the next mouse gesture can retry',async()=>{
  const {capture,target,change,hooks,calls}=storyFixture()
  target.requestPointerLock=()=>Promise.reject(new Error('denied'))
  capture.enter({pointerType:'mouse'})
  await Promise.resolve()
  capture.attach(hooks)
  assert.equal(capture.captured,false)
  assert.equal(capture.error,true)
  assert.equal(calls.includes('pause'),false)
  target.requestPointerLock=()=>{calls.push('retry')}
  capture.request()
  change(target)
  assert.equal(calls.includes('retry'),true)
  assert.equal(capture.captured,true)
  assert.equal(capture.error,false)
  capture.dispose()
})

test('leaving the story while a lock request is pending releases a late grant',async()=>{
  const {capture,target,doc,change}=storyFixture()
  let grant
  target.requestPointerLock=()=>new Promise(resolve=>{grant=resolve})
  capture.enter({pointerType:'mouse'})
  capture.dispose()
  change(target)
  grant()
  await Promise.resolve()
  assert.equal(doc.pointerLockElement,null)
  const legacy=storyFixture()
  legacy.capture.enter({pointerType:'mouse'})
  legacy.capture.dispose()
  legacy.change(legacy.target)
  assert.equal(legacy.doc.pointerLockElement,null)
})

test('late cleanup of the previous duel keeps the retry locked to the same story element',()=>{
  const {capture:first,target,change}=storyFixture()
  first.enter({pointerType:'mouse'})
  change(target)
  first.dispose()
  const retry=createStoryBladeCapture(target)
  retry.enter({pointerType:'mouse'})
  change(target)
  first.dispose()
  assert.equal(retry.captured,true)
  retry.dispose()
})

test('the result releases the shared lock and a retry can attach a new duel',()=>{
  const {capture,target,change,hooks,calls}=storyFixture()
  capture.enter({pointerType:'mouse'})
  change(target)
  const detach=capture.attach(hooks)
  capture.release()
  detach()
  assert.equal(capture.captured,false)
  capture.enter({pointerType:'mouse'})
  change(target)
  const retryEvents=[]
  capture.attach({...hooks,resume:()=>retryEvents.push('resume')})
  assert.equal(capture.captured,true)
  assert.equal(calls.filter(call=>call==='request').length,2)
  assert.deepEqual(retryEvents,['resume'])
  capture.dispose()
})

test('a touch or pen on a hybrid device uses touch controls and keyboard activation follows the primary pointer',()=>{
  const {capture,view,calls,hooks}=storyFixture()
  assert.equal(usesBladeMouse({nativeEvent:{pointerType:'touch'}},view),false)
  assert.equal(usesBladeMouse({nativeEvent:{pointerType:'pen'}},view),false)
  assert.equal(usesBladeMouse({nativeEvent:{sourceCapabilities:{firesTouchEvents:true}}},view),false)
  assert.equal(usesBladeMouse({detail:0},view),true)
  capture.enter({nativeEvent:{pointerType:'touch'}})
  capture.attach(hooks)
  capture.continue({nativeEvent:{pointerType:'touch'}})
  assert.equal(calls.includes('request'),false)
  capture.dispose()
  const coarse=storyFixture(false)
  assert.equal(usesBladeMouse({detail:0},coarse.view),false)
  assert.equal(usesBladeMouse({nativeEvent:{pointerType:'mouse'}},coarse.view),true)
  coarse.capture.dispose()
})

test('story accepts mouse events retargeted to the locked host while unlocked HUD clicks stay separate',()=>{
  const {capture,target,change}=storyFixture()
  const canvas={},surface={contains:node=>node===canvas},hud={}
  assert.equal(isBladeMouseTarget({target:canvas},surface,capture),true)
  assert.equal(isBladeMouseTarget({target:hud},surface,capture),false)
  assert.equal(isBladeMouseTarget({target},surface,capture),false)
  capture.enter({pointerType:'mouse'})
  change(target)
  assert.equal(isBladeMouseTarget({target},surface,capture),true)
  capture.release()
  assert.equal(isBladeMouseTarget({target},surface,capture),false)
  capture.dispose()
})
