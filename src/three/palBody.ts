import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { isMobile } from '../lib/device'
import { LACQUER, hex } from '../styles/palette'

// The companion's body, built here rather than loaded: Deepanshu after public/assets/portrait.webp (swept dark hair, straight thick
// brows, short boxed beard; navy suit, white shirt, navy tie), about three and a half heads tall, in white trainers.
// Metres, feet on the floor, facing +z; Pal.tsx scales `root` to PAL_H. Sixteen small meshes on three materials.
const RED = hex(LACQUER), SKIN = '#F1C6A6', LIP = '#D98A82', HAIR = '#0D0A0A', NAVY = '#1D2643', LAPEL = '#263156', TIE = '#11182F', WHITE = '#F7F4EC'
export const HEIGHT = 1.68, HIP = 0.68

type G = THREE.BufferGeometry
type V3 = [number, number, number]
const { smoothstep: ss, lerp, clamp } = THREE.MathUtils
const at = (g: G, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)))
const paint = (g: G, c: string | ((i: number, k: THREE.Color) => void)) => {
  const n = g.getAttribute('position').count, k = new THREE.Color(typeof c === 'string' ? c : SKIN), a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) (typeof c === 'string' || c(i, k), k.toArray(a, i * 3))
  g.deleteAttribute('uv')
  return g.setAttribute('color', new THREE.BufferAttribute(a, 3))
}
const ball = (rx: number, ry = rx, rz = rx, w = 20, h = 14) => new THREE.SphereGeometry(1, w, h).scale(rx, ry, rz)
const pill = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 16)
const merge = (...gs: G[]) => mergeGeometries(gs)
/** A piecewise curve through [x, value] points, eased between them. */
const curve = (x: number, pts: [number, number][]) => {
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], ss(x, pts[i - 1][0], pts[i][0]))
  return pts[pts.length - 1][1]
}
/** A grid of (nu + 1) × (nv + 1) points as a smooth surface. */
function grid(nu: number, nv: number, f: (u: number, v: number, o: THREE.Vector3) => void) {
  const pos: number[] = [], idx: number[] = [], o = new THREE.Vector3()
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    f(i / nu, j / nv, o), pos.push(o.x, o.y, o.z)
    if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
  }
  const g = mergeVertices(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setIndex(idx), 1e-5) // weld seams and poles, so shading runs across them
  g.computeVertexNormals()
  return g
}

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66 })
const gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, envMapIntensity: 3 })

// ---------- head ----------
const HEAD_Y = 0.25 // the skull's centre above the neck joint
const sq = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e
/** The skull by direction: a full, square jaw below the cheekbones, a longer back. */
function skull(d: THREE.Vector3, o = new THREE.Vector3()) {
  const y = d.y, flat = Math.sqrt(Math.max(1e-9, 1 - y * y)), low = ss(-y, 0.05, 0.95)
  const r = (y > 0 ? flat : (1 - Math.abs(y) ** 3.1) ** (1 / 2.1)) / flat // below the ears it keeps its width longer than a ball does
  return o.set(sq(d.x * r, 0.88) * 0.184 * (1 - 0.23 * low), y * (y > 0 ? 0.215 : 0.222), sq(d.z * r, 0.9) * (d.z > 0 ? 0.19 : 0.21) * (1 - 0.1 * low))
}
const dir = (az: number, y: number) => new THREE.Vector3(Math.sin(az) * Math.sqrt(1 - y * y), y, Math.cos(az) * Math.sqrt(1 - y * y))
/** A point on the face: azimuth (0 = nose, + = his left) and height −1..1. */
const face = (az: number, y: number, out = 1) => skull(dir(az, y)).multiplyScalar(out).add(new THREE.Vector3(0, HEAD_Y, 0))
const bump = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2))
// what is modelled on top of it, in metres: nose and nostrils, eye sockets, brow, mouth, chin
const NOSE: [number, number][] = [[-0.215, 0], [-0.155, 0.017], [-0.1, 0.034], [-0.045, 0.031], [0.09, 0.012], [0.2, 0.004], [0.3, 0]]
const relief = (az: number, y: number) => {
  const a = Math.abs(az)
  return curve(y, NOSE) * bump(a, 0, lerp(0.115, 0.065, ss(y, -0.12, 0.08))) + 0.013 * bump(a, 0.125, 0.05) * bump(y, -0.125, 0.04)
    - 0.013 * bump(a, 0.37, 0.18) * bump(y, 0.055, 0.1) + 0.006 * bump(a, 0.38, 0.24) * bump(y, 0.21, 0.07)
    + 0.007 * bump(a, 0, 0.3) * bump(y, -0.33, 0.13) + 0.013 * bump(a, 0, 0.3) * bump(y, -0.74, 0.15) + 0.005 * bump(a, 0.72, 0.22) * bump(y, -0.08, 0.14)
}

