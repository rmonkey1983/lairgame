import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { getCurrentStaffAccess, signOutStaff, type StaffAccess } from '../../domain/session/staff.auth'

const STAFF_HYDRATION_TIMEOUT_MS = 10000

export function StaffGate({ children }: { children?: ReactNode }) {
  const [status, setStatus] = useState<'checking' | 'authorized' | 'unauthorized' | 'unavailable'>('checking')
  const [access, setAccess] = useState<StaffAccess | null>(null)

  const location = useLocation()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    let settled = false
    const finishUnauthorized = (revoke = false) => {
      if (!active || settled) return
      settled = true
      globalThis.clearTimeout(timeout)
      // A timeout or network failure must not destroy a valid Staff session.
      if (revoke) void signOutStaff()
      setStatus('unauthorized')
    }
    const finish = () => {
      if (!active) return
      void getCurrentStaffAccess().then((result) => {
        if (!active || settled) return
        if (result.ok) {
          settled = true
          globalThis.clearTimeout(timeout)
          setAccess(result.value)
          setStatus('authorized')
        } else if (result.error.retryable) {
          settled = true
          globalThis.clearTimeout(timeout)
          setStatus('unavailable')
        } else finishUnauthorized(true)
      }).catch(() => finishUnauthorized())
    }
    const timeout = globalThis.setTimeout(() => finishUnauthorized(), STAFF_HYDRATION_TIMEOUT_MS)
    finish()
    return () => {
      active = false
      globalThis.clearTimeout(timeout)
    }
  }, [attempt])

  if (status === 'checking') return <main className="mx-auto flex min-h-svh items-center justify-center px-5"><p className="text-muted">Verifica accesso…</p></main>
  if (status === 'unavailable') return <main className="mx-auto flex min-h-svh max-w-md flex-col items-center justify-center gap-5 px-5"><p role="alert" className="text-muted">Connessione non disponibile. L’accesso Regia è ancora attivo.</p><button className="action" type="button" onClick={() => { setStatus('checking'); setAttempt((value) => value + 1) }}>Riprova</button></main>
  if (status === 'unauthorized') return <Navigate to="/admin/login" state={{ from: location }} replace />
  return children ? <>{children}</> : <Outlet context={access} />
}
