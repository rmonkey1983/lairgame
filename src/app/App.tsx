import { useState } from 'react'
import { BrowserRouter, useLocation } from 'react-router-dom'
import { ErrorBoundary } from '../components/common/ErrorBoundary'
import IntroSplash from '../components/common/IntroSplash'
import { AppRoutes } from './router'

function PlayerEntryIntro() {
  const [introVisible, setIntroVisible] = useState(true)
  if (!introVisible) return null
  return <IntroSplash onComplete={() => setIntroVisible(false)} />
}

function AppFrame() {
  const location = useLocation()
  const isPlayerEntry = /^\/play\/[^/]+\/?$/.test(location.pathname)
  return <><AppRoutes />{isPlayerEntry && <PlayerEntryIntro key={location.pathname} />}</>
}

export default function App() {
  return <ErrorBoundary><BrowserRouter><AppFrame /></BrowserRouter></ErrorBoundary>
}
