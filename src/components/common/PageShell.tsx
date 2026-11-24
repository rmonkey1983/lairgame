import type { ReactNode } from 'react'

type PageShellProps = { title: string; children: ReactNode; hideHeading?: boolean }

export function PageShell({ title, children, hideHeading = false }: PageShellProps) {
  return <main className="page">
    <header className="page-header">
      <img className="page-logo" src="/logo-ufficiale.png" width="720" height="288" alt="A Cena Con Il Bugiardo" />
      {!hideHeading && <div className="page-heading">
        <h1>{title}</h1>
      </div>}
    </header>
    <section className="page-content">{children}</section>
  </main>
}
