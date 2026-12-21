import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { PAPER, lightOf, lin, lch, mix, roomAt, soft } from '../styles/palette'
import { END_DIR, rig } from './CameraRig'
import { walk } from '../lib/lenis'

// 8.7 golden hour for SHIPPED: coral horizon → gold → pale peach overhead, a low sun behind the crate.
const CORAL = soft(lch('#FF7A59')), GOLD = soft(lch('#FFB547')), PEACH = soft(lch('#FFE3CC'))
const SUN_DIR = END_DIR.clone().setY(0.07).normalize()

// Painted dome at the far plane (xyww) around the camera. LIGHT at the horizon (a near-white glow tinted toward the
// next room: the light at the end of the tunnel) rising into the next room's colour overhead. Fog matches the horizon.
const mat = new THREE.ShaderMaterial({
  uniforms: {
    uH: { value: new THREE.Color() }, uZ: { value: new THREE.Color() }, uShip: { value: 0 },
    uC: { value: new THREE.Color().setRGB(...lin(CORAL)) }, uG: { value: new THREE.Color().setRGB(...lin(GOLD)) },
    uP: { value: new THREE.Color().setRGB(...lin(PEACH)) }, uSun: { value: SUN_DIR },
  },
  vertexShader: /* glsl */ `
    varying vec3 vD;
    void main() { vD = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uH, uZ, uC, uG, uP, uSun; uniform float uShip; varying vec3 vD;
    void main() {
      vec3 d = normalize(vD);
      vec3 c = mix(uH, uZ, smoothstep(0.0, 0.55, d.y));
      vec3 gold = mix(mix(uC, uG, smoothstep(-0.02, 0.18, d.y)), uP, smoothstep(0.18, 0.6, d.y));
      float a = dot(d, uSun);
      gold = mix(gold, vec3(1.0, 0.93, 0.78), smoothstep(0.9975, 0.9985, a) + 0.35 * smoothstep(0.96, 0.998, a)); // disc + halo
      gl_FragColor = vec4(mix(c, gold, uShip), 1.0);
    }`,
  side: THREE.BackSide,
  depthWrite: false,
})
const geo = new THREE.SphereGeometry(10, 48, 24)
const fogC = new THREE.Color(), coral = new THREE.Color(), clear = new THREE.Color(PAPER)

export function Sky() {
  const m = useRef<THREE.Mesh>(null!)
  const scene = useThree((s) => s.scene)
  useFrame(({ camera }) => {
    m.current.position.copy(camera.position)
    const r = roomAt(rig.t)
    const air = THREE.MathUtils.smoothstep(walk.r, 0.1, 0.75) // aerial ending: the coral haze clears to paper, so the rooms carry the colour
    const ship = (r.i === 5 ? r.k : 0) * (1 - air)
    mat.uniforms.uH.value.setRGB(...lin(lightOf(mix(r.room, r.next, 0.6))))
    mat.uniforms.uZ.value.setRGB(...lin(r.next))
    mat.uniforms.uH.value.lerp(clear, air), mat.uniforms.uZ.value.lerp(clear, air)
    mat.uniforms.uShip.value = ship
    // fog and background are the horizon colour, so the far end of the corridor melts into the glow
    fogC.copy(mat.uniforms.uH.value).lerp(coral.copy(mat.uniforms.uC.value), ship)
    ;(scene.fog as THREE.Fog).color.copy(fogC)
    ;(scene.background as THREE.Color).copy(fogC)
  })
  return <mesh ref={m} geometry={geo} material={mat} renderOrder={-1} frustumCulled={false} />
}
