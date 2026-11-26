import type { CSSProperties } from 'react'

/** A table or room "polso", 0–1. Unknown (nobody seated, no data) shows a dash. */
export function PulseBar({ label, value, caption }: { label: string; value: number | null; caption?: string }) {
  const percent = value === null ? null : Math.round(Math.min(1, Math.max(0, value)) * 100)
  return <div className="show-pulse" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} {...(percent === null ? {} : { 'aria-valuenow': percent })}>
    <span className="show-pulse-label"><span>{label}</span><span>{caption ?? (percent === null ? '—' : '')}</span></span>
    <span className="show-pulse-track"><i style={{ '--pulse': percent === null ? 0 : percent / 100 } as CSSProperties} /></span>
  </div>
}
