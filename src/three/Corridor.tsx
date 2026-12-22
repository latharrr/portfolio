import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LINE_LENGTH_M, stations } from '../data/content'
import { lineAt, rig } from './CameraRig'
import { PAPER, ROOMS, SIGNAL, lin, roomOwn } from '../styles/palette'
import { isMobile } from '../lib/device'
import { walk } from '../lib/lenis'
import { handoff } from '../lib/handoff'
import { note } from '../lib/sound'
import { prefersReducedMotion } from '../lib/useReducedMotion'

const SPACING_M = 8
const HALL = [0.55, 0.82] // WORK: the corridor opens into a wide, tall hall
const inHall = (u: number) => u >= HALL[0] && u <= HALL[1]
export const dims = (u: number) => (inHall(u) ? { w: 11, h: 9 } : { w: 4, h: 6 }) // inner half-width, height
const toU = (m: number) => m / LINE_LENGTH_M
const FRONT_M = 15 // the walk starts outside: an open forecourt for the "?" before the first arch
const paper = new THREE.Color(PAPER)

// One portal per 8 m, plus one exactly on every station start. The middle corridor (p 0.15–0.45) breaks the grid with a
// 6/9/12 m rhythm so the walk through STACK and EXPERIENCE doesn't read as tiled.
const MID = [0.142, 0.49]
const RHYTHM = [6, 9, 12]
const starts: number[] = stations.slice(1).map((s) => s.start)
const midMarks: number[] = []
for (let m = Math.ceil((MID[0] * LINE_LENGTH_M) / SPACING_M) * SPACING_M, k = 0; m < MID[1] * LINE_LENGTH_M; m += RHYTHM[k++ % 3]) midMarks.push(m)
export const arches = [
  ...Array.from({ length: Math.floor(LINE_LENGTH_M / SPACING_M) }, (_, i) => (i + 1) * SPACING_M)
    .filter((m) => m < MID[0] * LINE_LENGTH_M || m > MID[1] * LINE_LENGTH_M)
    .concat(midMarks)
    .map(toU)
    .filter((u) => starts.every((s) => Math.abs(u - s) > toU(3))),
  ...starts,
]
  .filter((u) => u > toU(FRONT_M) && u < 0.95) // the finale stays open around the crate too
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

const CURVE = isMobile ? 6 : 10
// Rounded-rectangle portal: 0.6 m frame, 0.8 m inner radius, 1.2 m deep. The bottom sits under the floor.
function portal(w: number, h: number) {
  const s = rrect(new THREE.Shape(), -w - 0.6, -1.8, w + 0.6, h + 0.6, 1.4)
  s.holes.push(rrect(new THREE.Path(), -w, -1.2, w, h, 0.8))
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: isMobile ? 1 : 2, curveSegments: CURVE })
  return g.translate(0, 0, -0.6)
}
// The painted lining of the opening: the room's pigment on the arch's inner face, 10 cm in from each edge.
function lining(w: number, h: number) {
  const s = rrect(new THREE.Shape(), -w - 0.02, -1.2, w + 0.02, h + 0.02, 0.82)
  s.holes.push(rrect(new THREE.Path(), -w + 0.02, -1.2, w - 0.02, h - 0.02, 0.78))
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: CURVE }).translate(0, 0, -0.5)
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
  const geo = useMemo(() => [portal(w, h), lining(w, h)], [w, h])
  const body = useRef<THREE.InstancedMesh>(null!)
  const paint = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    const c = new THREE.Color()
    list.forEach((a, i) => {
      const { p, yaw } = frame(a.u)
      place(body.current, i, p, yaw)
      place(paint.current, i, p, yaw)
      paint.current.setColorAt(i, c.setRGB(...lin(roomOwn(a.u))))
    })
    for (const m of [body, paint]) m.current.instanceMatrix.needsUpdate = true
    paint.current.instanceColor!.needsUpdate = true
  }, [list, h, w])
  return (
    <>
      <instancedMesh ref={body} args={[geo[0], undefined, list.length]} castShadow receiveShadow>
        <meshStandardMaterial color={paper} roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={paint} args={[geo[1], undefined, list.length]} receiveShadow>
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
    </>
  )
}

