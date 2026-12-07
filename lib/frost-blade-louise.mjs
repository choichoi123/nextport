import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { batchHair } from './frost-atelier.mjs'
import { buildPortrait } from './frost-atelier-head.mjs'
import { buildLouiseParts } from './frost-atelier-louise.mjs'
import { FROST_RULES } from './playground-frost.mjs'
import { fallsThroughRecovery } from './frost-blade-drill.mjs'
import { runningStep } from './frost-blade-gait.mjs'

const V = (x, y, z) => new T.Vector3(x, y, z)
const down = V(0, -1, 0)
const degrees = Math.PI / 180
const rotate = (pitch = 0, yaw = 0, roll = 0) => new T.Quaternion().setFromEuler(
  new T.Euler(pitch * degrees, yaw * degrees, roll * degrees, 'YXZ'))
const ease = (a, b, t) => T.MathUtils.smoothstep(t, a, b)

// Cubic Hermite interpolation, with a stationary tangent at local extrema.
// All positions are local to the game-controlled root. No frame history is needed.
function track(rows, t) {
  let i = 0
  while (i < rows.length - 2 && t > rows[i + 1][0]) i++
  const a = rows[i], b = rows[i + 1], h = b[0] - a[0]
  const u = T.MathUtils.clamp((t - a[0]) / h, 0, 1)
  const slope = (n, k) => {
    if (!n || n === rows.length - 1) return 0
    const p = rows[n - 1], q = rows[n], r = rows[n + 1]
    const x = (q[k] - p[k]) / (q[0] - p[0]), y = (r[k] - q[k]) / (r[0] - q[0])
    return x * y > 0 ? 2 * x * y / (x + y) : 0
  }
  return a.slice(1).map((v, j) => v + (b[j + 1] - v) * ease(0, 1, u) +
    u * (1 - u) * h * ((1 - u) * slope(i, j + 1) - u * slope(i + 1, j + 1)))
}

// Lateral shift, knee compression, hip rotation, chest rotation, forward lean.
const stance = [0, .076, 8, -8, 9]
const balance = [
  [0, ...stance], [120, .042, .119, -12, -34, 7], [165, .025, .128, 3, -28, 10],
  [213, .006, .072, 17, -2, 13], [250, -.022, .092, 31, 36, 15],
  [310, -.067, .14, 42, 59, 18], [377, -.046, .119, 28, 49, 14],
  [540, -.018, .083, 9, -10, 10], [630, -.01, .089, 7, -18, 9], [800, ...stance],
]
// Anatomical right is -X. Yaw and elevation for upper arm, forearm and wrist.
// The elbow leads the cross-body cut. The wrist follows through, then folds in.
const guard = [-53, -63, -9, 3, -13, 7]
const sweep = [
  [0, ...guard], [35, -54, -43, -28, 19, -32, 27],
  [88, -64, -11, -54, 29, -62, 30], [143, -64, 2, -68, 16, -72, 18],
  [189, -40, -2, -52, 5, -61, 4], [250, 23, -6, 11, 6, 0, 0],
  [326, 58, -3, 65, 10, 70, 3], [395, 45, -11, 55, 12, 64, 6],
  [510, -15, -24, 2, 13, 11, 10], [600, -48, -31, -38, 25, -39, 26],
  [800, ...guard],
]
const freeArm = [
  [0, -6, 13, 49], [140, -28, 21, 48], [310, 30, 32, 25],
  [450, 8, 25, 49], [603, -16, 16, 49], [800, -6, 13, 49],
]
// Forward position, ankle lift, sole pitch. Push off the left toe at 150 ms,
// plant the right foot at 250 ms and gather the trailing foot during recovery.
const rightFoot = [
  [0, .244, 0, 0], [60, .244, 0, 0], [140, .206, .095, 12],
  [208, .323, .075, -10], [250, .244, 0, 0], [800, .244, 0, 0],
]
const leftFoot = [
  [0, -.132, 0, 0], [150, -.132, 0, 0], [178, -.36, .065, 22],
  [219, -.432, .156, 41], [275, -.405, .08, 26], [338, -.37, .025, 11],
  [447, -.37, .025, 11], [557, -.274, .083, 14], [700, -.132, 0, 0],
]

const relaxed = freeArm[0].slice(1)
const lightPose = { balance, sweep, freeArm, rightFoot, leftFoot }

// The left forearm passes above the right one. Leave a little depth between
// the cuffs as the fingers reach for opposite shoulders and unfurl together.
function openArms(hit, cut) {
  const fold = hit - 148, release = hit - 83
  const rightCross = [22, -46, 94, 33, 121, 35]
  const leftCross = [-11, -16, -100, 24, -143, 12]
  const leftReady = [17, -59, -12, -15, -10, -15]
  const angle = cut ? 52 : 75
  return {
    balance: [[0,...stance], [fold,0,.15,7,-6,16], [release,0,.129,8,-2,13],
      [hit,0,cut ? .107 : .042,5,1,cut ? 14 : -2], [hit+132,0,.074,6,2,6], [800,...stance]],
    sweep: [
      [0,...guard], [fold,...rightCross], [release,16,-43,59,13,61,9],
      [hit,-angle,-4,-angle-4,2,-angle+7,6], [hit+83,-84,-7,-81,1,-79,5], [800,...guard],
    ],
    left: [
      [0,...leftReady], [fold*.52,18,-22,-27,33,-30,26],
      [fold,...leftCross], [release,9,1,-36,25,-42,19],
      [hit,angle,0,angle+2,6,angle-8,10], [hit+83,85,-3,83,4,79,6], [800,...leftReady],
    ],
    roll: [[0,0], [fold,0], [hit,cut ? 67 : -20], [800,0]],
    weightZ: [[0,0], [release,.025], [hit,cut ? .088 : .002], [800,0]],
  }
}

const extending = [9,-9,5,13,3,7]
const graspLeft = [[0,13,-51,5,-13,5,-13], [95,-7,-11,-5,12,-2,8]]
const reachBody = [0,.086,9,0,17]
function grabPose(caught) {
  return {
    balance: [[0,...stance],[95,...reachBody], ...(caught ? [
      [198,.015,.092,4,-14,12],[467,.021,.076,-5,-23,7],
      [544,-.008,.064,10,-2,14],[600,-.002,.085,18,14,21],[643,-.017,.128,17,12,26],
    ] : [[217,-.024,.181,11,7,36],[346,-.036,.16,17,14,30],[528,-.024,.113,4,-8,5]]),
    [800,...stance]],
    sweep: [[0,...guard],[95,...extending],...(caught ? [
      [199,-55,-15,-8,57,3,47],[349,-89,24,0,129,8,130],
      [474,-82,48,2,145,7,147],[538,-17,72,7,93,8,89],
      [600,23,49,16,44,14,40],[636,15,18,10,16,4,3],[695,-6,-26,2,10,0,3],
    ] : [[210,12,-24,5,-12,1,-8],[294,19,-31,22,-11,34,-2],
      [413,-20,-45,32,-8,45,4],[527,-45,-52,-1,13,6,14]]), [800,...guard]],
    left: [...graspLeft,...(caught ? [[610,-7,-11,-5,12,-2,8],[691,16,-46,-7,-2,4,2]] :
      [[210,-9,-13,-7,-3,-6,2],[294,-6,-15,-17,4,-21,9],
        [413,32,-35,-7,7,-11,12],[527,49,-55,4,0,8,1]]), [800,...graspLeft[0].slice(1)]],
    weightZ: [[0,0],[95,.127],...(caught ? [[452,.132],[600,.234],[643,.188]] :
      [[191,.222],[337,.167],[528,-.025]]),[800,0]],
    leftFoot: [[0,-.132,0,0],[95,-.121,.025,11],...(caught ?
      [[452,-.121,.025,11],[600,-.05,.073,31],[643,-.072,.058,25]] :
      [[212,-.083,.058,25],[340,-.111,.032,14]]),[800,-.132,0,0]],
  }
}

