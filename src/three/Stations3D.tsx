import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { shallow } from 'zustand/shallow'
import { ContactShadows, RoundedBox, Text } from '@react-three/drei'
import { easing } from 'maath'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import sora from '@fontsource/sora/files/sora-latin-800-normal.woff?url'
import plex from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff?url'
import { LINE_LENGTH_M, expCardM, expFocus, experience, stack, stations } from '../data/content'
import { SHIPPED_COUNT } from '../data/projects'
import { useStore } from '../store/useStore'
import { isMobile } from '../lib/device'
import { lineAt, poseAt, probes, rig } from './CameraRig'
import { arches, frame } from './Corridor'
import { COBALT, INK as INK_HEX, LIME, PAPER, PEACH, SUN, T, VIOLET, hex, type LCH } from '../styles/palette'

const L = LINE_LENGTH_M
const M = (i: number) => stations[i].start * L
const camM = () => rig.t * L
const ss = THREE.MathUtils.smoothstep
const fwd = (yaw: number) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))

// ---------- 6.1 ABOUT: a stack of shipped tokens in the room's palette, settling into place as the camera arrives ----------
// The count is the stat (data/projects.ts SHIPPED_COUNT): one token per product, cobalt like the room, a Paper ✓ stamped on each,
// the last one in the room's Sun accent. Each token drops and twists into its place as the camera comes into ABOUT.
const TOK_W = 0.62 // m
const TOK_H = 0.13
const TOK_GAP = 0.008 // a hair of air between tokens: the stack reads as separate pieces, not one column
const TOWER_H = SHIPPED_COUNT * (TOK_H + TOK_GAP) - TOK_GAP
const TOK_PAD = 0.03 // hand-stacked lean: each token a couple of cm off its neighbour
// tower + its lean, with room for the ±turn: the fitting search keeps this whole box in the left third of the landing frame
const TOK_BOX = new THREE.Box3(new THREE.Vector3(-TOK_W / 2 - TOK_PAD, 0, -TOK_W / 2 - TOK_PAD), new THREE.Vector3(TOK_W / 2 + TOK_PAD, TOWER_H, TOK_W / 2 + TOK_PAD))
// A hash, not Math.random: the same stack every visit, and the same stack in a screenshot.
const hash = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
  return x - Math.floor(x)
}
const TOKENS = Array.from({ length: SHIPPED_COUNT }, (_, i) => ({
  y: i * (TOK_H + TOK_GAP) + TOK_H / 2,
  x: (hash(i, 1) - 0.5) * 2 * TOK_PAD,
  z: (hash(i, 2) - 0.5) * 2 * TOK_PAD,
  yaw: (hash(i, 3) - 0.5) * 0.18,
  spin: (0.3 + 0.55 * hash(i, 4)) * (i % 2 ? 1 : -1), // how far it turns into place
  lift: 0.05 + 0.11 * hash(i, 5), // how far above its place it starts: the stack is a touch loose until it settles
}))
// Placed from the frustum of the settled ABOUT landing camera, per aspect: in front of the first arch past the station
// (so no arch can cut it off), the whole tower inside the left third, its top as near 35% down the frame as fits.
const NEXT_ARCH_M = arches.find((a) => a.u > stations[1].start)!.u * L
function fitTokens(aspect: number, fov: number) {
  const cam = poseAt(stations[1].start, new THREE.PerspectiveCamera(fov, aspect, 0.1, 200))
  cam.updateProjectionMatrix()
  const v = new THREE.Vector3()
  let best = { at: new THREE.Vector3(), yaw: 0, top: 0 }, err = Infinity
  for (let f = 4; f <= NEXT_ARCH_M - M(1) - 1.3; f += 0.25) {
    const { p, side, yaw } = frame((M(1) + f) / L)
    for (let d = 1.2; d <= 3.3; d += 0.05) { // clear of the walk (the tower is 0.68 m wide) and inside the 4 m half-width
      const at = p.clone().addScaledVector(side, -d).setY(0)
      let x0 = 1, x1 = -1, y0 = 1, y1 = -1
      for (let k = 0; k < 8; k++) {
        v.set(k & 1 ? TOK_BOX.max.x : TOK_BOX.min.x, k & 2 ? TOK_BOX.max.y : TOK_BOX.min.y, k & 4 ? TOK_BOX.max.z : TOK_BOX.min.z)
          .applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw).add(at).project(cam)
        ;(x0 = Math.min(x0, v.x)), (x1 = Math.max(x1, v.x)), (y0 = Math.min(y0, v.y)), (y1 = Math.max(y1, v.y))
      }
      // inside the left third with a margin; the base clear of the bottom HUD line
      const fits = x0 > -0.94 && x1 < -1 / 3 - 0.04 && y0 > -0.86
      const e = Math.abs(y1 - 0.3) + 0.25 * Math.abs((x0 + x1) / 2 + 2 / 3) + (fits ? 0 : 10)
      if (e < err) (err = e), (best = { at, yaw, top: y1 })
    }
  }
  // viewport-dependent (portrait phones miss it and keep the best try): a layout note for dev, not an error in a visitor's console
  if (import.meta.env.DEV) console.assert(err < 10, `ABOUT tokens cannot fit the left third at aspect ${aspect.toFixed(2)}`)
  if (import.meta.env.DEV) console.info(`[about] token stack top at ${(50 - 50 * best.top).toFixed(1)}% of the frame, aspect ${aspect.toFixed(2)}`)
  return best
}

