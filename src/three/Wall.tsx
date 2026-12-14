import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Text, useTexture } from '@react-three/drei'
import sora from '@fontsource/sora/files/sora-latin-800-normal.woff?url'
import plex from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff?url'
import { easing } from 'maath'
import gsap from 'gsap'
import * as THREE from 'three'
import { LINE_LENGTH_M, WORK_LAND, stations } from '../data/content'
import { catLine, media, projects } from '../data/projects'
import { isMobile } from '../lib/device'
import { openCase } from '../lib/route'
import { useStore } from '../store/useStore'
import { hud } from '../ui/hud'
import { lineAt, rig } from './CameraRig'
import { COBALT, INK, PAPER, T, hex } from '../styles/palette'

// WORK wall: one plane tilted 12° side to side under the camera's S-bend. The 14 projects sit once each in a 7-row × 2-col
// core block whose first row is 3 m ahead of the WORK landing (WORK_LAND); the rest of the hall is filler: blurred,
// desaturated, untitled posters at 25%, so the field reads as endless without ever showing a project twice.
// Captions live on their own layer: the main camera sees it, the floor reflector's camera (layer 0 only) does not, so no mirrored titles.
const CAPTION_LAYER = 1
const TW = 3.2
const TH = 2.0
const GAP = 0.5
const CP = TW + GAP // column pitch
const RP = TH + GAP // row pitch
// one titled print every 2nd row, alternating the two middle columns, rows −3…23: every WORK frame (p 0.56–0.82)
// has ≥ 3 titled prints in front of the camera instead of a filler-only stretch
const CORE_R0 = -3
const COLS = isMobile ? 2 : 6 // the core is the middle two
const TILT = THREE.MathUtils.degToRad(12)
const Y = 1.4
const [M0, M1] = [171, 250] // line metres: the filler starts past the WORK floor label and runs under the CONTACT approach (the wall hides at IN[1])
const v = new THREE.Vector3()
const z0 = lineAt(M0 / LINE_LENGTH_M, v).z
const z1 = lineAt(M1 / LINE_LENGTH_M, v).z
const ZC = lineAt(WORK_LAND, v).z - 3 // near edge of core row 0; wall local z = 0 there
const R0 = -Math.floor((z0 - ZC) / RP)
const R1 = Math.floor((ZC - TH - z1) / RP)
const WALL = new THREE.Matrix4().compose(new THREE.Vector3(0, Y, ZC), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, TILT)), new THREE.Vector3(1, 1, 1))
const Q_TILE = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, TILT)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)))
const IN = [stations[4].start + 0.005, stations[5].start + 0.01]

type Tile = { j: number; r: number; c: number; local: THREE.Vector3; world: THREE.Vector3 }
const at = (r: number, c: number) => new THREE.Vector3((c - (COLS - 1) / 2) * CP, 0, -TH / 2 - r * RP)
const tiles: Tile[] = projects.map((_, j) => {
  const r = CORE_R0 + 2 * j, c = (COLS / 2 - 1) + ((j + 1) % 2), local = at(r, c) // phase puts 3 prints in the WORK_LAND close-up
  return { j, r, c, local, world: local.clone().applyMatrix4(WALL) }
})
const core = new Set(tiles.map((t) => `${t.r}:${t.c}`))
const filler: THREE.Vector3[][] = projects.map(() => [])
for (let r = R0, k = 0; r <= R1; r++)
  for (let c = 0; c < COLS; c++) if (!core.has(`${r}:${c}`)) filler[(k += 5) % projects.length].push(at(r, c))
console.assert(new Set(tiles.map((t) => t.j)).size === projects.length && tiles.every((t) => t.r >= R0 && t.r <= R1), 'core: each project exactly once, inside the hall')

