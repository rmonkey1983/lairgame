import type { BrainDecision, BrainMetrics } from '../../domain/brain/brain.types'
import type { RegiaProposal } from '../../domain/brain/brain.regia'
import type { DirectorProposal } from '../../domain/brain/brain.director'
import type { LiveBrainRuntimeState } from '../../infrastructure/brain/useLiveBrain'
import { brainDecisionLabel, brainTableLabel } from '../../domain/brain/brain.labels'

type Props = LiveBrainRuntimeState & { onApprove: (proposalId: string) => Promise<void>; onReject: (proposalId: string) => Promise<void>; onExecute: (proposalId: string) => Promise<void>; pendingProposalId?: string }
const metricLabels: Array<[keyof BrainMetrics, string]> = [['suspicionCoverage', 'Copertura sospetti'], ['trustCoverage', 'Copertura fiducia'], ['participationBalance', 'Equilibrio partecipazione'], ['theoryDiversity', 'Varietà teorie']]
const advancedMetricLabels: Array<[keyof BrainMetrics, string]> = [['liarExposure', 'Esposizione Bugiardo'], ['trustConcentration', 'Concentrazione fiducia']]
const percent = (value: number | null) => value === null ? 'Dati insufficienti' : `${Math.round(value * 100)}%`
const readableScope = (scope: DirectorProposal['scope']) => scope.type === 'SESSION' ? 'Sessione' : scope.type === 'TABLE' ? brainTableLabel(scope.tableId) : `Player ${scope.playerId}`
const readableEvidence = (decision: BrainDecision) => {
  const entries = Object.entries(decision.evidence.metrics).filter(([, value]) => value !== null && value !== undefined)
  return entries.map(([key, value]) => `${key}: ${percent(value as number)}`).join(' · ') || 'Dati insufficienti'
}

function Status({ status }: { status: LiveBrainRuntimeState['status'] }) {
  return <p className="brain-status"><span className={`regia-inline-dot ${status === 'LIVE' ? 'is-live' : ''}`} aria-hidden="true" />{status === 'LIVE' ? 'Attivo' : status}</p>
}

function interpretation(snapshot: NonNullable<LiveBrainRuntimeState['snapshot']>) {
  if (snapshot.metrics.suspicionCoverage === null && snapshot.metrics.trustCoverage === null && snapshot.metrics.participationBalance === null) return 'Dati ancora insufficienti per una lettura operativa.'
  const decision = snapshot.decisions[0]
  if (decision) return brainDecisionLabel(decision.type)
  if (snapshot.metrics.participationBalance !== null && snapshot.metrics.participationBalance < .4) return 'La partecipazione appare bassa: osserva i tavoli prima di intervenire.'
  return 'Nessun intervento necessario al momento.'
}