const toesDown = [0, .081, 11, 3, 8]
const palmsUpR = [-62, 13, -26, 58, -28, 65]
const palmsUpL = [71, 7, 42, 53, 47, 64]
const palmsLowL = [17, -59, -12, -15, -10, -15]
const inspect = t => ease(56, 242, t) * (1 - ease(423, 653, t))

const poses = {
  light: lightPose,
  // Turn the palm inward to examine the crystal, then turn it out as
  // the elbow drops. The short downward wrist snap sheds ice at 540 ms.
  defrost: {
    balance: [[0,...stance],[239,-.017,.069,7,-5,7],[417,-.013,.069,6,-7,6],
      [574,.013,.082,10,3,11],[800,...stance]],
    sweep: [[0,...guard],[279,-49,-65,-12,-14,-11,-14],[597,-54,-58,-19,0,-15,3],[800,...guard]],
    left: [
      [0,...palmsLowL],[103,17,-44,13,14,7,9],[229,28,-21,22,53,17,65],
      [322,29,-20,22,59,20,74],[412,27,-20,19,61,23,79],
      [468,26,-25,28,53,31,69],[511,30,-39,36,14,35,29],
      [550,38,-53,43,-31,41,-49],[585,44,-54,48,-40,48,-53],
      [660,38,-56,30,-22,36,-29],[800,...palmsLowL],
    ],
    leftRoll: [[0,0],[272,52],[409,41],[499,-25],[552,-41],[800,0]],
  },
  // Hold the raised arms through touchdown. The knees absorb the fall
  // while the feet keep their contact points during the 300 ms recovery.
  fall: {
    balance: [[0,...stance],[172,.006,.054,19,10,2],[394,.012,.069,15,7,6],[540,...toesDown]],
    sweep: [[0,...guard],[192,-67,1,-48,44,-49,50],[480,...palmsUpR]],
    left: [[0,...palmsLowL],[226,72,-6,44,40,45,53],[480,...palmsUpL]],
  },
  // Normalized flight time. One knee rises past the trailing boot while
  // the arms lag the slam, open, then lift to brace for touchdown.
  airborne: {
    balance: [[0,...stance],[.12,-.033,.025,-9,12,0],[.48,-.019,.083,-19,8,3],
      [.78,.021,.061,4,-8,1],[1,...toesDown]],
    sweep: [[0,...guard],[.10,-66,-54,-37,-26,-42,-37],[.31,-82,-6,-59,26,-53,39],
      [.57,-61,18,-28,61,-33,65],[.83,-71,-21,-26,26,-22,31],[1,...palmsUpR]],
    left: [[0,...palmsLowL],[.12,91,-43,68,-31,72,-38],[.42,75,17,39,52,46,62],
      [.76,92,-14,58,8,66,12],[1,...palmsUpL]],
    rightFoot: [[0,...rightFoot[0].slice(1)],[.13,.254,.107,27],[.34,.412,.334,31],
      [.57,.469,.289,12],[.84,.23,.136,18],[1,...rightFoot[0].slice(1)]],
    leftFoot: [[0,...leftFoot[0].slice(1)],[.15,-.198,.128,34],[.47,-.272,.201,52],
      [.76,.138,.296,26],[1,...leftFoot[0].slice(1)]],
  },
  landing: {
    balance: [[0,...toesDown],[84,-.019,.227,14,6,21],[167,-.015,.152,13,3,17],[300,...stance]],
    sweep: [[0,...palmsUpR],[112,-56,-33,-17,8,-27,18],[179,-50,-54,-21,-18,-26,-23],
      [300,...guard]],
    left: [[0,...palmsUpL],[109,67,-23,31,4,41,10],[182,46,-51,32,-33,36,-37],[300,...palmsLowL]],
  },
  grab: grabPose(true), grabMiss: grabPose(false),
  ultimate: openArms(FROST_RULES.skills.ultimate.windup, false),
  slideCut: openArms(FROST_RULES.hiddenSkills.slideCut.windup, true),
  slide: {
    balance: [[0,...stance], [108,-.038,.183,34,27,17], [264,-.034,.164,41,23,13],
      [513,.031,.132,38,35,8], [671,-.025,.174,29,24,14], [800,...stance]],
    sweep: [[0,...guard],[123,-44,-21,-45,-4,-49,-7],[320,-53,-7,-51,8,-56,-4],
      [514,-36,-16,-34,-4,-38,-14],[645,-42,-22,-37,2,-48,7],[800,...guard]],
    roll: [[0,0],[171,78],[625,69],[800,0]],
    freeArm: [[0,...relaxed],[133,16,72,9],[306,23,88,6],[487,11,78,14],
      [649,10,74,14],[800,...relaxed]],
  },
  // Brace below the right elbow. Keep the muzzle on axis through the 36 ms
  // intervals, then let the wrist climb as the centre of weight recoils.
  burst: {
    balance: [
      [0, ...stance], [137, -.018, .094, 7, 0, 13], [250, -.025, .086, 11, 8, 15],
      [322, .017, .09, 8, 3, 6], [390, .052, .113, 4, -5, -3],
      [515, .026, .099, 8, 3, 6], [800, ...stance],
    ],
    sweep: [
      [0, ...guard], [126, 9, -25, 10, 18, 3, 9], [218, 20, -3, 9, 5, 0, 0],
      [250, 21, -2, 10, 6, 0, 0], [322, 15, 5, 7, 13, 0, 0],
      [389, 5, -4, -1, 42, -6, 51], [492, 6, -23, 5, 32, 0, 25],
      [571, -5, -35, 3, 19, -7, 16], [800, ...guard],
    ],
    weightZ: [[0, 0], [250, .039], [373, -.075], [551, -.011], [800, 0]],
  },
  // The lifted right knee leads. Strike the floor at 300 ms, let the hips
  // compress a beat later, and hold the reaching palm slightly below the shoulder.
  spike: {
    balance: [
      [0, ...stance], [108, .077, .064, 16, -13, 4], [202, .11, .042, 20, -10, 1],
      [300, -.028, .135, 23, 24, 15], [334, -.053, .163, 24, 28, 18],
      [502, -.039, .121, 18, 16, 12], [800, ...stance],
    ],
    sweep: [
      [0, ...guard], [150, -46, -38, -5, 36, -4, 22], [210, -32, -19, 2, 32, 0, 19],
      [300, 10, -25, 3, 3, 0, -9], [343, 13, -27, 5, -2, 0, -14],
      [491, 10, -25, 4, 6, 0, -3], [800, ...guard],
    ],
    freeArm: [[0, ...relaxed], [200, -16, 43, 38], [327, 22, 31, 27], [800, ...relaxed]],
    rightFoot: [[0, .244, 0, 0], [93, .208, .125, 19], [205, .23, .287, 11],
      [260, .244, .172, 2], [300, .244, 0, 0], [800, .244, 0, 0]],
    roll: [[0, 0], [202, 38], [321, 78], [469, 67], [800, 0]],
  },
  // Fold across the left breast, open through the fan's centre at 450 ms,
  // and sweep outward. The hips and chest lead the wrist on the return.
  freeze: {
    balance: [
      [0, ...stance], [272, .031, .094, 11, 18, 9], [349, .022, .116, 15, 21, 12],
      [450, -.026, .082, 7, 1, 13], [574, -.05, .072, -5, -26, 9],
      [715, -.019, .09, 2, -17, 10], [1000, ...stance],
    ],
    sweep: [
      [0, ...guard], [134, -27, -43, 45, 27, 51, 24], [265, 2, -49, 103, 52, 117, 19],
      [340, 9, -45, 108, 45, 114, 12], [403, 22, -18, 56, 25, 63, 13],
      [450, 18, -12, 8, 8, 0, 0], [562, -44, -5, -52, 3, -62, 6],
      [639, -56, -12, -58, 1, -58, 2], [1000, ...guard],
    ],
    freeArm: [[0, ...relaxed], [330, 6, 18, 58], [539, 30, 38, 29], [1000, ...relaxed]],
    roll: [[0, 0], [328, 0], [466, 64], [554, 38], [1000, 0]],
  },
}

