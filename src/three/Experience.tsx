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
import { AboutBust, ExperienceCards, StackTags } from './Stations3D'
import { Wall } from './Wall'
import { Sky } from './Sky'
import { T } from '../styles/tokens'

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
      frameloop="never"
      flat
      dpr={[1, isMobile ? 1.25 : 1.5]}
      camera={{ fov: 50, near: 0.1, far: 140, position: [0, 1.7, 0] }}
      // the 900vh spacer sits over the canvas: take pointer events from #root so 3D tags can be hovered
      eventSource={document.getElementById('root')!}
      eventPrefix="client"
      onCreated={() => useStore.setState({ sceneReady: true })}
    >
      <PerformanceMonitor bounds={() => [45, 240]} onDecline={() => debugMotion || setLow(true)} />
      <color attach="background" args={[T.fog]} />
      <fog attach="fog" args={[T.fog, T.fogNear, T.fogFar]} />
      <Sky />
      <ambientLight intensity={0.15} />
      <directionalLight color="#cfe0ff" position={[-8, 14, 6]} intensity={1.2} />
      <Suspense fallback={null}>
        <Environment files="/env/night-1k.hdr" environmentIntensity={0.3} resolution={256} frames={1}>
          {/* strip-coloured cards so metal and the floor pick up warm/green highlights */}
          <Lightformer form="rect" color="#ffb86b" intensity={12} position={[0, 6, -6]} scale={[12, 0.4, 1]} />
          <Lightformer form="rect" color="#ffb86b" intensity={8} position={[0, 6, 6]} scale={[12, 0.4, 1]} rotation={[0, Math.PI, 0]} />
          <Lightformer form="rect" color="#ffffff" intensity={6} position={[-8, 3, 0]} scale={[0.3, 6, 1]} rotation={[0, Math.PI / 2, 0]} />
          <Lightformer form="rect" color="#9fb8ff" intensity={4} position={[8, 4, 0]} scale={[4, 4, 1]} rotation={[0, -Math.PI / 2, 0]} />
        </Environment>
        <Floor low={low || isMobile} />
        <FloorLabels />
        <Hero />
        <StackTags />
        <ExperienceCards />
        {!isMobile && <Wall />}
      </Suspense>
      <AboutBust />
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
