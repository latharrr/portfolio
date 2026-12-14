import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import { easing } from 'maath'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import gsap from 'gsap'
import * as THREE from 'three'
import { LINE_LENGTH_M, WORK_LAND, stations } from '../data/content'
import { catLine, media, projects } from '../data/projects'
import { isMobile } from '../lib/device'
import { lenis, toS } from '../lib/lenis'
import { openCase } from '../lib/route'
import { useStore } from '../store/useStore'
import { hud } from '../ui/hud'
import { lineAt, rig } from './CameraRig'
import { COBALT, INK, PAPER, SUN, T, hex } from '../styles/palette'

// WORK gallery: prints on Ink easels on the yellow gallery floor. Each project stands once in the middle avenue (one a row,
// alternating the two middle columns) from 3 m before the WORK landing (WORK_LAND); the outer columns hold filler:
// blurred, washed-out untitled prints, so the field reads as a full gallery without ever showing a project twice.
const TW = 2.56
const TH = 1.6
const GAP = 0.5
const CP = TW + GAP // column pitch
const RP = TH + GAP + 1 // row pitch: the extra metre keeps an easel clear of the poster in front, seen from the 35° landing camera
// one titled print every 2nd row, alternating the two middle columns, rows −3…23: every WORK frame (p 0.56–0.82)
// has ≥ 3 titled prints in front of the camera instead of a filler-only stretch
const CORE_R0 = -3
const COLS = isMobile ? 2 : 6 // the core is the middle two
const TILT = 0 // the easels stand upright on the gallery floor
const Y = 0.06 // the gallery plane (local y −0.04) sits 2 cm over the hall floor and is the yellow WORK floor
const [M0, M1] = [171, 250] // line metres: the filler starts past the WORK floor label and runs under the CONTACT approach (the wall hides at IN[1])
const v = new THREE.Vector3()
const z0 = lineAt(M0 / LINE_LENGTH_M, v).z
const z1 = lineAt(M1 / LINE_LENGTH_M, v).z
const ZC = lineAt(WORK_LAND, v).z - 3 // near edge of core row 0; wall local z = 0 there
const R0 = -Math.floor((z0 - ZC) / RP)
const R1 = Math.floor((ZC - TH - z1) / RP)
const WALL = new THREE.Matrix4().compose(new THREE.Vector3(0, Y, ZC), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, TILT)), new THREE.Vector3(1, 1, 1))
// each print stands on an Ink easel, hinged up 65° on its near edge: square to the 25°-pitched WORK camera
const TU = THREE.MathUtils.degToRad(65)
const LIFT = Math.sin(TU) * TH / 2
const Q_UP = new THREE.Quaternion().setFromEuler(new THREE.Euler(TU, 0, 0))
const Q_TILE = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, TILT)).multiply(Q_UP).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)))
// wall-space matrix of a tilted print; y lifts along the print's normal
const tileM = (local: THREE.Vector3, y = 0, out = new THREE.Matrix4()) =>
  out.compose(new THREE.Vector3(local.x, LIFT, local.z), Q_UP, new THREE.Vector3(1, 1, 1)).premultiply(WALL).multiply(new THREE.Matrix4().makeTranslation(0, y, 0))
const IN = [stations[4].start + 0.005, stations[5].start + 0.01]

type Tile = { j: number; r: number; c: number; local: THREE.Vector3; to: THREE.Vector3; world: THREE.Vector3 }
const at = (r: number, c: number) => new THREE.Vector3((c - (COLS - 1) / 2) * CP, 0, -TH / 2 - r * RP)
const slotRC = (k: number) => [CORE_R0 + k, (COLS / 2 - 1) + ((k + 1) % 2)] // one print a row, alternating the two middle columns
const tiles: Tile[] = projects.map((_, j) => {
  const [r, c] = slotRC(j), local = at(r, c)
  return { j, r, c, local, to: local.clone(), world: local.clone().applyMatrix4(WALL) }
})
// filter re-pack: matches take the first slots along the path (in project order), the rest queue behind them
function repack(f: string) {
  const order = [...tiles.filter((t) => matches(t.j, f)), ...tiles.filter((t) => !matches(t.j, f))]
  order.forEach((t, k) => ([t.r, t.c] = slotRC(k), t.to.copy(at(t.r, t.c))))
}
const core = new Set(tiles.map((t) => `${t.r}:${t.c}`))
const filler: THREE.Vector3[][] = projects.map(() => [])
for (let r = R0, k = 0; r <= R1; r++)
  for (let c = 0; c < COLS; c++)
    if ((r + c) % 2 === 0 && Math.abs(c - (COLS - 1) / 2) > 1) // outer columns only: the middle avenue belongs to the titled prints filler[(k += 5) % projects.length].push(at(r, c))
