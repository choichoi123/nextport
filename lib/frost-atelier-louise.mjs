import * as THREE from "three"

// Pattern dimensions are in mm. Angle zero is the front, +pi/2 the wearer's left.
const { sin, cos, PI, abs, exp, sign } = Math
const tau = PI * 2
const vector = (x, y, z) => new THREE.Vector3(x, y, z)
const mix = (a, b, t) => a + (b - a) * t
const clamp = t => Math.max(0, Math.min(1, t))
const ease = t => clamp(t) ** 2 * (3 - 2 * clamp(t))
const round = (n, p) => sign(n) * abs(n) ** p
const bell = x => exp(-x * x)

const coat = 0x454147
const contrast = 0x625e63
const seam = 0x29262c
const edge = 0x82797d
const knit = 0x45616a
const orange = 0xe77035
const glove = 0x504c52
const nickel = 0xe2cdb1

// Interpolate measured cross sections without flattening the curve at each knot.
function sample(rows, y) {
  let i = 1
  while (i < rows.length - 1 && rows[i][0] < y) i++
  const l = rows[Math.max(0, i - 2)], a = rows[i - 1]
  const b = rows[i], r = rows[Math.min(rows.length - 1, i + 1)]
  const h = b[0] - a[0], u = clamp((y - a[0]) / h)
  return a.slice(1).map((p, j) => {
    const k = j + 1
    const m = (b[k] - l[k]) / (b[0] - l[0])
    const n = (r[k] - p) / (r[0] - a[0])
    return mix(p, b[k], ease(u)) + h * u * (1 - u) * (m * (1 - u) - n * u)
  })
}

// Each tension fold has a short, dark valley and a broad raised side.
function drape(a, y, creases) {
  let d = 0
  for (const [height, angle, span, rise, width, depth] of creases) {
    const t = ((a - angle + 5 * PI) % tau - PI) / span
    if (abs(t) >= 1) continue
    const s = (y - height - rise * t) / width
    if (abs(s) > 5) continue
    d += (1 - t * t) * depth * (0.74 * exp(-0.52 * (s - 1.45) ** 2) - exp(-abs(s) * 1.5))
  }
  return d
}

function twill() {
  // Alternating warp and weft with a 2/2 diagonal repeat and variegated yarn.
  const size = 128, data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = (Math.floor(x / 4) + Math.floor(y / 4)) % 4 < 2
      const a = warp ? x : y, b = warp ? y : x
      const rib = (a % 4 === 0 ? -43 : 10) + (warp ? 11 : -11)
      const flecks = 13 * sin(91 * a + 13 * b) + 14 * cos((a * 9 + b) * tau / size)
      const tone = Math.min(255, 222 + rib + flecks + 11 * sin(13 * Math.floor(a / 4)))
      data.set([tone, tone, tone, 255], (x + y * size) * 4)
    }
  }
  const map = new THREE.DataTexture(data, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

function pattern(animated = false) {
  const batches = new Map()
  const palette = new Map()
  function grid(dye, across, rows, at, type = "cloth", closed = false, reverse = false) {
    if (!batches.has(type)) batches.set(type, { points: [], colors: [], faces: [], uv: [] })
    const { points, colors, faces, uv } = batches.get(type)
    const stride = closed ? across : across + 1
    const index = []
    const start = points.length / 3
    function samePoint(p, k) {
      return abs(points[k * 3] * 1000 - p.x) < 1e-5 &&
        abs(points[k * 3 + 1] * 1000 - p.y) < 1e-5 &&
        abs(points[k * 3 + 2] * 1000 - p.z) < 1e-5
    }
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i < stride; i++) {
        const pt = at(i / across, j / rows)
        // Weld the pointed ends of a pattern piece into a triangle fan.
        const left = index[index.length - 1], below = index[index.length - stride]
        if (i && samePoint(pt, left)) {
          index.push(left)
          continue
        }
        if (j && samePoint(pt, below)) {
          index.push(below)
          continue
        }
        index.push(points.length / 3)
        const key = typeof dye === "function" ? dye(i / across, j / rows) : dye
        if (!palette.has(key)) palette.set(key, new THREE.Color(key))
        const c = palette.get(key)
        const grain = type === "cloth" ? 0.043 * sin(13.71 * pt.x + 47 * pt.z + pt.y) : 0
        const light = Math.max(0.52, (pt.tone ?? 1) + grain)
        points.push(pt.x / 1000, pt.y / 1000, pt.z / 1000)
        colors.push(c.r * light, c.g * light, c.b * light)
        if (type === "cloth") uv.push(closed ? Math.min(i, across - i) / across : i / across, j / rows)
      }
    }
    if (type === "cloth") {
      // Measure on the centre lines so a thread stays about 1 mm wide on each piece.
      const length = (offset, step, count) => {
        let sum = 0
        for (let k = 1; k < count; k++) {
          const l = index[offset + (k - 1) * step] * 3, r = index[offset + k * step] * 3
          sum += Math.hypot(points[r] - points[l], points[r + 1] - points[l + 1], points[r + 2] - points[l + 2])
        }
        return sum / 0.036
      }
      const width = length(Math.floor(rows / 2) * stride, 1, stride)
      const height = length(Math.floor(across / 2), stride, rows + 1)
      for (let i = start * 2; i < uv.length; i += 2) {
        uv[i] *= width
        uv[i + 1] *= height
      }
    }
    const triangle = (a, b, c) => {
      if (a !== b && a !== c && b !== c) faces.push(a, reverse ? c : b, reverse ? b : c)
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < across; i++) {
        const a = i + j * stride
        const b = (i + 1) % stride + j * stride
        triangle(index[a], index[b], index[a + stride])
        triangle(index[b], index[b + stride], index[a + stride])
      }
    }
  }

  function ring(dye, around, levels, surface, from, to, type) {
    grid(dye, around, levels, (u, v) => surface(u * tau, mix(from, to, v)), type, true)
  }

  // Parallel transport keeps the small welt, lace and finger profiles from twisting.
  function cord(dye, radius, steps, path, type = "cloth", sides = 5) {
    // Spend the moving mesh's vertices on silhouettes and bending
    // joints. Narrow stitches and laces need fewer radial sections.
    if (animated) {
      sides = Math.max(4, Math.round(sides * .78))
      steps = Math.max(4, Math.round(steps * .78))
    }
    let dir, center, n, b, r
    grid(dye, sides, steps, (u, v) => {
      if (!u) {
        center = path(v)
        dir = path(clamp(v + 0.01)).sub(path(clamp(v - 0.01))).normalize()
        if (!n) n = abs(dir.x) > 0.9 ? vector(0, 1, 0) : vector(1, 0, 0)
        b = dir.clone().cross(n).normalize()
        n.crossVectors(b, dir).normalize()
        r = typeof radius === "function" ? radius(v) : radius
      }
      return center.clone().addScaledVector(n, cos(tau * u) * r).addScaledVector(b, sin(tau * u) * r)
    }, type, true)
  }

  function finish() {
    const group = new THREE.Group()
    group.name = "Louise • courier"
    for (const [type, { points, colors, faces, uv }] of batches) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3))
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
      if (uv.length) geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
      geometry.setIndex(faces)
      geometry.computeVertexNormals()
      const map = type === "cloth" ? twill() : null
      const material = new THREE.MeshStandardMaterial({
        map, bumpMap: map, bumpScale: 0.0004,
        vertexColors: true, side: THREE.DoubleSide,
        roughness: { cloth: 0.86, leather: 0.52, skin: 0.64, metal: 0.31 }[type],
        metalness: type === "metal" ? 0.43 : 0,
      })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.name = "Louise • " + type
      mesh.castShadow = true
      mesh.receiveShadow = true
      group.add(mesh)
    }
    return group
  }
  return { grid, ring, cord, finish }
}

