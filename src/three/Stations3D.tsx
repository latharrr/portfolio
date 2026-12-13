import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import { easing } from 'maath'
import * as THREE from 'three'
import sora from '@fontsource/sora/files/sora-latin-800-normal.woff?url'
import plex from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff?url'
import { LINE_LENGTH_M, expCardM, expFocus, experience, stack, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { isMobile } from '../lib/device'
import { lineAt, probes, rig } from './CameraRig'
import { frame } from './Corridor'

const L = LINE_LENGTH_M
const M = (i: number) => stations[i].start * L
const camM = () => rig.t * L
const ss = THREE.MathUtils.smoothstep
const lin = (o: number) => o ** 2.2 // transparent blending is linear: this makes o read as o on screen
const fwd = (yaw: number) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))

// ---------- 6.1 ABOUT: holographic wireframe bust (placeholder), left of the path, turning slowly ----------
// Lathe profile [radius, height]: shoulders, neck, head.
const PROFILE = [[0, 0], [0.95, 0], [1.02, 0.22], [0.92, 0.48], [0.58, 0.72], [0.3, 0.84], [0.26, 1.02], [0.34, 1.16],
  [0.42, 1.36], [0.45, 1.56], [0.42, 1.76], [0.32, 1.92], [0.15, 2.02], [0, 2.04]].map(([x, y]) => new THREE.Vector2(x, y))
const BUST_M = M(1) + 23 // past the floor label, so the label and the bust read one after the other
export function AboutBust() {
  const g = useRef<THREE.Group>(null!)
  const geo = useMemo(() => new THREE.LatheGeometry(PROFILE, 28), [])
  const { p, side } = frame(BUST_M / L)
  const at = p.addScaledVector(side, -2.9)
  useFrame((_, dt) => {
    const m = camM()
    g.current.visible = m > M(1) - 40 && m < M(2) + 2
    if (g.current.visible) g.current.rotation.y += dt * 0.3
  })
  return (
    <group ref={g} position={[at.x, 1.3, at.z]} scale={0.95}>
      <mesh geometry={geo} scale={[1, 1, 0.72]}>
        <meshBasicMaterial color={stations[1].color} wireframe transparent opacity={0.45} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-1.3 / 0.95 + 0.03}>
        <ringGeometry args={[1.1, 1.14, 64]} />
        <meshBasicMaterial color={stations[1].color} transparent opacity={0.5} toneMapped={false} />
      </mesh>
    </group>
  )
}

// ---------- 6.2 STACK: tag cloud of glass pills, filtered by the chip ----------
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
const CYAN = new THREE.Color(stations[2].color)
const LINE = new THREE.Color('#ffffff')
// Golden-angle spread on the screen plane plus 0–9 m of depth: even, no overlaps to hand-tune.
const TAGS = stack.tags.slice(0, 24).map((t, i, all) => {
  const a = i * 2.39996
  const r = Math.sqrt((i + 0.5) / all.length)
  const w = t.name.length * 0.6 * FS + 0.5
  return { ...t, w, x: Math.cos(a) * r * 3.6, y: Math.sin(a) * r * 1.7, z: ((i * 7) % 12) * 1.1 }
})
const pos = new THREE.Vector3()
const tan = new THREE.Vector3()
const local = new THREE.Vector3()
const unspin = new THREE.Quaternion()

