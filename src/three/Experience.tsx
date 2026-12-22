import { isMobile, startLight, startWeak } from '../lib/device'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Canvas, advance } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor, useProgress } from '@react-three/drei'
import { loop } from '../lib/lenis'
import { detectQuality } from '../lib/quality'
import { useStore } from '../store/useStore'
import { CameraRig } from './CameraRig'
import { Corridor } from './Corridor'
import { Effects } from './Effects'
import { Floor } from './Floor'
import { FloorLabels } from './FloorLabels'
import { Hero } from './Hero'
import { Line } from './Line'
import { Pal } from './Pal'
import { Play } from './Play'
import { ShippedCrate } from './ShippedCrate'
import { ExperienceCards, StackTags } from './Stations3D'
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

detectQuality().catch(() => {}) // no answer: stay on the standard tier

export default function Experience() {
  // Render tier, one way for the rest of the visit. 0 full; 1 (below 45 fps, or a known weak GPU) no reflector
  // or MSAA at 1× pixels; 2 (still below 28 fps, so a phone's 30 fps battery saver stays on 1; or known to be weak at the start) 0.9× pixels, no shadows; 3 (slow even so) 0.7×, no SMAA.
  // Not under ?debug=motion, whose frame-stepped capture runs far below 45 fps.
  // `high` sits above tier 0: up to 2× pixels and 2048 px boards (Wall); below 50 fps for ~2 s it is gone for the visit.
  const [tier, setTier] = useState(startWeak ? 2 : startLight ? 1 : 0)
  const high = useStore((s) => s.high)
  // Render inside the one clock (lib/lenis.ts), after Lenis and the walk spring. advance() takes seconds.
  useEffect(() => {
    loop.render = (t) => void (useStore.getState().covered || advance(t)) // the case study covers the scene: skip it
    return () => void (loop.render = () => {})
  }, [])

  return (
    <Canvas
      shadows
      frameloop="never"
      resize={{ scroll: false, offsetSize: true }} // offsetSize: the stage mounts at scale 1.04, and measuring that left the canvas 4% too big for good; the canvas is fixed: re-measuring on every scroll end re-sized R3F (setSize + the STACK relax), a 50 ms phone hitch
      flat
      dpr={high ? [1, 2] : tier === 3 ? 0.7 : tier === 2 ? 0.9 : tier ? (isMobile ? [1, 1.25] : 1) : [1, 1.5]}
      camera={{ fov: 50, near: 0.5, far: 140, position: [0, 1.7, 0] }}
      // the 900vh spacer sits over the canvas: take pointer events from #root so 3D tags can be hovered
      eventSource={document.getElementById('root')!}
      eventPrefix="client"
      onCreated={() => useStore.setState({ sceneReady: true })}
    >
      <StageGuard />
      <PerformanceMonitor key={String(high)} iterations={high ? 8 : 10} bounds={() => [high ? 50 : tier ? 28 : 45, 240]}
        onDecline={({ fps }) => debugMotion || (high ? useStore.setState({ high: false }) : setTier((t) => (fps < 20 ? 3 : Math.min(3, t + 1))))} />{/* far too slow: don't stop halfway down */}
      <color attach="background" args={[PAPER]} />
      <fog attach="fog" args={[PAPER, T.fogNear, T.fogFar]} /* recoloured per frame by Sky */ />
      <Sky />
      <Sun shadows={tier < 2} />
      <Suspense fallback={null}>
        {/* a photographer's studio for the lacquer to mirror; the scene at large takes only a trace of it */}
        <Environment environmentIntensity={0.12} resolution={256} frames={1}>
          <color attach="background" args={['#8E9AA6']} />
          <Lightformer form="rect" color="#ffffff" intensity={3} position={[0, 10, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[12, 8, 1]} />
          <Lightformer form="rect" color="#FFF1DE" intensity={2.5} position={[8, 4, 6]} target={[0, 0, 0]} scale={[2, 9, 1]} />
          <Lightformer form="rect" color="#E4EEFF" intensity={1.5} position={[-9, 3, 3]} target={[0, 0, 0]} scale={[3, 7, 1]} />
          <mesh position-y={-6} rotation-x={-Math.PI / 2}><planeGeometry args={[60, 60]} /><meshBasicMaterial color="#D9D2C4" /></mesh>
        </Environment>
        <Floor low={tier > 0} />
        <FloorLabels />
        <Hero />
        <Line />
        {/* phones: the bottom sheets carry all three, a 3D card would sit half behind the sheet */}
        {!isMobile && <StackTags />}
        {!isMobile && <ExperienceCards />}
        {!isMobile && <Wall />}
      </Suspense>
      <CameraRig />
      <Corridor />
      <ShippedCrate />
      <Play />
      <Pal blob={tier > 1} />{/* after the camera: his speech bubble is placed with this frame's view */}
      <Effects key={`${tier}${high}`} low={tier > 0} bare={tier === 3} />{/* key: the composer only reads the pixel ratio when it is built */}
      {debugMotion && (
        <Suspense fallback={null}>
          <MotionProbe />
        </Suspense>
      )}
    </Canvas>
  )
}