export function BrainRegiaPanel({ status, snapshot, error, aiState, onApprove, onReject, onExecute, pendingProposalId }: Props) {
  return <section className="admin-brain brain-regia-page" aria-labelledby="brain-regia-title">
    <div className="brain-page-header"><div><p className="regia-kicker">LIAR BRAIN</p><h2 id="brain-regia-title">Lettura operativa</h2><p>Lettura operativa della dinamica di gioco</p></div><Status status={status} /></div>
    {error !== null && <p className="mt-3 text-sm text-danger">Brain non disponibile</p>}
    {!snapshot && !error && <p className="mt-4 text-sm text-muted">Preparazione dati Brain…</p>}
    {snapshot && <div className="mt-6 grid gap-6">
      <section className="brain-interpretation"><p className="regia-panel-label">Interpretazione</p><p>{interpretation(snapshot)}</p></section>
      <div><h3 className="brain-section-title">Metriche chiave</h3><dl className="brain-key-metrics">{metricLabels.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{percent(snapshot.metrics[key] as number | null)}</dd></div>)}</dl></div>
      <div><h3 className="brain-section-title">Tavoli sotto osservazione</h3><div className="brain-table-list">{snapshot.metrics.tableMetrics.map((table) => <article key={table.tableId}><strong>{brainTableLabel(table.tableId)}</strong><span>Partecipazione {percent(table.participationBalance)}</span><span>Sospetti {percent(table.suspicionCoverage)}</span><span>Teorie {percent(table.theoryDiversity)}</span></article>)}</div></div>
      <div><h3 className="brain-section-title">Azioni suggerite</h3><p className="brain-action-state">{snapshot.directorProposals.length ? `${snapshot.directorProposals.length} ${snapshot.directorProposals.length === 1 ? 'proposta' : 'proposte'} da valutare in Regia.` : 'Nessuna azione suggerita.'}</p><ProposalList proposals={snapshot.directorProposals} /></div>
      {snapshot.metrics.missionOutcomes && <div><h3 className="brain-section-title">Missioni</h3><dl className="brain-mission-metrics">{([['Attive', snapshot.metrics.missionOutcomes.totalActivated - snapshot.metrics.missionOutcomes.completed - snapshot.metrics.missionOutcomes.failed - snapshot.metrics.missionOutcomes.expired], ['Completate', snapshot.metrics.missionOutcomes.completed], ['Fallite', snapshot.metrics.missionOutcomes.failed], ['Scadute', snapshot.metrics.missionOutcomes.expired]] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{Math.max(value, 0)}</dd></div>)}</dl></div>}
      <details className="brain-advanced"><summary>Dettagli avanzati</summary><div className="brain-advanced-grid">{advancedMetricLabels.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{percent(snapshot.metrics[key] as number | null)}</dd></div>)}{snapshot.metrics.missionOutcomes && <div><dt>Missioni attivate</dt><dd>{snapshot.metrics.missionOutcomes.totalActivated}</dd></div>}</div><div className="mt-6"><h3 className="brain-section-title">Diagnosi complete</h3>{snapshot.decisions.length ? <ul className="mt-3 grid gap-3">{snapshot.decisions.map((decision, index) => <li key={`${decision.type}-${index}`} className="border border-border p-3"><div className="flex flex-wrap justify-between gap-2"><strong>{brainDecisionLabel(decision.type)}</strong><span className="text-sm text-muted">{readableScope(decision.scope)}</span></div><p className="mt-2 text-xs text-muted">{readableEvidence(decision)}</p></li>)}</ul> : <p className="mt-3 text-sm text-muted">Nessuna diagnosi attiva.</p>}</div><div className="mt-6"><h3 className="brain-section-title">Coda Regia</h3><ul className="mt-3 grid gap-3">{snapshot.regiaProposals.length ? snapshot.regiaProposals.map((proposal) => <RegiaRow key={proposal.id} proposal={proposal} onApprove={onApprove} onReject={onReject} onExecute={onExecute} pending={pendingProposalId === proposal.id} />) : <li className="text-sm text-muted">Nessuna proposta.</li>}</ul></div></details>
      {aiState.status !== 'DISABLED' && <div className="brain-ai-note"><h3 className="brain-section-title">Suggerimento AI</h3><p className="text-sm text-muted">{aiState.status === 'EVALUATING' ? 'Analisi AI in corso' : aiState.status === 'ERROR' ? 'AI non disponibile.' : aiState.explanation ?? 'Fallback deterministico attivo.'}</p></div>}
    </div>}
  </section>
}

function ProposalList({ proposals }: { proposals: DirectorProposal[] }) { return proposals.length ? <ul className="mt-3 grid gap-3">{proposals.map((proposal) => <li key={proposal.id} className="border border-border p-3"><div className="flex flex-wrap justify-between gap-2"><strong>{proposal.strategy}</strong><span className="text-sm text-muted">PROPOSTA · {proposal.priority}</span></div><p className="mt-1 text-sm text-muted">{readableScope(proposal.scope)} · decisione: {brainDecisionLabel(proposal.sourceDecisionType)}</p>{proposal.missionProposal && <p className="mt-2 text-xs text-muted">Missione proposta: {proposal.missionProposal.type} · Player {proposal.missionProposal.playerId}</p>}</li>)}</ul> : <p className="mt-3 text-sm text-muted">Nessuna proposta.</p> }
function RegiaRow({ proposal, onApprove, onReject, onExecute, pending }: { proposal: RegiaProposal; onApprove: Props['onApprove']; onReject: Props['onReject']; onExecute: Props['onExecute']; pending: boolean }) { const hasMission = proposal.payload.commandType !== 'START_PHASE' && proposal.payload.commandType !== 'ADVANCE_PHASE' && 'missionProposal' in proposal.payload && Boolean(proposal.payload.missionProposal); return <li className="border border-border p-3"><div className="flex flex-wrap justify-between gap-2"><strong>{proposal.commandType}</strong><span className="text-sm text-muted">{proposal.controlMode} · {proposal.status}</span></div>{hasMission && 'missionProposal' in proposal.payload && proposal.payload.missionProposal && <p className="mt-2 text-xs text-muted">Missione proposta: {proposal.payload.missionProposal.type} · Player {proposal.payload.missionProposal.playerId}</p>}{proposal.status === 'PENDING' && proposal.controlMode === 'SUGGEST' && <div className="mt-3 flex flex-wrap gap-2"><button className="action" type="button" disabled={pending} onClick={() => void onApprove(proposal.id)}>Approva</button><button className="action action-secondary" type="button" disabled={pending} onClick={() => void onReject(proposal.id)}>Rifiuta</button></div>}{proposal.status === 'APPROVED' && hasMission && <button className="action mt-3" type="button" disabled={pending} onClick={() => void onExecute(proposal.id)}>ESEGUI MISSIONE</button>}</li> }
