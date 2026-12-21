import { CATEGORIES, SHIPPED_COUNT, complete } from '../data/projects'
import { WORK_TITLE } from '../data/content'
import { openCase } from '../lib/route'
import { useStore } from '../store/useStore'
import { hud } from './hud'
import { isMobile } from '../lib/device'

const FILTERS = ['ALL', ...CATEGORIES] as const
export const workCount = `${WORK_TITLE} — ${String(complete.length).padStart(2, '0')} of ${SHIPPED_COUNT} shipped`
// the LIST view lives in the case-study overlay: open it on the first project, in list mode
export const openList = () => openCase(complete[0].slug, false, 'list')

// WORK chrome over the 3D wall: filter row, the top-right readout and the tile hover label (both written by three/Wall.tsx).
export function WorkUI() {
  const on = useStore((s) => s.entered && s.activeStation === 4 && !s.caseSlug)
  const filter = useStore((s) => s.workFilter)
  return (
    <>
      {!isMobile && <div className="work-filter" role="tablist" aria-label="Filter projects" data-on={on || undefined} style={{ '--c': 'var(--fg)' } as React.CSSProperties}>
        {FILTERS.map((f) => (
          <button key={f} role="tab" className="chip" aria-selected={filter === f} tabIndex={on ? 0 : -1} onClick={() => useStore.setState({ workFilter: f })}>
            {f}
          </button>
        ))}
      </div>}
      {!isMobile && <div className="work-head" data-on={on || undefined}>
        <p>{workCount}</p>
        <button className="chip" tabIndex={on ? 0 : -1} onClick={openList}>Full list →</button>
      </div>}
      <p className="tile-label" aria-hidden ref={(e) => void (hud.label = e)} />
    </>
  )
}
