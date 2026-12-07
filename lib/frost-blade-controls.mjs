import { rotateFrostMovement } from './playground-frost-input.mjs'

const mouseSettleMs=240
const assistResponseMs=86
const maxAssistRadiansPerMs=.00095

// Keep the sight independent of the engine's locked cast heading and of
// the orbit used to inspect a replay. Match the 2D arena's mouse sensitivity.
export function createBladeLook() {
  let yaw=0,pitch=.17
  let settleMs=0,mouseDirection=0
  function set(y,p) {
    yaw=Math.atan2(Math.sin(y),Math.cos(y))
    pitch=Math.max(-.48,Math.min(1.17,p))
  }
  return {
    get yaw(){return yaw},
    get pitch(){return pitch},
    get settling(){return settleMs>0},
    set,
    move(dx,dy,mouse=false){
      if(!dx&&!dy)return
      set(yaw+dx*.0036,pitch+dy*.0026)
      settleMs=mouse?mouseSettleMs:0
      mouseDirection=Math.sign(dx)
    },
    clearAssist(){settleMs=0},
    settleMouse(dt,errorAt){
      const elapsed=Math.min(settleMs,dt)
      if(elapsed<=0)return
      settleMs-=elapsed
      const error=errorAt(yaw,pitch),direction=Math.sign(error)
      if(!direction||mouseDirection&&mouseDirection!==direction){
        settleMs=0
        return
      }
      // Bounded speed away from centre, exponential convergence near it.
      const distance=Math.abs(error)
      const fastMs=Math.min(elapsed,Math.max(0,distance/maxAssistRadiansPerMs-assistResponseMs))
      const remaining=(distance-fastMs*maxAssistRadiansPerMs)*Math.exp(-(elapsed-fastMs)/assistResponseMs)
      set(yaw+direction*(distance-remaining),pitch)
    },
    control(dt,held,side,forward){
      const axis=(a,b)=>Number(held.has(a))-Number(held.has(b))
      set(yaw+axis('ArrowRight','ArrowLeft')*.0026*dt,
        pitch+axis('ArrowDown','ArrowUp')*.0018*dt)
      return {yaw,...rotateFrostMovement(side+axis('KeyD','KeyA'),forward+axis('KeyW','KeyS'),yaw)}
    },
  }
}

// Pointer lock is asynchronous. Only an explicit user action may acquire
// it or resume a paused drill. A late grant after blur/replay must be released.
export function createBladeCapture(canvas,on,{available,pause,resume,wake}) {
  const doc=canvas.ownerDocument
  let wanted=false,pending=false,error=false
  const captured=()=>doc.pointerLockElement===canvas
  const release=()=>{
    wanted=false
    if(captured())doc.exitPointerLock()
  }
  function reject(){
    if(!pending)return
    pending=false
    if(wanted){wanted=false;error=true;wake()}
  }
  function change(){
    if(captured()){
      pending=false
      if(!wanted||!available()||doc.hidden){release();return}
      error=false
      resume()
    }else if(wanted&&!pending){
      wanted=false
      pause()
    }
    wake()
  }
  on(doc,'pointerlockchange',change)
  on(doc,'pointerlockerror',reject)
  return {
    target:canvas,
    get pending(){return pending},
    get captured(){return captured()},
    get error(){return error},
    clearError(){error=false},
    release,
    request(){
      if(!available()||pending||captured())return
      wanted=pending=true
      try {
        canvas.requestPointerLock()?.then(()=>{
          if(!wanted&&captured())release()
        },reject)
      } catch {reject()}
    },
  }
}

export function usesBladeMouse(event,view) {
  const input=event?.nativeEvent??event
  if(input?.pointerType)return input.pointerType==='mouse'
  if(input?.sourceCapabilities?.firesTouchEvents)return false
  return Boolean(view?.matchMedia?.('(pointer: fine)').matches)
}

export function isBladeMouseTarget(event,surface,capture) {
  return surface.contains(event.target)||(event.target===capture.target&&capture.captured)
}

// The story's main element exists during the entry gesture, before the scene
// module or textures finish loading. Keep one owner for the entire duel.
export function createStoryBladeCapture(target) {
  const doc=target.ownerDocument,view=doc.defaultView
  const listeners=new AbortController()
  const on=(object,name,fn)=>object.addEventListener(name,fn,{signal:listeners.signal})
  let scene=null,suspended=false,disposed=false
  function suspend(){
    if(disposed||suspended)return
    suspended=true
    lock.release()
    scene?.pause()
  }
  const lock=createBladeCapture(target,on,{
    available:()=>!disposed&&!suspended,
    pause:suspend,
    resume:()=>scene?.resume(),
    wake:()=>scene?.wake(),
  })
  on(view,'blur',suspend)
  on(doc,'visibilitychange',()=>{if(doc.hidden)suspend()})
  on(view,'keydown',event=>{if(!scene&&event.code==='Escape')suspend()})
  function requestFor(event){
    if(usesBladeMouse(event,view)&&typeof target.requestPointerLock==='function')lock.request()
  }
  return Object.assign(lock,{
    enter(event){
      suspended=false
      lock.clearError()
      requestFor(event)
    },
    continue(event){
      suspended=false
      scene?.resume()
      requestFor(event)
    },
    attach(callbacks){
      scene=callbacks
      if(suspended)scene.pause()
      else if(lock.captured)scene.resume()
      return ()=>{if(scene===callbacks)scene=null}
    },
    dispose(){
      if(disposed)return
      disposed=true
      scene=null
      lock.release()
      if(lock.pending){
        // Older browsers deliver a grant only as an event. Keep the listener
        // able to release a grant that arrives after leaving the page.
        const finish=()=>{if(!lock.pending)listeners.abort()}
        on(doc,'pointerlockchange',finish)
        on(doc,'pointerlockerror',finish)
      }else listeners.abort()
    },
  })
}
