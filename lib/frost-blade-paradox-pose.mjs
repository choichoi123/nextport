import { MathUtils } from 'three'
import { FROST_RULES } from './playground-frost.mjs'

const {paradox:r}=FROST_RULES
const apex=r.windup+r.leapDuration*.5
const first=r.impact+r.slashHitOffset,second=first+r.slashInterval,last=second+r.slashInterval

// Same shoulder and wrist coordinates as Reaper. Counter-rotate at the
// top, then drive the right shoulder down over the planted knee. The
// trajectory is relative to the attacker, even on an elevated landing.
const coil=[.06,.728,-.063,-18,19, -48,-55,90,19,19,-39,3]
const leap=[
  [0,coil],[r.windup,coil],
  [r.windup+44,[.018,.97,-.026,-23,1, -49,15,68,9,18,-49,-7]],
  [apex,[-.018,.929,-.052,-18,-10, -16,81,39,6,28,-26,-12]],
  [apex+34,[-.032,.897,-.019,0,2, 0,73,33,10,27,-11,-10]],
  [r.impact-28,[-.042,.785,.064,32,33, 14,-2,14,18,42,35,7]],
  [r.impact,[-.054,.652,.092,47,61, 15,-58,18,21,55,48,14]],
]

// Alternating rising diagonals. The centre of each arc climbs with
// Louise. The final stroke extends through the opposite shoulder.
export const paradoxCuts=[
  ...leap,
  [first-55,[-.09,.693,.059,1,31, -57,-42,27,25,28,12,10]],
  [first,[-.035,.809,.103,41,17, 10,14,13,31,30,21,1]],
  [first+55,[.073,.839,.06,82,5, 69,41,18,33,22,34,-9]],
  [second-55,[.085,.769,.077,83,16, 78,-19,31,37,35,39,3]],
  [second,[-.019,.846,.088,44,12, 10,25,16,30,27,12,-2]],
  [second+55,[-.077,.852,.05,1,2, -64,47,20,19,20,-23,-11]],
  [last-55,[-.098,.734,.065,-4,23, -67,-28,31,21,35,-7,9]],
  [last,[-.03,.856,.088,42,11, 12,34,12,26,24,23,-5]],
  [last+55,[.077,.852,.048,88,-2, 78,55,18,29,17,43,-12]],
  [r.duration,[.039,.833,.053,61,8, 46,16,54,24,28,19,-4]],
]

export const paradoxMiss=[
  ...leap,
  [r.impact+88,[-.04,.648,.085,39,56, 5,-52,27,21,48,46,11]],
  [r.impact+260,[-.027,.785,.026,8,16, -36,-44,56,24,28,-19,3]],
]

export function paradoxFeet(ms,front,rear) {
  const {smoothstep:ease,lerp}=MathUtils
  const extend=ease(ms,r.windup,r.impact)
  const tuck=ease(ms,r.windup,apex)*(1-ease(ms,apex+18,r.impact))
  // Lead knee up, trailing heel tucked back. Land on both feet and
  // keep the same footprints as the pelvis drives the three cuts.
  front.yaw=-.28
  front.pitch=.38*tuck
  front.position.set(-.213,.133+.47*tuck,lerp(.072,.301,extend)+.078*tuck)
  rear.yaw=.39
  rear.pitch=.35*extend+.83*tuck
  rear.position.set(.225,.133*Math.cos(rear.pitch)+.225*Math.sin(rear.pitch)+.29*tuck,
    lerp(-.112,-.231,extend)-.237*tuck)
}
