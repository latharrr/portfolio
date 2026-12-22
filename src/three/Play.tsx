import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { LINE_LENGTH_M as L } from '../data/content'
import { finePointer } from '../lib/device'
import { walk } from '../lib/lenis'
import { PAL_H, pal } from '../lib/pal'
import { sfx } from '../lib/sound'
import { useStore } from '../store/useStore'
import { CRATE, CRATE_SIZE, CRATE_YAW, lineAt, probes, rig } from './CameraRig'
import { arches, dims, finIndex, frame, pluck, wall } from './Corridor'
import { knock } from './Hero'
import { COUNT, MAX, type Crab, crabs, draw, dress, geo, live, mat, newCrab } from './crab'

// The toy: a click throws in a little Claude crab where you point, holding the button pours them, and sweeping the pointer along
// the walls plays the slats. In the air a crab meets the floor, the slats, the arches, every upright sheet (slabs), the "?", the
// companion (Pal.tsx), the crate and the other crabs; on his feet he has a mind of his own (crab.ts).

/** An upright sheet they bounce off: w × h centred on `o`, +z its face. `hit` gets the speed it was struck with. */
export type Slab = { o: THREE.Object3D; w: number; h: number; on?: () => boolean; hit: (speed: number, side: number) => void }
export const slabs = new Set<Slab>()

const G = -11, BOUNCE = 0.5, STEP = 1 / 120
type B = Crab
const ARCH_M = arches.map((a) => a.u * L)

const p = new THREE.Vector3(), t = new THREE.Vector3(), side = new THREE.Vector3(), n = new THREE.Vector3(), w = new THREE.Vector3()
const inv = new THREE.Matrix4(), dq = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)

/** Push a crab out along the unit normal `n` by `depth` and reflect it; returns the speed it hit with. */
function bounce(b: B, depth: number, k = BOUNCE) {
  b.p.addScaledVector(n, depth)
  const s = b.v.dot(n)
  if (s < 0) b.v.addScaledVector(n, -(1 + k) * s)
  return Math.max(0, -s)
}

function collide(b: B) {
  // where it is along the walk: slide the old answer to the new place
  for (let i = 0; i < 2; i++) (lineAt(b.m / L, p, t).setY(0), t.setY(0).normalize(), (b.m = THREE.MathUtils.clamp(b.m + (b.p.x - p.x) * t.x + (b.p.z - p.z) * t.z, 0, L)))
  side.set(-t.z, 0, t.x)
  const { w: W, h: H } = dims(b.m / L), lat = (b.p.x - p.x) * side.x + (b.p.z - p.z) * side.z, s = Math.sign(lat) || 1
  if (b.p.y < b.r) {
    n.copy(UP)
    const hit = bounce(b, b.r - b.p.y)
    if (hit > 1.6) sfx('tick')
    if (hit < 0.5) b.v.y = 0
    const drag = hit > 0.5 ? 0.8 : 0.96 // a bounce scrubs some speed off, sliding a little
    b.v.x *= drag, b.v.z *= drag
  }
  if (b.m > ARCH_M[0] - 1 && b.m < L * 0.95 && b.p.y < H + 0.6) {
    const over = Math.abs(lat) + b.r - (W + 0.6)
    if (over > 0) {
      n.copy(side).multiplyScalar(-s)
      const along = b.v.dot(t), hit = bounce(b, over)
      if (hit > 0.8) pluck(finIndex(b.m, s), Math.sign(along || 1) * s * Math.min(15, 4 + hit * 1.4))
    }
    const am = ARCH_M.find((a) => Math.abs(a - b.m) < 0.63 + b.r)
    const post = Math.abs(lat) + b.r - W
    if (am !== undefined && post > 0) {
      const past = 0.63 + b.r - Math.abs(b.m - am)
      post < past ? n.copy(side).multiplyScalar(-s) : n.copy(t).multiplyScalar(Math.sign(b.m - am) || 1)
      bounce(b, Math.min(post, past))
    } else if (am !== undefined && b.p.y + b.r > H) (n.copy(UP).negate(), bounce(b, b.p.y + b.r - H))
  }
  // boards, cards and tags
  for (const c of slabs) {
    if (c.on && !c.on()) continue
    const e = c.o.matrixWorld.elements
    if (Math.hypot(b.p.x - e[12], b.p.z - e[14]) > c.w + 0.5) continue
    w.copy(b.p).applyMatrix4(inv.copy(c.o.matrixWorld).invert())
    const k = c.o.matrixWorld.getMaxScaleOnAxis(), r = b.r / k
    if (Math.abs(w.x) > c.w / 2 + r * 0.6 || Math.abs(w.y) > c.h / 2 + r * 0.6 || Math.abs(w.z) > r + 0.04) continue
    const f = Math.sign(w.z) || 1
    n.set(0, 0, f).transformDirection(c.o.matrixWorld)
    const hit = bounce(b, (r + 0.04 - Math.abs(w.z)) * k)
    if (hit > 0.6) (c.hit(hit, f), sfx('tick'))
  }
  // the companion: a capsule from his knees to his hair
  if (pal.on && b.age > 0.12) {
    const cy = THREE.MathUtils.clamp(b.p.y, pal.y + 0.3, pal.y + PAL_H - 0.32), R = 0.3 + b.r
    n.set(b.p.x - pal.x, b.p.y - cy, b.p.z - pal.z)
    const d = n.length()
    if (d < R && d > 1e-4) {
      n.divideScalar(d)
      const hit = bounce(b, R - d, pal.nested ? 0.15 : BOUNCE), high = b.p.y > pal.y + PAL_H * 0.62
      if (high && hit > 1.5 && !pal.nested) b.v.y += 3.5 // a header
      if (hit > 1.5) sfx('tick')
      pal.struck(hit, high)
    }
  }
  if (rig.t < 0.1 && probes.hero && knock(b, bounce, n) > 1) sfx('tick')
  if (b.m > L - 6) crateHit(b)
}

