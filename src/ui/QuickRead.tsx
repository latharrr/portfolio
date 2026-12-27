import type { MouseEvent } from 'react'
import { EMAIL, about, chrome, contact, experience, hero, pages, quick, services, servicesTitle, stack } from '../data/content'
import { SHIPPED_COUNT, catLine, complete, media, posterSmall, type Project } from '../data/projects'
import { canMotion, wantsRead } from '../lib/device'
import { scrollToStation } from '../lib/lenis'
import { openCase } from '../lib/route'
import { toggleMotion } from './BottomBar'
import { CopyEmail } from './Stations'

// The whole site as one plain page, for a reader with thirty seconds (and for reduced motion or no WebGL):
// who, numbers, work with results, then the rest. App renders it instead of the walk when `lite` is on.
const lead = complete.find((p) => p.slug === quick.lead) ?? complete[0]
const work = [lead, ...complete.filter((p) => p !== lead)]

function Case({ p, big }: { p: Project; big?: boolean }) {
  // a real link, so crawlers and new tabs reach the case study's own page; a plain click opens it here
  const link = {
    href: `/work/${p.slug}${wantsRead ? '?view=read' : ''}`,
    onClick: (e: MouseEvent) => void (e.metaKey || e.ctrlKey || e.shiftKey || (e.preventDefault(), openCase(p.slug))),
  }
  return (
    <li className={big ? 'q-case big' : 'q-case'}>
      <a className="q-shot" {...link}>
        <img src={posterSmall(p.slug)} srcSet={`${posterSmall(p.slug)} 640w, ${media(p.slug, 'poster.avif')} 1280w`}
          sizes={big ? '(max-width: 767px) 92vw, 760px' : '(max-width: 767px) 92vw, 600px'}
          alt={`${p.name}: ${p.what ?? catLine(p)}`} width={1280} height={800} loading={big ? 'eager' : 'lazy'} decoding="async" />
      </a>
      <div>
        <h3>{p.name}</h3>
        <p className="q-cat">{catLine(p)}</p>
        <p className="q-result">{p.result}</p>
        <p>{p.built}</p>
        <p className="q-links">
          <a {...link}>{p.name} case study</a>
          {p.links.map((l) => <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer">{l.label === 'Live' ? 'Visit site' : l.label}</a>)}
        </p>
      </div>
    </li>
  )
}

export function QuickRead() {
  return (
    <div className="quick" id="content" tabIndex={-1}>
      <section className="q-hero" aria-labelledby="q-h">
        <div>
          <h1 id="q-h">{chrome.name}</h1>
          <p className="q-claim">{hero.title}</p>
          <p className="q-sub">{hero.sub}</p>
          <div className="hero-cta">
            <a className="pill go" href="#work" onClick={(e) => (e.preventDefault(), scrollToStation(4))}>{hero.work}</a>
            <a className="pill" href="/resume" target="_blank" rel="noopener">{hero.resume}</a>
            <a className="pill" href={`mailto:${EMAIL}`}>{hero.mail}</a>
          </div>
        </div>
        <div className="q-walk">
          <img src="/assets/walk.jpg" srcSet="/assets/walk-450.avif 450w, /assets/walk-900.avif 900w" sizes="(max-width: 767px) 92vw, 560px" alt="" width={900} height={760} decoding="async" />
          {canMotion && <button className="pill go" onClick={toggleMotion}>{quick.walk}</button>}
        </div>
        <dl className="q-stats">
          {about.stats.map((s) => (
            <div key={s.label}><dt>{s.label}</dt><dd>{s.value.toLocaleString('en-US')}{s.plus && '+'}</dd></div>
          ))}
        </dl>
      </section>

      <section id="work" aria-labelledby="work-h">
        <h2 id="work-h">{quick.work}</h2>
        <ul className="q-work">{work.map((p, i) => <Case key={p.slug} p={p} big={!i} />)}</ul>
        <button className="pill go" onClick={() => openCase(complete[0].slug, false, 'list')}>See all {SHIPPED_COUNT} projects</button>
      </section>

      <section className="q-split" aria-labelledby="services-h">
        <h2 id="services-h">{servicesTitle}</h2>
        <dl className="q-rows">
          {services.map((s) => (
            <div key={s.id}>
              <dt><a href={`/expertise#${s.id}`}>{s.label}</a></dt>
              <dd>{s.body} <a href={s.link.href}>{s.link.label}</a></dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="about" className="q-split" aria-labelledby="about-h">
        <h2 id="about-h">{about.title}</h2>
        <div><p className="q-big">{about.body}</p><p className="q-cat">{about.worked}</p></div>
      </section>

      <section id="stack" className="q-split" aria-labelledby="stack-h">
        <h2 id="stack-h">{stack.title}</h2>
        <dl className="q-rows">
          {stack.chips.map((c) => (
            <div key={c.id}>
              <dt>{c.label}</dt>
              <dd>{c.body}<span className="q-cat">{stack.tags.filter((t) => t.chips.includes(c.id)).map((t) => t.name).join(', ')}</span></dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="experience" className="q-split" aria-labelledby="exp-h">
        <h2 id="exp-h">Experience</h2>
        <ol className="q-rows">
          {experience.map((e) => (
            <li key={e.id}>
              <p className="q-when">{e.when}</p>
              <div>
                <h3>{e.org}</h3>
                <p className="q-cat">{[e.role, e.type, e.place].filter(Boolean).join(', ')}</p>
                <p>{e.body} {e.link && <a href={e.link.href} target="_blank" rel="noopener noreferrer">{e.link.label}</a>}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="contact" className="contact q-contact" aria-labelledby="contact-h">
        <h2 id="contact-h">{contact.title[0]}<br />{contact.title[1]}</h2>
        <p><a className="cta" href={`mailto:${EMAIL}`}>{EMAIL}</a> <CopyEmail /></p>
        <ul>{contact.links.map((l) => <li key={l.label}><a href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a></li>)}</ul>
        <p className="q-note">{contact.note}<br />{contact.credit}</p>
        <ul className="q-pages">{pages.map((l) => <li key={l.href}><a href={l.href}>{l.label}</a></li>)}</ul>
      </section>
    </div>
  )
}