console.assert(new Set(tiles.map((t) => t.j)).size === projects.length && tiles.every((t) => t.r >= R0 && t.r <= R1), 'core: each project exactly once, inside the hall')

const PAD = 0.14 // hover-label inset from the tile edge, m
const gridGeo = new THREE.PlaneGeometry(COLS * CP, (R1 - R0 + 1) * RP + 40).rotateX(-Math.PI / 2).translate(0, 0, -(R0 + R1 + 1) * RP / 2 + GAP / 2)
const ptr = { x: 0, y: 0, free: false }
const ndc = new THREE.Vector2()
const ray = new THREE.Raycaster()
const fmt = (n: number) => (n < 0 ? '−' : '+') + Math.abs(n).toFixed(2).padStart(6, '0')
function matches(j: number, f: string) { return f === 'ALL' || (projects[j].cats as string[]).includes(f) }

const MAT = 0.06 // white mount around each print, m (2 cm vanishes on a 3.2 m print at this distance)
const gridMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uCam: { value: new THREE.Vector3() }, uCell: { value: new THREE.Vector2(CP, RP) }, uOff: { value: new THREE.Vector2(COLS % 2 ? 0.5 : 0, GAP / 2 / RP) } },
  vertexShader: /* glsl */ `
    varying vec2 vLocal; varying vec3 vWorld;
    void main() { vLocal = position.xz; // geometry is already laid flat in wall-local space
      vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uCam; uniform vec2 uCell; uniform vec2 uOff;
    varying vec2 vLocal; varying vec3 vWorld;
    void main() {
      vec2 q = vLocal / uCell - uOff; // lines run down the middle of the tile gaps
      vec2 g = abs(fract(q - 0.5) - 0.5) / fwidth(q);
      float line = 1.0 - min(min(g.x, g.y), 1.0);
      float fade = 1.0 - smoothstep(4.0, 34.0, distance(vWorld, uCam));
      gl_FragColor = vec4(vec3(0.0), line * fade * 0.06);
    }`,
})

// Filler: the poster read from a deep mip (a colour field, no legible text), 70% desaturated and washed toward Paper.
const fillerMat = (map: THREE.Texture) => new THREE.ShaderMaterial({
  uniforms: { map: { value: map } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D map; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(map, vUv, 5.0).rgb;
      c = mix(mix(c, vec3(dot(c, vec3(0.299, 0.587, 0.114))), 0.7), vec3(0.84), 0.35);
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
})

// Hover/FLIP tile: the print (or its playing video) in its white mount, lifted off the wall; its shadow grows with the lift.
const overlayMat = new THREE.MeshBasicMaterial({ map: null })
const mountGeo = new THREE.BoxGeometry(TW + 2 * MAT, 0.03, TH + 2 * MAT).translate(0, -0.016, 0)
const mountMat = new THREE.MeshStandardMaterial({ color: PAPER, roughness: 0.85 })
// Ink frame around the white mount: a slightly larger slab just behind it, so a 4 cm ink edge shows all round.
const FR = 0.04
const frameMat = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.6 })
const frameGeo = new THREE.BoxGeometry(TW + 2 * (MAT + FR), 0.03, TH + 2 * (MAT + FR)).translate(0, -0.024, 0)
// The hovered tile's shadow on the wall turns cobalt (the complement of the yellow gallery).
const shadeMat = new THREE.MeshBasicMaterial({ color: hex(COBALT), transparent: true, opacity: 0, depthWrite: false })

