import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import PlaygroundShell from '@/components/playground/playground-shell'
import { FrostSignalLoading, FrostSignalStory } from '@/components/playground/frost-signal-story'
import { FROST_SIGNAL_BRAND } from '@/lib/playground-frost-signal-brand.mjs'
import { createStoryBladeCapture } from '@/lib/frost-blade-controls.mjs'
import { createFrostVoice } from '@/lib/playground-frost-voice.mjs'

const loadDuel = () => import('@/components/playground/frost-blade')
export default function FrostSignal3DPage() {
  const locale = useRouter().locale === 'en' ? 'en' : 'ko'
  const { title, description } = FROST_SIGNAL_BRAND[locale]
  const [phase, setPhase] = useState('intro')
  const [entryAudio, setEntryAudio] = useState(null)
  const [storyCapture, setStoryCapture] = useState(null)
  const [BladeLab, setBladeLab] = useState(null)
  const [loadError, setLoadError] = useState(false)

  // Fetch the module during the encounter. The WebGL scene mounts on entering the duel.
  useEffect(() => { loadDuel().catch(() => {}) }, [])

  useEffect(() => () => storyCapture?.dispose(), [storyCapture])
  useEffect(() => () => entryAudio?.voice.dispose(), [entryAudio])

  function enterDuel(event) {
    const voice = createFrostVoice()
    // Unlock audio on the entry click, before pointer lock or scene loading.
    let intro = voice.prepare(true, { voices: false })
    setEntryAudio({
      voice,
      takeIntro() {
        const pending = intro
        intro = null
        return pending
      },
    })
    const capture = storyCapture ?? createStoryBladeCapture(event.currentTarget.closest('main'))
    capture.enter(event)
    setStoryCapture(capture)
    setPhase('battle')
    if (!BladeLab) {
      setLoadError(false)
      loadDuel().then(module => setBladeLab(() => module.default)).catch(() => {
        capture.release()
        setLoadError(true)
      })
    }
  }

  function finishDuel(result) {
    storyCapture.release()
    setEntryAudio(null)
    setPhase(result)
  }

  return (
    <PlaygroundShell immersive showHeader={false} title={`${title} · 3D`} description={description}>
      {phase === 'battle'
        ? BladeLab
          ? <BladeLab en={locale === 'en'} story storyCapture={storyCapture} entryAudio={entryAudio} onFinish={finishDuel} />
          : <FrostSignalLoading error={loadError} retry={enterDuel} />
        : <FrostSignalStory locale={locale} mode={phase} standalone onFinishIntro={enterDuel} onRetry={enterDuel} />}
    </PlaygroundShell>
  )
}
