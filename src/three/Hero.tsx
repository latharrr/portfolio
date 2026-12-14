import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Center, Float, MeshTransmissionMaterial, Text3D } from '@react-three/drei'
import * as THREE from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { INK, PAPER, SUN, hex } from '../styles/palette'
import { isMobile } from '../lib/device'
import { LINE_LENGTH_M } from '../data/content'
import { handoff, heroAnchor } from '../lib/handoff'
import { lineAt, probes, rig } from './CameraRig'

const AHEAD_M = 10 // the "?" rides this far ahead of the camera…
const PARK = 0.06 // …until here; then it stays put and the camera flies through the cube
const Q_HEIGHT = 2.1 // m, Sora 800 "?" at size 3
const CUBE = 2.4
const N = 1500
const ON_Q = 0.7 // share of points that hug the "?" surface; the rest is sparse dust
const TILT = THREE.MathUtils.degToRad(6)
const ss = THREE.MathUtils.smoothstep // (x, min, max)

const NOISE = /* glsl */ `
  float dzHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float dzNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(dzHash(i), dzHash(i + vec3(1,0,0)), f.x), mix(dzHash(i + vec3(0,1,0)), dzHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(dzHash(i + vec3(0,0,1)), dzHash(i + vec3(1,0,1)), f.x), mix(dzHash(i + vec3(0,1,1)), dzHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float dzFbm(vec3 p) { return (dzNoise(p) * 0.5 + dzNoise(p * 2.03) * 0.25 + dzNoise(p * 4.01) * 0.125) / 0.875; }
`

// Frosted glass "?": drei's transmission material with a noise-threshold dissolve patched in (no rim, no glowing edge).
const uDissolve = { value: 1 }
function dissolvable(m: THREE.Material | null) {
  if (!m || m.userData.dz) return
  const base = m.onBeforeCompile.bind(m)
  m.onBeforeCompile = (sh, r) => {
    base(sh, r)
    sh.uniforms.uDissolve = uDissolve
    sh.vertexShader = 'varying vec3 vDzP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDzP = position;')
    sh.fragmentShader =
      'uniform float uDissolve; varying vec3 vDzP;\n' + NOISE +
      sh.fragmentShader.replace('void main() {', 'void main() {\n  if (dzFbm(vDzP * 1.6) - mix(-0.05, 1.05, uDissolve) < 0.0) discard;')
  }
  m.customProgramCacheKey = () => 'q-dissolve'
  m.userData.dz = true
  m.needsUpdate = true
}

// 1.5k warm-grey dust motes in one draw call (normal blending on the light scene): 70% sit faintly on the "?" surface, 30% drift; all tween onto the cube's edges.
const ptsMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uMorph: { value: 0 }, uAlpha: { value: 0 }, uSize: { value: 60 }, uDust: { value: new THREE.Color(hex(SUN)) }, uNavy: { value: new THREE.Color(INK) } },
  vertexShader: /* glsl */ `
    uniform float uTime, uMorph, uAlpha, uSize;
    attribute vec3 aCube; attribute float aRand, aDust;
    varying float vA, vK;
    void main() {
      // cheap curl-like drift: each axis pushed by a sine of the other two
      vec3 p = position;
      vec3 drift = vec3(sin(uTime * 0.31 + p.y * 1.3 + aRand * 6.28), sin(uTime * 0.23 + p.z * 1.1 + aRand * 3.1),
                        cos(uTime * 0.19 + p.x * 1.2 + aRand * 4.7)) * mix(0.025, 0.35, aDust);
      float k = smoothstep(aRand * 0.5, aRand * 0.5 + 0.5, uMorph);
      vec4 mv = modelViewMatrix * vec4(mix(p + drift, aCube, k), 1.0);
      // never below 1.5 px (sub-pixel points twinkle); a clamped point dims to keep its energy
      float px = uSize * mix(0.035, 0.05, k) * (0.6 + aRand) / -mv.z;
      gl_PointSize = max(px, 1.5);
      vA = min(1.0, px * px / 2.25) * uAlpha * mix(mix(0.18, 0.5, aDust), 0.9, k) * (0.4 + 0.6 * aRand) * smoothstep(1.0, 4.0, -mv.z);
      vK = k;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uDust, uNavy;
    varying float vA, vK;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      if (d > 0.5) discard;
      gl_FragColor = vec4(mix(uDust, uNavy, vK), smoothstep(0.5, 0.15, d) * vA);
    }`,
  transparent: true,
  depthWrite: false,
})