function oval(rows, a, y, offset = 0, power = 1) {
  const [x, z, w, d] = sample(rows, y)
  return vector(x + (w + offset) * round(sin(a), power), y, z + (d + offset) * round(cos(a), power))
}

function shade(pt, tone) {
  pt.tone = tone
  return pt
}

function zip({ cord, grid }, line, teeth, pull) {
  cord(seam, 4.5, 26, line, "leather", 7)
  const front = t => line(t).add(vector(0, 0, 4))
  cord(0xa48e78, 2.35, 26, front, "metal")
  // Two interleaving rows, with a dark slit in each repeat.
  grid((u, v) => (Math.round(v * teeth * 2) + (u >= 0.5)) % 2 ? nickel : 0x715f52,
    3, teeth * 2, (u, v) => {
      const delta = line(clamp(v + 0.01)).sub(line(clamp(v - 0.01)))
      return front(v).addScaledVector(vector(delta.y, -delta.x, 0).normalize(), (u - 0.5) * 5)
        .add(vector(0, 0, 2.2 - abs(u - 0.5) * 1.2))
    }, "metal")
  if (pull == null) return
  const p = front(pull)
  cord(nickel, t => 4.8 * sin(PI * t) ** 0.34 + 0.2, 6,
    t => p.clone().add(vector(0, -13 * t, 4)), "metal", 8)
  cord(nickel, 1.5, 20, t => p.clone().add(vector(
    4.2 * round(sin(t * tau), 0.63) + cos(t * tau) * 2, -20 + 12 * round(cos(t * tau), 0.54), 7
  )), "metal")
}

function sweater({ grid, ring, cord, tailored, animated }) {
  const rows = [
    [1020, 23, 0, 142, 103], [1060, 21, 1, 129, 94], [1132, 16, 1, 103, 76],
    [1290, -3, 6, 123, 103], [1360, -5, 2, 105, 91], [1413, -2, 0, 72, 62],
    [1434, 0, 0, 57, 55], [1447, 0, 0, 60, 58], [1460, 0, 0, 55, 54],
    [1488, 0, 0, 58, 57], [1495, 0, 0, 55, 54],
  ]
  const ribs = animated ? 36 : 80
  const rib = (a, y, off = 0) => {
    const drop = 19 * sin(a - 0.5) * ease((1120 - y) / 96)
    const flare = (7.7 + 0.4 * drop) * ease((1100 - y) / 60)
    // The roll sits higher at the nape. Let it bunch at the shoulder
    // without moving its rim or the hem away from the matching stitches.
    const shoulder = tailored ? bell((y - 1415) / 26) : 0
    const roll = tailored ? bell((y - 1446 + 5 * sin(a - .4)) / 8) : 0
    const pt = oval(rows, a, y, flare + off + 0.34 * cos(ribs * a) + 3 * roll)
    pt.y -= drop
    if (tailored) {
      pt.x += 40 * shoulder * sin(a)
      pt.z += 8 * shoulder * Math.max(0, cos(a)) - 3 * ease((y - 1420) / 48)
      pt.y -= (5 * cos(a) + 4 * sin(a)) * ease((y - 1382) / 56)
    }
    return shade(pt, (0.91 + 0.13 * cos(a * ribs)) * (1 - .24 * shoulder))
  }
  if (animated) {
    // Return the floating hem to the waistband. The inner edge
    // follows the pelvis inside the trousers even in a deep lean.
    ring(knit, 2 * ribs, 2, (a, t) => rib(a, 1020)
      .lerp(vector(23 + 120 * sin(a), 997, 87 * cos(a)), t), 1, 0)
  }
  ring(knit, 2 * ribs, 6, rib, 1020, 1136)
  ring(knit, 2 * ribs, animated ? 11 : tailored ? 16 : 6, rib, 1290, 1420)
  ring(knit, 2 * ribs, 13, rib, 1420, 1495)
  ring(knit, 48, 1, (a, t) => rib(a, 1495, -8 * t), 0, 1)
  for (const y of [1022, 1052, 1432, 1491]) cord(0x324a51, 1.5, 48, t => rib(t * tau, y))
  for (const [a, w, bottom, top] of [
    [0.86, 0.051, 1021, 1135], [2.46, 0.051, 1021, 1135],
    [-0.36, 0.08, 1340, 1493], [-0.79, 0.115, 1450, 1493],
  ]) grid(orange, 3, 31, (u, v) => rib(a + u * w, mix(bottom, top, v), 1.1))
}