const cs = Math.cos(CRATE_YAW), sn = Math.sin(CRATE_YAW), HALF = CRATE_SIZE / 2, TOP = CRATE_SIZE * 0.84
function crateHit(b: B) {
  const dx = b.p.x - CRATE.x, dz = b.p.z - CRATE.z, x = dx * cs - dz * sn, z = dx * sn + dz * cs // crate space
  const ax = Math.abs(x), az = Math.abs(z), out = (lx: number, lz: number) => n.set(lx * cs + lz * sn, 0, -lx * sn + lz * cs)
  if (Math.max(ax, az) > HALF + b.r) return
  const inner = HALF - 0.05 - b.r
  if (b.p.y > TOP + b.r * 0.5 && !b.in) {
    if (Math.max(ax, az) < HALF && b.p.y < TOP + b.r && b.v.y < 0 && Math.max(ax, az) < HALF - b.r * 0.5) {
      b.in = true
      sfx('open')
      useStore.setState((s) => ({ caught: s.caught + 1 }))
    }
    return
  }
  if (b.in) { // nested in the wood wool, held by the walls
    if (b.p.y < TOP + b.r * 0.4) (n.copy(UP), bounce(b, TOP + b.r * 0.4 - b.p.y, 0.25), b.v.multiplyScalar(0.97))
    if (ax > inner) (out(-Math.sign(x), 0), bounce(b, ax - inner, 0.3))
    if (az > inner) (out(0, -Math.sign(z)), bounce(b, az - inner, 0.3))
    return
  }
  ax > az ? out(Math.sign(x), 0) : out(0, Math.sign(z))
  if (bounce(b, HALF + b.r - Math.max(ax, az)) > 1) sfx('click')
}

