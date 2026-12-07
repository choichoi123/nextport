import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { FROST_HIGH_POSE_ROWS } from '../lib/playground-frost-art-quality.mjs'

// The manifest describes local masters using their original 320×352 placements.
// A cell without a master is resized directly from the matching standard sprite.
const manifestPath = process.argv[2]
if (!manifestPath) throw new Error('Usage: node scripts/generate-frost-hd-poses.mjs <source-manifest.json>')
const masters = JSON.parse(await readFile(manifestPath, 'utf8'))
const root = new URL('../public/images/playground/frost-training/', import.meta.url)
const output = new URL('hd/', root)
const cellWidth = 320
const cellHeight = 352
const scale = 1.5
const hdWidth = cellWidth * scale
const hdHeight = cellHeight * scale

const hash = bytes=>createHash('sha256').update(bytes).digest('hex')
const rgba = input=>sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject:true })

async function writeChanged(url, bytes) {
  try {
    if ((await readFile(url)).equals(bytes)) return
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  await writeFile(url, bytes)
}

function getSilhouette(image, left, top) {
  const { data, info:{ width, channels } } = image
  const mask = new Uint8Array(cellWidth * cellHeight)
  let bottom = 0, margin = Math.min(cellWidth, cellHeight), area = 0
  for (let y = 0; y < cellHeight; y++) {
    for (let x = 0; x < cellWidth; x++) {
      if (data[((top + y) * width + left + x) * channels + 3] < 96) continue
      mask[y * cellWidth + x] = 1
      bottom = y + 1
      margin = Math.min(margin, x, y, cellWidth - 1 - x, cellHeight - 1 - y)
      area++
    }
  }
  return { mask, bottom, margin, area }
}

function overlap(before, after) {
  let shared = 0
  for (let i = 0; i < before.mask.length; i++) shared += before.mask[i] & after.mask[i]
  const union = before.area + after.area - shared
  return union ? shared / union : 1
}

async function packCell(standard, row, column, master) {
  if (!master) {
    const crop = { left:column * cellWidth, top:row * cellHeight, width:cellWidth, height:cellHeight }
    const input = await sharp(standard).extract(crop)
      .resize(hdWidth, hdHeight, { fit:'fill', kernel:'cubic' }).png().toBuffer()
    return { input, left:0, top:0 }
  }
  const { path, crop, placement, clearFringeThreshold } = master
  const left = Math.round(placement.left * scale), top = Math.round(placement.top * scale)
  const width = Math.round(placement.width * scale), height = Math.round(placement.height * scale)
  if (left < 0 || top < 0 || left + width > hdWidth || top + height > hdHeight) {
    throw new Error(`Master cell does not fit ${column},${row}`)
  }
  let drawing = sharp(path).extract(crop)
  if (clearFringeThreshold) {
    const { data, info } = await drawing.ensureAlpha().raw().toBuffer({ resolveWithObject:true })
    for (let i = 3; i < data.length; i += info.channels) {
      if (data[i] <= clearFringeThreshold) data[i] = 0
    }
    drawing = sharp(data, { raw:{ width:info.width, height:info.height, channels:info.channels } })
  }
  const input = await drawing.resize(width, height, { fit:'fill', kernel:'lanczos3' }).png().toBuffer()
  return { input, left, top }
}

async function packAtlas(name, rows) {
  const source = new URL(`${name}.webp`, root)
  const standard = await readFile(source)
  const { width, height, hasAlpha } = await sharp(standard).metadata()
  if (!hasAlpha || width % cellWidth || height % cellHeight || rows.some(row=>row * cellHeight >= height)) {
    throw new Error(`Unexpected standard atlas layout for ${name}`)
  }
  const columns = width / cellWidth
  const composites = []
  let native = 0
  for (const [packedRow, sourceRow] of rows.entries()) {
    for (let column = 0; column < columns; column++) {
      const master = masters[name]?.[`${sourceRow}:${column}`]
      const tile = await packCell(standard, sourceRow, column, master)
      composites.push({ input:tile.input, left:column * hdWidth + tile.left, top:packedRow * hdHeight + tile.top })
      if (master) native++
    }
  }

  const background = { r:0, g:0, b:0, alpha:0 }
  const packedWidth = columns * hdWidth, packedHeight = rows.length * hdHeight
  const atlas = await sharp({ create:{ width:packedWidth, height:packedHeight, channels:4, background } })
    .composite(composites).webp({ quality:92, alphaQuality:100, smartSubsample:true, effort:5 }).toBuffer()
  const checked = await sharp(atlas).metadata()
  if (!checked.hasAlpha || checked.width !== packedWidth || checked.height !== packedHeight) {
    throw new Error(`Unexpected high-density atlas layout for ${name}`)
  }

  const basePixels = await rgba(standard)
  const comparison = await sharp(atlas).resize(width, rows.length * cellHeight).ensureAlpha().raw()
    .toBuffer({ resolveWithObject:true })
  let minOverlap = 1, maxFootDelta = 0
  for (const [packedRow, sourceRow] of rows.entries()) {
    for (let column = 0; column < columns; column++) {
      const before = getSilhouette(basePixels, column * cellWidth, sourceRow * cellHeight)
      const after = getSilhouette(comparison, column * cellWidth, packedRow * cellHeight)
      const fit = overlap(before, after), footDelta = Math.abs(before.bottom - after.bottom)
      if (fit < .9 || footDelta > 3 || after.margin < Math.min(1, before.margin)) {
        throw new Error(`Unsafe ${name} cell ${sourceRow}:${column}: overlap ${fit}, foot shift ${footDelta}`)
      }
      minOverlap = Math.min(minOverlap, fit)
      maxFootDelta = Math.max(maxFootDelta, footDelta)
    }
  }
  if (hash(standard) !== hash(await readFile(source))) throw new Error(`Standard atlas changed during packing: ${name}`)
  await writeChanged(new URL(`${name}.webp`, output), atlas)
  return { name, cells:composites.length, native, packedWidth, packedHeight, bytes:atlas.length, minOverlap, maxFootDelta }
}

await mkdir(output, { recursive:true })
for (const [name, rows] of Object.entries(FROST_HIGH_POSE_ROWS)) console.log(await packAtlas(name, rows))
