import * as THREE from 'three'
import { LINE_LENGTH_M as L } from '../data/content'
import { isMobile } from '../lib/device'
import { walk } from '../lib/lenis'
import { pal } from '../lib/pal'
import { CRATE, CRATE_SIZE, CRATE_YAW, lineAt, rig } from './CameraRig'
import { arches, dims } from './Corridor'
import { guide } from './Line'
import { crate } from './ShippedCrate'

// Claude's pixel crab, built from nine boxes. Crab 0 is the buddy: always there, and he takes whatever seat Pal.tsx offers (pal.seat).
// The rest are thrown in by the visitor (Play.tsx). In the air he is a tumbling ball to the physics (Play.tsx); once down he finds his feet and
// joins the crowd round the companion.
export const MAX = isMobile ? 14 : 30
export type Crab = {
  on: boolean; r: number; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; m: number; in: boolean; age: number // m: metres along the line; in: thrown into the crate
  walk: boolean; yaw: number; phase: number; arms: number; hop: number; next: number; from: THREE.Vector3; squash: number // hop: the jump to a seat, 0..1, −1 on the floor
}
export const newCrab = (): Crab => ({
  on: false, r: 0.22, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), m: 0, in: false, age: 0,
  walk: false, yaw: 0, phase: 0, arms: 0, hop: -1, next: 3, from: new THREE.Vector3(), squash: 0,
})
export const crabs = Array.from({ length: MAX }, newCrab)

// ---------- the figure, in pixels: 24 wide, 15 tall, its middle 9 above the ground ----------
type Part = { at: [number, number, number]; size: [number, number, number]; kind: 'body' | 'eye' | 'arm' | 'leg'; k: number }
const PARTS: Part[] = [
  { at: [0, 0, 0], size: [18, 12, 10], kind: 'body', k: 0 },
  ...[-1, 1].map((s): Part => ({ at: [5.4 * s, 1.5, 5], size: [1.2, 3, 0.5], kind: 'eye', k: s })),
  ...[-1, 1].map((s): Part => ({ at: [10.5 * s, -1.5, 0], size: [3.2, 3, 4], kind: 'arm', k: s })),
  ...[-6.9, -4, 4, 6.9].map((x, i): Part => ({ at: [x, -7.4, i % 3 ? -2.4 : 2.4], size: [2, 3.2, 2.6], kind: 'leg', k: i })),
]
export const COUNT = MAX * PARTS.length
export const geo = new THREE.BoxGeometry(1, 1, 1)
export const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, emissive: '#D97757', emissiveIntensity: 0.1 })
const ORANGE = new THREE.Color('#D97757'), DARK = new THREE.Color('#0B0807'), tint = new THREE.Color()
export function dress(mesh: THREE.InstancedMesh) {
  const zero = new THREE.Matrix4().makeScale(0, 0, 0)
  for (let i = 0; i < COUNT; i++) {
    const shade = 1 - 0.1 * ((Math.floor(i / PARTS.length) * 0.618) % 1) // no two quite alike
    mesh.setMatrixAt(i, zero), mesh.setColorAt(i, PARTS[i % PARTS.length].kind === 'eye' ? DARK : tint.copy(ORANGE).multiplyScalar(shade))
  }
}

const base = new THREE.Matrix4(), local = new THREE.Matrix4(), at = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), e = new THREE.Euler()
export function draw(mesh: THREE.InstancedMesh, c: Crab, i: number, now: number) {
  const boxed = c.in || (c.hop === 1 && guide.u >= 0.5) // smaller in the crate, so the companion's face stays clear
  const u = (c.on ? c.r / 9 : 0) * Math.min(1, c.age / 0.16) * (boxed ? 0.72 : i ? 1 : pal.size) // grows out of the hand, so it never fills the lens
  base.compose(at.copy(c.p).setY(c.p.y - c.squash * c.r - (c.in ? 0.7 * Math.min(1, crate.seal * 2.2) : 0)), c.q, size.set(u * (1 + c.squash * 0.5), u * (1 - c.squash), u * (1 + c.squash * 0.5)))
  const shut = pal.job === 'nap' && c.walk ? 1 : (now / 1000 + i * 1.7) % (3.1 + (i % 5) * 0.4) < 0.12 ? 1 : 0
  PARTS.forEach((p, n) => {
    at.set(...p.at), size.set(...p.size), e.set(0, 0, 0)
    if (p.kind === 'eye' && shut) size.y = 0.6
    if (p.kind === 'arm') (e.z = p.k * c.arms * 1.1), (at.y += c.arms * 2.6), (at.x -= p.k * c.arms * 0.6)
    if (p.kind === 'leg') {
      const w = c.walk ? c.phase + p.k * 2.2 : now / 60 + p.k // in the air they paddle
      const s = c.walk ? Math.min(1, Math.hypot(c.v.x, c.v.z) / 0.8) : 0.8
      at.y += Math.max(0, Math.sin(w)) * 1.7 * s, at.x += Math.cos(w) * 1.3 * s
    }
    mesh.setMatrixAt(i * PARTS.length + n, local.compose(at, turn.setFromEuler(e), size).premultiply(base))
  })
}

// ---------- the mind ----------
const BEAT = 60 / 96 // s: the music's (tools/make-music.py)
const to = new THREE.Vector3(), tan = new THREE.Vector3(), side = new THREE.Vector3(), line = new THREE.Vector3(), up = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0)
const wrap = (a: number) => THREE.MathUtils.euclideanModulo(a + Math.PI, Math.PI * 2) - Math.PI
const TOP = CRATE_SIZE * 0.84
const NEST = [[-0.4, -0.4], [0.42, -0.36], [-0.42, 0.36], [0.4, 0.4]] // the crate's corners, round the companion

