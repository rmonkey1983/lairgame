import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { coalesceWakeups } from './coalesce'

describe('coalesceWakeups', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(0) })
  afterEach(() => { vi.useRealTimers() })

  it('runs the first wake at once', () => {
    const run = vi.fn()
    coalesceWakeups(run, 500)()
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('turns a burst into one trailing run', () => {
    const run = vi.fn()
    const wake = coalesceWakeups(run, 500)
    wake(); wake(); wake(); wake()
    expect(run).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(499)
    expect(run).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1)
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('runs immediately again once the window has passed', () => {
    const run = vi.fn()
    const wake = coalesceWakeups(run, 500)
    wake()
    vi.advanceTimersByTime(600)
    wake()
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('adds jitter only to the trailing run', () => {
    const run = vi.fn()
    const wake = coalesceWakeups(run, 500, 300, () => 1)
    wake(); wake()
    vi.advanceTimersByTime(799)
    expect(run).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1)
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('cancel drops a pending run', () => {
    const run = vi.fn()
    const wake = coalesceWakeups(run, 500)
    wake(); wake()
    wake.cancel()
    vi.advanceTimersByTime(1000)
    expect(run).toHaveBeenCalledTimes(1)
  })
})
