import * as T from "three"
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js"

// Pattern measurements are millimetres. Front is +Z and his left is +X.
const { sin, cos, abs, PI, exp } = Math
const tau = 2 * PI
const mix = (a, b, t) => a + (b - a) * t
const sat = t => Math.min(1, Math.max(0, t))
const bell = t => exp(-t * t)
const signPow = (x, p) => Math.sign(x) * abs(x) ** p
const vec = (x, y, z) => new T.Vector3(x, y, z)
const sample = (fn, n) => Array.from({ length: n + 1 }, (_, i) => fn(i / n))

// Hermite sections [height, x, z, horizontal radius, depth, ...].
function cut(keys, y) {
  let i = 1
  while (i < keys.length - 1 && keys[i][0] < y) i++
  const a = keys[i - 1], b = keys[i]
  const p = keys[Math.max(0, i - 2)], q = keys[Math.min(keys.length - 1, i + 1)]
  const dy = b[0] - a[0], t = sat((y - a[0]) / dy)
  return a.map((x, j) => {
    const m = (b[j] - p[j]) * dy / (b[0] - p[0])
    const n = (q[j] - x) * dy / (q[0] - a[0])
    return mix(x, b[j], t * t * (3 - 2 * t)) + t * (1 - t) * mix(m, -n, t)
  })
}

// Tension folds taper around a limb. Each ridge has a shallower adjacent trough.
function fold(creases, y, a) {
  let d = 0
  for (const [h, heading, skew, width, amplitude] of creases) {
    const phase = a - heading
    const t = (y - h - skew * sin(phase) - 3 * sin(3 * phase)) / width
    d += amplitude * (bell(t) - .64 * bell(t * .83 + 1.2)) * (.5 + .5 * cos(phase)) ** 2
  }
  return d
}

function section(keys, modifier = () => 0, power = 1) {
  return (a, y, extra = 0) => {
    const [, x, z, rx, rz] = cut(keys, y)
    const delta = modifier(a, y) + extra
    return vec(x + (rx + delta) * signPow(sin(a), power), y, z + (rz + delta) * signPow(cos(a), power))
  }
}

// Gallery pattern. The wide upper back rolls into the armhole, with a
// fuller breast and a longer line from the closed waist to the split.
const fittedCoat = [
  [628,-2,-2,232,177], [742,-7,-2,224,168], [876,-11,-7,206,152],
  [982,-17,-7,182,142], [1078,-18,-1,160,120], [1154,-14,3,145,110],
  [1237,-4,2,162,122], [1322,3,3,186,141], [1385,6,-3,203,148],
  [1442,5,-9,212,127], [1481,4,-10,207,100], [1510,2,-8,165,87],
  [1532,0,-5,109,81], [1543,0,0,88,74],
]

// Localised creases taper in both width and depth. Each has a broad
// highlighted roll and a narrow recessed edge on the compressed side.
function tension(rows, a, y) {
  let d = 0
  for (const [centre, heading, span, slope, width, depth] of rows) {
    const phase = a - heading
    const envelope = bell(2 * sin(phase / 2) / span)
    const t = (y - centre - slope * sin(phase)) / (width * (.68 + .32 * envelope))
    d += depth * envelope * (bell(.72*t) - .93*bell(1.08*(t + 1.13)))
  }
  return d
}

const buttonFolds = [
  [1198,.57,.71,43,16,8], [1218,1.34,.5,-37,12,11],
  [1156,1.08,.67,-18,12,7], [1271,.92,.62,99,20,6],
  [1206,-1.01,.66,-55,15,10], [1180,-1.55,.65,14,12,7],
  [1234,-1.62,.67,71,13,9], [1277,-1.06,.62,-94,21,6],
  [1178,2.65,.71,-46,13,9], [1218,-2.38,.79,52,16,9],
  [1319,2.28,.52,-130,23,6], [1288,-2.34,.57,103,22,6],
]
function coatDrape(a, y) {
  const theta = Math.atan2(sin(a),cos(a)), side = abs(theta)
  // Shape the fabric over the pectorals and shoulder blades.
  const upper = (5*bell((side-.37)/.26) + 7*bell((side-2.64)/.32))*bell((y-1360)/67)
  // Folds hang from the pockets and back darts. Let the left side
  // swing forwards over the advanced thigh, the right side behind it.
  const drop = sat((1100-y)/350)
  const pleat = (at, w) => bell((side-at)/w)-.78*bell((side-at-.135)/(w*.73))
  const skirt = 17*sin(2*a) + 12*bell((theta-.81)/.49) + 6*pleat(.53+.17*drop,.13)
    + 11*pleat(1.32-.21*drop,.18) + 13*pleat(2.39+.19*drop,.16)
    - 6*bell((side-PI)/.36)
  return upper + tension(buttonFolds,a,y) + drop*skirt
}

