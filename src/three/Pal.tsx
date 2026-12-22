import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { LINE_LENGTH_M as L, palSays as SAY, stack } from '../data/content'
import { complete } from '../data/projects'
import { finePointer, isMobile } from '../lib/device'
import { handoff } from '../lib/handoff'
import { walk } from '../lib/lenis'
import { PAL_H, pal } from '../lib/pal'
import { sfx } from '../lib/sound'
import { useStore } from '../store/useStore'
import { CRATE, END_DIR, lineAt, probes, rig } from './CameraRig'
import { arches, dims, finIndex, pluck } from './Corridor'
import { crabs } from './crab'
import { guide } from './Line'
import { onStage } from './Play'
import { crate } from './ShippedCrate'
import { SLOTS, boardTop } from './Wall'
import { HEIGHT, HIP, build } from './palBody'

// The companion: he leads the walk where the "?" keeps its dot. Scroll and he walks, runs, or flies (a nav jump); stop and he finds
// something to do, and each thing shows off a toy: he strums the walls, dances, thinks aloud, points at the project beside him.
// His buddy, a small Claude crab (crab.ts), takes the seats he offers: his head, a tag, a board. He can be poked, and can be picked up and thrown. On phones he looks over the top of the sheet.
const S = PAL_H / HEIGHT
const ss = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp
const { root, hips, torso, head, eyes, iris, smile, open, armL, armR, legL, legR } = build()
root.scale.setScalar(S)

// A pose: what every joint aims for this frame. Joints chase it, so any two poses blend without an animation file.
// swing: + = forward. out: + = away from the body. bend: + = the way the joint goes.
const POSE = { y: 0, tilt: 0, lean: 0, roll: 0, twist: 0, nod: 0, turn: 0, cock: 0, swingL: 0, outL: 0, bendL: 0, swingR: 0, outR: 0, bendR: 0, legL: 0, kneeL: 0, legR: 0, kneeR: 0, spread: 0, rollL: 0, rollR: 0, eye: 1, talk: 0 }
type Pose = typeof POSE
const pose: Pose = { ...POSE }, want: Pose = { ...POSE }
const KEYS = Object.keys(POSE) as (keyof Pose)[]

type Act = '' | 'hello' | 'piano' | 'dance' | 'ride' | 'tag' | 'think' | 'point' | 'sit' | 'hop'
const ROOMS: Act[][] = isMobile
  ? [['think', 'dance', 'think'], ['think'], ['think'], ['think'], [], []]
  : [['think', 'dance', 'think', 'think'], ['piano', 'ride', 'think'], ['tag', 'piano', 'think'], ['ride', 'think', 'dance'], ['point'], ['think']]
const me = {
  act: '' as Act, t: 0, next: 0, room: -1, calm: 0, rest: 1, // t: s into the act; next: place in the room's list
  off: new THREE.Vector2(), vel: new THREE.Vector2(), to: new THREE.Vector2(), // where he is off his place on the line: metres along, metres to the side
  free: '' as '' | 'held' | 'air', v: new THREE.Vector3(), reach: 8, // picked up, or flying
  at: new THREE.Vector3(), last: new THREE.Vector3(NaN), yaw: 0, speed: 0, phase: 0, spin: 0,
  squash: 0, squashV: 0, recoil: 0, recoilV: 0, blink: 2, slot: -1, peek: 0, sheet: 0, sheetIn: 0, said: 0, w: 0, flew: false, landed: false, lines: {} as Record<string, number>,
}
const v = new THREE.Vector3(), side = new THREE.Vector3(), tan = new THREE.Vector3(), eyesOn = new THREE.Vector3(), spot = new THREE.Vector3()
let peekY = 0 // the sheet's top edge, px, eased
const v2 = new THREE.Vector2()
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(9, 9), grab = { on: false, x: 0, y: 0 }
const CLAUDE = stack.tags.findIndex((t) => t.name.includes('Claude'))
const offer = (x: number, y: number, z: number, job: typeof pal.job) => ((pal.seated = true), (pal.seat = [x, y, z]), (pal.job = job))

function say(text: string, thought = false, s = 1.5 + text.length * 0.055) {
  const el = pal.bubble
  if (!el) return
  el.textContent = text
  el.toggleAttribute('data-thought', thought)
  me.said = s
  me.w = el.offsetWidth
}
const pickLine = (k: string, list: string[]) => list[(me.lines[k] = ((me.lines[k] ?? -1) + 1)) % list.length]
const start = (a: Act) => ((me.act = a), (me.t = 0), (me.slot = -1))
const done = (rest = 3.5) => (start(''), (me.rest = rest), me.to.set(0, 0))
const hopY = (u: number, h: number) => 4 * h * u * (1 - u)