// Beard, brows and the faded sides are painted, pixel by pixel, on a map of azimuth × height: soft edges no mesh could carry.
const CHEEK: [number, number][] = [[0, -0.55], [0.14, -0.55], [0.32, -0.5], [0.6, -0.53], [0.85, -0.42], [1.08, -0.2], [1.3, 0.05], [3.2, 0.05]]
function stubble(az: number, y: number) {
  const a = Math.abs(az)
  const jaw = ss(curve(a, CHEEK) - y, -0.07, 0.13) * (1 - ss(a, 1.34, 1.52)) * lerp(1, 0.84, ss(a, 0.45, 1.1))
  const t = clamp(a / 0.4, 0, 1)
  const tash = (1 - ss(Math.abs(y + 0.222 + a * a * 0.46), lerp(0.04, 0.012, t), lerp(0.072, 0.04, t))) * (1 - ss(a, 0.34, 0.42)) * lerp(0.72, 1, ss(a, 0.01, 0.06)) // two wings, thinning past the corners of the mouth
  const patch = 0.88 * (1 - ss(a, lerp(0.03, 0.16, ss(-y, 0.44, 0.56)), lerp(0.09, 0.3, ss(-y, 0.44, 0.56)))) * (1 - ss(y, -0.475, -0.42)) // under the lip, widening into the chin
  const burn = ss(a, 1.05, 1.13) * (1 - ss(a, 1.4, 1.5)) * ss(y, -0.14, 0.0) * 0.92
  const cut = ss(a, 1.05, 1.13) * ss(y, lerp(-0.04, -0.55, ss(a, 1.5, 2.4)), lerp(0.16, -0.02, ss(a, 1.5, 2.4))) // short at the sides, fading out over the ears and the nape
  return clamp(Math.max(jaw, tash, patch, burn, cut), 0, 1)
}
const brows = (az: number, y: number) => {
  const a = Math.abs(az), t = clamp((a - 0.15) / 0.5, 0, 1), mid = 0.243 + 0.03 * Math.sin(t * 2.6) - 0.012 * t, half = lerp(0.056, 0.026, ss(t, 0.45, 1))
  return (1 - ss(Math.abs(y - mid), half * 0.72, half * 1.15)) * ss(a, 0.135, 0.19) * (1 - ss(a, 0.6, 0.68))
}
const hash = (i: number, j: number) => Math.abs((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1)
function skinMap() {
  const [w, h] = isMobile ? [384, 256] : [896, 560], c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d')!, img = g.createImageData(w, h)
  const rgb = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), S = rgb(SKIN), H = rgb(HAIR), W = rgb('#EFA08A')
  for (let j = 0; j < h; j++) for (let i = 0; i < w / 2; i++) { // one half, mirrored
    const n = (j * w + i) * 4, m = (j * w + w - 1 - i) * 4
    const az = azOf(i / (w - 1)), y = Math.sin((0.5 - j / (h - 1)) * Math.PI), a = Math.abs(az)
    // hairs: short strokes a pixel wide; they break up the edges and leave a little skin between them
    const hair = hash(i, Math.floor(j / (h / 90) + hash(i, 7) * 9)), s = stubble(az, y), b = brows(az, y)
    const k = Math.max(ss(s + (hair - 0.5) * 1.5 * s * (1 - s), 0.12, 0.88) * (0.82 + 0.16 * hair), ss(b + (hair - 0.5) * b * (1 - b), 0.1, 0.8) * 0.97), blush = 0.4 * bump(a, 0.66, 0.24) * bump(y, -0.12, 0.13) + 0.45 * bump(a, 0, 0.13) * bump(y, -0.11, 0.06) + 0.25 * bump(a, 0.37, 0.2) * bump(y, 0.07, 0.07)
    for (let q = 0; q < 3; q++) img.data[n + q] = img.data[m + q] = lerp(lerp(S[q], W[q], blush), H[q], k)
    img.data[n + 3] = img.data[m + 3] = 255
  }
  g.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}
