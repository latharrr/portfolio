import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { stations } from '../data/content'
import { moods, type Mood } from '../styles/tokens'
import { rig } from './CameraRig'

const ss = THREE.MathUtils.smoothstep
const R = 30 // half-size of the shadow box, m: covers the corridor ~45 m ahead of the lens
const MAP = 2048
const TEXEL = (2 * R) / MAP
const cA = new THREE.Color(), cB = new THREE.Color()

// Station mood at camera fraction t: each station's light crossfades in over the 3% of the line before its start.
function moodAt(t: number) {
  let i = 0
  while (i < stations.length - 1 && t >= stations[i + 1].start - 0.03) i++
  const k = i ? ss(t, stations[i].start - 0.03, stations[i].start + 0.01) : 1
  const a: Mood = moods[Math.max(0, i - 1)], b = moods[i]
  const l = THREE.MathUtils.lerp
  return { el: l(a.el, b.el, k), az: l(a.az, b.az, k), i: l(a.i, b.i, k), hemi: l(a.hemi, b.hemi, k), color: cA.set(a.color).lerp(cB.set(b.color), k) }
}

const dir = new THREE.Vector3(), fwd = new THREE.Vector3(), c = new THREE.Vector3()
const O = new THREE.Vector3(), neg = new THREE.Vector3()
const right = new THREE.Vector3(), up = new THREE.Vector3(), m = new THREE.Matrix4()

// One sun, soft PCF shadows. The shadow box rides with the camera (centred ~15 m ahead) and snaps to whole
// shadow-map texels in the light's frame, so the shadow edges don't swim as the camera walks.
export function Sun() {
  const sun = useRef<THREE.DirectionalLight>(null!)
  const hemi = useRef<THREE.HemisphereLight>(null!)
  useFrame(({ camera }) => {
    const md = moodAt(rig.t)
    const el = THREE.MathUtils.degToRad(md.el), az = THREE.MathUtils.degToRad(md.az)
    dir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az))
    camera.getWorldDirection(fwd).setY(0).normalize()
    c.copy(camera.position).addScaledVector(fwd, 15).setY(0)
    m.lookAt(O, neg.copy(dir).negate(), THREE.Object3D.DEFAULT_UP) // the light's basis: z = toward the sun
    right.setFromMatrixColumn(m, 0)
    up.setFromMatrixColumn(m, 1)
    const cr = c.dot(right), cu = c.dot(up)
    c.addScaledVector(right, Math.round(cr / TEXEL) * TEXEL - cr).addScaledVector(up, Math.round(cu / TEXEL) * TEXEL - cu)
    const s = sun.current
    s.position.copy(c).addScaledVector(dir, 60)
    s.target.position.copy(c)
    s.target.updateMatrixWorld()
    s.intensity = md.i
    s.color.copy(md.color)
    hemi.current.intensity = 0.9 * md.hemi
  })
  return (
    <>
      <hemisphereLight ref={hemi} args={['#EAF0F7', '#D6D2CB', 0.9]} />
      <directionalLight
        ref={sun}
        color="#FFF4E5"
        intensity={2.2}
        castShadow
        shadow-mapSize={[MAP, MAP]}
        shadow-radius={6}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-R}
        shadow-camera-right={R}
        shadow-camera-top={R}
        shadow-camera-bottom={-R}
        shadow-camera-near={1}
        shadow-camera-far={140}
      />
    </>
  )
}
