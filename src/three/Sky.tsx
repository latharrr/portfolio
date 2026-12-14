import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { T } from '../styles/tokens'

// Painted daylight dome: #DDE2E8 at the horizon to #F6F7F8 at the zenith, drawn at the far plane (xyww) around the camera.
const mat = new THREE.ShaderMaterial({
  uniforms: { uH: { value: new THREE.Color(T.skyHorizon) }, uZ: { value: new THREE.Color(T.skyZenith) } },
  vertexShader: /* glsl */ `
    varying vec3 vD;
    void main() { vD = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uH, uZ; varying vec3 vD;
    void main() { gl_FragColor = vec4(mix(uH, uZ, smoothstep(0.0, 0.55, normalize(vD).y)), 1.0); }`,
  side: THREE.BackSide,
  depthWrite: false,
})
const geo = new THREE.SphereGeometry(10, 32, 16)

export function Sky() {
  const m = useRef<THREE.Mesh>(null!)
  useFrame(({ camera }) => void m.current.position.copy(camera.position))
  return <mesh ref={m} geometry={geo} material={mat} renderOrder={-1} frustumCulled={false} />
}
