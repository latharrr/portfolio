import { EMAIL, PITCH, ROLE, about, boot, contact, experience, hero, pages, quick, services, servicesTitle, stack } from './data/content'
import { cases } from './data/cases'
import { caseTitle, catLine, complete, filled, media, posterSmall, projects, type Project } from './data/projects'

// What the build writes outside the app: plain HTML inside #root, JSON-LD, the sitemap and llms.txt, all from the app's own data.
// vite.config.ts puts each in its place; nothing here ships in the bundle.
export const SITE = 'https://deepanshulathar.com'
const NAME = 'Deepanshu Lathar'
// Bump when the copy changes: the case studies' "Updated" line, their schema and the sitemap's lastmod read it.
const UPDATED = '2026-12-23'
const PUBLISHED = '2026-12-15' // when /work/<slug> first went live
const day = new Date(UPDATED).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const a = (l: { label: string; href: string }) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`
const li = <T>(xs: T[], f: (x: T) => string) => `<ul>${xs.map((x) => `<li>${f(x)}</li>`).join('\n')}</ul>`
const lead = complete.find((p) => p.slug === quick.lead) ?? complete[0]
const work = [lead, ...complete.filter((p) => p !== lead)] // the quick read's order

// ---------- / : for crawlers and visitors without JavaScript ----------
const row = (p: Project) => {
  const link = p.links[0], own = complete.includes(p)
  return `<h3>${own ? a({ label: p.name, href: `/work/${p.slug}` }) : esc(p.name)}</h3><p>${esc(p.what ?? catLine(p))}, ${p.year}. ${esc(filled(p.built))} ${esc(filled(p.result))}${link ? ` ${a({ label: link.href.replace('https://', ''), href: link.href })}` : ''}</p>`
}
// The boot screen, in the static HTML: without it nothing paints until the main chunk has parsed (1.4 s on a slow
// phone), so the first paint was a blank page. BootLoader replaces it the moment React mounts; /work/<slug> swaps this
// whole block for its case page, and the noscript rule in index.html hides it.
const bootHtml = `<div class="boot boot-static" aria-hidden="true"><div class="boot-bg"></div><div class="boot-center"><p class="boot-name">${esc(boot.name)}</p><div class="boot-bar"><span>${esc(boot.from)}</span><i></i><span>${esc(boot.to)}</span></div></div></div>`

export const homeHtml = `${bootHtml}<main class="prerender"><h1>${NAME} — ${esc(ROLE)}</h1><p>${esc(hero.title)}</p><p>${esc(hero.sub)}</p>
<h2>${esc(servicesTitle)}</h2>${li(services, (s) => `<h3>${a({ label: s.label, href: `/expertise#${s.id}` })}</h3><p>${esc(s.body)} ${a(s.link)}</p>`)}
<h2>Work</h2>${li([...work, ...projects.filter((p) => !complete.includes(p))], row)}
<h2>About</h2><p>${esc(about.title)} ${esc(about.body)} ${esc(about.worked)}</p>${li(about.stats, (s) => `${s.value.toLocaleString('en-US')}${s.plus ? '+' : ''} ${esc(s.label)}`)}
<h2>Experience</h2>${li(experience, (e) => `<h3>${esc(e.org)}</h3><p>${esc(e.role)}, ${esc(e.when)}. ${esc(e.body)}</p>`)}
<h2>Stack</h2>${li(stack.chips, (c) => `${esc(c.label)}: ${esc(c.body)} ${esc(stack.tags.filter((t) => t.chips.includes(c.id)).map((t) => t.name).join(', '))}`)}
<h2>Contact</h2><p>${a({ label: EMAIL, href: `mailto:${EMAIL}` })}</p><p>${contact.links.map(a).join(' · ')}</p><p>${esc(contact.note)}</p>
<p>${pages.map(a).join(' · ')}</p></main>`

// ---------- /work/<slug> : a whole page, in the quick read's classes. Shown as it stands when there is no 3D walk (main.tsx) ----------
const split = (h: string, body: string) => `<section class="q-split"><h2>${esc(h)}</h2><div class="q-body">${body}</div></section>`
export function caseHtml(p: Project) {
  const c = cases[p.slug], i = work.indexOf(p), n = work.length
  const near = [work[(i + 1) % n], work[(i + 2) % n]]
  const links = p.links.map((l) => a({ href: l.href, label: l.label === 'Live' ? `Visit ${new URL(l.href).host}` : `${l.label} repository` }))
  return `<div class="prerender q-page">
<header class="q-top"><a class="pill" href="/">${NAME}</a><nav aria-label="Site">${a({ label: 'Work', href: '/#work' })}${a(pages[0])}${a({ label: 'Contact', href: '#contact' })}</nav></header>
<main class="quick" id="content">
<section class="q-case-hero" aria-labelledby="q-h">
<nav class="q-crumbs" aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a href="/#work">Work</a></li><li aria-current="page">${esc(p.name)}</li></ol></nav>
<h1 id="q-h">${esc(p.name)}${p.what ? ` <span>${esc(p.what)}</span>` : ''}</h1>
<p class="q-big">${esc(c.intro)}</p>
<p class="q-links">${links.join('')}</p>
<p class="q-cat">By <a href="/" rel="author">${NAME}</a>, full-stack AI engineer in India. Updated <time datetime="${UPDATED}">${day}</time>.</p>
<img src="${media(p.slug, 'poster.avif')}" srcset="${posterSmall(p.slug)} 640w, ${media(p.slug, 'poster.avif')} 1280w, ${media(p.slug, 'poster-2048.avif')} 2048w" sizes="(max-width: 1280px) 94vw, 1216px" width="1280" height="800" alt="${esc(c.alt)}" fetchpriority="high">
</section>
<section class="q-split"><h2>At a glance</h2><dl class="q-rows">${[['Result', p.result], ['Status', c.status], ['Built with', p.stack.join(', ')], ['Type', catLine(p)]].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></section>
${split('The problem', `<p>${esc(p.problem)}</p>`)}
${split('What I built', `<p>${esc(p.built)}</p>`)}
${c.sections.map((s) => split(s.h, s.body)).join('\n')}
<section class="q-split"><h2>More work</h2><div class="q-body">${li(near, (q) => `<a class="q-more" href="/work/${q.slug}">${esc(q.name)}</a><span class="q-cat">${esc(q.what ?? catLine(q))}</span>`)}<p>Need something like this? Here's ${a({ label: 'what I build for startups', href: pages[0].href })}.</p></div></section>
<section id="contact" class="contact q-contact" aria-labelledby="contact-h">
<h2 id="contact-h">${contact.title.map(esc).join('<br>')}</h2>
<p><a class="cta" href="mailto:${EMAIL}">${EMAIL}</a></p>
<ul>${contact.links.map((l) => `<li>${a(l)}</li>`).join('')}</ul>
<p class="q-note">${esc(contact.note)}</p>
<ul class="q-pages">${pages.map((l) => `<li>${a(l)}</li>`).join('')}</ul>
</section>
</main></div>`
}

// ---------- structured data ----------
const PERSON = `${SITE}/#person`
const person = {
  '@type': 'Person', '@id': PERSON, name: NAME, url: `${SITE}/`, image: `${SITE}/assets/portrait.webp`, jobTitle: ROLE, description: PITCH,
  email: `mailto:${EMAIL}`, address: { '@type': 'PostalAddress', addressLocality: 'Phagwara', addressRegion: 'Punjab', addressCountry: 'IN' }, worksFor: { '@type': 'Organization', name: 'Picapool' },
  knowsAbout: [...services.map((s) => s.label), ...stack.tags.filter((t) => t.chips.includes('ai') || t.chips.includes('tools')).map((t) => t.name)],
  award: '1st Rank, AI for Education, NextGen AI Hackathon 2026',
  sameAs: ['https://www.linkedin.com/in/deepanshulathar', 'https://github.com/latharrr', 'https://143.lat'],
}
const website = { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: NAME, inLanguage: 'en', publisher: { '@id': PERSON } }
export function jsonLd(p?: Project) {
  const url = p && `${SITE}/work/${p.slug}`, live = p?.links.find((l) => l.label === 'Live')
  const page = p ? [
    { '@type': 'Article', '@id': `${url}#article`, headline: `${p.name}${p.what ? `: ${p.what}` : ''}`, description: caseDesc(p), image: ogImage(p), datePublished: PUBLISHED, dateModified: UPDATED,
      author: { '@id': PERSON }, publisher: { '@id': PERSON }, mainEntityOfPage: url, isPartOf: { '@id': website['@id'] }, inLanguage: 'en', keywords: p.stack.join(', '),
      about: { '@type': 'CreativeWork', name: p.name, ...(live && { url: live.href }), creator: { '@id': PERSON } } },
    { '@type': 'BreadcrumbList', itemListElement: [['Home', `${SITE}/`], ['Work', `${SITE}/#work`], [p.name, url]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) },
  ] : [{ '@type': 'ProfilePage', '@id': `${SITE}/#page`, url: `${SITE}/`, name: `${NAME} — ${ROLE}`, dateModified: UPDATED, mainEntity: { '@id': PERSON }, isPartOf: { '@id': website['@id'] }, inLanguage: 'en' }]
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': [...page, person, website] }).replace(/</g, '\\u003c')
}

// ---------- a case study's head: the same title lib/meta.ts sets when the dialog opens ----------
const ogImage = (p: Project) => `${SITE}/media/${p.slug}/og.jpg`
// first sentences of the intro that fit a search result
export function caseDesc(p: Project) {
  let d = ''
  for (const s of cases[p.slug].intro.split(/(?<=[.?!]) /)) {
    if (d && d.length + s.length + 1 > 158) break
    d += (d && ' ') + s
  }
  return d
}
export function toCase(home: string, p: Project) {
  const title = esc(caseTitle(p)), desc = esc(caseDesc(p)), url = `${SITE}/work/${p.slug}`, img = ogImage(p)
  const attr = (html: string, key: string, v: string) => html.replace(new RegExp(`((?:name|property|rel)="${key}" (?:content|href)=")[^"]*`), (_, k) => k + v)
  let html = home.replace(homeHtml, () => caseHtml(p)).replace(jsonLd(), () => jsonLd(p)).replace(/<title>.*?<\/title>/, () => `<title>${title}</title>`)
  for (const [k, v] of Object.entries({ description: desc, canonical: url, 'og:type': 'article', 'og:url': url, 'og:title': title, 'og:description': desc, 'og:image': img, 'twitter:image': img })) html = attr(html, k, v)
  return html
}

// ---------- sitemap.xml and llms.txt ----------
export const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['/', ...work.map((p) => `/work/${p.slug}`), ...pages.map((p) => p.href), '/labs/privacy'].map((u) => `  <url><loc>${SITE}${u}</loc>${['/support', '/privacy', '/labs/privacy'].includes(u) ? '' : `<lastmod>${UPDATED}</lastmod>`}</url>`).join('\n')}
</urlset>
`
export const llms = `# ${NAME}

> ${PITCH}

${about.body} ${about.worked} ${contact.note} Email: ${EMAIL}. Portfolio: ${SITE}/

## ${servicesTitle.replace('.', '')}

${services.map((s) => `- [${s.label}](${SITE}/expertise#${s.id}): ${s.body}`).join('\n')}

## Case studies

${work.map((p) => `- [${p.name}${p.what ? `: ${p.what}` : ''}](${SITE}/work/${p.slug}): ${cases[p.slug].intro} ${p.result}`).join('\n')}

## Track record

${[...about.stats.map((s) => `${s.value.toLocaleString('en-US')}${s.plus ? '+' : ''} ${s.label}`), ...experience.map((e) => `${e.org}: ${e.role}, ${e.when}. ${e.body}`)].map((x) => `- ${x}`).join('\n')}

## More

${pages.slice(0, 4).map((l) => `- [${l.label}](${SITE}${l.href}): ${l.about}`).join('\n')}
${contact.links.filter((l) => l.href.startsWith('http')).map((l) => `- [${l.label}](${l.href})`).join('\n')}
`