let next = 0
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), aimAt = new THREE.Vector3(), from = new THREE.Vector3(), vel = new THREE.Vector3()
function toss(camera: THREE.Camera, x: number, y: number, spread = 0) {
  ray.setFromCamera(ndc.set(x, y), camera)
  const { origin, direction } = ray.ray
  // aim at the floor or the slats under the pointer, never more than 16 m out
  const floor = direction.y < -0.02 ? -origin.y / direction.y : 16, reach = Math.min(16, floor)
  aimAt.copy(origin).addScaledVector(direction, reach)
  const T = 0.35 + reach * 0.045 // s of flight: near lobs are soft, far ones flat
  from.copy(origin).addScaledVector(direction, 1.6).addScaledVector(UP, -0.7)
  vel.subVectors(aimAt, from).divideScalar(T)
  vel.y -= 0.5 * G * T
  if (spread) vel.add(w.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(spread))
  const i = 1 + (next++ % (MAX - 1)), c = crabs[i] // never the buddy; the oldest one makes room
  Object.assign(c, newCrab(), { on: true, r: 0.17 + ((next * 37) % 10) * 0.006, m: Math.min(L, rig.t * L + 1) })
  c.p.copy(from), c.v.copy(vel)
  sfx('click')
  if (!useStore.getState().played) useStore.setState({ played: true })
}
/** The crab under a client point, if any: a click on one is his. */
function under(camera: THREE.Camera, x: number, y: number) {
  return crabs.find((c) => {
    if (!c.on || !c.walk) return false
    w.copy(c.p).project(camera)
    const px = Math.max(16, (c.r * 0.95 * innerHeight) / camera.position.distanceTo(c.p)) // 50° lens: about a crab's half-width on screen
    return w.z < 1 && Math.hypot((w.x * 0.5 + 0.5) * innerWidth - x, (0.5 - w.y * 0.5) * innerHeight - y) < px
  })
}
const skin: { current: THREE.InstancedMesh | null } = { current: null }

export const onStage = (e: Event) => {
  const el = e.target as Element, s = useStore.getState()
  return s.entered && !s.caseSlug && walk.r < 0.05 && (el === document.documentElement || el === document.body || el.tagName === 'MAIN' || !!el.closest?.('.stage'))
}