// Ink easel in tile space (origin = the print's centre on the wall, before the hinge): a ledge under the near edge,
// two legs leaning with the print, a back strut to the wall. One InstancedMesh for every print, titled and filler.
const easelGeo = (() => {
  const c = Math.cos(TU), sn = Math.sin(TU), up = new THREE.Vector3(0, sn, -c)
  const n = new THREE.Vector3(0, c, sn) // the print's normal
  const mid = new THREE.Vector3(0, (TH / 2) * sn, 0).addScaledVector(up, 0.2).addScaledVector(n, -0.05) // behind the print, poking 0.45 m over its top
  const leg = (x: number) => new THREE.CylinderGeometry(0.035, 0.035, TH + 0.5, 8)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up))
    .translate(x, mid.y, mid.z)
  const top = new THREE.Vector3(0, TH * 0.8 * sn, TH / 2 * c - TH * 0.8 * c).addScaledVector(n, -0.06)
  const foot = new THREE.Vector3(0, 0, top.z - 1.1)
  const strut = new THREE.CylinderGeometry(0.03, 0.03, top.distanceTo(foot), 8)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(foot).normalize()))
    .translate(...top.clone().add(foot).multiplyScalar(0.5).toArray())
  const ledge = new THREE.BoxGeometry(TW + 0.3, 0.1, 0.16).translate(0, 0.05, TH / 2 * c + 0.06)
  return mergeGeometries([ledge, leg(-TW / 2 + 0.35), leg(TW / 2 - 0.35), strut])
})()
const easelMat = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.55 })

type Vid = { el: HTMLVideoElement; tex: THREE.VideoTexture }
const vids = new Map<string, Vid>()
function vid(slug: string) {
  let x = vids.get(slug)
  if (!x) {
    const el = Object.assign(document.createElement('video'), { src: media(slug, 'loop.mp4'), muted: true, loop: true, playsInline: true, preload: 'auto' })
    const tex = new THREE.VideoTexture(el)
    tex.colorSpace = THREE.SRGBColorSpace
    vids.set(slug, (x = { el, tex }))
  }
  return x
}

