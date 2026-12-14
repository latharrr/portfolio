import { Component, type ReactNode } from 'react'
import { useStore } from '../store/useStore'

// If the 3D stage throws (driver error, lost context, a failed lazy chunk) the visitor still gets the page:
// flip `lite` and let the plain version render, exactly as on a machine without WebGL.
export class StageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    useStore.setState({ lite: true })
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}
