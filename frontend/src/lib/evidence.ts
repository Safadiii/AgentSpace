const EVIDENCE_HREF = 'https://evidence.invalid/'

const evidenceHref = (id: string) => EVIDENCE_HREF + encodeURIComponent(id).replace(/[()]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

export function evidenceIdFromHref(href: string | null | undefined): string | null {
  if (!href || !href.startsWith(EVIDENCE_HREF)) return null
  try { return decodeURIComponent(href.slice(EVIDENCE_HREF.length)) } catch { return null }
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function linkCitations(text: string, ids: string[]): string {
  if (!text || ids.length === 0) return text
  const sorted = [...new Set(ids)].sort((a, b) => b.length - a.length)
  const anyId = sorted.map(escapeRegExp).join('|')
  const bareIds = sorted.filter(id => id.length >= 2 && /[A-Za-z]/.test(id)).map(escapeRegExp).join('|')
  const group = `\\[\\s*(?:[Ss]ources?:?\\s*)?((?:${anyId})(?:\\s*[,;]\\s*(?:${anyId}))*)\\s*\\](?!\\()`
  const solo = bareIds ? `|(?<![\\w\\[/-])(${bareIds})(?![\\w\\]-])` : ''
  const chip = (id: string) => `[${id.replace(/[[\]]/g, '')}](${evidenceHref(id)})`
  const pattern = new RegExp(group + solo, 'g')
  const link = (part: string) => part.replace(pattern, (_match, grouped: string | undefined, single: string | undefined) =>
    single ? chip(single) : (grouped?.match(new RegExp(anyId, 'g')) ?? []).map(chip).join(' '))
  // Odd indices are code spans/fences (captured by the split); leave those untouched.
  return text.split(/(```[\s\S]*?```|`[^`\n]+`)/).map((part, i) => i % 2 === 1 ? part : link(part)).join('')
}

export function evidencePages(e: { page_start: number | null; page_end: number | null }): string {
  if (e.page_start == null) return ''
  return e.page_end != null && e.page_end !== e.page_start ? `pp. ${e.page_start}–${e.page_end}` : `p. ${e.page_start}`
}