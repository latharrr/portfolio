import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Text, useTexture } from '@react-three/drei'
import { easing } from 'maath'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import gsap from 'gsap'
import * as THREE from 'three'
import sora from '@fontsource/sora/files/sora-latin-800-normal.woff?url'
import { LINE_LENGTH_M, WORK_LAND, stations } from '../data/content'
import { WORK_PITCH, catLine, complete, media } from '../data/projects'
import { lenis, toS, walk } from '../lib/lenis'
import { openCase } from '../lib/route'
import { useStore } from '../store/useStore'
import { hud } from '../ui/hud'
import { dive, lineAt, poseAt, rig } from './CameraRig'
import { COBALT, INK, PAPER, SUN, hex } from '../styles/palette'

// WORK hall: a curated show. Each complete project stands alone on a large Ink easel, alternating right and left of the
// walk, one hero per frame: easel k is placed where the settled camera at its hero metre (landing + k × WORK_PITCH) frames
// it in its side third. A pool of light on the floor and the project name in Ink type in front of each. Nothing between.
const TW = 3.84 // poster, m (1.6× the first cut, so the hero easel fills ~45% of the frame)
const TH = 2.4
const MAT = 0.06 // white mount
const FR = 0.04 // Ink frame edge
const LEAN = THREE.MathUtils.degToRad(18) // the poster leans back on its easel, square to the 20°-pitched hall camera
const FOOT = 0.85 // poster bottom edge above the floor
const PC = new THREE.Vector3(0, FOOT + (TH / 2) * Math.cos(LEAN), -(TH / 2) * Math.sin(LEAN)) // poster centre, easel space
const Y = 0.02 // the yellow gallery floor over the hall floor
const L = LINE_LENGTH_M
const LAND_M = WORK_LAND * L
const IN = [stations[4].start + 0.005, stations[5].start + 0.01]
const NAME_Z = 1.0 // the floor name's centre, in front of the easel
const NAME_W = 3.6 // m, longest floor name: no wider than the poster
const nameSize = (name: string) => Math.min(0.8, NAME_W / (name.length * 0.6)) // Sora 800 ≈ 0.6 em a glyph

// Slot k: easel base (floor) and yaw. Searched against the settled camera at the hero metre (16:9, fov 50): the poster
// on the right (even k) or left, as wide as ~45% of the frame, a touch below the horizon, its corners and floor name all
// in frame, inside the hall. The easel turns to face that camera. Solved at 16:10 (the narrowest common desktop frame).
// A whole 3.84 m poster 3.5 m off the walk tops out near a third of the frame, so the search lets it come in to 2.6 m
// (its ledge still 0.5 m clear of the runner) and takes the widest framing.
type Slot = { pos: THREE.Vector3; yaw: number; m: number; w?: number; s?: number }
const SLOTS: Slot[] = complete.map((_, k) => {
  const m = LAND_M + k * WORK_PITCH, side = k % 2 ? -1 : 1
  const cam = poseAt(m / L, new THREE.PerspectiveCamera(50, 16 / 10, 0.1, 200))
  cam.updateMatrixWorld()
  const fwd = cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize()
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x)
  const e = new THREE.Object3D(), v = new THREE.Vector3()
  let best: Slot = { pos: new THREE.Vector3(), yaw: 0, m }, err = Infinity
  for (let d = 3; d <= 14; d += 0.1)
    for (let s = 2.6; s <= 4.5; s += 0.1) {
      e.position.copy(cam.position).setY(0).addScaledVector(fwd, d).addScaledVector(right, side * s)
      if (Math.abs(e.position.x) > 8.5) continue // the hall walls stand at ±11 m
      e.rotation.set(0, Math.atan2(cam.position.x - e.position.x, cam.position.z - e.position.z), 0)
      e.updateMatrixWorld()
      const c = v.copy(PC).applyMatrix4(e.matrixWorld).project(cam)
      const [cx, cy] = [c.x, c.y]
      let fits = true, x0 = 1, x1 = -1
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const q = v.set((x * TW) / 2, 0, 0).add(PC).add(new THREE.Vector3(0, (y * TH) / 2 * Math.cos(LEAN), -(y * TH) / 2 * Math.sin(LEAN))).applyMatrix4(e.matrixWorld).project(cam)
        fits &&= Math.abs(q.x) < 0.92 && Math.abs(q.y) < 0.8
        ;(x0 = Math.min(x0, q.x)), (x1 = Math.max(x1, q.x))
      }
      for (const x of [-NAME_W / 2, NAME_W / 2]) { // the floor name's ends, too
        const q = v.set(x, 0, NAME_Z + 0.45).applyMatrix4(e.matrixWorld).project(cam)
        fits &&= Math.abs(q.x) < 0.92 && q.y > -0.78
      }
      const er = 4 * Math.abs((x1 - x0) / 2 - 0.45) + 0.1 * Math.abs(s - 3.5) + 0.5 * Math.abs(cy + 0.05) + (side * cx < 0.1 ? 10 : 0) + (fits ? 0 : 10)
      if (er < err) (err = er), (best = { pos: e.position.clone(), yaw: e.rotation.y, m, w: (x1 - x0) / 2, s })
    }
  console.assert(err < 10, `WORK easel ${k} cannot be framed at its hero metre`)
  if (import.meta.env.DEV) console.info(`[work] easel ${k}: ${Math.round(100 * best.w!)}% of the frame wide, ${best.s!.toFixed(1)} m off the walk`)
  return best
})

