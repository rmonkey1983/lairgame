import { useEffect, useState } from 'react'

export type ActCountdown = Readonly<{ remainingSeconds: number; label: string; overtime: boolean; elapsedRatio: number }>

/** Suggested act time only: it never advances the phase. `serverOffsetMs` = server clock − device clock. */
export function actCountdown(nowMs: number, serverOffsetMs: number, phaseChangedAtMs: number, minutes: number): ActCountdown {
  const totalSeconds = Math.max(0, minutes * 60)
  const elapsedSeconds = Math.max(0, (nowMs + serverOffsetMs - phaseChangedAtMs) / 1000)
  const remainingSeconds = Math.max(0, Math.ceil(totalSeconds - elapsedSeconds))
  const overtime = remainingSeconds === 0
  const elapsedRatio = totalSeconds === 0 ? 1 : Math.min(1, elapsedSeconds / totalSeconds)
  const label = overtime ? 'Ultimi minuti' : `${String(Math.floor(remainingSeconds / 60)).padStart(2, '0')}:${String(remainingSeconds % 60).padStart(2, '0')}`
  return { remainingSeconds, label, overtime, elapsedRatio }
}

export function useActCountdown(input: { phaseChangedAtMs: number; serverOffsetMs: number; minutes: number } | null): ActCountdown | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!input) return undefined
    const tick = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(tick)
  }, [input])
  return input ? actCountdown(now, input.serverOffsetMs, input.phaseChangedAtMs, input.minutes) : null
}