export function Play() {
  const camera = useThree((s) => s.camera)
  const s = useMemo(() => ({ acc: 0, x: 0, y: 0, moved: false, fin: -1, pour: 0, down: false, px: 0 }), [])

  useEffect(() => {
    const at = (e: MouseEvent) => ((s.x = (e.clientX / innerWidth) * 2 - 1), (s.y = 1 - (e.clientY / innerHeight) * 2))
    const throwOne = (spread = 0) => toss(camera, s.x, s.y, spread)
    const move = (e: PointerEvent) => (at(e), (s.moved = e.pointerType === 'mouse' && onStage(e)))
    const down = (e: PointerEvent) => void (!pal.busy && e.button === 0 && e.pointerType === 'mouse' && onStage(e) && ((s.down = true), (s.pour = performance.now() + 280)))
    const up = () => void (s.down = false)
    const click = (e: MouseEvent) => {
      if (pal.busy || !onStage(e) || useStore.getState().cursor === 'View') return // his click (Pal.tsx), or a board's: it opens its case study (Wall.tsx)
      const c = under(camera, e.clientX, e.clientY)
      if (c) return c.hop < 0 && (c.v.y = 4.4), (c.arms = 1), (c.squash = 0.3), sfx('click') // poked: he jumps
      at(e), throwOne()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'b' || e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest('input, textarea, select')) return
      const st = useStore.getState()
      if (st.entered && !st.caseSlug && walk.r < 0.05) (Object.assign(s, { x: (Math.random() - 0.5) * 0.5, y: -0.1 }), throwOne())
    }
    s.px = 0
    pourOne.current = () => throwOne(1.6)
    const on = [['pointermove', move], ['pointerdown', down], ['pointerup', up], ['pointercancel', up], ['blur', up], ['click', click], ['keydown', key]] as [string, EventListener][]
    on.forEach(([k, f]) => addEventListener(k, f))
    return () => on.forEach(([k, f]) => removeEventListener(k, f))
  }, [camera, s])
  const pourOne = useRef(() => {})

  useFrame((_, dt) => {
    // hold to pour
    const now = performance.now()
    if (s.down && now > s.pour && useStore.getState().cursor !== 'View') (s.pour = now + 85), pourOne.current()
    // sweep the wall: every slat between the last one touched and this one gets plucked, a run of notes
    if (s.moved && finePointer && wall.fins) {
      s.moved = false
      ray.setFromCamera(ndc.set(s.x, s.y), camera)
      ray.far = 40
      const k = ray.intersectObject(wall.fins, false)[0]?.instanceId ?? -1
      ray.far = Infinity
      if (k >= 0 && k !== s.fin) {
        const d = Math.sign(s.x - s.px) || 1, near = s.fin >= 0 && k % 2 === s.fin % 2 && Math.abs(k - s.fin) <= 16
        if (near) for (let i = s.fin, g = Math.sign(k - i) * 2; i !== k; ) pluck((i += g), d * 7)
        else pluck(k, d * 7)
      }
      if (k >= 0) s.fin = k // an arch between two slats doesn't break the run
      s.px = s.x
    }

    const mesh = skin.current!, h = Math.min(dt, 1 / 30)
    const buddy = crabs[0]
    if (pal.landed && !buddy.on) Object.assign(buddy, { on: true, walk: true, r: 0.25, age: 0 }), buddy.p.set(0, 0, 999) // out of reach: `live` drops him in
    if (!(mesh.visible = crabs.some((b) => b.on) && walk.r < 0.6)) return
    for (s.acc = Math.min(s.acc + dt, 4 * STEP); s.acc >= STEP; s.acc -= STEP) {
      for (const b of crabs) {
        if (!b.on || b.walk) continue
        b.v.y += G * STEP
        b.p.addScaledVector(b.v, STEP)
        collide(b)
        // he tumbles the way he travels, and is back on his feet once he has slowed down
        const v = Math.hypot(b.v.x, b.v.z)
        if (b.in) b.q.slerp(dq.setFromAxisAngle(UP, Math.atan2(camera.position.x - b.p.x, camera.position.z - b.p.z)), 0.06)
        else if (v > 0.01) b.q.premultiply(dq.setFromAxisAngle(w.set(b.v.z / v, 0, -b.v.x / v), (v / b.r) * STEP)).normalize()
        if (!b.in && b.age > 0.3 && b.p.y < b.r + 0.04 && b.v.length() < 3) (b.walk = true), (b.v.y = 2.2), (b.yaw = Math.atan2(camera.position.x - b.p.x, camera.position.z - b.p.z))
        if (b.p.y < -5) b.on = false
      }
      for (let i = 0; i < MAX; i++)
        for (let j = i + 1; j < MAX; j++) {
          const a = crabs[i], b = crabs[j]
          if (!a.on || !b.on || a.hop >= 0 || b.hop >= 0) continue
          const R = a.r + b.r, d2 = a.p.distanceToSquared(b.p)
          if (d2 >= R * R || d2 < 1e-8) continue
          const d = Math.sqrt(d2)
          n.subVectors(b.p, a.p).divideScalar(d)
          a.p.addScaledVector(n, (d - R) / 2), b.p.addScaledVector(n, (R - d) / 2)
          if (a.walk && b.walk) continue // on foot they only make room
          const k = w.subVectors(b.v, a.v).dot(n)
          if (k < 0) a.v.addScaledVector(n, 0.88 * k), b.v.addScaledVector(n, -0.88 * k)
        }
    }
    let k = 0
    crabs.forEach((c, i) => {
      c.age += dt
      if (c.on && c.walk) live(c, i ? ++k : 0, h, now, camera.position)
      draw(mesh, c, i, now)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={(m) => {
      if (!m || skin.current === m) return
      skin.current = m
      dress(m)
    }} args={[geo, mat, COUNT]} castShadow receiveShadow frustumCulled={false} raycast={() => {}} />
  )
}

if (import.meta.env.DEV) {
  // self-check: a crab fired at the wall must stay inside the corridor and settle on the floor
  const b: B = Object.assign(newCrab(), { on: true, r: 0.2, m: 0.3 * L, age: 1 })
  b.p.copy(frame(0.3).p.setY(2)), b.v.copy(frame(0.3).side.multiplyScalar(9))
  for (let i = 0; i < 1200; i++) (b.v.y += G * STEP), b.p.addScaledVector(b.v, STEP), collide(b)
  const { p: c, side: sd } = frame(b.m / L)
  console.assert(Math.abs(b.p.clone().sub(c).setY(0).dot(sd)) < dims(b.m / L).w + 0.6 && Math.abs(b.p.y - b.r) < 0.05, 'a thrown crab left the corridor')
}
