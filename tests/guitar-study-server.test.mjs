import test from 'node:test'
import assert from 'node:assert/strict'
import { createGuitarStudyService, guitarStudyHandler, readGuitarScan } from '../lib/guitar-study-server.mjs'
import { getCuratedGuitarScore } from '../lib/guitar-study.mjs'

const id = 'D2s3L46gt08'
const url = 'https://www.youtube.com/watch?v=' + id
const exampleUrl = 'https://youtu.be/tIl3YVEWF4c'
const configured = { GEMINI_API_KEY: 'test-fixture', YOUTUBE_DATA_API_KEY: 'test-fixture' }
const upstream = (license = 'creativeCommon', duration = 'PT1M34S') => Response.json({
  items: [{ id, status: { privacyStatus: 'public', license },
    snippet: { title: '연습곡', channelTitle: '연습 채널', channelId: 'study', liveBroadcastContent: 'none' },
    contentDetails: { duration, licensedContent: true },
  }],
})
const step = { beat: 1, notes: ['5:7:s:검', '1:0'] }
const bar = { number: 4, startSeconds: 5, partial: false, steps: [step] }
const generated = result => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(result) }] } }] })
const matchesError = (status, code) => error => error.status === status && error.message === code

test('the approved arrangement opens with its credits and no external API calls', async () => {
  let calls = 0
  const service = createGuitarStudyService({ env: {}, fetcher: async () => { calls++; throw new Error('offline') } })
  const source = await service.source(exampleUrl)
  assert.equal(source.mode, 'curated')
  assert.equal(source.license, 'permission')
  assert.equal(source.sourceUrl, 'https://www.youtube.com/watch?v=tIl3YVEWF4c')
  assert.equal(source.author, 'Solacoustic')
  assert.equal(source.segmentCount, 0)
  assert.ok(!Object.hasOwn(source, 'excerptEndSeconds'))
  assert.ok(!Object.hasOwn(source, 'capoFret'))
  await assert.rejects(service.analyze(exampleUrl, 0), matchesError(409, 'score_available'))
  await assert.rejects(service.source('https://example.com/watch?v=' + id), matchesError(400, 'invalid_url'))
  assert.equal(calls, 0)
})

test('the full approved Shin Izumi score supplies its practice end and capo without an upstream scan', async () => {
  const videoId = 'i4TNs-BjiYE'
  const input = 'https://youtu.be/' + videoId
  const score = getCuratedGuitarScore(videoId)
  const service = createGuitarStudyService({ env: {}, fetcher: async () => { throw new Error('offline') } })
  const source = await service.source(input)
  assert.equal(source.mode, 'curated')
  assert.equal(source.license, 'permission')
  assert.equal(source.segmentCount, 0)
  assert.ok(Number.isFinite(source.barLoopEndSeconds))
  assert.equal(source.barLoopEndSeconds, score.barLoopEndSeconds)
  assert.equal(source.excerptEndSeconds, undefined)
  assert.equal(source.capoFret, 3)
  await assert.rejects(service.analyze(input, 0), matchesError(409, 'score_available'))
})

test('generic videos retain real oEmbed credits and distinct inaccessible / unavailable results', async () => {
  const service = createGuitarStudyService({ env: {}, fetcher: async endpoint => {
    assert.equal(endpoint.hostname, 'www.youtube.com')
    assert.equal(endpoint.searchParams.get('url'), url)
    return Response.json({ title: 'A lesson', author_name: 'A teacher', author_url: 'https://outside.invalid/' })
  } })
  const source = await service.source('https://youtu.be/' + id + '?feature=shared')
  assert.equal(source.title, 'A lesson')
  assert.equal(source.authorUrl, null)
  assert.equal(source.license, 'unknown')
  assert.equal(source.mode, 'rights_unverified')
  for (const [http, code, status] of [[404, 'video_unavailable', 404], [503, 'source_unavailable', 502]]) {
    const unavailable = createGuitarStudyService({ env: {}, fetcher: async () => new Response(null, { status: http }) })
    await assert.rejects(unavailable.source(url), matchesError(status, code))
  }
})

test('YouTube standard and Content ID do not authorize full scans; duration and provider readiness matter', async () => {
  const standard = createGuitarStudyService({ env: configured, fetcher: async () => upstream('youtube') })
  assert.equal((await standard.source(url)).license, 'standard')
  await assert.rejects(standard.analyze(url, 0), matchesError(403, 'rights_unverified'))
  const permission = createGuitarStudyService({
    env: { ...configured, GUITAR_STUDY_AUTHORIZED_VIDEO_IDS: id }, fetcher: async () => upstream('youtube'),
  })
  assert.equal((await permission.source(url)).mode, 'analyze')
  assert.equal((await permission.source(url)).license, 'permission')
  const missing = createGuitarStudyService({ env: { YOUTUBE_DATA_API_KEY: 'test-fixture' }, fetcher: async () => upstream() })
  assert.equal((await missing.source(url)).mode, 'analysis_unavailable')
  const longVideo = createGuitarStudyService({ env: configured, fetcher: async () => upstream('creativeCommon', 'PT15M1S') })
  assert.equal((await longVideo.source(url)).mode, 'too_long')
  await assert.rejects(longVideo.analyze(url, 1), matchesError(422, 'too_long'))
})

