import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MeshReflectorMaterial, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { rig } from './CameraRig'

const W = 90
const L = 340
const TILE_M = 6

// Wet concrete: blurred real-time reflections + a subtle concrete normal/roughness map.
export function Floor({ low }: { low: boolean }) {
  const [normal, rough] = useTexture(['/textures/concrete-normal.webp', '/textures/concrete-rough.webp'], (ts) =>
    (ts as THREE.Texture[]).forEach((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(W / TILE_M, L / TILE_M)
    }),
  )
  rough.colorSpace = normal.colorSpace = THREE.NoColorSpace
  // near the crate the sharp reflection doubled its seams: fade it to a dim sheen over the last 20 m
  const mirror = useRef<{ mixStrength: number }>(null)
  useFrame(() => {
    if (mirror.current) mirror.current.mixStrength = THREE.MathUtils.lerp(40, 6, THREE.MathUtils.smoothstep(rig.t, 0.93, 0.99))
  })
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -L / 2 + 25]}>
      <planeGeometry args={[W, L]} />
      {low ? (
        <meshStandardMaterial color="#0b0d12" roughness={0.6} metalness={0.6} normalMap={normal} roughnessMap={rough} />
      ) : (
        <MeshReflectorMaterial
          ref={mirror as never}
          resolution={1024}
          blur={[400, 100]}
          mixBlur={1}
          mixStrength={40}
          roughness={0.85}
          metalness={0.6}
          color="#0b0d12"
          normalMap={normal}
          normalScale={new THREE.Vector2(0.35, 0.35)}
          roughnessMap={rough}
          mirror={0}
        />
      )}
    </mesh>
  )
}
