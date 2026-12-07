import { MathUtils, Quaternion, Vector3 } from 'three'

const { lerp, smoothstep, DEG2RAD: rad } = MathUtils
const cycle = 2 * Math.PI
const rest = { phase: 0, stride: 0, x: 0, z: 0, run: 0, turn: 0, brake: 0 }

// Distance between successive contacts of the same boot. Side steps
// shorten the stride so the trailing boot doesn't cross the leading one.
export function jactonStride(run, x, z) {
  const straight = z < 0 ? lerp(1, 1.65, run) : lerp(1.24, 2.10, run)
  return lerp(straight, lerp(.84, 1.28, run), x * x)
}

// All targets are in the uniform's coordinates. Reuse temporary vectors;
// never integrate from a rendered pose, so backwards seeks are exact.
const up = new Vector3(0, 1, 0), right = new Vector3(1, 0, 0)
const legOrigin = new Vector3(), axis = new Vector3(), bend = new Vector3()
const shin = new Vector3(), restAxis = new Vector3()
const twist = new Quaternion(), thighQ = new Quaternion(), shinQ = new Quaternion()
const beforeHips = new Quaternion(), beforeThigh = new Quaternion(), beforeShin = new Quaternion()
const boots = [
  { side: 'L', sign: 1, angle: .15, position: new Vector3() },
  { side: 'R', sign: -1, angle: -.53, position: new Vector3() },
]

// The scene root points along the combat heading. Rotate the whole
// pose back to the visual heading, then unwind by the end of windup:
// weapon trails, the leap and the lapel solve all use the locked aim.
export function turnJacton(b,head,{rival:r,lastRivalEvent:prev,lastPlayerEvent,now}) {
  const chase=r.mode==='chase'
  if(!chase&&r.mode!=='jactonTell'&&r.mode!=='reaperWindup'&&r.mode!=='paradoxWindup'&&r.mode!=='mementoReach')return
  const motion=(chase?r.motion?.since:r.motion?.at)===r.modeSince?r.motion:null
  if(r.mode==='jactonTell'&&!motion)return
  // Linked casts can start directly from recovery, with no chase step.
  const direct=!chase&&prev?.at>=(lastPlayerEvent?.at??-Infinity)
  const from=motion?.heading??(direct?prev.yaw:null)
  if(from==null)return
  const delta=r.yaw-from
  const angle=Math.atan2(Math.sin(delta),Math.cos(delta))
  const k=chase?0:smoothstep(now,r.modeSince,r.modeUntil)
  const lead=lerp(motion?.lead??0,MathUtils.clamp(angle*.6,-.44,.44),k)*(1-k)
  twist.setFromAxisAngle(up,angle*(1-k))
  b.hips.position.applyQuaternion(twist)
  b.hips.quaternion.premultiply(twist)
  b.chest.quaternion.premultiply(twist.setFromAxisAngle(up,-.62*lead))
  head.quaternion.premultiply(twist.setFromAxisAngle(up,-.38*lead))
}

function placeBoot(boot, motion, move, pivot, length) {
  const { sign, angle, position } = boot
  const { phase, x, z, run } = motion
  const lateral = Math.abs(x), forward = Math.max(0, z)
  const beat = phase / cycle + (sign < 0 ? .5 : 0)
  const time = beat - Math.floor(beat)
  const contact = lerp(.26, .115, run)
  // While planted, local displacement exactly cancels root travel.
  // The returning foot accelerates through the stride and brakes at contact.
  const step = smoothstep(time, contact, 1 - contact) - time
  const swing = MathUtils.clamp((time - contact) / (1 - 2 * contact), 0, 1)
  const lift = Math.sin(Math.PI * swing) ** 2
  const tuck = lift * (1 + .55 * Math.sin(cycle * swing))
  const reach = step * length
  const lane = .138 + .158 * lateral
  position.set(
    lerp(sign > 0 ? .189 : -.157, sign * lane + x * reach, move),
    .133,
    lerp(sign > 0 ? .068 : -.047, .062 * sign * lateral + z * reach
      - tuck * (.028 + .155 * run * forward), move),
  )
  const pivotAngle = pivot * 1.5 * step
  position.applyAxisAngle(up, pivotAngle)
  boot.yaw = lerp(angle, sign * (.10 + .25 * lateral) + .27 * x, move) + pivotAngle
  // Roll off the toe, fold the shin under the coat, then unfold onto
  // the heel. Account for the boot mesh extending past the ankle.
  const swingPitch = lift * (19 + 49 * Math.sin(cycle * swing))
  boot.pitch = rad * move * swingPitch * (.34 + .66 * run * forward)
  const toe = Math.sin(boot.pitch)
  position.y += .133 * (Math.cos(boot.pitch) - 1)
    + Math.max(.225 * toe, -.087 * toe)
    + lift * (move * (.053 + run * (.055 + .089 * forward)) + .059 * Math.abs(pivot))
}

