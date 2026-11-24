import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { QrCode } from '../../components/common/QrCode'
import { getStaffGameOverview } from '../../domain/session/staff.game.read'

/** Printable place cards: one QR per table, with the table number already filled in. */
export default function AdminCardsPage() {
  const { gameCode = '' } = useParams()
  const [tables, setTables] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { void getStaffGameOverview(gameCode).then((r) => { if (r.ok) setTables(r.value.table_count); else setError(r.error.userMessage) }) }, [gameCode])
  return <main className="cards-page">
    <header className="cards-toolbar"><h1>QR dei tavoli</h1><button className="action" type="button" disabled={!tables} onClick={() => window.print()}>Stampa</button></header>
    {error && <p role="alert" className="text-danger">{error}</p>}
    <div className="cards-grid">{Array.from({ length: tables ?? 0 }, (_, index) => <article key={index + 1} className="table-card">
      <p className="table-card-title">A cena con il <strong>Bugiardo</strong></p>
      <QrCode value={`${window.location.origin}/play/${encodeURIComponent(gameCode)}?t=${index + 1}`} label={`QR del tavolo ${index + 1}`} />
      <h2>Tavolo {index + 1}</h2>
      <p>Inquadra. Entra. Non fidarti.</p>
      <small>Codice {gameCode}</small>
    </article>)}</div>
  </main>
}
