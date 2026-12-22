import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { shallow } from 'zustand/shallow'
import { Text } from '@react-three/drei'
import { easing } from 'maath'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import archivo from '@fontsource/archivo/files/archivo-latin-600-normal.woff?url'
import { LINE_LENGTH_M, expCardM, expFocus, experience, stack, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { isMobile } from '../lib/device'
import { lineAt, poseAt, probes, rig } from './CameraRig'
import { slabs, type Slab } from './Play'
import { frame } from './Corridor'
import { INK, PAPER, ROOMS, T, lin } from '../styles/palette'

const L = LINE_LENGTH_M
const M = (i: number) => stations[i].start * L
const camM = () => rig.t * L
const ss = THREE.MathUtils.smoothstep
const fwd = (yaw: number) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))

// ---------- STACK: a cloud of card shipping tags, filtered by the chip: the picked ones come forward white, the rest sink into the wall colour ----------
const FS = 0.24 // font size, m (Archivo 600: about 0.52 em a letter)
const PILL_H = 0.56
const EYE = 0.2 // the eyelet, in from the cut end
// a shipping tag: two corners cut at the string end, a punched eyelet
function tagGeo(w: number) {
  const [x, y, cut] = [w / 2, PILL_H / 2, 0.15]
  const s = new THREE.Shape().moveTo(-x + cut, -y).lineTo(x, -y).lineTo(x, y).lineTo(-x + cut, y).lineTo(-x, y - cut).lineTo(-x, -y + cut)
  s.holes.push(new THREE.Path().absarc(-x + EYE, 0, 0.045, 0, Math.PI * 2, true))
  return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 12 })
}
const eyeGeo = new THREE.RingGeometry(0.045, 0.085, 24)
const S0 = M(2)
const S1 = M(3)
const CARD = new THREE.Color(PAPER), WALL = new THREE.Color().setRGB(...lin([0.72, 0.13, 78])) // a shade under STACK's marigold (ROOMS[2])
// Golden-angle spread on the screen plane plus 0–9 m of depth, then relaxed (below). 12 tags at most.
console.assert(stack.chips.every((c) => stack.tags.slice(0, 12).filter((t) => t.chips.includes(c.id)).length >= 3), 'every chip lights ≥ 3 of the 3D tags')
const TAGS = stack.tags.slice(0, 12).map((t, i, all) => {
  const a = i * 2.39996
  const r = Math.sqrt((i + 0.5) / all.length)
  const w = t.name.length * 0.54 * FS + 0.62
  return { ...t, w, x: Math.cos(a) * r * 3.6, y: Math.sin(a) * r * 1.7, z: ((i * 7) % 12) * 1.1 }
})
const HOT_Z = 2.5 // a lit tag drifts this far toward the camera
const DIM_S = 0.7, HOT_S = 1 // unselected tags small, the selected ones larger
// Relaxation: from every camera position on the path through the station (to 5 m before EXPERIENCE, every 2 m, placed exactly as the
// frame loop places the root), no two pills, lit or dim, may touch, for every chip. Overlapping pairs are pushed apart on the
// screen plane along their smaller overlap, each by the same screen amount. Every pill also stays inside the arch profile
// (4 m half-width, 6 m tall, rounded top corners) and, seen from the STACK landing camera, clear of the open panels' rects.
const BX = 3.6, TOP = 5.4, BOT = 2 // BOT: over the companion's head. m: inside the arch (4 m half-width, 6 m tall, 0.8 m corner radius) with margin
const Y0 = BOT - 3.1 + (PILL_H * HOT_S) / 2, Y1 = TOP - 3.1 - (PILL_H * HOT_S) / 2 // local y range (root at 3.1 m)
const hx = (t: { w: number }) => BX - (t.w * HOT_S) / 2 // local |x| limit
const inY = (y: number) => y >= Y0 && y <= Y1
const hots = stack.chips.map((c) => TAGS.map((t) => t.chips.includes(c.id)))
const Y = new THREE.Vector3(0, 1, 0)
const views: number[][] = []
{
  const rp = new THREE.Vector3(), rt = new THREE.Vector3(), cp = new THREE.Vector3()
  for (let m = S0 - 4; m <= S1 - 5; m += 2) {
    lineAt(THREE.MathUtils.clamp(m + 12, S0 + 12, S1 + 7) / L, rp, rt).setY(3.1)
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
const pos = new THREE.Vector3()
const tan = new THREE.Vector3()
const local = new THREE.Vector3()
const unspin = new THREE.Quaternion()

export function StackTags() {
  const root = useRef<THREE.Group>(null!)
  const items = useRef<THREE.Group[]>([])
  probes.tags = items.current
  const state = useMemo(() => TAGS.map(() => ({ o: 0.2, s: DIM_S })), [])
  const live = useRef(false)
  const geos = useMemo(() => TAGS.map((t) => tagGeo(t.w)), [])
  const mats = useMemo(() => TAGS.map(() => ({
    fill: new THREE.MeshBasicMaterial({ transparent: true, fog: false }),
    eye: new THREE.MeshBasicMaterial({ color: T.signal, transparent: true, depthWrite: false }),
    text: undefined as THREE.MeshBasicMaterial | undefined,
  })), [])

  // a thrown crab knocks a tag back; its own damping brings it home (Play.tsx)
  useEffect(() => {
    const mine: Slab[] = TAGS.map((t, i) => ({ o: items.current[i], w: t.w, h: PILL_H, on: () => root.current.visible, hit: (speed, side) => void (items.current[i].position.z -= side * Math.min(speed, 8) * 0.14) }))
    mine.forEach((c) => slabs.add(c))
    return () => mine.forEach((c) => slabs.delete(c))
  }, [])

  const { width, height } = useThree((s) => s.size)
  // relaxed once the page is there, against the real panel rects for this viewport (fixed-position panels lay out even while hidden)
  useEffect(() => relax([...document.querySelectorAll('#stack .panel')].map((p) => p.getBoundingClientRect()), width, height), [width, height])
  useFrame(({ camera, clock }, dt) => {
    const m = camM()
    const r = root.current
    // Gone before EXPERIENCE: fades out over the last 6 m, so WEB & 3D still has its tags, then not drawn at all.
    r.visible = width > height && m > S0 - 45 && m < S1 - 1 // portrait: no room beside the panels (CSS shows the DOM tag row)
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
    lineAt(THREE.MathUtils.clamp(m + 12, S0 + 12, S1 + 7) / L, r.position, tan)
    r.position.y = 3.1 + Math.sin(clock.elapsedTime * 0.5) * 0.06
    r.rotation.y = Math.atan2(tan.x, tan.z)
    r.updateMatrixWorld()
    unspin.copy(r.quaternion).invert().multiply(camera.quaternion) // billboard: face the camera from inside the root
    const show = ss(m, S0 - 30, S0 - 12) * (1 - ss(m, S1 - 6, S1 - 1)) // up out of the fog on the approach, out before EXPERIENCE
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
      const a = show * ss(pos.distanceTo(camera.position), 3, 5)
      k.fill.color.copy(WALL).lerp(CARD, h)
      k.fill.opacity = a
      k.eye.opacity = a * h
      if (k.text) k.text.opacity = a * (0.55 + 0.45 * h)
    })
  })

  const over = (e: ThreeEvent<MouseEvent>, i: number) => {
    if (state[i].o < 0.5 || !root.current.visible) return // a dim tag lets the pointer through to a lit one behind
    e.stopPropagation()
    useStore.setState({ tip: { text: `Used in ${TAGS[i].usedIn.join(', ')}`, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY }, cursor: '' })
  }
  const out = () => useStore.setState({ tip: null, cursor: '' })

  return (
    <group ref={root}>
      {TAGS.map((t, i) => (
        <group key={t.name} ref={(el) => void (el && (items.current[i] = el))} position={[-t.x, t.y, t.z]}
          onPointerOver={(e) => over(e, i)} onPointerMove={(e) => over(e, i)} onPointerOut={out} onClick={(e) => over(e, i)}>
          <mesh geometry={geos[i]} material={mats[i].fill} castShadow />
          <mesh geometry={eyeGeo} material={mats[i].eye} position={[-t.w / 2 + EYE, 0, 0.016]} />
          <Text font={archivo} fontSize={FS} anchorX="center" anchorY="middle" position={[0.12, 0, 0.018]}>
            {t.name}
            <meshBasicMaterial ref={(el) => void (el && (mats[i].text = el))} color={INK} transparent depthWrite={false} />
          </Text>
        </group>
      ))}
    </group>
  )
}