const tokenGeo = new RoundedBoxGeometry(TOK_W, TOK_H, TOK_W, 2, 0.035)
const stampGeo = new THREE.PlaneGeometry(0.3, 0.3).rotateX(-Math.PI / 2) // lies on the token's top face, facing up
// the ✓ stamped on each token, in Paper
const stampTex = (() => {
  const n = 128
  const c = Object.assign(document.createElement('canvas'), { width: n, height: n })
  const g = c.getContext('2d')!
  g.strokeStyle = PAPER
  g.lineWidth = 13
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(34, 66)
  g.lineTo(56, 90)
  g.lineTo(96, 40)
  g.stroke()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
})()
const stampMat = new THREE.MeshBasicMaterial({ map: stampTex, transparent: true, depthWrite: false })
const COBALT_C = new THREE.Color(hex(COBALT)), SUN_C = new THREE.Color(hex(SUN))
const easeOut = (u: number) => 1 - (1 - u) ** 3 // falls in, never past its place (a token cannot sink into the one below)
const easeBack = (u: number) => 1 + 2.1 * (u - 1) ** 3 + 1.1 * (u - 1) ** 2 // the turn overshoots a hair, then settles

export function ShippedTokens() {
  const g = useRef<THREE.Group>(null!)
  const bodies = useRef<THREE.InstancedMesh>(null!)
  const stamps = useRef<THREE.InstancedMesh>(null!)
  const { aspect, fov } = useThree((s) => ({ aspect: s.size.width / s.size.height, fov: (s.camera as THREE.PerspectiveCamera).fov }), shallow)
  const at = useMemo(() => fitTokens(aspect, fov), [aspect, fov])
  const run = useRef({ on: false, t: 0 })
  const o = useMemo(() => new THREE.Object3D(), [])
  useLayoutEffect(() => {
    TOKENS.forEach((_, i) => bodies.current.setColorAt(i, i === SHIPPED_COUNT - 1 ? SUN_C : COBALT_C))
    bodies.current.instanceColor!.needsUpdate = true
  }, [])
  useFrame((_, dt) => {
    const m = camM()
    // in view from the approach through HOME, gone once STACK's panels are up
    g.current.visible = m > M(1) - 45 && m < M(2) - 8
    if (!g.current.visible) return void (run.current.on = false) // a return replays the settle
    if (!run.current.on && m > M(1) - 14) (run.current.on = true), (run.current.t = 0)
    if (run.current.on) run.current.t = Math.min(run.current.t + dt, 6)
    const t = run.current.t
    TOKENS.forEach((tk, i) => {
      // bottom-up: each token lands a beat after the one under it
      const u = THREE.MathUtils.clamp((t - i * 0.028) / 0.5, 0, 1)
      o.position.set(tk.x, tk.y + tk.lift * (1 - easeOut(u)), tk.z)
      o.rotation.set(0, tk.yaw + tk.spin * (1 - easeBack(u)), 0)
      o.updateMatrix()
      bodies.current.setMatrixAt(i, o.matrix)
      o.position.y += TOK_H / 2 + 0.002
      o.updateMatrix()
      stamps.current.setMatrixAt(i, o.matrix)
    })
    bodies.current.instanceMatrix.needsUpdate = true
    stamps.current.instanceMatrix.needsUpdate = true
  })
  return (
    <group ref={g} position={[at.at.x, 0, at.at.z]} rotation-y={at.yaw}>
      <instancedMesh ref={bodies} args={[tokenGeo, undefined, SHIPPED_COUNT]} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.6} emissive={hex(COBALT)} emissiveIntensity={0.08} />
      </instancedMesh>
      <instancedMesh ref={stamps} args={[stampGeo, stampMat, SHIPPED_COUNT]} renderOrder={3} />
    </group>
  )
}