/** Metres along the line nearest to p, sliding on from m. */
function nearM(p: THREE.Vector3, m: number) {
  for (let i = 0; i < 4; i++) (lineAt(m / L, spot, tan), (m = clamp(m + (p.x - spot.x) * tan.x + (p.z - spot.z) * tan.z, 0, L)))
  return m
}
const lateral = (p: THREE.Vector3, m: number) => (lineAt(m / L, spot, tan), side.set(-tan.z, 0, tan.x).normalize(), (p.x - spot.x) * side.x + (p.z - spot.z) * side.z)

function gait(h: number) {
  // one stride covers what the legs can reach, so the feet hold the floor; above a sprint they simply blur
  const run = ss(me.speed, 2.2, 6), A = 0.42 + 0.5 * run
  me.phase += Math.min((me.speed * h) / (1.15 + 1.6 * run), h * 3.3) * Math.PI * 2
  const a = Math.sin(me.phase), b = Math.cos(me.phase), k = ss(me.speed, 0.15, 1)
  want.legL = a * A * k, want.legR = -a * A * k
  want.kneeL = (0.12 + (0.55 + 0.9 * run) * Math.max(0, b)) * k, want.kneeR = (0.12 + (0.55 + 0.9 * run) * Math.max(0, -b)) * k
  want.swingL = -a * (0.5 + 0.55 * run) * k, want.swingR = a * (0.5 + 0.55 * run) * k
  want.bendL = want.bendR = 0.3 + 1.15 * run
  want.outL = want.outR = 0.12 + 0.1 * run
  want.lean = 0.05 + 0.2 * run, want.twist = a * 0.16 * k, want.nod = -0.1 * run
  want.y = (0.02 + 0.055 * run) * Math.abs(b) * k
}

