import { useRouter } from 'next/router'
import PlaygroundShell from '@/components/playground/playground-shell'
import FrostTraining from '@/components/playground/frost-training'

export function getStaticProps() {
  return process.env.NODE_ENV === 'development' ? { props: {} } : { notFound: true }
}

export default function FrostTrainingPage() {
  const locale = useRouter().locale === 'en' ? 'en' : 'ko'
  const title = locale === 'en' ? 'Frostline | Jihoon' : '빙점 수련장 | 최지훈'
  const description = locale === 'en' ? 'Practice spacing and follow-up attacks in a third-person action arena.' : '3인칭 수련장에서 거리 조절과 후속타를 연습합니다.'

  return (
    <PlaygroundShell immersive title={title} description={description}>
      <FrostTraining locale={locale} />
    </PlaygroundShell>
  )
}