// ---------- EXPERIENCE: standing slabs, printed on the face, their edges painted ----------
export const CW = 2.4
export const CH = 2.9
const PX = 250 // canvas px per metre
const TILT = THREE.MathUtils.degToRad(25)
// 1.25× on desktop: at the 6 m landing the card fills ~35% of the width and its 23 px body text reads ≥ 13 px
const CARD_S = 1.25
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
// The printed face. Name first and big; the slab in focus adds role, dates and the story.
const FONT = '"Archivo Variable"'
function cardTexture(i: number, compact = false) {
  const e = experience[i]
  const c = document.createElement('canvas')
  const W = CW * PX, H = CH * PX, pad = 40, inner = W - pad * 2
  c.width = W * 2 // drawn at 2×: body text stays sharp at reading distance
  c.height = H * 2
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  const draw = () => {
    const g = c.getContext('2d')!
    g.setTransform(2, 0, 0, 2, 0, 0)
    g.fillStyle = PAPER
    g.fillRect(0, 0, W, H)
    g.fillStyle = T.ink
    g.textBaseline = 'alphabetic'
    // the largest size at which the longest word fits, narrow and heavy
    let fs = compact ? 120 : 92
    for (; fs > 40; fs -= 2) {
      g.font = `800 ${fs}px ${FONT}`
      if (Math.max(...e.org.split(' ').map((w) => g.measureText(w).width)) <= inner) break
    }
    let y = wrap(g, e.org, pad, pad + fs * 0.74, inner, fs * 0.92)
    if (compact) return void (tex.needsUpdate = true)
    g.fillRect(pad, y - fs * 0.92 + 34, inner, 3)
    y += 82 - fs * 0.92
    g.font = `650 27px ${FONT}`
    y = wrap(g, e.role, pad, y, inner, 33)
    g.font = `450 23px ${FONT}`
    g.fillStyle = T.secondary
    y = wrap(g, [e.when, e.type, e.place].filter(Boolean).join(', '), pad, y + 2, inner, 30)
    g.font = `450 27px ${FONT}`
    g.fillStyle = T.ink
    y = wrap(g, e.body, pad, y + 30, inner, 38)
    if (e.link) {
      g.font = `650 25px ${FONT}`
      g.fillStyle = T.signal
      g.fillText(e.link.label, pad, y + 18)
    }
    tex.needsUpdate = true
  }
  draw()
  void Promise.all(['450 23px', '650 27px', '800 92px'].map((f) => document.fonts.load(`${f} ${FONT}`))).then(draw)
  return tex
}
const DEPTH = 0.09
const slabGeo = new RoundedBoxGeometry(CW + 0.02, CH + 0.02, DEPTH, 3, 0.02).translate(0, 0, -DEPTH / 2 - 0.004)
const slabMat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...lin(ROOMS[3].room)), roughness: 0.8 })

