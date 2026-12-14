import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { SCROLL_VH } from './data/content'
import { BootLoader } from './ui/BootLoader'
import { DistanceMeter } from './ui/DistanceMeter'
import { TopBar } from './ui/TopBar'
import { BottomBar } from './ui/BottomBar'
import { Cursor, cursorOn } from './ui/Cursor'
import { HeroCopy } from './ui/HeroCopy'
import { Stations } from './ui/Stations'
import { WorkUI } from './ui/WorkUI'
import { enterSite } from './lib/lenis'
import { isMobile, lite } from './lib/device'
import { useStore } from './store/useStore'

const Experience = lazy(() => import('./three/Experience'))
const CaseStudy = lazy(() => import('./ui/CaseStudy'))

export default function App() {
  const caseOpen = useStore((s) => !!s.caseSlug)
  const stage = useRef<HTMLDivElement>(null)
  const [booting, setBooting] = useState(!lite)
  // Lite (no WebGL / low GPU / reduced motion): no loader, no 3D; the stations become a plain scrolling page (styles.css, html.no-webgl).
  useEffect(() => {
    if (!lite) return
    document.documentElement.classList.add('no-webgl')
    useStore.setState({ entered: true, sceneReady: true })
    enterSite()
  }, [])
  return (
    <>
      {!lite && (
        <div className="stage" ref={stage}>
          <Suspense fallback={null}>
            <Experience />
          </Suspense>
        </div>
      )}
      <HeroCopy />
      <Stations />
      {!lite && <WorkUI />}
      <TopBar />
      <DistanceMeter />
      <BottomBar />
      <main style={{ height: `${SCROLL_VH}vh` }} />
      {caseOpen && (
        <Suspense fallback={null}>
          <CaseStudy />
        </Suspense>
      )}
      {booting && <BootLoader stage={stage} onDone={() => setBooting(false)} />}
      {cursorOn && <Cursor />}
    </>
  )
}
