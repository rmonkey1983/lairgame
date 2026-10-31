import { NavLink } from 'react-router-dom'
import type { ReactNode } from 'react'

function BrandLockup() {
  return <div className="experience-brand" aria-label="Black Bulls Lab · A Cena Con Il Bugiardo">
    <img className="experience-official-logo" src="/logo-ufficiale.png" alt="Black Bulls Lab · A Cena Con Il Bugiardo" />
  </div>
}

export function StaffAuthShell({ title, children }: { title: string; children: ReactNode }) {
  return <main className="staff-auth-shell"><div className="staff-auth-composition"><BrandLockup /><h1 className="staff-auth-kicker">{title}</h1>{children}<p className="staff-auth-footnote">Accesso riservato alla Regia</p></div></main>
}

function RegiaSidebar({ gameCode }: { gameCode?: string }) {
  const base = gameCode ? `/admin/games/${gameCode}` : '/admin/games'
  const nav = [
    ['dashboard', 'Dashboard', base],
    ['experience', 'Esperienza', `${base}/experience`],
    ['tables', 'Tavoli', `${base}/tables`],
    ['players', 'Giocatori', `${base}/players`],
    ['brain', 'Liar Brain', `${base}/liar-brain`],
    ['events', 'Eventi', `${base}/events`],
    ['roles', 'Ruoli', `${base}/roles`],
    ['advanced', 'Avanzate', `${base}/advanced`],
    ['danger', 'Danger zone', `${base}/danger`],
  ] as const
  return <aside className="regia-sidebar" aria-label="Navigazione Regia">
    <div className="regia-sidebar-brand"><img className="sidebar-official-logo" src="/logo-ufficiale.png" alt="Black Bulls Lab · A Cena Con Il Bugiardo" /></div>
    <nav className="regia-sidebar-nav">
      <p className="regia-sidebar-label">Command center</p>
      {nav.slice(0, 6).map(([id, label, to]) => <NavLink key={id} end={id === 'dashboard'} to={to}>{label}</NavLink>)}
      <div className="regia-sidebar-rule" />
      {nav.slice(6, 8).map(([id, label, to]) => <NavLink key={id} to={to}>{label}</NavLink>)}
      <div className="regia-sidebar-rule" />
      <NavLink className="regia-sidebar-danger" to={nav[8][2]}>{nav[8][1]}</NavLink>
    </nav>
  </aside>
}

export function RegiaShell({ children, gameCode, withSidebar = false }: { children: ReactNode; gameCode?: string; withSidebar?: boolean }) {
  const content = <><header className="regia-topbar"><div className="regia-topbar-context"><span>REGIA</span>{gameCode && <strong>· {gameCode}</strong>}<i aria-hidden="true" />{gameCode && <small>LIVE CONTROL ROOM</small>}</div><div className="regia-topbar-label">A Cena Con Il Bugiardo</div></header><div className="regia-workspace">{children}</div></>
  return <main className={`regia-shell ${withSidebar ? 'has-sidebar' : 'single-column'}`}><div className="regia-shell-layout">{withSidebar && <RegiaSidebar gameCode={gameCode} />}<div className="regia-main">{content}</div></div></main>
}
