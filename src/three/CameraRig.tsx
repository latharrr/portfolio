import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store/useStore'

// The line, in metres. Forward is -z, eye height 1.7. Edit points to reshape the walk;
// keep total length near LINE_LENGTH_M so the meter reads true. Arc fraction u == scroll progress p.
export const PATH = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 1.7, 0),
  new THREE.Vector3(0, 1.7, -30),
  new THREE.Vector3(5, 1.7, -70),
  new THREE.Vector3(0, 1.7, -110),
  new THREE.Vector3(-5, 1.7, -150),
  new THREE.Vector3(0, 1.7, -190),
  new THREE.Vector3(0, 1.7, -235),
  new THREE.Vector3(0, 1.7, -285),
])

const look = new THREE.Vector3()

export function CameraRig() {
  const t = useRef(0)
  useFrame(({ camera }, dt) => {
    t.current = THREE.MathUtils.damp(t.current, useStore.getState().progress, 4, dt)
    PATH.getPointAt(t.current, camera.position)
    camera.lookAt(look.copy(camera.position).add(PATH.getTangentAt(t.current)))
  })
  return null
}