function act(h: number, wallSide: number) {
  const T = (me.t += h), room = me.room
  switch (me.act) {
    case 'hello':
      if (T < h * 1.5) say(SAY.hello)
      want.outR = 2.5, want.bendR = 0.25 + 0.4 * Math.sin(T * 11), want.swingR = 0.2, want.roll = 0.05, want.cock = 0.12
      if (T > 2.6) done(1.2)
      break
    case 'think': {
      const lines = room === 0 && isMobile ? SAY.thinkTouch : SAY.think[room]
      if (T < h * 1.5) say(pickLine('think' + room, lines), room !== 5)
      want.swingR = 1.5, want.outR = -0.15, want.rollR = 0.56, want.bendR = 1.57, want.swingL = 0.46, want.outL = -0.06, want.rollL = -1.08, want.bendL = 1.54 // chin in hand, the other arm across
      want.cock = 0.14, want.turn += 0.25 * Math.sin(T * 0.9), want.nod -= 0.12
      want.legR = 0.05, want.kneeR = 0.12 * (Math.sin(T * 7) > 0 ? 1 : 0) // tapping a foot
      if (T > 4.2) done()
      break
    }
    case 'piano': {
      // over to the wall, along it with his hand on the slats, and back
      const sd = wallSide, far = dims(guide.m / L).w - 0.45
      const leg = T < 1.4 ? -1.5 : T < 4 ? 4.5 : -1.5
      me.to.set(leg, sd * far)
      if (T > 1.2 && T < 1.2 + h * 1.5) say(SAY.piano)
      if (Math.abs(me.off.y) > far - 0.5) {
        const m = guide.m + me.off.x, k = finIndex(m, sd), along = Math.sign(me.vel.x) || 1
        if (k !== me.slot && Math.abs(me.vel.x) > 0.4) pluck((me.slot = k), along * sd * 7)
        const L_ = sd * along > 0 // the hand on the wall's side: his facing decides which one that is
        if (L_) (want.outR = 1.5), (want.bendR = 0.1), (want.swingR = 0)
        else (want.outL = 1.5), (want.bendL = 0.1), (want.swingL = 0)
      }
      if (T > 6.8) done()
      break
    }
    case 'dance': {
      const b = (performance.now() / 1000) / (60 / 96), u = b % 1, left = Math.floor(b) % 2 === 0 // on the music's beat
      if (T < h * 1.5) say(finePointer ? SAY.dance : SAY.danceTouch)
      pal.job = 'dance'
      want.y = hopY(u, 0.13), want.roll = (left ? 1 : -1) * 0.09, want.cock = -want.roll, want.twist = want.roll * 2
      want.outL = left ? 2.5 : 0.7, want.outR = left ? 0.7 : 2.5, want.bendL = want.bendR = 0.7
      left ? (want.kneeL = 0.5) : (want.kneeR = 0.5)
      if (T > 6.2) done()
      break
    }
    case 'ride':
      if (T > 0.9 && T < 0.9 + h * 1.5) say(pickLine('ride', SAY.ride))
      offer(me.at.x, me.at.y + PAL_H * 0.985, me.at.z, '')
      want.nod -= 0.2, want.outL = want.outR = 0.5 + 0.08 * Math.sin(T * 5), want.bendL = want.bendR = 0.5 // balancing him
      if (T > 6) done()
      break
    case 'tag': {
      const g = probes.tags?.[CLAUDE]
      if (!g?.parent?.visible || g.scale.x < 0.9) return void done(0.2) // gone by, or dimmed by the chip that is on
      g.getWorldPosition(v)
      if (T > 0.8 && T < 0.8 + h * 1.5) say(SAY.tag)
      offer(v.x, v.y + 0.23 * g.scale.x, v.z, 'wave')
      eyesOn.copy(v)
      if (T > 5.5) done()
      break
    }
    case 'point': {
      if (me.slot < 0) me.slot = SLOTS.reduce((a, b) => (b.pos.distanceToSquared(me.at) < a.pos.distanceToSquared(me.at) ? b : a)).j // one board per turn: his words, his arm and his buddy agree
      const t = SLOTS[me.slot], slug = complete[t.j].slug
      if (T < h * 1.5) say(SAY.work[slug] ?? complete[t.j].name, false, 4)
      const to = Math.atan2(t.pos.x - me.at.x, t.pos.z - me.at.z), d = wrap(to - me.yaw)
      if (d > 0) (want.outL = 1.45 + 0.06 * Math.sin(T * 6)), (want.bendL = 0.05), (want.swingL = 0.5 * Math.cos(d))
      else (want.outR = 1.45 + 0.06 * Math.sin(T * 6)), (want.bendR = 0.05), (want.swingR = 0.5 * Math.cos(d))
      if (T < 1.2) eyesOn.copy(t.pos).setY(1.6)
      want.roll = -0.05 * Math.sign(d)
      boardTop(t, me.at, v)
      offer(v.x, v.y, v.z, 'hammer')
      if (T > 4.2) done(5)
      break
    }
    case 'sit':
      want.y = -0.58, want.legL = want.legR = 1.42, want.kneeL = 0.12, want.kneeR = 0.3, want.spread = 0.18
      want.swingL = want.swingR = -0.55, want.outL = want.outR = 0.28, want.bendL = want.bendR = 0.05, want.lean = -0.18
      if (T > 9) {
        pal.job = 'nap'
        want.eye = 0.08, want.nod = 0.42 + 0.05 * Math.sin(T * 1.6), want.turn = 0.1
        if (me.said <= 0) say(SAY.sleep, true, 3)
      }
      break
    case 'hop': {
      const u = Math.min(1, T / 0.7)
      want.y = hopY(u, 0.75)
      pose.y = want.y // a jump is ballistic: no joint lag on it
      me.spin = Math.PI * 2 * ss(u, 0.05, 0.95)
      want.outL = want.outR = 2.4 * Math.sin(u * Math.PI), want.legL = want.legR = 0.5 * Math.sin(u * Math.PI), want.kneeL = want.kneeR = 1.1 * Math.sin(u * Math.PI)
      if (u === 1) (me.spin = 0), (me.squashV -= 3), done(1.5)
      break
    }
  }
}
const wrap = (a: number) => THREE.MathUtils.euclideanModulo(a + Math.PI, Math.PI * 2) - Math.PI

