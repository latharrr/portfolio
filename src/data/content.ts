import { SHIPPED_COUNT, complete } from './projects'

// All copy, stations and stats live here. Components read, never hardcode.
export const LINE_LENGTH_M = 290
// Nav / key 5 / #work land here, not at the WORK line: the camera stands 3 m short of the project block (three/Wall.tsx).
export const WORK_LAND = 0.63
// WORK hall: one hero easel per complete project, their hero metres spread evenly from the landing to 222 m, so the hall
// is always filled. Past ~224 m the line drops toward CONTACT and an easel there can't keep its floor name in frame.
export const WORK_PITCH = complete.length > 1 ? (222 - WORK_LAND * LINE_LENGTH_M) / (complete.length - 1) : 12

export const stations = [
  // each station is a room of coloured light: see ROOMS in styles/palette.ts
  { id: 'home', n: '01', label: 'HOME', floor: 'THE QUESTION', start: 0 },
  { id: 'about', n: '02', label: 'ABOUT', floor: 'ABOUT', start: 0.1 },
  { id: 'stack', n: '03', label: 'STACK', floor: 'STACK', start: 0.22 },
  { id: 'experience', n: '04', label: 'EXPERIENCE', floor: 'EXPERIENCE', start: 0.39 },
  { id: 'work', n: '05', label: 'WORK', floor: 'WORK', start: 0.55 },
  { id: 'contact', n: '06', label: 'CONTACT', floor: 'SHIPPED', start: 0.82 },
] as const

// The contact CTA mails and copies this. While it holds TODO the CTA falls back to LinkedIn, and `npm run build` refuses to run.
export const EMAIL = 'deepanshu@143.lat'
export const ROLE = "Founder's Office & Product Builder"
export const WORK_TITLE = 'Selected work'

export const contact = {
  title: ['Got a product question?', "Let's ship the answer."],
  links: [
    { label: 'LinkedIn', href: 'https://linkedin.com/in/deepanshulathar' },
    { label: 'GitHub', href: 'https://github.com/latharrr' },
    { label: 'Resume', href: '/resume' },
    { label: 'Freelance', href: 'https://143.lat' },
  ],
  note: "Delhi NCR · open to founder's office & product roles · replies within 24h",
  mail: `Email me — ${EMAIL}`,
  copy: 'Copy email',
  copyDone: 'Copied',
  copied: 'Copied ✓',
  credit: 'Designed & built by Deepanshu Lathar · 2026',
  top: 'Back to top ↑',
  start: 'Back to start ↑',
  end: `${LINE_LENGTH_M} m · ${SHIPPED_COUNT} products shipped`, // aerial ending, above Back to start
}

export const hero = {
  title: 'From product question to shipped software.',
  sub: "FOUNDER'S OFFICE · PRODUCT · GROWTH · AI AUTOMATION — DELHI NCR",
  work: 'See work →',
  mail: 'Email me',
}

export const boot = {
  prompt: 'deepanshu@delhi:~$ ./ship --portfolio',
  name: 'DEEPANSHU LATHAR',
  place: 'DELHI, IN',
  log: ['product questions loaded', `${SHIPPED_COUNT} products indexed`, 'growth systems online', 'ready to ship'],
  enter: 'ENTER →',
  hint: 'sound is off · toggle it in the header',
}

// UI chrome (top bar, meter, bottom bar)
export const chrome = {
  name: 'Deepanshu Lathar',
  status: 'Open to roles',
  soundOn: 'Sound on',
  soundOff: 'Sound off',
  menu: 'MENU',
  close: 'CLOSE',
  place: 'DELHI, IN',
  hint: 'SCROLL TO WALK',
  year: '© 2026',
  skip: 'Skip to work →',
}

// ---------- Step 6: station content ----------
export const about = {
  title: ['Not just a developer —', 'an operator who builds.'],
  body: "Founder's-office generalist. I find the product question, build the tool, and keep shipping until people use it.",
  stats: [
    { value: SHIPPED_COUNT, plus: false, label: 'products shipped' },
    { value: 15, plus: true, label: 'internal tools in 8 weeks' },
    { value: 3000, plus: true, label: 'users acquired in 2 months' },
    { value: 1000, plus: true, label: 'submissions in 72 hours' },
  ],
  worked: 'WORKED WITH — PICAPOOL · UNILYF · LPU · FREELANCE CLIENTS',
}

// Chips filter the STACK tag cloud. `chips` on a tag = ids it lights up for.
export const stack = {
  title: 'What I build with.',
  chips: [
    { id: 'product', label: 'PRODUCT', body: 'From fuzzy problem to working MVP: specs, flows, analytics, iteration.' },
    { id: 'growth', label: 'GROWTH', body: 'Campus GTM, attribution, referral loops and launch campaigns that move numbers.' },
    { id: 'tools', label: 'INTERNAL TOOLS', body: 'CRMs, dashboards and ops systems teams actually use.' },
    { id: 'ai', label: 'AI AUTOMATION', body: 'Agents, RAG bots and n8n workflows that replace manual work.' },
    { id: 'web', label: 'WEB & 3D', body: 'Shopify stores, scroll-driven 3D sites, high-performance frontends.' },
  ],
  defaultChip: 3, // AI AUTOMATION
  hint: 'Pick a category — tap a tool to see where it shipped.',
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

// EXPERIENCE cards, in walking order. ghost = the big word at the card's foot.
// type: 'Part-time' / 'Remote' / 'Volunteer' …, shown beside the dates so overlapping roles read as intended; empty renders nothing.
type Exp = { id: string; org: string; role: string; when: string; type?: string; place: string; ghost: string; initials: string; body: string
  link?: { label: string; href: string }
  logo?: string } // logo: '/logos/<id>.svg' once the file exists in public/logos; until then the card shows the initials
export const experience: Exp[] = [
  { id: 'picapool', org: 'PICAPOOL', role: "Founder's Office", when: 'Jul 2025 – Jul 2026', type: '', place: 'Delhi', ghost: '2026', initials: 'PP',
    body: 'Shipped 15+ production internal tools in 8 weeks — CRM with role-based access, WhatsApp API dashboard, attribution, AI analytics engine.' },
  { id: 'unilyf', org: 'UNILYF (UK)', role: "Growth & Marketing, Founder's Office", when: 'Jan – May 2026', type: '', place: '', ghost: '2026', initials: 'UL',
    body: 'Led a team of 6. Validated demand with 200+ beta users and built a 100+ member pre-launch community.' },
  { id: 'lpu-admissions', org: 'LPU ADMISSIONS', role: 'Intern, SEO content', when: 'Jan 2026 – now', type: '', place: '', ghost: 'NOW', initials: 'LA',
    body: 'SEO-optimised admissions content.' },
  { id: 'lpu-orgs', org: 'LPU STUDENT ORGANISATIONS', role: 'HR Coordinator', when: 'Mar 2025 – now', type: '', place: '', ghost: 'NOW', initials: 'SO',
    body: 'Promoted from Event Coordinator in 4 months.' },
  { id: 'freelance', org: 'FREELANCE', role: 'Websites, Shopify, automation', when: 'ongoing', type: '', place: '', ghost: 'NOW', initials: 'FL',
    body: 'Client builds for D2C brands, local businesses and startups.', link: { label: '143.lat', href: 'https://143.lat' } },
  { id: 'help-trust', org: 'THE HELP CHARITABLE TRUST', role: 'Project Officer (volunteer)', when: 'Jun – Jul 2025', type: '', place: '', ghost: '2025', initials: 'HT',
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