// columns crowd toward the face, where the features are; the seam is at the back of the head
const azOf = (u: number) => { const t = u * 2 - 1; return Math.PI * sq(t, 1.6) }
function headSkin() {
  const [nu, nv] = isMobile ? [64, 60] : [112, 112], pos: number[] = [], uv: number[] = [], idx: number[] = [], o = new THREE.Vector3()
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const y = Math.sin((j / nv - 0.5) * Math.PI) * 0.99999, d = dir(azOf(i / nu), y)
    skull(d, o).addScaledVector(d, relief(azOf(i / nu), y) + 0.004 * stubble(azOf(i / nu), y))
    pos.push(o.x, o.y + HEAD_Y, o.z), uv.push(i / nu, j / nv)
    if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setIndex(idx)
  g.computeVertexNormals()
  const N = g.getAttribute('normal'), p = new THREE.Vector3(), q = new THREE.Vector3()
  for (let j = 0; j <= nv; j++) { // one normal for both sides of the seam
    const a = j * (nu + 1), b = a + nu
    p.fromBufferAttribute(N, a).add(q.fromBufferAttribute(N, b)).normalize()
    N.setXYZ(a, p.x, p.y, p.z), N.setXYZ(b, p.x, p.y, p.z)
  }
  return g
}
/** One lock of hair: a flat tapered strand lying over the skull from a to b (directions), lifted in the middle. */
function lock(a: V3, b: V3, wide: number, thick: number, lift: number, bend = 0) {
  const A = new THREE.Vector3(...a).normalize(), B = new THREE.Vector3(...b).normalize(), side = new THREE.Vector3().crossVectors(A, B).normalize()
  const p = (t: number) => { const d = A.clone().lerp(B, t).addScaledVector(side, bend * Math.sin(t * Math.PI)).normalize(); return skull(d).multiplyScalar(1.035 + lift * Math.sin(Math.min(1, t * 1.08) * Math.PI) ** 0.8) }
  const T = new THREE.Vector3(), N = new THREE.Vector3(), S = new THREE.Vector3()
  return paint(grid(8, isMobile ? 9 : 14, (u, t, o) => {
    const c = p(t), q = u * Math.PI * 2, taper = Math.max(0.02, Math.sin(Math.min(1, 0.16 + t * 0.86) * Math.PI) ** 0.7)
    T.subVectors(p(Math.min(1, t + 0.02)), p(Math.max(0, t - 0.02))).normalize()
    N.copy(c).normalize()
    S.crossVectors(T, N).normalize(), N.crossVectors(S, T)
    o.copy(c).addScaledVector(S, Math.cos(q) * wide * taper).addScaledVector(N, -Math.sin(q) * thick * taper)
  }).translate(0, HEAD_Y, 0), HAIR)
}
// The cut's volume: high over the parting (his left), carried across to the right, off the ears.
const LINE: [number, number][] = [[-3.2, 0.12], [-1.5, 0.2], [-1.12, 0.26], [-0.85, 0.42], [0.3, 0.6], [0.62, 0.62], [0.95, 0.45], [1.15, 0.26], [1.5, 0.2], [3.2, 0.12]]
function hairCap() {
  const d = new THREE.Vector3()
  return paint(grid(isMobile ? 48 : 80, isMobile ? 32 : 52, (u, v, o) => {
    d.setFromSphericalCoords(1, Math.PI * (1 - v), Math.PI * 2 * u + Math.PI)
    const az = Math.atan2(d.x, d.z), s = d.y - curve(az, LINE)
    const lift = s < 0 ? Math.max(-0.08, s * 0.7) : Math.min(s * 0.55, 0.05 + 0.1 * ss(d.y, 0.3, 0.95) + 0.05 * Math.max(0, Math.cos(az - 0.2)) * ss(d.y, 0.5, 0.85))
    skull(d, o).multiplyScalar(1 + lift)
  }).translate(0, HEAD_Y, 0), HAIR)
}
function hair() {
  const out: G[] = [hairCap()]
  // across the head, front to back: each starts at the parting and lies over the one behind it
  const N = 9
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1), j = Math.sin(i * 12.9) * 0.05
    out.push(lock([0.42 - 0.08 * k, 0.86, lerp(0.42, -0.62, k)], [lerp(-0.72, -0.62, k) + j, lerp(0.5, 0.34, k), lerp(0.62, -0.78, k ** 0.8)], 0.05, 0.021, 0.12 - 0.03 * k, 0.1))
  }
  // the fringe: over the forehead, ends free
  out.push(lock([0.44, 0.84, 0.44], [-0.56, 0.4, 0.8], 0.046, 0.022, 0.15, 0.16), lock([0.45, 0.83, 0.5], [-0.32, 0.42, 0.9], 0.042, 0.021, 0.15, 0.2), lock([0.45, 0.82, 0.54], [-0.06, 0.5, 0.9], 0.036, 0.019, 0.135, 0.2), lock([0.4, 0.86, 0.36], [-0.74, 0.36, 0.62], 0.04, 0.02, 0.14, 0.1))
  // the short side of the parting
  for (const [z, e] of [[0.46, 0.55], [0.2, 0.25], [-0.1, -0.1], [-0.4, -0.5]]) out.push(lock([0.42, 0.84, z], [0.9, 0.36, e], 0.042, 0.015, 0.06, -0.05))
  // the crown, falling to the nape
  for (let i = 0; i < 7; i++) { const x = (i - 3) / 3; out.push(lock([0.22 + x * 0.14, 0.9, -0.34], [x * 0.92, 0.2 + 0.1 * Math.abs(x), -1.02 + 0.5 * Math.abs(x)], 0.052, 0.017, 0.085, x * -0.06)) }
  return out
}
function headGeo() {
  const ear = (s: number) => merge(paint(at(ball(0.019, 0.048, 0.033), s * 0.186, HEAD_Y - 0.008, -0.014, 0, s * 0.3, s * -0.1), SKIN), paint(at(ball(0.009, 0.029, 0.017), s * 0.199, HEAD_Y - 0.006, -0.004, 0, s * 0.3, s * -0.1), '#E0AC8E'))
  return merge(...hair(), ear(1), ear(-1), paint(at(new THREE.CylinderGeometry(0.068, 0.076, 0.15, 20), 0, 0.01, -0.014), '#E6B797'))
}

