import { useMemo } from 'react'
import { MeshReflectorMaterial, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { PAPER, deepOwn, lin } from '../styles/palette'
import { CRATE, lineAt } from './CameraRig'
import { finGlow } from './Corridor'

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

// 8.7: a 1.2 m DEEP runner down the walked line (it leads the eye forward), widening into a DEEP pad under the crate.
function runner() {
  const N = 600, pos: number[] = [], col: number[] = [], idx: number[] = []
  const p = new THREE.Vector3(), t = new THREE.Vector3(), c = new THREE.Color()
  for (let i = 0; i <= N; i++) {
    const u = i / N
    lineAt(u, p, t)
    const sx = -t.z, sz = t.x, k = 0.6 / Math.hypot(sx, sz)
    c.setRGB(...lin(deepOwn(u)))
    pos.push(p.x + sx * k, 0, p.z + sz * k, p.x - sx * k, 0, p.z - sz * k)
    col.push(c.r, c.g, c.b, c.r, c.g, c.b)
    if (i) idx.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const runnerMat = Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }), { onBeforeCompile: finGlow })
// unlit: under the orange light a lit DEEP pad goes red, and the low sun's long crate shadow turns it black; the crate brings its own contact shadow
const padMat = new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -2 })
padMat.color.setRGB(...lin([0.56, 0.12, 48])) // shortcut: unlit EMBER (L 0.36) grades to black under AgX, so the pad is lifted to read as warm brown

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
  const run = useMemo(runner, [])
  return (
    <>
    <mesh geometry={run} material={runnerMat} position-y={0.004} receiveShadow />
    <mesh material={padMat} position={[CRATE.x, 0.004, CRATE.z]} rotation-x={-Math.PI / 2}>
      <circleGeometry args={[5, 64]} />
    </mesh>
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
    </>
  )
}
