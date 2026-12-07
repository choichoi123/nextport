import { add, sampleRate, seededNoise, turn, writeImpact } from './lib/frost-impact-wave.mjs'

// Render the original hit effects with `node scripts/generate-frost-jacton-impacts.mjs`.
function body(samples, start, strength, pitch, decayMs) {
  const decay = decayMs / 1000
  add(samples, start, decayMs * 5, t => {
    const bend = .004 * (1 - Math.exp(-t / .016))
    const weight = .73 * Math.sin(turn * pitch * (t + bend))
    const contact = .27 * Math.sin(turn * pitch * 2.21 * t) * Math.exp(-t / .018)
    return strength * (1 - Math.exp(-t / .001)) * Math.exp(-t / decay) * (weight + contact)
  })
}

function cloth(samples, noise, start, strength, durationMs, topHz, baseHz) {
  const duration = durationMs / 1000
  const base = 1 - Math.exp(-turn * baseHz / sampleRate)
  let edge = 0
  let weight = 0
  add(samples, start, durationMs, t => {
    const travel = t / duration
    const edgeHz = topHz * (1 - .68 * travel) + 1.4 * baseHz
    edge += (1 - Math.exp(-turn * edgeHz / sampleRate)) * (noise() - edge)
    weight += base * (edge - weight)
    const accent = 1 + .24 * Math.sin(turn * 69 * t) + .14 * Math.sin(turn * 123 * t)
    const envelope = Math.min(1, t / .0014) * (1 - travel) ** 3
    return (edge - weight) * accent * envelope * strength
  })
}

function steel(samples, start, strength, pitch, decayMs) {
  const decay = decayMs / 1000
  add(samples, start, decayMs * 6, t => {
    const primary = .58 * Math.sin(turn * pitch * t) * Math.exp(-t / decay)
    const overtone = .28 * Math.sin(turn * pitch * 1.423 * t) * Math.exp(-t / (decay * .51))
    const edge = .14 * Math.sin(turn * pitch * 2.398 * t) * Math.exp(-t / (decay * .26))
    return strength * (1 - Math.exp(-t / .00016)) * (primary + overtone + edge)
  })
}

const effects = {
  'reaper-thrust': {
    length: 148, peak: .5,
    pressure: [[0, .78, 168, 19], [10, .26, 239, 11]],
    friction: [[0, 1, 22, 3600, 400], [5, .55, 57, 1500, 230]],
    metal: [[0, .78, 3093, 15], [4, .23, 4446, 13]],
  },
  'reaper-slash': {
    length: 112, peak: .43,
    pressure: [[1, .49, 178, 16]],
    friction: [[0, 1.23, 54, 3150, 490], [7, .48, 32, 2100, 550]],
    metal: [[0, .46, 3191, 11], [5, .15, 4511, 9]],
  },
  'paradox-land': {
    length: 280, peak: .61,
    pressure: [[0, 1.14, 101, 39], [16, .61, 78, 42], [43, .31, 159, 31]],
    friction: [[0, 1, 21, 1600, 220], [3, .88, 120, 850, 135], [35, .42, 117, 1380, 240]],
    metal: [[2, .39, 2269, 20], [25, .14, 1701, 15]],
  },
  'paradox-slash': {
    length: 136, peak: .45,
    pressure: [[0, .63, 135, 20], [10, .19, 214, 13]],
    friction: [[0, 1.13, 70, 1640, 270], [8, .42, 50, 2450, 509]],
    metal: [[0, .38, 2119, 15], [9, .16, 3359, 9]],
  },
  'memento-slam': {
    length: 318, peak: .62,
    pressure: [[0, 1.23, 96, 44], [14, .56, 73, 49], [37, .27, 152, 31]],
    friction: [[0, .92, 121, 1090, 180], [4, .62, 37, 1780, 300], [33, .43, 133, 740, 131]],
    metal: [],
  },
  'cutoff-armor': {
    length: 190, peak: .54,
    pressure: [[0, .42, 181, 13]],
    friction: [[0, .92, 19, 5200, 810]],
    metal: [[0, 1.03, 2311, 26], [4, .41, 4289, 14], [12, .19, 3491, 14]],
  },
}

for (const [index, [key, effect]] of Object.entries(effects).entries()) {
  const samples = new Float32Array(Math.round(effect.length * sampleRate / 1000))
  const noise = seededNoise(0x4b27d1 + index * 257)
  for (const parameters of effect.pressure) body(samples, ...parameters)
  for (const parameters of effect.friction) cloth(samples, noise, ...parameters)
  for (const parameters of effect.metal) steel(samples, ...parameters)
  await writeImpact(`jacton-impact-${key}`, samples, effect.peak)
}