// ---------- 6.2 STACK: tag cloud of white pills (selected: lime, ink text, a lime ring on the floor below), filtered by the chip ----------
const FS = 0.2 // font size, m (Plex Mono: 0.6 em advance)
const PILL_H = 0.56
function stadium<T extends THREE.Path>(path: T, w: number, h: number) {
  const r = h / 2
  path.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false)
  path.absarc(-w / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5, false)
  return path
}
const pillGeo = (w: number) => new THREE.ShapeGeometry(stadium(new THREE.Shape(), w, PILL_H), 12)
function edgeGeo(w: number) {
  const s = stadium(new THREE.Shape(), w, PILL_H)
  s.holes.push(stadium(new THREE.Path(), w - 0.06, PILL_H - 0.06))
  return new THREE.ShapeGeometry(s, 12)
}
const S0 = M(2)
const S1 = M(3)
// whites kept just under the bloom threshold (0.85): only the light panels glow
const PINK: LCH = [0.68, 0.22, 352] // STACK's magenta room, a step deeper than its walls: lit tags and their ring
const HOT = new THREE.Color(hex(PINK))
const INK_C = new THREE.Color(INK_HEX), WHITE_EDGE = new THREE.Color('#ffffff')
const WHITE = new THREE.Color(hex([0.95, 0.035, 355])).multiplyScalar(0.84) // and a blush for the rest
// Golden-angle spread on the screen plane plus 0–9 m of depth, then relaxed (below). 12 tags at most.
console.assert(stack.chips.every((c) => stack.tags.slice(0, 12).filter((t) => t.chips.includes(c.id)).length >= 3), 'every chip lights ≥ 3 of the 3D tags')
const TAGS = stack.tags.slice(0, 12).map((t, i, all) => {
  const a = i * 2.39996
  const r = Math.sqrt((i + 0.5) / all.length)
  const w = t.name.length * 0.6 * FS + 0.5
  return { ...t, w, x: Math.cos(a) * r * 3.6, y: Math.sin(a) * r * 1.7, z: ((i * 7) % 12) * 1.1 }
})
const HOT_Z = 2.5 // a lit tag drifts this far toward the camera
const DIM_S = 0.7, HOT_S = 1 // unselected tags small, the selected ones larger
// Relaxation: from every camera position on the path through the station (to 9 m before EXPERIENCE, every 2 m, placed exactly as the
// frame loop places the root), no two pills, lit or dim, may touch, for every chip. Overlapping pairs are pushed apart on the
// screen plane along their smaller overlap, each by the same screen amount. Every pill also stays inside the arch profile
// (4 m half-width, 6 m tall, rounded top corners) and, seen from the STACK landing camera, clear of the open panels' rects.
const BX = 3.6, TOP = 5.4, BOT = 0.4 // m: inside the arch (4 m half-width, 6 m tall, 0.8 m corner radius) with margin
const Y0 = BOT - 3.1 + (PILL_H * HOT_S) / 2, Y1 = TOP - 3.1 - (PILL_H * HOT_S) / 2 // local y range (root at 3.1 m)
const hx = (t: { w: number }) => BX - (t.w * HOT_S) / 2 // local |x| limit
const inY = (y: number) => y >= Y0 && y <= Y1
const hots = stack.chips.map((c) => TAGS.map((t) => t.chips.includes(c.id)))
const Y = new THREE.Vector3(0, 1, 0)
const views: number[][] = []
{
  const rp = new THREE.Vector3(), rt = new THREE.Vector3(), cp = new THREE.Vector3()
  for (let m = S0 - 4; m <= S1 - 9; m += 2) {
    lineAt(THREE.MathUtils.clamp(m + 12, S0 + 12, S1 - 2) / L, rp, rt).setY(3.1)
    views.push(lineAt(m / L, cp).sub(rp).applyAxisAngle(Y, -Math.atan2(rt.x, rt.z)).toArray()) // camera in the root's frame
  }
}
function relax(panels: DOMRect[] = [], W = 1, H = 1) {
  const cam = poseAt(stations[2].start, new THREE.PerspectiveCamera(50, W / H, 0.1, 200))
  cam.updateProjectionMatrix()
  const root = new THREE.Object3D(), rt = new THREE.Vector3()
  lineAt((S0 + 12) / L, root.position, rt).setY(3.1)
  const yaw = Math.atan2(rt.x, rt.z)
  root.rotation.y = yaw
  root.updateMatrixWorld()
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
  const v = new THREE.Vector3(), dw = new THREE.Vector3()
  const k = Math.tan(THREE.MathUtils.degToRad(25)), asp = W / H
  const GAP = 0.08 // m, at the pill's depth
  let moved = true
  for (let it = 0; it < 400 && moved; it++) {
    moved = false
    for (const hot of hots) {
      for (const [cx, cy, cz] of views)
        for (let i = 0; i < TAGS.length; i++)
          for (let j = i + 1; j < TAGS.length; j++) {
            const a = TAGS[i], b = TAGS[j]
            const da = a.z - (hot[i] ? HOT_Z : 0) - cz, db = b.z - (hot[j] ? HOT_Z : 0) - cz
            if (da < 3 || db < 3) continue // faded out by distance
            const sa = hot[i] ? HOT_S : DIM_S, sb = hot[j] ? HOT_S : DIM_S
            // tags sit at local x = −t.x
            const dx = (-a.x - cx) / da - (-b.x - cx) / db, dy = (a.y - cy) / da - (b.y - cy) / db
            const wx = (a.w * sa / 2 + GAP) / da + (b.w * sb / 2 + GAP) / db
            const wy = ((PILL_H * sa) / 2 + GAP) / da + ((PILL_H * sb) / 2 + GAP) / db
            const ox = wx - Math.abs(dx), oy = wy - Math.abs(dy)
            if (ox / wx <= 0.01 || oy / wy <= 0.01) continue // a hair's touch is fine; it keeps the clamp below from chattering
            moved = true
            const kx = (Math.sign(dx) || 1) * (ox / 2 + 1e-4)
            const ky = (Math.sign(dy) || 1) * (oy / 2 + 1e-4)
            // along the smaller overlap, unless the arch clamp would undo it
            const xOk = Math.abs(a.x - kx * da) <= hx(a) && Math.abs(b.x + kx * db) <= hx(b)
            const yOk = inY(a.y + ky * da) && inY(b.y - ky * db)
            if (xOk && (ox / wx < oy / wy || !yOk)) {
              a.x -= kx * da
              b.x += kx * db
            } else {
              a.y += ky * da
              b.y -= ky * db
            }
          }
      // panels, in CSS px from the landing camera
      TAGS.forEach((a, i) => {
        v.set(-a.x, a.y, a.z - (hot[i] ? HOT_Z : 0))
        root.localToWorld(v).applyMatrix4(cam.matrixWorldInverse)
        const d = -v.z
        if (d < 3) return
        const s = hot[i] ? HOT_S : DIM_S
        const sx = (v.x / (d * k * asp) + 1) * W / 2, sy = (1 - v.y / (d * k)) * H / 2
        const hw = (a.w * s / 2 / (d * k * asp)) * W / 2, hh = ((PILL_H * s) / 2 / (d * k)) * H / 2
        for (const r of panels) {
          const l = r.left - 16, rr = r.right + 16, t = r.top - 16, bb = r.bottom + 16
          const ox = Math.min(sx + hw, rr) - Math.max(sx - hw, l), oy = Math.min(sy + hh, bb) - Math.max(sy - hh, t)
          if (ox <= 0 || oy <= 0) continue
          moved = true
          // along the smaller overlap: sideways toward the centre, or up/down when that stays inside the arch
          const px = (l + rr) / 2 < W / 2 ? rr - (sx - hw) + 1 : l - (sx + hw) - 1
          const py = sy < (t + bb) / 2 ? t - (sy + hh) - 1 : bb - (sy - hh) + 1
          const dy = (-py / (H / 2)) * d * k
          if (inY(a.y + dy) && Math.abs(py) < Math.abs(px)) dw.copy(up).multiplyScalar(dy)
          else dw.copy(right).multiplyScalar((px / (W / 2)) * d * k * asp)
          dw.applyAxisAngle(Y, -yaw)
          a.x -= dw.x
          a.y += dw.y
        }
      })
    }
    for (const a of TAGS) {
      a.x = THREE.MathUtils.clamp(a.x, -hx(a), hx(a))
      a.y = THREE.MathUtils.clamp(a.y, Y0, Y1)
    }
  }
  if (import.meta.env.DEV) console.assert(!moved, 'STACK tag relaxation did not converge') // viewport-dependent, see fitBust
}
relax()
const pos = new THREE.Vector3()
const tan = new THREE.Vector3()
const local = new THREE.Vector3()
const unspin = new THREE.Quaternion()
const c = new THREE.Vector3()
let n = 0
const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex(PINK)).multiplyScalar(2.2), transparent: true, depthWrite: false, toneMapped: false })