function skeletonFor(root) {
  const bones = []
  const joint = (name, ...position) => {
    const bone = new T.Bone()
    bone.name = name
    bone.bindPoint = V(...position)
    bone.position.copy(bone.bindPoint)
    bone.slot = bones.length
    bones.push(bone)
    root.add(bone)
    return bone
  }
  const hips = joint('Hips', .023, .92, 0)
  const chest = joint('Chest', .009, 1.12, 0)
  const hood = joint('Hood', 0, 1.442, 0)
  function side(s, name) {
    const shoulder = joint(name + 'Shoulder', s * .158, 1.34, -.011)
    const elbow = joint(name + 'Elbow', s * .220, 1.082, -.015)
    const wrist = joint(name + 'Wrist', s * .249, .89, .06)
    const hip = joint(name + 'Hip', .023 + s * .081, .92, -.01)
    const knee = s < 0 ? joint(name + 'Knee', -.186, .555, .072)
      : joint(name + 'Knee', .107, .555, .018)
    const ankle = s < 0 ? joint(name + 'Ankle', -.291, .118, .071)
      : joint(name + 'Ankle', .099, .118, -.032)
    // The intermediate bones preserve elbow/knee volume in tight bends.
    const elbowFold = joint(name + 'ElbowFold', ...elbow.position.toArray())
    const kneeFold = joint(name + 'KneeFold', ...knee.position.toArray())
    for (const [a,b] of [[shoulder,elbow],[elbow,wrist],[hip,knee],[knee,ankle]]) {
      const axis = b.position.clone().sub(a.position)
      a.length = axis.length()
      a.align = new T.Quaternion().setFromUnitVectors(axis.normalize(), down)
    }
    return { shoulder, elbow, wrist, elbowFold, hip, knee, ankle, kneeFold, s }
  }
  const right = side(-1, 'Right'), left = side(1, 'Left')
  root.updateMatrixWorld(true)
  return { hips, chest, hood, right, left, skeleton: new T.Skeleton(bones) }
}

function weightStops({ hips, chest, hood, right, left }) {
  const arm = ({ wrist, elbow, elbowFold, shoulder }) => [
    // Keep the palm rigid up to its cuff. The narrow forearm takes
    // the twist and the sleeve returns to the ribs at the armhole.
    [.897, wrist], [.949, elbow], [1.005, elbow], [1.082, elbowFold],
    [1.16, shoulder], [1.304, shoulder], [1.375, chest],
  ]
  const leg = ({ ankle, knee, kneeFold, hip }) => [
    [.17, ankle], [.246, knee], [.463, knee], [.55, kneeFold],
    [.638, hip], [.773, hip], [.925, hips],
  ]
  const torso=[[1.046, hips], [1.299, chest]]
  return {
    // The roll follows the moving neck inside the open coat. The
    // hood stays attached at the shoulders and rigid over the hair.
    coat: torso, knit: [...torso,[1.395,chest],[1.445,hood]],
    hood: [[1.402, chest], [1.477, hood]],
    belt: [[0, hips], [1, hips]], rightArm: arm(right), leftArm: arm(left),
    rightLeg: leg(right), leftLeg: leg(left),
  }
}

function attachCostume(root, rig) {
  const stops = weightStops(rig), batches = new Map()
  for (const [piece, group] of Object.entries(buildLouiseParts())) {
    const rows = stops[piece]
    for (const { name, geometry, material } of group.children) {
      const vertices = geometry.attributes.position
      const indices = new Uint16Array(4 * vertices.count), weights = new Float32Array(indices.length)
      for (let i = 0; i < vertices.count; i++) {
        const y = vertices.getY(i)
        let k = 0
        while (k < rows.length - 2 && rows[k + 1][0] < y) k++
        const [lo, a] = rows[k], [hi, b] = rows[k + 1]
        const t = ease(lo, hi, y)
        indices[i * 4] = a.slot
        indices[i * 4 + 1] = b.slot
        weights[i * 4] = 1 - t
        weights[i * 4 + 1] = t
      }
      geometry.setAttribute('skinIndex', new T.BufferAttribute(indices, 4))
      geometry.setAttribute('skinWeight', new T.BufferAttribute(weights, 4))
      if (!batches.has(name)) batches.set(name, { material, parts: [] })
      else { material.map?.dispose(); material.dispose() }
      batches.get(name).parts.push(geometry)
    }
  }
  for (const [name, { material, parts }] of batches) {
    const mesh = new T.SkinnedMesh(mergeGeometries(parts), material)
    mesh.name = name
    mesh.bind(rig.skeleton, new T.Matrix4())
    mesh.boundingSphere = new T.Sphere(V(0, .92, 0), 1.38)
    root.add(mesh)
    parts.forEach(part => part.dispose())
  }
}

function under(parent, joint) {
  joint.position.copy(joint.bindPoint).sub(parent.bindPoint)
    .applyQuaternion(parent.quaternion).add(parent.position)
}

function fold(a, b, mid) {
  mid.position.copy(b.position)
  mid.quaternion.copy(a.quaternion).slerp(b.quaternion, .5)
}

function arm(chest, { shoulder, elbow, wrist, elbowFold }, upper, lower, palm) {
  under(chest, shoulder)
  shoulder.quaternion.copy(upper).multiply(shoulder.align)
  under(shoulder, elbow)
  elbow.quaternion.copy(lower).multiply(elbow.align)
  under(elbow, wrist)
  wrist.quaternion.copy(palm)
  fold(shoulder, elbow, elbowFold)
}