function particles() {
  const start = new Float32Array(N * 3)
  const cube = new Float32Array(N * 3)
  const rand = new Float32Array(N)
  const dust = new Float32Array(N)
  const h = CUBE / 2
  for (let i = 0; i < N; i++) {
    rand[i] = Math.random()
    dust[i] = i >= N * ON_Q ? 1 : 0 // surface points get their start on the "?" once its geometry exists (Hero)
    const r = Math.sqrt(Math.random()) * 5
    const th = Math.random() * Math.PI * 2
    start.set([Math.cos(th) * r, -2.3 + Math.random() ** 2 * 4.2, Math.sin(th) * r * 0.6], i * 3)
    // 12 edges = 3 axes × 4 sign pairs; the point slides along its edge's axis
    const e = i % 12, axis = e % 3, k = (e / 3) | 0
    const v = [0, 0, 0]
    v[axis] = (Math.random() * 2 - 1) * h
    v[(axis + 1) % 3] = k & 1 ? h : -h
    v[(axis + 2) % 3] = k & 2 ? h : -h
    cube.set(v, i * 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(start, 3))
  g.setAttribute('aCube', new THREE.BufferAttribute(cube, 3))
  g.setAttribute('aRand', new THREE.BufferAttribute(rand, 1))
  g.setAttribute('aDust', new THREE.BufferAttribute(dust, 1))
  return g
}
const ptsGeo = particles()
// the built cube: 12 matte white beams (they cast shadows) outlined in navy
const BEAM = 0.05
const beamsGeo = mergeGeometries(
  Array.from({ length: 12 }, (_, e) => {
    const axis = e % 3, k = (e / 3) | 0, h = CUBE / 2
    const size = [BEAM, BEAM, BEAM]; size[axis] = CUBE + BEAM
    const at = [0, 0, 0]; at[(axis + 1) % 3] = k & 1 ? h : -h; at[(axis + 2) % 3] = k & 2 ? h : -h
    return new THREE.BoxGeometry(...(size as [number, number, number])).translate(...(at as [number, number, number]))
  }),
)
const beamsMat = new THREE.MeshStandardMaterial({ color: PAPER, roughness: 0.85, transparent: true, opacity: 0 })
const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(CUBE + BEAM, CUBE + BEAM, CUBE + BEAM))
const edgesMat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0 })

const mouse = { x: 0, y: 0 }
const tan = new THREE.Vector3()
const v = new THREE.Vector3()

