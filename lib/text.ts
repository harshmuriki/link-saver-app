const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
}

/**
 * Decode HTML character references (&amp;, &quot;, &#039;, &#x27;, …).
 * Page metadata is scraped from raw HTML, so titles and descriptions often
 * arrive still encoded. Unknown named entities are left as they are.
 */
export function decodeEntities(text: string): string
export function decodeEntities(text: string | null | undefined): string | null
export function decodeEntities(text: string | null | undefined): string | null {
  if (text == null) return null
  if (!text.includes('&')) return text
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, ref: string) => {
    if (ref[0] === '#') {
      const code =
        ref[1] === 'x' || ref[1] === 'X'
          ? parseInt(ref.slice(2), 16)
          : parseInt(ref.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match
    }
    return NAMED_ENTITIES[ref.toLowerCase()] ?? match
  })
}
