import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LINE_LENGTH_M, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { lineAt, rig } from './CameraRig'
import { INK, PAPER, deepOwn, lin, roomOwn, type LCH } from '../styles/palette'
import { isMobile } from '../lib/device'
import { walk } from '../lib/lenis'

const SPACING_M = 8
const HALL = [0.55, 0.82] // WORK: the corridor opens into a wide, tall hall
const inHall = (u: number) => u >= HALL[0] && u <= HALL[1]
export const dims = (u: number) => (inHall(u) ? { w: 11, h: 9 } : { w: 4, h: 6 }) // inner half-width, height
const toU = (m: number) => m / LINE_LENGTH_M
const ink = new THREE.Color(INK)
const paper = new THREE.Color(PAPER)
// Light-panel colour: the room's hue, bright enough to clear the bloom threshold (0.85) even for deep blue.
const lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
export const panel = (l: LCH, out = new THREE.Color()) => {
  const c = lin(l)
  return out.setRGB(...c).multiplyScalar(Math.max(2.4, 1.1 / lum(c)))
}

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
    const c = new THREE.Color()
    list.forEach((a, i) => {
      const { p, yaw } = frame(a.u)
      place(body.current, i, p, yaw)
      const k = a.station ? 0 : 1 // doorway arches get their own split panel (Doorways); scale only x to 0 and a hairline still rasterises
      place(glow.current, i, p, yaw, 0, k, k, k)
      glow.current.setColorAt(i, panel(roomOwn(a.u), c))
    })
    for (const m of [body, glow]) m.current.instanceMatrix.needsUpdate = true
    glow.current.instanceColor!.needsUpdate = true
  }, [list, h, w])
  return (
    <>
      <instancedMesh ref={body} args={[geo[0], undefined, list.length]} castShadow receiveShadow>
        <meshStandardMaterial color={paper} roughness={0.85} />
      </instancedMesh>
      {/* the light panel recessed in each arch's inner frame, in its room's colour: this is what floods the corridor */}
      <instancedMesh ref={glow} args={[geo[1], undefined, list.length]}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </>
  )
}

// One doorway per room change: the panel is split, the old room's colour on the left, the new one's on the right.
function Doorways() {
  const items = useMemo(
    () =>
      arches.filter((a) => a.station).map((a) => {
        const { w, h } = dims(a.u)
        const g = strip(w, h)
        const pos = g.getAttribute('position')
        const [l, r] = [panel(roomOwn(a.u - 1e-4)), panel(roomOwn(a.u))]
        const col = new Float32Array(pos.count * 3)
        for (let i = 0; i < pos.count; i++) (pos.getX(i) < 0 ? l : r).toArray(col, i * 3)
        g.setAttribute('color', new THREE.BufferAttribute(col, 3))
        return { ...frame(a.u), g, u: a.u }
      }),
    [],
  )
  return items.map(({ p, yaw, g, u }) => (
    <mesh key={u} geometry={g} position={[p.x, 0, p.z]} rotation={[0, yaw, 0]}>
      <meshBasicMaterial vertexColors toneMapped={false} />
    </mesh>
  ))
}

// Desktop: three point lights ride the nearest panels ahead of the camera, in their arch's room colour, so the
// white walls actually flood with it. Always mounted (intensity 0 when idle): toggling lights recompiles shaders.
const FLOOD = 3
function Flood() {
  const refs = useRef<THREE.PointLight[]>([])
  const pts = useMemo(() => arches.map((a) => ({ ...a, m: a.u * LINE_LENGTH_M, at: frame(a.u).p.setY(dims(a.u).h * 0.75), c: new THREE.Color().setRGB(...lin(roomOwn(a.u))) })), [])
  useFrame(() => {
    const m = rig.t * LINE_LENGTH_M
    const near = pts.filter((a) => a.m > m - 6 && a.m < m + 18).slice(0, FLOOD)
    refs.current.forEach((L, k) => {
      const a = near[k]
      if (!a) return void (L.intensity = 0)
      const d = a.m - m
      L.position.copy(a.at)
      L.color.copy(a.c)
      L.intensity = 60 * ss(d, -6, -1) * (1 - ss(d, 10, 18)) * (inHall(a.u) ? 3 : 1)
    })
  })
  return Array.from({ length: FLOOD }, (_, k) => (
    <pointLight key={k} ref={(el) => void (el && (refs.current[k] = el))} intensity={0} distance={30} decay={2} />
  ))
}
const ss = THREE.MathUtils.smoothstep