// Solve the brace against the moving elbow instead of guessing another fixed
// pose for the other hand. The palm turns up and the fingers curl around the cuff.
function brace({ chest, right, left }, upper, lower, palm, t, collar) {
  const strength = collar ? ease(95, 211, t) * (1 - ease(600, 696, t))
    : ease(24, 212, t) * (1 - ease(423, 692, t))
  if (!strength) return
  under(chest, left.shoulder)
  const grip = collar ? rotate(-97, -5) : rotate(0, 0, -94)
  const target = collar ? V(.09,1.27,.78).sub(V(.006,-.12,.007).applyQuaternion(grip))
    : right.elbow.position.clone().add(V(.077, -.078, .012))
  const reach = target.sub(left.shoulder.position)
  const a = left.shoulder.length, b = left.elbow.length
  const d = Math.min(reach.length(), a + b - .0001)
  const axis = reach.clone().normalize(), pole = collar ? V(.59,-.88,0) : V(.68, -.47, .56)
  pole.addScaledVector(axis, -axis.dot(pole)).normalize()
  const offset = .5 * (d + (a * a - b * b) / d)
  const elbow = axis.multiplyScalar(offset).addScaledVector(pole, Math.sqrt(a * a - offset * offset))
  const forearm = reach.setLength(d).sub(elbow)
  upper.slerp(new T.Quaternion().setFromUnitVectors(down, elbow.normalize()), strength)
  lower.slerp(new T.Quaternion().setFromUnitVectors(down, forearm.normalize()), strength)
  palm.slerp(grip, strength)
}

function leftGesture(upper, lower, palm, angles, roll, weight) {
  const [a,b,c,d,e,f] = angles
  upper.slerp(rotate(-90-b,a),weight)
  lower.slerp(rotate(-90-d,c).multiply(rotate(0,.72*roll)),weight)
  palm.slerp(rotate(-90-f,e).multiply(rotate(0,roll)),weight)
}

const leftReach = ms => ease(0,72,ms)*(1-ease(655,800,ms))
const mixTrack = (a,b,w) => a.map((v,i)=>T.MathUtils.lerp(v,b[i],w))

// Both the live gesture and a following attack sample the same departure
// from falling or landing, even when a replay seeks directly past touchdown.
function defrostLayer(ms,fallFrom,landingFrom) {
  const landing = Number.isFinite(landingFrom), at = landing ? landingFrom : fallFrom
  const prior = landing ? poses.landing : poses.fall
  const blend = Number.isFinite(at) ? ease(0,148,ms) : 1
  const previous = blend===1 ? 0 : landing ? 1-ease(150,300,at) : ease(0,72,at)
  return {
    ms, blend, incoming:landing||blend===1 ? 0 : 1-ease(0,145,at),
    left:T.MathUtils.lerp(previous,leftReach(ms),blend),
    sample(name,idle) {
      const values = poses.defrost[name] ? track(poses.defrost[name],ms) : idle
      return blend===1 || !prior[name] ? values : mixTrack(track(prior[name],at),values,blend)
    },
  }
}

// One stride measured from mid-support. Push off the toe, fold the
// trailing shin, drive the knee, then unfold the leg before landing.
// Columns: cycle fraction, extra reach, ankle height, sole pitch.
const driveFoot = [
  [0,0,0,0], [.063,0,0,0], [.15,-.042,.061,19],
  [.253,-.112,.195,55], [.361,-.146,.355,73],
  [.49,-.098,.319,47], [.619,-.015,.225,14],
  [.746,.06,.104,-6], [.87,.026,.019,-4], [.937,0,0,0], [1,0,0,0],
]

function driveStep(side, phase, x, z, style) {
  const foot = runningStep(side,phase,x,z)
  if (!style) return foot
  const cycle = phase/(2*Math.PI)+(side<0?.5:0)
  const [reach,height,pitch] = track(driveFoot,cycle-Math.floor(cycle))
  const forward = Math.max(0,z), lateral = Math.abs(x)
  // During a shuffle keep the heels behind the knees. Don't cross the
  // feet or rotate a planted sole as the other leg swings past it.
  foot.z += style*(reach*(forward+.28*Math.min(0,z)) - height*.24*lateral)
  foot.x += style*lateral*side*height*.09
  foot.rise = T.MathUtils.lerp(foot.rise,height*(.62+.38*forward),style)
  foot.pitch = T.MathUtils.lerp(foot.pitch,pitch*(.34+.66*forward),style)
  return foot
}

// Independent arm swings keep a bent elbow and counterbalance the lead leg.
// The left hand's authored gestures (including Defrost) override this layer.
function driveArm(upper, lower, palm, side, weight, phase, x, z) {
  const forward = Math.max(0,z), lateral = Math.abs(x)
  const swing = -side*Math.sin(phase+.14)*(.26*lateral+.22+z*.78)
  upper.slerp(rotate(11+45*swing,5*side,side*(13+10*lateral)), weight)
  const flex = rotate(-70-4*forward+43*swing, -side*(4+6*forward), side*7)
  lower.slerp(flex,weight)
  palm?.slerp(flex,weight)
}

// Analytic two-link IK. Aim the kneecap toward the boot, holding its sole on
// the floor instead of rotating the whole leg around the hip during the cut.
function leg(hips, limb, step, run, weight, lift, fall = 0) {
  const {ankle,s}=limb
  let [z, rise, pitch] = step
  let x = s*.206, bootYaw = s < 0 ? -9 : 28
  if (run) {
    // Clear the floor on a long recovery step back to the combat stance.
    const gather = Math.min(.24,Math.hypot(x-run.x,z-run.z)*.48)*weight*(1-weight)
    x = T.MathUtils.lerp(x,run.x,weight)
    z = T.MathUtils.lerp(z,run.z,weight)
    rise = T.MathUtils.lerp(rise,run.rise,weight) + gather
    pitch = T.MathUtils.lerp(pitch,run.pitch,weight)
    bootYaw = T.MathUtils.lerp(bootYaw,run.yaw,weight)
  }
  ankle.position.set(x, .118 + rise + lift, z)
  ankle.quaternion.copy(rotate(pitch + lift * 118, bootYaw)).multiply(rotate(0, (s < 0 ? .18 : -.5) / degrees))
  limb.bootYaw=bootYaw
  fitLeg(hips,limb,bootYaw,fall)
}

function fitLeg(hips,{hip,knee,ankle,kneeFold},bootYaw,fall=0) {
  under(hips, hip)
  const axis = ankle.position.clone().sub(hip.position)
  const d = Math.min(axis.length(), hip.length + knee.length - .0001)
  axis.normalize()
  const offset = .5 * (d + (hip.length ** 2 - knee.length ** 2) / d)
  const pole = V(Math.sin(bootYaw * degrees), 0, Math.cos(bootYaw * degrees))
  if (fall) pole.applyQuaternion(rotate(-84*fall))
  pole.addScaledVector(axis, -axis.dot(pole)).normalize()
  knee.position.copy(hip.position).addScaledVector(axis, offset)
    .addScaledVector(pole, Math.sqrt(hip.length ** 2 - offset ** 2))
  for (const [from, to] of [[hip, knee], [knee, ankle]]) {
    from.quaternion.setFromUnitVectors(down, to.position.clone().sub(from.position).normalize())
      .multiply(rotate(0, bootYaw * .65)).multiply(from.align)
  }
  fold(hip, knee, kneeFold)
}