// ---------- suit ----------
// The jacket is a stack of rounded rings: half-width and half-depth by height above the hips.
const WIDE: [number, number][] = [[-0.09, 0.178], [0.12, 0.158], [0.31, 0.207], [0.375, 0.208], [0.43, 0.145], [0.462, 0.076]]
const DEEP: [number, number][] = [[-0.09, 0.122], [0.12, 0.108], [0.3, 0.128], [0.385, 0.112], [0.435, 0.088], [0.46, 0.07]]
const ROUND = 2.5 // superellipse power: 2 a circle, more is boxier
const front = (x: number, y: number) => curve(y, DEEP) * Math.max(0, 1 - Math.abs(x / curve(y, WIDE)) ** ROUND) ** (1 / ROUND)
/** A panel on the jacket's front between two edges, standing `out` proud; its rim dives into the cloth. */
const panel = (l: (y: number) => number, r: (y: number) => number, y0: number, y1: number, out: number, c: string, nu = 6, nv = 16, tuck = true) =>
  paint(grid(nu, nv, (u, v, o) => {
    const y = lerp(y0, y1, v), x = lerp(l(y), r(y), u), rim = tuck && (u === 0 || u === 1 || v === 0)
    o.set(x, y, front(x, y) + (rim ? -0.006 : out))
  }), c)
const V0 = 0.13, V1 = 0.44 // the jacket's opening: its point, and the collar
const open = (y: number) => 0.072 * clamp((y - V0) / (V1 - V0), 0, 1) ** 0.85

