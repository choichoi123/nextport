import { add, sampleRate, seededNoise, turn, writeImpact } from './lib/frost-impact-wave.mjs'

// Render the original hit effects with `node scripts/generate-frost-louise-impacts.mjs`.

function body(samples, start, strength, frequency, decayMs) {
  const decay = decayMs / 1000
  add(samples, start, decayMs * 5, t => {
    const pitchDrop = 1 - Math.exp(-t / .013)
    const pressure = Math.sin(turn * frequency * (t + .006 * pitchDrop)) * Math.exp(-t / decay)
    const shell = Math.sin(turn * frequency * 2.37 * t) * Math.exp(-t / (decay * .42))
    return strength * (1 - Math.exp(-t / .001)) * (.74 * pressure + .26 * shell)
  })
}

function crack(samples, noise, start, strength, pitch, decayMs) {
  const decay = decayMs / 1000
  const upper = 1 - Math.exp(-turn * Math.min(11_500, pitch * 2.2) / sampleRate)
  const lower = 1 - Math.exp(-turn * pitch * .22 / sampleRate)
  let fast = 0
  let slow = 0
  add(samples, start, decayMs * 6, t => {
    fast += upper * (noise() - fast)
    slow += lower * (fast - slow)
    const fracture = 1.55 * (fast - slow) * Math.exp(-t / (decay * .34))
    // Uneven, differently damped modes produce short ice and stone resonances.
    const ring = .51 * Math.sin(turn * pitch * t) * Math.exp(-t / decay)
      + .22 * Math.sin(turn * pitch * 1.784 * t) * Math.exp(-t / (decay * .64))
      + .10 * Math.sin(turn * pitch * 2.671 * t) * Math.exp(-t / (decay * .36))
    return strength * (1 - Math.exp(-t / .00032)) * (fracture + ring)
  })
}

function scrape(samples, noise, start, strength, lengthMs) {
  const duration = lengthMs / 1000
  let grit = 0
  let surface = 0
  let pressure = 0
  add(samples, start, lengthMs, t => {
    grit += .34 * (noise() - grit)
    surface += .064 * (grit - surface)
    pressure += .009 * (noise() - pressure)
    const fraction = t / duration
    const contact = Math.min(1, t / .004) * (1 - fraction) ** 2
    const grains = .66 + .18 * Math.sin(turn * 48 * t) + .16 * Math.sin(turn * 79 * t)
    return strength * contact * grains * (1.2 * (grit - surface) + 1.6 * pressure)
  })
}

const effects = {
  light: {
    length: 195, peak: .49, thuds: [[0, .66, 171, 23]], rub: [[0, .5, 70]],
    cracks: [[1, .75, 2330, 11], [7, .42, 1270, 12], [21, .31, 3110, 8], [47, .14, 1765, 19]],
  },
  burst: {
    length: 82, peak: .33, thuds: [[0, .25, 226, 12]],
    cracks: [[0, .94, 3180, 7], [4, .6, 1700, 6], [12, .24, 3880, 5], [23, .1, 2420, 7]],
  },
  freeze: {
    length: 325, peak: .44, thuds: [[0, .38, 163, 28], [48, .19, 124, 34]], rub: [[3, .32, 178]],
    cracks: [[0, .61, 1550, 11], [12, .51, 2100, 16], [28, .37, 1837, 11], [43, .4, 2580, 14],
      [65, .36, 2351, 18], [84, .63, 2880, 16], [103, .29, 1724, 20], [131, .32, 3150, 23],
      [163, .19, 2431, 18], [205, .16, 1540, 20]],
  },
  spike: {
    length: 330, peak: .58, thuds: [[0, 1, 111, 43], [24, .46, 88, 49], [86, .2, 153, 31]],
    rub: [[0, .84, 142], [46, .49, 100]],
    cracks: [[0, .56, 871, 12], [13, .84, 1210, 20], [33, .43, 1856, 18], [61, .54, 2140, 15],
      [79, .26, 1430, 21], [126, .21, 2630, 25], [167, .18, 1640, 21]],
  },
  slide: {
    length: 217, peak: .42, thuds: [[2, .53, 142, 28]],
    rub: [[0, 1.01, 122], [29, .54, 123], [61, .23, 94]],
    cracks: [[5, .47, 1350, 11], [19, .37, 2130, 12], [41, .15, 1790, 15],
      [68, .24, 2660, 13], [87, .17, 1900, 14]],
  },
  'slide-slash': {
    length: 263, peak: .55, thuds: [[0, .75, 135, 30], [39, .54, 182, 24]],
    rub: [[0, .63, 88], [36, .58, 114]],
    cracks: [[0, .86, 2186, 12], [9, .37, 1380, 13], [30, .42, 2844, 11],
      [39, .88, 1950, 12], [47, .51, 1191, 16], [70, .32, 3380, 19], [101, .21, 1660, 19]],
  },
  ultimate: {
    length: 498, peak: .65, thuds: [[0, .96, 96, 59], [25, .61, 73, 62], [76, .34, 136, 46],
      [133, .22, 107, 52], [184, .15, 81, 43]], rub: [[0, .81, 185], [78, .64, 244], [189, .25, 198]],
    cracks: [[0, .83, 1691, 19], [13, .48, 936, 20], [34, .44, 2150, 20], [52, .59, 2516, 16],
      [67, .27, 3060, 24], [86, .55, 1432, 23], [116, .44, 2250, 23], [138, .5, 1860, 19],
      [168, .39, 2730, 27], [193, .21, 1810, 27], [224, .24, 2288, 30], [267, .21, 3120, 28],
      [313, .19, 1999, 27], [346, .12, 1520, 25]],
  },
  grab: {
    length: 324, peak: .63, thuds: [[0, 1.13, 118, 41], [16, .59, 79, 45]],
    rub: [[0, .75, 116], [42, .34, 133]],
    cracks: [[0, 1.04, 1080, 13], [5, .83, 1627, 18], [16, .7, 2071, 15],
      [29, .48, 2864, 12], [48, .44, 2523, 17], [66, .29, 1303, 16], [102, .21, 1920, 21]],
  },
}

for (const [index, [key, effect]] of Object.entries(effects).entries()) {
  const samples = new Float32Array(Math.round(effect.length * sampleRate / 1000))
  const noise = seededNoise(0x6ea412 + index * 179)
  for (const parameters of effect.thuds) body(samples, ...parameters)
  for (const parameters of effect.rub ?? []) scrape(samples, noise, ...parameters)
  for (const parameters of effect.cracks) crack(samples, noise, ...parameters)
  await writeImpact(`louise-impact-${key}`, samples, effect.peak)
}
