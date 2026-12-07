import assert from 'node:assert/strict'
import test from 'node:test'
import { LinearMipmapLinearFilter, MirroredRepeatWrapping, PerspectiveCamera, Scene, Texture, TextureLoader, Vector3 } from 'three'
import { createFrostEffects } from '../lib/playground-frost-effects.mjs'
import { louiseProfileAtlases, louiseProfileTiles } from '../lib/playground-frost-louise-effects-art.mjs'
import { createFrost, stepFrost } from '../lib/playground-frost.mjs'

test('Defrost keeps its side artwork pinned to the original wrist through a turning cancel', async t => {
  const side = new Texture({ width: 1536, height: 512 })
  const opposite = new Texture({ width: 1536, height: 512 })
  t.mock.method(TextureLoader.prototype, 'loadAsync', async url => {
    if (url === louiseProfileAtlases.side) return side
    if (url === louiseProfileAtlases.other) return opposite
    if (url.endsWith('ice-blades-painted.webp')) return new Texture({ width: 384, height: 192 })
    if (url.endsWith('jacton-ice-effects.webp')) return new Texture({ width: 1280, height: 640 })
    return new Texture({ width: 1024, height: 512 })
  })

  const scene = new Scene()
  const effects = createFrostEffects(scene)
  t.after(() => effects.dispose())
  assert.equal(await effects.loadArt(), true)

  const defrost = stepFrost(createFrost('charge', { passiveRival: true }), 400, { action: 'defrost' })
  const left = new Vector3(defrost.player.x - .34, 1.45, defrost.player.z - .36)
  const camera = new PerspectiveCamera()
  const crystal = scene.getObjectByName('frost-fx-defrost-glove')
  const art = crystal.material.userData.louiseProfiles
  assert.equal(art.tile, louiseProfileTiles.defrost)

  for (const [x, z, weights] of [[0, 4, [0, 0]], [4, 0, [1, 0]], [0, -4, [0, 1]]]) {
    camera.position.set(defrost.player.x + x, 2, defrost.player.z + z)
    effects.update(defrost, { camera, hands: { left } })
    assert.ok(crystal.visible)
    assert.deepEqual(crystal.position.toArray(), left.toArray())
    assert.deepEqual([art.sideWeight.value, art.otherWeight.value], weights)
    assert.strictEqual(art.sideAtlas.value, side)
    assert.strictEqual(art.otherAtlas.value, opposite)
  }

  const next = stepFrost(defrost, 0, { action: 'light', actionYaw: Math.PI / 2 })
  assert.equal(next.player.mode, 'light')
  camera.position.set(defrost.player.x + 4, 2, defrost.player.z)
  effects.update(next, {
    camera, louiseFacing: Math.PI / 2,
    hands: { defrostExit: { left, progress: .5, opacity: .4, yaw: defrost.player.yaw } },
  })
  assert.deepEqual([art.sideWeight.value, art.otherWeight.value], [1, 0])
  assert.deepEqual(crystal.position.toArray(), left.toArray())
  assert.ok(crystal.visible && crystal.material.opacity < .5)

  effects.update(next, { camera })
  assert.equal(crystal.visible, false)
})

test('HD effects retain independent profile UVs and restore standard textures on tier-down', async t => {
  const dimensions = {
    'ice-effects.webp': [1024, 512], 'hd/ice-effects.webp': [1536, 768],
    'jacton-ice-effects.webp': [1280, 640], 'hd/jacton-ice-effects.webp': [1920, 960],
    'louise-ice-side-effects.webp': [1536, 512], 'hd/louise-ice-side-effects.webp': [2304, 768],
    'louise-ice-opposite-effects.webp': [1536, 512], 'hd/louise-ice-opposite-effects.webp': [2304, 768],
    'permafrost-ice-field.webp': [768, 768], 'hd/permafrost-ice-field.webp': [1152, 1152],
  }
  const loaded = new Map()
  t.mock.method(TextureLoader.prototype, 'loadAsync', async url => {
    const name = url.split('/frost-training/')[1]
    if (!dimensions[name]) throw new Error('Texture unavailable')
    const [width, height] = dimensions[name]
    const texture = new Texture({ width, height })
    loaded.set(name, texture)
    return texture
  })

  const scene = new Scene()
  const effects = createFrostEffects(scene)
  t.after(() => effects.dispose())
  assert.equal(await effects.loadArt(), true)
  assert.ok([...loaded.keys()].every(name => !name.startsWith('hd/')))

  const hammer = scene.getObjectByName('frost-fx-ice-hammer')
  const iceberg = scene.getObjectByName('frost-fx-iceberg')
  const storm = scene.getObjectByName('frost-fx-permafrost-field').material.uniforms
  const fan = scene.getObjectByName('frost-fx-dry-ice-field').material.uniforms
  const profile = scene.getObjectByName('frost-fx-defrost-glove').material.userData.louiseProfiles
  const camera = new PerspectiveCamera()
  camera.position.set(4, 2, 2)
  const state = stepFrost(createFrost('charge', { passiveRival:true }), 400, { action:'defrost' })
  const draw = () => effects.update(state, { camera, hands:{ left:new Vector3(-.34, 1.45, 4.64) } })
  draw()
  const standardSideRect = profile.sideUvRect.toArray()
  const standardOtherRect = profile.otherUvRect.toArray()

  await effects.setHighArt(true, texture => texture !== loaded.get('hd/louise-ice-opposite-effects.webp'))
  draw()
  assert.equal(hammer.material.map.image.width, 1536)
  assert.equal(iceberg.material.map.image.width, 1920)
  assert.strictEqual(storm.stormIceTile.value, loaded.get('hd/permafrost-ice-field.webp'))
  assert.strictEqual(fan.stormIceTile.value, storm.stormIceTile.value)
  assert.equal(storm.stormIceTile.value.wrapS, MirroredRepeatWrapping)
  assert.equal(storm.stormIceTile.value.wrapT, MirroredRepeatWrapping)
  assert.equal(storm.stormIceTile.value.minFilter, LinearMipmapLinearFilter)
  assert.strictEqual(profile.sideAtlas.value, loaded.get('hd/louise-ice-side-effects.webp'))
  assert.strictEqual(profile.otherAtlas.value, loaded.get('louise-ice-opposite-effects.webp'))
  assert.ok(profile.sideWeight.value > 0 && profile.otherWeight.value > 0)
  assert.ok(Math.abs(profile.sideUvRect.y - 1 / 768) < 1e-10)
  assert.deepEqual(profile.otherUvRect.toArray(), standardOtherRect)

  await effects.setHighArt(false)
  draw()
  assert.equal(hammer.material.map.image.width, 1024)
  assert.equal(iceberg.material.map.image.width, 1280)
  assert.strictEqual(storm.stormIceTile.value, loaded.get('permafrost-ice-field.webp'))
  assert.strictEqual(fan.stormIceTile.value, storm.stormIceTile.value)
  assert.strictEqual(profile.sideAtlas.value, loaded.get('louise-ice-side-effects.webp'))
  assert.deepEqual(profile.sideUvRect.toArray(), standardSideRect)
  assert.deepEqual(profile.otherUvRect.toArray(), standardOtherRect)
})