export function StackTags() {
  const root = useRef<THREE.Group>(null!)
  const items = useRef<THREE.Group[]>([])
  probes.tags = items.current
  const state = useMemo(() => TAGS.map(() => ({ o: 0.2, s: DIM_S })), [])
  const live = useRef(false)
  const geos = useMemo(() => TAGS.map((t) => [pillGeo(t.w), edgeGeo(t.w)]), [])
  const mats = useMemo(() => TAGS.map(() => ({
    fill: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, fog: false }), // UI: true pink, not fogged grey
    edge: new THREE.MeshBasicMaterial({ color: INK_HEX, transparent: true, depthWrite: false }),
    text: undefined as THREE.MeshBasicMaterial | undefined,
  })), [])

  const ring = useRef<THREE.Mesh>(null!)
  const { width, height } = useThree((s) => s.size)
  // re-relax against the real panel rects for this viewport (fixed-position panels lay out even while hidden)
  useEffect(() => relax([...document.querySelectorAll('#stack .panel')].map((p) => p.getBoundingClientRect()), width, height), [width, height])
  useFrame(({ camera, clock }, dt) => {
    const m = camM()
    const r = root.current
    // Gone before EXPERIENCE: fades out over its last 17 to 6 m, then not drawn at all.
    r.visible = !isMobile && width > height && m > S0 - 45 && m < S1 - 6 // portrait: no room beside the panels (CSS shows the DOM tag row)
    const chip = stack.chips[useStore.getState().chip].id
    if (!r.visible) {
      // on exit, snap every tag to its rest pose for the current chip: a return never starts mid-drift
      if (live.current)
        TAGS.forEach((t, i) => {
          const hot = t.chips.includes(chip)
          Object.assign(state[i], { o: hot ? 1 : 0.2, s: hot ? HOT_S : DIM_S })
          items.current[i].position.set(-t.x, t.y, t.z - (hot ? HOT_Z : 0))
        })
      live.current = false
      return
    }
    live.current = true
    // The cloud waits ahead of the STACK line, travels 12 m ahead of the camera through the station, then is left behind.
    // Nested: the root rides the line (one shared slow float); each tag only damps its own local offset.
    lineAt(THREE.MathUtils.clamp(m + 12, S0 + 12, S1 - 2) / L, r.position, tan)
    r.position.y = 3.1 + Math.sin(clock.elapsedTime * 0.5) * 0.06
    r.rotation.y = Math.atan2(tan.x, tan.z)
    r.updateMatrixWorld()
    unspin.copy(r.quaternion).invert().multiply(camera.quaternion) // billboard: face the camera from inside the root
    const show = ss(m, S0 - 30, S0 - 12) * (1 - ss(m, S1 - 17, S1 - 6)) // up out of the fog on the approach, out before EXPERIENCE
    TAGS.forEach((t, i) => {
      const hot = t.chips.includes(chip)
      const st = state[i]
      easing.damp(st, 'o', hot ? 1 : 0.2, 0.3, dt)
      easing.damp(st, 's', hot ? HOT_S : DIM_S, 0.3, dt)
      const g = items.current[i]
      // local +x is the line's left, so the old side offset is −x; matches drift 2.5 m toward the camera
      easing.damp3(g.position, local.set(-t.x, t.y, t.z - (hot ? HOT_Z : 0)), 0.5, dt)
      g.quaternion.copy(unspin)
      g.scale.setScalar(st.s)
      g.getWorldPosition(pos) // never within 3 m of the lens (below)
      const k = mats[i]
      const h = (st.o - 0.2) / 0.8
      const a = show * (0.6 + 0.4 * h) * ss(pos.distanceTo(camera.position), 3, 5) // unselected: Paper at 60%
      k.fill.color.copy(WHITE).lerp(HOT, h)
      k.fill.opacity = a
      k.edge.color.copy(INK_C).lerp(WHITE_EDGE, h) // dim: a faint ink line; lit: a white rim against the pink walls
      k.edge.opacity = a * (0.1 + 0.85 * h)
      if (k.text) k.text.opacity = a
      if (hot) n++, c.add(local.set(-t.x, 0, t.z - HOT_Z))
    })
    // lime ring light on the floor under the selected cluster
    ring.current.position.set(c.x / Math.max(n, 1), -r.position.y + 0.02, c.z / Math.max(n, 1))
    ;(ring.current.material as THREE.MeshBasicMaterial).opacity = show
    c.set(0, 0, 0)
    n = 0
  })

  const over = (e: ThreeEvent<MouseEvent>, i: number) => {
    if (state[i].o < 0.5 || !root.current.visible) return // a dim tag lets the pointer through to a lit one behind
    e.stopPropagation()
    useStore.setState({ tip: { text: `used in: ${TAGS[i].usedIn.join(' · ')}`, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY }, cursor: 'USED IN' })
  }
  const out = () => useStore.setState({ tip: null, cursor: '' })

  return (
    <group ref={root}>
      {TAGS.map((t, i) => (
        <group key={t.name} ref={(el) => void (el && (items.current[i] = el))} position={[-t.x, t.y, t.z]}
          onPointerOver={(e) => over(e, i)} onPointerMove={(e) => over(e, i)} onPointerOut={out} onClick={(e) => over(e, i)}>
          <mesh geometry={geos[i][0]} material={mats[i].fill} castShadow />
          <mesh geometry={geos[i][1]} material={mats[i].edge} position-z={0.005} />
          <Text font={plex} fontSize={FS} anchorX="center" anchorY="middle" position-z={0.01}>
            {t.name}
            <meshBasicMaterial ref={(el) => void (el && (mats[i].text = el))} color={INK_HEX} transparent depthWrite={false} />
          </Text>
        </group>
      ))}
      <mesh ref={ring} rotation-x={-Math.PI / 2} material={ringMat}>
        <ringGeometry args={[1.26, 1.38, 64]} />
      </mesh>
    </group>
  )
}