function torsoGeo() {
  const body = grid(isMobile ? 28 : 44, 26, (u, v, o) => {
    const y = lerp(-0.09, 0.46, v), a = u * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c) ** ROUND + Math.abs(s) ** ROUND) ** (-1 / ROUND)
    o.set(curve(y, WIDE) * c * k, y, -curve(y, DEEP) * s * k)
  })
  const P = body.getAttribute('position') // white only under the collar's opening
  const lapel = (s: number) => {
    const inner = (y: number) => s * (open(y) - 0.003), outer = (y: number) => s * (open(y) + 0.058 * ss(y, V0, 0.31) * (1 - 0.35 * ss(y, 0.335, 0.35)) * (1 - ss(y, 0.4, 0.455) * 0.5)) // the step at 0.34 is the notch
    return panel(s > 0 ? inner : outer, s > 0 ? outer : inner, V0 - 0.006, 0.447, 0.017, LAPEL, 8, 28)
  }
  // the shirt collar's two wings
  const flap = (s: number) => {
    const inner = (y: number) => s * (0.006 + (0.448 - y) * 0.62), outer = (y: number) => s * (0.066 - (0.448 - y) * 0.3)
    return panel(s > 0 ? inner : outer, s > 0 ? outer : inner, 0.384, 0.45, 0.021, WHITE, 5, 6)
  }
  const tie = (y: number) => lerp(0.03, 0.0135, ss(y, 0.16, 0.39))
  return merge(
    paint(body, (i, k) => void k.set(P.getY(i) > 0.42 && P.getZ(i) > 0.03 && Math.abs(P.getX(i)) < 0.06 ? WHITE : NAVY)),
    panel((y) => -open(y) - 0.012, (y) => open(y) + 0.012, V0 + 0.012, 0.455, 0.007, WHITE, 10, 20, false),
    panel((y) => -tie(y), tie, V0 - 0.004, 0.41, 0.017, TIE, 6, 12),
    panel((y) => -lerp(0.015, 0.027, ss(y, 0.375, 0.415)), (y) => lerp(0.015, 0.027, ss(y, 0.375, 0.415)), 0.374, 0.425, 0.027, TIE, 6, 6), // the knot
    lapel(1), lapel(-1), flap(1), flap(-1),
    paint(at(new THREE.CylinderGeometry(0.082, 0.09, 0.056, 32, 1, true), 0, 0.463, -0.012, 0.1), WHITE), // the collar's stand
    paint(at(ball(0.011, 0.011, 0.006), 0.004, 0.1, front(0, 0.1) + 0.002), '#121A33'),
    paint(at(ball(0.011, 0.011, 0.006), 0.004, 0.03, front(0, 0.03) + 0.002), '#121A33'),
    paint(at(ball(0.024, 0.014, 0.007), 0.115, 0.285, front(0.115, 0.285) + 0.002, 0, 0.45, 0.12), RED), // pocket square: the site's red
  )
}

// The "?" on his back: the site's mark, and the side of him you follow.
function backPrint() {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = c.getContext('2d')!
  g.strokeStyle = g.fillStyle = WHITE
  g.lineWidth = 34
  g.lineCap = 'round'
  g.beginPath()
  g.arc(128, 84, 46, Math.PI, Math.PI * 2.32)
  g.quadraticCurveTo(128, 136, 128, 166)
  g.stroke()
  g.beginPath()
  g.arc(128, 216, 20, 0, 7)
  g.fill()
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const geo = new THREE.PlaneGeometry(0.16, 0.16, 8, 8), P = geo.getAttribute('position')
  for (let i = 0; i < P.count; i++) P.setZ(i, front(P.getX(i), 0.25 + P.getY(i)) + 0.004)
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))
  m.position.set(0, 0.25, 0)
  m.rotation.y = Math.PI
  m.raycast = () => {}
  return m
}

const mesh = (g: G, m: THREE.Material = mat) => {
  const o = new THREE.Mesh(g, m)
  o.castShadow = o.receiveShadow = true
  o.raycast = () => {}
  return o
}
const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0, ...kids: THREE.Object3D[]) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  kids.length && g.add(...kids)
  parent.add(g)
  return g
}

