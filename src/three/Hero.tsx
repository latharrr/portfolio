import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LINE_LENGTH_M as L } from '../data/content'
import { isMobile } from '../lib/device'
import { handoff } from '../lib/handoff'
import { lacquer, strokeM } from './Line'
import { PAL_H } from '../lib/pal'
import { lineAt, probes, rig } from './CameraRig'

// The "?": one lacquered stroke hanging over its dot, who is a person (Pal.tsx). As the walk starts it unbends, lies down along the path
// and thins into the line. Only its curvature and its lean change, so its length never does: it reads as one real thing moving.
const STEM = 0.27, BEND = 0.38, BOWL = 0.7 // m: straight foot, then a right-hand bend, then the bowl
const rad = THREE.MathUtils.degToRad
const SEG = [[STEM, 0], [BEND * rad(75), -1 / BEND], [BOWL * rad(238), 1 / BOWL]] // [length, curvature], from the foot up
const LEN = SEG.reduce((a, [l]) => a + l, 0)
const TUBE = 0.25, LINE = 0.03 // radius, standing and laid down
const FOOT = PAL_H + 0.14 + TUBE // the stroke starts this far above the floor, clear of his hair
const HEAD = 1.15 // length of the round ends, in radii
const N = isMobile ? 90 : 150, CAP = isMobile ? 10 : 16, SIDES = isMobile ? 18 : 28
const ss = THREE.MathUtils.smoothstep

const curv = Array.from({ length: N + 1 }, (_, i) => {
  // averaged over 0.23 m, so the straight, the bend and the bowl run into each other
  let sum = 0
  for (let j = -10; j <= 10; j++) {
    let s = (i / N) * LEN + j * 0.0115, k = 0
    for (const [l, c] of SEG) if (s <= l) { k = c; break } else s -= l
    sum += k
  }
  return sum / 21
})

