import { isMobile } from '../lib/device'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Canvas, advance } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor, useProgress } from '@react-three/drei'
import { loop } from '../lib/lenis'
import { useStore } from '../store/useStore'
import { CameraRig } from './CameraRig'
import { Corridor } from './Corridor'
import { Effects } from './Effects'
import { Floor } from './Floor'
import { FloorLabels } from './FloorLabels'
import { Hero } from './Hero'
import { ShippedCrate } from './ShippedCrate'
import { ExperienceCards, ShippedTokens, StackTags, WorkSculpture } from './Stations3D'
import { Wall } from './Wall'
import { Sky } from './Sky'
import { StageGuard } from './StageGuard'
import { Sun } from './Sun'
import { PAPER, T } from '../styles/palette'

const debugMotion = new URLSearchParams(location.search).get('debug') === 'motion'
const MotionProbe = lazy(() => import('./MotionProbe'))

// Mirror real asset loading into the store so the boot loader (main chunk) never imports drei/three.
const syncLoad = (s: { progress: number; active: boolean }) => useStore.setState({ loadProgress: s.progress, loading: s.active })
syncLoad(useProgress.getState())
useProgress.subscribe(syncLoad)

export default function Experience() {
  // Below 45 fps the reflector (and bloom, in post) drop out for the rest of the visit: one switch, never back.
  // Not under ?debug=motion, whose frame-stepped capture runs far below 45 fps.
  const [low, setLow] = useState(false)
  // Render inside the one clock (lib/lenis.ts), after Lenis and the walk spring. advance() takes seconds.
  useEffect(() => {
    loop.render = (t) => void (useStore.getState().covered || advance(t)) // the case study covers the scene: skip it
    return () => void (loop.render = () => {})
  }, [])

  return (
    <Canvas
      shadows
      frameloop="never"
      resize={{ scroll: false }} // the canvas is fixed: re-measuring on every scroll end re-sized R3F (setSize + the STACK relax), a 50 ms phone hitch
      flat
      dpr={[1, isMobile ? 1.25 : 1.5]}
      camera={{ fov: 50, near: 0.1, far: 140, position: [0, 1.7, 0] }}
      // the 900vh spacer sits over the canvas: take pointer events from #root so 3D tags can be hovered
      eventSource={document.getElementById('root')!}
      eventPrefix="client"
      onCreated={() => useStore.setState({ sceneReady: true })}
    >
      <StageGuard />
      <PerformanceMonitor bounds={() => [45, 240]} onDecline={() => debugMotion || setLow(true)} />
      <color attach="background" args={[PAPER]} />
      <fog attach="fog" args={[PAPER, T.fogNear, T.fogFar]} /* recoloured per frame by Sun */ />
      <Sky />
      <Sun />
      <Suspense fallback={null}>
        {/* a faint softbox for gloss only: any stronger and white IBL washes the room colour out */}
        <Environment environmentIntensity={0.12} resolution={128} frames={1}>
          <Lightformer form="rect" color="#ffffff" intensity={1} position={[0, 10, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[14, 14, 1]} />
          <Lightformer form="ring" color="#FFF4E5" intensity={0.6} position={[0, 2, -12]} scale={8} />
        </Environment>
        <Floor low={low || isMobile} />
        <FloorLabels />
        <Hero />
        <StackTags />
        <ExperienceCards />
        {!isMobile && <Wall />}
      </Suspense>
      <ShippedTokens />
      <WorkSculpture />
      <CameraRig />
      <Corridor />
      <ShippedCrate />
      <Effects low={low} />
      {debugMotion && (
        <Suspense fallback={null}>
          <MotionProbe />
        </Suspense>
      )}
    </Canvas>
  )
}
