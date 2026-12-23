import { SHIPPED_COUNT, complete } from './projects'

// All copy, stations and stats live here. Components read, never hardcode.
export const LINE_LENGTH_M = 250
// Nav / key 5 / #work land here, not at the WORK line: the camera stands 3 m short of the project block (three/Wall.tsx).
export const WORK_LAND = 0.667
// WORK hall: one hero easel per complete project, their hero metres spread evenly from the landing to HALL_END, so the hall
// is always filled. 197, not later: an easel stands 7–14 m past its hero metre, and from 205 m the walk bends and narrows
// to 4 m, so a later board pokes into the wall fins or the camera's path (Wall.tsx clearance).
export const HALL_END = 197
export const WORK_PITCH = complete.length > 1 ? (HALL_END - WORK_LAND * LINE_LENGTH_M) / (complete.length - 1) : 12

export const stations = [
  // each station is a room with its own wall colour: see ROOMS in styles/palette.ts
  { id: 'home', n: '01', label: 'Home', floor: 'THE QUESTION', start: 0 },
  { id: 'about', n: '02', label: 'About', floor: 'ABOUT', start: 0.086 },
  { id: 'stack', n: '03', label: 'Stack', floor: 'STACK', start: 0.223 },
  { id: 'experience', n: '04', label: 'Experience', floor: 'EXPERIENCE', start: 0.42 },
  { id: 'work', n: '05', label: 'Work', floor: 'WORK', start: 0.6 },
  { id: 'contact', n: '06', label: 'Contact', floor: 'SHIPPED', start: 0.869 },
] as const

// The contact CTA mails and copies this. While it holds TODO the CTA falls back to LinkedIn, and `npm run build` refuses to run.
export const EMAIL = 'deepanshu@143.lat'
export const ROLE = 'Full-Stack AI Engineer'
// What the site is found for: the home page's meta description, share card, structured data and llms.txt. 155 characters at most.
export const PITCH = `Full-stack AI engineer in Delhi NCR building internal tools, AI agents and automations for startups. 15+ tools in 8 weeks, ${SHIPPED_COUNT} products shipped.`
export const WORK_TITLE = 'Selected work'

export const contact = {
  title: ['Got a product question?', "Let's ship the answer."],
  links: [
    { label: 'LinkedIn', href: 'https://linkedin.com/in/deepanshulathar' },
    { label: 'GitHub', href: 'https://github.com/latharrr' },
    { label: 'Resume', href: '/resume' },
    { label: 'Freelance', href: 'https://143.lat' },
  ],
  note: 'Delhi NCR. Open to AI engineer and founding engineer roles. I reply within 24 hours.',
  mail: `Email ${EMAIL}`,
  copy: 'Copy email',
  copyDone: 'Copied',
  copied: 'Address copied',
  credit: 'Designed and built by Deepanshu Lathar, 2026.',
  top: 'Back to top',
  start: 'Back to the start',
  end: `${LINE_LENGTH_M} metres, ${SHIPPED_COUNT} products shipped`, // aerial ending, above Back to start
}

export const hero = {
  title: 'From product question to shipped software.',
  sub: 'Full-stack AI engineer in Delhi NCR. I build internal tools, AI agents and automations for startups.',
  work: 'See the work',
  resume: 'Resume',
  mail: 'Email me',
}

// The plain one-page version (ui/QuickRead.tsx). `lead` = the project shown first and largest.
export const quick = {
  open: 'Quick read',
  walk: 'Take the 3D walk',
  short: '3D walk',
  work: 'Selected work',
  lead: 'picapool-ops',
}

export const boot = {
  name: 'Deepanshu Lathar',
  from: 'Question',
  to: 'Shipped',
  enter: 'Enter',
}

// UI chrome (top bar, meter, bottom bar)
export const chrome = {
  name: 'Deepanshu Lathar',
  status: 'Open to roles',
  soundOn: 'Sound on',
  soundOff: 'Sound off',
  menu: 'Menu',
  close: 'Close',
  hint: 'Scroll to walk with me. Click to drop a crab.',
  hintTouch: 'Scroll to walk with me. Tap to drop a crab.',
  swipe: 'Swipe up to walk',
  hear: 'Play the walls with sound',
  aim: 'Throw a crab in the crate',
  caught: 'in the crate',
  skip: 'Skip to work',
}

// ---------- Step 6: station content ----------
export const about = {
  title: "An engineer in the founder's office.",
  body: 'I find the product question, build the tool myself, from the database to the screen, and keep shipping until people use it.',
  stats: [
    { value: SHIPPED_COUNT, plus: false, label: 'products shipped' },
    { value: 15, plus: true, label: 'internal tools in 8 weeks' },
    { value: 3000, plus: true, label: 'students reached in 2 months' },
    { value: 1000, plus: true, label: 'submissions in 72 hours' },
  ],
  worked: 'Worked with Picapool, Unilyf, LPU and freelance clients.',
}

