import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { ContactShadows, RoundedBox, Text } from '@react-three/drei'
import { easing } from 'maath'
import * as THREE from 'three'
import sora from '@fontsource/sora/files/sora-latin-800-normal.woff?url'
import plex from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff?url'
import { LINE_LENGTH_M, expCardM, expFocus, experience, stack, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { isMobile } from '../lib/device'
import { lineAt, probes, rig } from './CameraRig'
import { frame } from './Corridor'
import { COBALT, INK as INK_HEX, LIME, PAPER, PEACH, T, VIOLET, hex } from '../styles/palette'

const L = LINE_LENGTH_M
const M = (i: number) => stations[i].start * L
const camM = () => rig.t * L
const ss = THREE.MathUtils.smoothstep
const fwd = (yaw: number) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))

// ---------- 6.1 ABOUT: a geometric bust from clean primitives (capsule head, cylinder neck, rounded-box shoulders), matte cobalt
// on a Paper plinth, left of the path, turning slowly ----------
const BUST_M = M(1) + 23 // past the floor label, so the label and the bust read one after the other
// a little self-light so a yellow- or orange-lit underside stays blue
const cobaltMat = new THREE.MeshStandardMaterial({ color: hex(COBALT), emissive: hex(COBALT), emissiveIntensity: 0.12, roughness: 0.85 })
export function AboutBust() {
  const g = useRef<THREE.Group>(null!)
  const bust = useRef<THREE.Group>(null!)
  const { p, side } = frame(BUST_M / L)
  const at = p.addScaledVector(side, -2.9)
  useFrame((_, dt) => {
    const m = camM()
    g.current.visible = m > M(1) - 40 && m < M(2) + 2
    if (g.current.visible) bust.current.rotation.y += dt * 0.3
  })
  return (
    <group ref={g} position={[at.x, 0, at.z]} scale={1.15}>
      <group ref={bust} position-y={1}>
        <RoundedBox args={[1.7, 0.6, 0.8]} radius={0.26} smoothness={4} position-y={0.3} material={cobaltMat} castShadow receiveShadow />
        <mesh position-y={0.75} material={cobaltMat} castShadow receiveShadow>
          <cylinderGeometry args={[0.2, 0.24, 0.4, 32]} />
        </mesh>
        <mesh position-y={1.45} scale={[1, 1, 0.92]} material={cobaltMat} castShadow receiveShadow>
          <capsuleGeometry args={[0.4, 0.42, 12, 32]} />
        </mesh>
      </group>
      <mesh position-y={0.5} castShadow receiveShadow>
        <boxGeometry args={[1.8, 1, 1.3]} />
        <meshStandardMaterial color={PAPER} roughness={0.85} />
      </mesh>
      <ContactShadows position-y={0.01} scale={4} resolution={256} far={1.2} blur={2.4} opacity={0.55} frames={1} />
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
const HOT = new THREE.Color(hex(LIME)).multiplyScalar(0.95)
const WHITE = new THREE.Color(PAPER).multiplyScalar(0.84)
// Golden-angle spread on the screen plane plus 0–9 m of depth, then relaxed (below). 12 tags at most.
console.assert(stack.chips.every((c) => stack.tags.slice(0, 12).filter((t) => t.chips.includes(c.id)).length >= 3), 'every chip lights ≥ 3 of the 3D tags')
const TAGS = stack.tags.slice(0, 12).map((t, i, all) => {
  const a = i * 2.39996
  const r = Math.sqrt((i + 0.5) / all.length)
  const w = t.name.length * 0.6 * FS + 0.5
  return { ...t, w, x: Math.cos(a) * r * 3.6, y: Math.sin(a) * r * 1.7, z: ((i * 7) % 12) * 1.1 }
})
const HOT_Z = 2.5 // a lit tag drifts this far toward the camera
const DIM_S = 0.75, HOT_S = 1.3 // unselected tags small, the selected ones larger
// Relaxation at init: from every camera position on the path while the cloud shows (approach to p 0.36, every 2 m,
// placed exactly as the frame loop places the root), no two pills may touch, for every chip.
// Overlapping pairs are pushed apart on the screen plane along their smaller overlap, each by the same screen amount.
{
  const hots = stack.chips.map((c) => TAGS.map((t) => t.chips.includes(c.id)))
  const views: number[][] = []
  const rp = new THREE.Vector3(), rt = new THREE.Vector3(), cp = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0)
  for (let m = S0 - 12; m <= 0.36 * L; m += 2) {
    lineAt(THREE.MathUtils.clamp(m + 12, S0 + 12, S1 - 2) / L, rp, rt).setY(3.1)
    views.push(lineAt(m / L, cp).sub(rp).applyAxisAngle(Y, -Math.atan2(rt.x, rt.z)).toArray()) // camera in the root's frame
  }
  const GAP = 0.08 // m, at the pill's depth
  let moved = true
  for (let it = 0; it < 400 && moved; it++) {
    moved = false
    for (const hot of hots)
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
            if (ox <= 0 || oy <= 0) continue
            moved = true
            if (ox / wx < oy / wy) {
              const k = (Math.sign(dx) || 1) * (ox / 2 + 1e-4)
              a.x -= k * da
              b.x += k * db
            } else {
              const k = (Math.sign(dy) || 1) * (oy / 2 + 1e-4)
              a.y += k * da
              b.y -= k * db
            }
          }
  }
  console.assert(!moved, 'STACK tag relaxation did not converge')
}
const pos = new THREE.Vector3()
const tan = new THREE.Vector3()
const local = new THREE.Vector3()
const unspin = new THREE.Quaternion()
const c = new THREE.Vector3()
let n = 0
const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex(LIME)).multiplyScalar(2.2), transparent: true, depthWrite: false, toneMapped: false })

