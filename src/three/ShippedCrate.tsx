import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard, RoundedBox } from '@react-three/drei'
import gsap from 'gsap'
import { CRATE, CRATE_SIZE as S, CRATE_YAW, END_DIR, rig } from './CameraRig'
import { useStore } from '../store/useStore'
import { sfx } from '../lib/sound'
import { prefersReducedMotion } from '../lib/useReducedMotion'

// Finale: dark metal crate, green seams, lid ajar with warm light. At p ≥ 0.97 it ships: the lid lifts and tips back,
// the light shaft rises, 300 sparks burst and drift, a green ✓ rises and pulses. Scrolling back reverses it.
const OPEN_AT = 0.97
const BODY_H = S * 0.84
const GAP = 0.14 // lid lift: the warm light escapes through this
const BACK = CRATE.clone().addScaledVector(END_DIR, 1.8).setY(S + 1.6)
const metal = new THREE.MeshStandardMaterial({ color: '#14171f', roughness: 0.4, metalness: 0.85, envMapIntensity: 1.4 })
const seam = new THREE.MeshBasicMaterial({ color: new THREE.Color('#7cff4f').multiplyScalar(2.2), toneMapped: false })
// Glow kept to ≤ 1.5× white (half the old 3×), so with the finale bloom threshold (Effects.tsx) it never clips.
const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb86b').multiplyScalar(1.5), toneMapped: false })
const tick = new THREE.MeshBasicMaterial({ color: new THREE.Color('#7cff4f').multiplyScalar(1.4), toneMapped: false, transparent: true, opacity: 0 })

// Light shaft rising out of the gap: bright at the lid, gone at the top, soft where seen edge-on.
const spill = new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color('#ffb86b') }, uGain: { value: 0.105 } },
  vertexShader: /* glsl */ `
    varying float vA;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      float facing = abs(dot(normalize(mat3(modelMatrix) * normal), normalize(cameraPosition - wp.xyz)));
      vA = facing * facing * pow(1.0 - uv.y, 2.0);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; uniform float uGain; varying float vA;
    void main() { gl_FragColor = vec4(uColor * vA * uGain, 1.0); }`,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
})
const shaftGeo = new THREE.CylinderGeometry(S * 0.85, S * 0.62, 1.6, 32, 1, true).translate(0, 0.8, 0) // grows up from the lid

// 300 sparks: burst up and out with uBurst (0→1), then drift on uTime. Additive, size-attenuated.
const N = 300
const sparkGeo = (() => {
  const g = new THREE.BufferGeometry()
  const r = new Float32Array(N * 4).map(() => Math.random())
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
  g.setAttribute('aR', new THREE.BufferAttribute(r, 4))
  return g
})()
const sparks = new THREE.ShaderMaterial({
  uniforms: { uBurst: { value: 0 }, uTime: { value: 0 } },
  vertexShader: /* glsl */ `
    attribute vec4 aR; uniform float uBurst; uniform float uTime; varying float vA; varying float vG;
    void main() {
      float a = aR.x * 6.2832, r = 0.15 + aR.y * 0.9, h = 0.6 + aR.z * 2.6;
      float b = 1.0 - pow(1.0 - uBurst, 3.0);
      vec3 p = vec3(cos(a) * r * b, h * b, sin(a) * r * b);
      p += vec3(sin(uTime * 0.6 + aR.w * 9.0), 0.0, cos(uTime * 0.5 + aR.x * 7.0)) * 0.12 * b;
      p.y += mod(uTime * 0.08 * (0.5 + aR.w), 0.6) * b;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = (2.0 + aR.w * 3.0) * 6.0 / -mv.z;
      vA = smoothstep(0.0, 0.08, uBurst) * (0.35 + 0.65 * aR.z) * (1.0 - 0.5 * smoothstep(0.6, 1.0, uBurst));
      vG = step(0.8, aR.y);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    varying float vA; varying float vG;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      vec3 c = mix(vec3(1.0, 0.72, 0.42), vec3(0.49, 1.0, 0.31), vG);
      gl_FragColor = vec4(c * vA * smoothstep(0.5, 0.1, d), 1.0);
    }`,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
})

// ✓ as a tube along two strokes (no loaded font carries the glyph).
const checkGeo = (() => {
  const path = new THREE.CurvePath<THREE.Vector3>()
  const [a, b, c] = [new THREE.Vector3(-0.24, 0.02, 0), new THREE.Vector3(-0.07, -0.16, 0), new THREE.Vector3(0.26, 0.22, 0)]
  path.add(new THREE.LineCurve3(a, b))
  path.add(new THREE.LineCurve3(b, c))
  return new THREE.TubeGeometry(path, 48, 0.035, 8, false)
})()