const CARDS = experience.map((e, i) => {
  const m = expCardM(i)
  const { p, yaw, side } = frame(m / L)
  const s = i % 2 ? -1 : 1 // first card on the right wall
  const at = p.clone().addScaledVector(side, s * 2.3).setY(1.92) // 1.25×2.4 m card stays inside the 4 m arch posts
  // facing the path, opened 25° toward the approaching camera
  const n = side.clone().multiplyScalar(-s * Math.cos(TILT)).addScaledVector(fwd(yaw), -Math.sin(TILT))
  return { e, m, at, base: Math.atan2(n.x, n.z) }
})

export function ExperienceCards() {
  const root = useRef<THREE.Group>(null!)
  const cards = useRef<THREE.Group[]>([])
  probes.cards = cards.current
  const k = useMemo(() => CARDS.map((c) => ({ a: c.base, v: 0 })), []) // the turn spring: angle, velocity
  useEffect(() => {
    const mine: Slab[] = CARDS.map((_, i) => ({ o: cards.current[i], w: CW, h: CH, on: () => root.current.visible && cards.current[i].visible, hit: (speed, side) => void (k[i].v += (i % 2 ? 1 : -1) * side * Math.min(speed, 9) * 0.35) }))
    mine.forEach((c) => slabs.add(c))
    return () => mine.forEach((c) => slabs.delete(c))
  }, [k])
  const maps = useMemo(() => CARDS.map((_, i) => [cardTexture(i, true), cardTexture(i)]), [])
  const faces = useMemo(() => maps.map(([m]) => new THREE.MeshBasicMaterial({ map: m, color: new THREE.Color().setScalar(0.84) })), [maps])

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
      faces[i].map = maps[i][on ? 1 : 0] // only the slab in focus carries body text
    })
  })

  return (
    <group ref={root}>
      {CARDS.map((c, i) => (
        <group key={c.e.id} ref={(el) => void (el && (cards.current[i] = el))} position={c.at} rotation-y={c.base} scale={CARD_S}>
          <mesh geometry={slabGeo} material={slabMat} castShadow receiveShadow />
          <mesh material={faces[i]}>
            <planeGeometry args={[CW, CH]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
