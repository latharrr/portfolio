import { useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Grid } from '@react-three/drei'
import { LINE_LENGTH_M, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { PATH } from './CameraRig'

const SPACING_M = 8
const HALL = [0.55, 0.82] // WORK: the corridor opens into a wide, tall hall
const inHall = (u: number) => u >= HALL[0] && u <= HALL[1]
const dims = (u: number) => (inHall(u) ? { w: 11, h: 9 } : { w: 4, h: 6 }) // half-width, height
const ACCENT = new THREE.Color('#7cff4f')

const arches = Array.from({ length: Math.floor(LINE_LENGTH_M / SPACING_M) }, (_, i) => ((i + 1) * SPACING_M) / LINE_LENGTH_M).filter(
  (u) => u < 0.95, // keep the finale open around the crate
)

// Floor frame at arc fraction u: position, yaw along the line, and the sideways unit vector.
export function frame(u: number) {
  const p = PATH.getPointAt(u)
  const t = PATH.getTangentAt(u)
  return { p, yaw: Math.atan2(t.x, t.z), side: new THREE.Vector3(-t.z, 0, t.x).normalize() }
}

const m = new THREE.Matrix4()
const q = new THREE.Quaternion()
const pos = new THREE.Vector3()
const scl = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

export function Corridor() {
  const pillars = useRef<THREE.InstancedMesh>(null!)
  const beams = useRef<THREE.InstancedMesh>(null!)
  const warm = useRef<THREE.InstancedMesh>(null!)

  useLayoutEffect(() => {
    let k = 0
    arches.forEach((u, i) => {
      const { p, yaw, side } = frame(u)
      const { w, h } = dims(u)
      q.setFromAxisAngle(UP, yaw)
      for (const s of [-1, 1]) {
        pos.copy(p).addScaledVector(side, s * w).setY(h / 2)
        pillars.current.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), m.compose(pos, q, scl.set(1, h, 1)))
      }
      beams.current.setMatrixAt(i, m.compose(pos.copy(p).setY(h), q, scl.set(2 * w + 0.6, 1, 1)))
      if (i % 3 === 0) warm.current.setMatrixAt(k++, m.compose(pos.copy(p).setY(h - 0.28), q, scl.set(2 * w - 0.6, 1, 1)))
    })
    warm.current.count = k
    pillars.current.instanceMatrix.needsUpdate = beams.current.instanceMatrix.needsUpdate = warm.current.instanceMatrix.needsUpdate = true
  }, [])

  return (
    <group>
      <instancedMesh ref={pillars} args={[undefined, undefined, arches.length * 2]}>
        <boxGeometry args={[0.6, 1, 0.6]} />
        <meshStandardMaterial color="#6b7280" />
      </instancedMesh>
      <instancedMesh ref={beams} args={[undefined, undefined, arches.length]}>
        <boxGeometry args={[1, 0.5, 0.6]} />
        <meshStandardMaterial color="#6b7280" />
      </instancedMesh>
      {/* Warm rim strip under every 3rd beam: emissive geometry, not lights. */}
      <instancedMesh ref={warm} args={[undefined, undefined, arches.length]}>
        <boxGeometry args={[1, 0.06, 0.3]} />
        <meshBasicMaterial color="#ffb86b" toneMapped={false} />
      </instancedMesh>
      <Grid infiniteGrid followCamera cellSize={1} sectionSize={8} cellColor="#1c1f24" sectionColor="#2c3138" fadeDistance={60} />
      <StationLines />
      <HallGrid />
    </group>
  )
}

// 0.6 m emissive line across the floor at each station start, 30% intensity; the active one pulses.
function StationLines() {
  const mats = useRef<THREE.MeshBasicMaterial[]>([])
  useFrame(({ clock }) => {
    const active = useStore.getState().activeStation
    mats.current.forEach((mat, i) => {
      const k = i === active ? 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 3)) : 0.3
      mat.color.copy(ACCENT).multiplyScalar(k)
    })
  })
  return stations.map((s, i) => {
    const u = Math.max(s.start, 0.02)
    const { p, yaw } = frame(u)
    return (
      <mesh key={s.id} position={[p.x, 0.01, p.z]} rotation={[-Math.PI / 2, 0, yaw]}>
        <planeGeometry args={[2 * dims(u).w, 0.6]} />
        <meshBasicMaterial ref={(el) => void (el && (mats.current[i] = el))} toneMapped={false} />
      </mesh>
    )
  })
}

// Greybox of the WORK wall: 4 across × 6 along, 2.2 m pitch, tilted 12° side to side, under the camera's sweep.
const COLS = 4
const ROWS = 6
const PITCH = 2.2
const PALETTE = ['#4b5563', '#5b3bff', '#7cff4f', '#ffb86b', '#9ca3af', '#38bdf8'].map((c) => new THREE.Color(c))

function HallGrid() {
  const ref = useRef<THREE.InstancedMesh>(null!)
  const { p, yaw } = frame(0.71)
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c
        o.position.set((c - (COLS - 1) / 2) * PITCH, 0, (r - (ROWS - 1) / 2) * PITCH)
        o.rotation.set(-Math.PI / 2, 0, 0)
        o.updateMatrix()
        ref.current.setMatrixAt(i, o.matrix)
        ref.current.setColorAt(i, PALETTE[(r * 7 + c * 3) % PALETTE.length])
      }
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.instanceColor!.needsUpdate = true
  }, [])
  return (
    <group position={[p.x, 0.9, p.z]} rotation={[0, yaw, 0]}>
      <group rotation={[0, 0, THREE.MathUtils.degToRad(12)]}>
        <instancedMesh ref={ref} args={[undefined, undefined, COLS * ROWS]}>
          <planeGeometry args={[2, 1.25]} />
          <meshStandardMaterial side={THREE.DoubleSide} roughness={0.6} />
        </instancedMesh>
      </group>
    </group>
  )
}