export function build() {
  const root = new THREE.Group()
  const hips = group(root, 0, HIP, 0) // everything turns about the hips
  const torso = group(hips, 0, 0, 0, mesh(torsoGeo()), backPrint())
  const faceMap = skinMap(), skin = new THREE.MeshStandardMaterial({ map: faceMap, roughness: 0.6, emissive: '#fff', emissiveMap: faceMap, emissiveIntensity: 0.16 }) // he mostly has the sun behind him
  const head = group(torso, 0, 0.5, 0, mesh(headGeo()), mesh(headSkin(), skin))
  const EYE = 0.0355, eyeAt = (s: number) => face(s * 0.37, 0.055, 0.93)
  // the upper lash line, along the rim of the eye, a little longer at the outer corner
  const lash = (s: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-1, -0.6, 0, 0.6, 1.08].map((k) => new THREE.Vector3(k * s * EYE, 0.0225 * Math.sqrt(Math.max(0, 1 - k * k * 0.86)) - 0.002, 0.0195 * Math.sqrt(Math.max(0.02, 1 - k * k * 0.9)) - 0.001))), 14, 0.0036, 6)
  const eyes = group(head, 0, eyeAt(1).y, 0, mesh(merge(...[1, -1].map((s) => merge(paint(at(ball(EYE, 0.0242, 0.02), eyeAt(s).x, 0, eyeAt(s).z, 0, s * 0.34), '#FBF7F0'), paint(at(lash(s), eyeAt(s).x, 0, eyeAt(s).z, 0, s * 0.34), '#1A100C')))), gloss))
  const iris = group(eyes, 0, 0, 0, mesh(merge(...[1, -1].flatMap((s) => {
    const p = eyeAt(s), x = p.x + s * 0.0035, z = p.z + 0.0135
    return [
      paint(at(ball(0.0185, 0.0205, 0.0085), x, 0.001, z, 0, s * 0.3), '#3B2114'),
      paint(at(ball(0.0105, 0.0115, 0.006), x + s * 0.001, 0.001, z + 0.0046, 0, s * 0.3), '#0A0605'),
      paint(ball(0.0048).translate(x + 0.0065, 0.0085, z + 0.0085), '#FFFFFF'),
    ]
  })), gloss))
  const lip = face(0, -0.355, 1.0)
  // a closed, slightly one-sided smile; `open` replaces it while he talks
  const bow = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.045, 0.012, -0.014], [-0.02, -0.004, -0.002], [0.004, -0.007, 0], [0.026, -0.001, -0.003], [0.048, 0.0165, -0.016]].map((p) => new THREE.Vector3(...(p as V3)))), 16, 0.0042, 6)
  const smile = mesh(merge(paint(bow, '#8A4239'), paint(ball(0.028, 0.0095, 0.01).translate(0.002, -0.0135, -0.003), LIP)))
  const mouthOpen = mesh(merge(paint(ball(0.031, 0.022, 0.011), '#4A1613'), paint(ball(0.024, 0.0065, 0.008).translate(0, 0.011, 0.005), '#FFFFFF')))
  const mouth = group(head, lip.x, lip.y, lip.z + 0.0085, smile, mouthOpen)
  mouth.rotation.x = 0.1
  const arm = (s: number) => {
    const up = group(torso, s * 0.186, 0.336, 0, mesh(paint(at(pill(0.054, 0.15), 0, -0.082, 0), NAVY)))
    const fore = group(up, 0, -0.18, 0, mesh(merge(
      paint(at(new THREE.CylinderGeometry(0.0525, 0.044, 0.155, 18), 0, -0.077, 0), NAVY),
      paint(ball(0.0535), NAVY),
      paint(at(new THREE.CylinderGeometry(0.039, 0.039, 0.022, 18), 0, -0.163, 0), WHITE), // shirt cuff
      paint(at(ball(0.034, 0.042, 0.022), 0, -0.205, 0), SKIN),
      ...[-1.5, -0.5, 0.5, 1.5].map((f) => paint(at(pill(0.0105, 0.03), 0.002, -0.243 + Math.abs(f) * 0.004, f * 0.0165, 0, 0, s * -0.12), SKIN)),
      paint(at(pill(0.0105, 0.028), -s * 0.012, -0.205, 0.036, -0.55), SKIN),
    )))
    return { up, fore }
  }
  const leg = (s: number) => {
    const up = group(hips, s * 0.082, -0.03, 0, mesh(merge(paint(at(new THREE.CylinderGeometry(0.083, 0.064, 0.3, 20), 0, -0.14, 0), NAVY), paint(at(ball(0.084, 0.07, 0.084), 0, 0.005, 0), NAVY))))
    const fore = group(up, 0, -0.29, 0, mesh(merge(
      paint(ball(0.0645), NAVY),
      paint(at(new THREE.CylinderGeometry(0.063, 0.053, 0.29, 20), 0, -0.15, 0), NAVY),
      paint(at(ball(0.052, 0.045, 0.1), 0, -0.312, 0.034), WHITE),
      paint(at(new THREE.CylinderGeometry(1, 1, 0.024, 24).scale(0.056, 1, 0.106), 0, -0.345, 0.034), RED),
    )))
    return { up, fore }
  }
  return { root, hips, torso, head, eyes, iris, smile, open: mouthOpen, armL: arm(1), armR: arm(-1), legL: leg(1), legR: leg(-1) }
}
