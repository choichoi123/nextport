import { FROST_RULES } from './playground-frost.mjs'
import { jactonStride } from './frost-blade-jacton-gait.mjs'

// Positions relative to Louise. Mirror the circuit on each return so
// Jacton shows both leading feet. The pauses are openings for practice.
const route=[
  [0,0,5], [420,0,5], [1440,0,3.72], [2440,0,1.13],
  [3220,0,1.13], [4140,1.4,1.24], [5330,1.45,3.2],
  [6440,-.62,1.22], [7020,-.62,1.22], [7590,0,1.22],
  [9720,0,5],
]
export const stepsGap=route[0][2]
const cycle=route.at(-1)[0], tau=2*Math.PI
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const blend=(a,b,t)=>a+(b-a)*t
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))
const rest={clock:0,phase:0,stride:0,x:0,z:1,run:0,turn:0,brake:0}

// Short acceleration and braking ramps around a constant-speed stride.
function progress(u){
  const ramp=.18
  if(u<ramp)return u*u/(2*ramp*(1-ramp))
  if(u>1-ramp)return 1-(1-u)**2/(2*ramp*(1-ramp))
  return (u-ramp/2)/(1-ramp)
}

// Called only for the moving, non-attacking 3D target while free to move.
// Store a fresh sample on the cloned fighter, never mutate a replay seed.
export function moveJactonTarget(state,dt,move){
  const {player:p,rival:r}=state
  const clock=(r.motion?.clock??0)+dt, t=clock%cycle
  const i=route.findIndex(key=>key[0]>t)
  const a=route[i-1], b=route[i], w=progress((t-a[0])/(b[0]-a[0]))
  const mirror=clock%(2*cycle)<cycle?1:-1
  const px=r.x,pz=r.z
  const dx=p.x+mirror*blend(a[1],b[1],w)-px
  const dz=p.z-blend(a[2],b[2],w)-pz
  const {speed,radius}=FROST_RULES.rival
  // After knockback, or if Louise runs away, catch up at normal running
  // speed instead of snapping back onto the path. Walls still block travel.
  const start=clamp((state.now+dt-r.modeSince)/180,0,1)
  const step=Math.min(1,speed*dt*start/(Math.hypot(dx,dz)||1))
  move(r,p,dx*step,dz*step,radius)

  const target=Math.atan2(p.x-r.x,r.z-p.z)
  const rotate=clamp(angle(target-r.yaw)*(1-Math.exp(-dt/65)),-.0045*dt,.0045*dt)
  r.yaw+=rotate
  trackMotion(r,dt,px,pz,rotate,clock)
}

export function trackJactonChase({rival:r,now},dt,px,pz,yaw){
  // The engine has already turned to face Louise. Give the feet time
  // to pivot while the chest and gaze lead the turn. Store this on
  // the simulation sample so rendering and reverse seeks are stateless.
  const old=r.motion?.since===r.modeSince?r.motion:null
  const from=old?.heading??yaw
  const error=angle(r.yaw-from)
  const rotate=clamp(error*(1-Math.exp(-dt/78)),-.009*dt,.009*dt)
  const heading=angle(from+rotate)
  const lead=clamp((error-rotate)*.6,-.44,.44)
  trackMotion(r,dt,px,pz,rotate,0,heading)
  r.motion.heading=heading
  r.motion.lead=blend(old?.lead??0,lead,1-Math.exp(-dt/48))
  r.motion.at=now+dt
}

function trackMotion(r,dt,px,pz,rotate,clock,heading=r.yaw){
  const old=r.motion?.since===r.modeSince?r.motion:rest
  const dist=Math.hypot(r.x-px,r.z-pz), velocity=dist/dt
  const smooth=1-Math.exp(-dt/66)
  const direction=Math.atan2(old.x,old.z)
  const local=Math.atan2(r.x-px,r.z-pz)-(Math.PI-heading)
  const dir=dist<1e-8?direction:direction+angle(local-direction)*(old.stride<.04?1:smooth)
  const x=Math.sin(dir),z=Math.cos(dir)
  const stride=blend(old.stride,Math.min(1,velocity/.00145),smooth)
  const run=blend(old.run,clamp((velocity-.0018)/.00115,0,1),smooth)
  const brake=blend(old.brake,clamp((old.stride-stride)*130/dt,0,1),smooth)
  const turn=blend(old.turn,clamp(-rotate/(dt*.0028),-1,1),smooth)
  const turns=Math.abs(rotate)*(1-stride)/1.5
  const phase=(old.phase+tau*(dist/jactonStride(run,x,z)+turns))%tau
  const label=stride<.1?(Math.abs(turn)>.16?'pivot':'idle'):brake>.25?'brake':
    z<-.67?'retreat':Math.abs(z)<.37?'strafe':Math.abs(x)>.37?'diagonal':run>.45?'sprint':'walk'
  r.motion={since:r.modeSince,clock,phase,stride,x,z,run,turn,brake,label}
}
