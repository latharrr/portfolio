import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { SCROLL_VH } from './data/content'
import { BootLoader } from './ui/BootLoader'
import { DistanceMeter } from './ui/DistanceMeter'
import { TopBar } from './ui/TopBar'
import { BottomBar } from './ui/BottomBar'
import { Cursor, cursorOn } from './ui/Cursor'
import { HeroCopy } from './ui/HeroCopy'
import { Stations } from './ui/Stations'
import { enterSite } from './lib/lenis'
import { webgl } from './lib/device'
import { useStore } from './store/useStore'

const Experience = lazy(() => import('./three/Experience'))

export default function App() {
  const stage = useRef<HTMLDivElement>(null)
  const [booting, setBooting] = useState(webgl)
  // No WebGL: no loader, no 3D; the station sections become a plain scrolling page (styles.css, html.no-webgl).
  useEffect(() => {
    if (webgl) return
    document.documentElement.classList.add('no-webgl')
    useStore.setState({ entered: true, sceneReady: true })
    enterSite()
  }, [])
  return (
    <>
      {webgl && (
        <div className="stage" ref={stage}>
          <Suspense fallback={null}>
            <Experience />
          </Suspense>
        </div>
      )}
      <HeroCopy />
      <Stations />
      <TopBar />
      <DistanceMeter />
      <BottomBar />
      <main style={{ height: `${SCROLL_VH}vh` }} />
      {booting && <BootLoader stage={stage} onDone={() => setBooting(false)} />}
      {cursorOn && <Cursor />}
    </>
  )
}