// What I'm hired for: on the quick read, the static home page and llms.txt. `id` is its section on /expertise.
export const services = [
  { id: 'tools', label: 'Internal tools', link: { label: 'Picapool Ops Suite', href: '/work/picapool-ops' },
    body: 'CRMs, dashboards and onboarding flows for teams that have outgrown spreadsheets. I shipped 15+ for Picapool in 8 weeks.' },
  { id: 'ai', label: 'AI agents', link: { label: 'Saathi', href: '/work/saathi' },
    body: 'Agents that answer from your own data and wait for a yes before they change anything. Mine won 1st Rank, AI for Education, at the NextGen AI Hackathon 2026.' },
  { id: 'automations', label: 'Automations', link: { label: 'AI receptionist demo', href: '/labs/whatsapp-receptionist' },
    body: 'Replies, reports and data entry that run without anyone chasing them, built with n8n, Python and AI, in the tools your team already uses.' },
]
export const servicesTitle = 'What I do for startups.'

// The pages outside the walk: the quick read and the case studies link them, llms.txt describes them, the sitemap lists them.
export const pages = [
  { href: '/expertise', label: 'What I build', about: 'Internal tools, AI agents, automations and attribution for startups, with the proof behind each.' },
  { href: '/labs', label: 'Lathar Labs', about: 'My one-person software studio.' },
  { href: '/labs/whatsapp-receptionist', label: 'WhatsApp receptionist', about: 'An AI receptionist for small businesses, with a demo you can message.' },
  { href: '/sidequests', label: 'Sidequests', about: 'Essays from a 30-day writing challenge, and a live count of my open-source work.' },
  { href: '/support', label: 'Support', about: 'How to chip in for the servers behind the demos.' },
  { href: '/privacy', label: 'Privacy', about: 'What this site measures and how to turn it off.' },
]

// Chips filter the STACK tag cloud. `chips` on a tag = ids it lights up for.
export const stack = {
  title: 'What I build with.',
  chips: [
    { id: 'product', label: 'Product', body: 'From fuzzy problem to working MVP: specs, flows, analytics, iteration.' },
    { id: 'growth', label: 'Growth', body: 'Campus GTM, attribution, referral loops and launch campaigns that move numbers.' },
    { id: 'tools', label: 'Internal tools', body: 'CRMs, dashboards and ops systems teams actually use.' },
    { id: 'ai', label: 'AI automation', body: 'Agents, RAG bots and n8n workflows that replace manual work.' },
    { id: 'web', label: 'Web & 3D', body: 'Shopify stores, scroll-driven 3D sites, high-performance frontends.' },
  ],
  defaultChip: 3, // AI AUTOMATION
  hint: 'Pick a tool to see where it shipped.',
  // usedIn is a first draft from the project list: check and correct before launch
  tags: [
    { name: 'Next.js', chips: ['product', 'tools', 'web'], usedIn: ['Saathi', '143.lat', 'Picapool internal suite'] },
    { name: 'React', chips: ['tools', 'web'], usedIn: ['Picapool internal suite', 'Gapl', 'this portfolio'] },
    { name: 'TypeScript', chips: ['product', 'tools', 'web'], usedIn: ['Saathi', 'RushMeal', 'this portfolio'] },
    { name: 'Node.js', chips: ['tools', 'ai'], usedIn: ['Saathi', 'Oven Xpress AI', 'RushMeal'] },
    { name: 'Supabase', chips: ['product', 'tools'], usedIn: ['yourprofessionals CMS'] },
    { name: 'n8n', chips: ['ai', 'tools', 'growth'], usedIn: ['Picapool internal suite'] },
    { name: 'WhatsApp Business API', chips: ['ai', 'tools', 'growth'], usedIn: ['Picapool CRM', 'Saathi', 'RushMeal', 'Oven Xpress AI'] },
    { name: 'Telegram Bot API', chips: ['ai', 'growth'], usedIn: ['ops alert bots'] },
    { name: 'OpenAI / Claude / Groq APIs', chips: ['ai', 'product'], usedIn: ['Saathi', 'Oven Xpress AI', 'Picapool AI analytics'] },
    { name: 'Google Analytics / Mixpanel', chips: ['growth', 'product'], usedIn: ['Picapool attribution'] },
    { name: 'SEO', chips: ['growth', 'web'], usedIn: ['LPU admissions', "Tulip's Oven", 'yourprofessionals'] },
    { name: 'Three.js / R3F', chips: ['web'], usedIn: ['this portfolio', '143.lat'] },
    { name: 'Python', chips: ['ai'], usedIn: ['Reddit post drafter', 'internal scripts'] },
    { name: 'PostgreSQL', chips: ['tools'], usedIn: ['Saathi', 'yourprofessionals CMS'] },
    { name: 'Vercel', chips: ['web'], usedIn: ['143.lat', "Tulip's Oven", 'Picapool Intent Hub'] },
    { name: 'RAG', chips: ['ai'], usedIn: ['Saathi'] },
    { name: 'Shopify / Liquid', chips: ['web', 'growth'], usedIn: ['Spraykart', 'Shopsuhi'] },
    { name: 'GSAP', chips: ['web'], usedIn: ['143.lat', "Tulip's Oven", 'this portfolio'] },
    { name: 'Figma', chips: ['product', 'web'], usedIn: ['Picapool internal suite', 'ProofMart'] },
    { name: 'Prompt engineering', chips: ['ai', 'product'], usedIn: ['Saathi', 'Oven Xpress AI'] },
  ],
}

