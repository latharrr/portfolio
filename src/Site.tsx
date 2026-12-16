import { lazy, Suspense } from 'react'
import { DistanceMeter } from './ui/DistanceMeter'
import { TopBar } from './ui/TopBar'
import { BottomBar } from './ui/BottomBar'
import { Cursor, cursorOn } from './ui/Cursor'
import { HeroCopy } from './ui/HeroCopy'
import { Stations } from './ui/Stations'
import { WorkUI } from './ui/WorkUI'
import { SCROLL_VH } from './lib/lenis'
import { useStore } from './store/useStore'

const CaseStudy = lazy(() => import('./ui/CaseStudy'))

// The page itself: hero copy, the stations, the chrome, the scroll spacer. Its own chunk so the boot screen paints
// before this parses; App starts fetching it on load, so it is mounted long before the loader lets anyone in.
export default function Site() {
  const caseOpen = useStore((s) => !!s.caseSlug)
  const lite = useStore((s) => s.lite)
  return (
    <>
      <a className="skip" href="#content" onClick={(e) => (e.preventDefault(), document.getElementById('content')!.focus())}>Skip to content</a>
      <TopBar />
      <HeroCopy />
      <Stations />
      {!lite && <WorkUI />}
      <DistanceMeter />
      <BottomBar />
      <main style={{ height: `${SCROLL_VH}vh` }} />
      {caseOpen && (
        <Suspense fallback={null}>
          <CaseStudy />
        </Suspense>
      )}
      {cursorOn && !lite && <Cursor />}
    </>
  )
}
