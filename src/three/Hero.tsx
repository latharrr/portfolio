import { useCallback, useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Center, Float, Text3D } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { PAPER, SUN, hex, roomOwn } from '../styles/palette'
import { panel } from './Corridor'
import { LINE_LENGTH_M } from '../data/content'
import { handoff, heroAnchor } from '../lib/handoff'
import { lineAt, probes, rig } from './CameraRig'

const AHEAD_M = 10 // the "?" rides this far ahead of the camera…
const PARK = 0.06 // …until here; then it stays put and the camera flies through the cube
const Q_HEIGHT = 2.1 // m, Sora 800 "?" at size 3
const CUBE = 2.4
const N = 400 // dust motes, all behind/around the "?" (never over its silhouette)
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

// Solid matte Paper "?" with a noise-threshold dissolve and a thin sun-yellow fresnel rim patched in.
const uDissolve = { value: 1 }
const uRim = { value: new THREE.Color(hex(SUN)).multiplyScalar(1.6) }
function dissolvable(m: THREE.Material | null) {
  if (!m || m.userData.dz) return
  const base = m.onBeforeCompile.bind(m)
  m.onBeforeCompile = (sh, r) => {
    base(sh, r)
    sh.uniforms.uDissolve = uDissolve
    sh.uniforms.uRim = uRim
    sh.vertexShader = 'varying vec3 vDzP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDzP = position;')
    sh.fragmentShader =
      'uniform float uDissolve; uniform vec3 uRim; varying vec3 vDzP;\n' + NOISE +
      sh.fragmentShader
        .replace('void main() {', 'void main() {\n  if (dzFbm(vDzP * 1.6) - mix(-0.05, 1.05, uDissolve) < 0.0) discard;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += uRim * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 4.0);')
  }
  m.customProgramCacheKey = () => 'q-dissolve'
  m.userData.dz = true
  m.needsUpdate = true
}

// 400 sun-yellow dust motes in one draw call, 1–2 px at 50%, drifting in a shell behind the "?"; all tween onto the cube's edges.
const ptsMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uMorph: { value: 0 }, uAlpha: { value: 0 }, uSize: { value: 60 }, uDust: { value: new THREE.Color(hex(SUN)) } },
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
      // dust is 1–2 px; on the cube the points grow to world size
      float px = uSize * mix(0.035, 0.05, k) * (0.6 + aRand) / -mv.z;
      gl_PointSize = mix(clamp(px, 1.0, 2.0), max(px, 1.5), k);
      vA = uAlpha * mix(0.5, 0.9, k) * (0.5 + 0.5 * aRand) * smoothstep(1.0, 4.0, -mv.z);
      vK = k;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uDust;
    varying float vA, vK;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      if (d > 0.5) discard;
      gl_FragColor = vec4(uDust, smoothstep(0.5, 0.15, d) * vA);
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
    dust[i] = 1
    // a shell behind the "?" (local −z is away from the camera), wider than the glyph so motes ring its outline
    const r = 1.6 + Math.sqrt(Math.random()) * 3
    const th = Math.random() * Math.PI * 2
    start.set([Math.cos(th) * r, Math.sin(th) * r * 0.8, -0.6 - Math.random() * 2.4], i * 3)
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
// the built cube: 12 matte Paper beams (they cast shadows) outlined in sun yellow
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
// The "?"'s dot (cut from the font file) as a plinth in its exact box (glyph x 218-501, y 0-242 at 3 mm/unit, + the
// 4 cm text bevel): two blocks chamfered 5 cm on every edge, and in the V-groove between them a glowing core in the
// home arch's panel colour, the arches' light strip in miniature.
function block(w: number, h: number, d: number, y: number, b = 0.05) {
  const [x, t, c] = [w / 2 - b, h / 2 - b, b * 0.6]
  const s = new THREE.Shape().moveTo(-x + c, -t).lineTo(x - c, -t).lineTo(x, -t + c).lineTo(x, t - c).lineTo(x - c, t).lineTo(-x + c, t).lineTo(-x, t - c).lineTo(-x, -t + c)
  return new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 1 }).translate(1.0785, y, 0.25 - (d - 2 * b) / 2)
}
const [PW, PD, GAP_Y, GAP] = [0.929, 0.58, 0.54, 0.024] // plinth spans y -0.04 to 0.766
const plinthGeo = mergeGeometries([block(PW, GAP_Y + 0.04, PD, (GAP_Y - 0.04) / 2), block(PW, 0.766 - GAP_Y - GAP, PD, (0.766 + GAP_Y + GAP) / 2)])
const seamGeo = new THREE.BoxGeometry(PW - 0.05, GAP + 0.05, PD - 0.05).translate(1.0785, GAP_Y + GAP / 2, 0.25)
const seamMat = new THREE.MeshBasicMaterial({ color: panel(roomOwn(0)), toneMapped: false })
const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(CUBE + BEAM, CUBE + BEAM, CUBE + BEAM))
const edgesMat = new THREE.LineBasicMaterial({ color: hex(SUN), transparent: true, opacity: 0 })
// a setting-sun glow disc behind the "?": radial falloff, 40% at the core
const glowMat = new THREE.ShaderMaterial({
  uniforms: { uC: { value: new THREE.Color(hex(SUN)) }, uA: { value: 0 } },
  vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 uC; uniform float uA; varying vec2 vU; void main() { float d = length(vU - 0.5) * 2.0; gl_FragColor = vec4(uC, uA * 0.4 * smoothstep(1.0, 0.55, d)); }',
  transparent: true,
  depthWrite: false,
  toneMapped: false,
})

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
  const beams = useRef<THREE.Mesh>(null!)
  const rim = useRef<THREE.PointLight>(null!)
  const solid = useCallback((m: unknown) => dissolvable(m as THREE.Material | null), [])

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
    glowMat.uniforms.uA.value = handoff.intro * (1 - dissolve)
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
              <Text3D font="/fonts/sora-800-q.typeface.json" size={3} height={0.5} bevelEnabled bevelSize={0.04} bevelThickness={0.04} curveSegments={16} castShadow>
                ?
                <meshStandardMaterial ref={solid} color={PAPER} emissive={PAPER} emissiveIntensity={0.55} roughness={0.9} />
              </Text3D>
              <mesh geometry={plinthGeo} castShadow>
                <meshStandardMaterial ref={solid} color={PAPER} emissive={PAPER} emissiveIntensity={0.55} roughness={0.9} />
              </mesh>
              <mesh geometry={seamGeo} material={seamMat} ref={(m) => dissolvable(m?.material as THREE.Material)} />
            </Center>
          </group>
        </Float>
      </group>
      <mesh material={glowMat} position-z={-1.2} renderOrder={-1}>
        <planeGeometry args={[6.4, 6.4]} />
      </mesh>
      <group ref={cube}>
        <points geometry={ptsGeo} material={ptsMat} frustumCulled={false} />
        <mesh ref={beams} geometry={beamsGeo} material={beamsMat} castShadow />
        <lineSegments geometry={edgesGeo} material={edgesMat} />
      </group>
    </group>
    </>
  )
}