function jacket(p, filledPocket = true) {
  const { grid, cord, tailored } = p
  const rows = tailored ? [
    [1040, 20, 1, 151, 112], [1090, 18, 2, 137, 100], [1152, 12, 2, 126, 93],
    [1215, 3, 1, 135, 101], [1282, -6, 7, 145, 115], [1335, -9, 1, 152, 112],
    [1370, -10, -6, 164, 104], [1392, -10, -7, 167, 99],
    [1418, -8, -5, 143, 92], [1441, -3, -2, 96, 80],
  ] : [
    [1040, 20, 1, 143, 109], [1090, 17, 3, 128, 94], [1152, 11, 4, 111, 84],
    [1215, 1, 1, 125, 97], [1290, -8, 11, 150, 118], [1333, -10, 3, 149, 111],
    [1392, -12, -7, 178, 99], [1418, -9, -5, 151, 93], [1441, -3, -2, 89, 82],
  ]
  const folds = [
    [1105, 2.6, 1, -14, 6, 5], [1142, -PI, 1.7, -28, 10, 10],
    [1160, -2, 1.1, 26, 8, 11], [1189, 2, 1, -41, 9, 12],
    [1220, -1.2, 0.83, 44, 11, 12], [1275, -1.5, 0.74, 49, 6, 10],
    [1255, 1.4, 0.9, -72, 10, 10], [1132, 0.8, 0.65, 41, 6, 6],
    [1120, -0.25, 0.75, 74, 10, 5], [1322, -2.22, 0.55, 87, 13, 7],
  ]
  if (tailored) folds.push(
    // Short folds radiating from the pocket and the off-centre zip.
    [1212, -.47, .72, 51, 9, 6], [1168, -.28, .68, 18, 8, 5],
    [1260, .86, .47, -29, 8, 5], [1190, .91, .58, -71, 14, 6],
    [1213, 2.69, .92, -62, 12, 7], [1326, 1.92, .53, -85, 14, 6],
  )
  const at = (a, y, offset = 0) => {
    const fold = drape(a, y, folds) * (tailored ? .82 : 1)
    const pt = oval(rows, a, y, fold + offset, 0.89)
    pt.y -= 0.037 * pt.x * ease((y - 1270) / 123)
    if (!tailored) return shade(pt, 0.96 + fold * 0.044)
    // Give the panels depth across the ribcage and shoulder blades.
    // The upper back rises into the hood; the edges fall onto the sleeves.
    const across = abs(sin(a)), facing = cos(a)
    pt.z += facing > 0
      ? 16 * bell((across - .42) / .34) * facing * bell((y - 1298) / 55)
      : 8 * bell((across - .53) / .31) * facing * bell((y - 1351) / 60)
    pt.y += ease((y - 1340) / 101) * (9 - 7 * across * across - 4 * facing)
    const armpit = across ** 8 * bell((y - 1297) / 64)
    return shade(pt, .97 + fold * .032 - .22 * armpit)
  }
  const hem = a => 1082 + 36 * sin(a) * (0.61 + 0.39 * cos(a)) - 10 * cos(a)
  const slider = tailored ? at(.4, 1290).x : 56.8
  const split = (y, s) => {
    if (y <= 1290) return mix(0.14, 0.4, (y - 1072) / 218)
    const [cx, , radius] = sample(rows, y)
    const t = (y - 1290) / 151
    const x = mix(slider, (tailored ? 65 : 78) * s, s < 0 ? 1 - (1 - t) ** 1.5 : t)
    return Math.asin(round((x - cx) / radius, 1 / 0.89))
  }
  // The front opens at the slider. A second bias cut connects it to the back yoke.
  const diagonal = a => 1287 - 111 * sin(a) + 23 * (-cos(a))
  const jacketPoint = (u, v) => {
    const y = mix(hem(u * tau + 0.14), 1441, v)
    return at(mix(split(y, 1), split(y, -1) + tau, u), y)
  }
  grid(coat, p.animated ? 60 : tailored ? 84 : 66, p.animated ? 52 : tailored ? 76 : 54, jacketPoint)
  grid(0x354e58, 42, 5, (u, v) => {
    const pt = jacketPoint(u, 1)
    pt.x *= 1 - 0.58 * v
    pt.z *= 1 - 0.58 * v
    pt.y -= 22 * sin(PI * v / 2)
    return pt
  })
  const back = (u, v) => {
    const a = mix(1.68, 4.69, u)
    return at(a, mix(hem(a), diagonal(a), v), 2)
  }
  grid(0x565257, 34, 41, back)
  cord(seam, 1.8, 48, t => back(t, 1))
  const ivory = (u, v) => {
    const a = mix(3.29, 4.26, u)
    return at(a, diagonal(a) - 127 * u * (1 - v), 4)
  }
  grid(0xe9d9c4, 19, 11, ivory)
  for (const v of [0, 1]) cord(0x9a857a, 1.55, 24, t => ivory(t, v))
  const front = (u, v) => {
    const y = mix(hem(mix(-1.72, 0.14, u)), mix(1140, 1290, u), v)
    return at(mix(-1.72, split(y, 1), u), y, 3)
  }
  grid(contrast, tailored && !p.animated ? 38 : 28, tailored && !p.animated ? 42 : 26, front)
  cord(seam, 1.7, 28, t => front(t, 1))
  for (const a of [-2.77, -2.1, -0.65, 0.87, 2.67]) {
    cord(seam, 1.25, 35, t => at(a - 0.095 * sin(t * PI), mix(hem(a), 1407, t), 2.9))
  }
  cord(seam, 3.2, 60, t => jacketPoint(t, 0))
  cord(edge, 0.9, 60, t => at(t * tau, hem(t * tau) + 6, 3))

  for (const s of [-1, 1]) {
    // Turn the facing in under the open lapel to meet the knit even
    // when seen edge-on. Keep the end inside the sweater.
    if (tailored) grid(0x36343b, 6, 38, (u, v) => {
      const y = mix(1290, 1441, v), pt = at(split(y, s), y)
      pt.z = mix(pt.z, pt.z * .48, u)
      pt.x *= 1 - .28 * u
      pt.y -= 9 * u
      return shade(pt, 1 - .33 * u)
    })
    const lapel = (u, v) => {
      const y = mix(1290, 1434, v)
      const flare = Math.min(v / 0.52, (1 - v) / 0.48)
      const a = split(y, s) + s * u * (s < 0 ? 0.56 : 0.22) * flare
      return at(a, y, tailored ? 4 + flare * (4 * u + 8 * sin(PI * u)) : 5 + flare * (7 * u + 6 * sin(PI * u)))
    }
    grid(s < 0 ? 0x615e62 : 0x524e53, 10, 25, lapel, "leather", false, s < 0)
    cord(seam, 2.3, 25, t => lapel(1, t), "leather")
    cord(edge, 1.25, 22, t => lapel(0, t))
    if (s < 0) {
      zip(p, t => lapel(1, t * 0.52), 38)
      const snap = lapel(0.79, 0.54)
      cord(0xb9a18a, t => 4.2 * cos(t * PI / 2), 4,
        t => snap.clone().add(vector(0, 0, 2 + t * 2.8)), "metal", 10)
    }
  }
  zip(p, t => {
    const y = mix(1078, 1290, t)
    return at(split(y, 1), y, 6)
  }, 61, 0.97)

  // The open patch pocket is pushed out by the right hand.
  const pocket = (u, v) => {
    const a = mix(-1.6, -0.62, u)
    const fullness = filledPocket ? (tailored ? .87 * sin(v * PI / 2) : v) : 0.12 * v
    const pt = at(a, mix(hem(a), 1098 + 72 * u, v), 5 + 30 * fullness * sin(PI * u))
    pt.z += 19 * fullness * sin(PI * u)
    return pt
  }
  grid(coat, 18, 13, pocket)
  cord(seam, 3.3, 19, t => pocket(t, 1), "leather")
  cord(edge, 1.1, 19, t => pocket(t, 0.93))
}

