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

// Finale: pale birch crate with an ink "SHIPPED 2026" stencil, lid hinged on its far edge and ajar with coral→gold light (the room
// colour). At p ≥ 0.97 it ships: the lid swings back, the warm shaft rises, 300 gold motes lift and drift, a solid cobalt ✓ rises.
// While the email is hovered or copied (`sealed`) the lid slams shut, the shaft dies and a SHIPPED stamp lands on the lid.
// Scrolling back / leaving the email reverses each.
const OPEN_AT = 0.97
const BODY_H = S * 0.84
const GAP = 0.14 // warm core above the body: seen through the ajar lid's front gap
const AJAR = THREE.MathUtils.degToRad(6)
const OPEN = THREE.MathUtils.degToRad(105) // past upright: the lid stands behind the crate, clear of the shaft and ✓
const BACK = CRATE.clone().addScaledVector(END_DIR, 1.8).setY(S + 1.6)
// pale birch, almost Paper, with a little self-light so the orange room light doesn't turn it orange too
const metal = new THREE.MeshStandardMaterial({ color: '#F4EEE4', emissive: '#F4EEE4', emissiveIntensity: 0.3, roughness: 0.6 })
const seam = new THREE.MeshStandardMaterial({ color: '#DCCFBA', roughness: 0.75 }) // plank bands
const NAVY = '#1B2440' // stencil
// brushed steel corner brackets and hinge barrels; given the env map directly (useFrame) so this 4 applies, not the scene's 0.12, which leaves metal near black
const bracket = new THREE.MeshStandardMaterial({ color: '#C3C9D1', roughness: 0.45, metalness: 0.9, envMapIntensity: 4 })
// rubber-stamp ink: cobalt like the ✓, faded in as the stamp lands
const ink = new THREE.MeshBasicMaterial({ color: hex(COBALT), transparent: true, opacity: 0, depthWrite: false, toneMapped: false })
const stampFrame = (() => {
  const [w, h, t] = [0.98, 0.34, 0.035]
  const s = new THREE.Shape().moveTo(-w / 2, -h / 2).lineTo(w / 2, -h / 2).lineTo(w / 2, h / 2).lineTo(-w / 2, h / 2)
  s.holes.push(new THREE.Path().moveTo(-w / 2 + t, -h / 2 + t).lineTo(-w / 2 + t, h / 2 - t).lineTo(w / 2 - t, h / 2 - t).lineTo(w / 2 - t, -h / 2 + t))
  return new THREE.ShapeGeometry(s)
})()
// ✓ outline: a fatter white tube drawn back-faces only, so a thin rim shows round the cobalt mark
const tickRim = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(0.84), side: THREE.BackSide, transparent: true, opacity: 0 })
// Glow kept to ≤ 1.35× white (half the old 3×), so with the finale bloom threshold (Effects.tsx) it never clips.
const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(), toneMapped: false }) // room colour ×1.35, per frame
// cobalt self-light keeps the mark cobalt under the golden-hour key and the warm spill (lit alone it reads brown)
const tick = new THREE.MeshStandardMaterial({ color: '#05070d', emissive: hex(COBALT), emissiveIntensity: 1.26, roughness: 0.5, transparent: true, opacity: 0 })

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
  const stamp = useRef<THREE.Group>(null)
  const open = useRef(false)
  const sealed = useRef(false)
  // 0→1 drivers: the lid angle and shaft are mixed from these per frame, so the two timelines never fight over a property
  const st = useMemo(() => ({ lid: 0, shaft: 0, seal: 0 }), [])
  // ship: played when the camera passes OPEN_AT, reversed when it comes back. seal: on email hover/copy.
  const [tl, seal] = useMemo(() => [gsap.timeline({ paused: true }), gsap.timeline({ paused: true })], [])
  useEffect(() => {
    const ck = check.current!, sp = stamp.current!
    tl.to(st, { lid: 1, duration: 0.9, ease: 'expo.out' }, 0)
      .to(st, { shaft: 1, duration: 1.2, ease: 'expo.out' }, 0.1)
      .to(sparks.uniforms.uBurst, { value: 1, duration: 2.4, ease: 'expo.out' }, 0.2)
      .to(ck.position, { y: BODY_H + 0.95, duration: 1.1, ease: 'expo.out' }, 0.35)
      .to([tick, tickRim], { opacity: 1, duration: 0.5 }, 0.35)
    // the lid slams (accelerating in), then the stamp drops from 1.7× onto it and the ink takes
    seal.to(st, { seal: 1, duration: 0.32, ease: 'power3.in' }, 0)
      .fromTo(sp.scale, { x: 1.7, y: 1.7, z: 1.7 }, { x: 1, y: 1, z: 1, duration: 0.2, ease: 'power4.in' }, 0.36)
      .fromTo(ink, { opacity: 0 }, { opacity: 0.92, duration: 0.2, ease: 'power2.in' }, 0.36)
      .call(() => void (sealed.current && sfx('click')), undefined, 0.56)
    return () => void (tl.revert(), seal.revert())
  }, [tl, seal, st])
  useFrame(({ scene }, dt) => {
    if (bracket.envMap !== scene.environment) (bracket.envMap = scene.environment), (bracket.needsUpdate = true)
    const want = rig.t >= OPEN_AT
    if (want !== open.current) {
      open.current = want
      tl.timeScale(reduced ? 100 : want ? 1 : 1.6)[want ? 'play' : 'reverse']()
      useStore.setState({ shipped: want })
      if (want) sfx('open')
    }
    const shut = useStore.getState().sealed && want
    if (shut !== sealed.current) (sealed.current = shut), seal.timeScale(reduced ? 100 : shut ? 1 : 1.4)[shut ? 'play' : 'reverse']()
    hinge.current!.rotation.x = THREE.MathUtils.lerp(AJAR, OPEN, st.lid) * (1 - st.seal)
    shaft.current!.scale.y = Math.max(1e-3, (1 + 1.6 * st.shaft) * (1 - st.seal))
    spill.uniforms.uGain.value = (0.105 + 0.055 * st.shaft) * (1 - st.seal)
    if (tl.progress() > 0) sparks.uniforms.uTime.value += dt
    const room = lin(roomAt(rig.t).room) // golden hour: coral → gold toward the end
    spill.uniforms.uColor.value.setRGB(...room)
    warm.color.setRGB(...room).multiplyScalar(1.35)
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
      {/* lid on a hinge along the body's far top edge (+z, away from the camera's corner), two steel barrels on the pin */}
      {[-0.3, 0.3].map((x) => (
        <mesh key={x} position={[x * S, BODY_H + 0.02, S / 2 + 0.03]} rotation-z={Math.PI / 2} material={bracket} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 0.24, 16]} />
        </mesh>
      ))}
      <group ref={hinge} position={[0, BODY_H + 0.02, S / 2 + 0.03]}>
        <group position={[0, -0.02, -(S * 1.03) / 2 + 0.01]}>
          <RoundedBox args={[S * 1.03, 0.16, S * 1.03]} radius={0.04} smoothness={3} position-y={0.08} material={metal} castShadow receiveShadow />
          <mesh position-y={0.012} material={seam}>
            <boxGeometry args={[S * 1.03 + 0.012, 0.016, S * 1.03 + 0.012]} />
          </mesh>
          {/* the stamp, on the lid's top face, reading toward the camera's corner, a few degrees off true like a hand stamp */}
          <group ref={stamp} position-y={0.163} rotation={[-Math.PI / 2, 0, (3 * Math.PI) / 4 - 0.12]}>
            <mesh geometry={stampFrame} material={ink} />
            <Text font={plex} fontSize={0.2} letterSpacing={0.14} material={ink} anchorX="center" anchorY="middle">SHIPPED</Text>
          </group>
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
