import assert from 'node:assert/strict'
import test from 'node:test'
import { createGuitarPdfDocument } from '../lib/guitar-pdf-document.mjs'

const jpeg = Buffer.from(`
/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/
2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/
8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABf/EABQRAQAAAAAAAAAAAAAAAAAAAAD/
2gAMAwEAAhEDEQA/AIIA4Gf/2Q==`, 'base64')
const pageImage = { bytes: jpeg, width: 1, height: 1 }

test('A4 guitar PDF records byte offsets and embeds each original JPEG stream in page order', async () => {
  const pdf = createGuitarPdfDocument([pageImage, pageImage])
  assert.equal(pdf.type, 'application/pdf')
  const bytes = Buffer.from(await pdf.arrayBuffer())
  const document = bytes.toString('latin1')
  assert.match(document, /^%PDF-1\.4\n%[^\x00-\x7f]{4}\n/)
  assert.match(document, /\/Type \/Pages \/Count 2 \/Kids \[5 0 R 8 0 R\]/)
  assert.equal([...document.matchAll(/\/MediaBox \[0 0 595\.28 841\.89\]/g)].length, 2)
  assert.match(document, /595\.28 0 0 595\.28 0 123\.305 cm\n\/Score Do/)

  const xrefOffset = Number(document.match(/\nstartxref\n(\d+)\n%%EOF\n$/)[1])
  const [xref, range, free, ...entries] = document.slice(xrefOffset).split('\n')
  assert.equal(xref, 'xref')
  assert.equal(range, '0 9')
  assert.equal(free, '0000000000 65535 f ')
  for (let index = 0; index < 8; index++) {
    assert.match(entries[index], /^\d{10} 00000 n $/)
    const objectOffset = Number(entries[index].slice(0, 10))
    assert.ok(document.startsWith(`${index + 1} 0 obj\n`, objectOffset))
  }

  const images = [...document.matchAll(/\/DCTDecode \/Length (\d+) >>\nstream\n/g)]
  assert.equal(images.length, 2)
  for (const image of images) {
    const start = image.index + image[0].length
    const end = start + Number(image[1])
    assert.deepEqual(bytes.subarray(start, end), jpeg)
    assert.ok(document.startsWith('\nendstream\n', end))
  }
})

test('guitar PDF link escapes its URI, clips to the page and rejects other protocols', async () => {
  const rect = { x: -3, y: 10, width: 43, height: 20 }
  const pdf = createGuitarPdfDocument([{ ...pageImage, links: [
    { ...rect, url: 'https://example.test/악보(take-one)?path=a\\b' },
    { ...rect, url: 'file:///example' },
  ] }])
  const document = await pdf.text()
  assert.match(document, /\/Rect \[0 811\.89 40 831\.89\]/)
  assert.ok(document.includes('/URI (https://example.test/%EC%95%85%EB%B3%B4\\(take-one\\)?path=a\\\\b)'))
  assert.match(document, /\/Annots \[5 0 R\]/)
  assert.ok(!document.includes('file:///example'))
})
