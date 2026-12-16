import { WORK_LAND } from '../data/content'
import { complete } from '../data/projects'
import { useStore } from '../store/useStore'
import { lenis, toP, toS, walk } from './lenis'

// Case studies live at /work/:slug (pushState). Back, Esc and ✕ close; next/prev replace the URL so one Back always closes.
const slugAt = (path: string) => {
  const s = path.match(/^\/work\/([\w-]+)\/?$/)?.[1]
  return s && complete.some((p) => p.slug === s) ? s : null
}
export const deep = slugAt(location.pathname)

const show = (slug: string, flip = false, viewMode: 'slider' | 'list' = 'slider') => {
  useStore.setState({ caseSlug: slug, flip, viewMode })
  lenis.stop()
}
const shut = () => {
  useStore.setState({ caseSlug: null, covered: false, flip: false })
  lenis.start()
}

export function openCase(slug: string, flip = false, viewMode: 'slider' | 'list' = 'slider') {
  if (useStore.getState().caseSlug) return
  show(slug, flip, viewMode)
  history.pushState({ case: true }, '', `/work/${slug}`)
}
export function showCase(slug: string) {
  useStore.setState({ caseSlug: slug })
  history.replaceState({ case: true }, '', `/work/${slug}`)
}
export const closeCase = () => (history.state?.case ? history.back() : (history.replaceState(null, '', '/#work'), shut()))

addEventListener('popstate', () => {
  const s = slugAt(location.pathname)
  if (s) show(s)
  else if (useStore.getState().caseSlug) shut()
})

// Deep link, called once the loader is gone: put /#work under it in history (so Back closes the case, not the site),
// stand the walk over the wall, then open.
export function enterDeep() {
  if (!deep) return false
  history.replaceState(null, '', '/#work')
  lenis.scrollTo(Math.round(toS(WORK_LAND) * lenis.limit), { immediate: true, force: true })
  walk.p = toP(lenis.progress)
  walk.v = 0
  openCase(deep)
  return true
}