// Work in Louise's local axes. The stab pushes away from Jacton and
// consecutive cuts load opposite shoulders. The head trails the ribs.
function recoil(ms,state) {
  const { stagger,slashHitOffset } = FROST_RULES.reaper
  const strike = state?.lastRivalEvent?.strike ?? 0
  const dir = (state?.player?.reactionYaw ?? 0)-(state?.player?.yaw ?? 0)
  const cross = strike ? (strike===2?1:-1)*.78 : 0
  const depth = strike ? .57 : 1
  const x = depth*Math.sin(dir)+cross*Math.cos(dir)
  const z = cross*Math.sin(dir)-depth*Math.cos(dir)
  const end = strike ? stagger : slashHitOffset
  const pulse = peak => ease(0,peak,ms)*(1-ease(peak,end,ms))*(strike===3?1.16:1)
  return { x, z, hit:pulse(39), lag:pulse(53) }
}

function reaperReaction(rig,ms,state,ko,impact=true) {
  const { hips,chest,hood,left,right } = rig
  const { x,z,hit,lag } = recoil(impact?ms:Infinity,state)
  const fall=ko?ease(55,510,ms):0
  const buckle=ko?ease(44,181,ms)*(1-ease(181,415,ms)):0
  const slack=ko?ease(420,650,ms):0

  hips.position.set(.025*x*hit,.92-stance[1]-.039*hit-.135*buckle-.711*fall,
    .033*z*hit-.09*buckle-.268*fall)
  hips.quaternion.copy(rotate(3+4*z*hit-86*fall,stance[2]*(1-fall)+4*x*hit))
  under(hips,chest)
  const tuck=rotate(15*z*hit,14*x*hit,-13*x*hit)
  chest.quaternion.copy(rotate(stance[4]-98*fall-9*buckle,stance[3]*(1-fall))).premultiply(tuck)
  under(chest,hood)
  hood.quaternion.copy(rotate(3+stance[4]*.15+19*z*lag-94*fall,
    (stance[3]*.19-4)*(1-fall)+11*x*lag,2-14*x*lag+29*slack))

  for (const limb of [right,left]) {
    const {s,shoulder,elbow,wrist}=limb
    const upper=shoulder.quaternion.clone().multiply(shoulder.align.clone().invert())
    const lower=elbow.quaternion.clone().multiply(elbow.align.clone().invert())
    const palm=wrist.quaternion.clone()
    const brace=rotate(-18*lag,4*x*hit,s*8*hit)
    upper.premultiply(tuck)
    lower.premultiply(brace)
    palm.premultiply(brace)
    // Relax into an asymmetric supine pose only on a lethal blow.
    if (fall) {
      const spread=s>0?38:-58
      upper.slerp(rotate(-82,spread),fall)
      const loose=rotate(-79,s>0?17:-45)
      lower.slerp(loose,fall)
      palm.slerp(loose,fall)
    }
    arm(chest,limb,upper,lower,palm)
    const step=(s<0?rightFoot:leftFoot)[0].slice(1)
    step[0]=T.MathUtils.lerp(step[0],s<0?.514:.458,fall)
    step[1]=.025*Math.sin(Math.PI*fall)-.007*fall
    step[2]=-(s<0?80:63)*fall
    leg(hips,limb,step,null,0,0,fall)
  }
}

function airReaction(rig,phase,state,age) {
  const { hips,chest,hood,left,right }=rig
  const { player,lastRivalEvent:event }=state
  const { x,z,hit,lag }=recoil(event?.type==='rivalHit' && ['thrust','slash'].includes(event.stage)?age:Infinity,state)
  const dir=player.reactionYaw-player.yaw
  const arch=ease(0,.12,phase)*(1-ease(.38,1,phase))
  const pitch=-31*arch*Math.cos(dir), roll=-21*arch*Math.sin(dir)
  const tuck=rotate(pitch+17*z*hit,16*x*hit,roll-18*x*hit)
  hips.position.x+=.032*x*hit
  hips.position.z+=.021*z*hit
  hips.quaternion.premultiply(rotate(.38*pitch,5*x*hit,.30*roll))
  under(hips,chest)
  chest.quaternion.premultiply(tuck)
  under(chest,hood)
  hood.quaternion.premultiply(rotate(1.22*pitch+20*z*lag,13*x*lag,1.18*roll-19*x*lag))
  for (const limb of [right,left]) {
    const {shoulder,elbow,wrist,elbowFold,s}=limb
    under(chest,shoulder)
    shoulder.quaternion.premultiply(tuck)
    under(shoulder,elbow)
    const brace=rotate(-8*lag,5*x*lag,6*s*lag).premultiply(tuck)
    elbow.quaternion.premultiply(brace)
    under(elbow,wrist)
    wrist.quaternion.premultiply(brace)
    fold(shoulder,elbow,elbowFold)
    limb.ankle.position.y+=(s*x>0 ? .056 : .024)*lag
    fitLeg(hips,limb,limb.bootYaw)
  }
}

const memento=FROST_RULES.memento
const toss=memento.carryDuration
const release=toss+memento.slamHitOffset*.53
const slam=toss+memento.slamHitOffset

// The two lapels belong to the chest skin, below the rotating hood.
function lapel(chest,s,out) {
  return out.set(s*.081,1.345,.096).sub(chest.bindPoint)
    .applyQuaternion(chest.quaternion).add(chest.position)
}

// Distance from the captor, height above the moving root, pelvis pitch,
// ribs pitch, head pitch and twist. The first pull folds the ribs; the
// head and boots trail the collar until the throw reverses direction.
const heldTorso=[
  [0,.76,1.22,19,25,-9,13],
  [122,.62,1.13,38,26,-38,19],
  [223,.66,1.08,24,11,-13,8],
  [toss,.56,1.27,37,15,-29,-8],
  [release,.97,.81,-23,-40,-14,-14],
]
function mementoHeld(rig,ms,gap) {
  const {hips,chest,hood,right,left}=rig
  const [reach,height,pelvis,ribs,head,twist]=track(heldTorso,ms)
  hips.position.set(0,0,0)
  hips.quaternion.copy(rotate(pelvis,-twist*.65,7))
  chest.quaternion.copy(rotate(ribs,twist,-4))
  hood.quaternion.copy(rotate(head,twist*.54,-12))
  under(hips,chest)
  hips.position.set(-.044,height,gap-reach).sub(lapel(chest,0,V()))
  under(hips,chest)
  under(chest,hood)

  const pull=ease(22,169,ms), heave=ease(215,toss,ms)
  const whip=ease(toss,release,ms)
  for(const limb of [right,left]){
    const {s,ankle}=limb
    // One glove clutches at the grabbing wrist. The free arm and
    // bent trailing leg fan out before both arms recoil on release.
    const clutch=s<0?pull:0
    const upper=rotate(6-42*clutch-18*heave-57*whip,s*20,s*(32-18*clutch+11*whip))
    const lower=rotate(-62-88*clutch-15*heave-36*whip*(1-clutch),-s*23,s*(19-41*clutch))
    arm(chest,limb,upper,lower,lower)
    const fold=s>0?pull:heave*.38
    ankle.position.set(s*(.16+.04*whip),-.72+.20*fold+.34*whip,
      -.16-.25*fold-.11*heave+.55*whip).add(hips.position)
    limb.bootYaw=s*(15+12*fold)
    ankle.quaternion.copy(rotate(29+27*fold-72*whip,limb.bootYaw))
      .multiply(rotate(0,(s<0?.18:-.5)/degrees))
    fitLeg(hips,limb,limb.bootYaw)
  }
}

