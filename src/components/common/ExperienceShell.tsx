import { Link, NavLink } from 'react-router-dom'
import type { ReactNode } from 'react'

function BrandLockup() {
  return <div className="experience-brand" aria-label="Black Bulls Lab, A Cena Con Il Bugiardo">
    <img className="experience-official-logo" src="/logo-ufficiale.png" alt="Black Bulls Lab, A Cena Con Il Bugiardo" />
  </div>
}

export function StaffAuthShell({ title, children }: { title: string; children: ReactNode }) {
  return <main className="staff-auth-shell"><div className="staff-auth-composition"><BrandLockup /><h1 className="staff-auth-kicker">{title}</h1>{children}<p className="staff-auth-footnote">Accesso riservato alla Regia</p></div></main>
}

function RegiaSidebar({ gameCode }: { gameCode?: string }) {
  const base = gameCode ? `/admin/games/${gameCode}` : '/admin/games'
  const nav = [
    ['Conduzione', base],
    ['Tavoli', `${base}/tables`],
    ['Giocatori', `${base}/players`],
    ['Liar Brain', `${base}/liar-brain`],
    ['Dopo serata', `${base}/advanced`],
  ] as const
  return <aside className="regia-sidebar" aria-label="Navigazione Regia">
    <img className="sidebar-official-logo" src="/logo-ufficiale.png" width="720" height="288" alt="A Cena Con Il Bugiardo" />
    <nav className="regia-sidebar-nav">
      {nav.map(([label, to], index) => <NavLink key={label} end={index === 0} to={to}>{label}</NavLink>)}
      <span className="regia-sidebar-rule" />
      <Link to={`${base}/stage`} target="_blank">Schermo sala</Link>
      <Link to={`${base}/cards`} target="_blank">QR dei tavoli</Link>
      <span className="regia-sidebar-rule" />
      <NavLink className="regia-sidebar-danger" to={`${base}/danger`}>Zona critica</NavLink>
    </nav>
  </aside>
}

export function RegiaShell({ children, gameCode, withSidebar = false }: { children: ReactNode; gameCode?: string; withSidebar?: boolean }) {
  const content = <><header className="regia-topbar"><span>{gameCode ? `Regia, ${gameCode}` : 'Regia'}</span><span>A Cena Con Il Bugiardo</span></header><div className="regia-workspace">{children}</div></>
  return <main className={`regia-shell ${withSidebar ? 'has-sidebar' : 'single-column'}`}><div className="regia-shell-layout">{withSidebar && <RegiaSidebar gameCode={gameCode} />}<div className="regia-main">{content}</div></div></main>
}