function hood({ grid, cord, animated }) {
  // Width, depth and opening arc. At the brow the two selvedges meet.
  const rows = [
    [1383, 1, -3, 121, 106, 0.67], [1434, -2, -4, 125, 113, 0.76],
    [1461, -1, -4, 138, 115, 0.92], [1497, 1, -11, 163, 136, 1.16],
    [1545, 0, -14, 151, 134, 1.32], [1613, -3, -8, 138, 148, 1.25],
    [1665, -2, -2, 125, 147, 1.03], [1703, 0, -2, 111, 140, 0.78],
    [1734, 2, -1, 92, 123, 0.42], [1742, 3, -4, 85, 114, 0],
    [1755, 2, -19, 65, 88, 0], [1766, -2, -29, 43, 58, 0],
    [1777, -6, -41, 0, 0, 0],
  ]
  const folds = [
    [1435, 3.6, 2, 16, 7, 16], [1458, PI, 1.6, -10, 7, 15],
    [1489, 4.07, 1.4, 51, 12, 22], [1499, 2.34, 1.5, -66, 13, 20],
    [1550, -2.15, 1.2, 92, 16, 12], [1543, 2.6, 0.86, -101, 12, 9],
    [1630, 1.52, 0.51, -120, 14, 7], [1637, -1.8, 0.66, 118, 18, 8],
    [1682, -3, 1.6, 108, 17, 7], [1686, 2.45, 0.9, -87, 14, 4],
  ]
  const at = (u, y, off = 0) => {
    const [x, z, w, d, gap] = sample(rows, y)
    const a = mix(Math.max(gap, 0), tau - Math.max(gap, 0), u)
    const top = ease((1777 - y) / 20)
    const f = top * drape(a, y, folds)
    const pt = vector(x + (w + f + off * top) * sin(a),
      y + off * ease((y - 1675) / 93), z + (d + f + off * top) * cos(a))
    pt.y += (1 - cos(a)) * 9 * ease((1494 - y) / 93)
    const under = off < 0 ? 0.64 + 0.42 * cos(a) : 1
    return shade(pt, under + f * 0.032)
  }
  for (const lining of [false, true]) {
    for (const [lo, hi, divisions] of [[1383, 1742, 52], [1742, 1777, 10]]) {
      grid(lining ? 0x4f7780 : 0x524e54, animated ? 36 : 46, animated ? Math.round(divisions * .8) : divisions,
        (u, v) => at(u, mix(lo, hi, v), lining ? -6 : 0), "cloth", lo === 1742, lining)
    }
  }
  for (const s of [0, 1]) {
    const brim = t => mix(1383, 1742, sin(PI / 2 * t))
    grid(seam, 1, 64, (u, v) => at(s, brim(v), -6 * u))
    cord(0x373443, 4, 66, t => at(s, brim(t), -2), "leather", 7)
    cord(0x9b8f93, 1.15, 58, t => at(s ? 0.99 : 0.01, brim(t), 0.7))
    cord(0x403c49, 1.2, 34, t => at(s ? 0.77 : 0.23, mix(1430, 1776, t), 0.7))
  }
  cord(seam, 1.55, 64, t => at(0.5, mix(1422, 1777, t)))
  cord(seam, 1.3, 15, t => at(0, mix(1742, 1777, t)))
}

