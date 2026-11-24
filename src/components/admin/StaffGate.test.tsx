import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StaffGate } from './StaffGate'

const getAccess = vi.hoisted(() => vi.fn())
const signOut = vi.hoisted(() => vi.fn())
vi.mock('../../domain/session/staff.auth', () => ({ getCurrentStaffAccess: getAccess, signOutStaff: signOut }))

function renderGate(path = '/admin/games') {
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route element={<StaffGate />}><Route path="/admin/games" element={<p>authorized content</p>} /><Route path="/admin/games/:gameCode/liar-brain" element={<p>brain authorized content</p>} /></Route><Route path="/admin/login" element={<p>login content</p>} /></Routes></MemoryRouter>)
}

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers() })

describe('StaffGate', () => {
  it('fails closed when hydration never resolves', async () => {
    vi.useFakeTimers()
    getAccess.mockReturnValue(new Promise(() => undefined))
    renderGate()
    expect(screen.getByText('Verifica accesso…')).toBeInTheDocument()
    await act(async () => { vi.advanceTimersByTime(10000) })
    expect(screen.getByText('login content')).toBeInTheDocument()
    vi.useRealTimers()
  })

  it('renders authorized route after active membership check', async () => {
    getAccess.mockResolvedValue({ ok: true, value: { staff_member_id: 'staff-1', display_name: 'Staff', active: true } })
    renderGate()
    expect(await screen.findByText('authorized content')).toBeInTheDocument()
  })

  it('ignores a successful hydration that arrives after the timeout', async () => {
    vi.useFakeTimers()
    let resolveAccess!: (value: unknown) => void
    getAccess.mockReturnValue(new Promise((resolve) => { resolveAccess = resolve }))
    renderGate()
    await act(async () => { vi.advanceTimersByTime(10000) })
    await act(async () => { resolveAccess({ ok: true, value: { staff_member_id: 'staff-1', active: true } }) })
    expect(screen.getByText('login content')).toBeInTheDocument()
    expect(screen.queryByText('authorized content')).not.toBeInTheDocument()
  })

  it('redirects unauthorized route to login', async () => {
    getAccess.mockResolvedValue({ ok: false, error: { userMessage: 'Access denied.' } })
    renderGate()
    expect(await screen.findByText('login content')).toBeInTheDocument()
  })

  it('hydrates a nested Regia route from the canonical Staff hydration path', async () => {
    getAccess.mockResolvedValue({ ok: true, value: { staff_member_id: 'staff-1', display_name: 'Staff', active: true } })
    renderGate('/admin/games/TEST01/liar-brain')
    expect(await screen.findByText('brain authorized content')).toBeInTheDocument()
    expect(getAccess).toHaveBeenCalledWith()
  })

  it('redirects when membership hydration rejects instead of hanging', async () => {
    getAccess.mockRejectedValue(new Error('membership unavailable'))
    renderGate()
    expect(await screen.findByText('login content')).toBeInTheDocument()
  })

  it('keeps the Staff session and offers retry on a transient failure', async () => {
    getAccess.mockResolvedValue({ ok: false, error: { userMessage: 'Rete', retryable: true } })
    renderGate()
    expect(await screen.findByRole('button', { name: 'Riprova' })).toBeInTheDocument()
    expect(signOut).not.toHaveBeenCalled()
  })
})
