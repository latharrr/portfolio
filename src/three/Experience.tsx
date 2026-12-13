import { Suspense, useEffect, useState } from 'react'
import { Canvas, advance } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor, useProgress } from '@react-three/drei'
import gsap from 'gsap'
import { useStore } from '../store/useStore'
import { CameraRig } from './CameraRig'
import { Corridor, frame } from './Corridor'
import { Effects } from './Effects'
import { Floor } from './Floor'
import { FloorLabels } from './FloorLabels'
import { ShippedCrate } from './ShippedCrate'

// Render on the GSAP ticker, after Lenis (lib/lenis.ts) has moved the scroll. Pauses with rAF when the tab is hidden.
const render = (t: number) => advance(t * 1000)
const hero = frame(0.04).p
const BG = '#07090d'

// Mirror real asset loading into the store so the boot loader (main chunk) never imports drei/three.
const syncLoad = (s: { progress: number; active: boolean }) => useStore.setState({ loadProgress: s.progress, loading: s.active })
syncLoad(useProgress.getState())
useProgress.subscribe(syncLoad)

export default function Experience() {
  // Below 45 fps the reflector (and bloom, in post) drop out for the rest of the visit.
  const [low, setLow] = useState(false)
  useEffect(() => {
    gsap.ticker.add(render)
    return () => gsap.ticker.remove(render)
  }, [])

  return (
    <Canvas
      frameloop="never"
      flat
      dpr={[1, 1.5]}
      camera={{ fov: 50, near: 0.1, far: 140, position: [0, 1.7, 0] }}
      onCreated={() => useStore.setState({ sceneReady: true })}
    >
      <PerformanceMonitor bounds={() => [45, 240]} onDecline={() => setLow(true)} />
      <color attach="background" args={[BG]} />
      <fogExp2 attach="fog" args={[BG, 0.028]} />
      <ambientLight intensity={0.15} />
      <directionalLight color="#cfe0ff" position={[-8, 14, 6]} intensity={1.2} />
      <Suspense fallback={null}>
        <Environment files="/env/night-1k.hdr" environmentIntensity={0.3} resolution={256} frames={1}>
          {/* strip-coloured cards so metal and the floor pick up warm/green highlights */}
          <Lightformer form="rect" color="#ffb86b" intensity={12} position={[0, 6, -6]} scale={[12, 0.4, 1]} />
          <Lightformer form="rect" color="#ffb86b" intensity={8} position={[0, 6, 6]} scale={[12, 0.4, 1]} rotation={[0, Math.PI, 0]} />
          <Lightformer form="rect" color="#7cff4f" intensity={6} position={[-8, 3, 0]} scale={[0.3, 6, 1]} rotation={[0, Math.PI / 2, 0]} />
          <Lightformer form="rect" color="#9fb8ff" intensity={4} position={[8, 4, 0]} scale={[4, 4, 1]} rotation={[0, -Math.PI / 2, 0]} />
        </Environment>
        <Floor low={low} />
        <FloorLabels />
      </Suspense>
      <CameraRig />
      <Corridor />
      <mesh position={[hero.x, 2.6, hero.z]}>
        <icosahedronGeometry args={[1.2, 1]} />
        <meshBasicMaterial color="#7cff4f" wireframe />
      </mesh>
      <ShippedCrate />
      <Effects low={low} />
    </Canvas>
  )
}
