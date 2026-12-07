import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const root = new URL('../public/images/playground/frost-training/hd/', import.meta.url)
const output = new URL('sections/', root)
const tileWidth = 480
const tileHeight = 528
const maxColumns = 4
const bytesPerPixel = 4
const sectionThreshold = 8 * 1024 ** 2
const verifyOnly = process.argv.includes('--check')

const rgba = input => sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject:true })

async function writeChanged(url, bytes) {
  try {
    if ((await readFile(url)).equals(bytes)) return
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  await writeFile(url, bytes)
}

async function prepareSections(file) {
  const source = await readFile(new URL(file, root))
  const { width, height, hasAlpha } = await sharp(source).metadata()
  if (width % tileWidth || height % tileHeight || width * height * bytesPerPixel < sectionThreshold) return null
  if (!hasAlpha) throw new Error(`Missing transparency for ${file}`)

  const stem = file.slice(0, -'.webp'.length)
  const columns = width / tileWidth
  const rows = height / tileHeight
  const { data } = await rgba(source)
  const rowBytes = width * tileHeight * bytesPerPixel
  const rowLayout = { width, height:tileHeight, channels:bytesPerPixel }
  let sections = 0
  let bytes = 0

  for (let row = 0; row < rows; row++) {
    const pixels = data.subarray(row * rowBytes, (row + 1) * rowBytes)
    for (let column = 0; column < columns; column += maxColumns) {
      const sectionWidth = Math.min(maxColumns, columns - column) * tileWidth
      const filename = `${stem}--${row}-${column}.webp`
      const url = new URL(filename, output)
      const expected = await sharp(pixels, { raw:rowLayout })
        .extract({ left:column * tileWidth, top:0, width:sectionWidth, height:tileHeight }).raw().toBuffer()
      const packed = verifyOnly
        ? await readFile(url)
        : await sharp(expected, { raw:{ ...rowLayout, width:sectionWidth } })
          .webp({ lossless:true, exact:true, effort:5 }).toBuffer()
      const { data:actual, info } = await rgba(packed)
      if (info.width !== sectionWidth || info.height !== tileHeight || !actual.equals(expected)) {
        throw new Error(`RGBA mismatch for ${filename}`)
      }
      if (!verifyOnly) await writeChanged(url, packed)
      sections++
      bytes += packed.length
    }
  }

  return { file, sections, bytes }
}

if (!verifyOnly) await mkdir(output, { recursive:true })
const sources = (await readdir(root)).filter(file =>
  /^(louise|jacton)-.*\.webp$/.test(file) && !file.endsWith('-effects.webp')).sort()
const totals = { atlases:0, sections:0, bytes:0 }
for (const file of sources) {
  const result = await prepareSections(file)
  if (!result) continue
  console.log(result)
  totals.atlases++
  totals.sections += result.sections
  totals.bytes += result.bytes
}
console.log(totals)
