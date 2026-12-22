import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { lin, roomAt, type LCH } from '../styles/palette'
import { END_DIR, rig } from './CameraRig'
import { walk } from '../lib/lenis'

// One clear day for the whole walk: a warm horizon under pale blue. It turns to evening for CONTACT, a low sun behind the crate.
const C = (c: LCH) => new THREE.Color().setRGB(...lin(c))
const HORIZON = C([0.95, 0.02, 75]), DUSK = C([0.9, 0.09, 50])
const SUN_DIR = END_DIR.clone().setY(0.11).normalize()

// Painted dome at the far plane (xyww) around the camera; the fog matches its horizon.
const mat = new THREE.ShaderMaterial({
  uniforms: {
    uH: { value: HORIZON }, uZ: { value: C([0.66, 0.15, 246]) }, uShip: { value: 0 }, uSun: { value: SUN_DIR },
    uD: { value: DUSK }, uG: { value: C([0.86, 0.09, 70]) }, uT: { value: C([0.72, 0.06, 285]) },
  },
  vertexShader: /* glsl */ `
    varying vec3 vD;
    void main() { vD = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uH, uZ, uD, uG, uT, uSun; uniform float uShip; varying vec3 vD;
    void main() {
      vec3 d = normalize(vD);
      vec3 day = mix(uH, uZ, smoothstep(0.02, 0.5, d.y));
      vec3 dusk = mix(mix(uD, uG, smoothstep(0.0, 0.14, d.y)), uT, smoothstep(0.1, 0.7, d.y));
      float a = max(dot(d, uSun), 0.0);
      dusk += vec3(1.0, 0.62, 0.3) * (0.35 * pow(a, 24.0) + 0.6 * pow(a, 400.0)); // haze round the sun
      dusk = mix(dusk, vec3(3.0, 2.3, 1.4), smoothstep(0.99885, 0.99925, a));
      gl_FragColor = vec4(mix(day, dusk, uShip), 1.0);
    }`,
  side: THREE.BackSide,
  depthWrite: false,
})
const geo = new THREE.SphereGeometry(10, 48, 24)

export function Sky() {
  const m = useRef<THREE.Mesh>(null!)
  const scene = useThree((s) => s.scene)
  useFrame(({ camera }) => {
    m.current.position.copy(camera.position)
    const r = roomAt(rig.t)
    const ship = (r.i === 5 ? r.k : 0) * (1 - THREE.MathUtils.smoothstep(walk.r, 0.1, 0.75)) // aerial ending: back to daylight
    mat.uniforms.uShip.value = ship
    ;(scene.fog as THREE.Fog).color.lerpColors(HORIZON, DUSK, ship)
    ;(scene.background as THREE.Color).copy((scene.fog as THREE.Fog).color)
  })
  return <mesh ref={m} geometry={geo} material={mat} renderOrder={-1} frustumCulled={false} />
}
