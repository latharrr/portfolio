import { lazy, Suspense, useRef, useState } from 'react'
import { SCROLL_VH } from './data/content'
import { BootLoader } from './ui/BootLoader'
import { DistanceMeter } from './ui/DistanceMeter'
import { TopBar } from './ui/TopBar'
import { BottomBar } from './ui/BottomBar'
import { Cursor, cursorOn } from './ui/Cursor'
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
      <TopBar />
      <DistanceMeter />
      <BottomBar />
      <main style={{ height: `${SCROLL_VH}vh` }} />
      {booting && <BootLoader stage={stage} onDone={() => setBooting(false)} />}
      {cursorOn && <Cursor />}
    </>
  )
}
