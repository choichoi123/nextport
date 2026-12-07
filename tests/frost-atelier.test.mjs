import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Texture, Vector3 } from 'three'
import { buildFrostFigure, loadFrostFigure } from '../lib/frost-atelier.mjs'
import { setBodyFit } from '../lib/frost-atelier-fit.mjs'

function checkSurface(mesh) {
  const { attributes, index } = mesh.geometry
  assert.ok(index.count > 0 && index.count % 3 === 0)
  assert.ok(index.array.every(i => i < attributes.position.count))
  for (const attr of Object.values(attributes)) {
    assert.equal(attr.count, attributes.position.count)
    assert.ok(attr.array.every(Number.isFinite))
  }
  if (mesh.material.map) assert.ok(attributes.uv)
  if (attributes.color) assert.ok(attributes.color.array.every(c => c >= 0 && c <= 1))
  const n = attributes.normal
  for (let i = 0; i < n.count; i++) {
    assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < .001, mesh.name)
  }
  return index.count / 3
}

// Measure each boot at ground level in metres, independent of gallery framing.
function footprints(body) {
  body.updateWorldMatrix(true, true)
  const sides = [new Box3(), new Box3()], p = new Vector3()
  for (const mesh of body.children) {
    const vertices = mesh.geometry.attributes.position
    for (let i = 0; i < vertices.count; i++) {
      p.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld)
      if (p.y < .02) sides[p.x < 0 ? 0 : 1].expandByPoint(p)
    }
  }
  for (const side of sides) assert.ok(Math.abs(side.min.y) < .005)
  return sides
}

for (const [id, height] of [['louise', 1.78], ['jacton', 1.87]]) {
  test(id + ' is a full-sized static model with UV-mapped skin and GLB-compatible geometry', () => {
    const map = new Texture()
    const figure = buildFrostFigure(id, map)
    const bounds = new Box3().setFromObject(figure, true)
    assert.ok(Math.abs(bounds.min.y) < .005)
    assert.ok(Math.abs(bounds.max.y - height) < .03)
    const head = figure.getObjectByName('Head')
    assert.equal(head.getObjectByName('Face').material.map, map)
    assert.ok(head.getObjectByName('Hair').material.map)
    let draws = 0, faces = 0
    figure.traverse(mesh => {
      if (!mesh.isMesh) return
      draws++
      faces += checkSurface(mesh)
    })
    assert.ok(draws < 32 && faces < 300000)
  })

  test(id + ' swaps gallery fits in place without moving the portrait or feet', () => {
    const skin = new Texture()
    const figure = buildFrostFigure(id, skin, 'tailored')
    const body = figure.children.find(child => child.name !== 'Portrait')
    const feet = footprints(body)
    const face = figure.getObjectByName('Face')
    const faceGeometry = face.geometry, faceMaterial = face.material
    const facePoints = faceGeometry.attributes.position.array.slice()
    const parts = body.children.map(mesh => ({
      mesh, tailored: mesh.geometry, material: mesh.material,
    }))
    for (const { mesh } of parts) checkSurface(mesh)
    setBodyFit(figure, 'original')
    assert.deepEqual(footprints(body), feet)
    for (const part of parts) part.original = part.mesh.geometry
    assert.ok(parts.some(({ tailored, original }) => {
      const a = tailored.attributes.position.array, b = original.attributes.position.array
      return a.length !== b.length || a.some((value, i) => value !== b[i])
    }))
    for (const fit of ['original', 'tailored', 'original', 'tailored']) {
      setBodyFit(figure, fit)
      assert.equal(body.parent, figure)
      for (const [i, part] of parts.entries()) {
        assert.equal(body.children[i], part.mesh)
        assert.equal(part.mesh.material, part.material)
        assert.equal(part.mesh.geometry, part[fit])
      }
      assert.equal(figure.getObjectByName('Face'), face)
      assert.equal(face.geometry, faceGeometry)
      assert.equal(face.material, faceMaterial)
      assert.equal(face.material.map, skin)
      assert.deepEqual(face.geometry.attributes.position.array, facePoints)
    }
  })
}

test('unknown figure IDs never load a texture or show a fallback character', async () => {
  await assert.rejects(loadFrostFigure('other'), /Unknown Frostline/)
})
