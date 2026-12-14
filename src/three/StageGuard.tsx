import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useStore } from '../store/useStore'

// Fail safe for the stage: a lost WebGL context flips the same `lite` flag the no-WebGL path uses.
// No pixel sampling: the light rooms (EXPERIENCE cards up close, the WORK gallery) read as flat paper and tripped it.
export function StageGuard() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const canvas = gl.domElement
    const lost = () => useStore.setState({ lite: true })
    canvas.addEventListener('webglcontextlost', lost, false)
    return () => canvas.removeEventListener('webglcontextlost', lost)
  }, [gl])
  return null
}
