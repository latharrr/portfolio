import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { lin, mix, roomAt, type LCH } from '../styles/palette'
import { rig } from './CameraRig'
import { startLight } from '../lib/device'
import { walk } from '../lib/lenis'

const ss = THREE.MathUtils.smoothstep
const R = 30 // half-size of the shadow box, m: covers the corridor ~45 m ahead of the lens
const MAP = startLight ? 1024 : 2048 // phones and integrated graphics: a quarter of the shadow pixels
const TEXEL = (2 * R) / MAP
// Key-light direction (el/az in degrees, az 0 = from the line's start, +x side). One sun for the whole walk: turning it per
// room swept every shadow through 90° in ten metres. It only sets over the last stretch, into CONTACT.
function angAt(t: number) {
  const k = ss(t, 0.84, 0.985)
  return [42 - 18 * k, 46 + 66 * k]
}

const DAY: LCH = [0.97, 0.03, 80], EVENING: LCH = [0.85, 0.12, 60]
const SKY: LCH = [0.93, 0.025, 240], PEACH: LCH = [0.92, 0.06, 50], STONE: LCH = [0.86, 0.02, 75]
const dir = new THREE.Vector3(), fwd = new THREE.Vector3(), c = new THREE.Vector3()
const O = new THREE.Vector3(), neg = new THREE.Vector3()
const right = new THREE.Vector3(), up = new THREE.Vector3(), m = new THREE.Matrix4()

// Neutral daylight: a warm sun and a cool sky, so white plaster stays white and the pigment on the walls carries the colour.
// The bounce off the floor takes a little of the room's pigment; CONTACT's sun is low and gold.
// The shadow box rides with the camera (centred ~15 m ahead) and snaps to whole texels, so shadow edges don't swim.
export function Sun({ shadows }: { shadows: boolean }) {
  const sun = useRef<THREE.DirectionalLight>(null!)
  const hemi = useRef<THREE.HemisphereLight>(null!)
  useFrame(({ camera }) => {
    const r = roomAt(rig.t)
    const [e, a] = angAt(rig.t)
    const n = ss(walk.r, 0.15, 0.75) // aerial ending: midday again, over all six rooms
    const el = THREE.MathUtils.degToRad(e + (56 - e) * n), az = THREE.MathUtils.degToRad(a)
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
    const eve = (r.i === 5 ? r.k : 0) * (1 - n)
    s.color.setRGB(...lin(mix(DAY, EVENING, eve)))
    s.intensity = 3 + 2 * eve
    hemi.current.color.setRGB(...lin(mix(SKY, PEACH, eve)))
    hemi.current.groundColor.setRGB(...lin(mix(STONE, r.room, 0.3 * (1 - n))))
  })
  return (
    <>
      <hemisphereLight ref={hemi} intensity={1.7} />
      <directionalLight
        ref={sun}
        intensity={3}
        castShadow={shadows}
        shadow-mapSize={[MAP, MAP]}
        shadow-radius={4}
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
