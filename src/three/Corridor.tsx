import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LINE_LENGTH_M, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { PATH } from './CameraRig'

const SPACING_M = 8
const HALL = [0.55, 0.82] // WORK: the corridor opens into a wide, tall hall
const inHall = (u: number) => u >= HALL[0] && u <= HALL[1]
const dims = (u: number) => (inHall(u) ? { w: 11, h: 9 } : { w: 4, h: 6 }) // inner half-width, height
const WARM = new THREE.Color('#ffb86b').multiplyScalar(2.5)
const GREEN = new THREE.Color('#7cff4f').multiplyScalar(2.5)
const ACCENT = new THREE.Color('#7cff4f')
const toU = (m: number) => m / LINE_LENGTH_M

// One portal per 8 m, plus one exactly on every station start (those get the green strip).
const starts: number[] = stations.slice(1).map((s) => s.start)
const arches = [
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
  const p = PATH.getPointAt(u)
  const t = PATH.getTangentAt(u)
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
// Light strip set into the inner face, protruding 4 cm into the opening.
function strip(w: number, h: number) {
  const s = rrect(new THREE.Shape(), -w - 0.02, -1.2, w + 0.02, h + 0.02, 0.82)
  s.holes.push(rrect(new THREE.Path(), -w + 0.04, -1.2, w - 0.04, h - 0.04, 0.76))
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
  const haze = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    let k = 0
    list.forEach((a, i) => {
      const { p, yaw } = frame(a.u)
      place(body.current, i, p, yaw)
      place(glow.current, i, p, yaw)
      glow.current.setColorAt(i, a.station ? GREEN : WARM)
      // fake volumetric cone under every 4th portal
      if (a.i % 4 === 0) place(haze.current, k++, p, yaw, h / 2, w * 0.85, h, w * 0.85)
    })
    haze.current.count = k
    for (const m of [body, glow, haze]) m.current.instanceMatrix.needsUpdate = true
    glow.current.instanceColor!.needsUpdate = true
  }, [list, h, w])
  return (
    <>
      <instancedMesh ref={body} args={[geo[0], undefined, list.length]}>
        <meshStandardMaterial color="#1a2236" roughness={0.35} metalness={0.2} />
      </instancedMesh>
      <instancedMesh ref={glow} args={[geo[1], undefined, list.length]}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={haze} args={[undefined, undefined, list.length]}>
        <coneGeometry args={[1, 1, 32, 1, true]} />
        <primitive object={hazeMat} attach="material" />
      </instancedMesh>
    </>
  )
}

// Soft light cone: fades where seen edge-on and toward the floor, so it reads as haze, not a pyramid.
const hazeMat = new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color('#ffb86b') }, uOpacity: { value: 0.06 } },
  vertexShader: /* glsl */ `
    varying float vA;
    void main() {
      mat4 m = modelMatrix * instanceMatrix;
      vec4 wp = m * vec4(position, 1.0);
      vec3 n = normalize(mat3(m) * normal);
      float d = distance(cameraPosition, wp.xyz);
      float facing = abs(dot(n, normalize(cameraPosition - wp.xyz)));
      vA = pow(facing, 2.0) * mix(0.15, 1.0, uv.y) * exp(-0.025 * d) * smoothstep(3.0, 10.0, d); // fade out when the camera is inside it
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; uniform float uOpacity; varying float vA;
    void main() { gl_FragColor = vec4(uColor * uOpacity * vA * 2.0, 1.0); }`,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
})

// Krupowies-style rhythm: navy wall panels with thin vertical fins every metre between portals.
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
      <instancedMesh ref={fins} args={[undefined, undefined, slots.length * 2]}>
        <boxGeometry args={[0.6, 1, 0.06]} />
        <meshStandardMaterial color="#0b1530" roughness={0.5} metalness={0.3} />
      </instancedMesh>
      <instancedMesh ref={panels} args={[undefined, undefined, slots.length * 2]}>
        <boxGeometry args={[0.1, 1, FIN_STEP + 0.02]} />
        <meshStandardMaterial color="#0b1530" roughness={0.8} />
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
      <HallGrid />
    </group>
  )
}

// 0.15 m emissive line across the floor at each station start; the active one pulses.
function StationLines() {
  const mats = useRef<THREE.MeshBasicMaterial[]>([])
  useFrame(({ clock }) => {
    const active = useStore.getState().activeStation
    mats.current.forEach((mat, i) => {
      const k = i + 1 === active ? 1 + 1.5 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 3)) : 1
      mat.color.copy(ACCENT).multiplyScalar(k)
    })
  })
  return starts.map((u, i) => {
    const { p, yaw } = frame(u)
    return (
      <mesh key={u} position={[p.x, 0.012, p.z]} rotation={[-Math.PI / 2, 0, yaw]}>
        <planeGeometry args={[2 * dims(u).w, 0.15]} />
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
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c
        o.position.set((c - (COLS - 1) / 2) * PITCH, 0, (r - (ROWS - 1) / 2) * PITCH)
        o.rotation.set(-Math.PI / 2, 0, 0)
        o.scale.set(1, 1, 1)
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