function legAxis(b, boot) {
  const leg = b['leg' + boot.side]
  legOrigin.copy(leg.position).applyQuaternion(b.hips.quaternion).add(b.hips.position)
  return axis.subVectors(boot.position, legOrigin)
}

// Find the two-link knee position in the vertical plane of the toe.
// The uniform is bound in an asymmetric stance, so align each segment
// from its own bind direction before converting to parent rotations.
export function fitLeg(b, boot, weight = 1) {
  const leg = b['leg' + boot.side], knee = b['knee' + boot.side], ankle = b['ankle' + boot.side]
  const upper = knee.position.length(), lower = ankle.position.length()
  const distance = legAxis(b, boot).length()
  shin.copy(axis)
  axis.multiplyScalar(1 / distance)
  const along = .5 * (distance + (upper * upper - lower * lower) / distance)
  bend.set(Math.sin(boot.yaw), 0, Math.cos(boot.yaw))
  bend.addScaledVector(axis, -bend.dot(axis)).normalize()
  twist.setFromAxisAngle(up, (boot.yaw - boot.angle) * .55)
  if (weight < 1) {
    // During get-up, turn the knee out from the previous planted pose
    // without shifting the ankle on the ground.
    beforeThigh.multiplyQuaternions(beforeHips, leg.quaternion)
    beforeShin.multiplyQuaternions(beforeThigh, knee.quaternion)
    restAxis.copy(knee.position).applyQuaternion(beforeThigh)
    restAxis.addScaledVector(axis, -restAxis.dot(axis)).normalize()
    bend.lerp(restAxis, 1 - weight).normalize()
    beforeThigh.slerp(twist, weight)
    beforeShin.slerp(twist, weight)
  } else {
    beforeThigh.copy(twist)
    beforeShin.copy(twist)
  }
  bend.multiplyScalar(Math.sqrt(Math.max(0, upper * upper - along * along)))
    .addScaledVector(axis, along)
  shin.sub(bend)
  restAxis.copy(knee.position).normalize().applyQuaternion(beforeThigh)
  thighQ.setFromUnitVectors(restAxis, bend.normalize()).multiply(beforeThigh)
  restAxis.copy(ankle.position).normalize().applyQuaternion(beforeShin)
  shinQ.setFromUnitVectors(restAxis, shin.normalize()).multiply(beforeShin)
  leg.quaternion.copy(b.hips.quaternion).invert().multiply(thighQ)
  knee.quaternion.copy(thighQ).invert().multiply(shinQ)
  ankle.quaternion.copy(shinQ).invert()
    .multiply(twist.setFromAxisAngle(up, boot.yaw))
    .multiply(twist.setFromAxisAngle(right, boot.pitch))
    .multiply(twist.setFromAxisAngle(up, -boot.angle))
}

// Blending two planted poses can arc the boot through the floor. Solve
// only the penetrating leg, keeping the grip, knee plane and boot tilt.
const bootQ = new Quaternion()
export function clearGrabSoles(b) {
  beforeHips.copy(b.hips.quaternion)
  for (const boot of boots) {
    const leg = b['leg' + boot.side], knee = b['knee' + boot.side], ankle = b['ankle' + boot.side]
    beforeThigh.multiplyQuaternions(beforeHips, leg.quaternion)
    beforeShin.multiplyQuaternions(beforeThigh, knee.quaternion)
    bootQ.multiplyQuaternions(beforeShin, ankle.quaternion)
    const target = boot.position.copy(leg.position).applyQuaternion(beforeHips).add(b.hips.position)
    target.add(restAxis.copy(knee.position).applyQuaternion(beforeThigh))
    target.add(restAxis.copy(ankle.position).applyQuaternion(beforeShin))
    // Project heel, toe and tread width onto the floor normal in boot space.
    const n = restAxis.copy(up).applyQuaternion(twist.copy(bootQ).invert()).applyAxisAngle(up, -boot.angle)
    const clearance = .133 * n.y + Math.max(-.225 * n.z, .087 * n.z) + .066 * Math.abs(n.x)
    if (target.y >= clearance - 1e-7) continue
    target.y = clearance
    boot.yaw = boot.angle
    boot.pitch = 0
    fitLeg(b, boot, 0)
    ankle.quaternion.copy(shinQ).invert().multiply(bootQ)
  }
}