// p 0–0.10: the "?" (question) dissolves while its haze assembles a wireframe cube (build).
export function Hero() {
  const root = useRef<THREE.Group>(null!)
  const tilt = useRef<THREE.Group>(null!)
  const q = useRef<THREE.Group>(null!)
  probes.hero = { root, q }
  const cube = useRef<THREE.Group>(null!)
  const glyph = useRef<THREE.Mesh>(null!)
  const beams = useRef<THREE.Mesh>(null!)
  const rim = useRef<THREE.PointLight>(null!)
  // the transmission pass re-renders the scene every frame: mount the glass only while the hero is on screen
  const [live, setLive] = useState(true)
  const glass = useCallback((m: unknown) => dissolvable(m as THREE.Material | null), [])

  // Seed the surface points on the "?" mesh, in root space (Center shifts it by its bbox centre).
  useLayoutEffect(() => {
    const geo = glyph.current.geometry
    geo.computeBoundingBox()
    const c = geo.boundingBox!.getCenter(new THREE.Vector3())
    const sampler = new MeshSurfaceSampler(glyph.current).build()
    const pos = ptsGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < N * ON_Q; i++) {
      sampler.sample(v)
      pos.setXYZ(i, v.x - c.x, v.y - c.y, v.z - c.z)
    }
    pos.needsUpdate = true
  }, [])

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      mouse.x = (e.clientX / innerWidth) * 2 - 1
      mouse.y = -((e.clientY / innerHeight) * 2 - 1)
    }
    addEventListener('pointermove', onMove, { passive: true })
    return () => removeEventListener('pointermove', onMove)
  }, [])

  useFrame(({ camera, size, clock }, dt) => {
    const t = rig.t
    root.current.visible = t < 0.12
    if (root.current.visible !== live) setLive(root.current.visible)
    const u = Math.min(t, PARK) + AHEAD_M / LINE_LENGTH_M
    lineAt(u, root.current.position, tan).setY(2.5)
    root.current.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI
    // sun-yellow rim from behind and above the "?"; fades by intensity (hiding a light recompiles every shader)
    rim.current.position.copy(root.current.position).addScaledVector(tan, 2.2).setY(4.4)
    rim.current.intensity = 30 * (1 - ss(t, 0.06, 0.12))

    // mouse parallax: first-order damp, λ 3
    const tr = tilt.current.rotation
    tr.y = THREE.MathUtils.damp(tr.y, mouse.x * TILT, 3, dt)
    tr.x = THREE.MathUtils.damp(tr.x, -mouse.y * TILT * 0.8, 3, dt) // 4.8° + Float's ~1.1° stays inside the ±6° pitch guard

    const morph = ss(t, 0, 0.08)
    const dissolve = Math.max(1 - handoff.intro, ss(t, 0, 0.07))
    const time = clock.elapsedTime
    uDissolve.value = dissolve
    q.current.visible = dissolve < 1
    ptsMat.uniforms.uTime.value = time
    ptsMat.uniforms.uMorph.value = morph
    ptsMat.uniforms.uAlpha.value = handoff.intro
    // world-size points: px per metre at 1 m
    ptsMat.uniforms.uSize.value = (size.height * Math.min(devicePixelRatio, 1.5)) / (2 * Math.tan(THREE.MathUtils.degToRad(25)))
    // follow the "?"'s mouse tilt while the points still sit on it, then turn into the cube's pose
    cube.current.rotation.set(0.35 * morph + tilt.current.rotation.x * (1 - morph), 0.6 * morph + tilt.current.rotation.y * (1 - morph), 0)

    const dist = camera.position.distanceTo(root.current.position)
    edgesMat.opacity = beamsMat.opacity = ss(morph, 0.8, 1) * ss(dist, 1.5, 5)
    beams.current.visible = beamsMat.opacity > 0.01 // a transparent mesh still casts a full shadow

    // screen box of the "?" for the loader handoff
    v.copy(root.current.position).project(camera)
    heroAnchor.x = ((v.x + 1) / 2) * size.width
    heroAnchor.y = ((1 - v.y) / 2) * size.height
    heroAnchor.h = (Q_HEIGHT / (2 * dist * Math.tan(THREE.MathUtils.degToRad(25)))) * size.height
  })

  return (
    <>
    <pointLight ref={rim} color={hex(SUN)} intensity={0} distance={9} decay={2} />
    <group ref={root}>
      <group ref={tilt}>
        <Float speed={1} rotationIntensity={0.15} floatIntensity={0.3}>
          <group ref={q}>
            <Center>
              <Text3D ref={glyph} font="/fonts/sora-800-q.typeface.json" size={3} height={0.5} bevelEnabled bevelSize={0.04} bevelThickness={0.04} curveSegments={16} castShadow>
                ?
                {live && (
                  <MeshTransmissionMaterial
                    ref={glass}
                    transmission={1}
                    thickness={0.6}
                    roughness={0.15}
                    chromaticAberration={0.02}
                    ior={1.3}
                    color={PAPER}
                    resolution={isMobile ? 256 : 512}
                    samples={isMobile ? 4 : 10}
                  />
                )}
              </Text3D>
            </Center>
          </group>
        </Float>
      </group>
      <group ref={cube}>
        <points geometry={ptsGeo} material={ptsMat} frustumCulled={false} />
        <mesh ref={beams} geometry={beamsGeo} material={beamsMat} castShadow />
        <lineSegments geometry={edgesGeo} material={edgesMat} />
      </group>
    </group>
    </>
  )
}
