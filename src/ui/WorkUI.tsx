import { SHIPPED_COUNT, complete } from '../data/projects'
import { openCase } from '../lib/route'
import { useStore } from '../store/useStore'
import { hud } from './hud'
import { isMobile } from '../lib/device'

// "9 of 16 · Full list →": the LIST view lives in the case-study overlay, so open it on the first project, in list mode
export const WorkPill = ({ on }: { on: boolean }) => (
  <button className="pill work-pill" data-on={on || undefined} tabIndex={on ? 0 : -1} onClick={() => openCase(complete[0].slug, false, 'list')}>
    {complete.length} of {SHIPPED_COUNT} · Full list →
  </button>
)

// WORK chrome over the 3D wall: the one pill and the tile hover label (written by three/Wall.tsx).
export function WorkUI() {
  const on = useStore((s) => s.entered && s.activeStation === 4 && !s.caseSlug)
  return (
    <>
      {!isMobile && <WorkPill on={on} />}
      <p className="tile-label" aria-hidden ref={(e) => void (hud.label = e)} />
    </>
  )
}