export function Wall() {
  const posters = useTexture(projects.map((p) => media(p.slug, 'poster.avif')))
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const meshes = useMemo(() => {
    const geo = new THREE.PlaneGeometry(TW, TH).rotateX(-Math.PI / 2)
    return projects.map((_, j) => {
      posters[j].colorSpace = THREE.SRGBColorSpace
      posters[j].anisotropy = 8
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: posters[j], color: new THREE.Color().setScalar(0.84), transparent: true }))
      m.position.copy(tiles[j].local).setY(LIFT)
      m.rotation.x = TU
      const mount = new THREE.Mesh(mountGeo, mountMat)
      mount.castShadow = mount.receiveShadow = true
      mount.raycast = () => {}
      const fr = new THREE.Mesh(frameGeo, frameMat)
      fr.raycast = () => {}
      mount.add(fr)
      m.add(mount)
      m.userData.j = j
      return m
    })
  }, [posters])
  const fill = useMemo(() => {
    const geo = new THREE.PlaneGeometry(TW, TH).rotateX(-Math.PI / 2)
    return filler.map((list, j) => {
      const m = new THREE.InstancedMesh(geo, fillerMat(posters[j]), list.length)
      list.forEach((p, i) => m.setMatrixAt(i, new THREE.Matrix4().makeRotationX(TU).setPosition(p.x, LIFT, p.z)))
      m.raycast = () => {} // never hoverable
      m.castShadow = true
      return m
    })
  }, [posters])
  const easels = useMemo(() => {
    const spots = [...tiles.map((t) => t.local), ...filler.flat()]
    const m = new THREE.InstancedMesh(easelGeo, easelMat, spots.length)
    spots.forEach((p, i) => m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, 0, p.z)))
    m.castShadow = m.receiveShadow = true
    m.raycast = () => {}
    m.frustumCulled = false
    return m
  }, [])
  const slots = useMemo(
    () => Array.from({ length: 3 }, () => {
      const m = new THREE.Mesh(meshes[0].geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(0.84) }))
      m.visible = false
      m.rotation.x = TU
      return Object.assign(m, { tile: null as Tile | null })
    }),
    [meshes],
  )
  const overlay = useMemo(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(TW, TH), overlayMat)
    const mount = new THREE.Mesh(new THREE.BoxGeometry(TW + 2 * MAT, TH + 2 * MAT, 0.03).translate(0, 0, -0.016), mountMat)
    mount.castShadow = true
    mount.add(new THREE.Mesh(new THREE.BoxGeometry(TW + 2 * (MAT + FR), TH + 2 * (MAT + FR), 0.03).translate(0, 0, -0.024), frameMat))
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(TW + 2 * (MAT + FR), TH + 2 * (MAT + FR)), shadeMat)
    shade.name = 'shade'
    mount.add(shade)
    m.add(mount)
    m.visible = false
    m.renderOrder = 10
    return m
  }, [])
  const s = useMemo(() => ({ k: projects.map(() => 1), hov: null as Tile | null, h: 0, acc: 1, flip: { v: 0 }, from: null as Tile | null, hit: null as Tile | null }), [])

  const pick = (x: number, y: number) => {
    ray.setFromCamera(ndc.set(x, y), camera)
    const f = useStore.getState().workFilter
    const hit = ray.intersectObjects(meshes, false).find((h) => matches(h.object.userData.j, f))
    return hit ? tiles[hit.object.userData.j] : null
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
      gsap.to(s.flip, { v: 1, duration: 0.8, ease: 'expo.inOut', overwrite: true })
      openCase(projects[t.j].slug, true)
    }
    if (location.search.includes('debug')) Object.assign(window, { __wall: { playing: () => [...vids.values()].filter((x) => !x.el.paused && x.el.readyState >= 3).length } })
    addEventListener('pointermove', move)
    addEventListener('pointerdown', move)
    addEventListener('click', click)
    const unsub = useStore.subscribe((st, prev) => {
      // closing: fly the FLIP tile back onto the wall
      if (prev.caseSlug && !st.caseSlug && s.from) gsap.to(s.flip, { v: 0, duration: 0.7, ease: 'expo.inOut', overwrite: true, onComplete: () => void (s.from = null) })
      // filter: re-pack, then a short reframe back to the first slots so the first 3 matches are in view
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

  const mapFor = (t: Tile) => {
    const x = vids.get(projects[t.j].slug)
    return x && !x.el.paused && x.el.readyState >= 2 ? x.tex : posters[t.j]
  }

  const P = new THREE.Vector3()
  const MT = new THREE.Matrix4()
  const Q = new THREE.Quaternion()
  useFrame((_, dt) => {
    const st = useStore.getState()
    const on = rig.t > IN[0] - 0.03 && rig.t < IN[1]
    gridMat.uniforms.uCam.value.copy(camera.position)

    // filter: tiles glide to their re-packed slots; non-matching tiles drop to 15% and sink 0.3 m
    meshes.forEach((m, j) => {
      const t = tiles[j]
      easing.damp3(t.local, t.to, 0.35, dt)
      t.world.copy(t.local).applyMatrix4(WALL)
      m.position.x = t.local.x
      m.position.z = t.local.z
      easing.damp(s.k as unknown as Record<string, number>, String(j), matches(j, st.workFilter) ? 1 : 0, 0.18, dt)
      ;(m.material as THREE.MeshBasicMaterial).opacity = 0.15 + 0.85 * s.k[j]
      m.position.y = LIFT - 0.3 * (1 - s.k[j])
      m.children[0].visible = s.k[j] > 0.3 // mount
      easels.setMatrixAt(j, MT.makeTranslation(t.local.x, -0.3 * (1 - s.k[j]), t.local.z))
    })
    easels.instanceMatrix.needsUpdate = true

    // videos: the 3 nearest matching tiles within 12 m play their loop; every other video pauses
    if ((s.acc += dt) > 0.25) {
      s.acc = 0
      const near = on && !st.covered
        ? tiles.filter((t) => matches(t.j, st.workFilter) && t.world.distanceTo(camera.position) < 12)
          .sort((a, b) => a.world.distanceTo(camera.position) - b.world.distanceTo(camera.position)).slice(0, 3)
        : []
      const want = new Set(near.map((t) => projects[t.j].slug))
      slots.forEach((m, k) => {
        const t = near[k] ?? null
        if (m.tile !== t && (m.tile = t)) {
          ;(m.material as THREE.MeshBasicMaterial).map = vid(projects[t.j].slug).tex
          ;(m.material as THREE.MeshBasicMaterial).needsUpdate = true
        }
      })
      vids.forEach((x, slug) => (want.has(slug) ? x.el.paused && x.el.play().catch(() => {}) : x.el.paused || x.el.pause()))
    }
    slots.forEach((m) => {
      m.visible = !!m.tile && vid(projects[m.tile.j].slug).el.readyState >= 2
      if (m.tile) m.position.copy(m.tile.local).setY(LIFT).add(v.set(0, Math.cos(TU), Math.sin(TU)).multiplyScalar(0.004)) // along the print's normal
    })

    // hover: raycast the stored pointer every frame, so scrolling under a still pointer updates it too
    const hit = !s.from && on && ptr.free && !st.caseSlug ? pick(ptr.x, ptr.y) : null
    if (!s.from && hit !== s.hit) {
      if (hit && hit !== s.hov) (s.h = 0), (overlayMat.map = mapFor(hit)), (overlayMat.needsUpdate = true)
      s.hov = (s.hit = hit) ?? s.hov // keep the last tile while its lift fades out
      useStore.setState({ cursor: hit ? 'VIEW' : '' })
    }
    if (!s.from) easing.damp(s, 'h', hit ? 1 : 0, 0.12, dt)
    const t = s.from ?? s.hov
    overlay.visible = !!t && (s.h > 0.005 || s.flip.v > 0)
    if (t) {
      P.setFromMatrixPosition(tileM(t.local, 0.15 * s.h + 0.006, MT))
      overlay.position.copy(P)
      overlay.quaternion.copy(Q_TILE)
      overlay.scale.setScalar(1 + 0.02 * s.h)
      overlay.children[0].getObjectByName('shade')!.position.set(0.1 * s.h, -0.1 * s.h, -0.15 * s.h - 0.003) // down on the wall, offset with the lift
      shadeMat.opacity = 0.85 * s.h
      if (s.flip.v > 0) {
        // FLIP: fly to a camera-facing plane 1 m ahead that covers the viewport
        const d = 1
        const vh = 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
        camera.getWorldDirection(P).multiplyScalar(d).add(camera.position)
        overlay.position.lerp(P, s.flip.v)
        overlay.quaternion.slerp(Q.copy(camera.quaternion), s.flip.v)
        overlay.scale.setScalar(THREE.MathUtils.lerp(1.02, Math.max((vh * camera.aspect) / TW, vh / TH), s.flip.v))
      }
      overlayMat.depthTest = s.flip.v === 0
      overlay.children[0].visible = s.flip.v === 0 // the mount (and its shadow) stays on the wall during the FLIP
    }

    // hover label: a poster caption inside the lifted tile's bottom-left corner, at most 40% of its on-screen width
    if (hud.label) {
      const show = s.hov && s.h > 0.05 && !s.from
      hud.label.style.opacity = show ? String(s.h) : '0'
      if (show) {
        const y = 0.15 * s.h + 0.01, px = (q: THREE.Vector3) => [((q.x + 1) / 2) * innerWidth, ((1 - q.y) / 2) * innerHeight]
        tileM(s.hov!.local, 0, MT)
        const [x0, y0] = px(P.set(-TW / 2 + PAD, y, TH / 2 - PAD).applyMatrix4(MT).project(camera))
        const [x1, y1] = px(P.set(TW / 2 - PAD, y, TH / 2 - PAD).applyMatrix4(MT).project(camera))
        hud.label.style.maxWidth = `${0.4 * Math.hypot(x1 - x0, y1 - y0)}px`
        hud.label.style.transform = `translate3d(${x0}px, ${y0}px, 0) translateY(-100%)`
        const p = projects[s.hov!.j]
        const text = `${p.name}\n${catLine(p)}`
        if (hud.label.textContent !== text) hud.label.textContent = text
      }
    }
    // readout (top right) follows the camera
    if (on && hud.readTop) {
      const c = camera.position
      const row = tiles.filter((t) => t.r <= Math.floor((ZC - c.z) / RP)).length
      hud.readTop.textContent = `X ${fmt(c.x)}  Y ${fmt(c.y)}  Z ${fmt(c.z)}\nROW ${String(row).padStart(2, '0')}/${projects.length} · COL 0${c.x < 0 ? 1 : 2}/02 · ${(rig.t * LINE_LENGTH_M).toFixed(1)} M`
    }
  })

  return (
    <>
      <group matrixAutoUpdate={false} matrix={WALL}>
        {/* the gallery floor the easels stand on: Sun yellow, takes their shadows */}
        <mesh geometry={gridGeo} position-y={-0.04} receiveShadow>
          <meshStandardMaterial color={hex(SUN)} emissive={hex(SUN)} emissiveIntensity={0.08} roughness={0.85} />
        </mesh>
        {/* the posters carry their own name (tools/make-placeholders.mjs); hover adds the HTML label */}
        {meshes.map((m) => <primitive key={m.uuid} object={m} />)}
        {fill.map((m) => <primitive key={m.uuid} object={m} />)}
        <primitive object={easels} />
        {slots.map((m) => <primitive key={m.uuid} object={m} />)}
        <mesh material={gridMat} position-y={-0.02} geometry={gridGeo} />
      </group>
      <primitive object={overlay} />
    </>
  )
}
