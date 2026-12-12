const MAX_FRAMES = 4
const MAX_IMAGE_EDGE = 1800
const MAX_ENCODED_FRAME = 420000

function waitForMedia(element, event, error, signal, start) {
  signal?.throwIfAborted()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error(error)), 12000)
    function finish(problem) {
      clearTimeout(timer)
      element.removeEventListener(event, onReady)
      element.removeEventListener('error', onError)
      signal?.removeEventListener('abort', onAbort)
      if (problem) reject(problem)
      else resolve()
    }
    const onReady = () => finish()
    const onError = () => finish(new Error(error))
    const onAbort = () => finish(signal.reason ?? new DOMException('Aborted', 'AbortError'))
    element.addEventListener(event, onReady, { once: true })
    element.addEventListener('error', onError, { once: true })
    signal?.addEventListener('abort', onAbort, { once: true })
    try {
      start()
    } catch (problem) {
      finish(problem)
    }
  })
}

function frameData(canvas, picture, width, height) {
  if (!(width > 0 && height > 0)) throw new Error('comparison_frames')
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('comparison_frames')
  const fit = Math.min(1, MAX_IMAGE_EDGE / Math.max(width, height))
  for (const [scale, quality] of [[1, 0.9], [1, 0.77], [0.8, 0.8], [0.65, 0.76]]) {
    canvas.width = Math.max(1, Math.round(width * fit * scale))
    canvas.height = Math.max(1, Math.round(height * fit * scale))
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(picture, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/jpeg', quality)
    if (dataUrl.startsWith('data:image/jpeg;base64,') && dataUrl.length <= MAX_ENCODED_FRAME) return dataUrl
  }
  throw new Error('comparison_frames')
}

function sampleTime(start, end, index, count) {
  return Number((start + (end - start) * (index + 0.5) / count).toFixed(3))
}

async function framesFromVideo(file, start, end, canvas, signal) {
  const video = document.createElement('video')
  video.preload = 'auto'
  video.muted = true
  video.playsInline = true
  const url = URL.createObjectURL(file)
  try {
    await waitForMedia(video, 'loadedmetadata', 'comparison_video', signal, () => { video.src = url })
    if (!Number.isFinite(video.duration) || video.duration + 0.01 < end) throw new Error('comparison_duration')
    const frames = []
    const count = (end - start) < 1.5 ? 2 : MAX_FRAMES
    for (let index = 0; index < count; index++) {
      const timeSeconds = sampleTime(start, end, index, count)
      await waitForMedia(video, 'seeked', 'comparison_video', signal, () => { video.currentTime = timeSeconds })
      if (video.readyState < video.HAVE_CURRENT_DATA) {
        await waitForMedia(video, 'loadeddata', 'comparison_video', signal, () => {})
      }
      signal?.throwIfAborted()
      frames.push({ timeSeconds, dataUrl: frameData(canvas, video, video.videoWidth, video.videoHeight) })
    }
    return frames
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

function isImage(file) {
  return /^image\/(jpeg|png)$/.test(file.type) || (!file.type && /\.(jpe?g|png)$/i.test(file.name))
}

function isVideo(file) {
  return file.type.startsWith('video/') || (!file.type && /\.(mp4|mov|webm|m4v|ogv)$/i.test(file.name))
}

async function framesFromImages(files, start, end, canvas, signal) {
  const frames = []
  for (const [index, file] of files.entries()) {
    const picture = new Image()
    const url = URL.createObjectURL(file)
    try {
      await waitForMedia(picture, 'load', 'comparison_frames', signal, () => { picture.src = url })
      frames.push({
        timeSeconds: sampleTime(start, end, index, files.length),
        timeApproximate: true,
        dataUrl: frameData(canvas, picture, picture.naturalWidth, picture.naturalHeight),
      })
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  return frames
}

export async function readGuitarComparisonFrames(input, { startSeconds, endSeconds }, signal) {
  signal?.throwIfAborted()
  const files = Array.isArray(input) ? input : [input]
  if (!files.length || files.length > MAX_FRAMES || files.some(file => !file?.size)) throw new Error('comparison_file')
  const canvas = document.createElement('canvas')
  try {
    if (files.every(isImage)) return await framesFromImages(files, startSeconds, endSeconds, canvas, signal)
    if (files.length === 1 && isVideo(files[0])) return await framesFromVideo(files[0], startSeconds, endSeconds, canvas, signal)
    throw new Error('comparison_file')
  } finally {
    canvas.width = canvas.height = 1
  }
}
