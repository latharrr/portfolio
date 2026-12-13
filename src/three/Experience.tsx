import { useEffect } from 'react'
import { Canvas, advance } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import gsap from 'gsap'
import { useStore } from '../store/useStore'
import { CameraRig } from './CameraRig'
import { Corridor, frame } from './Corridor'
import { ShippedCrate } from './ShippedCrate'

// Render on the GSAP ticker, after Lenis (lib/lenis.ts) has moved the scroll. Pauses with rAF when the tab is hidden.
const render = (t: number) => advance(t * 1000)
const hero = frame(0.04).p

// Mirror real asset loading into the store so the boot loader (main chunk) never imports drei/three.
const syncLoad = (s: { progress: number; active: boolean }) => useStore.setState({ loadProgress: s.progress, loading: s.active })
syncLoad(useProgress.getState())
useProgress.subscribe(syncLoad)

export default function Experience() {
  useEffect(() => {
    gsap.ticker.add(render)
    return () => gsap.ticker.remove(render)
  }, [])

  return (
    <Canvas
      frameloop="never"
      dpr={[1, 1.75]}
      camera={{ fov: 50, near: 0.1, far: 120, position: [0, 1.7, 0] }}
      onCreated={() => useStore.setState({ sceneReady: true })}
    >
      <color attach="background" args={['#0a0a0a']} />
      <fog attach="fog" args={['#0a0a0a', 12, 60]} />
      <ambientLight intensity={0.15} />
      <directionalLight color="#cfe0ff" position={[-8, 14, 6]} intensity={2.2} />
      <CameraRig />
      <Corridor />
      <mesh position={[hero.x, 2.6, hero.z]}>
        <icosahedronGeometry args={[1.2, 1]} />
        <meshBasicMaterial color="#7cff4f" wireframe />
      </mesh>
      <ShippedCrate />
    </Canvas>
  )
}