// ---------- 6.3 EXPERIENCE: tall paper cards on alternating walls ----------
export const CW = 2.4
export const CH = 3.4
const PX = 250 // canvas px per metre
const TILT = THREE.MathUtils.degToRad(25)
// 1.25× on desktop: at the 6 m landing the card fills ~35% of the width and its 23 px body text reads ≥ 13 px
const CARD_S = isMobile ? 0.75 : 1.25
// the turn spring: ω rad/s, ζ (0.62: one soft overshoot before it settles)
const TURN_W = 6.4, TURN_Z = 0.62
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? line + ' ' + word : word
    if (g.measureText(next).width > maxW && line) (g.fillText(line, x, y), (y += lh), (line = word))
    else line = next
  }
  g.fillText(line, x, y)
  return y + lh
}
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
}

// Card face drawn to a canvas: paper fill, ink badge (initials until a logo file exists), org, role, dates, body, link.
// compact (cards out of focus): the badge and the company name only, large enough to read ≥ 18 px from down the hall.
function cardTexture(i: number, compact = false) {
  const e = experience[i]
  const c = document.createElement('canvas')
  const W = CW * PX, H = CH * PX
  c.width = W * 2 // drawn at 2×: body text stays sharp at reading distance
  c.height = H * 2
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  const pad = 44
  const draw = (logo?: HTMLImageElement) => {
    const g = c.getContext('2d')!
    g.setTransform(2, 0, 0, 2, 0, 0)
    g.clearRect(0, 0, W, H)
    rr(g, 2, 2, W - 4, H - 4, 34)
    g.fillStyle = '#FBFAF8'
    g.fill()
    g.strokeStyle = 'rgba(17,19,23,0.08)'
    g.lineWidth = 2
    g.stroke()
    const bs = compact ? 160 : 88 // badge size
    rr(g, pad, pad, bs, bs, bs * 0.2)
    g.fillStyle = INK_HEX
    g.fill()
    if (logo) g.drawImage(logo, pad + bs * 0.16, pad + bs * 0.16, bs * 0.68, bs * 0.68)
    else {
      g.fillStyle = '#ffffff'
      g.font = `500 ${bs * 0.34}px "IBM Plex Mono"`
      g.textAlign = 'center'
      g.fillText(e.initials, pad + bs / 2, pad + bs * 0.62)
      g.textAlign = 'left'
    }
    if (compact) {
      g.fillStyle = T.ink
      // largest size (≤ 84 px) at which the longest word fits the card: LPU ADMISSIONS ran off the edge at 84
      let fs = 84
      for (; fs > 36; fs -= 4) {
        g.font = `700 ${fs}px "Sora Variable"`
        if (Math.max(...e.org.split(' ').map((w) => g.measureText(w).width)) <= W - pad * 2) break
      }
      wrap(g, e.org, pad, pad + bs + 120, W - pad * 2, fs * 1.1)
      tex.needsUpdate = true
      return
    }
    g.fillStyle = T.mono
    g.font = '500 18px "IBM Plex Mono"'
    g.textAlign = 'right'
    g.fillText(`04.${String(i + 1).padStart(2, '0')}`, W - pad, pad + 22)
    g.textAlign = 'left'
    g.fillStyle = T.ink
    g.font = '700 40px "Sora Variable"'
    let y = wrap(g, e.org, pad, 214, W - pad * 2, 46)
    g.font = '500 22px "Sora Variable"'
    g.fillStyle = T.ink
    y = wrap(g, e.role, pad, y + 6, W - pad * 2, 30)
    g.font = '500 17px "IBM Plex Mono"'
    g.fillStyle = T.mono
    y = wrap(g, [e.when, e.type, e.place].filter(Boolean).join(' · ').toUpperCase(), pad, y + 4, W - pad * 2, 26)
    g.fillStyle = 'rgba(17,19,23,0.1)'
    g.fillRect(pad, y + 8, W - pad * 2, 2)
    g.font = '400 23px "Sora Variable"'
    g.fillStyle = T.secondary
    y = wrap(g, e.body, pad, y + 52, W - pad * 2, 34)
    if (e.link) {
      g.font = '500 20px "IBM Plex Mono"'
      g.fillStyle = INK_HEX
      g.fillText(`${e.link.label} ↗`, pad, y + 14)
    }
    tex.needsUpdate = true
  }
  draw()
  void Promise.all(['700 40px "Sora Variable"', '500 22px "Sora Variable"', '500 18px "IBM Plex Mono"'].map((f) => document.fonts.load(f))).then(() => {
    if (!e.logo) return draw()
    const img = new Image()
    img.onload = () => draw(img)
    img.src = e.logo
  })
  return tex
}

