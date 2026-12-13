import { lazy, Suspense } from 'react'
import { SCROLL_VH } from './data/content'
import { DistanceMeter } from './ui/DistanceMeter'
import './lib/lenis'

const Experience = lazy(() => import('./three/Experience'))

export default function App() {
  return (
    <>
      <div className="stage">
        <Suspense fallback={null}>
          <Experience />
        </Suspense>
      </div>
      <DistanceMeter />
      <main style={{ height: `${SCROLL_VH}vh` }} />
    </>
  )
}