// White plaster walls with a pigment slat every metre between the portals. The slats are an instrument: they come up out of the
// floor ahead of the companion, and each one turns on its own spring, flushes with colour and rings when it is touched (pluck).
const FIN_STEP = 1
const slots = Array.from({ length: Math.floor(LINE_LENGTH_M * 0.95) }, (_, i) => toU(i * FIN_STEP + 0.5)).filter((u) =>
  u > arches[0].u && arches.every((a) => Math.abs(a.u - u) > toU(0.9)),
)
const slotM = slots.map((u) => u * LINE_LENGTH_M)
const FINS = slots.length * 2 // 2i: the line's left, 2i + 1: its right
const fin = { a: new Float32Array(FINS), v: new Float32Array(FINS), glow: new Float32Array(FINS), up: new Float32Array(FINS).fill(-1), keep: new Float32Array(FINS) }
const white = slots.flatMap((u) => Array(2).fill(roomOwn(u) === ROOMS[4].room)) as boolean[] // WORK starts as bare plaster and keeps the colour of whatever touches it
const base = slots.flatMap((u) => Array(2).fill(new THREE.Color().setRGB(...lin(roomOwn(u))))) as THREE.Color[]
const FLUSH = [SIGNAL, ...ROOMS.filter((r) => r.name !== 'Plaster').map((r) => r.room)].map((c) => new THREE.Color().setRGB(...lin(c)))
export const wall: { fins: THREE.InstancedMesh | null } = { fins: null } // for the pointer's raycast (Play.tsx)
export const finIndex = (m: number, side: number) => {
  let b = 0
  for (let i = 1; i < slotM.length; i++) if (Math.abs(slotM[i] - m) < Math.abs(slotM[b] - m)) b = i
  return 2 * b + (side > 0 ? 1 : 0)
}
/** Touch a slat: speed in rad/s (sign = which way it turns). Quiet ones move without ringing. */
export function pluck(i: number, speed: number, ring = 1) {
  if (i < 0 || i >= FINS || fin.up[i] < 0.6) return
  fin.v[i] = THREE.MathUtils.clamp(fin.v[i] + speed, -16, 16)
  fin.glow[i] = Math.max(fin.glow[i], Math.min(1, Math.abs(speed) / 7))
  if (white[i] && Math.abs(speed) > 1) fin.keep[i] = 1
  if (ring) note(i >> 1, Math.min(1, Math.abs(speed) / 12) * ring)
}
const RISE = [20, 46] // m ahead of the camera: standing, and still under the floor
const still = prefersReducedMotion()

