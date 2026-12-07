import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { useState } from 'react'
import PlaygroundShell from '@/components/playground/playground-shell'
import { FrostSignalLoading, FrostSignalStory } from '@/components/playground/frost-signal-story'
import { FROST_SIGNAL_BRAND } from '@/lib/playground-frost-signal-brand.mjs'

const load2D = () => import('@/components/playground/frost-training')
const FrostTraining = dynamic(load2D, {
  ssr: false,
  loading: FrostSignalLoading,
})

export default function FrostSignalPage() {
  const locale = useRouter().locale === 'en' ? 'en' : 'ko'
  const { title, description } = FROST_SIGNAL_BRAND[locale]
  const [playing2D, setPlaying2D] = useState(false)

  return (
    <PlaygroundShell immersive title={title} description={description}>
      {playing2D
        ? <FrostTraining locale={locale} publicDuel />
        : <FrostSignalStory locale={locale} mode="ready" onPrepare2D={() => load2D().catch(() => {})}
            onStart={() => setPlaying2D(true)} />}
    </PlaygroundShell>
  )
}