// Layer onto the neutral stance or the last, planted portion of recovery.
export function poseJactonGait(b, head, motion, now, weight = 1) {
  if (weight <= 0) return
  motion ??= rest
  const { phase, stride, x, z, run, turn, brake } = motion
  const move = stride * weight, pivot = weight * turn * (1 - .76 * stride)
  const stop = brake * weight, forward = Math.max(0, z), side = Math.abs(x)
  const beat = Math.sin(phase), support = Math.cos(phase)
  const breath = Math.sin(now * .0025) * weight * (1 - stride)
  const crouch = .035 + .033 * run + .03 * side
  const bounce = lerp(.016, -.029, run) * Math.cos(2 * phase)
  beforeHips.copy(b.hips.quaternion)
  b.hips.position.x += .024 * move * support - .025 * x * stop
  b.hips.position.y += -.024 * weight + .0024 * breath
    + move * (bounce - crouch) - .059 * stop - .024 * Math.abs(pivot)
  b.hips.position.z -= .028 * z * stop
  const pitch = weight * 1.7 + move * (3 + 7 * run * forward) - 7 * z * stop
  const twistBeat = beat * move * (4 + 5 * run) * z
  b.hips.rotation.x += rad * pitch
  b.hips.rotation.y += rad * (twistBeat + 13 * move * x - 4 * pivot)
  b.hips.rotation.z -= rad * (1.6 * support + 3 * x) * move
  const lean = move * (2 + 7 * run * forward) - 4 * z * stop
  b.chest.rotation.x += rad * lean
  b.chest.rotation.y += rad * (-2.1 * twistBeat - 8 * move * x + 8 * pivot)
  b.chest.rotation.z += rad * (1.4 * support * move + 6 * stop * x)
  head.rotation.x -= rad * .88 * (pitch + lean)
  head.rotation.y += rad * (.93 * twistBeat + 8 * pivot)

  const length = jactonStride(run, x, z)
  for (const boot of boots) {
    const { side: key, sign } = boot
    // Slightly tucked right arm, broader left counter-swing. Lead the
    // trailing foot with its shoulder and fold the elbow as it advances.
    const swing = sign * Math.sin(phase + .14) * move * (z + .29 * side)
    const arm = b['arm' + key], elbow = b['elbow' + key]
    arm.rotation.x += rad * (move * (6 - 4 * run)
      - (sign > 0 ? 1 : .86) * (20 + 23 * run) * swing + 8 * sign * pivot)
    arm.rotation.z += sign * rad * (move * (2 + 9 * side) + 7 * stop)
    elbow.rotation.x -= rad * (weight * (sign > 0 ? 5 : 9)
      + move * (8 + 30 * run) + (9 + 14 * run) * swing + 5 * stop)
    placeBoot(boot, motion, move, pivot, length)
    // Let both legs reach the ground through a wide step without stretching
    // the skeleton. Lower the pelvis before solving either leg.
    const reach = b['knee' + key].position.length() + b['ankle' + key].position.length() - .001 * weight
    const delta = legAxis(b, boot)
    const room = delta.y + Math.sqrt(Math.max(0,
      reach * reach - delta.x * delta.x - delta.z * delta.z))
    // Ease into the reach limit; a hard clamp makes the knee pop straight.
    const soft = .04 * move
    b.hips.position.y += Math.min(0, room)
      - (soft ? Math.max(0, soft - Math.abs(room)) ** 2 / (4 * soft) : 0)
  }
  for (const boot of boots) fitLeg(b, boot, weight)
}
