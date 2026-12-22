import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// Sawn pine, drawn once: long wavering grain lines along u, a few knots. It repeats along the grain.
function grain() {
  const [W, H] = [1024, 512]
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H })
  const g = c.getContext('2d')!
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  g.fillStyle = '#E9CFA6'
  g.fillRect(0, 0, W, H)
  const knots = Array.from({ length: 5 }, () => ({ x: 80 + rnd() * (W - 160), y: rnd() * H, r: 5 + rnd() * 8 }))
  for (let i = 0; i < 260; i++) {
    const y0 = rnd() * H, amp = 1 + rnd() * 5, ph = rnd() * 6.28, dark = rnd()
    g.strokeStyle = `rgba(${dark > 0.3 ? '148,96,48' : '255,240,214'},${0.05 + rnd() * 0.2})`
    g.lineWidth = 0.5 + rnd() * 2.2
    g.beginPath()
    for (let x = 0; x <= W; x += 16) {
      let y = y0 + Math.sin((x / W) * Math.PI * 2 + ph) * amp + Math.sin((x / W) * Math.PI * 6 + ph * 2) * amp * 0.3
      for (const k of knots) y += Math.sign(y - k.y || 1) * k.r * 1.6 * Math.exp(-(((x - k.x) / (k.r * 4)) ** 2) - ((y - k.y) / (k.r * 2.5)) ** 2) // the grain parts round a knot
      g.lineTo(x, y)
    }
    g.stroke()
  }
  for (const k of knots)
    for (let r = k.r; r > 1; r -= 1.6) {
      g.fillStyle = `rgba(112,64,28,${0.16 + 0.1 * (1 - r / k.r)})`
      g.beginPath(), g.ellipse(k.x, k.y, r * 1.5, r, 0, 0, 7), g.fill()
    }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}
export const wood = new THREE.MeshStandardMaterial({ map: grain(), vertexColors: true, roughness: 0.78 })

let n = 0
/** One sawn board, edges eased, grain along its longest side: each gets its own cut of the grain and a slightly different tone. */
export function board(w: number, h: number, d: number, x = 0, y = 0, z = 0, ease = 0.008) {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(ease, Math.min(w, h, d) * 0.45))
  const size = [w, h, d], long = size.indexOf(Math.max(...size)), k = n++
  const [pos, nor, uv] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('uv')]
  const [du, dv, tone] = [(k * 0.377) % 1, (k * 0.619) % 1, 0.86 + ((k * 0.4142) % 1) * 0.16]
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)], q = [nor.getX(i), nor.getY(i), nor.getZ(i)].map(Math.abs)
    const face = q.indexOf(Math.max(...q))
    const across = [0, 1, 2].find((a) => a !== long && a !== face)!
    uv.setXY(i, p[long] * 0.55 + du, p[across] * 1.1 + dv)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3).fill(tone), 3))
  return g.translate(x, y, z)
}