const elbowFolds = [
  [1015,.86,.74,18,10,4], [1089,.61,.64,-62,12,7],
  [1156,.38,1.02,24,10,9], [1125,1.33,.77,-32,12,8],
  [1169,1.61,.76,-21,12,7], [1192,.11,1.11,-13,9,10],
  [1213,.87,.79,34,12,9], [1254,1.63,.73,-68,14,7],
  [1317,.61,.78,-80,18,6], [1376,1.03,.58,107,18,5],
  [1109,2.67,.76,61,12,6], [1193,2.84,.97,9,15,8],
  [1249,-2.81,.87,-51,17,8], [1304,2.58,.64,64,15,7],
]
function fittedSleeve(s, arena) {
  const left=s>0, x=left?236:-258, z=left?115:89
  // Use the rig's forearm in its bind pose in the arena. This keeps the
  // sleeve centred on the elbow pivot and on both rigid wrist sockets.
  const lower = arena ? [
    [938,s*287,left?72:55,40,40], [986,s*284,left?50:40,44,45],
    [1084,s*274,left?8:0,54,55], [1178,s*263,-32,59,63], [1266,238*s+3,-25,59,66],
  ] : [
    [938,x,z,40,40], [983,x-s,z-14,44,45],
    [1061,237*s-12,z-43,53,55], [1137,233*s-10,z-90,58,60],
    [1189,232*s-8,left?-9:-27,59,63], [1266,220*s-3,-22,59,66],
  ]
  return section([
    ...lower,
    [1360,209*s+6,-11,67,79], [1425,204*s+5,-9,67,75],
    [1462,201*s+4,-11,59,61], [1486,185*s+4,-11,45,42],
    [1499,169*s+3,-11,22,21], [1504,161*s+3,-11,7,7],
  ], (a,y) => tension(elbowFolds,s*a+.18*s,y+s*(8+10*sin(a*s))) +
    2.7*bell((y-1078)/128)*sin(6*a+.028*s*y), .96)
}

const trouserFolds = [
  [251,-.18,.93,-21,11,8], [284,1.23,.78,27,14,9],
  [344,-.82,.62,-80,20,5], [515,.77,.89,41,16,7],
  [538,-2.58,1.02,21,11,10], [565,2.48,.88,-35,13,9],
  [611,-.97,.76,-69,17,6],
]

