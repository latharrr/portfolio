import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LINE_LENGTH_M, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { lineAt } from './CameraRig'
import { T } from '../styles/tokens'

const SPACING_M = 8
const HALL = [0.55, 0.82] // WORK: the corridor opens into a wide, tall hall
const inHall = (u: number) => u >= HALL[0] && u <= HALL[1]
export const dims = (u: number) => (inHall(u) ? { w: 11, h: 9 } : { w: 4, h: 6 }) // inner half-width, height
const toU = (m: number) => m / LINE_LENGTH_M
const ink = new THREE.Color(T.ink)

// One portal per 8 m, plus one exactly on every station start .
const starts: number[] = stations.slice(1).map((s) => s.start)
export const arches = [
  ...Array.from({ length: Math.floor(LINE_LENGTH_M / SPACING_M) }, (_, i) => toU((i + 1) * SPACING_M)).filter(
    (u) => starts.every((s) => Math.abs(u - s) > toU(3)),
  ),
  ...starts,
]
  .filter((u) => u < 0.95) // keep the finale open around the crate
  .sort((a, b) => a - b)
  .map((u, i) => ({ u, i, station: starts.includes(u) }))

// Floor frame at arc fraction u: position, yaw along the line, and the sideways unit vector.
export function frame(u: number) {
  const t = new THREE.Vector3()
  const p = lineAt(u, new THREE.Vector3(), t)
  return { p, yaw: Math.atan2(t.x, t.z), side: new THREE.Vector3(-t.z, 0, t.x).normalize() }
}

function rrect<P extends THREE.Path>(path: P, x0: number, y0: number, x1: number, y1: number, r: number) {
  path.moveTo(x0 + r, y0)
  path.lineTo(x1 - r, y0)
  path.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false)
  path.lineTo(x1, y1 - r)
  path.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false)
  path.lineTo(x0 + r, y1)
  path.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false)
  path.lineTo(x0, y0 + r)
  path.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false)
  return path
}

// Rounded-rectangle portal: 0.6 m frame, 0.8 m inner radius, 1.2 m deep. The bottom sits under the floor.
function portal(w: number, h: number) {
  const s = rrect(new THREE.Shape(), -w - 0.6, -1.8, w + 0.6, h + 0.6, 1.4)
  s.holes.push(rrect(new THREE.Path(), -w, -1.2, w, h, 0.8))
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 10 })
  return g.translate(0, 0, -0.6)
}
// Light strip set into the inner face, protruding 10 cm into the opening: 12 cm face, ≥ 2 px out to ~25 m (no shimmer).
function strip(w: number, h: number) {
  const s = rrect(new THREE.Shape(), -w - 0.02, -1.2, w + 0.02, h + 0.02, 0.82)
  s.holes.push(rrect(new THREE.Path(), -w + 0.1, -1.2, w - 0.1, h - 0.1, 0.7))
  return new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.05)
}

const o = new THREE.Object3D()
function place(mesh: THREE.InstancedMesh, i: number, p: THREE.Vector3, yaw: number, y = 0, sx = 1, sy = 1, sz = 1) {
  o.position.set(p.x, y, p.z)
  o.rotation.set(0, yaw, 0)
  o.scale.set(sx, sy, sz)
  o.updateMatrix()
  mesh.setMatrixAt(i, o.matrix)
}

function Portals({ hall }: { hall: boolean }) {
  const list = arches.filter((a) => inHall(a.u) === hall)
  const { w, h } = hall ? dims(0.6) : dims(0)
  const geo = useMemo(() => [portal(w, h), strip(w, h)], [w, h])
  const body = useRef<THREE.InstancedMesh>(null!)
  const glow = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    list.forEach((a, i) => {
      const { p, yaw } = frame(a.u)
      place(body.current, i, p, yaw)
      place(glow.current, i, p, yaw)
    })
    for (const m of [body, glow]) m.current.instanceMatrix.needsUpdate = true
  }, [list, h, w])
  return (
    <>
      <instancedMesh ref={body} args={[geo[0], undefined, list.length]} castShadow receiveShadow>
        <meshStandardMaterial color={T.arch} roughness={0.8} />
      </instancedMesh>
      {/* thin warm light line on the inner edge: the only emissive in the scene besides the finale */}
      <instancedMesh ref={glow} args={[geo[1], undefined, list.length]}>
        <meshStandardMaterial color={T.strip} emissive={T.strip} emissiveIntensity={1.2} roughness={0.6} />
      </instancedMesh>
    </>
  )
}

// Krupowies-style rhythm: navy wall panels (the contrast anchor) with thin vertical fins every metre between portals.
const FIN_STEP = 1
const slots = Array.from({ length: Math.floor(LINE_LENGTH_M * 0.95) }, (_, i) => toU(i * FIN_STEP + 0.5)).filter((u) =>
  arches.every((a) => Math.abs(a.u - u) > toU(0.9)),
)
function Walls() {
  const fins = useRef<THREE.InstancedMesh>(null!)
  const panels = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    slots.forEach((u, i) => {
      const { p, yaw, side } = frame(u)
      const { w, h } = dims(u)
      for (const s of [0, 1]) {
        const sign = s ? 1 : -1
        const at = p.clone().addScaledVector(side, sign * (w + 0.9))
        place(fins.current, i * 2 + s, at, yaw, (h + 0.6) / 2, 1, h + 0.6, 1)
        place(panels.current, i * 2 + s, p.clone().addScaledVector(side, sign * (w + 1.25)), yaw, (h + 0.6) / 2, 1, h + 0.6, 1)
      }
    })
    fins.current.instanceMatrix.needsUpdate = panels.current.instanceMatrix.needsUpdate = true
  }, [])
  return (
    <>
      <instancedMesh ref={fins} args={[undefined, undefined, slots.length * 2]} castShadow receiveShadow>
        <boxGeometry args={[0.6, 1, 0.06]} />
        <meshStandardMaterial color={T.navy} roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={panels} args={[undefined, undefined, slots.length * 2]} castShadow receiveShadow>
        <boxGeometry args={[0.1, 1, FIN_STEP + 0.02]} />
        <meshStandardMaterial color={T.navy} roughness={0.6} />
      </instancedMesh>
    </>
  )
}

export function Corridor() {
  return (
    <group>
      <Portals hall={false} />
      <Portals hall />
      <Walls />
      <StationLines />
    </group>
  )
}

// A printed ink line across the floor at each station start; the active one reads a little darker.
function StationLines() {
  const mats = useRef<THREE.MeshBasicMaterial[]>([])
  useFrame(() => {
    const active = useStore.getState().activeStation
    mats.current.forEach((mat, i) => (mat.opacity = i + 1 === active ? 0.35 : 0.16))
  })
  return starts.map((u, i) => {
    const { p, yaw } = frame(u)
    return (
      <mesh key={u} position={[p.x, 0.012, p.z]} rotation={[-Math.PI / 2, 0, yaw]}>
        <planeGeometry args={[2 * dims(u).w, 0.06]} />
        <meshBasicMaterial ref={(el) => void (el && (mats.current[i] = el))} color={ink} transparent depthWrite={false} />
      </mesh>
    )
  })
}
