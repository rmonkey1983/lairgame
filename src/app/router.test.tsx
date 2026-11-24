import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { AppRoutes } from './router'
import App from './App'
import { ErrorBoundary } from '../components/common/ErrorBoundary'


function renderRoute(path: string) { return render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>) }
describe('foundation routes', () => {
  afterEach(cleanup)
  it('mounts App with BrowserRouter', () => { render(<App />); expect(screen.getByRole('heading', { name: /Qualcuno a questo tavolo/ })).toBeInTheDocument() })
  it('renders home', () => { renderRoute('/'); expect(screen.getByRole('heading', { name: /Qualcuno a questo tavolo/ })).toBeInTheDocument() })
  it('renders the Player entry form for a game route', () => { renderRoute('/play/ABC123'); expect(screen.getByRole('button', { name: 'Entra nel gioco' })).toBeInTheDocument(); expect(screen.getByLabelText('Nickname')).toBeInTheDocument() })
  it('protects admin game context', async () => { renderRoute('/admin/games/ROOM7'); expect(await screen.findByRole('heading', { name: 'Accesso Regia' })).toBeInTheDocument() })
  it('renders not found', () => { renderRoute('/unknown'); expect(screen.getByRole('heading', { name: 'Pagina non trovata' })).toBeInTheDocument() })
  it('shows recovery fallback when a child render fails', () => {
    function BrokenPage() { throw new Error('technical detail'); return null }
    render(<ErrorBoundary><BrokenPage /></ErrorBoundary>)
    expect(screen.getByRole('heading', { name: 'Liar System ha riscontrato un problema.' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ricarica applicazione' })).toBeInTheDocument()
  })
})