function trousers(p, s) {
  const { ring, cord } = p
  const x = s < 0 ? -291 : 99
  const z = s < 0 ? 71 : -32
  const knee = s < 0 ? -186 : 107
  const kz = s < 0 ? 72 : 18
  const rows = [
    [156, x, z, 33, 32], [194, x, z, 37, 36],
    [255, mix(x, knee, 0.17), z - 4, 41, 43], [312, mix(x, knee, 0.32), z - 8, 45, 48],
    [401, mix(x, knee, 0.56), mix(z, kz, 0.42) - 23, 57, 61],
    [449, mix(x, knee, 0.72), mix(z, kz, 0.57) - 16, 53, 54],
    [509, mix(x, knee, 0.89), kz - 11, 49, 49], [555, knee, kz, 52, 55],
    [621, mix(knee, 22 + s * 89, 0.19), kz * 0.88, 57, 62],
    [776, mix(knee, 22 + s * 89, 0.76), kz * 0.41, 79, 87],
    [858, 23 + s * 87, -3, 86, 100], [919, 24 + s * 79, -12, 90, 118],
    [968, 24 + s * 74, -8, 85, 111], [1046, 22 + s * 62, 0, 68, 92],
  ]
  const folds = [
    [192, 0, 2, 13, 8, 9], [206, 3.49, 2, -13, 8, 11],
    [222, 0.52, 1.8, -26, 10, 14], [244, -1.75, 1.8, 22, 10, 11],
    [263, 0.62, 2, 27, 11, 11], [286, 2.71, 1.6, -39, 12, 9],
    [394, 0.9, 0.8, 109, 22, 5], [493, 1.05, 1.6, -42, 9, 10],
    [507, 2.92, 1.6, 19, 7, 9], [519, 0, 1.8, 31, 8, 12],
    [540, 3.27, 2, -22, 8, 14], [554, -0.66, 1.45, -19, 8, 11],
    [565, 1.23, 1, -21, 7, 8], [585, 3.44, 1.7, 18, 10, 9],
    [595, 0.63, 1.55, 49, 10, 9], [698, 1.18, 0.86, 103, 11, 6],
    [779, -0.36, 1.6, -71, 13, 7], [815, 3.3, 1.62, -25, 9, 11],
    [838, 3.04, 1.79, 19, 10, 11], [862, -0.33, 1.46, 38, 9, 8],
    [890, 0.44, 1.3, 29, 8, 8], [942, 0.71, 0.96, -31, 11, 6],
  ]
  const leg = (a, y, off = 0) => {
    let f = drape(s * a + s * 0.33, y + 11 * s * sin(y / 107), folds)
    // Ease on the thigh, tension in front of the bent knee. Keep
    // the boot gather, seat and waistband in the same positions.
    let easeThigh = 0
    if (p.tailored) {
      easeThigh = 5 * bell((y - 674) / 108) * ease((843 - y) / 65)
      f *= 1 - (.24 + .19 * cos(a)) * bell((y - 554) / 83)
    }
    const pt = oval(rows, a, y, f + off + easeThigh)
    if (y > 843) {
      // Join the two thigh rings into D-shaped halves of a single waist.
      const [cx, cz, w, d] = sample(rows, y)
      const join = ease((y - 843) / (94 - 20 * Math.max(0, cos(a))))
      const rel = sin(a) * s
      const t = (rel + 0.62) / 1.62
      const width = abs(cx - 23) + w + f + off
      pt.x = mix(pt.x, 23 + s * Math.max(-0.65, width * t), join)
      const height = t < 0 ? cos(a) / 0.785 : sign(cos(a)) * Math.sqrt(Math.max(0, 1 - t * t))
      pt.z = mix(pt.z, cz + (d + f + off) * height, join)
    }
    return shade(pt, 0.97 + f * 0.043 + 0.064 * s * sin(a))
  }
  ring(0x454249, p.animated ? 28 : 36, p.animated ? 83 : 107, leg, 156, 1046)
  for (const a of [s * 0.71, s * 2.63]) {
    cord(0x36323f, 1.15, 103, t => leg(a + sin(tau * t) * s * 0.31, mix(174, 1019, t), 0.6))
  }
  cord(seam, 1.65, 19, t => leg(s * mix(0.4, 1.43, t), 1008 - 91 * sin(t * PI / 2), 1))
  boot(p, x, z, s < 0 ? -0.18 : 0.5)
}