test('scan uses official video URL, bounded clip context, absolute timestamps and cached results', async () => {
  const requests = []
  const service = createGuitarStudyService({ env: configured, fetcher: async (endpoint, init) => {
    if (String(endpoint).startsWith('https://www.googleapis.com/youtube/v3/videos')) return upstream()
    assert.match(String(endpoint), /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-/)
    const request = JSON.parse(init.body)
    requests.push(request)
    return generated({ status: 'complete', measures: [bar] })
  } })
  const source = await service.source(url)
  assert.deepEqual([source.license, source.durationSeconds, source.segmentCount], ['cc-by', 94, 3])
  for (const invalid of [3, -1, 0.1, '0']) await assert.rejects(service.analyze(url, invalid), matchesError(400, 'invalid_segment'))
  const [a, b] = await Promise.all([service.analyze(url, 1), service.analyze(url, 1)])
  assert.deepEqual(await service.analyze(url, 1), b)
  assert.equal(requests.length, 1)
  const video = requests[0].contents[0].parts[0]
  assert.equal(video.fileData.fileUri, url)
  assert.equal(requests[0].generationConfig.mediaResolution, 'MEDIA_RESOLUTION_HIGH')
  assert.deepEqual(video.videoMetadata, { startOffset: '25s', endOffset: '65s', fps: 1 })
  assert.equal(a.measures[0].startSeconds, 30)
  assert.deepEqual(a.measures[0].steps[0].notes, [{ string: 1, fret: '0' }, { string: 5, fret: '7', finger: '검', fingerSource: 'suggested' }])
})

test('no TAB, uncertain readings, invalid notes, incomplete bars and failed provider remain distinguishable', async () => {
  for (const status of ['no_tab', 'unreadable']) assert.deepEqual(readGuitarScan({ status, measures: [] }, 0, 30), { status, measures: [] })
  const invalid = { ...bar, number: 5, steps: [{ beat: 1, notes: ['0:99'] }] }
  assert.equal(readGuitarScan({ status: 'complete', measures: [invalid] }, 0, 30).status, 'unreadable')
  assert.equal(readGuitarScan({ status: 'complete', measures: [invalid, bar] }, 0, 30).status, 'partial')
  assert.equal(readGuitarScan({ status: 'complete', measures: [{ ...bar, partial: true }] }, 0, 30).status, 'partial')
  assert.throws(() => readGuitarScan({ status: 'no_tab', measures: [bar] }, 0, 30), matchesError(502, 'analysis_failed'))
  const service = createGuitarStudyService({ env: configured, fetcher: async endpoint =>
    String(endpoint).includes('googleapis.com/youtube/') ? upstream() : Response.json({ candidates: [{ finishReason: 'MAX_TOKENS' }] }) })
  await assert.rejects(service.analyze(url, 0), matchesError(502, 'analysis_failed'))
})

test('cross-origin request is rejected before API work and provider errors never leak to clients', async () => {
  let calls = 0
  const handler = guitarStudyHandler('analyze', { analyze: async () => { calls++; throw new Error('private provider detail') } })
  const response = { setHeader() {}, status(value) { this.statusCode = value; return this }, json(value) { this.body = value } }
  const req = { method: 'POST', headers: { 'content-type': 'application/json', host: 'localhost:3032', origin: 'https://outside.invalid' }, body: { url } }
  await handler(req, response)
  assert.equal(response.statusCode, 403)
  assert.equal(calls, 0)
  await handler({ ...req, headers: { ...req.headers, origin: 'http://localhost:3032' } }, response)
  assert.equal(response.statusCode, 502)
  assert.deepEqual(response.body, { error: 'analysis_failed' })
})

test('explicit whole-bar rhythm survives validation, while incomplete or inferred rhythm is omitted', () => {
  const raw = { ...bar, timeSignature: '2/4', steps: [
    { ...step, onsetTicks: 0, durationTicks: 96 },
    { ...step, beat: 2, onsetTicks: 96, durationTicks: 96 },
  ] }
  const unpack = candidate => readGuitarScan({ status: 'complete', measures: [candidate] }, 0, 30).measures[0]
  assert.equal(unpack(raw).timeSignature, '2/4')
  assert.equal(unpack(raw).steps[1].onsetTicks, 96)
  for (const candidate of [
    { ...raw, partial: true }, { ...raw, timeSignature: '4/4' },
    { ...raw, timeSignature: '' }, { ...raw, steps: [{ ...step, durationTicks: 192 }] },
    { ...raw, steps: [raw.steps[0], { ...raw.steps[1], onsetTicks: 97 }] },
  ]) {
    const measure = unpack(candidate)
    assert.equal(measure.timeSignature, undefined)
    assert.ok(measure.steps.every(s => s.durationTicks === undefined && s.onsetTicks === undefined))
  }
})

test('distinct performances can revisit the same printed number and keep subsecond time in playback order', () => {
  const result = readGuitarScan({ status: 'complete', measures: [
    { ...bar, startSeconds: 5.5 }, { ...bar, number: 5, startSeconds: 3.1 },
    { ...bar, startSeconds: 1.23 },
  ] }, 25, 65)
  assert.equal(result.status, 'complete')
  assert.deepEqual(result.measures.map(m => [m.number, m.startSeconds]), [[4, 26.23], [5, 28.1], [4, 30.5]])
})

test('zero, daily and transient upstream quotas return distinct public errors', async () => {
  for (const [error, status, code] of [
    [{ message: 'limit: 0, model: test' }, 503, 'quota_unavailable'],
    [{ details: [{ violations: [{ quotaId: 'RequestsPerDayPerModel', quotaValue: '20' }] }] }, 429, 'daily_quota'],
    [{ details: [{ violations: [{ quotaId: 'RequestsPerMinutePerModel', quotaValue: '20' }] }] }, 429, 'busy'],
  ]) {
    const service = createGuitarStudyService({ env: configured, fetcher: async endpoint =>
      String(endpoint).includes('googleapis.com/youtube/') ? upstream() : Response.json({ error }, { status: 429 }) })
    await assert.rejects(service.analyze(url, 0), matchesError(status, code))
  }
})
