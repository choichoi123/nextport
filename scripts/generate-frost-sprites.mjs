// Render the original Frostline scout to WebP with an installed headless
// Chromium browser. Pass the executable path as the first argument if needed.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { FROST_SPRITE_ATLAS } from '../lib/playground-frost-sprite-atlas.mjs'

const launch = promisify(execFile)
const root = new URL('../',import.meta.url)

function bakeInBrowser(createBaker,atlas) {
  const status = document.getElementById('result')
  try {
    const { tileWidth, tileHeight, columns, rows, directions } = atlas
    const canvas = document.createElement('canvas')
    canvas.width = columns*tileWidth
    canvas.height = rows*tileHeight
    const context = canvas.getContext('2d',{ willReadFrequently:true })
    const source = document.createElement('canvas')
    const baker = createBaker(source)
    let frames = 0
    try {
      for (const [mode,clip] of Object.entries(atlas.clips)) {
        for (const time of clip.times) {
          for (let direction=0; direction<directions; direction++) {
            baker.render(mode,time,Math.PI*2*direction/directions)
            const col = frames%columns, row = Math.floor(frames/columns)
            context.drawImage(source,col*tileWidth,row*tileHeight,tileWidth,tileHeight)
            frames++
          }
        }
      }
    } finally {
      baker.dispose()
    }

    const alpha = context.getImageData(0,0,canvas.width,canvas.height).data
    let margin = Math.min(tileWidth,tileHeight)
    for (let i=0; i<frames; i++) {
      const x0 = i%columns*tileWidth, y0 = Math.floor(i/columns)*tileHeight
      let visible = false
      for (let y=0; y<tileHeight; y++) for (let x=0; x<tileWidth; x++) {
        const opacity = alpha[4*((y+y0)*canvas.width+x+x0)+3]
        if (opacity < 16) continue
        visible = true
        margin = Math.min(margin,x,y,tileWidth-1-x,tileHeight-1-y)
      }
      if (!visible) throw new Error(`Blank sprite frame ${i}`)
      if (margin<1) throw new Error(`Clipped sprite frame ${i}`)
    }

    status.dataset.frames = String(frames)
    status.dataset.margin = String(margin)
    status.textContent = canvas.toDataURL('image/webp',.92)
  } catch (error) {
    status.textContent = String(error.stack ?? error)
  }
}

const windowsBrowser = [
  [process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'],
  [process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'],
].filter(([directory])=>directory).map(([directory,file])=>join(directory,file)).find(existsSync)
const browser = process.argv[2] ?? windowsBrowser ?? 'chromium'
const scratchRoot = await realpath(tmpdir())
const scratch = await mkdtemp(join(scratchRoot,'frost-sprite-'))
const page = join(scratch,'bake.html')
const moduleUrl = path=>JSON.stringify(new URL(path,root).href)
const imports = { imports:{
  three:new URL('node_modules/three/build/three.module.js',root).href,
  'three/addons/':new URL('node_modules/three/examples/jsm/',root).href,
} }

try {
  await writeFile(page,`<!doctype html><meta charset="utf-8">
<pre id="result">Preparing sprite bake</pre>
<script type="importmap">${JSON.stringify(imports)}</script>
<script type="module">
import { createFrostSpriteBaker } from ${moduleUrl('lib/playground-frost-scene.mjs')}
import { FROST_SPRITE_ATLAS } from ${moduleUrl('lib/playground-frost-sprite-atlas.mjs')}
(${bakeInBrowser.toString()})(createFrostSpriteBaker,FROST_SPRITE_ATLAS)
</script>`)
  const { stdout, stderr } = await launch(browser,[
    '--headless','--disable-background-networking','--enable-unsafe-swiftshader','--use-angle=swiftshader',
    '--allow-file-access-from-files',`--user-data-dir=${join(scratch,'profile')}`,
    '--virtual-time-budget=8000','--dump-dom',pathToFileURL(page).href,
  ],{ windowsHide:true,maxBuffer:20*1024*1024,timeout:150000 })
  const result = stdout.match(/<pre id="result" data-frames="(\d+)" data-margin="(\d+)">data:image\/webp;base64,([\w+/=]+)<\/pre>/)
  if (!result) {
    const reason = stdout.match(/<pre id="result"[^>]*>([^<]*)/)?.[1]
    throw new Error(`Sprite generation failed: ${reason ?? 'no image received'}\n${stderr.trim()}`)
  }
  const [,frames,margin,base64] = result
  const output = fileURLToPath(new URL(`public${FROST_SPRITE_ATLAS.url}`,root))
  const pixels = Buffer.from(base64,'base64')
  await mkdir(dirname(output),{ recursive:true })
  await writeFile(output,pixels)
  console.log(`${frames} frames, ${margin}px minimum edge margin, ${Math.round(pixels.length/1024)} KiB WebP`)
} finally {
  const verified = await realpath(scratch)
  if (verified===scratch && dirname(verified)===scratchRoot) {
    await rm(verified,{ recursive:true,force:true,maxRetries:3,retryDelay:200 })
  }
}
