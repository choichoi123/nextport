import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import PlaygroundShell from '@/components/playground/playground-shell'

const BladeLab = process.env.NODE_ENV === 'development'
  ? dynamic(() => import('@/components/playground/frost-blade'), { ssr:false })
  : null

export function getStaticProps() {
  return process.env.NODE_ENV === 'development' ? { props:{} } : { notFound:true }
}

export default function FrostBladePage() {
  const en = useRouter().locale === 'en'
  return BladeLab && (
    <PlaygroundShell immersive showHeader={false} title={en?'Frostline | 3D training':'빙점 | 3D 수련'}
      description={en?'Practice Louise’s seven ice skills and combos in 3D.':'3D에서 루이즈의 얼음 기술 일곱 가지와 연계를 연습합니다.'}>
      <BladeLab en={en} />
    </PlaygroundShell>
  )
}