// a little self-light in the DEEP colour (instance/vertex colour): L≈0.35 albedos under the room light otherwise crush to black
export const finGlow = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * 3.5;')
}
// Krupowies-style rhythm: matte white wall panels (MID under the room light) with thin DEEP fins every metre between portals.
const FIN_STEP = 1
const slots = Array.from({ length: Math.floor(LINE_LENGTH_M * 0.95) }, (_, i) => toU(i * FIN_STEP + 0.5)).filter((u) =>
  arches.every((a) => Math.abs(a.u - u) > toU(0.9)),
)
function Walls() {
  const fins = useRef<THREE.InstancedMesh>(null!)
  const panels = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    const c = new THREE.Color()
    slots.forEach((u, i) => {
      const { p, yaw, side } = frame(u)
      c.setRGB(...lin(deepOwn(u)))
      fins.current.setColorAt(i * 2, c)
      fins.current.setColorAt(i * 2 + 1, c)
      const { w, h } = dims(u)
      for (const s of [0, 1]) {
        const sign = s ? 1 : -1
        const at = p.clone().addScaledVector(side, sign * (w + 0.9))
        place(fins.current, i * 2 + s, at, yaw, (h + 0.6) / 2, 1, h + 0.6, 1)
        place(panels.current, i * 2 + s, p.clone().addScaledVector(side, sign * (w + 1.25)), yaw, (h + 0.6) / 2, 1, h + 0.6, 1)
      }
    })
    fins.current.instanceMatrix.needsUpdate = panels.current.instanceMatrix.needsUpdate = fins.current.instanceColor!.needsUpdate = true
  }, [])
  return (
    <>
      <instancedMesh ref={fins} args={[undefined, undefined, slots.length * 2]} castShadow receiveShadow>
        <boxGeometry args={[0.6, 1, 0.06]} />
        <meshStandardMaterial roughness={0.85} onBeforeCompile={finGlow} />
      </instancedMesh>
      <instancedMesh ref={panels} args={[undefined, undefined, slots.length * 2]} castShadow receiveShadow>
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
      <Doorways />
      {!isMobile && <Flood />}
      <Walls />
      <StationLines />
      <ArchNeon />
      <RoomFloors />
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

// Aerial ending: each portal's light panel sits inside the opening, so from the crane it is edge-on and the corridor's colour
// is lost. A neon bar along every portal's crown carries that room's colour from above, so each room reads as a band of lit
// colour across the floor. Lit only once the crane starts: from inside the corridor the bar is a hairline over each arch.
const CROWN_H = 0.07
const CROWN_D = 1.3 // a hair past the portal's 1.2 m depth, so the bar's edge reads from any angle
const CROWN_W = 6.4 // one geometry for both widths; each instance scales x (see dims)
function ArchNeon() {
  const ref = useRef<THREE.InstancedMesh>(null!)
  const geo = useMemo(() => new THREE.BoxGeometry(CROWN_W, CROWN_H, CROWN_D), [])
  useLayoutEffect(() => {
    const c = new THREE.Color()
    arches.forEach((a, i) => {
      const { p, yaw } = frame(a.u)
      const { w, h } = dims(a.u)
      place(ref.current, i, p, yaw, h + 0.6 + CROWN_H / 2, (w - 0.8) / (CROWN_W / 2), 1, 1) // on the crown's flat top edge
      ref.current.setColorAt(i, panel(roomOwn(a.u), c))
    })
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.instanceColor!.needsUpdate = true
  }, [geo])
  useFrame(() => {
    const k = 0.3 + 1.6 * ss(walk.r, 0.05, 0.5) // dim on the walk, a bright neon band from up there
    ;(ref.current.material as THREE.MeshBasicMaterial).color.setScalar(k)
  })
  return (
    <instancedMesh ref={ref} args={[geo, undefined, arches.length]}>
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  )
}
