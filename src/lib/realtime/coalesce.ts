/**
 * Realtime wake-ups arrive in bursts (a vote, a theory and a phase change within a second,
 * thirty phones joining in a minute). Each wake reloads a dozen snapshots, so a burst must
 * become one reload: the first wake runs at once, later wakes inside the window collapse
 * into a single trailing run that sees the latest state.
 */
export type CoalescedWake = (() => void) & { cancel: () => void }

export function coalesceWakeups(run: () => void, windowMs: number, jitterMs = 0, random: () => number = Math.random): CoalescedWake {
  let timer: ReturnType<typeof setTimeout> | undefined
  let lastRun = Number.NEGATIVE_INFINITY
  let pending = false

  const fire = () => {
    timer = undefined
    pending = false
    lastRun = Date.now()
    run()
  }

  const wake = (() => {
    const elapsed = Date.now() - lastRun
    if (timer === undefined && elapsed >= windowMs) { fire(); return }
    if (pending) return
    pending = true
    // Jitter spreads the trailing reload of many phones so they do not hit the server together.
    const delay = Math.max(0, windowMs - elapsed) + Math.round(random() * jitterMs)
    timer = setTimeout(fire, delay)
  }) as CoalescedWake

  wake.cancel = () => { if (timer !== undefined) clearTimeout(timer); timer = undefined; pending = false }
  return wake
}