export function StackTags() {
  const root = useRef<THREE.Group>(null!)
  const items = useRef<THREE.Group[]>([])
  probes.tags = items.current
  const state = useMemo(() => TAGS.map(() => ({ o: 0.2, s: DIM_S })), [])
  const live = useRef(false)
  const geos = useMemo(() => TAGS.map((t) => [pillGeo(t.w), edgeGeo(t.w)]), [])
  const mats = useMemo(() => TAGS.map(() => ({
    fill: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false }),
    edge: new THREE.MeshBasicMaterial({ color: INK_HEX, transparent: true, depthWrite: false }),
    text: undefined as THREE.MeshBasicMaterial | undefined,
  })), [])

  const ring = useRef<THREE.Mesh>(null!)
  useFrame(({ camera, clock }, dt) => {
    const m = camM()
    const r = root.current
    // Gone before EXPERIENCE: fades out over p 0.33–0.37, then not drawn at all.
    r.visible = !isMobile && m > S0 - 45 && rig.t < 0.37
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
    const show = ss(m, S0 - 30, S0 - 12) * (1 - ss(rig.t, 0.33, 0.37)) // up out of the fog on the approach, out before EXPERIENCE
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
      k.edge.opacity = 0.1 * a * (1 - h)
      if (k.text) k.text.opacity = a
      if (hot) n++, c.add(local.set(-t.x, 0, t.z - HOT_Z))
    })
    // lime ring light on the floor under the selected cluster
    ring.current.position.set(c.x / Math.max(n, 1), -r.position.y + 0.02, c.z / Math.max(n, 1))
    ;(ring.current.material as THREE.MeshBasicMaterial).opacity = show
    c.set(0, 0, 0)
    n = 0
  })

  const over = (e: ThreeEvent<PointerEvent>, i: number) => {
    e.stopPropagation()
    if (state[i].o < 0.5 || !root.current.visible) return
    useStore.setState({ tip: { text: `used in: ${TAGS[i].usedIn.join(' · ')}`, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } })
  }
  const out = () => useStore.setState({ tip: null })

  return (
    <group ref={root}>
      {TAGS.map((t, i) => (
        <group key={t.name} ref={(el) => void (el && (items.current[i] = el))} position={[-t.x, t.y, t.z]}
          onPointerOver={(e) => over(e, i)} onPointerMove={(e) => over(e, i)} onPointerOut={out}>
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
function cardTexture(i: number) {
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
    rr(g, pad, pad, 88, 88, 18)
    g.fillStyle = INK_HEX
    g.fill()
    if (logo) g.drawImage(logo, pad + 14, pad + 14, 60, 60)
    else {
      g.fillStyle = '#ffffff'
      g.font = '500 30px "IBM Plex Mono"'
      g.textAlign = 'center'
      g.fillText(e.initials, pad + 44, pad + 55)
      g.textAlign = 'left'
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
    y = wrap(g, [e.when, e.place].filter(Boolean).join(' · ').toUpperCase(), pad, y + 4, W - pad * 2, 26)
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
  const k = useMemo(() => CARDS.map(() => ({ b: 0.5 })), [])
  const faces = useMemo(() => CARDS.map((_, i) => new THREE.MeshBasicMaterial({ map: cardTexture(i), alphaTest: 0.5 })), [])

  useFrame(({ camera }, dt) => {
    const m = camM()
    root.current.visible = m > M(3) - 12 && m < M(4) + 3 // not from STACK: the cards belong to EXPERIENCE
    if (!root.current.visible) return
    const f = expFocus(m)
    const focus = m > M(3) - 10 && expCardM(f) - m > 4.5 ? f : -1
    CARDS.forEach((c, i) => {
      const on = i === focus
      const g = cards.current[i]
      // the card in focus turns to face the camera; the rest keep their wall angle
      const target = on ? Math.atan2(camera.position.x - c.at.x, camera.position.z - c.at.z) : c.base
      easing.dampAngle(g.rotation, 'y', target, 0.45, dt)
      easing.damp(k[i], 'b', on ? 1 : 0.5, 0.35, dt)
      const l = looks.current[i]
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
          <Text font={sora} fontSize={0.92} letterSpacing={-0.02} anchorX="center" anchorY="bottom" position={[0, -CH / 2 + 0.1, 0.01]}>
            {c.e.ghost}
            <meshBasicMaterial color={hex(VIOLET)} transparent opacity={0.15} depthWrite={false} />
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