export function StackTags() {
  const root = useRef<THREE.Group>(null!)
  const items = useRef<THREE.Group[]>([])
  probes.tags = items.current
  const state = useMemo(() => TAGS.map(() => ({ o: 0.2, s: 1, z: 0 })), [])
  const geos = useMemo(() => TAGS.map((t) => [pillGeo(t.w), edgeGeo(t.w)]), [])
  const mats = useMemo(() => TAGS.map(() => ({
    fill: new THREE.MeshBasicMaterial({ color: '#0e131c', transparent: true, depthWrite: false }),
    edge: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, toneMapped: false }),
    text: undefined as THREE.MeshBasicMaterial | undefined,
  })), [])

  useFrame(({ camera, clock }, dt) => {
    const m = camM()
    const r = root.current
    r.visible = !isMobile && m > S0 - 45 && m < S1 + 2
    if (!r.visible) return
    // The cloud waits ahead of the STACK line, travels 12 m ahead of the camera through the station, then is left behind.
    // Nested: the root rides the line (one shared slow float); each tag only damps its own local offset.
    lineAt(THREE.MathUtils.clamp(m + 12, S0 + 12, S1 - 2) / L, r.position, tan)
    r.position.y = 3.1 + Math.sin(clock.elapsedTime * 0.5) * 0.06
    r.rotation.y = Math.atan2(tan.x, tan.z)
    r.updateMatrixWorld()
    unspin.copy(r.quaternion).invert().multiply(camera.quaternion) // billboard: face the camera from inside the root
    const show = ss(m, S0 - 30, S0 - 12) // fades up out of the fog on the approach
    const chip = stack.chips[useStore.getState().chip].id
    TAGS.forEach((t, i) => {
      const hot = t.chips.includes(chip)
      const st = state[i]
      easing.damp(st, 'o', hot ? 1 : 0.2, 0.3, dt)
      easing.damp(st, 's', hot ? 1.15 : 1, 0.3, dt)
      const g = items.current[i]
      // local +x is the line's left, so the old side offset is −x; matches drift 2.5 m toward the camera
      easing.damp3(g.position, local.set(-t.x, t.y, t.z + (hot ? -2.5 : 0)), 0.5, dt)
      g.quaternion.copy(unspin)
      g.scale.setScalar(st.s)
      const o = show * st.o * ss(g.getWorldPosition(pos).distanceTo(camera.position), 1.5, 4) // fade out instead of clipping through the lens
      const k = mats[i]
      k.fill.opacity = lin(0.7 * o)
      k.edge.color.copy(LINE).lerp(CYAN, (st.o - 0.2) / 0.8)
      k.edge.opacity = lin(Math.max(0.25, st.o) * o)
      if (k.text) k.text.opacity = lin(o)
    })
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
          <mesh geometry={geos[i][0]} material={mats[i].fill} />
          <mesh geometry={geos[i][1]} material={mats[i].edge} position-z={0.005} />
          <Text font={plex} fontSize={FS} anchorX="center" anchorY="middle" color="#e8e8e8" position-z={0.01}>
            {t.name}
            <meshBasicMaterial ref={(el) => void (el && (mats[i].text = el))} transparent depthWrite={false} toneMapped={false} />
          </Text>
        </group>
      ))}
    </group>
  )
}

// ---------- 6.3 EXPERIENCE: tall glass cards on alternating walls ----------
export const CW = 2.4
export const CH = 3.4
const PX = 250 // canvas px per metre
const VIOLET = stations[3].color
const TILT = THREE.MathUtils.degToRad(25)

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

