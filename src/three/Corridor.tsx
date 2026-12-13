import { useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { Grid } from '@react-three/drei'
import { stations } from '../data/content'
import { PATH } from './CameraRig'

const SPACING_M = 8
const HALF_W = 4 // corridor half-width
const H = 6 // arch height
const HALL = [0.55, 0.82] // work station: corridor opens into a hall, no arches

const len = PATH.getLength()
const arches = Array.from({ length: Math.floor(len / SPACING_M) }, (_, i) => ((i + 1) * SPACING_M) / len).filter(
  (u) => u < HALL[0] || u > HALL[1],
)

// Frame at arc fraction u: position on the line and yaw facing along it.
function frame(u: number) {
  const p = PATH.getPointAt(u)
  const t = PATH.getTangentAt(u)
  return { p, yaw: Math.atan2(t.x, t.z), side: new THREE.Vector3(-t.z, 0, t.x).normalize() }
}

const m = new THREE.Matrix4()
const q = new THREE.Quaternion()
const up = new THREE.Vector3(0, 1, 0)
const one = new THREE.Vector3(1, 1, 1)

export function Corridor() {
  const pillars = useRef<THREE.InstancedMesh>(null!)
  const beams = useRef<THREE.InstancedMesh>(null!)

  useLayoutEffect(() => {
    arches.forEach((u, i) => {
      const { p, yaw, side } = frame(u)
      q.setFromAxisAngle(up, yaw)
      for (const s of [-1, 1]) {
        const pos = p.clone().addScaledVector(side, s * HALF_W).setY(H / 2)
        pillars.current.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), m.compose(pos, q, one))
      }
      beams.current.setMatrixAt(i, m.compose(p.clone().setY(H), q, one))
    })
    pillars.current.instanceMatrix.needsUpdate = beams.current.instanceMatrix.needsUpdate = true
  }, [])

  return (
    <group>
      <instancedMesh ref={pillars} args={[undefined, undefined, arches.length * 2]}>
        <boxGeometry args={[0.6, H, 0.6]} />
        <meshStandardMaterial color="#6b7280" />
      </instancedMesh>
      <instancedMesh ref={beams} args={[undefined, undefined, arches.length]}>
        <boxGeometry args={[HALF_W * 2 + 0.6, 0.5, 0.6]} />
        <meshStandardMaterial color="#6b7280" />
      </instancedMesh>

      <Grid infiniteGrid cellSize={1} sectionSize={8} cellColor="#1c1f24" sectionColor="#2c3138" fadeDistance={90} followCamera />

      {/* Station markers: accent strip on the floor where each station starts. */}
      {stations.map((s) => {
        const { p, yaw } = frame(Math.max(s.start, 0.02))
        return (
          <mesh key={s.id} position={[p.x, 0.01, p.z]} rotation={[-Math.PI / 2, 0, yaw]}>
            <planeGeometry args={[HALF_W * 2, 1.2]} />
            <meshBasicMaterial color="#7cff4f" />
          </mesh>
        )
      })}
    </group>
  )
}

// Greybox stand-ins for the hero "?" (stage 0) and the shipped crate (finale).
export function Placeholders() {
  const start = frame(0.04)
  const end = PATH.getPointAt(1).addScaledVector(PATH.getTangentAt(1), 8)
  return (
    <>
      <mesh position={[start.p.x, 2.2, start.p.z]}>
        <icosahedronGeometry args={[1.2, 1]} />
        <meshBasicMaterial color="#7cff4f" wireframe />
      </mesh>
      <mesh position={[end.x, 1, end.z]}>
        <boxGeometry args={[2, 2, 2]} />
        <meshStandardMaterial color="#5b3bff" />
      </mesh>
    </>
  )
}
