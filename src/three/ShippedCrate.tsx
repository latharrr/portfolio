import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard, ContactShadows, RoundedBox, Text } from '@react-three/drei'
import plex from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff?url'
import gsap from 'gsap'
import { CRATE, CRATE_SIZE as S, CRATE_YAW, END_DIR, rig } from './CameraRig'
import { useStore } from '../store/useStore'
import { sfx } from '../lib/sound'
import { prefersReducedMotion } from '../lib/useReducedMotion'
import { COBALT, GOLD, INK, hex, lin, roomAt } from '../styles/palette'

// Finale: pale birch crate with an ink "SHIPPED 2026" stencil, lid ajar with coral→gold light (the room colour). At p ≥ 0.97 it ships: the lid
// lifts and tips back, the warm shaft rises, 300 gold motes lift and drift, a solid cobalt ✓ rises.
// Scrolling back reverses it.
const OPEN_AT = 0.97
const BODY_H = S * 0.84
const GAP = 0.14 // lid lift: the warm light escapes through this
const BACK = CRATE.clone().addScaledVector(END_DIR, 1.8).setY(S + 1.6)
// pale birch, almost Paper, with a little self-light so the orange room light doesn't turn it orange too
const metal = new THREE.MeshStandardMaterial({ color: '#F4EEE4', emissive: '#F4EEE4', emissiveIntensity: 0.3, roughness: 0.6 })
const seam = new THREE.MeshStandardMaterial({ color: '#DCCFBA', roughness: 0.75 }) // plank bands
const NAVY = '#1B2440' // stencil + corner brackets
const bracket = new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.4, metalness: 0.6 })
// ✓ outline: a fatter white tube drawn back-faces only, so a thin rim shows round the cobalt mark
const tickRim = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(0.84), side: THREE.BackSide, transparent: true, opacity: 0 })
// Glow kept to ≤ 1.5× white (half the old 3×), so with the finale bloom threshold (Effects.tsx) it never clips.
const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(), toneMapped: false }) // room colour ×1.5, per frame
// cobalt self-light keeps the mark cobalt under the golden-hour key and the warm spill (lit alone it reads brown)
const tick = new THREE.MeshStandardMaterial({ color: '#05070d', emissive: hex(COBALT), emissiveIntensity: 1.4, roughness: 0.5, transparent: true, opacity: 0 })

// Light shaft rising out of the gap: bright at the lid, gone at the top, soft where seen edge-on.
const spill = new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color() }, uGain: { value: 0.105 } },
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

// 300 dust motes: burst up and out with uBurst (0→1), then drift on uTime. Warm grey, normal blending, size-attenuated.
const N = 300
const sparkGeo = (() => {
  const g = new THREE.BufferGeometry()
  const r = new Float32Array(N * 4).map(() => Math.random())
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
  g.setAttribute('aR', new THREE.BufferAttribute(r, 4))
  return g
})()
const sparks = new THREE.ShaderMaterial({
  uniforms: { uBurst: { value: 0 }, uTime: { value: 0 }, uDust: { value: new THREE.Color(hex(GOLD)) } },
  vertexShader: /* glsl */ `
    attribute vec4 aR; uniform float uBurst; uniform float uTime; varying float vA;
    void main() {
      float a = aR.x * 6.2832, r = 0.15 + aR.y * 0.9, h = 0.6 + aR.z * 2.6;
      float b = 1.0 - pow(1.0 - uBurst, 3.0);
      vec3 p = vec3(cos(a) * r * b, h * b, sin(a) * r * b);
      p += vec3(sin(uTime * 0.6 + aR.w * 9.0), 0.0, cos(uTime * 0.5 + aR.x * 7.0)) * 0.12 * b;
      p.y += mod(uTime * 0.08 * (0.5 + aR.w), 0.6) * b;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = (2.0 + aR.w * 3.0) * 6.0 / -mv.z;
      vA = smoothstep(0.0, 0.08, uBurst) * (0.35 + 0.65 * aR.z) * (1.0 - 0.5 * smoothstep(0.6, 1.0, uBurst));
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uDust; varying float vA;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      gl_FragColor = vec4(uDust, 0.7 * vA * smoothstep(0.5, 0.1, d));
      #include <colorspace_fragment>
    }`,
  transparent: true,
  depthWrite: false,
})

// ✓ as a tube along two strokes (no loaded font carries the glyph).
const checkGeo = (() => {
  const path = new THREE.CurvePath<THREE.Vector3>()
  const [a, b, c] = [new THREE.Vector3(-0.24, 0.02, 0), new THREE.Vector3(-0.07, -0.16, 0), new THREE.Vector3(0.26, 0.22, 0)]
  path.add(new THREE.LineCurve3(a, b))
  path.add(new THREE.LineCurve3(b, c))
  return [new THREE.TubeGeometry(path, 48, 0.05, 12, false), new THREE.TubeGeometry(path, 48, 0.066, 12, false)]
})()

