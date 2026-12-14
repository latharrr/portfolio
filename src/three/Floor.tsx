import { useMemo } from 'react'
import { MeshReflectorMaterial, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { PAPER } from '../styles/palette'

const W = 90
const L = 340
const TILE_M = 6

// One 6 m tile: white with a 1 cm seam on two edges, multiplied into the floor colour.
function seams() {
  const n = 1024
  const c = Object.assign(document.createElement('canvas'), { width: n, height: n })
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, n, n)
  g.fillStyle = '#b4b7bc'
  const px = Math.max(1, Math.round((0.01 / TILE_M) * n))
  g.fillRect(0, 0, n, px)
  g.fillRect(0, 0, px, n)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(W / TILE_M, L / TILE_M)
  t.anisotropy = 8
  return t
}

// Matte paper-white concrete: it takes the room's light, with a low blurred sheen so colour pools softly, tile seams, the concrete normal/roughness maps. Takes the sun's shadows.
export function Floor({ low }: { low: boolean }) {
  const [normal, rough] = useTexture(['/textures/concrete-normal.webp', '/textures/concrete-rough.webp'], (ts) =>
    (ts as THREE.Texture[]).forEach((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(W / TILE_M, L / TILE_M)
    }),
  )
  rough.colorSpace = normal.colorSpace = THREE.NoColorSpace
  const map = useMemo(seams, [])
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -L / 2 + 25]} receiveShadow>
      <planeGeometry args={[W, L]} />
      {low ? (
        <meshStandardMaterial color={PAPER} map={map} roughness={0.85} metalness={0.05} normalMap={normal} roughnessMap={rough} />
      ) : (
        <MeshReflectorMaterial
          resolution={1024}
          blur={[600, 200]}
          mixBlur={1}
          // drei multiplies albedo by (1 − mirror + reflection × mixStrength): 6 whites out a light floor; 0.4 lets coloured light pool softly
          mixStrength={0.4}
          roughness={0.85}
          metalness={0.05}
          color={PAPER}
          map={map}
          normalMap={normal}
          normalScale={new THREE.Vector2(0.35, 0.35)}
          roughnessMap={rough}
          mirror={0.3}
        />
      )}
    </mesh>
  )
}