// Clip-safe: walking past, an easel would slide off a bottom corner under the ticker. Each frame its lowest in-frame
// point (a grid over poster, ledge, legs and floor name) is projected; the whole exhibit fades out over the ~70 px above
// the bottom 80 px band, so nothing of it is ever drawn there.
const G = [0, 0.25, 0.5, 0.75, 1]
const EDGE = G.flatMap((u) => [
  ...G.map((v) => new THREE.Vector3((u - 0.5) * TW, FOOT + v * TH * Math.cos(LEAN), -v * TH * Math.sin(LEAN))), // poster
  new THREE.Vector3((u - 0.5) * (TW + 0.4), FOOT - 0.1, 0.12), // ledge
  ...[-1, 1].map((x) => new THREE.Vector3(x * (TW / 2 - 0.3), u * FOOT, -0.06 - u * FOOT * Math.tan(LEAN))), // legs, floor to ledge
  ...[-0.45, 0.45].map((z) => new THREE.Vector3((u - 0.5) * NAME_W, 0, NAME_Z + z)), // floor name
])

type Tile = { j: number; k: number; pos: THREE.Vector3; yaw: number }
const tiles: Tile[] = complete.map((_, j) => ({ j, k: j, pos: SLOTS[j].pos.clone(), yaw: SLOTS[j].yaw }))
// filter re-pack: matches take the first slots along the path (in project order), the rest queue behind them
function repack(f: string) {
  ;[...tiles.filter((t) => matches(t.j, f)), ...tiles.filter((t) => !matches(t.j, f))].forEach((t, k) => (t.k = k))
}
function matches(j: number, f: string) { return f === 'ALL' || (complete[j].cats as string[]).includes(f) }

// the yellow gallery floor and its faint grid, from the hall's start to under the CONTACT approach
const [M0, M1] = [164, 245]
const z0 = lineAt(M0 / L, new THREE.Vector3()).z
const z1 = lineAt(M1 / L, new THREE.Vector3()).z
const floorGeo = new THREE.PlaneGeometry(20, z0 - z1).rotateX(-Math.PI / 2).translate(0, Y, (z0 + z1) / 2)
const CELL = 3
const gridMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uCam: { value: new THREE.Vector3() } },
  vertexShader: /* glsl */ `
    varying vec3 vWorld;
    void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uCam; varying vec3 vWorld;
    void main() {
      vec2 q = vWorld.xz / ${CELL.toFixed(1)};
      vec2 g = abs(fract(q - 0.5) - 0.5) / fwidth(q);
      float line = 1.0 - min(min(g.x, g.y), 1.0);
      float fade = 1.0 - smoothstep(4.0, 34.0, distance(vWorld, uCam));
      gl_FragColor = vec4(vec3(0.0), line * fade * 0.06);
    }`,
})