// EXPERIENCE cards, in walking order.
// type: 'Part-time' / 'Remote' / 'Volunteer' …, shown beside the dates so overlapping roles read as intended; empty renders nothing.
type Exp = { id: string; org: string; role: string; when: string; type?: string; place: string; body: string
  link?: { label: string; href: string } }
export const experience: Exp[] = [
  { id: 'picapool', org: 'Picapool', role: "Founder's Office", when: 'Jul 2025 – Jul 2026', type: '', place: 'Delhi',
    body: 'Shipped 15+ production internal tools in 8 weeks: a CRM with role-based access, a WhatsApp API dashboard, attribution and an AI analytics engine.' },
  { id: 'unilyf', org: 'Unilyf (UK)', role: "Growth & Marketing, Founder's Office", when: 'Jan – May 2026', type: '', place: '',
    body: 'Led a team of 6. Validated demand with 200+ beta users and built a 100+ member pre-launch community.' },
  { id: 'nextgen', org: 'NextGen AI Hackathon', role: '1st Rank, AI for Education', when: '2026', type: '', place: '',
    body: "Won with Saathi, a WhatsApp AI agent that reads a student's own university account and acts only after a tap." },
  { id: 'lpu-admissions', org: 'LPU Admissions', role: 'SEO content', when: 'Jan 2026 – now', type: '', place: '',
    body: 'SEO-optimised admissions content.' },
  { id: 'freelance', org: 'Freelance', role: 'Websites, Shopify, automation', when: 'Ongoing', type: '', place: '',
    body: 'Client builds for D2C brands, local businesses and startups.', link: { label: '143.lat', href: 'https://143.lat' } },
  { id: 'help-trust', org: 'The Help Charitable Trust', role: 'Project Officer (volunteer)', when: 'Jun – Jul 2025', type: '', place: '',
    body: 'Community survey fieldwork and cyber-safety sessions for children.' },
]
// Where card i stands on the line, in metres (shared by the 3D cards and the mobile sheet).
// Card 0 stands 10 m past the station line: the STACK panels clear ~1 m past it, and a card bows out 4.5 m short of
// the lens, so a 6 m lead left card 0 on screen for barely a metre of scroll. 7 m pitch keeps card 5 short of WORK.
export const expCardM = (i: number) => stations[3].start * LINE_LENGTH_M + 10 + i * 7
// The card in focus: the one nearest 6 m ahead of the camera (reading distance), never one already beside the lens.
// Past the last card it stays on the last one (the mobile sheet keeps showing it).
export const expFocus = (camM: number) => {
  const ahead = experience.map((_, i) => i).filter((i) => expCardM(i) - camM > 4.5)
  return ahead.reduce((b, i) => (Math.abs(expCardM(i) - camM - 7) < Math.abs(expCardM(b) - camM - 7) ? i : b), ahead[0] ?? experience.length - 1)
}

// What the companion (three/Pal.tsx) says. Short: it has to be read while he moves. Facts only from this file and projects.ts.
export const palSays = {
  hello: "Hey! I'm mini Deepanshu.",
  // one list per station: thoughts he has while you stand still
  think: [
    ["That's Claude. We build together.", 'Scroll. We\'ll lead the way.', 'Go on, pick me up.'],
    [`${SHIPPED_COUNT} products shipped. The best are in Work.`],
    ['Every tool here built something real.'],
    ['15+ internal tools in 8 weeks. Keep going.'],
    [],
    ['That button reaches the real me.'],
  ],
  thinkTouch: ['Swipe up. We\'ll lead the way.', "That's Claude. We build together."],
  piano: 'These walls are a piano. Sweep them!',
  dance: 'Click for more dancers!',
  danceTouch: 'Tap for more dancers!',
  ride: ['Best seat in the house.', 'He says he can see production from up there.'],
  tag: 'Of course he sits on that one.',
  work: {
    proofmart: 'ProofMart checks bank statements for tampering.',
    gapl: 'Gapl reads your resume like a recruiter.',
    spraykart: 'Spraykart sells perfume by scroll.',
    lputv: 'LpuTV: say hi to a stranger.',
    saathi: 'Saathi answers college stuff on WhatsApp.',
    'picapool-ops': 'This one replaced a pile of spreadsheets.',
    sola: 'Sola saves your tax the moment you get paid.',
    meridian: 'Meridian flies past the planets, to scale.',
    'second-crack': 'Second Crack: coffee is a fruit.',
  } as Record<string, string>,
  poke: ['Hey, that tickles!', 'Again!', 'You can throw me, you know.', 'I work here.'],
  header: ['Crab on my head!', 'Good throw!', 'Mind the hair!'],
  bump: ['Oof!', 'Hello, you.', 'Watch the suit!'],
  held: 'Whoa! Put me down!',
  landed: ['I meant to do that.', 'Again, but higher.', '10 out of 10.'],
  fly: 'Wheee!',
  sleep: 'zzz',
}
