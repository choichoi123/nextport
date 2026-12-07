import { Group, Mesh, SRGBColorSpace, TextureLoader } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildPortrait } from './frost-atelier-head.mjs'
import { addGalleryBody } from './frost-atelier-fit.mjs'

// All tresses share the head transform. Keep the portrait independently
// editable in GLB, without a separate draw call for each lock.
export function batchHair(head) {
  const pieces = head.children.filter(part => part.name === 'Hairline' || part.name === 'Tress')
  const hair = new Mesh(mergeGeometries(pieces.map(part => part.geometry)), pieces[0].material)
  hair.name = 'Hair'
  for (const p of pieces) {
    head.remove(p)
    p.geometry.dispose()
  }
  head.add(hair)
}

function checkId(id) {
  if (id !== 'louise' && id !== 'jacton') throw Error('Unknown Frostline figure')
}

export function buildFrostFigure(id, skin, fit = 'original') {
  checkId(id)
  const male = id === 'jacton'
  const figure = new Group()
  figure.name = male ? 'Jacton' : 'Louise'
  const portrait = buildPortrait(male, skin)
  const head = portrait.children[0]
  head.name = 'Head'
  batchHair(head)
  figure.add(portrait)
  addGalleryBody(figure, male, fit)
  figure.traverse(node => {
    if (node.isMesh) node.castShadow = node.receiveShadow = true
  })
  return figure
}

export async function loadFrostFigure(id, fit = 'tailored') {
  checkId(id)
  const skin = await new TextureLoader().loadAsync('/images/playground/frost-atelier/' + id + '.jpg')
  skin.name = id + '-skin'
  skin.userData.mimeType = 'image/jpeg'
  skin.colorSpace = SRGBColorSpace
  skin.anisotropy = 4
  try {
    return buildFrostFigure(id, skin, fit)
  } catch (error) {
    skin.dispose()
    throw error
  }
}
