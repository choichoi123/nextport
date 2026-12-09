import { useEffect, useRef, useState } from 'react'
import { createGuitarStudyPdf, guitarPdfFilename } from '@/lib/guitar-pdf.mjs'
import styles from '@/styles/guitar-study.module.css'

const copy = {
  ko: { download: 'PDF 다운로드', working: 'PDF 만드는 중…', failed: 'PDF를 만들지 못했습니다. 다시 시도해 주세요.' },
  en: { download: 'Download PDF', working: 'Creating PDF…', failed: 'Could not create the PDF. Please try again.' },
}

export default function GuitarPdfDownload({ source, measures, status, language }) {
  const text = copy[language]
  const pending = useRef(null)
  const [state, setState] = useState('idle')
  useEffect(() => () => pending.current?.abort(), [])

  async function download() {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setState('working')
    try {
      const file = await createGuitarStudyPdf({ source, measures, status, language, signal: controller.signal })
      if (controller.signal.aborted) return
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = guitarPdfFilename(source.title)
      document.body.appendChild(link)
      try {
        link.click()
        setState('idle')
      } finally {
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 60000)
      }
    } catch {
      if (!controller.signal.aborted) setState('failed')
    } finally {
      if (pending.current === controller) pending.current = null
    }
  }

  return (
    <div className={styles.pdfAction}>
      <button type="button" className={styles.sourceButton} onClick={download} disabled={state === 'working'} aria-busy={state === 'working'}>
        {state === 'working' ? text.working : text.download}
      </button>
      {state === 'failed' && <small role="alert">{text.failed}</small>}
    </div>
  )
}
