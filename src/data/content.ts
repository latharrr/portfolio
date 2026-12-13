// All copy, stations and stats live here. Components read, never hardcode.
export const LINE_LENGTH_M = 290
export const SCROLL_VH = 900

export const stations = [
  { id: 'home', n: '01', label: 'HOME', floor: 'THE QUESTION', start: 0 },
  { id: 'about', n: '02', label: 'ABOUT', floor: 'ABOUT', start: 0.1 },
  { id: 'stack', n: '03', label: 'STACK', floor: 'STACK', start: 0.22 },
  { id: 'experience', n: '04', label: 'EXPERIENCE', floor: 'EXPERIENCE', start: 0.38 },
  { id: 'work', n: '05', label: 'WORK', floor: 'WORK', start: 0.55 },
  { id: 'contact', n: '06', label: 'CONTACT', floor: 'SHIPPED', start: 0.82 },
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
