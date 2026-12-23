import { stations } from '../data/content'
import { caseTitle, catLine, complete, filled } from '../data/projects'
import { useStore } from '../store/useStore'

// Document title + description follow the station hash and the open case study; closing a case restores the station's.
const NAME = 'Deepanshu Lathar'
const HOME = document.title
const DESC = document.querySelector<HTMLMetaElement>('meta[name="description"]')!
const HOME_DESC = DESC.content
const og = (k: string) => document.querySelector<HTMLMetaElement>(`meta[property="og:${k}"]`)

function apply(title: string, desc: string) {
  document.title = title
  DESC.content = desc
  og('title')?.setAttribute('content', title)
  og('description')?.setAttribute('content', desc)
}

const sync = ({ caseSlug, activeStation }: { caseSlug: string | null; activeStation: number }) => {
  const p = caseSlug && complete.find((x) => x.slug === caseSlug)
  if (p) return apply(caseTitle(p), filled(p.built) || `${p.name}: ${catLine(p)}.`)
  const label = stations[activeStation].label
  apply(activeStation ? `${label[0]}${label.slice(1).toLowerCase()} — ${NAME}` : HOME, HOME_DESC)
}
sync(useStore.getState())
useStore.subscribe((s, prev) => {
  if (s.caseSlug !== prev.caseSlug || s.activeStation !== prev.activeStation) sync(s)
})
