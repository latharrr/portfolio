import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import fontUrl from '@fontsource/sora/files/sora-latin-800-normal.woff?url'
import { LINE_LENGTH_M, stations } from '../data/content'
import { LABEL_AT_M, rig } from './CameraRig'
import { frame } from './Corridor'

const ss = THREE.MathUtils.smoothstep
const WHITE = new THREE.Color('#e8e8e8')

// One word per station, laid across the floor LABEL_AT_M past the line: reads left→right from the
// approaching camera, letter tops pointing down the corridor. Sized to fit the 8 m corridor.
const labels = stations.slice(1).map((st) => {
  const s = st.start * LINE_LENGTH_M + LABEL_AT_M
  const { p, yaw } = frame(s / LINE_LENGTH_M)
  const size = Math.min(1.6, 7 / (st.floor.length * 0.72))
  return { key: st.id, text: st.floor, s, p, rot: yaw + Math.PI, size, color: WHITE.clone().lerp(new THREE.Color(st.color), 0.3) }
})

// Texture, not a headline: 10% opacity, 28% as the camera arrives. No halo.
export function FloorLabels() {
  const mats = useRef<THREE.MeshBasicMaterial[]>([])
  useFrame(() => {
    const cam = rig.t * LINE_LENGTH_M
    labels.forEach((l, i) => {
      const m = mats.current[i]
      // blending is in linear light: ^2.2 makes 10%/28% read as 10%/28% on screen
      if (m) m.opacity = (0.1 + 0.18 * ss(cam, l.s - 18, l.s - 8)) ** 2.2
    })
  })
  return labels.map((l, i) => (
    <Text
      key={l.key}
      font={fontUrl}
      fontSize={l.size}
      letterSpacing={0.04}
      anchorX="center"
      anchorY="middle"
      color={l.color}
      position={[l.p.x, 0.02, l.p.z]}
      rotation={[-Math.PI / 2, 0, l.rot]}
    >
      {l.text}
      <meshBasicMaterial ref={(el) => void (el && (mats.current[i] = el))} transparent opacity={0.006} depthWrite={false} toneMapped={false} />
    </Text>
  ))
}