// Light pool: a soft Paper glow on the floor round each easel's front, as if a spot hung over it. The fall-off is grey on
// black for alphaMap (it reads green), since a transparent canvas gradient premultiplies to a hard edge.
const poolTex = (() => {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 })
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  r.addColorStop(0, '#fff'), r.addColorStop(0.6, '#e0e0e0'), r.addColorStop(0.85, '#606060'), r.addColorStop(1, '#000')
  g.fillStyle = r
  g.fillRect(0, 0, 256, 256)
  return new THREE.CanvasTexture(c)
})()
const poolGeo = new THREE.PlaneGeometry(9.6, 8).rotateX(-Math.PI / 2)

// Easel (Ink), in easel space (+z faces the camera): a ledge under the poster, two legs leaning back with it, a back strut.
const easelGeo = (() => {
  const up = new THREE.Vector3(0, Math.cos(LEAN), -Math.sin(LEAN))
  const leg = (x: number) => {
    const len = (FOOT + TH + 0.45) / Math.cos(LEAN)
    const mid = up.clone().multiplyScalar(len / 2).add(new THREE.Vector3(x, 0, -0.06))
    return new THREE.CylinderGeometry(0.04, 0.045, len, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up)).translate(mid.x, mid.y, mid.z)
  }
  const top = up.clone().multiplyScalar((FOOT + TH * 0.8) / Math.cos(LEAN)).add(new THREE.Vector3(0, 0, -0.1))
  const foot = new THREE.Vector3(0, 0, top.z - 1.2)
  const strut = new THREE.CylinderGeometry(0.035, 0.035, top.distanceTo(foot), 8)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(foot).normalize()))
    .translate(...top.clone().add(foot).multiplyScalar(0.5).toArray())
  const ledge = new THREE.BoxGeometry(TW + 0.4, 0.1, 0.2).translate(0, FOOT - 0.05, 0.02)
  return mergeGeometries([ledge, leg(-TW / 2 + 0.3), leg(TW / 2 - 0.3), strut])
})()
const easelMat = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.55 })
const mountMat = new THREE.MeshStandardMaterial({ color: PAPER, roughness: 0.85 })
const frameMat = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.6 })
const posterGeo = new THREE.PlaneGeometry(TW, TH)
// mount + Ink frame behind a poster plane (plane space: XY, +z out of the print)
const backing = () => {
  const mount = new THREE.Mesh(new THREE.BoxGeometry(TW + 2 * MAT, TH + 2 * MAT, 0.03).translate(0, 0, -0.016), mountMat)
  mount.castShadow = true
  mount.add(new THREE.Mesh(new THREE.BoxGeometry(TW + 2 * (MAT + FR), TH + 2 * (MAT + FR), 0.03).translate(0, 0, -0.024), frameMat))
  mount.traverse((o) => (o.raycast = () => {}))
  return mount
}

// Hover/FLIP tile: the print (or its playing video) in its mount, lifted off the easel; its cobalt shadow grows with the lift.
const overlayMat = new THREE.MeshBasicMaterial({ map: null })
const shadeMat = new THREE.MeshBasicMaterial({ color: hex(COBALT), transparent: true, opacity: 0, depthWrite: false })

type Vid = { el: HTMLVideoElement; tex: THREE.VideoTexture }
const vids = new Map<string, Vid>()
let aniso = 1 // the GPU's max, set by Wall before any video is made
function vid(slug: string) {
  let x = vids.get(slug)
  if (!x) {
    const el = Object.assign(document.createElement('video'), { src: media(slug, 'loop.mp4'), muted: true, loop: true, playsInline: true, preload: 'auto' })
    const tex = new THREE.VideoTexture(el)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = aniso
    vids.set(slug, (x = { el, tex }))
  }
  return x
}

const ptr = { x: 0, y: 0, free: false }
const ndc = new THREE.Vector2()
const ray = new THREE.Raycaster()