const bands = [0.12, BODY_H / 2, BODY_H - 0.06] // seam heights on the body
const reduced = prefersReducedMotion()

export function ShippedCrate() {
  const hinge = useRef<THREE.Group>(null)
  const shaft = useRef<THREE.Mesh>(null)
  const check = useRef<THREE.Group>(null)
  const l0 = useRef<THREE.PointLight>(null!)
  const l1 = useRef<THREE.PointLight>(null!)
  const open = useRef(false)
  // One timeline: played when the camera passes OPEN_AT, reversed when it comes back.
  const tl = useMemo(() => gsap.timeline({ paused: true }), [])
  useEffect(() => {
    const h = hinge.current!, sh = shaft.current!, ck = check.current!
    tl.to(h.position, { y: '+=0.4', duration: 0.9, ease: 'expo.out' }, 0)
      .to(h.rotation, { x: THREE.MathUtils.degToRad(25), duration: 0.9, ease: 'expo.out' }, 0)
      .to(sh.scale, { y: 2.6, duration: 1.2, ease: 'expo.out' }, 0.1)
      .to(spill.uniforms.uGain, { value: 0.16, duration: 1.2, ease: 'expo.out' }, 0.1)
      .to(sparks.uniforms.uBurst, { value: 1, duration: 2.4, ease: 'expo.out' }, 0.2)
      .to(ck.position, { y: BODY_H + 0.95, duration: 1.1, ease: 'expo.out' }, 0.35)
      .to([tick, tickRim], { opacity: 1, duration: 0.5 }, 0.35)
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
    const room = lin(roomAt(rig.t).room) // golden hour: coral → gold toward the end
    spill.uniforms.uColor.value.setRGB(...room)
    warm.color.setRGB(...room).multiplyScalar(1.5)
    l0.current.color.setRGB(...room)
    // soft pulse once settled
    check.current!.scale.setScalar(tl.progress() >= 1 && !reduced ? 1 + Math.sin(performance.now() / 420) * 0.06 : 1)
  })
  useEffect(() => () => useStore.setState({ shipped: false }), [])
  return (
    <group position={[CRATE.x, 0, CRATE.z]} rotation={[0, CRATE_YAW, 0]}>
      <RoundedBox args={[S, BODY_H, S]} radius={0.05} smoothness={3} position-y={BODY_H / 2} material={metal} castShadow receiveShadow />
      <ContactShadows position-y={0.012} scale={S * 2.2} resolution={256} far={1.2} blur={2.4} opacity={0.6} frames={1} />
      {/* stencil on the two faces the camera sees (-z, +x in crate space) */}
      {([[0, -S / 2 - 0.004, Math.PI], [S / 2 + 0.004, 0, Math.PI / 2]] as const).map(([x, z, ry]) => (
        <Text key={ry} font={plex} fontSize={0.13} letterSpacing={0.12} lineHeight={1.2} textAlign="center" color={NAVY} position={[x, BODY_H * 0.3, z]} rotation-y={ry}>
          {'SHIPPED\n2026'}
        </Text>
      ))}
      {/* navy metal caps on the body's 8 corners */}
      {[0.09, BODY_H - 0.09].flatMap((y) => [-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
        <mesh key={`${y}${sx}${sz}`} position={[sx * (S / 2 - 0.08), y, sz * (S / 2 - 0.08)]} material={bracket} castShadow>
          <boxGeometry args={[0.18, 0.18, 0.18]} />
        </mesh>
      ))))}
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
          <RoundedBox args={[S * 1.03, 0.16, S * 1.03]} radius={0.04} smoothness={3} position-y={0.08} material={metal} castShadow receiveShadow />
          <mesh position-y={0.012} material={seam}>
            <boxGeometry args={[S * 1.03 + 0.012, 0.016, S * 1.03 + 0.012]} />
          </mesh>
        </group>
      </group>
      <mesh ref={shaft} position-y={BODY_H + GAP / 2} geometry={shaftGeo} material={spill} />
      <points position-y={BODY_H} geometry={sparkGeo} material={sparks} frustumCulled={false} />
      <group ref={check} position={[0.6, BODY_H - 0.2, -0.6]}>{/* over the corner nearest the camera: the tipped lid hides anything above the middle */}
        <Billboard>
          <mesh geometry={checkGeo[0]} material={tick} castShadow />
          <mesh geometry={checkGeo[1]} material={tickRim} />
        </Billboard>
      </group>
      <pointLight ref={l0} position-y={BODY_H + 0.5} intensity={2.1} distance={6} />
      <pointLight position={BACK.clone().sub(CRATE).setY(S + 1.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), -CRATE_YAW)} ref={l1} color="#FFE6BF" intensity={28} distance={10} />{/* sun rim from behind */}
    </group>
  )
}
