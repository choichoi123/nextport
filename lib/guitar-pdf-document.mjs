export const GUITAR_PDF_PAGE_WIDTH = 595.28
export const GUITAR_PDF_PAGE_HEIGHT = 841.89

const encoder = new TextEncoder()
const binaryMarker = Uint8Array.of(0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a)
const point = value => Number(value.toFixed(3))

function linkAnnotation(link) {
  const { url, x, y, width, height } = link
  if (![x, y, width, height].every(Number.isFinite)) return null

  const left = Math.max(0, x)
  const right = Math.min(GUITAR_PDF_PAGE_WIDTH, x + width)
  const top = Math.max(0, y)
  const bottom = Math.min(GUITAR_PDF_PAGE_HEIGHT, y + height)
  if (left >= right || top >= bottom) return null

  let source
  try {
    source = new URL(url)
  } catch {
    return null
  }
  if (source.protocol !== 'https:' && source.protocol !== 'http:') return null

  const uri = source.href.replace(/[^\x21-\x7e]/gu, encodeURIComponent).replace(/[\\()]/g, '\\$&')
  const rect = [left, GUITAR_PDF_PAGE_HEIGHT - bottom, right, GUITAR_PDF_PAGE_HEIGHT - top]
  return `<< /Type /Annot /Subtype /Link /Rect [${rect.map(point).join(' ')}] /Border [0 0 0] /A << /S /URI /URI (${uri}) >> >>`
}

// Encodes RGB JPEGs from the browser canvas. Link rectangles use A4 points from the top left.
export function createGuitarPdfDocument(images) {
  if (!Array.isArray(images) || images.length === 0) throw new Error('A PDF needs at least one page.')

  const objects = [['<< /Type /Catalog /Pages 2 0 R >>'], []]
  const addObject = (...parts) => objects.push(parts)
  const pages = images.map(({ bytes, width, height, links = [] }, index) => {
    if (!(bytes instanceof Uint8Array) || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 ||
      !Number.isSafeInteger(width) || width < 1 || !Number.isSafeInteger(height) || height < 1) {
      throw new Error(`Invalid JPEG for PDF page ${index + 1}.`)
    }

    const image = addObject(
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`,
      bytes,
      '\nendstream',
    )
    const scale = Math.min(GUITAR_PDF_PAGE_WIDTH / width, GUITAR_PDF_PAGE_HEIGHT / height)
    const fittedWidth = width * scale
    const fittedHeight = height * scale
    const x = (GUITAR_PDF_PAGE_WIDTH - fittedWidth) / 2
    const y = (GUITAR_PDF_PAGE_HEIGHT - fittedHeight) / 2
    const drawing = encoder.encode(`q\n${point(fittedWidth)} 0 0 ${point(fittedHeight)} ${point(x)} ${point(y)} cm\n/Score Do\nQ\n`)
    const content = addObject(`<< /Length ${drawing.length} >>\nstream\n`, drawing, 'endstream')
    const annotations = []
    for (const link of links) {
      const annotation = linkAnnotation(link)
      if (annotation) annotations.push(`${addObject(annotation)} 0 R`)
    }
    const annots = annotations.length ? ` /Annots [${annotations.join(' ')}]` : ''
    const page = addObject(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${GUITAR_PDF_PAGE_WIDTH} ${GUITAR_PDF_PAGE_HEIGHT}] /Resources << /XObject << /Score ${image} 0 R >> >> /Contents ${content} 0 R${annots} >>`)
    return `${page} 0 R`
  })
  objects[1] = [`<< /Type /Pages /Count ${pages.length} /Kids [${pages.join(' ')}] >>`]

  const chunks = []
  let offset = 0
  function append(part) {
    const chunk = typeof part === 'string' ? encoder.encode(part) : part
    chunks.push(chunk)
    offset += chunk.length
  }

  append('%PDF-1.4\n')
  append(binaryMarker)
  const xref = ['0000000000 65535 f \n']
  for (const [index, parts] of objects.entries()) {
    xref.push(`${String(offset).padStart(10, '0')} 00000 n \n`)
    append(`${index + 1} 0 obj\n`)
    for (const part of parts) append(part)
    append('\nendobj\n')
  }
  const xrefOffset = offset
  append(`xref\n0 ${xref.length}\n${xref.join('')}trailer\n<< /Size ${xref.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`)

  return new Blob(chunks, { type: 'application/pdf' })
}
