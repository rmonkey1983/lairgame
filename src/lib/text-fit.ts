import type { CSSProperties } from 'react'

/**
 * Nicknames go up to 40 characters and big display headings must not break a name in the
 * middle of a word. The stylesheet sizes the heading from the shape of its text:
 * `--longest` (characters in the longest word) and `--words` (how many words).
 */
export function textShape(text: string): CSSProperties {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const longest = words.length ? Math.max(...words.map((word) => word.length)) : 1
  return { '--longest': longest, '--words': Math.max(1, words.length) } as CSSProperties
}
