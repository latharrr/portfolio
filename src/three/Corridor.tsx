import { isMobile } from '../lib/device'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LINE_LENGTH_M, projects, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { lineAt, rig } from './CameraRig'

const SPACING_M = 8
const HALL = [0.55, 0.82] // WORK: the corridor opens into a wide, tall hall
const inHall = (u: number) => u >= HALL[0] && u <= HALL[1]
export const dims = (u: number) => (inHall(u) ? { w: 11, h: 9 } : { w: 4, h: 6 }) // inner half-width, height
const GREEN = new THREE.Color('#7cff4f').multiplyScalar(2.5)
const ACCENT = new THREE.Color('#7cff4f')
const toU = (m: number) => m / LINE_LENGTH_M

// Each zone has its own light; it crossfades over 6 m centred on the station line.
const ZONE = stations.map((s) => new THREE.Color(s.color))
const BLEND = toU(3)
const ss = THREE.MathUtils.smoothstep
export function zoneColor(u: number, out: THREE.Color) {
  out.copy(ZONE[0])
  for (let i = 1; i < ZONE.length; i++) out.lerp(ZONE[i], ss(u, stations[i].start - BLEND, stations[i].start + BLEND))
  return out
}
// EXPERIENCE reads brighter: violet fog and strips +25%, weighted in and out over the same 6 m blends.
const EXP_FOG = new THREE.Color('#120d24')
export const expW = (u: number) => ss(u, stations[3].start - BLEND, stations[3].start + BLEND) * (1 - ss(u, stations[4].start - BLEND, stations[4].start + BLEND))
const BG = new THREE.Color('#07090d')
const tint = new THREE.Color()

// One portal per 8 m, plus one exactly on every station start (those get the green strip).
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
  const haze = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    let k = 0
    list.forEach((a, i) => {
      const { p, yaw } = frame(a.u)
      place(body.current, i, p, yaw)
      place(glow.current, i, p, yaw)
      // station gates stay accent green; the strips in between take their zone's colour
      glow.current.setColorAt(i, a.station ? GREEN : zoneColor(a.u, tint).multiplyScalar(2.5 * (1 + 0.25 * expW(a.u))))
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
      <instancedMesh ref={haze} args={[undefined, undefined, list.length]} visible={!isMobile}>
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

// Fog, background and haze follow the camera's zone, kept subtle so the strips carry the colour.
function ZoneTint() {
  useFrame(({ scene }) => {
    zoneColor(rig.t, tint)
    hazeMat.uniforms.uColor.value.copy(tint)
    const fog = scene.fog as THREE.FogExp2
    fog.color.copy(BG).lerp(tint, 0.008).lerp(EXP_FOG, expW(rig.t))
    ;(scene.background as THREE.Color).copy(fog.color)
  })
  return null
}

export function Corridor() {
  return (
    <group>
      <ZoneTint />
      <Portals hall={false} />
      <Portals hall />
      <Walls />
      <StationLines />
      <HallGrid />
    </group>
  )
}

// 0.25 m emissive line across the floor at each station start (≥ 2 px at 15 m, seen this flat); the active one pulses.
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
        <planeGeometry args={[2 * dims(u).w, 0.25]} />
        <meshBasicMaterial ref={(el) => void (el && (mats.current[i] = el))} toneMapped={false} />
      </mesh>
    )
  })
}

// WORK wall: 4 across × 6 along, tilted 12° side to side, 2.5 cm glowing seams between tiles (6 mm went sub-pixel and crawled).
const COLS = 4
const ROWS = 6
const TILE = [2.2, 1.375] // 16:10
const GAP = 0.025
const HUES = ['#5b3bff', '#7cff4f', '#ffb86b', '#5fd4ff', '#8b6bff', '#e8e8e8']

// Placeholder thumbnail: two-colour gradient + grain + the project name in mono. Redrawn once Plex Mono is ready.
function thumb(name: string, i: number) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 320
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  const draw = () => {
    const g = c.getContext('2d')!
    const grad = g.createLinearGradient(0, 0, 512, 320)
    grad.addColorStop(0, '#0d1018')
    grad.addColorStop(1, HUES[i % HUES.length])
    g.fillStyle = grad
    g.fillRect(0, 0, 512, 320)
    const img = g.getImageData(0, 0, 512, 320)
    for (let k = 0; k < img.data.length; k += 4) {
      const n = (Math.random() - 0.5) * 28
      img.data[k] += n
      img.data[k + 1] += n
      img.data[k + 2] += n
    }
    g.putImageData(img, 0, 0)
    g.fillStyle = 'rgba(232,232,232,0.92)'
    g.font = '500 26px "IBM Plex Mono", monospace'
    g.fillText(name.toUpperCase(), 28, 290)
    g.font = '400 18px "IBM Plex Mono", monospace'
    g.fillStyle = 'rgba(232,232,232,0.6)'
    g.fillText(`05.${String(i + 1).padStart(2, '0')}`, 28, 44)
    tex.needsUpdate = true
  }
  draw()
  void document.fonts.load('500 26px "IBM Plex Mono"').then(draw)
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide })
}

function HallGrid() {
  const { p, yaw } = frame(0.71)
  const mats = useMemo(() => projects.map(thumb), [])
  const w = COLS * TILE[0]
  const d = ROWS * TILE[1]
  return (
    <group position={[p.x, 0.9, p.z]} rotation={[0, yaw, 0]}>
      <group rotation={[0, 0, THREE.MathUtils.degToRad(12)]}>
        {Array.from({ length: COLS * ROWS }, (_, n) => {
          const c = n % COLS
          const r = (n / COLS) | 0
          // turned 180° so the names read upright from the approach
          return (
            <mesh key={n} material={mats[(r * 5 + c * 3) % mats.length]} rotation={[-Math.PI / 2, 0, Math.PI]}
              position={[(c - (COLS - 1) / 2) * TILE[0], 0, (r - (ROWS - 1) / 2) * TILE[1]]}>
              <planeGeometry args={[TILE[0] - GAP, TILE[1] - GAP]} />
            </mesh>
          )
        })}
        {/* the seams: a faint emissive sheet just under the tiles */}
        <mesh rotation-x={-Math.PI / 2} position-y={-0.01}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial color="#e8e8e8" toneMapped={false} opacity={0.55} transparent side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  )
}