const rings = N + 1 + 2 * CAP
const geo = (() => {
  const g = new THREE.BufferGeometry()
  const idx: number[] = []
  for (let i = 0; i < rings - 1; i++)
    for (let j = 0; j < SIDES; j++) {
      const a = i * (SIDES + 1) + j, b = a + SIDES + 1
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(rings * (SIDES + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage))
  return g.setIndex(idx)
})()

// k 0: the standing "?"; 1: a straight thin bar on the floor, pointing down the line. Local +z faces the camera.
const px = new Float32Array(N + 1), py = new Float32Array(N + 1), th = new Float32Array(N + 1)
function shape(k: number, sway = 0) {
  const bend = 1 - ss(k, 0, 0.75), lean = (Math.PI / 2) * ss(k, 0.12, 0.92), r = THREE.MathUtils.lerp(TUBE, LINE, ss(k, 0.45, 1))
  const foot = THREE.MathUtils.lerp(FOOT, LINE * 0.5, ss(k, 0.2, 0.95)), ds = LEN / N
  let a = Math.PI / 2 + sway * 0.35, x = 0, y = 0
  for (let i = 0; i <= N; i++) {
    px[i] = x, py[i] = y, th[i] = a
    a += curv[i] * bend * (1 + sway * 0.45) * ds
    x += Math.cos(a) * ds, y += Math.sin(a) * ds
  }
  const P = geo.getAttribute('position') as THREE.BufferAttribute, Q = geo.getAttribute('normal') as THREE.BufferAttribute
  const c = Math.cos(lean), s = Math.sin(lean) // the stroke's plane: x across, "up" leaning from +y to −z, plane normal (0, s, c)
  for (let i = 0, v = 0; i < rings; i++) {
    const n = THREE.MathUtils.clamp(i - CAP, 0, N)
    // Round ends whose curvature starts at zero: a plain half-sphere on a tube makes every reflection snap at the join.
    const out = i < CAP ? CAP - i : Math.max(0, i - N - CAP), z = 1 - (1 - out / CAP) ** 2, side = i < CAP ? -1 : 1
    const f = Math.sqrt(1 - z ** 2.6), e = side * z * HEAD, [tx, ty] = [Math.cos(th[n]), Math.sin(th[n])]
    const na = side * 1.3 * z ** 1.6, nr = HEAD * f, nl = Math.hypot(na, nr) // the normal: along the stroke, and out from it
    for (let j = 0; j <= SIDES; j++, v++) {
      const q = (j / SIDES) * Math.PI * 2, u = Math.cos(q) * f, w = Math.sin(q) * f
      const nx = -ty * u + tx * e, nu = tx * u + ty * e // in the plane; w is along its normal
      P.setXYZ(v, px[n] + nx * r, foot + (py[n] + nu * r) * c + w * r * s, -(py[n] + nu * r) * s + w * r * c)
      const gu = (Math.cos(q) * nr) / nl, gw = (Math.sin(q) * nr) / nl, ga = na / nl
      const gx = -ty * gu + tx * ga, gy = tx * gu + ty * ga
      Q.setXYZ(v, gx, gy * c + gw * s, -gy * s + gw * c)
    }
  }
  P.needsUpdate = Q.needsUpdate = true
}

// Struck by a thrown crab (Play.tsx) it wobbles like jelly: one soft spring bends the whole stroke.
const jelly = { x: 0, v: 0 }
const local = new THREE.Vector3(), at = new THREE.Vector3()
export function knock(b: { p: THREE.Vector3; v: THREE.Vector3; r: number }, bounce: (b: never, depth: number) => number, n: THREE.Vector3) {
  const root = probes.hero?.root.current
  if (!root?.visible || rig.t > 0.03) return 0
  root.worldToLocal(local.copy(b.p))
  let best = Infinity
  for (let i = 0; i <= N; i += 3) {
    const d = (local.x - px[i]) ** 2 + (local.y - FOOT - py[i]) ** 2 + local.z ** 2
    if (d < best) (best = d), at.set(px[i], FOOT + py[i], 0)
  }
  const d = Math.sqrt(best), depth = TUBE + b.r - d
  if (depth <= 0 || d < 1e-4) return 0
  n.subVectors(local, at).divideScalar(d).transformDirection(root.matrixWorld)
  const push = -Math.sign(local.x - at.x || 1), hit = bounce(b as never, depth)
  jelly.v = THREE.MathUtils.clamp(jelly.v + push * hit * 0.45, -7, 7)
  return hit
}

export function Hero() {
  const root = useRef<THREE.Group>(null!)
  const q = useRef<THREE.Mesh>(null!)
  probes.hero = { root, q }
  const st = useMemo(() => ({ k: -1, x: 0, yaw: 0, tan: new THREE.Vector3() }), [])
  useEffect(() => {
    const onMove = (e: PointerEvent) => void (st.x = (e.clientX / innerWidth) * 2 - 1)
    addEventListener('pointermove', onMove, { passive: true })
    return () => removeEventListener('pointermove', onMove)
  }, [st])

  useFrame((_, dt) => {
    const t = rig.t
    root.current.visible = t < 0.11
    if (!root.current.visible) return
    // it gets up off the floor as the loader hands over, and lies down again as the walk begins
    const up = Math.min(1, handoff.intro / 0.6)
    const k = Math.max(1 - ss(up, 0, 1), ss(t, 0.003, 0.056))
    const h = Math.min(dt, 1 / 30), live = Math.abs(jelly.x) + Math.abs(jelly.v) > 1e-3
    if (live) (jelly.v += (-150 * jelly.x - 3.2 * jelly.v) * h), (jelly.x += jelly.v * h)
    if (k !== st.k || live) shape((st.k = k), jelly.x)
    lineAt(strokeM(t) / L, root.current.position, st.tan).setY(0)
    st.yaw = THREE.MathUtils.damp(st.yaw, st.x * 0.16, 3, dt) // it turns a little toward the pointer
    root.current.rotation.y = Math.atan2(st.tan.x, st.tan.z) + Math.PI + st.yaw * (1 - k)
  })
  return (
    <group ref={root}>
      <mesh ref={q} geometry={geo} material={lacquer} castShadow receiveShadow frustumCulled={false} />
    </group>
  )
}
