import { inject, track } from '@vercel/analytics'
import { stations } from '../data/content'
import { useStore } from '../store/useStore'

// Vercel Web Analytics: cookieless page views (pushState included, so /work/:slug counts) plus a few events.
if (import.meta.env.PROD) inject() // dev/preview page views would pollute the live numbers

useStore.subscribe((s, prev) => {
  if (s.entered && s.activeStation !== prev.activeStation) track('station_reached', { name: stations[s.activeStation].id })
  if (s.caseSlug && s.caseSlug !== prev.caseSlug) track('case_opened', { slug: s.caseSlug })
})

addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null
  if (!a) return
  if (a.protocol === 'mailto:') track('email_clicked')
  else if (a.host !== location.host) track('link_clicked', { name: a.textContent!.replace('↗', '').trim() || a.host })
}, true)
