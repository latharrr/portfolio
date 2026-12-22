import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { HALL_END, LINE_LENGTH_M, WORK_LAND, stations } from '../data/content'
import { walk } from '../lib/lenis'
import { isMobile } from '../lib/device'
import { T } from '../styles/palette'

// Edit KEYS to reshape the walk: [x, y, f] where f ≈ scroll progress at that point (0..1).
// x = S-bends, y = camera height (eye 1.7). z is solved so the whole line is exactly LINE_LENGTH_M.
// The hero copy keeps its height on a short phone, so the lens tips down further to lift him clear of the name.
const HOME_TILT = 7 + THREE.MathUtils.clamp((844 - innerHeight) / 80, 0, 2.5)
const HX = isMobile ? 1 : 4 // the hall sweep; the phone wall is only 2 tiles wide
const KEYS: [number, number, number][] = [
  [0, 1.7, 0],
  [0, 2.0, 0.057],
  [7, 3.2, 0.1072], // ABOUT: rise 1.5 m
  [0, 3.2, 0.2],
  [-9, 3.0, 0.316], // STACK
  [0, 3.0, 0.432],
  [8, 3.1, 0.5248], // EXPERIENCE
  [0, 3.2, 0.5973], // into the WORK hall
  [-HX, 4.0, 0.6668], // sweep over the project wall (Wall.tsx), ~2.4 m above the tiles
  [0, 4.4, 0.7364],
  [HX, 4.2, 0.8176],
  [0, 2.4, 0.8744],
  [-7, 2.4, 0.9166], // SHIPPED
  [-2, 2.7, 0.9536],
  [0, 3.1, 1], // 3/4 high over the crate (~1.4 m above its lid)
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
// Where the camera settles its gaze: left of the crate on desktop (the crate sits right of centre, the contact card
// takes the left column), below it on phones (crate at the top, the card under it).
const RIGHT = new THREE.Vector3(-END_DIR.z, 0, END_DIR.x)
const CRATE_LOOK = isMobile ? CRATE.clone().setY(-0.3) : CRATE.clone().addScaledVector(RIGHT, -1.1).setY(0.9)
// The last 8 m ease to zero speed: arc m → Hermite h(x) = x + x² − x³ (slope 1 in, 0 at the end), so the camera settles.
const SETTLE_M = 8
const settle = (t: number) => {
  const x = (t * LINE_LENGTH_M - (LINE_LENGTH_M - SETTLE_M)) / SETTLE_M
  return x <= 0 ? t : (LINE_LENGTH_M - SETTLE_M + SETTLE_M * (x + x * x - x * x * x)) / LINE_LENGTH_M
}

// Precomputed line: 2,000 samples of position, tangent and bank roll. Tangent and roll are Gaussian-smoothed
// (σ 15 samples ≈ 2.2 m) and read by linear interpolation: no curve derivatives per frame, nothing to flicker.
const S = 2000
const POS = new Float32Array(S * 3)
const TAN = new Float32Array(S * 3)
const ROLL = new Float32Array(S)
const MAX_ROLL = THREE.MathUtils.degToRad(2)
const AHEAD_N = Math.round((6 / LINE_LENGTH_M) * (S - 1))
{
  const v = new THREE.Vector3()
  for (let i = 0; i < S; i++) POS.set(PATH.getPointAt(i / (S - 1), v).toArray(), i * 3)
  const raw = new Float32Array(S * 3)
  for (let i = 0; i < S; i++) {
    const a = Math.max(i - 1, 0), b = Math.min(i + 1, S - 1)
    v.set(POS[b * 3] - POS[a * 3], POS[b * 3 + 1] - POS[a * 3 + 1], POS[b * 3 + 2] - POS[a * 3 + 2]).normalize()
    raw.set(v.toArray(), i * 3)
  }
  gauss(raw, TAN, 3)
  for (let i = 0; i < S; i++) {
    v.fromArray(TAN, i * 3).normalize().toArray(TAN, i * 3)
  }
  // bank into bends: y of tangent(now) × tangent(6 m ahead) is + for a left turn
  const r = new Float32Array(S)
  for (let i = 0; i < S; i++) {
    const j = Math.min(i + AHEAD_N, S - 1)
    r[i] = THREE.MathUtils.clamp((TAN[i * 3 + 2] * TAN[j * 3] - TAN[i * 3] * TAN[j * 3 + 2]) * 0.25, -MAX_ROLL, MAX_ROLL)
  }
  gauss(r, ROLL, 1)
}
function gauss(src: Float32Array, out: Float32Array, dim: number, sigma = 15) {
  const R = sigma * 3
  const w = Array.from({ length: 2 * R + 1 }, (_, k) => Math.exp(-((k - R) ** 2) / (2 * sigma * sigma)))
  for (let i = 0; i < S; i++)
    for (let d = 0; d < dim; d++) {
      let sum = 0, ws = 0
      for (let k = -R; k <= R; k++) {
        const j = i + k
        if (j < 0 || j >= S) continue
        sum += src[j * dim + d] * w[k + R]
        ws += w[k + R]
      }
      out[i * dim + d] = sum / ws
    }
}
function at(arr: Float32Array, u: number, out: THREE.Vector3) {
  const f = THREE.MathUtils.clamp(u, 0, 1) * (S - 1)
  const i = Math.min(Math.floor(f), S - 2), k = f - i
  return out.set(
    arr[i * 3] + (arr[i * 3 + 3] - arr[i * 3]) * k,
    arr[i * 3 + 1] + (arr[i * 3 + 4] - arr[i * 3 + 1]) * k,
    arr[i * 3 + 2] + (arr[i * 3 + 5] - arr[i * 3 + 2]) * k,
  )
}
/** Point (and unit tangent) on the line at arc fraction u, from the precomputed samples. */
export function lineAt(u: number, pos: THREE.Vector3, tan?: THREE.Vector3) {
  at(POS, u, pos)
  if (tan) at(TAN, u, tan).normalize()
  return pos
}
const rollAt = (u: number) => {
  const f = THREE.MathUtils.clamp(u, 0, 1) * (S - 1)
  const i = Math.min(Math.floor(f), S - 2)
  return ROLL[i] + (ROLL[i + 1] - ROLL[i]) * (f - i)
}

// Where the camera is on the line (arc fraction): the walk spring's output (lib/lenis.ts). Other scene parts follow it.
export const rig = { t: 0 }
// ?debug=motion (MotionProbe.tsx) tracks one tag and the cards through these.
export const probes: {
  tags?: THREE.Object3D[]; cards?: THREE.Object3D[]
  hero?: { root: { current: THREE.Object3D }; q: { current: THREE.Object3D } }
} = {}

// Floor labels (FloorLabels.tsx): one word across the floor, centred 9 m past the station line.
export const LABEL_AT_M = 9
// Around a station, pitch down 5°: enough to see the floor label with the horizon still in frame.
const PITCH = THREE.MathUtils.degToRad(5)
const zones = stations.slice(1).map((s) => {
  const a = s.start * LINE_LENGTH_M
  return [a - 14, a + LABEL_AT_M]
})
const ss = THREE.MathUtils.smoothstep
const pitchAt = (m: number) => Math.max(...zones.map(([a, b]) => ss(m, a, a + 6) * (1 - ss(m, b - 4, b + 2))))
// Over the WORK wall, look 20° down so the tiles fill the frame with the far end of the hall at the top.
const HALL_PITCH = THREE.MathUtils.degToRad(20)
// At the WORK landing (nav / key 5) nod 15° further, to 35°: the project block's first rows fill the frame.
const LAND_M = WORK_LAND * LINE_LENGTH_M
const LAND_PITCH = THREE.MathUtils.degToRad(5)
const hallPitch = (m: number) =>
  ss(m, LAND_M - 17, LAND_M - 7) * (1 - ss(m, HALL_END + 4, HALL_END + 11)) * HALL_PITCH + ss(m, LAND_M - 12, LAND_M - 2) * (1 - ss(m, LAND_M + 3, LAND_M + 15)) * LAND_PITCH

// Phones look as far ahead as the companion walks, or a bend takes him out of the narrow frame.
const ahead = (t: number) => (6 + (isMobile ? 5 * ss(t, 0, 0.04) : 0)) / LINE_LENGTH_M
export const look = new THREE.Vector3()
const aim = new THREE.PerspectiveCamera()
// Case-study dive (Wall.tsx): v 0..1 blends the walk pose into a pose square in front of the clicked poster.
export const dive = { v: 0, pos: new THREE.Vector3(), quat: new THREE.Quaternion() }

function orient(cam: THREE.Object3D, t: number) {
  cam.lookAt(look)
  cam.rotateX(-Math.max(pitchAt(t * LINE_LENGTH_M) * PITCH, hallPitch(t * LINE_LENGTH_M)))
  if (isMobile) cam.rotateX(-THREE.MathUtils.degToRad(HOME_TILT) * (1 - ss(t, 0.02, 0.07))) // phones: the "?" stands above the name, not behind it
  cam.rotateZ(rollAt(t))
}
/** The settled camera pose at walk p = t (no damping): for framing checks at init. */
export function poseAt<C extends THREE.Object3D>(t: number, cam: C) {
  lineAt(settle(t), cam.position)
  lineAt(Math.min(t + ahead(t), 1), look).lerp(CRATE_LOOK, ss(t, 0.93, 1))
  orient(cam, t)
  cam.updateMatrixWorld()
  return cam
}

// Aerial ending (walk.r 0→1, the scroll tail past the end of the line): a crane shot. The camera pulls back, up and off to the side to a
// high three-quarter view over the corridor's middle, so all six rooms lie across the frame; far plane and fog open up.
export const AIR = { at: 0.94, side: 102, h: 87, look: 0.71, far: 420 }
const AIR_TALL = { ...AIR, at: 1, side: 15, h: 104, look: 0.7 } // portrait: 240 m won't fit across, so look down the line, tipped to hold it above the ending's card
const air = new THREE.Vector3(), airLook = new THREE.Vector3()
const boom = new THREE.PerspectiveCamera() // a camera, so lookAt aims its -z
// Blended from the walk pose (k: fast in), so a "Back to start" from up here descends onto the moving walk instead of
// leaving the camera at the crate while r decays.
function crane(r: number, cam: THREE.Camera, aimer: THREE.Object3D, fog: THREE.Fog | null) {
  const e = ss(r, 0, 1), k = ss(r, 0, 0.25), c = cam as THREE.PerspectiveCamera
  const A = c.aspect < 1 ? AIR_TALL : AIR
  lineAt(A.at, air).x += A.side
  air.y = A.h
  lineAt(A.look, airLook).y = 0
  boom.position.lerpVectors(END, air, e)
  boom.lookAt(look.lerp(airLook, e))
  cam.position.lerp(boom.position, k)
  aimer.quaternion.slerp(boom.quaternion, k)
  const far = THREE.MathUtils.lerp(140, AIR.far, e)
  // near opens too, or the thin parts far below z-fight
  if (c.far !== far) ((c.far = far), (c.near = THREE.MathUtils.lerp(0.5, 3, e * e)), c.updateProjectionMatrix())
  // the fog closes exactly at the far plane, so the floor never shows a clipped edge
  if (fog) (fog.near = THREE.MathUtils.lerp(T.fogNear, AIR.far * 0.6, e)), (fog.far = THREE.MathUtils.lerp(T.fogFar, AIR.far, e))
}

// Position comes straight from the walk (already smooth); orientation is aimed 6 m ahead (onto the crate at the end),
// pitched and banked from the precomputed arrays. No damping of its own: a second lag made the scene swim against the walk.
export function CameraRig() {
  useFrame(({ camera, scene }) => {
    const t = (rig.t = walk.p)
    lineAt(settle(t), camera.position)
    lineAt(Math.min(t + ahead(t), 1), look).lerp(CRATE_LOOK, ss(t, 0.93, 1))
    if (isMobile) {
      // phones: widen to 75° over the finale so the whole crate fits above the contact card
      const fov = 50 + 25 * ss(t, 0.93, 1)
      const cam = camera as THREE.PerspectiveCamera
      if (Math.abs(cam.fov - fov) > 0.01) ((cam.fov = fov), cam.updateProjectionMatrix())
    }
    aim.position.copy(camera.position)
    orient(aim, t)
    if (walk.r > 0 || (camera as THREE.PerspectiveCamera).far !== 140) crane(walk.r, camera, aim, scene.fog as THREE.Fog | null)
    camera.quaternion.copy(aim.quaternion)
    if (dive.v > 0) (camera.position.lerp(dive.pos, dive.v), camera.quaternion.slerp(dive.quat, dive.v))
  })
  return null
}