/** A seat for crab k, if there is one: what the companion offers the buddy, or a corner of the crate. Written to `to`. */
function seat(k: number) {
  if (k === 0 && pal.seated) return to.set(pal.seat[0], pal.seat[1], pal.seat[2])
  if (guide.u < 0.5 || k >= NEST.length) return null
  return to.set(NEST[k][0], 0, NEST[k][1]).applyAxisAngle(Y, CRATE_YAW).add(CRATE).setY(TOP - 0.02 - 0.75 * Math.min(1, crate.seal * 2.2)) // ducks when the lid comes down
}

/** One frame of a crab on his feet; k is his place in the crowd. */
export function live(c: Crab, k: number, h: number, now: number, cam: THREE.Vector3) {
  const pace = Math.abs(walk.v) * L, s = seat(k)
  let moving = 0
  if (s) {
    s.y += c.r * (k ? 1 : pal.size)
    if (c.hop < 0) (c.hop = 0), c.from.copy(c.p)
    if (c.hop < 1) {
      if (c.p.distanceTo(s) > 14) c.from.copy(s).setY(s.y + 5) // he was left behind: he drops in instead
      c.hop = Math.min(1, c.hop + h / 0.6)
      c.p.lerpVectors(c.from, s, c.hop).y += 3.6 * c.hop * (1 - c.hop)
      if (c.hop === 1) c.squash = 0.35
    } else c.p.copy(s)
    c.v.set(0, 0, 0)
  } else {
    if (c.hop >= 0) (c.hop = -1), c.v.set(0, 1.5, 0) // up off the seat, and down
    // a sunflower's spacing round the companion; the buddy keeps to his side
    const m = Math.min(L, guide.m + (rig.t - guide.t) * L), a = k * 2.4 + 0.8, r = 0.85 + 0.4 * Math.sqrt(k)
    lineAt(m / L, line, tan).setY(0), tan.setY(0).normalize(), side.set(-tan.z, 0, tan.x)
    if (guide.u >= 0.5) to.copy(CRATE).addScaledVector(tan, 0.7 + 0.6 * Math.floor((k - 4) / 2)).addScaledVector(side, 1.3 + 0.6 * (k % 2)) // no room left: they wait in rows behind the crate, clear of the buttons
    else {
      const x = pal.ground ? pal.x : line.x, z = pal.ground ? pal.z : line.z
      to.set(x, 0, z).addScaledVector(tan, k ? Math.cos(a) * r : -0.3).addScaledVector(side, k ? Math.sin(a) * r : 0.85)
      const lat = (to.x - line.x) * side.x + (to.z - line.z) * side.z, W = m > arches[0].u * L ? dims(m / L).w - 0.35 : 9
      if (Math.abs(lat) > W) to.addScaledVector(side, Math.sign(lat) * W - lat)
    }
    const dx = to.x - c.p.x, dz = to.z - c.p.z, d = Math.hypot(dx, dz)
    if (d > 14) {
      if (pace < 3) (c.walk = false), (c.age = 0), (c.m = m), c.p.copy(to).setY(5 + (k % 5) * 0.9), c.v.set(0, -1, 0) // a jump left him behind: he drops back in
      return
    }
    const go = d < 0.12 ? 0 : Math.min(d * 4, 3.4 + pace * 1.3) / d, ease = 1 - Math.exp(-9 * h)
    c.v.x += (dx * go - c.v.x) * ease, c.v.z += (dz * go - c.v.z) * ease
    c.v.y -= 12 * h
    c.p.addScaledVector(c.v, h)
    if (c.p.y < c.r) (c.squash = Math.max(c.squash, Math.min(0.35, -c.v.y * 0.06 - 0.02))), (c.p.y = c.r), (c.v.y = 0)
    moving = Math.hypot(c.v.x, c.v.z)
    // little jumps: in time when they dance, now and then when they wait
    const down = c.p.y <= c.r + 1e-3
    if (pal.job === 'dance') {
      const b = Math.floor((now / 1000 - (k % 4) * 0.05) / BEAT)
      if (down && b !== c.next) (c.next = b), (c.v.y = 2.4)
    } else if (down && moving < 0.2 && pal.job !== 'nap' && (c.age > c.next || c.next > c.age + 12)) (c.next = c.age + 3 + Math.random() * 6), (c.v.y = 1.7)
    c.m = m
  }
  c.squash = Math.max(0, c.squash - h * 2.2)
  c.phase += Math.min(moving, 5) * h * 11
  const busy = s && k === 0 ? pal.job : pal.job === 'dance' ? 'dance' : ''
  const arms = busy === 'hammer' ? 0.5 + 0.5 * Math.sin(now / 75) : busy === 'wave' ? 0.6 + 0.4 * Math.sin(now / 120) : busy === 'dance' || c.hop > 0 && c.hop < 1 || c.p.y > c.r + 0.08 && !s ? 1 : 0
  c.arms += (arms - c.arms) * (1 - Math.exp(-18 * h))
  // he scuttles sideways, whichever side keeps his eyes on you
  const home = Math.atan2(cam.x - c.p.x, cam.z - c.p.z)
  let face = home
  if (moving > 0.6) (face = Math.atan2(c.v.x, c.v.z) + Math.PI / 2), Math.abs(wrap(face - home)) > Math.PI / 2 && (face += Math.PI)
  c.yaw += wrap(face - c.yaw) * (1 - Math.exp(-9 * h))
  c.q.slerp(up.setFromAxisAngle(Y, c.yaw), 1 - Math.exp(-14 * h))
}
