// Dev only (imported from main.tsx under import.meta.env.DEV): lists every TODO left in the copy, so none ships unnoticed.
import * as content from './content'
import { meetsRule, projects } from './projects'

const todos: string[] = []
const walk = (v: unknown, at: string): void => {
  if (typeof v === 'string') v.includes('TODO') && todos.push(at)
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${at}.${k}`)
}
walk(content, 'content')
for (const p of projects) walk(p, `projects.${p.slug}`)
if (todos.length) console.warn(`[content] ${todos.length} TODO strings (hidden in the UI):\n  ${todos.join('\n  ')}`)
const forced = projects.filter((p) => p.status === 'complete' && !meetsRule(p)).map((p) => p.slug)
if (forced.length) console.warn(`[content] marked complete by hand but not yet meeting the rule: ${forced.join(', ')}`)