const CARDS = experience.map((e, i) => {
  const m = expCardM(i)
  const { p, yaw, side } = frame(m / L)
  const s = i % 2 ? -1 : 1 // first card on the right wall
  const at = p.clone().addScaledVector(side, s * (isMobile ? 1.7 : 2.3)).setY(isMobile ? 2 : 2.25) // 1.25×2.4 m card stays inside the 4 m arch posts
  // facing the path, opened 25° toward the approaching camera
  const n = side.clone().multiplyScalar(-s * Math.cos(TILT)).addScaledVector(fwd(yaw), -Math.sin(TILT))
  return { e, m, at, base: Math.atan2(n.x, n.z) }
})

export function ExperienceCards() {
  const root = useRef<THREE.Group>(null!)
  const cards = useRef<THREE.Group[]>([])
  probes.cards = cards.current
  const looks = useRef<{ face: THREE.MeshBasicMaterial; line: THREE.MeshBasicMaterial; shade: THREE.MeshBasicMaterial }[]>([])
  const k = useMemo(() => CARDS.map((c) => ({ b: 0.5, a: c.base, v: 0 })), []) // b: focus blend, a/v: the turn spring
  const maps = useMemo(() => CARDS.map((_, i) => [cardTexture(i, true), cardTexture(i)]), [])
  const faces = useMemo(() => maps.map(([m]) => new THREE.MeshBasicMaterial({ map: m, alphaTest: 0.5 })), [maps])

  useFrame(({ camera }, dt) => {
    const m = camM()
    // not while STACK's panels are up: they would sit over the first card
    root.current.visible = m > M(3) - 12 && m < M(4) + 3 && useStore.getState().activeStation >= 3
    if (!root.current.visible) return
    const f = expFocus(m)
    const focus = m > M(3) - 10 && expCardM(f) - m > 4.5 ? f : -1
    CARDS.forEach((c, i) => {
      const on = i === focus
      const g = cards.current[i]
      // inside 4.5 m focus moves on and the near edge would sweep ~0.9 m past the lens as a cropped slab: the card bows out
      easing.damp(g.scale, 'x', c.m - m > 4.5 ? CARD_S : 0, 0.12, dt)
      g.scale.setScalar(g.scale.x)
      g.visible = g.scale.x > 0.01
      // Every card turns to face the camera as it approaches (from ~17 m, square on by ~6 m) and settles with a soft spring:
      // ω 6.4, ζ 0.62 gives one gentle overshoot in about half a second, no wobble after it. Inside 4.5 m the card is bowing
      // out, so it turns back to the wall where the turn cannot be seen.
      const ahead = c.m - m
      const turn = ahead > 4.5 ? Math.max(on ? 1 : 0, 1 - ss(ahead, 6, 17)) : 0
      const to = c.base + wrapPi(Math.atan2(camera.position.x - c.at.x, camera.position.z - c.at.z) - c.base) * turn
      const st = k[i], h = Math.min(dt, 1 / 30)
      st.v += (TURN_W * TURN_W * (to - st.a) - 2 * TURN_Z * TURN_W * st.v) * h
      st.a += st.v * h
      g.rotation.y = st.a
      easing.damp(k[i], 'b', on ? 1 : 0.5, 0.35, dt)
      const l = looks.current[i]
      l.face.map = maps[i][on ? 1 : 0] // only the card in focus carries body text
      // paper under a little less light off focus (≤ 0.84 keeps the white below the bloom threshold)
      l.face.color.setScalar(0.8 + 0.04 * (k[i].b - 0.5) * 2)
      // the card in focus: a peach top edge and a peach offset shadow
      l.line.opacity = (k[i].b - 0.5) * 2
      l.shade.opacity = 0.9 * l.line.opacity
    })
  })

  return (
    <group ref={root} scale={1}>
      {CARDS.map((c, i) => (
        <group key={c.e.id} ref={(el) => void (el && (cards.current[i] = el))} position={c.at} rotation-y={c.base} scale={CARD_S}>
          <mesh material={faces[i]} castShadow ref={(el) => void (el && (looks.current[i] = { ...looks.current[i], face: faces[i] }))}>
            <planeGeometry args={[CW, CH]} />
          </mesh>
          <Text font={sora} fontSize={0.92} letterSpacing={-0.02} anchorX="center" anchorY="bottom" position={[0, -CH / 2 + 0.1, 0.01]}
            onSync={(t: any) => { const [x0, , x1] = t.textRenderInfo.blockBounds; t.scale.setScalar(Math.min(1, (CW - 0.2) / (x1 - x0))) }}>
            {c.e.ghost}
            <meshBasicMaterial color={hex(VIOLET)} transparent opacity={0.07} depthWrite={false} />
          </Text>
          <mesh position={[0, CH / 2 - 0.05, 0.012]}>
            <planeGeometry args={[CW - 0.3, 0.06]} />
            <meshBasicMaterial ref={(el) => void (el && (looks.current[i] = { ...looks.current[i], line: el }))} color={hex(PEACH)} transparent opacity={0} depthWrite={false} />
          </mesh>
          <mesh position={[0.14, -0.14, -0.03]}>
            <planeGeometry args={[CW, CH]} />
            <meshBasicMaterial ref={(el) => void (el && (looks.current[i] = { ...looks.current[i], shade: el }))} color={hex(PEACH)} transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// ---------- 8.6 WORK: the empty stretch of the hall gets a subject: matte cobalt rounded cubes stacked like shipped
// products, right of the line before the wall starts (171 m), so the camera arcs past it. ----------
// matte cobalt with a little self-light, so a yellow- or orange-lit underside stays blue
const cobaltMat = new THREE.MeshStandardMaterial({ color: hex(COBALT), emissive: hex(COBALT), emissiveIntensity: 0.12, roughness: 0.85 })
const SCULPT_M = 170
const BLOCKS: [number, number, number, number][] = [ // size, x, z, yaw — stacked bottom up
  [2.2, 0, 0, 0.2], [1.7, 0.25, -0.15, -0.35], [1.3, -0.15, 0.1, 0.5], [0.95, 0.1, 0, -0.15],
]
export function WorkSculpture() {
  const g = useRef<THREE.Group>(null!)
  const { p, side, yaw } = frame(SCULPT_M / L)
  const at = p.addScaledVector(side, isMobile ? 3.6 : 6.5)
  useFrame(() => void (g.current.visible = Math.abs(camM() - SCULPT_M) < 50))
  let y = 0
  return (
    <group ref={g} position={[at.x, 0, at.z]} rotation-y={yaw}>
      {BLOCKS.map(([s, x, z, r], i) => {
        const cy = y + s / 2
        y += s
        return <RoundedBox key={i} args={[s, s, s]} radius={s * 0.16} smoothness={4} position={[x, cy, z]} rotation-y={r} material={cobaltMat} castShadow receiveShadow />
      })}
      <ContactShadows position-y={0.01} scale={5} resolution={256} far={1.5} blur={2.4} opacity={0.55} frames={1} />
    </group>
  )
}
