import { writeFile } from 'node:fs/promises'

export const sampleRate = 32_000
export const turn = 2 * Math.PI
const output = new URL('../../public/audio/playground/frost-training/', import.meta.url)

export function seededNoise(seed) {
  let state = seed
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 0x80000000 - 1
  }
}

export function add(samples, startMs, lengthMs, render) {
  const start = Math.round(startMs * sampleRate / 1000)
  const end = Math.min(samples.length, start + Math.round(lengthMs * sampleRate / 1000))
  for (let i = start; i < end; i++) {
    samples[i] += render((i - start) / sampleRate)
  }
}

export function writeImpact(name, samples, peak) {
  const wave = Buffer.alloc(44 + samples.length * 2)
  wave.write('RIFF')
  wave.writeUInt32LE(wave.length - 8, 4)
  wave.write('WAVEfmt ', 8)
  wave.writeUInt32LE(16, 16)
  wave.writeUInt16LE(1, 20) // PCM
  wave.writeUInt16LE(1, 22) // Mono
  wave.writeUInt32LE(sampleRate, 24)
  wave.writeUInt32LE(sampleRate * 2, 28)
  wave.writeUInt16LE(2, 32)
  wave.writeUInt16LE(16, 34)
  wave.write('data', 36)
  wave.writeUInt32LE(samples.length * 2, 40)

  let max = 0
  let previousSample = 0
  let filtered = 0
  const highPass = Math.exp(-turn * 37 / sampleRate)
  const release = .018 * sampleRate
  for (let i = 0; i < samples.length; i++) {
    filtered = highPass * (filtered + samples[i] - previousSample)
    previousSample = samples[i]
    samples[i] = filtered * Math.min(1, (samples.length - 1 - i) / release)
    max = Math.max(max, Math.abs(samples[i]))
  }
  for (let i = 0; i < samples.length; i++) {
    wave.writeInt16LE(Math.round(samples[i] / max * peak * 32767), 44 + 2 * i)
  }
  return writeFile(new URL(`${name}.wav`, output), wave)
}
