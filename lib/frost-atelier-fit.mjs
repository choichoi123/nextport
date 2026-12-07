import { buildLouiseBody } from './frost-atelier-louise.mjs'
import { buildJactonBody } from './frost-atelier-jacton.mjs'

// Gallery only. Keep one live body and material set so framing, skin and
// exported GLB stay identical to the viewed model. Lazily cut the other fit.
const fitting = new WeakMap()

export function addGalleryBody(figure, male, fit) {
  const make = style => {
    const options = { tailored: style === 'tailored' }
    return male ? buildJactonBody(undefined, options) : buildLouiseBody(options)
  }
  const body = make(fit)
  figure.add(body)
  fitting.set(figure, { make, body, fit, spare: null })
}

export function setBodyFit(figure, fit) {
  const entry = fitting.get(figure)
  if (!entry || fit === entry.fit || !['original', 'tailored'].includes(fit)) return
  if (!entry.spare) {
    const alternate = entry.make(fit)
    entry.spare = alternate.children.map(mesh => mesh.geometry)
    const unused = new Set()
    for (const { material } of alternate.children) {
      unused.add(material)
      for (const slot of Object.values(material)) if (slot?.isTexture) unused.add(slot)
    }
    for (const resource of unused) resource.dispose()
  }
  entry.body.children.forEach((mesh, i) => {
    const previous = mesh.geometry
    mesh.geometry = entry.spare[i]
    entry.spare[i] = previous
    previous.dispose() // Drop GPU buffers only. Keep CPU data for instant undo.
  })
  entry.fit = fit
}
