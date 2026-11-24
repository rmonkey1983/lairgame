import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import HomePage from '../pages/HomePage'
import NotFoundPage from '../pages/NotFoundPage'
import AdminLoginPage from '../pages/admin/AdminLoginPage'
import PlayerEntryPage from '../pages/player/PlayerEntryPage'
import PlayerProfilePage from '../pages/player/PlayerProfilePage'
import PlayerRecoveryPage from '../pages/player/PlayerRecoveryPage'
import PlayerShellPage from '../pages/player/PlayerShellPage'
import { StaffGate } from '../components/admin/StaffGate'

// Regia code is loaded on demand: Players never download it.
const AdminGamePage = lazy(() => import('../pages/admin/AdminGamePage'))
const AdminStagePage = lazy(() => import('../pages/admin/AdminStagePage'))
const AdminCardsPage = lazy(() => import('../pages/admin/AdminCardsPage'))
const AdminGamesPage = lazy(() => import('../pages/admin/AdminGamesPage'))

export function AppRoutes() {
  return <Suspense fallback={<main className="center-page"><p role="status" className="text-muted">Caricamento…</p></main>}><Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/play/:gameCode" element={<PlayerEntryPage />} />
    <Route path="/play/:gameCode/profile" element={<PlayerProfilePage />} />
    <Route path="/play/:gameCode/recover" element={<PlayerRecoveryPage />} />
    <Route path="/play/:gameCode/session" element={<PlayerShellPage />} />
    <Route path="/admin/login" element={<AdminLoginPage />} />
    <Route element={<StaffGate />}>
      <Route path="/admin/games" element={<AdminGamesPage />} />
      <Route path="/admin/games/:gameCode" element={<AdminGamePage />} />
      <Route path="/admin/games/:gameCode/stage" element={<AdminStagePage />} />
      <Route path="/admin/games/:gameCode/cards" element={<AdminCardsPage />} />
      <Route path="/admin/games/:gameCode/experience" element={<AdminGamePage />} />
      <Route path="/admin/games/:gameCode/tables" element={<AdminGamePage />} />
      <Route path="/admin/games/:gameCode/players" element={<AdminGamePage />} />
      <Route path="/admin/games/:gameCode/liar-brain" element={<AdminGamePage />} />
      <Route path="/admin/games/:gameCode/events" element={<AdminGamePage />} />
      <Route path="/admin/games/:gameCode/roles" element={<AdminGamePage />} />
      <Route path="/admin/games/:gameCode/advanced" element={<AdminGamePage />} />
      <Route path="/admin/games/:gameCode/danger" element={<AdminGamePage />} />
    </Route>
    <Route path="/admin" element={<Navigate to="/admin/games" replace />} />
    <Route path="*" element={<NotFoundPage />} />
  </Routes></Suspense>
}
