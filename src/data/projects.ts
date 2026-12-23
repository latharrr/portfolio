
// WORK wall + case studies. Copy is the user's own (step 7.3 brief): never invent numbers; RESULT stays 'TODO' until they supply it.
export const CATEGORIES = ['Product', 'Internal tools', 'AI', 'Client web', '3D'] as const
export type Category = (typeof CATEGORIES)[number]

export type Project = {
  slug: string
  name: string
  what?: string // what it is, in a few words: the page title and heading of its case study
  cats: Category[]
  year: string
  problem: string
  built: string
  result: string
  stack: string[]
  // TODO(deepanshu): one real number per case study (ProofMart, Gapl, Spraykart, LpuTV, Saathi, Picapool Ops Suite, Sola, Meridian, Second Crack)
  metric?: { value: string; label: string }
  links: { label: string; href: string }[]
  device: 'laptop' | 'phone' // phone for the chat-bot builds
  realPoster?: boolean // true once a real poster.avif replaces the generated placeholder in public/media/<slug>
  status?: Status // hand override of the rule below; leave unset and the rule decides
}
export type Status = 'complete' | 'archive'

const real = (s: string) => s.trim() !== '' && !s.includes('TODO')
// complete = Problem, What I built and Result are all real, and it has a real poster or a live link
export const meetsRule = (p: Project) => real(p.problem) && real(p.built) && real(p.result) && (!!p.realPoster || p.links.some((l) => l.label === 'Live'))
export const status = (p: Project): Status => p.status ?? (meetsRule(p) ? 'complete' : 'archive')
export const filled = (s: string) => (real(s) ? s : '') // case-study fields: TODO renders as nothing