export function Pal({ blob }: { blob: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const shade = useMemo(() => {
    // tiers 2 and 3 have no shadow map: a soft disc keeps his feet on the floor
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 4, 32, 32, 32)
    r.addColorStop(0, 'rgba(30,24,20,0.5)'), r.addColorStop(1, 'rgba(30,24,20,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 64, 64)
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }))
    m.raycast = () => {}
    return m
  }, [])

  useEffect(() => {
    const px = (h: number) => (v.set(me.at.x, me.at.y + h, me.at.z).project(camera), [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight, v.z])
    pal.under = (x, y) => {
      const [ax, ay, z] = px(0.1), [bx, by] = px(PAL_H), len = Math.hypot(bx - ax, by - ay)
      if (z > 1 || !pal.on || pal.nested) return false
      const k = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (len * len), 0, 1)
      return Math.hypot(x - ax - (bx - ax) * k, y - ay - (by - ay) * k) < Math.max(22, len * 0.26)
    }
    pal.struck = (speed, high) => {
      if (speed < 1.5) return
      me.recoilV -= Math.min(speed, 10) * 0.5
      if (me.act === 'sit') done(2)
      if (me.said <= 0.3) say(pickLine(high ? 'header' : 'bump', high ? SAY.header : SAY.bump))
    }
    const aim = (e: PointerEvent) => void ptr.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
    let hot = false
    const move = (e: PointerEvent) => {
      aim(e)
      if (grab.on && !me.free && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) > 6 && guide.u === 0 && me.peek < 0.1) {
        me.free = 'held'
        me.reach = me.at.distanceTo(camera.position)
        done(1)
        say(SAY.held)
      }
      const over = e.pointerType === 'mouse' && (grab.on || (onStage(e) && pal.under(e.clientX, e.clientY)))
      if (over !== hot) (hot = over), useStore.setState({ cursor: over ? 'Grab' : '' })
    }
    const down = (e: PointerEvent) => {
      aim(e)
      if (e.button || !onStage(e) || !pal.under(e.clientX, e.clientY)) return
      pal.busy = true
      grab.on = e.pointerType === 'mouse', grab.x = e.clientX, grab.y = e.clientY // a finger scrolls the page: it pokes, it doesn't drag
    }
    const up = () => {
      if (me.free === 'held') (me.free = 'air'), me.v.clampLength(0, 16)
      grab.on = false
    }
    const click = () => {
      if (!pal.busy) return
      setTimeout(() => (pal.busy = false)) // after Wall and Play have seen this click too
      if (me.free || guide.u > 0 || me.act === 'hop') return
      start('hop'), say(pickLine('poke', SAY.poke)), sfx('click')
    }
    const cancel = () => (up(), (pal.busy = false))
    const on = [['pointermove', move], ['pointerdown', down], ['pointerup', up], ['pointercancel', cancel], ['blur', cancel], ['click', click]] as [string, EventListener][]
    on.forEach(([k, f]) => addEventListener(k, f, k === 'pointerdown' ? { capture: true } : undefined))
    return () => (on.forEach(([k, f]) => removeEventListener(k, f, k === 'pointerdown' ? { capture: true } : undefined)), void (pal.on = false))
  }, [camera])

  useFrame((_, dt) => {
    if (dt <= 0) return
    const h = Math.min(dt, 1 / 30), st = useStore.getState(), p = me.at
    const pace = Math.abs(walk.v) * L, moving = pace > 0.35, room = st.activeStation, intro = clamp((handoff.intro - 0.3) / 0.45, 0, 1)
    root.visible = pal.on = !(isMobile && room === 4 && st.entered) && walk.r < 0.6 // phones: WORK is a full page over the scene
    if (room !== me.room) (me.room = room), (me.next = 0), (me.rest = 0.4)
    Object.assign(want, POSE)
    want.outL = want.outR = 0.13, want.bendL = want.bendR = 0.28
    pal.seated = false, pal.job = ''

    const u = me.free ? 0 : guide.u

    // --- where he is
    if (me.free === 'held') {
      ray.setFromCamera(ptr, camera)
      v.copy(ray.ray.origin).addScaledVector(ray.ray.direction, me.reach).setY(Math.max(0, ray.ray.origin.y + ray.ray.direction.y * me.reach - PAL_H * 0.72))
      side.copy(p)
      p.lerp(v, 1 - Math.exp(-16 * h))
      me.v.lerp(side.subVectors(p, side).divideScalar(h), 0.35)
    } else if (me.free === 'air') {
      me.v.y -= 13 * h
      p.addScaledVector(me.v, h)
    }
    if (me.free) {
      const m = nearM(p, guide.m + me.off.x), lat = lateral(p, m), W = dims(m / L).w - 0.35
      if (Math.abs(lat) > W) { // the walls hold him in, and sound when he hits them
        const sg = Math.sign(lat), out = me.v.dot(side) * sg
        p.addScaledVector(side, sg * W - lat)
        if (out > 0) me.v.addScaledVector(side, -1.5 * out * sg)
        if (out > 1.5 && m > arches[0].u * L) for (const k of [-2, 0, 2]) pluck(finIndex(m, sg) + k, sg * 9)
      }
      me.off.set(m - guide.m, clamp(lat, -W, W)), me.vel.set(0, 0)
      if (me.free === 'air' && p.y <= 0) {
        p.y = 0
        me.squashV -= Math.min(6, -me.v.y)
        if (me.v.y < -5) (me.v.y *= -0.4), (me.v.x *= 0.7), (me.v.z *= 0.7), sfx('tick')
        else (me.free = ''), say(pickLine('landed', SAY.landed)), (me.rest = 2.5)
      }
      if (Math.abs(me.off.x) > 60) me.free = '' // the walk went on without him
    } else {
      const max = 3.4 + pace
      for (const k of ['x', 'y'] as const) (me.vel[k] = damp(me.vel[k], clamp((me.to[k] - me.off[k]) * 4, -max, max), 9, h)), (me.off[k] += me.vel[k] * h)
      if (me.off.length() + me.vel.length() < 1e-3) me.off.set(0, 0), me.vel.set(0, 0)
      const m = guide.m + (u ? 0 : (rig.t - guide.t) * L) + me.off.x // Line ran before the camera moved: catch up, or a fast jump leaves him metres behind
      lineAt(Math.min(m / L, 1), p, tan)
      side.set(-tan.z, 0, tan.x).normalize()
      p.addScaledVector(side, me.off.y).setY(0)
      if (m > L) p.addScaledVector(END_DIR, m - L)
    }
    // the drop in at the start, and the jump into the crate at the end
    if (intro < 1) p.y = 7 * (1 - intro * intro)
    else if (!me.landed) (me.landed = pal.landed = true), (me.squashV = -7), sfx('tick')
    if (u > 0) {
      me.off.multiplyScalar(1 - Math.min(1, u * 3))
      const duck = Math.min(1, crate.seal * 2.2)
      p.y = u < 1 ? hopY(u, 1.35) + 0.14 * u : 0.14 - 0.95 * duck
      if (u === 1) p.x = CRATE.x, p.z = CRATE.z
    }
    pal.nested = u > 0
    // phones: he and his buddy stand on the card's top edge as if it were a shelf, whole and smaller, and he walks along it as you scroll
    if (isMobile) {
      if ((me.sheetIn -= h) < 0) {
        me.sheetIn = 0.3
        const r = document.querySelector('.station[data-on]:not(.work-grid) .sheet')?.getBoundingClientRect()
        me.sheet = r && room > 0 && room < 4 && r.height > 40 ? r.top : 0
      }
      me.peek = damp(me.peek, me.sheet ? 1 : 0, 5, h)
      if (me.sheet) peekY = peekY ? damp(peekY, me.sheet, 8, h) : me.sheet
      if (me.peek > 0.002) {
        ray.setFromCamera(v2.set(0.5, 1 - (peekY / innerHeight) * 2), camera)
        v.copy(ray.ray.origin).addScaledVector(ray.ray.direction, 6.5)
        v.y += 0.02
        p.lerp(v, me.peek)
        ray.setFromCamera(v2.set(0.1, 1 - (peekY / innerHeight) * 2), camera)
        v.copy(ray.ray.origin).addScaledVector(ray.ray.direction, 6.5)
        if (me.peek > 0.5) offer(v.x, v.y + (moving ? 0.07 * Math.abs(Math.sin(performance.now() / 90)) : 0), v.z, me.said > 0 ? 'wave' : '')
      }
      pal.size = 1 - 0.42 * me.peek
    }

    // --- how fast, and which way he faces
    if (Number.isNaN(me.last.x)) me.last.copy(p)
    v.subVectors(p, me.last).divideScalar(h).setY(0)
    me.last.copy(p)
    const raw = me.peek > 0.5 ? (moving ? 1.6 : 0) : v.length()
    me.speed = damp(me.speed, Math.min(raw, 80), 12, h)
    const flying = me.speed > 15 && !me.free && u === 0
    const home = Math.atan2(camera.position.x - p.x, camera.position.z - p.z)
    let face = home
    const busy = me.act && me.act !== 'think' && me.act !== 'hello'
    if (me.peek > 0.5) face = home - (moving ? 1.05 : 0)
    else if (me.speed > 0.6 && !me.free) face = Math.atan2(v.x, v.z)
    me.yaw += wrap(face - me.yaw) * (1 - Math.exp(-(me.speed > 0.6 ? 12 : 7) * h))

    // --- what he looks at: your pointer, a crab in the air, or the road
    eyesOn.set(camera.position.x, camera.position.y, camera.position.z)
    if (finePointer && Math.abs(ptr.x) <= 1) (ray.setFromCamera(ptr, camera), eyesOn.copy(ray.ray.origin).addScaledVector(ray.ray.direction, 4.5))
    const flyer = crabs.find((b) => b.on && !b.walk && !b.in && b.age < 2 && b.v.length() > 1.5)
    if (flyer) eyesOn.copy(flyer.p)
    const look = () => {
      const dx = eyesOn.x - p.x, dz = eyesOn.z - p.z, a = wrap(Math.atan2(dx, dz) - me.yaw)
      if (Math.abs(a) < 1.9) (want.turn += clamp(a, -1, 1) * 0.85), (want.nod += clamp(Math.atan2(p.y + 1.35 - eyesOn.y, Math.hypot(dx, dz)), -0.5, 0.55))
    }

    // --- what he does
    if (moving || flying) {
      me.calm = 0
      if (me.act && me.act !== 'hop') done(0.4)
      me.to.set(0, 0)
      if (room === 4) me.next = 0 // every stop in WORK has another board to talk about
      if (me.said > 0.5 && !flying) me.said = Math.min(me.said, 1.2)
    } else if (me.landed && st.entered && !st.caseSlug && !me.free) {
      me.calm += h
      if (!me.act && (u === 0 || u === 1) && me.off.length() < 0.5) { // back in his place first
        me.rest -= h
        const list = ROOMS[room]
        if (!me.lines.hello && room === 0) (me.lines.hello = 1), start('hello')
        else if (me.rest <= 0 && me.calm > (room === 4 ? 0.8 : 1.8) && crate.seal === 0) {
          if (me.next < list.length) start(list[me.next++])
          else if (u === 0 && me.calm > 20 && !me.peek) start('sit')
        }
      }
    }

    // --- the pose
    if (flying) {
      want.tilt = 1.25, want.y = 0.55 + 0.06 * Math.sin(st.progress * 90), want.swingR = 3, want.bendR = 0, want.swingL = -0.25, want.nod = -0.75, want.legL = 0.08, want.legR = -0.08
      if (!me.flew) (me.flew = true), say(SAY.fly, false, 1.4)
    } else if (me.free || (u > 0 && u < 1) || intro < 1) {
      const f = performance.now() / 1000 // limbs everywhere
      want.outL = 2.1 + 0.6 * Math.sin(f * 17), want.outR = 2.1 + 0.6 * Math.cos(f * 15), want.legL = 0.5 * Math.sin(f * 13), want.legR = -want.legL, want.kneeL = want.kneeR = 0.6
      if (me.free) (want.tilt = clamp(-me.v.length() * 0.03, -0.4, 0)), (want.roll = clamp(-me.v.dot(v.set(1, 0, 0).applyQuaternion(camera.quaternion)) * 0.06, -0.8, 0.8))
      look()
    } else if (u === 1) {
      // in the crate: a wave, then elbows on the edge
      want.outL = 0.75, want.bendL = 1.2, want.swingL = 0.7, want.outR = 0.75, want.bendR = 1.2, want.swingR = 0.7
      if (st.shipped && me.act !== 'think') (want.outR = 2.5), (want.bendR = 0.3 + 0.4 * Math.sin(performance.now() / 95)), (want.swingR = 0.2)
      if (crate.seal > 0) want.outL = want.outR = 0.1, want.bendL = want.bendR = 2
      look()
      act(h, 1)
    } else {
      if (me.speed > 0.15) gait(h)
      else (want.y = 0), (want.roll = 0.025 * Math.sin(performance.now() / 1100))
      if (me.speed < 0.6 && !busy) look()
      else if (me.speed > 0.6 && flyer) look()
      act(h, room === 1 ? -1 : 1) // the wall away from the room's panel
      if (me.act === 'hop' || me.act === 'point') look()
    }
    if (!flying) me.flew = false
    const quick = me.speed > 1 || me.act === 'dance' ? 24 : 11
    for (const k of KEYS) pose[k] = damp(pose[k], want[k], k === 'turn' || k === 'nod' ? 9 : quick, h)
    me.squashV += (-260 * me.squash - 15 * me.squashV) * h, me.squash = clamp(me.squash + me.squashV * h, -0.4, 0.4)
    me.recoilV += (-120 * me.recoil - 9 * me.recoilV) * h, me.recoil = clamp(me.recoil + me.recoilV * h, -0.7, 0.7)

    const breath = 0.008 * Math.sin(performance.now() / 520)
    root.position.copy(p)
    root.rotation.y = me.yaw + me.spin
    root.scale.set(1 - me.squash * 0.5, 1 + me.squash, 1 - me.squash * 0.5).multiplyScalar(S * pal.size)
    hips.position.y = HIP + pose.y / S
    hips.rotation.set(pose.tilt + me.recoil * 0.4, 0, pose.roll)
    torso.rotation.set(pose.lean + me.recoil * 0.6, pose.twist, 0)
    torso.scale.y = 1 + breath
    head.rotation.set(pose.nod - pose.lean * 0.7, pose.turn - pose.twist, pose.cock, 'YXZ')
    armL.up.rotation.set(-pose.swingL, pose.rollL, pose.outL, 'XZY'), armR.up.rotation.set(-pose.swingR, pose.rollR, -pose.outR, 'XZY') // roll: about the upper arm's own length
    armL.fore.rotation.set(-pose.bendL * (1 - ss(pose.outL, 1, 2)), 0, pose.bendL * ss(pose.outL, 1, 2)), armR.fore.rotation.set(-pose.bendR * (1 - ss(pose.outR, 1, 2)), 0, -pose.bendR * ss(pose.outR, 1, 2)) // a raised arm waves sideways
    legL.up.rotation.set(-pose.legL, 0, pose.spread), legR.up.rotation.set(-pose.legR, 0, -pose.spread)
    legL.fore.rotation.x = pose.kneeL, legR.fore.rotation.x = pose.kneeR

    // blinks, and a mouth that moves while a line appears
    if ((me.blink -= h) < -0.12) me.blink = 1.6 + Math.random() * 3.4
    eyes.scale.y = me.blink < 0 ? 0.1 : pose.eye
    const talk = me.free || flying || intro < 1 ? 1 : me.said > 0.6 && me.act !== 'think' && me.act !== 'sit' ? Math.max(0.12, Math.abs(Math.sin(performance.now() / 85))) : 0
    iris.position.x = clamp(pose.turn, -0.6, 0.6) * 0.009, iris.position.y = -clamp(pose.nod, -0.4, 0.4) * 0.008 // the eyes go a little further than the head
    open.visible = talk > 0
    open.scale.y = talk
    smile.visible = !open.visible

    shade.visible = blob && p.y < 1.2 && u === 0 && me.peek < 0.1
    shade.position.set(p.x, 0.02, p.z)
    pal.x = p.x, pal.y = p.y, pal.z = p.z, pal.ground = !me.free && me.peek < 0.1 && u === 0

    // --- the bubble over his head
    const el = pal.bubble
    if (el) {
      me.said -= h
      v.set(p.x, p.y + PAL_H * 1.06 * pal.size + pose.y + (me.act === 'ride' ? 0.42 : 0), p.z).project(camera)
      const show = me.said > 0 && root.visible && v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 1 && !st.caseSlug
      if (show !== el.hasAttribute('data-on')) el.toggleAttribute('data-on', show)
      if (show) {
        const half = me.w / 2, x = (v.x * 0.5 + 0.5) * innerWidth, cx = clamp(x, half + 12, innerWidth - half - 12)
        el.style.translate = `${cx.toFixed(1)}px ${Math.max(118, (0.5 - v.y * 0.5) * innerHeight).toFixed(1)}px`
        el.style.setProperty('--tail', `${(x - cx).toFixed(0)}px`)
      }
    }
  })
  return (
    <>
      <primitive object={root} />
      <primitive object={shade} />
    </>
  )
}
if (import.meta.env.DEV) {
  // self-check: nearM finds the way back to the line from anywhere he can be thrown
  const q = lineAt(0.4, new THREE.Vector3()).setY(0)
  console.assert(Math.abs(nearM(q, 0.4 * L - 7) - 0.4 * L) < 0.2, 'the companion lost his place on the line')
}