function boot({ grid, ring, cord, animated }, x, z, angle) {
  const bone = 0xc7b8ac, grey = 0x756e75
  const rows = [
    [0, 0, 60, 50, 123], [6, 0, 60, 55, 126], [26, 0, 60, 55, 126],
    [36, 0, 60, 52, 124], [49, 0, 57, 51, 119], [61, 0, 49, 49, 109],
    [73, 0, 28, 45, 88], [89, 0, 14, 43, 70], [123, 0, -1, 41, 54],
    [151, 0, -2, 42, 49], [177, 0, -1, 46, 50], [190, 0, -1, 45, 48],
  ]
  const shoe = (a, y, off = 0) => {
    const pt = oval(rows, a, y, off, mix(0.63, 0.93, ease((y - 41) / 77)))
    const arch = exp(-(((pt.z - 30) / 35) ** 2)) * ease((104 - y) / 69)
    pt.x *= 1 - 0.12 * arch + 0.064 * cos(a)
    pt.y += (arch * 7 + 8 * ease((pt.z - 129) / 59)) * (1 - ease(y / 64))
    return vector(x + cos(angle) * pt.x + sin(angle) * pt.z, pt.y, z - sin(angle) * pt.x + cos(angle) * pt.z)
  }
  ring(0x36333f, 120, 5, (a, y) => {
    const notch = Math.max(0, cos(a * 30)) ** 4 * ease((21 - y) / 13)
    return shade(shoe(a, y + notch * 3, -3 * notch), 1 - notch * 0.55)
  }, 0, 29, "leather")
  ring(seam, 60, 1, (a, t) => shoe(a, 0).lerp(vector(x, 4, z), 1 - t), 0, 1, "leather")
  ring(bone, animated ? 34 : 42, animated ? 22 : 29, shoe, 29, 181, "leather")
  grid(0x45414c, 12, 4, (u, v) =>
    shoe((u - 0.5) * 0.74, 23 + 15 * v * sin(u * PI) ** 0.5, 2), "leather")
  ring(grey, 32, 6, (a, y) => shoe(a, y, 2.3), 147, 181, "leather")
  ring(seam, 32, 1, (a, t) => shoe(a, 181 - t * 5, 2.3 - 16 * t), 0, 1)
  for (const y of [29, 147, 180]) cord(0x544e57, 2.2, 41, t => shoe(t * tau, y, 1.7))
  const tongue = (u, v) => shoe((u - 0.5) * mix(1.1, 1.52, v), mix(64, 190 - 7 * (2 * u - 1) ** 4, v), 5)
  grid(0xa99b94, 14, 23, tongue)
  cord(grey, 2.3, 18, t => tongue(t, 1))
  for (const s of [-1, 1]) {
    const toe = t => shoe(s * t * 1.18, 65 - t ** 2 * 38, 1)
    cord(grey, 1.46, 17, toe)
    const stripe = (u, v) => shoe(s * (2.56 - v + u * 0.38), 29 + v * 93, 2.4)
    grid(grey, 6, 19, stripe, "leather", false, s < 0)
    const quarter = (u, v) => shoe(s * (1.08 + v * 1.84), mix(32, 69, u) + 97 * v, 1.8)
    grid(0x998d8b, 6, 19, quarter, "leather", false, s > 0)
    for (const u of [0, 1]) cord(0x5b5157, 1, 19, v => stripe(u, v))
    const tab = (u, v) => shoe(s * (mix(0.27, 0.36, v) + u * 0.48),
      67 + 114 * v - 5 * (2 * u - 1) ** 4, 7 - 4 * u ** 4)
    grid(0xd8c6b3, 9, 22, tab, "leather", false, s < 0)
    cord(grey, 1.4, 26, t => tab(0, t))
    const holes = [70, 78, 89, 104, 122, 143, 165]
    const az = y => mix(0.39, 0.55, (y - 70) / 95)
    holes.forEach((y, i) => {
      cord(0x695956, 1.5, 10, t => shoe(s * az(y) + 0.079 * cos(t * tau),
        y + (i <= 2 ? 1.65 : 3.9) * sin(t * tau), 8), "metal")
      if (!i && s < 0) return
      const previous = holes[Math.max(0, i - 1)]
      cord(seam, 2.55, 10, t => shoe(mix(-s * az(previous), s * az(y), t),
        mix(previous, y, t) + sin(PI * t) * (i < 3 ? 2.5 : 1), 9 + (3 + s * 2) * sin(PI * t)))
    })
  }
  grid(grey, 8, 15, (u, v) => shoe(PI + (u - 0.5) * 0.86, 76 + v * 91, 3.3), "leather")
}

function pouch(p) {
  const { ring, grid, cord } = p
  const belt = (a, t, off = 0) => {
    const y = 988 + 31 * sin(a) + t * 25
    return vector(23 + (154 - 0.399 * (y - 988) + off) * sin(a), y,
      -4 + (113 - 0.27 * (y - 988) + off) * cos(a))
  }
  ring(0x353340, 64, 4, belt, 0, 1, "leather")
  for (const v of [0, 1]) cord(seam, 1.7, 54, t => belt(t * tau, v))
  for (const a of [-0.46, -2.38, 2.9, 0.91]) {
    grid(contrast, 5, 7, (u, v) => belt(a + 0.105 * u, v * 1.62 - 0.28, 4 * sin(PI * v)))
  }
  const at = (u, v, t = 1) => {
    const a = mix(-1.99, -0.74, u) - (1 - v) * (0.14 + 0.23 * u)
    const pt = belt(a, 0.84, 31 * t + 24 * (1 - v) + 7 * sin(PI * u) * sin(PI * v))
    pt.y -= (111 - 21 * u) * (1 - v)
    return pt
  }
  const navy = 0x2d414a
  grid(knit, 22, 14, at, "leather")
  grid(navy, 12, 6, (u, v) => at(u, v, 0), "leather", false, true)
  for (const side of [0, 1]) {
    grid(navy, 3, 16, (u, v) => at(side, v, u), "leather", false, !!side)
    grid(0x415862, 18, 3, (u, v) => at(u, side, v), "leather", false, !!side)
    cord(navy, 3, 16, t => at(side, t))
    cord(navy, 3, 19, t => at(t, side))
    cord(0x728887, 0.88, 15, t => at(side ? 0.96 : 0.04, t, 1.01))
  }
  const zipLine = t => at(0.08 + 0.83 * t, 0.69 + 0.15 * t, 1.06)
  cord(seam, 5, 21, zipLine, "leather")
  cord(0xb29d84, 1.5, 21, t => zipLine(t).add(vector(-4.6, 1, 1)), "metal")
  const pull = zipLine(0.46)
  cord(nickel, 2, 16, t => pull.clone().add(vector(-10 + 5 * cos(t * tau),
    -15 + 15 * cos(t * tau), 4 * round(sin(t * tau), 0.71))), "metal")
}

