import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { BootLoader } from './ui/BootLoader'
import { DistanceMeter } from './ui/DistanceMeter'
import { TopBar } from './ui/TopBar'
import { BottomBar } from './ui/BottomBar'
import { Cursor, cursorOn } from './ui/Cursor'
import { HeroCopy } from './ui/HeroCopy'
import { Stations } from './ui/Stations'
import { WorkUI } from './ui/WorkUI'
import { SCROLL_VH, enterSite, lenis, scrollToStation } from './lib/lenis'
import { isMobile } from './lib/device'
import { useStore } from './store/useStore'
import { StageBoundary } from './ui/StageBoundary'

const Experience = lazy(() => import('./three/Experience'))
const CaseStudy = lazy(() => import('./ui/CaseStudy'))

export default function App() {
  const caseOpen = useStore((s) => !!s.caseSlug)
  const stage = useRef<HTMLDivElement>(null)
  const lite = useStore((s) => s.lite)
  const [booting, setBooting] = useState(!lite)
  // Lite (no WebGL / low GPU / reduced motion): no loader, no 3D; the stations become a plain scrolling page (styles.css, html.no-webgl).
  // Switched on from the footer mid-visit, the scene unmounts and the page re-measures at the same station.
  useEffect(() => {
    if (!lite) return
    document.documentElement.classList.add('no-webgl')
    lenis.options.lerp = 0.1
    setBooting(false)
    const { entered, activeStation } = useStore.getState()
    useStore.setState({ entered: true, sceneReady: true })
    if (!entered) return enterSite()
    lenis.resize()
    scrollToStation(activeStation)
  }, [lite])
  return (
    <>
      {!lite && (
        <div className="stage" ref={stage}>
          <StageBoundary>
            <Suspense fallback={null}>
              <Experience />
            </Suspense>
          </StageBoundary>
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
