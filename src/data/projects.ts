import { LINE_LENGTH_M, WORK_LAND } from './content'

// WORK wall + case studies. Copy is the user's own (step 7.3 brief): never invent numbers; RESULT stays 'TODO' until they supply it.
export const CATEGORIES = ['PRODUCT', 'INTERNAL TOOLS', 'AI', 'CLIENT WEB', '3D'] as const
export type Category = (typeof CATEGORIES)[number]

export type Project = {
  slug: string
  name: string
  cats: Category[]
  year: string
  problem: string
  built: string
  result: string
  stack: string[]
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

export const projects: Project[] = [
  {
    slug: 'picapool-ops', name: 'Picapool Ops Suite', cats: ['INTERNAL TOOLS'], year: '2025–26',
    problem: 'Campus launches ran on spreadsheets and WhatsApp chaos.',
    built: 'A role-based CRM, a WhatsApp API dashboard, deduped link attribution synced to Sheets, and merchant onboarding.',
    result: 'Powered a 2-month campus push reaching 3,000+ students; a flat-launch drive collected 1,000+ submissions in 72 hours.',
    stack: ['Next.js', 'Supabase', 'Railway', 'WhatsApp API', 'Vercel'], links: [], device: 'laptop', status: 'complete',
  },
  {
    slug: 'picapool-ai-analyst', name: 'AI Data Analyst', cats: ['AI'], year: '2026',
    problem: 'TODO',
    built: 'Natural-language questions over the schema; AST-validated SQL on a read-only Postgres role; a Telegram RAG bot sending founders daily metrics.',
    result: 'TODO',
    stack: ['Supabase', 'Postgres', 'Telegram'], links: [], device: 'laptop',
  },
  {
    slug: 'proofmart', name: 'ProofMart', cats: ['PRODUCT'], year: '2026',
    problem: 'TODO',
    built: 'Document-fraud and KYC verification API for fintech risk teams.',
    result: 'In progress.',
    stack: [], links: [{ label: 'GitHub', href: 'https://github.com/latharrr/Proofmart.shop' }], device: 'laptop',
  },
  {
    slug: 'saathi', name: 'Saathi', cats: ['AI'], year: '2026',
    problem: 'TODO',
    built: 'Personal AI agent for students, run from one WhatsApp chat. Hackathon build (team Bingo).',
    result: 'TODO',
    stack: ['WhatsApp API'],
    links: [{ label: 'Live', href: 'https://saathi.143.lat' }, { label: 'GitHub', href: 'https://github.com/latharrr/nextgen-hackathon-saathi' }],
    device: 'phone', status: 'complete',
  },
  {
    slug: 'linkedin-autopilot', name: 'LinkedIn Autopilot', cats: ['AI'], year: '2026',
    problem: 'TODO',
    built: 'Telegram brief → research → 2 drafts + images → human approval → auto-post.',
    result: 'TODO',
    stack: ['Python', 'Claude', 'Tavily', 'gpt-image-1', 'Supabase', 'LinkedIn Posts API'], links: [], device: 'phone',
  },
  {
    slug: 'gapl', name: 'Gapl', cats: ['PRODUCT'], year: '2025',
    problem: 'TODO',
    built: 'Resume intelligence SaaS: ATS scoring, recruiter simulation, gap detection, 4-week roadmap, Razorpay 4-tier pricing, admin funnel dashboard.',
    result: 'Solo build to learn payments.',
    stack: ['Razorpay'], links: [{ label: 'Live', href: 'https://gapl.deepanshulathar.com' }], device: 'laptop', status: 'complete',
  },
  {
    slug: 'sangsafar', name: 'SangSafar', cats: ['PRODUCT'], year: '2026',
    problem: 'TODO',
    built: 'Travel-buddy matching for students across colleges.',
    result: 'TODO',
    stack: [], links: [], device: 'laptop',
  },
  {
    slug: 'meridian', name: 'Meridian', cats: ['3D'], year: '2026',
    problem: 'TODO',
    built: 'Scroll-driven space launch from Earth through the Solar System.',
    result: 'TODO',
    stack: [], links: [{ label: 'GitHub', href: 'https://github.com/latharrr/Meridian-website' }], device: 'laptop',
  },
  {
    slug: 'spraykart', name: 'Spraykart', cats: ['CLIENT WEB', '3D'], year: '2026',
    problem: 'TODO',
    built: 'Immersive scroll-driven perfume store.',
    result: 'TODO',
    stack: [], links: [{ label: 'Live', href: 'https://spraykart-future.vercel.app' }], device: 'laptop',
  },
  {
    slug: 'second-crack', name: 'Second Crack', cats: ['3D'], year: '2026',
    problem: 'TODO',
    built: 'Scroll-effect coffee brand site.',
    result: 'TODO',
    stack: [], links: [], device: 'laptop',
  },
  {
    slug: 'sunstar', name: 'Sunstar Sales', cats: ['CLIENT WEB'], year: '2026',
    problem: 'TODO',
    built: 'Premium site for the manufacturer, with a 3D scroll sub-page.',
    result: 'TODO',
    stack: [], links: [], device: 'laptop',
  },
  {
    slug: 'tulips-oven', name: "Tulip's Oven", cats: ['CLIENT WEB'], year: '2026',
    problem: 'TODO',
    built: 'Home bakery site + SEO.',
    result: 'TODO',
    stack: [], links: [{ label: 'Live', href: 'https://tulipsoven.com' }], device: 'laptop',
  },
  {
    slug: 'shopsuhi', name: 'Shopsuhi', cats: ['CLIENT WEB'], year: '2026',
    problem: 'TODO',
    built: 'Shopify womenswear store redesign.',
    result: 'TODO',
    stack: ['Shopify'], links: [{ label: 'Live', href: 'https://shopsuhi.com' }], device: 'laptop',
  },
  {
    slug: '143-lat', name: '143.lat', cats: ['CLIENT WEB'], year: '2026',
    problem: 'TODO',
    built: 'Freelance studio site.',
    result: 'TODO',
    stack: [], links: [], device: 'laptop', status: 'complete',
  },
]

// shortcut: status 'complete' is set by hand on the four the owner named (2026-12-14); drop each override once its fields pass meetsRule.
export const complete = projects.filter((p) => status(p) === 'complete') // the WORK wall, case-study pager, sitemap
// WORK hall: one hero easel per complete project, their hero metres spread evenly from the landing to 226 m (where the
// hall pitch lifts), so the hall is always filled: 4 projects stand 14.4 m apart, more stand closer.
export const WORK_PITCH = complete.length > 1 ? (226 - WORK_LAND * LINE_LENGTH_M) / (complete.length - 1) : 12
export const archive = projects.filter((p) => status(p) === 'archive') // LIST view only: no case-study page

export const media = (slug: string, file: 'poster.avif' | 'loop.mp4' | '01.avif' | '02.avif' | '03.avif') => `/media/${slug}/${file}`
export const catLine = (p: Project) => `${p.cats.join(' · ')} / ${p.year}`

export const ticker = "● OPEN TO FOUNDER'S OFFICE & PRODUCT ROLES · 29 PRODUCTS SHIPPED · NOW BUILDING: PROOFMART ·"