export function Wall() {
  const posters = useTexture(complete.map((p) => media(p.slug, 'poster.avif')))
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  aniso = useThree((s) => s.gl).capabilities.getMaxAnisotropy()
  const groups = useRef<THREE.Group[]>([])
  const names = useRef<THREE.MeshBasicMaterial[]>([])
  const pools = useRef<THREE.MeshBasicMaterial[]>([])
  const poolMeshes = useRef<THREE.Mesh[]>([])
  const easelMats = useMemo(() => complete.map(() => Object.assign(easelMat.clone(), { transparent: true })), [])
  // one poster plane per project, inside its easel group: centred on PC, leaning back LEAN
  const meshes = useMemo(
    () => complete.map((_, j) => {
      posters[j].colorSpace = THREE.SRGBColorSpace
      posters[j].anisotropy = aniso
      const m = new THREE.Mesh(posterGeo, new THREE.MeshBasicMaterial({ map: posters[j], color: new THREE.Color().setScalar(0.84), transparent: true }))
      m.position.copy(PC).add(new THREE.Vector3(0, 0, 0.012))
      m.rotation.x = -LEAN
      m.add(backing())
      m.userData.j = j
      return m
    }),
    [posters],
  )
  const overlay = useMemo(() => {
    const m = new THREE.Mesh(posterGeo, overlayMat)
    const mount = backing()
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(TW + 2 * (MAT + FR), TH + 2 * (MAT + FR)), shadeMat)
    shade.name = 'shade'
    mount.add(shade)
    m.add(mount)
    m.visible = false
    m.renderOrder = 10
    return m
  }, [])
  const s = useMemo(() => ({ k: complete.map(() => 1), hov: null as Tile | null, h: 0, acc: 1, from: null as Tile | null, hit: null as Tile | null }), [])

  const pick = (x: number, y: number) => {
    ray.setFromCamera(ndc.set(x, y), camera)
    const f = useStore.getState().workFilter
    const hit = ray.intersectObjects(meshes, false).find((h) => matches(h.object.userData.j, f))
    return hit ? tiles[hit.object.userData.j] : null
  }
  const mapFor = (t: Tile) => {
    const x = vids.get(complete[t.j].slug)
    return x && !x.el.paused && x.el.readyState >= 2 ? x.tex : posters[t.j]
  }

  useEffect(() => {
    const move = (e: PointerEvent) => {
      ptr.x = (e.clientX / innerWidth) * 2 - 1
      ptr.y = -(e.clientY / innerHeight) * 2 + 1
      const t = e.target as Element
      ptr.free = t === document.documentElement || t === document.body || t.tagName === 'MAIN' || !!t.closest?.('.stage')
    }
    const click = (e: MouseEvent) => {
      const st = useStore.getState()
      if (!ptr.free || st.caseSlug || rig.t < IN[0] || rig.t > IN[1]) return
      const t = pick((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1)
      if (!t) return
      s.from = s.hov = t
      s.hit = null
      s.h = 1
      useStore.setState({ cursor: '' })
      overlayMat.map = mapFor(t)
      overlayMat.needsUpdate = true
      // dive: the camera flies square onto the lifted print, close enough that it covers the viewport
      const pm = meshes[t.j]
      MT.copy(pm.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.156))
      MT.decompose(dive.pos, dive.quat, P)
      const d = (0.98 * Math.min(TH, TW / camera.aspect)) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
      dive.pos.add(P.set(0, 0, d).applyQuaternion(dive.quat))
      gsap.to(dive, { v: 1, duration: 1, ease: 'power2.inOut', overwrite: true })
      openCase(complete[t.j].slug, true)
    }
    if (location.search.includes('debug')) Object.assign(window, { __wall: { playing: () => [...vids.values()].filter((x) => !x.el.paused && x.el.readyState >= 3).length } })
    addEventListener('pointermove', move)
    addEventListener('pointerdown', move)
    addEventListener('click', click)
    const unsub = useStore.subscribe((st, prev) => {
      // closing: fly the FLIP tile back onto its easel
      if (prev.caseSlug && !st.caseSlug && s.from) gsap.to(dive, { v: 0, duration: 1, ease: 'power2.inOut', overwrite: true, onComplete: () => void (s.from = null) })
      // filter: re-pack, then a short reframe back to the landing so the first match is the hero
      if (st.workFilter !== prev.workFilter) {
        repack(st.workFilter)
        if (rig.t > IN[0] && rig.t < IN[1] && Math.abs(rig.t - WORK_LAND) > 0.005 && lenis.limit) lenis.scrollTo(toS(WORK_LAND) * lenis.limit, { duration: 0.9 })
      }
    })
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerdown', move)
      removeEventListener('click', click)
      unsub()
      vids.forEach((x) => (x.el.pause(), x.el.removeAttribute('src'), x.el.load(), x.tex.dispose()))
      vids.clear()
    }
  }, [meshes])

  const P = new THREE.Vector3()
  const MT = new THREE.Matrix4()
  useFrame((_, dt) => {
    const st = useStore.getState()
    const on = rig.t > IN[0] - 0.03 && rig.t < IN[1]
    gridMat.uniforms.uCam.value.copy(camera.position)

    // filter: easels glide to their re-packed slots; non-matching ones fade out and sink 0.3 m (a 15% ghost overlapped the
    // matches gliding past it and z-fought their prints)
    tiles.forEach((t) => {
      const g = groups.current[t.j]
      if (!g) return
      easing.damp3(t.pos, SLOTS[t.k].pos, 0.35, dt)
      easing.damp(t, 'yaw', SLOTS[t.k].yaw, 0.35, dt)
      easing.damp(s.k as unknown as Record<string, number>, String(t.j), matches(t.j, st.workFilter) ? 1 : 0, 0.18, dt)
      const k = s.k[t.j]
      g.position.copy(t.pos).setY(Y - 0.3 * (1 - k))
      g.rotation.y = t.yaw + Math.PI * THREE.MathUtils.smoothstep(walk.r, 0.2, 0.8) // aerial ending: the easels turn their prints up to the crane
      g.updateMatrixWorld()
      let low = 1
      for (const pt of EDGE) {
        P.copy(pt).applyMatrix4(g.matrixWorld).project(camera)
        if (P.z < 1 && Math.abs(P.x) < 1) low = Math.min(low, P.y)
      }
      const band = -1 + (2 * 80) / size.height
      const c = THREE.MathUtils.smoothstep(low, band, band + 140 / size.height)
      g.visible = c > 0 && k > 0.01
      easelMats[t.j].opacity = c * k
      ;(meshes[t.j].material as THREE.MeshBasicMaterial).opacity = k * c
      meshes[t.j].children[0].visible = k > 0.3 && c > 0.5 // mount
      if (names.current[t.j]) names.current[t.j].opacity = k * c
      // hover: the poster's spotlight comes up under it (a touch wider and brighter) while the print lifts
      const up = s.hov === t && !s.from ? s.h : 0
      if (pools.current[t.j]) pools.current[t.j].opacity = (0.75 + 0.5 * up) * k * c
      if (poolMeshes.current[t.j]) poolMeshes.current[t.j].scale.setScalar(1 + 0.1 * up)
    })

    // videos: the 2 nearest matching posters within 25 m play their loop on the poster; every other video pauses
    if ((s.acc += dt) > 0.25) {
      s.acc = 0
      const near = on && !st.covered
        ? tiles.filter((t) => matches(t.j, st.workFilter) && t.pos.distanceTo(camera.position) < 25)
          .sort((a, b) => a.pos.distanceTo(camera.position) - b.pos.distanceTo(camera.position)).slice(0, 2)
        : []
      const want = new Set(near.map((t) => complete[t.j].slug))
      near.forEach((t) => vid(complete[t.j].slug))
      vids.forEach((x, slug) => (want.has(slug) ? x.el.paused && x.el.play().catch(() => {}) : x.el.paused || x.el.pause()))
      meshes.forEach((m, j) => {
        const mat = m.material as THREE.MeshBasicMaterial, map = mapFor(tiles[j])
        if (mat.map !== map) (mat.map = map), (mat.needsUpdate = true)
      })
    }

    // hover: raycast the stored pointer every frame, so scrolling under a still pointer updates it too
    const hit = !s.from && on && ptr.free && !st.caseSlug ? pick(ptr.x, ptr.y) : null
    if (!s.from && hit !== s.hit) {
      if (hit && hit !== s.hov) (s.h = 0), (overlayMat.map = mapFor(hit)), (overlayMat.needsUpdate = true)
      s.hov = (s.hit = hit) ?? s.hov // keep the last tile while its lift fades out
      useStore.setState({ cursor: hit ? 'VIEW' : '' })
    }
    if (!s.from) easing.damp(s, 'h', hit ? 1 : 0, 0.12, dt)
    const t = s.from ?? s.hov
    overlay.visible = !!t && s.h > 0.005
    if (t) {
      const pm = meshes[t.j]
      pm.updateWorldMatrix(true, false)
      MT.copy(pm.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.03 * s.h + 0.006)) // ~3 cm off the easel
      MT.decompose(overlay.position, overlay.quaternion, P)
      overlay.scale.setScalar(1 + 0.006 * s.h)
      overlay.children[0].getObjectByName('shade')!.position.set(0.02 * s.h, -0.02 * s.h, -0.03 * s.h - 0.003) // down and behind, offset with the lift
      shadeMat.opacity = 0.85 * s.h
    }

    // hover label: under the easel's base (the lowest projected point of its feet and poster), left-aligned with the
    // poster, never over it; at most 40% of the poster's on-screen width
    if (hud.label) {
      const show = s.hov && s.h > 0.05 && !s.from
      hud.label.style.opacity = show ? String(s.h) : '0'
      if (show) {
        const px = (q: THREE.Vector3) => [((q.x + 1) / 2) * innerWidth, ((1 - q.y) / 2) * innerHeight]
        const pm = meshes[s.hov!.j].matrixWorld, em = meshes[s.hov!.j].parent!.matrixWorld
        let x0 = Infinity, x1 = -Infinity, yb = -Infinity
        for (const [x, y, z, m] of [[-TW / 2, -TH / 2, 0, pm], [TW / 2, -TH / 2, 0, pm], [-TW / 2 - 0.2, 0, 0.1, em], [TW / 2 + 0.2, 0, 0.1, em]] as const) {
          const [sx, sy] = px(P.set(x, y, z).applyMatrix4(m).project(camera))
          ;(x0 = Math.min(x0, sx)), (x1 = Math.max(x1, sx)), (yb = Math.max(yb, sy))
        }
        hud.label.style.maxWidth = `${0.4 * (x1 - x0)}px`
        hud.label.style.transform = `translate3d(${Math.max(16, x0)}px, ${Math.min(yb + 12, innerHeight - 120)}px, 0)`
        const p = complete[s.hov!.j]
        const text = `${p.name}\n${catLine(p)}`
        if (hud.label.textContent !== text) hud.label.textContent = text
      }
    }
  })

  return (
    <>
      {/* the gallery floor: Sun yellow, takes the easels' shadows; its faint grid on top */}
      <mesh geometry={floorGeo} receiveShadow>
        <meshStandardMaterial color={hex(SUN)} emissive={hex(SUN)} emissiveIntensity={0.08} roughness={0.85} />
      </mesh>
      <mesh geometry={floorGeo} material={gridMat} position-y={0.002} />
      {complete.map((p, j) => (
        <group key={p.slug} ref={(g) => void (g && (groups.current[j] = g))}>
          <mesh ref={(m) => void (m && (poolMeshes.current[j] = m))} geometry={poolGeo} position={[0, 0.03, 1.2]} renderOrder={5}> {/* clear of the floor: mm offsets z-fight at 20 m */}
            <meshBasicMaterial ref={(m) => void (m && (pools.current[j] = m))} color={PAPER} alphaMap={poolTex} transparent opacity={0.75} depthWrite={false} />
          </mesh>
          <mesh geometry={easelGeo} material={easelMats[j]} castShadow receiveShadow raycast={() => {}} />
          <primitive object={meshes[j]} />
          <Text font={sora} fontSize={nameSize(p.name)} letterSpacing={-0.01} anchorX="center" anchorY="middle"
            position={[0, 0.05, NAME_Z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={6}>
            {p.name}
            <meshBasicMaterial ref={(m) => void (m && (names.current[j] = m))} color={INK} transparent depthWrite={false} />
          </Text>
        </group>
      ))}
      <primitive object={overlay} />
    </>
  )
}
