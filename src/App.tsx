import { lazy, Suspense, useRef, useState } from 'react'
import { SCROLL_VH } from './data/content'
import { BootLoader } from './ui/BootLoader'
import { DistanceMeter } from './ui/DistanceMeter'
import { HeroCopy } from './ui/HeroCopy'
import './lib/lenis'

const Experience = lazy(() => import('./three/Experience'))

export default function App() {
  const stage = useRef<HTMLDivElement>(null)
  const [booting, setBooting] = useState(true)
  return (
    <>
      <div className="stage" ref={stage}>
        <Suspense fallback={null}>
          <Experience />
        </Suspense>
      </div>
      <HeroCopy />
      <DistanceMeter />
      <main style={{ height: `${SCROLL_VH}vh` }} />
      {booting && <BootLoader stage={stage} onDone={() => setBooting(false)} />}
    </>
  )
}