function Walls() {
  const fins = useRef<THREE.InstancedMesh>(null!)
  const panels = useRef<THREE.InstancedMesh>(null!)
  const at = useMemo(() => new Float32Array(FINS * 4), []) // x, z, yaw, height
  const last = useRef(0)
  useLayoutEffect(() => {
    slots.forEach((u, i) => {
      const { p, yaw, side } = frame(u), { w, h } = dims(u)
      for (const s of [0, 1]) {
        const sign = s ? 1 : -1, k = i * 2 + s
        at.set([p.x + side.x * sign * (w + 0.9), p.z + side.z * sign * (w + 0.9), yaw, h + 0.6], k * 4)
        fins.current.setColorAt(k, base[k])
        place(panels.current, k, p.clone().addScaledVector(side, sign * (w + 1.25)), yaw, (h + 0.6) / 2, 1, h + 0.6, 1)
      }
    })
    fin.up.fill(-1) // placed by the first frame
    wall.fins = fins.current
    fins.current.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -LINE_LENGTH_M / 2), LINE_LENGTH_M) // or three caches one from before they were placed, and no ray ever hits
    panels.current.instanceMatrix.needsUpdate = true
  }, [at])
  useFrame((_, dt) => {
    const mesh = fins.current, E = mesh.instanceMatrix.array as Float32Array, C = mesh.instanceColor!.array as Float32Array
    const cam = rig.t * LINE_LENGTH_M, ss = THREE.MathUtils.smoothstep
    const palM = cam + 10 + 18 * ss(cam, 122, 140) * (1 - ss(cam, 180, 210)) // the hall is too wide to see its walls beside the ball: there the wave runs ahead
    // the slats either side ring as he goes by
    if (!still && walk.r === 0 && Math.abs(palM - last.current) < 4)
      for (let i = 0; i < slotM.length; i++)
        if ((slotM[i] > last.current) !== (slotM[i] > palM)) {
          const d = palM > last.current ? 1 : -1, k = Math.min(1, Math.abs(walk.v) * 40)
          pluck(2 * i, -d * 5.5 * k, 0.35), pluck(2 * i + 1, d * 5.5 * k, 0)
        }
    last.current = palM
    const reach = still || walk.r > 0 ? 1e3 : (handoff.intro - 1) * 46, h = Math.min(dt, 1 / 30)
    let moved = false, tinted = false
    for (let k = 0; k < FINS; k++) {
      const ahead = slotM[k >> 1] - cam - reach + ((k * 7) % 5) * 0.9 // ragged, like organ pipes
      const x = THREE.MathUtils.clamp((RISE[1] - ahead) / (RISE[1] - RISE[0]), 0, 1), up = 1 - (1 - x) ** 3
      const live = Math.abs(fin.a[k]) + Math.abs(fin.v[k]) > 1e-3
      if (live) {
        fin.v[k] += (-90 * fin.a[k] - 3.4 * fin.v[k]) * h // ω 9.5, ζ 0.18: four or five swings, then still
        fin.a[k] += fin.v[k] * h
        if (Math.abs(fin.a[k]) + Math.abs(fin.v[k]) <= 1e-3) fin.a[k] = fin.v[k] = 0
      }
      if (fin.glow[k] > fin.keep[k] || (fin.keep[k] && fin.glow[k] < 1)) {
        fin.glow[k] = fin.keep[k] ? Math.min(1, fin.glow[k] + h * 4) : Math.max(0, fin.glow[k] - h * 0.8)
        const b = base[k], f = FLUSH[(white[k] ? k >> 3 : k >> 1) % FLUSH.length], g = fin.glow[k]
        C[3 * k] = b.r + (f.r - b.r) * g, C[3 * k + 1] = b.g + (f.g - b.g) * g, C[3 * k + 2] = b.b + (f.b - b.b) * g
        tinted = true
      }
      if (!live && up === fin.up[k]) continue
      fin.up[k] = up
      const [X, Z, yaw, H] = [at[4 * k], at[4 * k + 1], at[4 * k + 2] + fin.a[k], at[4 * k + 3]], c = Math.cos(yaw), s = Math.sin(yaw), o = 16 * k
      E[o] = c, E[o + 2] = -s, E[o + 5] = H, E[o + 8] = s, E[o + 10] = c, E[o + 15] = 1
      E[o + 12] = X, E[o + 13] = H / 2 - (1 - up) * (H + 0.1), E[o + 14] = Z
      moved = true
    }
    if (moved) mesh.instanceMatrix.needsUpdate = true
    if (tinted) mesh.instanceColor!.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={fins} args={[undefined, undefined, FINS]} castShadow receiveShadow frustumCulled={false}>
        <boxGeometry args={[0.6, 1, 0.09]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={panels} args={[undefined, undefined, FINS]} castShadow receiveShadow>
        <boxGeometry args={[0.1, 1, FIN_STEP + 0.02]} />
        <meshStandardMaterial color={paper} roughness={0.85} />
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
      <RoomFloors />
    </group>
  )
}

// Aerial ending: each room's floor in its own colour, one ribbon the corridor's width along the whole line (hidden on the walk).
const roomFloorGeo = (() => {
  const N = 580, pos: number[] = [], col: number[] = [], idx: number[] = []
  for (let i = 0; i <= N; i++) {
    const u = i / N, { p, side } = frame(u), w = dims(u).w, c = lin(roomOwn(u))
    for (const s of [-1, 1]) pos.push(p.x + side.x * w * s, 0, p.z + side.z * w * s), col.push(...c)
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i)
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return g.setIndex(idx)
})()
const roomFloorMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 })
function RoomFloors() {
  const m = useRef<THREE.Mesh>(null!)
  const drawn = useRef(false) // drawn once at load (at opacity 0) so its shader compiles then, not as the crane rises
  useFrame(() => {
    roomFloorMat.opacity = 0.9 * THREE.MathUtils.smoothstep(walk.r, 0.15, 0.7)
    m.current.visible = roomFloorMat.opacity > 0 || !drawn.current
  })
  return <mesh ref={m} geometry={roomFloorGeo} material={roomFloorMat} position-y={0.04} renderOrder={4} raycast={() => {}} onAfterRender={() => void (drawn.current = true)} />
}
