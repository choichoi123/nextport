import assert from 'node:assert/strict'
import test from 'node:test'
import { createGuitarComparisonService, guitarComparisonHandler } from '../lib/guitar-comparison-server.mjs'

const url = 'https://youtu.be/i4TNs-BjiYE'
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jx9sAAAAASUVORK5CYII='
const env = { OPENAI_API_KEY: 'test-openai-key', GEMINI_API_KEY: 'test-gemini-key' }
const approved = async () => ({ license: 'permission', durationSeconds: 125 })
const request = (fields = {}) => ({ url, startSeconds: 17.2, endSeconds: 22.2,
  frames: [{ timeSeconds: 17.2, dataUrl: png }, { timeSeconds: 21, dataUrl: png }], ...fields })

const scan = (fields = {}) => ({ status: 'complete', measures: [{ number: 8, startSeconds: 0.25, partial: false,
  timeSignature: null, steps: [{ beat: 1, notes: ['2:0', '4:5:s:검'], technique: null, onsetTicks: null, durationTicks: null }], ...fields }] })

function openai(payload = scan()) {
  return Response.json({ status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', role: 'assistant',
    content: [{ type: 'output_text', text: JSON.stringify(payload) }] }] })
}

function gemini(payload = scan()) {
  return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [
    { thought: true, text: 'ignored' }, { text: JSON.stringify(payload) },
  ] } }] })
}

