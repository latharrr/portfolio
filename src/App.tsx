import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { BootLoader } from './ui/BootLoader'
import { SCROLL_VH, enterSite, lenis, scrollToStation } from './lib/lenis'
import { useStore } from './store/useStore'
import { StageBoundary } from './ui/StageBoundary'

const Experience = lazy(() => import('./three/Experience'))
const Site = lazy(() => import('./Site'))

export default function App() {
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
        <div className="stage" ref={stage} aria-hidden="true">{/* decorative: every station's content is also in the DOM */}
          <StageBoundary>
            <Suspense fallback={null}>
              <Experience />
            </Suspense>
          </StageBoundary>
        </div>
      )}
      <Suspense fallback={null}>
        <Site />
      </Suspense>
      {booting && <BootLoader stage={stage} onDone={() => setBooting(false)} />}
    </>
  )
}