function sleeve({ ring, grid, cord, tailored, animated }, s, band = s > 0) {
  // Arc length, joint position, radii, pitch and roll of the section.
  const rows = tailored && s < 0 ? [
    [-142, -75, 1080, 33, 23, 26, -.30, .94],
    [-103, -111, 1104, 42, 23, 28, -.20, 1],
    [-80, -133, 1118, 38, 23, 25, -.62, .98],
    [0, -193, 1136, -10, 28, 32, -1.19, .80],
    [60, -231, 1155, -50, 36, 38, -.83, .46],
    [106, -241, 1188, -68, 48, 53, -.20, .03],
    [165, -228, 1233, -63, 52, 57, .23, -.31],
    [250, -199, 1301, -37, 53, 60, .32, -.39],
    [322, -169, 1363, -17, 54, 66, .20, -.55],
    [361, -146, 1390, -12, 42, 58, .11, -.76],
    [390, -125, 1402, -10, 21, 32, .06, -.86],
  ] : s < 0 ? [
    [-142, -69, 1085, 50, 24, 31, 0.18, 1.03],
    [-103, -110, 1109, 48, 23, 32, -0.13, 1.1],
    [-80, -131, 1119, 38, 22, 24, -0.64, 0.99],
    [0, -196, 1138, 1, 28, 31, -1.12, 0.88],
    [60, -238, 1157, -42, 34, 38, -1, 0.53],
    [106, -254, 1172, -74, 57, 58, -0.49, 0.06],
    [165, -238, 1222, -73, 51, 54, 0.26, -0.35],
    [250, -205, 1299, -43, 53, 59, 0.28, -0.43],
    [322, -173, 1359, -18, 59, 68, 0.21, -0.47],
    [361, -148, 1391, -11, 45, 57, 0.12, -0.63],
    [390, -128, 1408, -10, 19, 30, 0, -0.73],
  ] : [
    [-93, 252, 881, 62, 22, 27, -0.33, 0.17],
    [-71, 248, 905, 55, 22, 25, -0.36, 0.12],
    [0, 236, 971, 27, 26, 31, -0.37, 0.2],
    [60, 225, 1025, 6, 35, 39, -0.31, 0.16],
    [108, 221, 1071, -10, 49, 48, -0.26, 0.12],
    [177, 209, 1138, -27, 50, 52, -0.09, 0.19],
    [248, 193, 1206, -25, 49, 54, 0.04, 0.21],
    [315, 181, 1271, -19, 54, 56, 0.11, 0.18],
    [385, 158, 1340, -11, 57, 64, 0.08, 0.29],
    [431, 138, 1382, -8, 41, 54, 0.03, 0.47],
    [456, 118, 1395, -8, 16, 31, 0, 0.65],
  ]
  const end = rows[rows.length - 1][0]
  const folds = [
    [72, 0.1, 1.9, 20, 8, 9], [87, 2.6, 1.7, -17, 11, 12],
    [101, 0.3, 1.67, -21, 9, 14], [117, 3, 1.5, 21, 10, 11],
    [127, -0.35, 1.85, 23, 8, 15], [153, 1.1, 1.48, -29, 11, 14],
    [163, 3, 1.8, -23, 14, 12], [185, -0.28, 1.79, 34, 10, 16],
    [211, 2.1, 1.4, 32, 10, 10], [233, 0.47, 1.68, -60, 14, 10],
    [end - 138, 2.9, 1.5, -53, 10, 13], [end - 114, -0.11, 1.37, 65, 11, 10],
    [end - 96, 1.72, 0.71, -80, 10, 7], [end - 83, 0.17, 0.4, -69, 11, 9],
  ]
  if (tailored) folds.push(
    [end - 155, .37, .6, 91, 17, 8], [end - 115, 1.57, .86, -82, 15, 8],
    [end - 176, 1.87, .58, 37, 9, 5], [101, 1.63, .9, 24, 8, 8],
  )
  const at = (a, l, off = 0) => {
    let [x, y, z, w, d, pitch, roll] = sample(rows, l)
    let f = drape(a * s, l, folds) * ease((l - 58) / 18)
    if (tailored) {
      f *= .74 - .22 * sin(s * a)
      y -= 7 * bell((l - end + 39) / 38)
      if (s < 0) {
        // Flatten the compressed inner elbow so the forearm turns into
        // the upper sleeve without two rings folding through each other.
        const compressed = bell((l - 95) / 42) * Math.max(0, cos(a - .52))
        d -= 13 * compressed
        w -= 11 * compressed
        f *= 1 - .35 * compressed
      } else {
        const upper = bell((l - 386) / 61)
        // Leave the moving sleeve centred on the original elbow
        // and shoulder. The gallery has a tucked-in, relaxed arm.
        if (!animated) {
          x -= 12 * bell((l - 178) / 110) + 5 * upper
          z += 5 * bell((l - 165) / 101)
        }
        w -= 3.5 * upper
      }
    }
    const hem = (tailored ? 8 : 13) * exp(-abs(l - 72) / 15) * ease((l - 55) / 9)
    const r = off + f + hem
    const px = (w + r) * sin(a), pz = (d + r) * cos(a)
    return shade(vector(x + px * cos(roll), y + px * sin(roll) * cos(pitch) - pz * sin(pitch),
      z + px * sin(roll) * sin(pitch) + pz * cos(pitch)), 0.94 + f * 0.032)
  }
  // Taper the covered ends of the forearm inside the two cuffs.
  const skin = animated ? (a, l) => at(a, l, -3 * (ease((-64-l)/14) + ease((l+4)/12))) : at
  ring(0xb97554, 24, 9, skin, -89, 13, "skin")
  const around = animated ? 30 : tailored ? 44 : 36
  ring(coat, around, animated ? 55 : tailored ? 78 : 61, at, 53, end)
  if (animated) {
    // Close the shoulder inside the coat. The seam follows the ribs
    // while the shoulder cap turns with the raised upper arm.
    ring(coat, around, 2, (a, t) => at(a, end).lerp(vector(96, 1390, -8), t), 0, 1)
    ring(glove, 26, 1, (a, t) => at(a, -68, 4 - 9*t), 0, 1, "leather")
  }
  cord(seam, 1.35, 47, t => at(s * 1.97, mix(60, end - 51, t), 0.5))
  cord(seam, 1.65, 36, t => at(t * tau, end - 61 + s * 24 * sin(t * tau), 0.5))
  const ribs = animated ? 24 : 40
  const knitCuff = (a, l, off = 0) => shade(
    at(a, l, off + (tailored ? 6 + 2 * sin(PI * l / 59) : 10 - l * 0.065) + 0.45 * cos(ribs * a)), 0.9 + 0.12 * cos(ribs * a))
  ring(0x373341, 2*ribs, 7, knitCuff, 0, 59)
  ring(seam, 32, 1, (a, t) => at(a, 3 - 3 * t, (tailored ? 6.6 : 11) * t), 0, 1)
  for (const l of [2, 57]) cord(seam, 2, 27, t => knitCuff(t * tau, l))
  if (band) {
    ring(orange, 2*ribs, 4, (a, l) => knitCuff(a, l, 2), 3, 46)
    for (const l of [7, 43]) cord(0xb2441f, 1.15, 27, t => knitCuff(t * tau, l, 2))
    grid(seam, 4, 2, (u, v) => knitCuff(1.67 + u * 0.35, 34 + v * 15, 3), "leather")
  } else if (s < 0) ring(glove, 20, 12, (a, l) => at(a, l, 1.9), -142, -77, "leather")
  ring(glove, 26, 4, (a, l) => at(a, l, 4), -92, -68, "leather")
  for (const l of [-68, -90]) cord(seam, 1.45, 24, t => at(t * tau, l, 4))
}

