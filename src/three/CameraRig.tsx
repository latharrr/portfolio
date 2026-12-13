import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { easing } from 'maath'
import * as THREE from 'three'
import { LINE_LENGTH_M, stations } from '../data/content'
import { useStore } from '../store/useStore'

// Edit KEYS to reshape the walk: [x, y, f] where f ≈ scroll progress at that point (0..1).
// x = S-bends, y = camera height (eye 1.7). z is solved so the whole line is exactly LINE_LENGTH_M.
const KEYS: [number, number, number][] = [
  [0, 1.7, 0],
  [0, 2.0, 0.05],
  [7, 3.2, 0.12], // ABOUT: rise 1.5 m
  [0, 3.2, 0.2],
  [-9, 3.0, 0.3], // STACK
  [0, 3.0, 0.4],
  [8, 3.1, 0.48], // EXPERIENCE
  [0, 2.2, 0.56], // dip into the WORK hall
  [-4, 2.6, 0.63],
  [0, 3.0, 0.69], // over the project grid
  [4, 2.6, 0.76],
  [0, 2.4, 0.83],
  [-7, 2.4, 0.9], // SHIPPED
  [-2, 2.3, 0.96],
  [0, 2.1, 1],
]

function build(zLen: number) {
  const c = new THREE.CatmullRomCurve3(KEYS.map(([x, y, f]) => new THREE.Vector3(x, y, -f * zLen)))
  c.arcLengthDivisions = 2000
  return c
}
let zLen = LINE_LENGTH_M
for (let i = 0; i < 8; i++) zLen *= LINE_LENGTH_M / build(zLen).getLength()
export const PATH = build(zLen)
console.assert(Math.abs(PATH.getLength() - LINE_LENGTH_M) < 0.05, 'path must be LINE_LENGTH_M long')

// Finale: crate 4 m past the line's end, turned 45° for a 3/4 view, camera slightly above.
const END = PATH.getPointAt(1)
export const END_DIR = PATH.getTangentAt(1).setY(0).normalize()
export const CRATE_SIZE = 1.4
export const CRATE = END.clone().addScaledVector(END_DIR, 3.8).setY(CRATE_SIZE / 2)
export const CRATE_YAW = Math.atan2(END_DIR.x, END_DIR.z) + Math.PI / 4

// Damped scroll position (arc fraction) that the camera actually sits at; other scene parts follow it.
export const rig = { t: 0 }

// Floor labels (FloorLabels.tsx): first letter 5 m past the station line, one every 4 m.
export const LABEL_START_M = 5
export const LABEL_STEP_M = 4
// Pitch down 8° from 14 m before a station line until the camera passes the label's last letter.
const PITCH = THREE.MathUtils.degToRad(8)
const zones = stations.slice(1).map((s) => {
  const a = s.start * LINE_LENGTH_M
  return [a - 14, a + LABEL_START_M + LABEL_STEP_M * (s.floor.length - 1)]
})
const ss = THREE.MathUtils.smoothstep
const pitchAt = (m: number) => Math.max(...zones.map(([a, b]) => ss(m, a, a + 6) * (1 - ss(m, b - 4, b + 2))))

const AHEAD = 6 / LINE_LENGTH_M
const MAX_ROLL = THREE.MathUtils.degToRad(2)
const look = PATH.getPointAt(AHEAD)
const ahead = new THREE.Vector3()
const t1 = new THREE.Vector3()
const t2 = new THREE.Vector3()

export function CameraRig() {
  const s = useRef({ t: 0, roll: 0, pitch: 0 })
  useFrame(({ camera }, dt) => {
    const st = s.current
    easing.damp(st, 't', useStore.getState().progress, 0.25, dt)
    rig.t = st.t
    const ta = Math.min(st.t + AHEAD, 1)
    PATH.getPointAt(st.t, camera.position)
    // Look 6 m ahead on the line; over the last stretch swing the gaze onto the crate.
    PATH.getPointAt(ta, ahead).lerp(CRATE, THREE.MathUtils.smoothstep(st.t, 0.93, 1))
    easing.damp3(look, ahead, 0.25, dt)
    // Bank into bends: y of tangent(now) × tangent(ahead) is + for a left turn.
    PATH.getTangentAt(st.t, t1)
    PATH.getTangentAt(ta, t2)
    const roll = THREE.MathUtils.clamp((t1.z * t2.x - t1.x * t2.z) * 0.25, -MAX_ROLL, MAX_ROLL)
    easing.damp(st, 'roll', roll, 0.25, dt)
    easing.damp(st, 'pitch', pitchAt(st.t * LINE_LENGTH_M) * PITCH, 0.4, dt)
    camera.lookAt(look)
    camera.rotateX(-st.pitch)
    camera.rotateZ(st.roll)
  })
  return null
}
