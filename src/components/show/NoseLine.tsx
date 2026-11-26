import type { CSSProperties } from 'react'

/** The Liar's nose as a glowing red line: it grows to `grow` (0–1) with a CSS transition, instant with reduced motion. */
export function NoseLine({ grow }: { grow: number }) {
  return <span className="show-nose" aria-hidden="true" style={{ '--nose': String(Math.min(1, Math.max(0, grow))) } as CSSProperties} />
}