const bands = [0.12, BODY_H / 2, BODY_H - 0.06] // seam heights on the body
const reduced = prefersReducedMotion()

export function ShippedCrate() {
  const hinge = useRef<THREE.Group>(null)
  const shaft = useRef<THREE.Mesh>(null)
  const check = useRef<THREE.Group>(null)
  const open = useRef(false)
  // One timeline: played when the camera passes OPEN_AT, reversed when it comes back.
  const tl = useMemo(() => gsap.timeline({ paused: true }), [])
  useEffect(() => {
    const h = hinge.current!, sh = shaft.current!, ck = check.current!
    tl.to(h.position, { y: '+=0.4', duration: 0.9, ease: 'expo.out' }, 0)
      .to(h.rotation, { x: THREE.MathUtils.degToRad(25), duration: 0.9, ease: 'expo.out' }, 0)
      .to(sh.scale, { y: 2.6, duration: 1.2, ease: 'power2.out' }, 0.1)
      .to(spill.uniforms.uGain, { value: 0.16, duration: 1.2, ease: 'power2.out' }, 0.1)
      .to(sparks.uniforms.uBurst, { value: 1, duration: 2.4, ease: 'power2.out' }, 0.2)
      .to(ck.position, { y: BODY_H + 1.35, duration: 1.1, ease: 'back.out(1.6)' }, 0.35)
      .to(tick, { opacity: 1, duration: 0.5 }, 0.35)
    return () => void tl.revert()
  }, [tl])
  useFrame((_, dt) => {
    const want = rig.t >= OPEN_AT
    if (want !== open.current) {
      open.current = want
      tl.timeScale(reduced ? 100 : want ? 1 : 1.6)[want ? 'play' : 'reverse']()
      useStore.setState({ shipped: want })
      if (want) sfx('open')
    }
    if (tl.progress() > 0) sparks.uniforms.uTime.value += dt
    // soft pulse once settled
    check.current!.scale.setScalar(tl.progress() >= 1 && !reduced ? 1 + Math.sin(performance.now() / 420) * 0.06 : 1)
  })
  useEffect(() => () => useStore.setState({ shipped: false }), [])
  return (
    <group position={[CRATE.x, 0, CRATE.z]} rotation={[0, CRATE_YAW, 0]}>
      <RoundedBox args={[S, BODY_H, S]} radius={0.05} smoothness={3} position-y={BODY_H / 2} material={metal} />
      {bands.map((y) => (
        <mesh key={y} position-y={y} material={seam}>
          <boxGeometry args={[S + 0.012, 0.018, S + 0.012]} />
        </mesh>
      ))}
      {/* glowing core seen through the gap */}
      <mesh position-y={BODY_H + GAP / 2} material={warm}>
        <boxGeometry args={[S - 0.08, GAP, S - 0.08]} />
      </mesh>
      {/* lid hinged on its far edge (+z, away from the camera's corner): lifts 0.4 m and tips 25° up at the front */}
      <group ref={hinge} position={[0, BODY_H + GAP, (S * 1.03) / 2]}>
        <group position-z={(-S * 1.03) / 2} rotation={[0.035, 0.08, -0.05]}>
          <RoundedBox args={[S * 1.03, 0.16, S * 1.03]} radius={0.04} smoothness={3} position-y={0.08} material={metal} />
          <mesh position-y={0.012} material={seam}>
            <boxGeometry args={[S * 1.03 + 0.012, 0.016, S * 1.03 + 0.012]} />
          </mesh>
        </group>
      </group>
      <mesh ref={shaft} position-y={BODY_H + GAP / 2} geometry={shaftGeo} material={spill} />
      <points position-y={BODY_H} geometry={sparkGeo} material={sparks} frustumCulled={false} />
      <group ref={check} position-y={BODY_H - 0.2}>
        <Billboard>
          <mesh geometry={checkGeo} material={tick} />
        </Billboard>
      </group>
      <pointLight position-y={BODY_H + 0.5} color="#ffb86b" intensity={2.1} distance={6} />
      <pointLight position={BACK.clone().sub(CRATE).setY(S + 1.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), -CRATE_YAW)} color="#ffb86b" intensity={20} distance={10} />
    </group>
  )
}