// TODO(deepanshu): the site used to claim 29 products but only these 16 are listed. Add 017–029 here (name, category, year,
// one-liner, stack, link) and every count on the site follows. Also missing: stack and link for SangSafar and Sunstar Sales.
export const projects: Project[] = [
  {
    slug: 'proofmart', name: 'ProofMart', what: 'document forensics API', cats: ['Product'], year: '2026',
    problem: 'Fintech risk teams re-check PDF bank statements by hand, and an LLM verdict on a document is not something you can audit.',
    built: 'An explainable document-forensics API: deterministic checks on balances and duplicate rows, every finding pinned to its page, row and box, returning REVIEW or INCONCLUSIVE rather than guessing.',
    result: 'In production use at one company for document verification.',
    stack: ['Next.js', 'TypeScript', 'Supabase', 'Tesseract.js', 'Vercel'],
    links: [{ label: 'Live', href: 'https://proofmart.shop' }, { label: 'GitHub', href: 'https://github.com/latharrr/Proofmart.shop' }],
    device: 'laptop', realPoster: true, status: 'complete',
  },
  // TODO(deepanshu): new Gapl screenshot of a real result (no SAMPLE badge) as poster.avif, 01.avif, sm/ copy and og.jpg. loop.mp4
  // was recorded with its left edge cut off ("apl reads…"), so it stays off until a new recording replaces it.
  {
    slug: 'gapl', name: 'Gapl', what: 'AI resume checker', cats: ['Product'], year: '2025',
    problem: 'Recruiters give a resume about six seconds, and the candidate never finds out what sank it.',
    built: 'Resume intelligence SaaS: ATS scoring, a recruiter simulation, gap detection, a four-week roadmap and Razorpay checkout.',
    result: 'Live beta at gapl.143.lat, built solo. My 44-document test set caught a bug that turned real resumes away; all 44 now pass.',
    stack: ['Next.js', 'TypeScript', 'Firebase', 'Claude', 'Razorpay', 'Resend'],
    links: [{ label: 'Live', href: 'https://gapl.143.lat' }, { label: 'GitHub', href: 'https://github.com/latharrr/gapl' }],
    device: 'laptop', realPoster: true, status: 'complete',
  },
  {
    slug: 'spraykart', name: 'Spraykart', what: 'Shopify perfume store', cats: ['Client web'], year: '2026',
    problem: 'A perfume retailer needed a storefront that sells the smell through a screen.',
    built: 'Scroll-driven Shopify storefront: custom theme sections, product storytelling and launch campaigns for the store.',
    result: 'Live and selling at spraykart.com.',
    stack: ['Shopify', 'Liquid'],
    links: [{ label: 'Live', href: 'https://spraykart.com' }],
    device: 'laptop', realPoster: true, status: 'complete',
  },
  {
    slug: 'lputv', name: 'LpuTV', what: 'student video chat on WebRTC', cats: ['Product'], year: '2026',
    problem: 'A campus holds thousands of strangers and offers no low-stakes way to meet one.',
    built: 'Anonymous text and video chat between students. No sign-up: you are paired at random, and nobody sees who you are until both say yes.',
    result: 'Live at lputv.com. Load-tested to 10,000 simulated users with no failed matches.',
    stack: ['React', 'Node.js', 'Socket.IO', 'WebRTC', 'SQLite'],
    links: [{ label: 'Live', href: 'https://lputv.com' }, { label: 'GitHub', href: 'https://github.com/latharrr/lpuconnect' }],
    device: 'phone', realPoster: true, status: 'complete',
  },
  {
    slug: 'saathi', name: 'Saathi', what: 'WhatsApp AI agent for students', cats: ['AI'], year: '2026',
    problem: 'Students chase results, marks, notices and leave balance across a dozen college portals.',
    built: 'A personal agent that reads your own LPU account and answers in plain words in one WhatsApp chat, and sends nothing until you tap yes. Hackathon build (team Bingo).',
    result: '1st Rank, AI for Education, NextGen AI Hackathon 2026. Live at saathi.143.lat, invite only for now.',
    stack: ['TypeScript', 'Node.js', 'Claude', 'Supabase', 'WhatsApp API'],
    links: [{ label: 'Live', href: 'https://saathi.143.lat' }, { label: 'GitHub', href: 'https://github.com/latharrr/saathi-case-study' }],
    device: 'phone', realPoster: true, status: 'complete',
  },
  {
    slug: 'picapool-ops', name: 'Picapool Ops Suite', what: 'startup internal tools', cats: ['Internal tools'], year: '2025–26',
    problem: 'Campus launches ran on spreadsheets and WhatsApp chaos.',
    built: 'A role-based CRM, a WhatsApp API dashboard, deduped link attribution synced to Sheets, and merchant onboarding.',
    result: 'Powered a 2-month campus push reaching 3,000+ students; a flat-launch drive collected 1,000+ submissions in 72 hours.',
    stack: ['Next.js', 'Supabase', 'Railway', 'WhatsApp API', 'Vercel'],
    links: [{ label: 'Live', href: 'https://plan.picapool.tech' }],
    device: 'laptop', realPoster: true, status: 'complete',
  },
  {
    slug: 'sola', name: 'Sola', what: 'scroll-driven site concept', cats: ['3D'], year: '2026',
    problem: 'Freelancers are paid in lump sums and then pay tax out of the same account the rent comes from.',
    built: 'A scroll-driven product site for a freelancer bank account that sets aside tax and savings the moment money lands: a film, how it works, and the cards.',
    result: 'Live at sola.143.lat.',
    stack: ['JavaScript', 'Canvas'],
    links: [{ label: 'Live', href: 'https://sola.143.lat' }],
    device: 'laptop', realPoster: true, status: 'complete',
  },
  {
    slug: 'picapool-ai-analyst', name: 'AI Data Analyst', cats: ['AI'], year: '2026',
    problem: 'TODO',
    built: 'Natural-language questions over the schema; AST-validated SQL on a read-only Postgres role; a Telegram RAG bot sending founders daily metrics.',
    result: 'TODO',
    stack: ['Supabase', 'Postgres', 'Telegram'], links: [], device: 'laptop',
  },
  {
    slug: 'linkedin-autopilot', name: 'LinkedIn Autopilot', cats: ['AI'], year: '2026',
    problem: 'TODO',
    built: 'Telegram brief → research → 2 drafts + images → human approval → auto-post.',
    result: 'TODO',
    stack: ['Python', 'Claude', 'Tavily', 'gpt-image-1', 'Supabase', 'LinkedIn Posts API'], links: [], device: 'phone',
  },
  {
    slug: 'sangsafar', name: 'SangSafar', cats: ['Product'], year: '2026',
    problem: 'TODO',
    built: 'Travel-buddy matching for students across colleges.',
    result: 'TODO',
    stack: [], links: [], device: 'laptop',
  },
  {
    slug: 'meridian', name: 'Meridian', what: '3D solar system to scale', cats: ['3D'], year: '2026',
    problem: 'A solar system cannot be pictured honestly: every diagram cheats the distances, so nothing feels as far away as it is.',
    built: 'A scroll-driven flight from the launch pad past the Moon, Mars and the four giant planets, with sizes and distances to scale, light times that are real, and planet positions computed for the actual date.',
    result: 'Live at meridian.143.lat.',
    stack: ['Three.js', 'WebGL'],
    links: [{ label: 'Live', href: 'https://meridian.143.lat' }, { label: 'GitHub', href: 'https://github.com/latharrr/Meridian-website' }],
    device: 'laptop', realPoster: true, status: 'complete',
  },
  {
    slug: 'second-crack', name: 'Second Crack', what: '3D coffee roaster site', cats: ['3D'], year: '2026',
    problem: 'Coffee reads as a commodity online; the story of a roast does not survive a product grid.',
    built: 'A scroll-driven roaster site built on one idea, coffee is a fruit: the cherry splits as you scroll, then roast, origins, brew and the shop.',
    result: 'Live at second-crack.vercel.app.',
    stack: ['Three.js', 'GSAP'],
    links: [{ label: 'Live', href: 'https://second-crack.vercel.app' }],
    device: 'laptop', realPoster: true, status: 'complete',
  },
  {
    slug: 'sunstar', name: 'Sunstar Sales', cats: ['Client web'], year: '2026',
    problem: 'TODO',
    built: 'Premium site for the manufacturer, with a 3D scroll sub-page.',
    result: 'TODO',
    stack: [], links: [], device: 'laptop',
  },
  {
    slug: 'tulips-oven', name: "Tulip's Oven", cats: ['Client web'], year: '2026',
    problem: 'TODO',
    built: 'Home bakery site + SEO.',
    result: 'TODO',
    stack: [], links: [{ label: 'Live', href: 'https://tulipsoven.com' }], device: 'laptop',
  },
  {
    slug: 'shopsuhi', name: 'Shopsuhi', cats: ['Client web'], year: '2026',
    problem: 'TODO',
    built: 'Shopify womenswear store redesign.',
    result: 'TODO',
    stack: ['Shopify'], links: [{ label: 'Live', href: 'https://shopsuhi.com' }], device: 'laptop',
  },
  {
    slug: '143-lat', name: '143.lat', cats: ['Client web'], year: '2026',
    problem: 'TODO',
    built: 'Freelance studio site.',
    result: 'TODO',
    stack: [], links: [{ label: 'Live', href: 'https://143.lat' }], device: 'laptop',
  },
]
export const SHIPPED_COUNT = projects.length // every "N products" on the site and in index.html reads this