// Tileable low-frequency fading, yarn and hide grain, shared across the outfit.
function swatch(woven) {
  let seed = 539
  const rand = () => ((seed = Math.imul(seed, 16807) >>> 0) / 4294967296 - .5)
  const field = Float32Array.from({ length: 1024 }, rand)
  const noise = (x, y, n) => {
    const u = x * n / 256, v = y * n / 256
    const pick = (a, b) => field[(Math.floor(a) % n) + 32 * (Math.floor(b) % n)]
    return mix(mix(pick(u, v), pick(u + 1, v), u % 1), mix(pick(u, v + 1), pick(u + 1, v + 1), u % 1), v % 1)
  }
  const data = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < 256 * 256; i++) {
    const x = i & 255, y = i >> 8
    const yarn = (x + (x & 8 ? y : -y)) & 3
    const fade = noise(x, y, 8) + noise(x, y, 32)
    const grey = 183 + 52 * fade + 55 * rand() + (woven ? (yarn - 1.5) * 13 : 0)
    data.set([Math.min(255, grey + 10 * fade), Math.min(255, grey), Math.min(255, grey - 9 * fade), 255], 4 * i)
  }
  const map = new T.DataTexture(data, 256, 256)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export function buildJactonBody(bindPiece, {grip=false,tailored=false}={}) {
  const arena = tailored && grip
  const root = new T.Group()
  const group = (p, origin = vec(0, 0, 0)) => {
    const g = new T.Group()
    p.add(g)
    g.position.copy(origin)
    return g
  }
  const twill = swatch(true), hide = swatch(false)
  const mat = (name, color, roughness = .68, metalness = 0, map = null) =>
    new T.MeshStandardMaterial({ name, color, roughness, metalness, map, bumpMap: map, bumpScale: .0007, side: T.DoubleSide })
  const coat = mat("Fir twill", 0x343936, .8, 0, twill)
  const faced = mat("Waxed twill", 0x414440, .69, 0, twill)
  const lining = mat("Oxblood sateen", 0x722e36, .59, 0, twill)
  const knit = mat("Coal knit", 0x302f36, .88, 0, twill)
  const legs = mat("Slate drill", 0x35363d, .87, 0, twill)
  const black = mat("Burnished charcoal", 0x302d30, .53, 0, hide)
  const leather = mat("Cordovan", 0x573d37, .49, 0, hide)
  const welt = mat("Dark piping", 0x1e2222)
  const stitch = mat("Flax", 0x877260)
  const ivory = mat("Repair tape", 0xc4b599, .88, 0, twill)
  const brass = mat("Aged brass", 0xa57a4b, .39, .54)
  const gold = mat("Polished edge", 0xd5b589, .32, .59)
  const sole = mat("Carbon rubber", 0x201e23, .83)
  let region = 'body'
  const mesh = (parent, geo, material) => {
    const m = new T.Mesh(geo, material)
    if (bindPiece) m.userData.region = region
    parent.add(m)
    return m
  }
  function sheet(p, material, fn, width, height, closed = false, flip = false) {
    const pos = [], uv = [], tris = []
    const stride = width + 1
    let v = 0, previous
    for (let j = 0; j <= height; j++) {
      const row = sample(t => fn(t, j / height), width)
      if (previous) v += previous.distanceTo(row[0])
      previous = row[0]
      let u = 0
      for (let i = 0; i <= width; i++) {
        const k = j * stride + i
        if (i) u += row[i].distanceTo(row[i - 1])
        pos.push(...row[i].toArray())
        uv.push(u / 175, v / 175)
        if (j && i) {
          const a = k - stride - 1, b = k - stride, c = k - 1
          if (flip) tris.push(a, c, b, b, c, k)
          else tris.push(a, b, c, b, k, c)
        }
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3))
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2))
    g.setIndex(tris)
    g.computeVertexNormals()
    if (closed) {
      const n = g.attributes.normal
      for (let j = 0; j <= height; j++) {
        const i = j * stride
        const avg = vec().fromBufferAttribute(n, i).add(vec().fromBufferAttribute(n, i + width)).normalize()
        n.setXYZ(i, ...avg.toArray())
        n.setXYZ(i + width, ...avg.toArray())
      }
    }
    mesh(p, g, material)
  }
  const wrap = (p, material, fn, lo, hi, cols, rows) =>
    sheet(p, material, (u, v) => fn(u * tau, mix(lo, hi, v)), cols, rows, true)
  function underside(p, material, ring, count, flip = false) {
    const pos = [], uv = [], triangles = []
    for (let i = 0; i < count; i++) {
      const point = ring(i / count)
      pos.push(...point.toArray())
      uv.push(point.x / 175, point.z / 175)
    }
    // Stitch the two halves of the perimeter together, including an odd last point.
    for (let i = 1; i <= count - 2; i++) {
      const a = i >> 1, b = count - a - 1
      const indices = i % 2 ? [a, b, a + 1] : [a, b + 1, b]
      triangles.push(...(flip ? indices.reverse() : indices))
    }
    const g = new T.BufferGeometry()
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3))
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2))
    g.setIndex(triangles)
    g.computeVertexNormals()
    mesh(p, g, material)
  }
  function cord(p, material, points, radius, steps = points.length - 1, sides = 5) {
    // The millimetre-wide stitches need only a triangular cross section
    // at gameplay distances. Keep more samples along articulated seams.
    if (arena) {
      sides = radius < 2 ? 3 : 4
      steps = Math.ceil(steps * .65)
    }
    mesh(p, new T.TubeGeometry(new T.CatmullRomCurve3(points), steps, radius, sides), material)
  }
  const seam = (p, material, fn, radius = 1, steps = 18) =>
    cord(p, material, sample(fn, steps), radius, steps, radius > 1 ? 5 : 4)
  function border(p, material, fn, r, cols, rows) {
    for (const s of [0, 1]) {
      seam(p, material, u => fn(u, s), r, cols)
      seam(p, material, v => fn(s, v), r, rows)
    }
  }
  function disk(p, material, x, y, z, r, depth, segments = 16) {
    if (arena) segments = r > 6 ? 10 : 6
    const m = mesh(p, new T.CylinderGeometry(.91 * r, r, depth, segments), material)
    m.rotation.x = PI / 2
    m.position.set(x, y, z)
  }
  function plate(p, material, x, y, z, w, h, d, chamfer = 2) {
    // Chamfered castings and glass with recessed, bevelled rims.
    const base = new T.Shape()
    for (let i = 0; i < 4; i++) {
      const sx = [1, -1, -1, 1][i], sy = i < 2 ? 1 : -1
      const px = x + sx * w / 2, py = y + sy * h / 2
      base[i ? "lineTo" : "moveTo"](px - sx * (i % 2 ? chamfer : 0), py - sy * (i % 2 ? 0 : chamfer))
      base.lineTo(px - sx * (i % 2 ? 0 : chamfer), py - sy * (i % 2 ? chamfer : 0))
    }
    const bevel = Math.min(.8, chamfer / 2)
    const g = new T.ExtrudeGeometry(base, { depth: d, bevelSegments: 1, bevelSize: bevel, bevelThickness: bevel })
    g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
    mesh(p, g, material).position.z = z
  }
  function mount(p, fn, a, y, offset = 1) {
    const g = group(p, fn(a, y, offset))
    const x = fn(a + .015, y).sub(fn(a - .015, y)).normalize()
    const z = x.clone().cross(fn(a, y + 2).sub(fn(a, y - 2))).normalize()
    g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, z.clone().cross(x), z))
    return g
  }
  function snap(p, r) {
    disk(p, welt, 0, 0, 0, 1.17 * r, 3)
    disk(p, gold, 0, 0, 2, r, 2)
    disk(p, brass, 0, 0, 3.3, .84 * r, 1.8)
    if (r > 7) plate(p, gold, 0, 0, 4.15, 7, 1.2, .25, .35)
  }

  const waist = [
    [1140, .92, 26, 13, 8], [1186, 1.35, -42, 12, 14], [1224, .93, 64, 19, 10],
    [1173, -1.2, -15, 10, 9], [1206, -1.1, 42, 14, 13], [1246, -1.38, -57, 15, 10],
    [1192, 2.57, 26, 11, 8], [1271, -2.6, -58, 23, 7], [1288, .62, 134, 24, 7],
  ]
  const body = tailored ? section(fittedCoat,coatDrape,.91) : section([
    [650, -4, -12, 244, 213], [802, -12, -1, 222, 171], [952, -17, -14, 196, 145],
    [1040, -19, -14, 178, 130], [1150, -11, 0, 152, 107], [1240, -4, 1, 168, 119],
    [1358, 3, 1, 198, 141], [1426, 6, -9, 217, 137], [1489, 6, -13, 219, 101],
    [1510, 4, -7, 187, 89], [1532, 0, -5, 123, 81], [1543, 0, 0, 88, 74],
  ], (a, y) => fold(waist, y, a)
    + bell((y - 873) / 186) * (4 * sin(a * 10 + y * .009) + 3 * sin(a * 7 - y * .012))
    + sat((1020 - y) / 280) * 20 * sin(2 * a), .91)
  const chest = (a, y, extra = 0) => {
    const point = body(a, y, extra)
    point.y += .061 * point.x * sat((y - 1150) / 295)
    if(tailored)point.y += 22*sat((y-1440)/95)*bell((abs(point.x)-68)/80)
    return point
  }
  const roll = section([
    [1405, 0, 0, 124, 109], [1497, 0, 0, 86, 82], [1528, 0, 0, 78, 71],
    [1557, 0, 0, 74, 72], [1577, 0, 0, 77, 73], [1584, 0, 0, 68, 68],
  ], (a, y) => 1.3 * cos(a * (arena?25:50) + .3 * sin(.085 * y)) + 2.2 * bell((y - 1518 + 9 * sin(a)) / 6))
  wrap(root, knit, roll, 1405, 1584, arena?100:200, arena?10:20)
  sheet(root, knit, (u, v) => roll(u * tau, 1584, -17 * v), 100, 1, true)
  for (const s of [-1, 1]) {
    if (arena) region = s > 0 ? 'coatL' : 'coatR'
    // V-neck to split hem. The longer left skirt sits beneath the wrap front.
    const bottom = tailored
      ? u => (s > 0 ? 647 + 90*u : 746 - 12*u) - 10*sin(PI*u) + 5*sin(3*PI*u)
      : u => (s > 0 ? 666 + 102 * u : 742 + 26 * u) + 15 * sin(PI * u)
    const shell = (u, v, lift = 0) => {
      const y = mix(bottom(u), 1543, v)
      const neck = sat((y - 1445) / 98)
      const front = (s < 0 ? .98 : .84) * neck ** 1.65 + (s < 0 ? .23 : .41) * sat((1149 - y) / 300)
      return chest(s * mix(front, PI - .062 * sat(((arena?1020:930) - y) / 172), u), y, lift)
    }
    sheet(root, coat, shell, arena?29:tailored?52:40, arena?62:tailored?132:90, false, s < 0)
    sheet(root, lining, (u, v) => shell(u, 1, -17 * v), 40, 1, false, s < 0)
    // Match the outside panel's sampling so the lining stays on the
    // inside when the leg flexes, including the curves around the hip.
    sheet(root, lining, (u, v) => shell(u, v * (arena?23/62:.43), -4.6), arena?29:tailored?52:33, arena?23:22, false, s > 0)
    for (const u of [0, 1]) {
      const top = tailored && !u ? (1436-bottom(u))/(1543-bottom(u)) : 1
      seam(root, welt, v => shell(u, v*top, -1), 2.7, 67)
    }
    seam(root, welt, u => shell(u, 0, -2), 3.2, 38)
    seam(root, stitch, u => shell(u, .009, .6), .7, 34)
    seam(root, stitch, v => shell(.009, v * .51, .6), .65, 31)
    if (s > 0) {
      const gusset = (u, v) => {
        const t = .014 + .338 * v
        return shell(0, t, -3).add(vec(-56 * u * sin(PI * .67 * v), 4 * u, -26 * u + 4 * sin(PI * u)))
      }
      sheet(root, lining, gusset, 8, 20, false, true)
      seam(root, leather, v => gusset(1, v), 1.35, 19)
    }
    seam(root, welt, v => shell(.74 - .04 * v, .91 * v), 1.5, 59)
    seam(root, welt, v => chest(s * (.69 + .41 * v), mix(1122, 1442, v), .8), 1.5, 44)

    const stand = (u, v, offset = 0) => {
      const a = s * mix(.15 + (s > 0 ? .37 : .7) * v, PI, u)
      const flare = bell(u / .184)
      const radius = 92 + 17 * v + (14 + (s > 0 ? 19 : 37) * v) * flare + 2 * sin(v * 5 + a * 3) + offset
      const lo = 1524 - 79 * flare
      const hi = 1642 - (s > 0 ? 45 : 66) * flare - 12 * cos(a)
      if (tailored) {
        // The corners turn far enough that a radial offset would push
        // the lining through the facing. Use the local cloth normal.
        if (offset) {
          const x = stand(u+.002,v).sub(stand(u-.002,v))
          const y = stand(u,v+.002).sub(stand(u,v-.002))
          return stand(u,v).addScaledVector(x.cross(y).normalize(),s*offset)
        }
        const base = vec(93*sin(s*PI*u),1536-104*flare,(81+47*flare)*cos(PI*u)-4)
        const tipAngle = s*mix(s>0?.52:.85,PI,u)
        const top = 106 + (s>0?27:47)*flare
        return base.lerp(vec(top*sin(tipAngle),hi,top*.94*cos(tipAngle)-4),v)
          .add(vec(sin(a),0,cos(a)).multiplyScalar(-5*sin(v*PI)))
      }
      return vec(radius * sin(a), mix(lo, hi, v), radius * (.93 + .02 * v) * cos(a) - 4)
    }
    sheet(root, faced, stand, 24, arena?5:13, false, s < 0)
    sheet(root, lining, (u, v) => stand(u, v, -5), 24, arena?5:11, false, s > 0)
    seam(root, black, u => stand(u, 1, -2), 3.3, 24)
    seam(root, black, v => stand(0, v, -2), 3, 12)
    seam(root, stitch, u => stand(u, .95, .4), .75, 24)
    seam(root, stitch, v => stand(.018, v, .4), .65, 12)
    seam(root, welt, v => stand(.3, v), 1.4, 8)
  }
  const lapel = (u, v, extra = 0) => {
    const floor = tailored ? 879 - 186 * u ** 1.17 : 841 - 122 * u ** 1.4
    const ceiling = 1416 + 110 * u - 17 * u * u
    const y = mix(floor, ceiling, v)
    const a = mix(-.391 + .458 * sat((1147 - y) / 309), 1.31, u)
    return chest(a, y, 6.5 - 7 * u ** 6 + extra)
  }
  sheet(root, faced, lapel, arena?21:tailored?36:29, arena?53:tailored?118:78)
  seam(root, welt, v => lapel(0, v), 2.5, 65)
  seam(root, stitch, v => lapel(.018, v, .65), .73, 65)
  for (const v of [0, 1]) {
    seam(root, welt, u => lapel(u, v), 2.25, 28)
    seam(root, stitch, u => lapel(u, v ? .991 : .009, .6), .68, 28)
  }
  // Curved storm flap and its lower edge across the left breast.
  for (const [start, span] of [[1292, 179], [1169, 220]]) {
    seam(root, welt, t => chest(mix(-.38, 1.12, t), start + span * Math.sqrt(t), 7 - t ** 4), 1.75, 33)
    seam(root, stitch, t => chest(mix(-.38, 1.12, t), start + 3 + span * Math.sqrt(t), 7.4 - t ** 4), .52, 33)
  }
  for (const y of [1166, 1280, 1393]) {
    const button = mount(root, chest, -.253, y, 9)
    plate(button, welt, 8, 0, -1, 25, 3, 1, 1)
    snap(button, 9.4)
  }
  for (const s of [-1, 1]) {
    if (arena) region = s > 0 ? 'coatL' : 'coatR'
    const pocket = (u, v, lift = 0) => chest(s * (.54 + .85 * u + .025 * v),
      919 + 201 * v - u * (53 - 47 * v), (s > 0 ? 11 : 5) + lift + 3 * sin(PI * v) * sin(PI * u))
    sheet(root, coat, pocket, 14, 22, false, s < 0)
    border(root, welt, pocket, 1.7, 12, 19)
    const flap = (u, v) => pocket(.035 + .923 * u, .577 + .25 * v + .022 * abs(2 * u - 1) ** 6, 8 - 5 * v)
    sheet(root, faced, flap, 14, 8, false, s < 0)
    border(root, welt, flap, 2.15, 13, 4)
    seam(root, stitch, u => flap(u, .09), .85, 15)
    seam(root, stitch, v => pocket(.04, v * .56, .55), .65, 12)
  }
  // Back yoke, darn and buttoned half belt.
  const yoke = (u, v, lift = 0) => chest(PI + (u - .5) * 2.58,
    mix(1349 + 50 * abs(u - .5), 1517, v), 5.2 - 2 * v + lift)
  sheet(root, faced, yoke, 32, 17)
  seam(root, black, u => yoke(u, 0), 2, 32)
  const darn = (u, v) => yoke(.09 + .51 * u, .31 + .124 * v + .015 * sin(u * 8), 1.4)
  sheet(root, ivory, darn, 22, 2)
  for (let i = 0; i < 8; i++) {
    const t = .09 + .05 * i
    seam(root, stitch, v => darn(t + .022 * v, v * 1.35 - .18), 1, 2)
  }
  const belt = (u, v) => chest(PI + (u - .5) * 1.51, 1122 + 38 * v + 5 * abs(u - .5), 5.3)
  sheet(root, faced, belt, 26, 7)
  border(root, black, belt, 2, 18, 4)
  for (const s of [-1, 1]) snap(mount(root, chest, PI + .617 * s, 1141, 6.5), 8)

  // Vertical harness keeps the same physical width over the sloped shoulder.
  const harness = (u, t) => {
    const target = 149 + 13 * sin(PI * t) + (u - .5) * 25
    const angle = .915 + (PI - 1.83) * t
    let hi = 1541, lo = 1460
    for (let k = 0; k < 10; k++) {
      const y = (lo + hi) * .5
      if (body(angle, y).x > target) lo = y
      else hi = y
    }
    const y = mix(.5 * (lo + hi), t < .5 ? 1400 : 1382, bell(Math.min(t, 1 - t) / .125))
    const point = chest(angle, y)
    // At the ends the cloth is almost vertical. Project along the breast.
    if (abs(t - .5) > .105) {
      const r = body(PI / 2, y).x - body(0, y).x
      const a = Math.asin(sat((target - body(0, y).x) / r) ** (1 / .91))
      point.lerp(chest(t < .5 ? a : PI - a, y), sat((abs(t - .5) - .105) / .06))
    }
    point.y += tailored ? 3.2+1.7*bell((t-.5)/.07) : 5
    point.z += (t < .5 ? (tailored?10:14) : 9) * cos(PI * t)
    return point
  }
  sheet(root, leather, harness, 5, 42)
  for (const u of [0, 1]) {
    seam(root, black, t => harness(u, t), 1.75, 42)
    seam(root, stitch, t => harness(.09 + u * .82, t), .7, 42)
  }
  const buckle = (u, v) => harness(-.12 + 1.24 * u, .099 + .026 * v).add(vec(1.1, 1.1, 1.5))
  border(root, gold, buckle, 1.7, 3, 4)
  seam(root, brass, v => buckle(.5, .62 * v), 1.4, 3)
  snap(mount(root, chest, 2.455, 1402, 10), 6.5)
  const anchor = (u, v) => harness(.1 + .8 * u, .045 * v).add(vec(0, -12 * (1 - v), 1.3))
  border(root, gold, anchor, 1.4, 4, 4)
  const tape = (u, v) => chest(1.35 + .265 * u, mix(1503, 1533, v), 1.3).add(vec(0, 1.7, 0))
  sheet(root, ivory, tape, 8, 16)
  border(root, stitch, tape, .85, 4, 11)
  const box = mount(root, chest, .501, 1383, 7)
  box.rotateZ(-.027)
  plate(box, black, 0, 0, -4, 101, 40, 11, 5)
  plate(box, gold, 0, 0, 5, 96, 37, 4)
  plate(box, brass, 0, 0, 9, 94, 35, 4)
  // Frosted lenses keep the studio reflection from looking like a lit signal.
  const unlit = mat("Amber bottle glass", 0x412214, .71, .08)
  const lit = mat("Middle signal", 0xeb7d12, .58, .02)
  lit.emissive.setHex(0xff7904)
  lit.emissiveIntensity = 1.25
  const filament = mat("Incandescent light", 0xffdf7a)
  filament.emissive.setHex(0xffb219)
  filament.emissiveIntensity = 2.5
  for (const x of [-28, 0, 28]) {
    plate(box, gold, x, 0, 13, 25, 25, 1, 2.4)
    plate(box, welt, x, 0, 14, 23, 23, .9, 2.6)
    plate(box, x ? unlit : lit, x, 0, 15, 18, 18, 1.1, 3)
    disk(box, x ? brass : filament, x, 0, 17.1, x ? 2.25 : 5.2, .5)
  }
  for (const x of [-43, 43]) for (const y of [-13, 13]) {
    disk(box, gold, x, y, 14, 2, 1.3, 10)
    cord(box, welt, [vec(x - 1, y - .6, 14.6), vec(x + 1, y + .6, 14.6)], .33, 1)
  }

  function sleeve(s) {
    const p = group(root, vec(0, s * 12, s * 4))
    const shift = s > 0 ? 24 : 0
    const creases = [
      [1074, 1.28, -45, 14, 8], [1121, -.41, 27, 12, 9], [1155, .72, -31, 11, 13],
      [1192, .32, 12, 10, 14], [1222, -.27, -25, 12, 12], [1251, .84, 61, 18, 9],
      [1291, -.27, -82, 17, 10], [1394, 1.01, 73, 23, 6],
      [1111, 2.35, -22, 11, 7], [1164, 3, 34, 17, 10], [1217, 3, 26, 11, 9],
      [1271, 2.22, -28, 17, 7], [1313, 2, -49, 13, 6],
    ]
    const arm = tailored ? fittedSleeve(s,arena) : section([
      [938, s * 287, 51 + shift, 40, 39], [979, s * 285, 38 + shift, 45, 46],
      [1096, s * 274, -3 + shift, 54, 55], [1178, s * 263, -32, 58, 62],
      [1264, s * 239 + 3, -27, 61, 68], [1370, s * 216 + 5, -14, 69, 80],
      [1449, s * 206 + 5, -14, 62, 74], [1485, s * 195 + 5, -11, 49, 53],
      [1503, s * 182 + 4, -10, 22, 23], [1504, s * 178, -10, 8, 9],
    ], (a, y) => fold(creases, y + s * 6, a * s + .28 * s) + 1.9 * sin(5 * a - y * .03))
    wrap(p, coat, arm, 938, 1504, arena?22:tailored?42:36, arena?62:tailored?118:92)
    wrap(p, faced, (a, y) => arm(a, y, 1.7), 938, 965, 30, 3)
    for (const a of [.79, 2.8])
      seam(p, welt, t => arm(s * (a - .29 * t), mix(945, 1443, t), .5), 1.05, 78)
    const shoulder = t => arm(s * (-.33 + 3.76 * t), 1354 + 136 * sin(t * PI), .8)
    seam(p, welt, shoulder, 1.9, 32)
    for (const y of [941, 962]) seam(p, black, t => arm(t * tau, y, 1.5), 1.55, 27)
    const band = (u, v, lift = 0) => arm(tau * u, 969 + 35 * v + 12 * cos(tau * u), 4.4 + lift)
    sheet(p, faced, band, 30, 5, true)
    for (const v of [0, 1]) seam(p, welt, u => band(u, v), 1.6, 30)
    for (const a of [.53, 2.51]) {
      const loop = (u, v) => band(s * (a + .28 * u) / tau, -.11 + v * 1.22, 2.5)
      sheet(p, leather, loop, 4, 4, false, s < 0)
      border(p, welt, loop, 1, 2, 4)
    }
    snap(mount(p, arm, s * 1.23, 988, 6), 7.6)
    // The arena attaches a rigid closed glove at this cuff. Leave the
    // gallery's original open hand and the free left hand unchanged.
    if (arena || (s < 0 && grip)) underside(p, black, u => arm(u * tau, 938, 1.7), 30)
    if (s < 0 && grip) return
    const hand = group(p, vec(s * 287, 946, 52 + shift))
    hand.rotation.order = "ZXY"
    hand.rotation.set(-.18, s * .77, -.061 * s)
    if(tailored && !arena){
      hand.position.copy(arm(0,946)).lerp(arm(PI,946),.5)
      hand.rotation.set(-.25-.051*s, s*1.07, -.014*s)
    }
    if (grip) region = 'gloveL'
    glove(hand, s)
  }

  function glove(p, s) {
    const palm = section([
      [-114, 0, -8, 30, 4], [-98, 0, -2, 45, 19], [-76, 0, 0, 46, 25],
      [-48, -4 * s, 0, 40, 26], [-23, 0, 0, 34, 27], [24, 0, 0, 35, 29],
    ], (a, y) => 2.3 * sin(y * .5 + sin(a * 2)) * bell((y + 24) / 21), .85)
    wrap(p, black, palm, -114, 24, 22, 28)
    underside(p, black, u => palm(u * tau, -114), 22)
    const panel = (u, v) => palm(mix(-.94, .98, u), mix(-83 + 9 * cos(2 * PI * u), -35, v), 1.25)
    sheet(p, black, panel, 14, 8)
    border(p, welt, panel, 1, 11, 7)
    for (const a of [-.36, 0, .36])
      seam(p, leather, t => palm(a, -73 + 30 * t, 1.65), 1, 6)

    // Curled phalanges follow the changing tangent, keeping fingertips round.
    function digit(path, r) {
      const curve = new T.CatmullRomCurve3(path.map(([x, y, z]) => vec(x * s, y, z)))
      const point = (a, t, lift = 0) => {
        const axis = curve.getTangent(t)
        const f = axis.clone().cross(vec(1, 0, 0)).normalize()
        const b = f.clone().cross(axis).normalize()
        const radius = r * (1.1 - .31 * t + .067 * cos(6 * PI * t)) * Math.sqrt(1 - .995 * sat(8 * t - 7) ** 2) + lift
        return curve.getPoint(t).addScaledVector(f, radius * cos(a)).addScaledVector(b, -radius * sin(a))
      }
      wrap(p, black, point, 0, 1, 11, 20)
      underside(p, black, u => point(u * tau, 1), 11, true)
      for (const t of [.36, .65])
        seam(p, welt, u => point((u - .5) * PI, t, .2), .9, 7)
      seam(p, leather, t => point(1.48 * s, t * .92, .1), .66, 10)
    }
    for (let i = 0; i < 4; i++) {
      const x = [-31, -8, 14, 34][i]
      const y = [-88, -91, -89, -85][i]
      const L = [89, 99, 92, 74][i]
      const curl = tailored && !arena ? .57+.114*i-.10*s : .74 + .083 * i - .23 * s
      digit([[x, y, 5], [x * 1.1, y - .42 * L, 2],
        [x * 1.13 - 3, y - (.83 - .13 * curl) * L, -L * .19 * curl],
        [x * 1.12 - 7, y - (1.09 - .28 * curl) * L, -L * .47 * curl]], [11, 11, 10, 9][i])
    }
    digit([[-26, -55, -6], [-48, -77, -13], [-60, -101, -22], [-65, -126, -31]], 14)
  }

  function trouser(s) {
    const x = s > 0 ? 189 : -157, z = s > 0 ? 68 : -47
    const knee = s > 0 ? 87 : -4
    const creases = [
      [228, -.4, -6, 8, 9], [252, .48, 18, 10, 13], [269, -2.67, -12, 11, 14],
      [303, -.22, -36, 12, 13], [351, 1.14, 47, 17, 8], [400, 2.1, 91, 17, 6],
      [469, -1.28, -52, 16, 12], [500, 1.35, 38, 13, 14], [528, -.32, -22, 12, 12],
      [554, 2.88, 25, 11, 11], [578, -2.54, 20, 12, 10], [588, .7, 42, 12, 9],
      [640, .28, -78, 19, 7], [722, -.57, 47, 19, 8], [819, -.26, 19, 13, 6],
    ]
    const leg = section([
      [193, x, z, 39, 39], [232, x, z, 54, 50], [294, x - 3 * s, z - 6, 59, 60],
      [391, mix(x, s * 137, .47), mix(z, knee, .41) - 16, 67, 69],
      [539, s * 137, knee, 66, 68], [619, s * 132, knee - 3, 68, 75],
      [730, s * 118 - 3, knee * .63, 82, 92],
      [861, s * 98 - 11, knee*.27-(tailored&&s<0?11:0), 91, tailored?99:105],
      [962, s * 80 - 13, -11, 85, tailored?99:107], [1077, s * 62 - 13, -6, 75, 84],
    ], (a, y) => {
      const ripples = fold(creases, y + s * 9, a * s - .32 * s)
        + 1.9 * sin(7 * a + .027 * y) + 1.1 * sin(5 * a - .043 * y)
      if (!tailored) return ripples
      // Extra cloth pools over the boot, falling diagonally from the
      // knee of the forward leg rather than forming matching rings.
      const bend = s*.27 + .19*bell((y-541)/96)
      return .61*ripples + tension(trouserFolds,s*a+bend,y+s*(11+16*sin(a*s))) +
        4*bell((y-273)/48) + 3*sin(5*a+.01*y)*bell((y-408)/118)
    }, .92)
    wrap(root, legs, leg, 193, 1077, arena?20:32, arena?72:111)
    for (const a of [.45, 1.86, -1.64]) {
      seam(root, welt, t => leg(s * a, 225 + t * 637, .3), 1.27, 77)
    }
    seam(root, leather, t => leg(s * .51, 225 + t * 637, .4), 1.15, 76)
    seam(root, black, t => leg(s * (.45 - 2.1 * t), 641 - 18 * sin(PI * t), .7), 1.75, 16)
    const boot = group(root, vec(x, 0, z))
    boot.rotation.y = s > 0 ? .15 : -.53
    workBoot(boot, s)
  }
  function workBoot(p, s) {
    const upper = section([
      [28, 0, 69, 59, 150], [49, 0, 68, 58, 148], [66, 0, 62, 57, 140],
      [75, 0, 54, 56, 130], [87, 0, 33, 54, 106], [104, 0, 13, 50, 80],
      [141, 0, -1, 47, 59], [207, 0, 0, 53, 59], [219, 0, 0, 53, 57],
    ], (a, y) => bell((y - 145) / 35) * sin(y / 5 + 3 * a) * 2.85, .76)
    const last = (a, y, lift = 0) => {
      const point = upper(a, y, lift)
      const front = sat(point.z / 200)
      point.x *= 1 + sat((123 - y) / 59) * (.095 * sin(2 * cos(a)) - .125 * bell((point.z - 36) / 49))
      point.x -= 7 * s * front ** 3
      return point
    }
    const tread = (u, v) => {
      const notch = (1 - sat(3 * v)) * Math.max(0, cos(u * tau * 33)) ** 3
      const point = last(u * tau, 28, 4.5 + 2 * sin(PI * v))
      point.x *= 1 - .115 * notch
      point.y = mix(16 * sat((point.z - 17) / 7) * sat((89 - point.z) / 42) + 4 * sat((point.z - 177) / 39), 33, v)
      return point
    }
    sheet(p, sole, tread, 198, 4, true)
    underside(p, sole, u => tread(u, 0), 198)
    seam(p, black, u => tread(u, .97), 3.6, 54)
    seam(p, leather, u => tread(u, .78), 1.4, 54)
    wrap(p, black, last, 28, 219, arena?24:40, arena?23:43)
    seam(p, black, u => last(u * tau, 216), 3.4, 36)
    seam(p, leather, u => last(PI, 35 + u * 179, 1), 1.2, 34)
    const cap = u => last(2.51 * (u - .5), 32 + 51 * (1 - abs(2 * u - 1) ** 5), .6)
    seam(p, welt, cap, 1.9, 30)
    seam(p, leather, u => cap(u).add(vec(0, -.45, 3.1)), .94, 30)
    seam(p, welt, t => last(PI + (t - .5) * 2.83, 36 + 63 * sin(t * PI), 1), 2, 26)
    const side = (sign, u, t, lift = 0) => last(sign * (.247 + .23 * u + .165 * t),
      85 + 128 * t ** 1.54, 3.1 + lift)
    for (const sign of [-1, 1]) {
      sheet(p, black, (u, v) => side(sign, u, v), 5, 27, false, sign < 0)
      seam(p, leather, t => side(sign, 1, t), 1.2, 28)
      for (let i = 0; i < 8; i++) {
        const t = (i + 1) / 8.33
        const hole = mount(p, last, sign * (.36 + .165 * t), 85 + 128 * t ** 1.54, 3.5)
        disk(hole, brass, 0, 0, 1, 4.05, 1.6, 10)
        disk(hole, welt, 0, 0, 2, 2.72, .9, 10)
        if (i > 0 || sign > 0) {
          const a = side(sign, .50, t, 3.3), b = side(-sign, .50, i ? t - 1 / 8.33 : t, 3.3)
          const mid = last(0, (a.y + b.y) * .5, 6.5 + 2 * sign)
          mid.y += 1.85 - t
          cord(p, leather, [a, mid, b], 2, 8)
        }
      }
    }
  }

  for (const s of [-1, 1]) {
    region = s > 0 ? 'armL' : 'armR'
    sleeve(s)
    region = s > 0 ? 'legL' : 'legR'
    trouser(s)
  }
  // Mark sleeves and trousers before batching so the pose rig can distinguish
  // intersecting layers. In the gallery these remain ordinary static meshes.
  const batches = new Map()
  root.scale.setScalar(.001)
  root.updateMatrixWorld(true)
  root.traverse(part => {
    if (!part.isMesh) return
    if (!batches.has(part.material)) batches.set(part.material, [])
    const geometry = part.geometry.applyMatrix4(part.matrixWorld)
    bindPiece?.(geometry, part.userData.region)
    batches.get(part.material).push(geometry)
  })
  const result = new T.Group()
  result.name = "Jacton / railway uniform"
  for (const [finish, pieces] of batches) {
    const part = mesh(result, mergeGeometries(pieces), finish)
    part.name = finish.name
    part.castShadow = part.receiveShadow = true
    pieces.forEach(g => g.dispose())
  }
  return result
}
