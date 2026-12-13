import { Canvas } from '@react-three/fiber'

export default function Experience() {
  return (
    <Canvas frameloop="never" dpr={[1, 1.75]} camera={{ fov: 50, near: 0.1, far: 200, position: [0, 1.7, 0] }}>
      <color attach="background" args={['#0a0a0a']} />
      <fog attach="fog" args={['#0a0a0a', 12, 90]} />
    </Canvas>
  )
}