const PAD = 0.14 // caption inset from the tile edge, m
const gridGeo = new THREE.PlaneGeometry(COLS * CP, (R1 - R0 + 1) * RP + 40).rotateX(-Math.PI / 2).translate(0, 0, -(R0 + R1 + 1) * RP / 2 + GAP / 2)
const ptr = { x: 0, y: 0, free: false }
const ndc = new THREE.Vector2()
const ray = new THREE.Raycaster()
const fmt = (n: number) => (n < 0 ? '−' : '+') + Math.abs(n).toFixed(2).padStart(6, '0')
const matches = (j: number, f: string) => f === 'ALL' || (projects[j].cats as string[]).includes(f)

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

// Filler: the poster read from a deep mip (a colour field, no legible text), 85% desaturated, 25% opaque.
const fillerMat = (map: THREE.Texture) => new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { map: { value: map } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D map; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(map, vUv, 5.0).rgb;
      c = mix(c, vec3(dot(c, vec3(0.299, 0.587, 0.114))), 0.85) * 0.85;
      gl_FragColor = vec4(c, 0.25);
      #include <colorspace_fragment>
    }`,
})

// Hover/FLIP tile: the print (or its playing video) in its white mount, lifted off the wall; its shadow grows with the lift.
const overlayMat = new THREE.MeshBasicMaterial({ map: null })
const mountGeo = new THREE.BoxGeometry(TW + 2 * MAT, 0.03, TH + 2 * MAT).translate(0, -0.016, 0)
const mountMat = new THREE.MeshStandardMaterial({ color: PAPER, roughness: 0.85 })
const labelMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(0.84) }) // under the 0.85 bloom threshold
// Ink frame around the white mount: a slightly larger slab just behind it, so a 4 cm ink edge shows all round.
const FR = 0.04
const frameMat = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.6 })
const frameGeo = new THREE.BoxGeometry(TW + 2 * (MAT + FR), 0.03, TH + 2 * (MAT + FR)).translate(0, -0.024, 0)
// The hovered tile's shadow on the wall turns cobalt (the complement of the yellow gallery).
const shadeMat = new THREE.MeshBasicMaterial({ color: hex(COBALT), transparent: true, opacity: 0, depthWrite: false })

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
  useEffect(() => camera.layers.enable(CAPTION_LAYER), [camera])
  const meshes = useMemo(() => {
    const geo = new THREE.PlaneGeometry(TW, TH).rotateX(-Math.PI / 2)
    return projects.map((_, j) => {
      posters[j].colorSpace = THREE.SRGBColorSpace
      posters[j].anisotropy = 8
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: posters[j], color: new THREE.Color().setScalar(0.84), transparent: true }))
      m.position.copy(tiles[j].local)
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
      list.forEach((p, i) => m.setMatrixAt(i, new THREE.Matrix4().setPosition(p)))
      m.raycast = () => {} // never hoverable
      return m
    })
  }, [posters])
  const slots = useMemo(
    () => Array.from({ length: 3 }, () => {
      const m = new THREE.Mesh(meshes[0].geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(0.84) }))
      m.visible = false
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
  const caps = useMemo(() => projects.map(() => [] as THREE.Object3D[]), [])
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
    // closing: fly the FLIP tile back onto the wall
    const unsub = useStore.subscribe((st, prev) => {
      if (prev.caseSlug && !st.caseSlug && s.from) gsap.to(s.flip, { v: 0, duration: 0.7, ease: 'expo.inOut', overwrite: true, onComplete: () => void (s.from = null) })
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
  const Q = new THREE.Quaternion()
  useFrame((_, dt) => {
    const st = useStore.getState()
    const on = rig.t > IN[0] - 0.03 && rig.t < IN[1]
    gridMat.uniforms.uCam.value.copy(camera.position)

    // filter: non-matching tiles drop to 15% and sink 0.3 m
    meshes.forEach((m, j) => {
      easing.damp(s.k as unknown as Record<string, number>, String(j), matches(j, st.workFilter) ? 1 : 0, 0.18, dt)
      ;(m.material as THREE.MeshBasicMaterial).opacity = 0.15 + 0.85 * s.k[j]
      m.position.y = -0.3 * (1 - s.k[j])
      caps[j]?.forEach((c) => ((c as unknown as { fillOpacity: number }).fillOpacity = 0.15 + 0.85 * s.k[j]))
      m.children[0].visible = s.k[j] > 0.3 // mount
      if (caps[j][2]) caps[j][2].visible = s.k[j] > 0.3 // label card
    })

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
          m.position.copy(t.local).setY(0.004)
          ;(m.material as THREE.MeshBasicMaterial).map = vid(projects[t.j].slug).tex
          ;(m.material as THREE.MeshBasicMaterial).needsUpdate = true
        }
      })
      vids.forEach((x, slug) => (want.has(slug) ? x.el.paused && x.el.play().catch(() => {}) : x.el.paused || x.el.pause()))
    }
    slots.forEach((m) => (m.visible = !!m.tile && vid(projects[m.tile.j].slug).el.readyState >= 2))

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
      P.copy(t.local).setY(0.15 * s.h + 0.006).applyMatrix4(WALL)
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
        const [x0, y0] = px(P.copy(s.hov!.local).add(v.set(-TW / 2 + PAD, y, TH / 2 - PAD)).applyMatrix4(WALL).project(camera))
        const [x1, y1] = px(P.copy(s.hov!.local).add(v.set(TW / 2 - PAD, y, TH / 2 - PAD)).applyMatrix4(WALL).project(camera))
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
        {/* the gallery wall the prints hang on: light grey, takes their shadows */}
        <mesh geometry={gridGeo} position-y={-0.04} receiveShadow>
          <meshStandardMaterial color="#C9C7C2" roughness={0.85} />{/* paper a stop down: under the full yellow flood it stays yellow, not cream */}
        </mesh>
        {meshes.map((m, j) => (
          <primitive key={m.uuid} object={m}>
            {/* poster caption: bottom-left inside the tile, ≤ 40% of its width */}
            <group position={[-TW / 2 + PAD, 0.01, TH / 2 - PAD]} rotation-x={-Math.PI / 2}>
              {/* label card, sized to the caption in onSync */}
              <mesh ref={(o: THREE.Mesh | null) => void (o && (caps[j][2] = o).layers.set(CAPTION_LAYER))} material={labelMat} position-z={-0.002}>
                <planeGeometry args={[1, 1]} />
              </mesh>
              <Text ref={(o: THREE.Object3D | null) => void (o && (caps[j][0] = o).layers.set(CAPTION_LAYER))} font={sora} fontSize={0.15} lineHeight={1.05} maxWidth={0.4 * TW} anchorX="left" anchorY="bottom" color={INK}
                onSync={(m: { textRenderInfo?: { blockBounds: number[] } }) => {
                  const b = m.textRenderInfo?.blockBounds ?? [0, 0, 0.4 * TW, 0.16]
                  const top = b[3] + 0.05 + 0.08 // title, gap, sub line
                  caps[j][1]?.position.setY(b[3] + 0.05)
                  const l = caps[j][2]
                  if (l) (l.scale.set(Math.max(b[2], 0.9) + 0.16, top + 0.16, 1), l.position.set((Math.max(b[2], 0.9) + 0.16) / 2 - 0.08, top / 2, -0.002))
                }}>
                {projects[j].name}
              </Text>
              <Text ref={(o: THREE.Object3D | null) => void (o && (caps[j][1] = o).layers.set(CAPTION_LAYER))} font={plex} fontSize={0.07} letterSpacing={0.08} maxWidth={0.4 * TW} anchorX="left" anchorY="bottom" color={T.secondary}>
                {`05.${String(j + 1).padStart(2, '0')} · ${catLine(projects[j])}`}
              </Text>
            </group>
          </primitive>
        ))}
        {fill.map((m) => <primitive key={m.uuid} object={m} />)}
        {slots.map((m) => <primitive key={m.uuid} object={m} />)}
        <mesh material={gridMat} position-y={-0.02} geometry={gridGeo} />
      </group>
      <primitive object={overlay} />
    </>
  )
}
