import { Link } from 'react-router-dom'

export default function HomePage() {
  return <main className="welcome-page">
    <header className="welcome-header">
      <div className="welcome-brand" aria-label="Black Bulls Lab · A Cena Con Il Bugiardo">
        <img className="welcome-official-logo" src="/logo-ufficiale.png" alt="Black Bulls Lab · A Cena Con Il Bugiardo" />
      </div>
      <span className="welcome-tag">LIAR SYSTEM · LIVE EXPERIENCE</span>
    </header>
    <div className="welcome-content">
      <section className="welcome-hero" aria-labelledby="welcome-title">
        <div>
          <p className="welcome-kicker">Un gioco sociale dal vivo</p>
          <h1 id="welcome-title" aria-label="Liar System">Qualcuno a questo tavolo <em>mente.</em></h1>
          <p className="welcome-lede">Le decisioni accadono a tavola. La Regia tiene il filo, mentre tu osservi, dubiti e scegli da che parte stare.</p>
          <nav className="welcome-actions" aria-label="Superfici Liar System">
            <Link className="action" to="/admin/games">Apri la Control Room</Link>
            <Link className="action action-secondary" to="/play/TEST01">Entra come Player</Link>
          </nav>
        </div>
        <aside className="welcome-editorial" aria-label="Il gioco in tre parole">
          <span className="welcome-editorial-number">03</span>
          <span className="welcome-editorial-letter" aria-hidden="true">L</span>
          <p>La verità lascia sempre tracce.</p>
          <small>OSSERVA · CONFRONTA · RIVELA</small>
        </aside>
      </section>
      <footer className="welcome-footer"><span>01 / Entra</span><span>02 / Osserva</span><span>03 / Dubita</span><span className="welcome-footer-note">BLACK BULLS LAB · PRIVATE EVENT SYSTEM</span></footer>
    </div>
  </main>
}