function bounce(rig,ms) {
  const up=ease(0,59,ms)*(1-ease(59,208,ms))
  if(!up)return
  const {hips,chest,hood,left,right}=rig
  hips.position.y+=.061*up
  under(hips,chest)
  chest.quaternion.premultiply(rotate(5*up))
  under(chest,hood)
  for(const limb of [left,right]){
    const {shoulder,elbow,wrist,elbowFold,ankle,s}=limb
    for(const bone of [shoulder,elbow,wrist])bone.quaternion.premultiply(rotate(-21*up,0,s*4*up))
    under(chest,shoulder)
    under(shoulder,elbow)
    under(elbow,wrist)
    fold(shoulder,elbow,elbowFold)
    ankle.position.y+=(s>0?.213:.128)*up
    fitLeg(hips,limb,limb.bootYaw,1)
  }
}

// Land diagonally in the open. Near the boundary, turn parallel
// to it and leave clearance for the reaching glove and hood.
function orientFall(rig,{x,z,yaw},fall,facing=0) {
  const wall=ease(FROST_RULES.bound-1.45,FROST_RULES.bound-.62,Math.max(Math.abs(x),Math.abs(z)))
  const diagonal=-33
  const side=Math.abs(x)>Math.abs(z)
  const parallel=yaw/degrees+(side?0:90)
  const angle=diagonal+wall*(T.MathUtils.euclideanModulo(parallel-diagonal+90,180)-90)
  const turn=rotate(0,facing+fall*(T.MathUtils.euclideanModulo(angle-facing+180,360)-180))
  const offset=V(side?Math.sign(x):0,0,side?0:Math.sign(z))
    .applyQuaternion(rotate(0,yaw/degrees)).multiplyScalar(.25*wall*ease(0,.32,fall))
  for(const bone of rig.skeleton.bones){
    bone.position.applyQuaternion(turn).add(offset)
    bone.quaternion.premultiply(turn)
  }
}

