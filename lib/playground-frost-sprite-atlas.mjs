import { FROST_RULES } from './playground-frost.mjs'

const { skills } = FROST_RULES
const { windup: release, packetInterval, duration: burstDuration } = skills.burst
const { windup: contact, duration: bladeDuration } = skills.light

function evenlySpaced(duration, count) {
  return Array.from({ length:count }, (_,index)=>duration*index/(count-1))
}

// Include the anticipation peak, contact and recoil poses even when the action
// lasts less than a quarter of a second.
const samples = {
  ready: [0],
  walk: evenlySpaced(Math.PI*2/.016,9).slice(0,-1),
  light: [0,contact*.29,contact*.56,contact-10,contact,contact+38,bladeDuration-65,bladeDuration],
  burst: [0,release*.34,release*.69,release*.85,release,release+10,release+packetInterval-9,
    release+packetInterval,release+packetInterval+10,release+2*packetInterval-9,
    release+2*packetInterval,release+2*packetInterval+10,burstDuration-100,burstDuration],
  freeze: evenlySpaced(skills.freeze.duration,8),
  spike: evenlySpaced(skills.spike.duration,8),
  slide: evenlySpaced(skills.slide.duration,8),
  ultimate: evenlySpaced(skills.ultimate.duration,9),
  hurt: evenlySpaced(FROST_RULES.player.hitStun,4),
  ko: [0],
}
const columns = 24
const tileWidth = 160
const tileHeight = 176
const directions = 8
let poseCount = 0

const clips = Object.fromEntries(Object.entries(samples).map(([name,times])=>{
  const clip = Object.freeze({ offset:poseCount, times:Object.freeze(times) })
  poseCount += times.length
  return [name,clip]
}))

export const FROST_SPRITE_ATLAS = Object.freeze({
  url:'/images/playground/frost-training/scout-atlas.webp',
  tileWidth, tileHeight, columns, rows:Math.ceil(poseCount*directions/columns), directions,
  walkCycle:Math.PI*2/.016, clips:Object.freeze(clips),
})

export const FROST_SPRITE_TILE_WIDTH = tileWidth
export const FROST_SPRITE_TILE_HEIGHT = tileHeight
export const FROST_SPRITE_WIDTH = columns*tileWidth
export const FROST_SPRITE_HEIGHT = FROST_SPRITE_ATLAS.rows*tileHeight

export function frostSpriteTile(mode, elapsedMs, headingRadians) {
  const clip = FROST_SPRITE_ATLAS.clips[mode] ?? FROST_SPRITE_ATLAS.clips.ready
  const time = mode==='walk' ? elapsedMs%FROST_SPRITE_ATLAS.walkCycle : elapsedMs
  const pose = Math.max(0, clip.times.findLastIndex(sample=>sample<=time))
  const angle = Math.round(headingRadians*directions/(Math.PI*2))%directions
  const index = (clip.offset+pose)*directions+(angle+directions)%directions
  return { col:index%columns, row:Math.floor(index/columns) }
}