// shortcut: the six the owner named as his strongest live work (2026-12-14) carry status: 'complete' by hand; the rule
// takes over as each of the others gets real copy. Real posters replaced the generated placeholders for those six.
export const complete = projects.filter((p) => status(p) === 'complete') // the WORK wall, case-study pager, sitemap

export const archive = projects.filter((p) => status(p) === 'archive') // LIST view only: no case-study page

// Media is served immutable for a year (vercel.json), so a changed poster keeps the old URL alive in every browser
// that already saw it. Bump MEDIA_V whenever a poster, still or loop changes: the query string is the only way to
// make those clients fetch the new file.
export const MEDIA_V = '7'
export const media = (slug: string, file: 'poster.avif' | 'poster-2048.avif' | '01.avif' | '02.avif' | '03.avif') => `/media/${slug}/${file}?v=${MEDIA_V}`
// The phone WORK grid draws each poster about 170 px wide, so it gets a 640 px copy (public/media/sm, generated by
// tools/make-small-posters.mjs) instead of the 1280 px one the 3D wall and the case study use.
export const posterSmall = (slug: string) => `/media/sm/${slug}.avif?v=${MEDIA_V}`
// The case study's document title: the static page (vite.config.ts) and the open dialog (lib/meta.ts) must agree
export const caseTitle = (p: Project) => `${p.name}${p.what ? `: ${p.what}` : ''} — Deepanshu Lathar`
export const catLine = (p: Project) => `${p.cats.join(', ')}, ${p.year}`
