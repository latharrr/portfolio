import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { stations } from '../data/content'
import { darker, lin, roomAt } from '../styles/palette'
import { rig } from './CameraRig'
import { walk } from '../lib/lenis'

const ss = THREE.MathUtils.smoothstep
const R = 30 // half-size of the shadow box, m: covers the corridor ~45 m ahead of the lens
const MAP = 2048
const TEXEL = (2 * R) / MAP
// Key-light direction per station (el/az in degrees, az 0 = from the line's start, +x side); crossfades like the rooms.
const ANG = [[14, 60], [55, 30], [62, -20], [11, -70], [70, 10], [7, 80]]
function angAt(t: number) {
  let i = 0
  while (i < stations.length - 1 && t >= stations[i + 1].start - 0.03) i++
  const k = i ? ss(t, stations[i].start - 0.03, stations[i].start + 0.01) : 1
  const a = ANG[Math.max(0, i - 1)], b = ANG[i]
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
}

const white = new THREE.Color(1, 1, 1)
const dir = new THREE.Vector3(), fwd = new THREE.Vector3(), c = new THREE.Vector3()
const O = new THREE.Vector3(), neg = new THREE.Vector3()
const right = new THREE.Vector3(), up = new THREE.Vector3(), m = new THREE.Matrix4()

// 8.6 Light Rooms: a hemisphere in the room colour fills everything; a low accent-coloured key casts the shadows,
// so they tint toward the complement (fog and background: Sky.tsx); all crossfade in OKLCH (palette.ts).
// The shadow box rides with the camera (centred ~15 m ahead) and snaps to whole texels, so shadow edges don't swim.
export function Sun({ shadows }: { shadows: boolean }) {
  const sun = useRef<THREE.DirectionalLight>(null!)
  const hemi = useRef<THREE.HemisphereLight>(null!)
  useFrame(({ camera }) => {
    const r = roomAt(rig.t)
    const [e, a] = angAt(rig.t)
    const el = THREE.MathUtils.degToRad(e), az = THREE.MathUtils.degToRad(a)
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
    // aerial ending: key and fill ease to neutral white, so the six rooms' own colours carry the frame, not the finale's coral
    const n = ss(walk.r, 0.15, 0.75)
    s.color.setRGB(...lin(r.key)).lerp(white, n)
    hemi.current.color.setRGB(...lin(r.room)).lerp(white, n)
    hemi.current.groundColor.setRGB(...lin(darker(r.room))).lerp(white, n)
  })
  return (
    <>
      <hemisphereLight ref={hemi} intensity={1.6} />
      <directionalLight
        ref={sun}
        intensity={0.6}
        castShadow={shadows}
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
