import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import {
  FROST_DIRECTIONAL_SKILLS, FROST_DIRECTIONAL_SKILL_TRANSITIONS, frostDirectionalSkillTile,
} from '../lib/playground-frost-illustration.mjs'

const root = new URL('../public/', import.meta.url)
const verifyOnly = process.argv.includes('--check')
const { row } = frostDirectionalSkillTile('light', 0, 1)
if (row !== 0) throw new Error('The opening sword is expected in row 0')

const atlases = [
  [FROST_DIRECTIONAL_SKILLS, 'louise-opening-sword.webp'],
  [FROST_DIRECTIONAL_SKILL_TRANSITIONS, 'louise-opening-sword-inbetweens.webp'],
]

for (const [art, filename] of atlases) {
  const sourceUrl = new URL(art.url.slice(1), root)
  const outputUrl = new URL(filename, sourceUrl)
  const source = await readFile(sourceUrl)
  const width = art.tileWidth * art.columns, height = art.tileHeight
  const metadata = await sharp(source).metadata()
  if (!metadata.hasAlpha || metadata.width !== width || metadata.height !== height * art.rows) {
    throw new Error(`Unexpected atlas dimensions for ${art.url}`)
  }

  const expected = await sharp(source).extract({ left:0, top:row * height, width, height })
    .ensureAlpha().raw().toBuffer()
  if (!verifyOnly) {
    const packed = await sharp(expected, { raw:{ width, height, channels:4 } })
      .webp({ lossless:true, exact:true, effort:5 }).toBuffer()
    await writeFile(outputUrl, packed)
  }

  const saved = await readFile(outputUrl)
  const { data, info } = await sharp(saved).ensureAlpha().raw().toBuffer({ resolveWithObject:true })
  if (info.width !== width || info.height !== height || !data.equals(expected)) {
    throw new Error(`RGBA mismatch for ${filename}`)
  }
  console.log({ filename, width, height, bytes:saved.length })
}
