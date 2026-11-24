import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

export default function HomePage() {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  function enter(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = code.trim().toUpperCase()
    if (value) navigate(`/play/${encodeURIComponent(value)}`)
  }
  return <main className="home">
    <div className="home-figure" aria-hidden="true" />
    <div className="home-copy">
      <img className="home-logo" src="/logo-ufficiale.png" width="720" height="288" alt="A Cena Con Il Bugiardo" />
      <h1>Qualcuno a questo tavolo mente.</h1>
      <p>Una cena, un ruolo segreto, una bugia da smontare guardandosi negli occhi.</p>
      <form className="home-form" onSubmit={enter}>
        <label className="field" htmlFor="home-code">Codice partita
          <input id="home-code" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={32} value={code} onChange={(event) => setCode(event.target.value)} />
        </label>
        <button className="action" type="submit" disabled={!code.trim()}>Siediti a tavola</button>
      </form>
      <p className="home-hint">Il codice è sul tavolo. Se hai il QR, inquadralo.</p>
      <footer><span>Black Bulls Lab</span><Link to="/admin/games">Regia</Link></footer>
    </div>
  </main>
}
