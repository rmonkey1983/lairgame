import { useCallback, useState } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { ErrorBoundary } from '../components/common/ErrorBoundary'
import IntroSplash from '../components/common/IntroSplash'
import { AppRoutes } from './router'

export default function App() {
  const [introVisible, setIntroVisible] = useState(true)
  const completeIntro = useCallback(() => setIntroVisible(false), [])
  return <ErrorBoundary><BrowserRouter><AppRoutes />{introVisible && <IntroSplash onComplete={completeIntro} />}</BrowserRouter></ErrorBoundary>
}
