import { LINE_LENGTH_M, stations } from '../data/content'
import { useStore } from '../store/useStore'

// shortcut: plain readout for the greybox, gets the vertical meter + dot in the UI-chrome step.
export function DistanceMeter() {
  const progress = useStore((s) => s.progress)
  const station = stations[useStore((s) => s.activeStation)]
  const m = String(Math.round(progress * LINE_LENGTH_M)).padStart(3, '0')
  return (
    <div className="meter" aria-hidden>
      {station.n} {station.label} · {m} / {LINE_LENGTH_M} m · p {progress.toFixed(3)}
    </div>
  )
}
