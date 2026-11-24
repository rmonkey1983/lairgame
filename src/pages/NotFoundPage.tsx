import { Link } from 'react-router-dom'
import { PageShell } from '../components/common/PageShell'

export default function NotFoundPage() {
  return <PageShell title="Pagina non trovata"><Link className="action w-fit" to="/">Torna all’inizio</Link></PageShell>
}
