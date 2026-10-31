import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { getCurrentStaffAccess, signOutStaff, type StaffAccess } from '../../domain/session/staff.auth'

const STAFF_HYDRATION_TIMEOUT_MS = 10000

export function StaffGate({ children }: { children?: ReactNode }) {
  const [status, setStatus] = useState<'checking' | 'authorized' | 'unauthorized'>('checking')
  const [access, setAccess] = useState<StaffAccess | null>(null)

  useEffect(() => {
    let active = true
    let settled = false
    const finishUnauthorized = () => {
      if (!active || settled) return
      settled = true
      globalThis.clearTimeout(timeout)
      void signOutStaff()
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
        } else finishUnauthorized()
      }).catch(() => finishUnauthorized())
    }
    const timeout = globalThis.setTimeout(finishUnauthorized, STAFF_HYDRATION_TIMEOUT_MS)
    finish()
    return () => {
      active = false
      globalThis.clearTimeout(timeout)
    }
  }, [])

  if (status === 'checking') return <main className="mx-auto flex min-h-svh items-center justify-center px-5"><p className="text-muted">Verifica accesso…</p></main>
  if (status === 'unauthorized') return <Navigate to="/admin/login" replace />
  return children ? <>{children}</> : <Outlet context={access} />
}