// Card face drawn to a canvas: glass fill, logo slot (initials until a logo file exists), org, role, dates, body, link.
function cardTexture(i: number) {
  const e = experience[i]
  const c = document.createElement('canvas')
  c.width = CW * PX
  c.height = CH * PX
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  const pad = 44
  const draw = (logo?: HTMLImageElement) => {
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    rr(g, 2, 2, c.width - 4, c.height - 4, 34)
    g.fillStyle = 'rgba(14,16,26,0.72)'
    g.fill()
    g.strokeStyle = 'rgba(255,255,255,0.18)'
    g.lineWidth = 2
    g.stroke()
    rr(g, pad, pad, 88, 88, 18)
    g.fillStyle = 'rgba(255,255,255,0.06)'
    g.fill()
    g.strokeStyle = VIOLET
    g.stroke()
    if (logo) g.drawImage(logo, pad + 14, pad + 14, 60, 60)
    else {
      g.fillStyle = '#e8e8e8'
      g.font = '500 30px "IBM Plex Mono"'
      g.textAlign = 'center'
      g.fillText(e.initials, pad + 44, pad + 55)
      g.textAlign = 'left'
    }
    g.fillStyle = 'rgba(232,232,232,0.55)'
    g.font = '500 18px "IBM Plex Mono"'
    g.textAlign = 'right'
    g.fillText(`04.${String(i + 1).padStart(2, '0')}`, c.width - pad, pad + 22)
    g.textAlign = 'left'
    g.fillStyle = '#e8e8e8'
    g.font = '700 40px "Sora Variable"'
    let y = wrap(g, e.org, pad, 214, c.width - pad * 2, 46)
    g.font = '500 22px "Inter"'
    g.fillStyle = 'rgba(232,232,232,0.85)'
    y = wrap(g, e.role, pad, y + 6, c.width - pad * 2, 30)
    g.font = '500 17px "IBM Plex Mono"'
    g.fillStyle = 'rgba(232,232,232,0.55)'
    y = wrap(g, [e.when, e.place].filter(Boolean).join(' · ').toUpperCase(), pad, y + 4, c.width - pad * 2, 26)
    g.fillStyle = 'rgba(255,255,255,0.14)'
    g.fillRect(pad, y + 8, c.width - pad * 2, 2)
    g.font = '500 23px "Inter"'
    g.fillStyle = 'rgba(232,232,232,0.82)'
    y = wrap(g, e.body, pad, y + 52, c.width - pad * 2, 34)
    if (e.link) {
      g.font = '500 20px "IBM Plex Mono"'
      g.fillStyle = VIOLET
      g.fillText(`${e.link.label} ↗`, pad, y + 14)
    }
    tex.needsUpdate = true
  }
  draw()
  void Promise.all(['700 40px "Sora Variable"', '500 22px "Inter"', '500 18px "IBM Plex Mono"'].map((f) => document.fonts.load(f))).then(() => {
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
  const at = p.clone().addScaledVector(side, s * (isMobile ? 1.7 : 2.7)).setY(2)
  // facing the path, opened 25° toward the approaching camera
  const n = side.clone().multiplyScalar(-s * Math.cos(TILT)).addScaledVector(fwd(yaw), -Math.sin(TILT))
  return { e, m, at, base: Math.atan2(n.x, n.z) }
})

export function ExperienceCards() {
  const root = useRef<THREE.Group>(null!)
  const cards = useRef<THREE.Group[]>([])
  probes.cards = cards.current
  const looks = useRef<{ face: THREE.MeshBasicMaterial; ghost?: THREE.MeshBasicMaterial; sweep: THREE.Mesh }[]>([])
  const k = useMemo(() => CARDS.map(() => ({ b: 0.5 })), [])
  const faces = useMemo(() => CARDS.map((_, i) => new THREE.MeshBasicMaterial({ map: cardTexture(i), transparent: true, toneMapped: false })), [])

  useFrame(({ camera, clock }, dt) => {
    const m = camM()
    root.current.visible = m > M(3) - 40 && m < M(4) + 3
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
      // ≤ 0.55 keeps the text under the bloom threshold (0.6): readable, no halo
      l.face.color.setScalar(0.55 * k[i].b)
      if (l.ghost) l.ghost.opacity = lin(0.06 + 0.16 * (k[i].b - 0.5) * 2)
      // light sweep across the top edge of the card in focus
      l.sweep.position.x = -CW / 2 + 0.35 + ((clock.elapsedTime * 0.45 + i * 0.3) % 1) * (CW - 0.7)
      ;(l.sweep.material as THREE.MeshBasicMaterial).opacity = (k[i].b - 0.5) * 2
    })
  })

  return (
    <group ref={root} scale={1}>
      {CARDS.map((c, i) => (
        <group key={c.e.id} ref={(el) => void (el && (cards.current[i] = el))} position={c.at} rotation-y={c.base} scale={isMobile ? 0.75 : 1}>
          <mesh material={faces[i]} ref={(el) => void (el && (looks.current[i] = { ...looks.current[i], face: faces[i] }))}>
            <planeGeometry args={[CW, CH]} />
          </mesh>
          <Text font={sora} fontSize={0.92} letterSpacing={-0.02} anchorX="center" anchorY="bottom" color={VIOLET} position={[0, -CH / 2 + 0.1, 0.01]}>
            {c.e.ghost}
            <meshBasicMaterial ref={(el) => void (el && (looks.current[i] = { ...looks.current[i], ghost: el }))} transparent depthWrite={false} toneMapped={false} />
          </Text>
          <mesh position={[0, CH / 2 - 0.035, 0.012]} ref={(el) => void (el && (looks.current[i] = { ...looks.current[i], sweep: el }))}>
            <planeGeometry args={[0.7, 0.025]} />
            <meshBasicMaterial color={new THREE.Color(VIOLET).multiplyScalar(2)} transparent opacity={0} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
