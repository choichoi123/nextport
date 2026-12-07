// Visual only. Louise faces local +Z and her right is -X.
const tau = 2 * Math.PI
const mix = (a,b,t) => a + (b-a)*t
const cycle = (x,z) => 2.04 - .33*x*x - .24*Math.max(0,-z)
export const idleGait = () => ({walk:0,stride:0,x:0,z:1})

export function stepGait(gait, previous, next, dt) {
  if (!dt) return gait
  const free = previous.mode==='ready' || previous.mode==='defrost'
  const dx = next.x-previous.x, dz = next.z-previous.z
  const distance = free ? Math.hypot(dx,dz) : 0
  if (distance<1e-7) {
    if (!gait.stride) return gait
    const rest = gait.rest ?? 0, t = Math.min(1,rest + dt/155)
    // Ease out of the last step rather than snapping back on key release.
    const remaining = u => (1-u)**2*(1+2*u)
    return {...gait,rest:t,stride:gait.stride*remaining(t)/remaining(rest)}
  }
  const c = Math.cos(next.yaw), s = Math.sin(next.yaw)
  const side = -(c*dx+s*dz)/distance, ahead = (s*dx-c*dz)/distance
  // Blend the vector itself, so a reversal passes through short steps.
  const start = gait.stride===0, turn = start ? 1 : 1-Math.exp(-dt/48)
  const x = mix(gait.x,side,turn), z = mix(gait.z,ahead,turn)
  // Pick the leading foot once. Never restart the cycle at direction changes.
  const phase = start ? (side>1e-5 || (Math.abs(side)<1e-5 && ahead<0) ? Math.PI : 0) : gait.walk
  return {walk:phase+tau*distance/cycle(x,z),stride:mix(gait.stride,1,1-Math.exp(-dt/40)),x,z}
}

export function mixGait(a,b,t) {
  // A fresh lead foot can have a different phase even at the same location.
  if (!a.stride) return {...b,stride:b.stride*t}
  return {walk:mix(a.walk,b.walk,t),stride:mix(a.stride,b.stride,t),
    x:mix(a.x??0,b.x??0,t),z:mix(a.z??1,b.z??1,t)}
}

export function runningStep(side, phase, x, z) {
  const lateral = Math.abs(x), back = Math.max(0,-z)
  const angle = phase + (side>0 ? Math.PI : 0)
  const swing = Math.sin(angle), lift = Math.cos(angle)
  const amplitude = .315 - .147*lateral*lateral - .054*back
  // At mid-stance the foot travels exactly opposite the root in steady
  // motion. Ease to a stationary toe-off/landing extremum outside that arc.
  const radius = cycle(x,z)/tau, contact = .39
  const a = Math.asin(Math.abs(swing)), span = Math.PI/2-contact
  const gap = amplitude - contact*radius
  const reach = Math.sign(swing)*(a<=contact ? a*radius :
    amplitude-gap*((Math.PI/2-a)/span)**(radius*span/gap))
  const air = Math.max(0,(lift+Math.cos(contact))/(1+Math.cos(contact)))
  const rise = (.172-.044*lateral-.025*back)*air*air
  // Leave room for the trailing boot on a lateral shuffle.
  const width = .106 + lateral*(amplitude-.018)
  return {
    x:side*width+x*reach, z:z*reach-side*x*.065,
    rise, pitch:rise*(95-44*back),
    yaw:side*(9+7*lateral)+x*(22+30*z),
  }
}
