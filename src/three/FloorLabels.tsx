import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import fontUrl from '@fontsource/archivo/files/archivo-latin-800-normal.woff?url'
import { LINE_LENGTH_M, stations } from '../data/content'
import { LABEL_AT_M, rig } from './CameraRig'
import { frame } from './Corridor'
import { ROOMS, T, hex } from '../styles/palette'

const ss = THREE.MathUtils.smoothstep

// One word per station, laid across the floor LABEL_AT_M past the line: reads left→right from the
// approaching camera, letter tops pointing down the corridor. Sized to fit the 8 m corridor.
const labels = stations.slice(1).map((st, i) => {
  const s = st.start * LINE_LENGTH_M + LABEL_AT_M
  const { p, yaw } = frame(s / LINE_LENGTH_M)
  const size = Math.min(2.4, 6.6 / (st.floor.length * 0.64))
  return { key: st.id, text: st.floor, s, p, rot: yaw + Math.PI, size, color: st.id === 'work' ? T.ink : hex(ROOMS[i + 1].room) }
})

// Painted on the stone in the room's pigment; it comes up as the camera arrives.
export function FloorLabels() {
  const mats = useRef<THREE.MeshBasicMaterial[]>([])
  useFrame(() => {
    const cam = rig.t * LINE_LENGTH_M
    labels.forEach((l, i) => {
      const m = mats.current[i]
      if (m) m.opacity = 0.9 * ss(cam, l.s - 30, l.s - 16)
    })
  })
  return labels.map((l, i) => (
    <Text
      key={l.key}
      font={fontUrl}
      fontSize={l.size}
      letterSpacing={-0.02}
      anchorX="center"
      anchorY="middle"
      color={l.color}
      position={[l.p.x, 0.008, l.p.z]}
      rotation={[-Math.PI / 2, 0, l.rot]}
    >
      {l.text}
      <meshBasicMaterial ref={(el) => void (el && (mats.current[i] = el))} transparent opacity={0} depthWrite={false} />
    </Text>
  ))
}
