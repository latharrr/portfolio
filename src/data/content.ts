// All copy, stations and stats live here. Components read, never hardcode.
export const LINE_LENGTH_M = 290
export const SCROLL_VH = 900

export const stations = [
  // color: the zone's light (strips, haze, fog tint, progress bar)
  { id: 'home', n: '01', label: 'HOME', floor: 'THE QUESTION', start: 0, color: '#7cff4f' },
  { id: 'about', n: '02', label: 'ABOUT', floor: 'ABOUT', start: 0.1, color: '#ffb86b' },
  { id: 'stack', n: '03', label: 'STACK', floor: 'STACK', start: 0.22, color: '#5fd4ff' },
  { id: 'experience', n: '04', label: 'EXPERIENCE', floor: 'EXPERIENCE', start: 0.38, color: '#8b6bff' },
  { id: 'work', n: '05', label: 'WORK', floor: 'WORK', start: 0.55, color: '#e8e8e8' },
  { id: 'contact', n: '06', label: 'CONTACT', floor: 'SHIPPED', start: 0.82, color: '#ffb86b' },
] as const

export const hero = {
  title: 'From product question to shipped software.',
  sub: "FOUNDER'S OFFICE · PRODUCT · GROWTH · AI AUTOMATION — DELHI NCR",
}

export const boot = {
  prompt: 'deepanshu@delhi:~$ ./ship --portfolio',
  name: 'DEEPANSHU LATHAR',
  place: 'DELHI, IN',
  log: ['product questions loaded', '29 products indexed', 'growth systems online', 'ready to ship'],
  enter: 'ENTER →',
  hint: 'sound recommended',
}

// WORK wall placeholders (names only; media and case copy come later)
export const projects = [
  'Picapool internal suite', 'ProofMart', 'Saathi', 'SangSafar', 'Gapl', 'LinkedIn post automation',
  'Meridian', 'Second Crack', 'Spraykart', "Tulip's Oven", 'Sunstar Sales', 'Shopsuhi',
]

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
