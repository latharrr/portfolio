import { useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Center, Float, Text3D } from '@react-three/drei'
import * as THREE from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import { LINE_LENGTH_M } from '../data/content'
import { handoff, heroAnchor } from '../lib/handoff'
import { lineAt, probes, rig } from './CameraRig'

const AHEAD_M = 10 // the "?" rides this far ahead of the camera…
const PARK = 0.06 // …until here; then it stays put and the camera flies through the cube
const Q_HEIGHT = 2.1 // m, Sora 800 "?" at size 3
const CUBE = 2.4
const N = 4000
const ON_Q = 0.7 // share of points that hug the "?" surface; the rest is sparse dust
const TILT = THREE.MathUtils.degToRad(6)
const ss = THREE.MathUtils.smoothstep // (x, min, max)

const NOISE = /* glsl */ `
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vnoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { return (vnoise(p) * 0.5 + vnoise(p * 2.03) * 0.25 + vnoise(p * 4.01) * 0.125) / 0.875; }
`

// Dark glass body, accent fresnel rim, drifting noise sheen; noise-threshold dissolve with a glowing edge.
const qMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uDissolve: { value: 1 }, uAccent: { value: new THREE.Color('#7cff4f') } },
  vertexShader: /* glsl */ `
    varying vec3 vN, vV, vP;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vP = position; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime, uDissolve; uniform vec3 uAccent;
    varying vec3 vN, vV, vP;
    ${NOISE}
    void main() {
      float edge = fbm(vP * 1.6) - mix(-0.05, 1.05, uDissolve);
      if (edge < 0.0) discard;
      vec3 n = normalize(vN);
      float fres = pow(1.0 - abs(dot(n, vV)), 3.0);
      vec3 body = vec3(0.006, 0.008, 0.014) + vec3(0.02, 0.03, 0.05) * max(dot(n, normalize(vec3(-0.3, 0.8, 0.5))), 0.0);
      float sheen = smoothstep(0.62, 0.8, fbm(vP * 0.7 + vec3(0.0, uTime * 0.22, uTime * 0.08)));
      vec3 col = body + uAccent * fres * 1.8 + vec3(0.55, 0.65, 0.8) * sheen * (0.05 + 0.4 * fres);
      col += uAccent * 5.0 * (1.0 - smoothstep(0.0, 0.05, edge)) * step(0.001, uDissolve);
      gl_FragColor = vec4(col, 1.0);
    }`,
})

// 4k points in one draw call: 70% cling to the "?" surface, 30% drift as dust; all tween, particle by particle, onto the cube's edges.
const ptsMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uMorph: { value: 0 }, uAlpha: { value: 0 }, uSize: { value: 60 } },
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
      vA = min(1.0, px * px / 2.25) * uAlpha * mix(mix(0.6, 0.3, aDust), 1.0, k) * (0.4 + 0.6 * aRand) * smoothstep(1.0, 4.0, -mv.z);
      vK = k;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    varying float vA, vK;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      if (d > 0.5) discard;
      vec3 col = mix(vec3(1.0, 0.72, 0.42) * 0.55, vec3(0.49, 1.0, 0.31) * 1.2, vK);
      gl_FragColor = vec4(col * smoothstep(0.5, 0.0, d) * vA, 1.0);
    }`,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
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
const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(CUBE, CUBE, CUBE))
const edgesMat = new THREE.LineBasicMaterial({ color: new THREE.Color('#7cff4f').multiplyScalar(1.2), transparent: true, opacity: 0, toneMapped: false })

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
    const u = Math.min(t, PARK) + AHEAD_M / LINE_LENGTH_M
    lineAt(u, root.current.position, tan).setY(2.5)
    root.current.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI

    // mouse parallax: first-order damp, λ 3
    const tr = tilt.current.rotation
    tr.y = THREE.MathUtils.damp(tr.y, mouse.x * TILT, 3, dt)
    tr.x = THREE.MathUtils.damp(tr.x, -mouse.y * TILT * 0.8, 3, dt) // 4.8° + Float's ~1.1° stays inside the ±6° pitch guard

    const morph = ss(t, 0, 0.08)
    const dissolve = Math.max(1 - handoff.intro, ss(t, 0, 0.07))
    const time = clock.elapsedTime
    qMat.uniforms.uTime.value = time
    qMat.uniforms.uDissolve.value = dissolve
    q.current.visible = dissolve < 1
    ptsMat.uniforms.uTime.value = time
    ptsMat.uniforms.uMorph.value = morph
    ptsMat.uniforms.uAlpha.value = handoff.intro
    // world-size points: px per metre at 1 m
    ptsMat.uniforms.uSize.value = (size.height * Math.min(devicePixelRatio, 1.5)) / (2 * Math.tan(THREE.MathUtils.degToRad(25)))
    // follow the "?"'s mouse tilt while the points still sit on it, then turn into the cube's pose
    cube.current.rotation.set(0.35 * morph + tilt.current.rotation.x * (1 - morph), 0.6 * morph + tilt.current.rotation.y * (1 - morph), 0)

    const dist = camera.position.distanceTo(root.current.position)
    edgesMat.opacity = ss(morph, 0.8, 1) * ss(dist, 1.5, 5)

    // screen box of the "?" for the loader handoff
    v.copy(root.current.position).project(camera)
    heroAnchor.x = ((v.x + 1) / 2) * size.width
    heroAnchor.y = ((1 - v.y) / 2) * size.height
    heroAnchor.h = (Q_HEIGHT / (2 * dist * Math.tan(THREE.MathUtils.degToRad(25)))) * size.height
  })

  return (
    <group ref={root}>
      <group ref={tilt}>
        <Float speed={1} rotationIntensity={0.15} floatIntensity={0.3}>
          <group ref={q}>
            <Center>
              <Text3D ref={glyph} font="/fonts/sora-800-q.typeface.json" size={3} height={0.5} bevelEnabled bevelSize={0.04} bevelThickness={0.04} curveSegments={16} material={qMat}>
                ?
              </Text3D>
            </Center>
          </group>
        </Float>
      </group>
      <group ref={cube}>
        <points geometry={ptsGeo} material={ptsMat} frustumCulled={false} />
        <lineSegments geometry={edgesGeo} material={edgesMat} />
      </group>
    </group>
  )
}
