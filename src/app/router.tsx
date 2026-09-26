import { Navigate, Route, Routes } from 'react-router-dom'
import HomePage from '../pages/HomePage'
import NotFoundPage from '../pages/NotFoundPage'
import AdminGamePage from '../pages/admin/AdminGamePage'
import AdminGamesPage from '../pages/admin/AdminGamesPage'
import AdminLoginPage from '../pages/admin/AdminLoginPage'
import PlayerEntryPage from '../pages/player/PlayerEntryPage'
import PlayerProfilePage from '../pages/player/PlayerProfilePage'
import PlayerShellPage from '../pages/player/PlayerShellPage'
import { StaffGate } from '../components/admin/StaffGate'

export function AppRoutes() {
  return <Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/play/:gameCode" element={<PlayerEntryPage />} />
    <Route path="/play/:gameCode/profile" element={<PlayerProfilePage />} />
    <Route path="/play/:gameCode/session" element={<PlayerShellPage />} />
    <Route path="/admin/login" element={<AdminLoginPage />} />
    <Route element={<StaffGate />}>
      <Route path="/admin/games" element={<AdminGamesPage />} />
      <Route path="/admin/games/:gameCode" element={<AdminGamePage />} />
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
  </Routes>
}
