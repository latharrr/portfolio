import { useEffect } from 'react'
import { Canvas, advance } from '@react-three/fiber'
import gsap from 'gsap'
import { CameraRig } from './CameraRig'
import { Corridor, Placeholders } from './Corridor'

// Render on the GSAP ticker, after Lenis (lib/lenis.ts) has moved the scroll. Pauses with rAF when the tab is hidden.
const render = (t: number) => advance(t * 1000)

export default function Experience() {
  useEffect(() => {
    gsap.ticker.add(render)
    return () => gsap.ticker.remove(render)
  }, [])

  return (
    <Canvas frameloop="never" dpr={[1, 1.75]} camera={{ fov: 50, near: 0.1, far: 200, position: [0, 1.7, 0] }}>
      <color attach="background" args={['#0a0a0a']} />
      <fog attach="fog" args={['#0a0a0a', 12, 90]} />
      <hemisphereLight args={['#cfd4da', '#0b1530', 2.2]} />
      <directionalLight position={[10, 20, 5]} intensity={1.2} />
      <CameraRig />
      <Corridor />
      <Placeholders />
    </Canvas>
  )
}
