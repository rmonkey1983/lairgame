import type { ActCountdown } from '../../domain/game/act-countdown'

/** Suggested act time. role="timer" keeps screen readers from announcing every second. */
export function Countdown({ countdown, caption, size }: { countdown: ActCountdown; caption: string; size: 'md' | 'xl' }) {
  return <div className={`show-countdown show-countdown-${size}${countdown.overtime ? ' is-overtime' : ''}`} role="timer">
    <strong>{countdown.label}</strong>
    <span>{caption}</span>
  </div>
}