export function makeLouise(skinTexture) {
  const root = new T.Group()
  root.name = 'Louise'
  const rig = skeletonFor(root)
  const { hips, chest, hood, right, left } = rig
  attachCostume(root, rig)
  const portrait = buildPortrait(false, skinTexture)
  batchHair(portrait.children[0])
  portrait.position.sub(hood.bindPoint)
  hood.add(portrait)
  root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true })
  const hand = new T.Object3D()
  hand.name = 'RightGlove'
  hand.position.set(-.006, -.12, .007)
  hand.rotation.x = Math.PI / 2
  right.wrist.add(hand)
  const leftHand = hand.clone()
  leftHand.name = 'LeftGlove'
  leftHand.position.x *= -1
  left.wrist.add(leftHand)

  function capture() {
    return {
      bones:rig.skeleton.bones.map(b=>[b.position.clone(),b.quaternion.clone()]),
      yaw:[left.bootYaw,right.bootYaw],
    }
  }
  function blendPose(start,weight,fall,freeFeet=false) {
    rig.skeleton.bones.forEach((b,i)=>{
      b.position.lerp(start.bones[i][0],weight)
      b.quaternion.slerp(start.bones[i][1],weight)
    })
    // Rebuild the chains after blending. Interpolating joint positions
    // alone would shorten an extended arm or swinging shin.
    under(hips,chest)
    under(chest,hood)
    for(const [i,limb] of [left,right].entries()){
      const {shoulder,elbow,wrist,elbowFold}=limb
      under(chest,shoulder)
      under(shoulder,elbow)
      under(elbow,wrist)
      fold(shoulder,elbow,elbowFold)
      limb.bootYaw=T.MathUtils.lerp(limb.bootYaw,start.yaw[i],weight)
      if(freeFeet){
        // An interrupted lift can leave both feet turned away from the
        // normal knee poles. Preserve their directions through the fall.
        under(hips,limb.hip)
        under(limb.hip,limb.knee)
        under(limb.knee,limb.ankle)
        fold(limb.hip,limb.knee,limb.kneeFold)
      }else fitLeg(hips,limb,limb.bootYaw,fall)
    }
  }

  function downPose(remaining,age) {
    const time=650*ease(0,280,remaining)
    pose()
    reaperReaction(rig,time,null,true,false)
    if(age!=null)bounce(rig,age)
    return ease(55,510,time)
  }

  function incoming(source,walk,amount,direction,runStyle,seed) {
    const p=source?.player
    const falling=p?.mode==='ready' && p.drop && !p.drop.defrost
    const t=falling?source.now-p.drop.at:p && p.mode!=='ready'?source.now-p.modeSince:-1
    pose(t,walk,amount,falling?'fall':p?.mode,source,direction,t,runStyle,seed)
  }

  function pose(ms = -1, walk = null, amount = 1, action = 'light', state, direction, footTime = ms, runStyle = 0, seed) {
    const paradox=state?.paradoxDrill||state?.publicDuel, player=state?.player
    const mementoActive=state?.mementoDrill||state?.publicDuel
    const downUntil=state?.paradoxDownUntil
    // Memento can catch her just before touchdown. Keep the lapels
    // within reach and buckle on landing only if that grab misses.
    const delayedFall=player?.launchEndsDown && state.jactonPattern==='reaperParadoxReaperMemento'?168:0
    if (mementoActive && action==='mementoHeld') {
      const {rival,mementoFrom:source}=state
      const grip=ease(0,118,ms), fall=ease(release-8,slam,ms)
      let start
      if(grip<1){
        incoming(source,walk,amount,direction,runStyle,seed)
        start=capture()
      }
      mementoHeld(rig,ms,Math.hypot(player.x-rival.x,player.z-rival.z))
      if(start)blendPose(start,1-grip,0,source?.player?.mode==='launch')
      if(fall){
        start=capture()
        downPose(memento.downTime)
        blendPose(start,1-fall,fall)
      }
      // Only turn the bones. The scene and the engine keep sole ownership
      // of position, facing, travel and the stop at the wall.
      const facing=T.MathUtils.euclideanModulo((player.yaw-player.reactionYaw)/degrees+180,360)-180
      orientFall(rig,player,fall,grip*facing)
      return
    }
    if (paradox && action==='down') {
      const rebound=state.mementoFrom || player.launchEndsDown
      const fall=downPose(player.modeUntil-state.now,rebound?ms-delayedFall:null)
      if(delayedFall && ms<delayedFall){
        const floor=capture(), weight=ease(0,delayedFall,ms)
        pose(1,null,0,'airborne')
        blendPose(floor,weight,weight)
        return weight
      }
      return fall
    }
    if (paradox && action==='landing') {
      ms*=FROST_RULES.hiddenSkills.landing.duration/(player.modeUntil-player.modeSince)
    }
    const launch=paradox && action==='launch'
    if (launch || action==='hurt'||action==='ko') {
      const ko=action==='ko', airKO=paradox && ko && player.launchInPlace
      const fromDown=paradox && !airKO && player.modeSince<downUntil
      const released=launch && state.mementoFrom && player.launchApexAt===player.modeSince
      const ledge=paradox && state.paradoxFrom?.at===player.modeSince && state.paradoxFrom
      const age=mementoActive&&downUntil!=null?player.modeSince-downUntil+memento.downTime:null
      if (ko && fromDown) {
        return downPose(downUntil-player.modeSince+ms,age==null?null:age+ms)
      }
      const strike=state?.lastRivalEvent?.strike
      const {slashHitOffset,slashInterval}=FROST_RULES.reaper
      const gap=!strike?Infinity:strike===1?slashHitOffset:slashInterval
      const elapsed=player?.modeSince-seed?.player?.modeSince
      // Never resurrect an interrupted cast on the next hit.
      const interrupted=elapsed>=0 && elapsed<gap && elapsed<seed?.player?.skill?.duration
      const carry=1-ease(0,airKO?405:fromDown?266:released?Math.min(190,player.modeUntil-player.modeSince):ledge?118:84,ms)
      let start,fromFall=0
      // The first cut arrives before the stab releases the player.
      // Do not re-introduce the decaying run stride on that contact.
      if (carry && (airKO || fromDown || released || ledge || interrupted || (strike!==1 && walk!=null && amount>0))) {
        if (airKO) {
          // The terminal state keeps the launch velocity and apex but resets
          // modeSince. Continue from that same air pose into the collapse.
          const since=player.launchApexAt-FROST_RULES.paradox.launchTime/2
          const air={...state,now:player.modeSince+ms,player:{...player,modeSince:since}}
          fromFall=pose(air.now-since,null,0,'launch',air)
        } else if (fromDown) {
          fromFall=downPose(downUntil-player.modeSince,age)
        } else if (released) {
          const time=player.modeSince-state.mementoFrom.now
          pose(time,walk,amount,'mementoHeld',state,direction,time,runStyle,seed)
        } else if (ledge) {
          incoming({...state,now:ledge.at,player:ledge.player,paradoxFrom:null},walk,amount,direction,runStyle,seed)
        } else {
          const time=interrupted?elapsed:-1
          pose(time,walk,amount,interrupted?seed.player.mode:'ready',interrupted?seed:null,direction,time,runStyle)
        }
        start=capture()
      }
      if (launch) {
        // Reaper can suspend the descent. Velocity follows flight time,
        // whereas each actual contact has its own uninterrupted clock.
        const half=released?0:FROST_RULES.paradox.launchTime/2
        const descent=Math.sqrt(half**2+2*(player.launchFromY-player.groundY)/FROST_RULES.gravity)
        const phase=.5-.5*player.velocityY/FROST_RULES.gravity/(player.velocityY>0?half:descent)
        pose(T.MathUtils.clamp(phase,0,1),null,0,'airborne')
        airReaction(rig,phase,state,state.now-state.lastRivalEvent?.at)
        if(player.launchEndsDown){
          // Roll the whole airborne silhouette around the hips. Keep the arms'
          // cut reactions and the tucked knees, including while Reaper holds the arc.
          const roll=ease(0,.32,phase)*(delayedFall?1-ease(.72,1,phase):1)
          const tilt=rotate(-72*roll), pivot=hips.position.clone()
          for(const bone of rig.skeleton.bones){
            bone.position.sub(pivot).applyQuaternion(tilt).add(pivot)
            bone.position.y-=.24*roll
            bone.quaternion.premultiply(tilt)
          }
        }
        if(player.launchEndsDown && !delayedFall && state.now>player.airHangUntil){
          // Settle into the grounded pose as the remaining flight time runs out.
          const span=Math.min(190,player.modeUntil-player.airHangUntil)
          const weight=1-ease(0,span,player.modeUntil-state.now)
          if(weight){
            const airborne=capture()
            downPose(FROST_RULES.paradox.comboDownTime)
            blendPose(airborne,1-weight,weight)
            return weight
          }
        }
      } else {
        pose()
        reaperReaction(rig,ms,state,ko)
      }
      const fall=T.MathUtils.lerp(ko?ease(55,510,ms):0,fromFall,carry)
      if(start)blendPose(start,carry,fall,released || airKO)
      return fall
    }
    const caught = state?.grab || (state?.lastPlayerEvent?.action === 'grab' &&
      state.lastPlayerEvent.at >= state.player?.modeSince &&
      ['grabHold','grabImpact'].includes(state.lastPlayerEvent.type))
    const miss = action === 'grab' && ms >= FROST_RULES.skills.grab.windup && !caught
    const clip = miss ? poses.grabMiss : ms >= 0 && poses[action] || lightPose
    const defrost = clip === poses.defrost, falling = clip === poses.fall, landing = clip === poses.landing
    const drop = state?.player?.drop
    const airTime = falling ? ms : drop ? state.now - drop.at : 0
    const air = ease(0,145,airTime) * (1-ease(347,530,airTime))
    // A pending mouse chord can anticipate the next sword while the
    // previous cast's exit clocks are still present on a ready player.
    const ownCast = !state?.player || state.player.mode===action
    const interrupt = ownCast && !defrost && !falling && !landing && ms >= 0 && Number.isFinite(state?.defrostFrom)
      ? 1-ease(0,70,ms) : 0
    // Cancel anywhere along the board ride. Sample the departure pose from
    // the route clock, including when the viewer scrubs directly to the cut.
    const cut = clip === poses.slideCut && state?.slidePath && state.player.mode === 'slideCut'
    // On a cast keep the last running phase and release the feet before
    // the earliest (95 ms) hit. A pending mouse chord only anticipates the arm.
    const attack = ms >= 0 && !defrost && !falling && !landing
    const departure = cut ? state.player.modeSince-state.slidePath.startsAt+FROST_RULES.skills.slide.windup : 0
    const carry = attack ? 1-ease(0,70,footTime+departure) : 0
    const exit = ownCast && carry && state?.defrostExit
    const layer = defrost ? defrostLayer(ms,state?.fallFrom ?? (drop && airTime>ms ? airTime-ms : undefined),state?.landingFrom)
      : exit ? defrostLayer(exit.ms,exit.fallFrom,exit.landingFrom) : null
    const blend = cut ? ease(0,185,ms) : 1
    const cancel = ms>=0 && ownCast && seed?.player.skill?.cancelDry && (action==='light'||action==='freeze')
    // The chord starts from the wrist already raised by the held left button.
    // Reach the normal contact pose at the shorter hit clock, with feet planted.
    const cutLead = cancel ? Math.min(70,seed.player.skill.cancelLeadMs) : 0
    const cutClock = cancel && action==='light' ? T.MathUtils.lerp(cutLead,FROST_RULES.skills.light.windup,
      ease(0,seed.player.skill.windup,ms)) : ms
    const cutCarry = cancel && action==='freeze' ? 1-ease(0,165,ms) : 0
    const sample = (name,idle) => {
      if (defrost) return layer.sample(name,idle)
      let values = clip[name] ? track(clip[name],cutClock) : idle
      if (cutCarry && lightPose[name]) values=mixTrack(values,track(lightPose[name],FROST_RULES.skills.light.windup),cutCarry)
      if (blend<1 && poses.slide[name]) values = mixTrack(track(poses.slide[name],departure),values,blend)
      // The left gesture has its own strength and overrides the free arm below.
      return exit && name!=='left' ? mixTrack(values,layer.sample(name,idle),carry) : values
    }
    const gait = falling ? 1-ease(0,145,ms) :
      layer ? T.MathUtils.lerp(layer.incoming,1-air,layer.blend) : 1-air
    const power = walk == null ? 0 : gait*T.MathUtils.clamp(amount,0,1)
    const moving = power*(attack ? carry : landing ? 0 : 1)
    const x = direction?.x ?? 0, z = direction?.z ?? 1
    const beat = Math.sin(walk), stride = moving*beat
    const pump = beat*(z+.28*Math.abs(x))
    let [shift, bend, hipsYaw, twist, lean] = sample('balance')
    if (ownCast && !exit && carry && power && Number.isFinite(state?.defrostFrom)) {
      const from = track(poses.defrost.balance,state.defrostFrom)
      shift += carry*(from[0]-stance[0])
      bend += carry*(from[1]-stance[1])
      hipsYaw += carry*(from[2]-stance[2])
    }
    const lateral = Math.abs(x)
    hips.position.set(shift + .016*stride + .017*moving*x,
      .92 - bend + moving*(.023*beat**2-.013-.055*lateral),
      clip.weightZ ? track(clip.weightZ, ms)[0] : 0)
    hips.quaternion.copy(rotate(3, hipsYaw + moving*(x*(15+32*z)-8+9*pump)))
    under(hips, chest)
    chest.quaternion.copy(rotate(lean + 6*moving*z, twist - moving*pump*9, -4*moving*x))
    const drive = runStyle*moving
    if (drive) {
      // Compress at support, rise between footfalls. Rotate the shoulders
      // against the pelvis without steering the head or game-controlled root.
      const fore = Math.max(0,z), transfer = Math.cos(walk)
      hips.position.x += drive*(.025*transfer+.012*x)
      hips.position.y += drive*(-.033+(.044+.021*fore)*beat**2)
      hips.quaternion.multiply(rotate(4*drive*fore,drive*(6*pump+6*x),-drive*4*transfer))
      under(hips,chest)
      chest.quaternion.multiply(rotate(drive*(4+7*fore),-drive*7*pump,drive*(3*transfer-8*x)))
    }
    under(chest, hood)
    const glance = layer ? inspect(layer.ms)*(defrost?1:carry) : interrupt ? interrupt*inspect(state.defrostFrom) : 0
    hood.quaternion.copy(rotate(3 + lean * .15 + 7*glance, twist * .19 - 4 + 42*glance, 2-6*glance))
    const [a,b,c,d,e,f] = sample('sweep')
    const a1 = rotate(-90-b, a), a2 = rotate(-90-d, c), a3 = rotate(-90-f, e)
    const [angle] = sample('roll',[0])
    if (angle) {
      a2.multiply(rotate(0, .72 * angle))
      a3.multiply(rotate(0, angle))
    }
    const armTime = (exit?footTime:ms)+departure
    const armWeight = attack ? power*Math.max(0,1-armTime/48)**2 : moving
    if (armWeight) {
      const upper = rotate(6 + 32*pump, -7, -11-5*lateral)
      const forearm = rotate(-65 + 32*pump, 5, -3)
      if (runStyle) driveArm(upper,forearm,null,-1,runStyle,walk,x,z)
      a1.slerp(upper,armWeight)
      a2.slerp(forearm,armWeight)
      a3.slerp(forearm,armWeight)
      if (attack && action==='light' && runStyle) {
        // Fold the forearm on the way to the guard, so even a high
        // forward hand rises immediately when the sword is pressed.
        const tuck = rotate(-15*power*runStyle*Math.sin(Math.PI*armTime/48))
        a2.premultiply(tuck)
        a3.premultiply(tuck)
      }
    }
    arm(chest, right, a1, a2, a3)
    const [back, out, elbow] = sample('freeArm',relaxed)
    const upper = chest.quaternion.clone().multiply(rotate(back - 34*moving*pump, 0, out+5*moving*lateral))
    const lower = upper.clone().multiply(rotate(-elbow - 20 * moving, 0, -7))
    const palm = lower.clone()
    if (drive) driveArm(upper,lower,palm,1,drive,walk,x,z)
    if (clip.left) {
      const w = clip===poses.airborne ? ease(0,.12,ms) : landing ? 1-ease(150,300,ms) : falling ? ease(0,72,ms) :
        defrost ? layer.left : leftReach(ms)*blend
      const roll = defrost ? track(clip.leftRoll,ms)[0] : -angle
      leftGesture(upper,lower,palm,sample('left'),roll,w)
    }
    if (clip === poses.burst || clip === poses.grab) brace(rig, upper, lower, palm, ms, clip === poses.grab)
    // The new cast owns the clock and right arm immediately. Settle the
    // left arm before the earliest possible hit (the 95 ms grab check).
    if (exit) {
      leftGesture(upper,lower,palm,layer.sample('left'),track(poses.defrost.leftRoll,layer.ms)[0],layer.left*carry)
    } else if (interrupt) {
      const t = state.defrostFrom, w = leftReach(t)*interrupt
      leftGesture(upper,lower,palm,track(poses.defrost.left,t),track(poses.defrost.leftRoll,t)[0],w)
    }
    arm(chest, left, upper, lower, palm)
    leg(hips, right, !cancel && clip.rightFoot ? track(clip.rightFoot, ms) : rightFoot[0].slice(1),
      moving ? driveStep(-1,walk,x,z,runStyle) : null, moving, .138*air)
    leg(hips, left, !cancel && clip.leftFoot ? track(clip.leftFoot, ms) : leftFoot[0].slice(1),
      moving ? driveStep(1,walk,x,z,runStyle) : null, moving, .071*air)
    // A lunge can take Louise off the platform. Meet the moving fall
    // pose at recovery, before the engine returns control to the player.
    if(attack && ownCast && drop && player.modeUntil-state.now<148 && fallsThroughRecovery(state)){
      const cast=capture()
      pose(airTime,null,0,'fall')
      blendPose(cast,ease(0,148,player.modeUntil-state.now),0)
    }
  }
  pose()
  return {
    root, hand, leftHand,
    collarPosition:(side,out)=>root.localToWorld(lapel(chest,side,out)),
    // Reconstruct the target of an interrupted reach for Jacton's
    // recoil, even when seeking straight past the impact.
    sampleCastCollars(before,seed,negative,positive){
      const current=capture()
      const p=before.player,t=p.mode==='ready'?-1:before.now-p.modeSince
      pose(t,null,0,p.mode,before,null,t,0,seed)
      const yaw=rotate(0,180-p.yaw/degrees)
      lapel(chest,-1,negative).applyQuaternion(yaw).add(p)
      lapel(chest,1,positive).applyQuaternion(yaw).add(p)
      rig.skeleton.bones.forEach((bone,i)=>{
        bone.position.copy(current.bones[i][0])
        bone.quaternion.copy(current.bones[i][1])
      })
      left.bootYaw=current.yaw[0]
      right.bootYaw=current.yaw[1]
    },
    pose(ms,walk,amount,action,state,...rest){
      const fall=pose(ms,walk,amount,action,state,...rest)
      // Apply the wall alignment once, including launches and lethal
      // follow-ups interpolated from a partially recovered down pose.
      if(fall && (state?.mementoDrill || state?.publicDuel || state?.paradoxDownUntil!=null || state?.player?.launchEndsDown))orientFall(rig,state.player,fall)
      return fall
    },
  }
}