function hand({ ring, cord }) {
  const metacarpals = [
    [797, 255, 66, 6, 21], [810, 259, 65, 18, 37], [826, 260, 66, 22, 40],
    [848, 257, 68, 23, 36], [872, 252, 64, 22, 29], [896, 249, 57, 21, 26],
  ]
  const palm = (a, y) => {
    const pt = oval(metacarpals, a, y, 0, 0.76)
    pt.x -= 0.24 * (pt.z - 66)
    return pt
  }
  ring(glove, 21, 16, palm, 797, 895, "leather")
  for (const a of [0.34, 2.63]) cord(seam, 1.15, 14, t => palm(a + 0.46 * t, mix(814, 882, t)))
  for (const a of [1.09, 1.57, 2.05]) cord(contrast, 0.99, 9, t => palm(a, mix(825, 858, t)))
  function digit(points, width) {
    const curve = new THREE.CatmullRomCurve3(points)
    const r = t => width * (1 - 0.28 * t + 0.057 * cos(5.2 * PI * t)) *
      Math.sqrt(1 - clamp((t - 0.87) / 0.13) ** 2)
    cord(glove, r, 25, t => curve.getPoint(t), "leather", 11)
    for (const at of [0.38, 0.71]) {
      const pt = curve.getPoint(at)
      const dir = curve.getTangent(at)
      const a = dir.clone().cross(vector(0, 0, -1)).normalize()
      const b = dir.clone().cross(a)
      cord(0x393542, 0.65, 8, t => pt.clone().addScaledVector(a, r(at) * cos(t * PI - 1.6))
        .addScaledVector(b, r(at) * sin(t * PI - 1.6)))
    }
  }
  const fingers = [81, 87, 78, 60]
  fingers.forEach((len, i) => {
    const x = 253 + i * 5.4, z = 93 - i * 19
    const y = 819 + i * 1.2, curl = [0.37, 0.52, 0.68, 0.69][i]
    digit([vector(x, y, z), vector(x + 1, y - len * 0.42, z),
      vector(x - len * curl * 0.34, y - len * 0.77, z - 1),
      vector(x - len * curl, y - len * (1.06 - curl * 0.38), z + 5 - i * 3.1)], 11.3 - i * 0.75)
  })
  digit([vector(246, 852, 82), vector(231, 826, 99), vector(224, 800, 101),
    vector(219, 779, 95)], 13)
}

/** Static posed costume, Y up, +Z facing forward. Head and neck are separate. */
export function buildLouiseBody({ tailored = false } = {}) {
  const p = { ...pattern(), tailored }
  sweater(p)
  jacket(p)
  hood(p)
  for (const s of [-1, 1]) {
    trousers(p, s)
    sleeve(p, s)
  }
  pouch(p)
  hand(p)
  return p.finish()
}

// Keep the tailoring boundaries until the animated version has assigned weights.
// Its extended right arm needs a complete glove, with the orange trim only at left.
export function buildLouiseParts() {
  const render = draw => {
    const p = { ...pattern(true), animated:true, tailored:true }
    draw(p)
    return p.finish()
  }
  const arm = band => render(p => {
    sleeve(p, 1, band)
    hand(p)
  })
  const rightArm = arm(false)
  for (const { geometry } of rightArm.children) {
    geometry.scale(-1, 1, 1)
    const triangles = geometry.index.array
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i]
      triangles[i] = triangles[i + 1]
      triangles[i + 1] = a
    }
  }
  return {
    knit: render(sweater), coat: render(p => jacket(p, false)),
    hood: render(hood), belt: render(pouch),
    rightArm, leftArm: arm(true),
    rightLeg: render(p => trousers(p, -1)),
    leftLeg: render(p => trousers(p, 1)),
  }
}