test('compares the same timestamped stills with Sol max and Gemini, preserving note provenance and absolute cues', async () => {
  const payloads = []
  const compare = createGuitarComparisonService({ env,
    source: async value => { assert.equal(value, 'https://www.youtube.com/watch?v=i4TNs-BjiYE'); return approved() },
    fetcher: async (endpoint, options) => {
      payloads.push({ endpoint, ...options, body: JSON.parse(options.body) })
      return endpoint.includes('openai.com') ? openai() : gemini()
    },
  })
  const result = await compare(request())
  assert.equal(payloads.length, 2)
  const [first, second] = payloads
  assert.equal(first.endpoint, 'https://api.openai.com/v1/responses')
  assert.equal(first.headers.Authorization, 'Bearer ' + env.OPENAI_API_KEY)
  assert.equal(first.body.model, 'gpt-6.2-sol')
  assert.equal(first.body.reasoning.effort, 'max')
  assert.equal(first.body.store, false)
  assert.equal(first.body.text.format.strict, true)
  assert.match(second.endpoint, /^https:\/\/generativelanguage\.googleapis\.com\//)
  assert.equal(second.headers['x-goog-api-key'], env.GEMINI_API_KEY)
  assert.equal(second.body.generationConfig.mediaResolution, 'MEDIA_RESOLUTION_HIGH')
  assert.equal(first.body.instructions, second.body.systemInstruction.parts[0].text)
  assert.deepEqual(first.body.text.format.schema, second.body.generationConfig.responseJsonSchema)
  assert.deepEqual(first.body.input[0].content.map(part => part.text ?? part.image_url),
    second.body.contents[0].parts.map(part => part.text ?? 'data:' + part.inlineData.mimeType + ';base64,' + part.inlineData.data))
  assert.deepEqual([result.startSeconds, result.endSeconds], [17.2, 22.2])
  assert.equal(result.results.openai.status, 'complete')
  assert.deepEqual(result.results.openai, result.results.gemini)
  const bar = result.results.openai.measures[0]
  assert.equal(bar.startSeconds, 17.45)
  assert.deepEqual(bar.steps[0].notes, [{ string: 2, fret: '0' }, { string: 4, fret: '5', finger: '검', fingerSource: 'suggested' }])
})

test('still order and unknown score positions are explicit without inventing printed numbers, times, or beats', async () => {
  const response = scan({ number: null, steps: [{ beat: null, notes: ['4:5:p:약'], technique: null }] })
  const compare = createGuitarComparisonService({ env, source: approved, fetcher: async (endpoint, options) => {
    const body = JSON.parse(options.body)
    assert.match(JSON.stringify(body), /Still 1 in source order\. Exact capture time is unknown/)
    return endpoint.includes('openai.com') ? openai(response) : gemini(response)
  } })
  const result = await compare(request({ frames: [{ timeSeconds: 19, timeApproximate: true, dataUrl: png }] }))
  for (const provider of Object.values(result.results)) {
    assert.equal(provider.status, 'partial')
    assert.deepEqual(provider.measures[0], { number: 1, numberPrinted: false, startSeconds: 17.2, cueApproximate: true,
      partial: true, steps: [{ notes: [{ string: 4, fret: '5', finger: '약', fingerSource: 'printed' }] }] })
  }
})

test('rejects invalid ranges, remote targets, invalid frames and unknown rights before any model invocation', async () => {
  let sourceCalls = 0
  const compare = createGuitarComparisonService({ env, source: async () => { sourceCalls++; return { license: 'standard' } },
    fetcher: () => { throw new Error('The model endpoint should not be called') } })
  for (const [fields, error] of [
    [{ url: 'https://example.com/score' }, 'invalid_url'],
    [{ endSeconds: 22.2001 }, 'invalid_range'],
    [{ endSeconds: 17.699 }, 'invalid_range'],
    [{ startSeconds: '17.2' }, 'invalid_range'],
    [{ frames: [{ timeSeconds: 22.3, dataUrl: png }] }, 'invalid_frames'],
    [{ frames: [{ timeSeconds: 18, dataUrl: png }, { timeSeconds: 18, dataUrl: png }] }, 'invalid_frames'],
    [{ frames: [{ timeSeconds: 18, dataUrl: png }, { timeSeconds: 17.2, dataUrl: png }] }, 'invalid_frames'],
    [{ frames: [{ timeSeconds: 18, dataUrl: 'https://example.com/score.png' }] }, 'invalid_frames'],
    [{ frames: [{ timeSeconds: 18, dataUrl: png.replace('image/png', 'image/jpeg') }] }, 'invalid_frames'],
    [{ frames: [{ timeSeconds: 18, dataUrl: png + 'A'.repeat(500_000) }] }, 'invalid_frames'],
  ]) await assert.rejects(compare(request(fields)), { message: error })
  assert.equal(sourceCalls, 0)
  await assert.rejects(compare(request()), { message: 'rights_unverified', status: 403 })
  assert.equal(sourceCalls, 1)
})

test('respects curated excerpt boundaries and rejects empty provider configuration', async () => {
  const unavailable = () => assert.fail('Must not request a model')
  const compare = createGuitarComparisonService({ env, source: async () => ({
    license: 'permission', durationSeconds: 125, excerptEndSeconds: 19.5,
  }), fetcher: unavailable })
  await assert.rejects(compare(request()), { message: 'range_unavailable', status: 422 })
  const offline = createGuitarComparisonService({ env: {}, source: unavailable, fetcher: unavailable })
  await assert.rejects(offline(request()), { message: 'analysis_unavailable', status: 503 })
})

test('concurrent repeats reuse one pair and retrying Gemini does not issue another successful OpenAI request', async () => {
  let openaiCalls = 0, geminiCalls = 0
  const compare = createGuitarComparisonService({ env, source: approved, fetcher: async endpoint => {
    if (endpoint.includes('openai.com')) { openaiCalls++; return openai() }
    return ++geminiCalls === 1 ? new Response(null, { status: 429 }) : gemini()
  } })
  const [first, second] = await Promise.all([compare(request()), compare(request())])
  assert.deepEqual(first, second)
  assert.deepEqual(first.results.gemini, { status: 'error', error: 'provider_quota' })
  const next = await compare(request())
  assert.equal(next.results.gemini.status, 'complete')
  assert.equal(openaiCalls, 1)
  assert.equal(geminiCalls, 2)
})

test('a missing or failed provider leaves the other result usable and never leaks upstream response details', async () => {
  const compare = createGuitarComparisonService({ env: { OPENAI_API_KEY: 'test-openai-key' }, source: approved,
    fetcher: async () => openai({ status: 'no_tab', measures: [] }) })
  assert.deepEqual((await compare(request())).results, {
    openai: { status: 'no_tab', measures: [] }, gemini: { status: 'error', error: 'analysis_unavailable' },
  })
  const fail = createGuitarComparisonService({ env, source: approved, fetcher: async endpoint =>
    endpoint.includes('openai.com') ? Response.json({ secret: 'upstream response' }, { status: 401 }) : gemini() })
  const result = await fail(request())
  assert.deepEqual(result.results.openai, { status: 'error', error: 'analysis_failed' })
  assert.equal(result.results.gemini.status, 'complete')
})

test('the per-instance start limit rejects new scans and preserves cached results', async () => {
  let time = 100_000
  let calls = 0
  const compare = createGuitarComparisonService({ env, source: approved, now: () => time,
    fetcher: async endpoint => { calls++; return endpoint.includes('openai.com') ? openai() : gemini() } })
  const clip = offset => request({ startSeconds: offset, endSeconds: offset + 1,
    frames: [{ timeSeconds: offset + 0.5, dataUrl: png }] })

  for (let index = 0; index < 12; index++) await compare(clip(index))
  assert.equal(calls, 24)
  await assert.rejects(compare(clip(12)), { message: 'busy', status: 429 })
  assert.equal((await compare(clip(0))).results.openai.status, 'complete')
  assert.equal(calls, 24)
  time += 60_000
  assert.equal((await compare(clip(12))).results.gemini.status, 'complete')
  assert.equal(calls, 26)
})

test('route rejects cross-origin writes and accepts JSON same-origin with private response caching', async () => {
  let requests = 0
  const handler = guitarComparisonHandler(async body => { requests++; return { ok: Boolean(body.url) } })
  const makeResponse = () => ({ headers: {}, setHeader(key, value) { this.headers[key] = value },
    status(code) { this.code = code; return this }, json(body) { this.body = body; return this } })
  const req = { method: 'POST', headers: { host: 'localhost:3032', 'content-type': 'application/json' }, body: request() }
  const rejected = await handler({ ...req, headers: { ...req.headers, origin: 'https://example.com' } }, makeResponse())
  assert.deepEqual([rejected.code, rejected.body.error], [403, 'invalid_origin'])
  const allowed = await handler({ ...req, headers: { ...req.headers, origin: 'http://localhost:3032' } }, makeResponse())
  assert.deepEqual([allowed.code, allowed.body.ok, allowed.headers['Cache-Control']], [200, true, 'private, no-store'])
  assert.equal(requests, 1)
})
