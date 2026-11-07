import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { GameLifecycle, NarrativePhase } from '../../domain/game/game.types'
import type { StaffFinalScoringProgress, StaffFinalVoteProgress, StaffGameOverview, StaffGameRosterPlayer, StaffGameRole } from '../../domain/session/staff.game.read'
import type { LiveBrainRuntimeState } from '../../infrastructure/brain/useLiveBrain'

type Props = Readonly<{
  overview: StaffGameOverview
  roster: StaffGameRosterPlayer[] | null
  roles: StaffGameRole[] | null
  phaseLabels: Record<NarrativePhase, string>
  allowed: GameLifecycle[]
  nextPhase?: NarrativePhase
  phaseActionLabels: Record<NarrativePhase, string>
  canAssign: boolean
  rolesAssigned: boolean
  acknowledgementsComplete: boolean
  acknowledgedCount: number
  commandPending: boolean
  phaseCommandPending: boolean
  roleCommandPending: boolean
  authorityReady: boolean | null
  onTransition: (target: GameLifecycle) => void
  onPhase: (target: NarrativePhase) => void
  onAssignRoles: () => void
  lifecycleActionLabel: (from: GameLifecycle, target: GameLifecycle) => string
  brain: Pick<LiveBrainRuntimeState, 'status' | 'snapshot'>
  finalVoteProgress: StaffFinalVoteProgress | null
  finalScoringProgress: StaffFinalScoringProgress | null
}>

const seatsPerTable = 6
const roleLabels: Record<StaffGameRole['role'], string> = {
  liar: 'Bugiardo',
  accomplice: 'Complice',
  scapegoat: 'Capro espiatorio',
  investigator: 'Investigatore',
}

function Panel({ id, title, meta, className = '', children }: { id: string; title: string; meta?: string; className?: string; children: ReactNode }) {
  return <article id={`regia-${id}`} className={`regia-command-panel ${className}`} aria-labelledby={`${id}-title`}>
    <header className="regia-command-panel-header"><h2 id={`${id}-title`}>{title}</h2>{meta && <span>{meta}</span>}</header>
    {children}
  </article>
}

function PhaseTimeline({ current, labels }: { current: NarrativePhase; labels: Record<NarrativePhase, string> }) {
  const phases: NarrativePhase[] = ['lobby', 'role_reveal', 'briefing', 'discovery', 'comparison', 'pressure', 'deliberation', 'final_vote', 'reveal']
  const activeIndex = phases.indexOf(current)
  return <ol className="regia-phase-timeline" aria-label="Progressione delle fasi">
    {phases.map((phase, index) => <li key={phase} className={index < activeIndex ? 'is-complete' : index === activeIndex ? 'is-current' : ''}><span aria-hidden="true">{index < activeIndex ? '✓' : index + 1}</span>{labels[phase]}</li>)}
  </ol>
}

function BrainSummary({ brain, gameCode }: { brain: Props['brain']; gameCode: string }) {
  const metrics = brain.snapshot?.metrics
  const percent = (value: number | null | undefined) => value === null || value === undefined ? 'Dati insufficienti' : `${Math.round(value * 100)}%`
  return <Panel id="brain" title="Liar Brain" meta={brain.status === 'LIVE' ? '● LIVE' : brain.status} className="regia-panel-brain">
    <div className="regia-brain-summary-status"><span className="regia-inline-dot is-live" aria-hidden="true" />{brain.status === 'LIVE' ? 'Attivo' : 'In preparazione'}</div>
    <dl className="regia-brain-summary-grid">
      <div><dt>Sospetto</dt><dd>{percent(metrics?.suspicionCoverage)}</dd></div>
      <div><dt>Fiducia</dt><dd>{percent(metrics?.trustCoverage)}</dd></div>
      <div><dt>Partecipazione</dt><dd>{percent(metrics?.participationBalance)}</dd></div>
    </dl>
    <Link className="regia-text-link" to={`/admin/games/${encodeURIComponent(gameCode)}/liar-brain`}>Apri dettagli Brain →</Link>
  </Panel>
}

export function RegiaDashboardGrid({ overview, roster, roles, phaseLabels, allowed, nextPhase, phaseActionLabels, canAssign, rolesAssigned, acknowledgementsComplete, acknowledgedCount, commandPending, phaseCommandPending, roleCommandPending, authorityReady, onTransition, onPhase, onAssignRoles, lifecycleActionLabel, brain, finalVoteProgress, finalScoringProgress }: Props) {
  const occupiedSeats = roster?.length ?? overview.player_count
  const capacity = overview.table_count * seatsPerTable
  const currentLifecycle = overview.lifecycle as GameLifecycle
  const currentPhase = overview.narrative_phase as NarrativePhase
  const startBlocked = currentLifecycle === 'checkin_open' && allowed.includes('live') && authorityReady !== true

  const pendingAcknowledgements = Math.max((roles?.length ?? 0) - acknowledgedCount, 0)
  const alerts = [
    !roster && 'Caricamento roster Player in corso.',
    rolesAssigned && !acknowledgementsComplete && `${acknowledgedCount} / ${roles?.length ?? 0} ruoli confermati`,
    rolesAssigned && !acknowledgementsComplete && `${pendingAcknowledgements} giocatori ancora in attesa`,
  ].filter(Boolean) as string[]

  return <section id="regia-dashboard" className="regia-command-center" aria-labelledby="regia-dashboard-title">
    <div className="sr-only"><h2 id="regia-dashboard-title">Quadro operativo Regia</h2></div>
    <div className="regia-command-grid">
      <Panel id="summary" title="Serata" meta={overview.code} className="regia-panel-summary">
        <div className="regia-summary-status"><i className={`regia-inline-dot ${overview.lifecycle === 'live' ? 'is-live' : ''}`} aria-hidden="true" /><strong>{overview.lifecycle}</strong></div>
        <dl className="regia-summary-stats">
          <div><dt>Giocatori</dt><dd>{occupiedSeats} <small>/ {capacity}</small></dd></div>
          <div><dt>Tavoli</dt><dd>{overview.table_count}</dd></div>
        </dl>
      </Panel>

      <Panel id="phase" title="Controllo esperienza" meta={overview.lifecycle === 'live' ? 'LIVE' : 'STANDBY'} className="regia-panel-phase">
        <div className="regia-phase-heading"><span className="regia-phase-pulse" aria-hidden="true" /><div><p className="regia-panel-label">Stato narrativo</p><p className="regia-phase-title">{phaseLabels[currentPhase] ?? overview.narrative_phase}</p></div></div>
        <PhaseTimeline current={currentPhase} labels={phaseLabels} />
        {rolesAssigned && <p className="regia-phase-note">Ruoli confermati: {acknowledgedCount} / {roles?.length ?? 0}{!acknowledgementsComplete && ' · in attesa dei Player'}</p>}
        {currentPhase === 'final_vote' && finalVoteProgress && <div className="regia-phase-note" aria-live="polite"><strong>Voti ricevuti</strong><br /><span className="regia-phase-title">{finalVoteProgress.submitted} / {finalVoteProgress.eligible}</span><br />{finalVoteProgress.locked ? 'Votazione chiusa.' : finalVoteProgress.submitted >= finalVoteProgress.eligible ? 'Tutti i voti sono stati ricevuti.' : `Mancano ${finalVoteProgress.eligible - finalVoteProgress.submitted} voti per iniziare la Rivelazione.`}</div>}
        {currentPhase === 'final_vote' && finalScoringProgress && <div className="regia-phase-note" aria-live="polite"><strong>Scoring investigativo</strong><br /><span className="regia-phase-title">{finalScoringProgress.submitted} / {finalScoringProgress.eligible}</span><br />{finalScoringProgress.submitted >= finalScoringProgress.eligible ? 'Risposte scoring complete.' : `Mancano ${finalScoringProgress.eligible - finalScoringProgress.submitted} risposte di Investigatori/Capro espiatorio.`}</div>}
        {canAssign && <button className="action regia-primary-action" type="button" disabled={roleCommandPending || overview.player_count < 3 || roles === null} onClick={onAssignRoles}>{roleCommandPending ? 'Avvio…' : 'Avvia selezione ruoli'}</button>}
        {nextPhase && <button className={`action regia-primary-action ${nextPhase === 'role_reveal' && !rolesAssigned ? 'opacity-50' : ''}`} type="button" disabled={phaseCommandPending || overview.lifecycle !== 'live' || (nextPhase === 'role_reveal' && !rolesAssigned) || (nextPhase === 'briefing' && !acknowledgementsComplete) || (nextPhase === 'reveal' && currentPhase === 'final_vote' && (!finalVoteProgress || finalVoteProgress.submitted < finalVoteProgress.eligible || !finalScoringProgress || finalScoringProgress.submitted < finalScoringProgress.eligible))} onClick={() => onPhase(nextPhase)}>{phaseCommandPending ? 'Aggiornamento…' : phaseActionLabels[currentPhase]}</button>}
        {allowed.map((target) => {
          const blocked = target === 'live' && startBlocked
          return <button key={target} className="action action-secondary" type="button" disabled={commandPending || blocked} onClick={() => onTransition(target)}>{commandPending ? 'Operazione…' : blocked ? 'SCENARIO NON PRONTO' : lifecycleActionLabel(currentLifecycle, target)}</button>
        })}
        {!nextPhase && <p className="regia-empty-state">Nessuna fase narrativa successiva.</p>}
        {overview.lifecycle !== 'live' && nextPhase && <p className="regia-action-note">Disponibile solo con lifecycle live.</p>}
        {nextPhase === 'role_reveal' && !rolesAssigned && <p className="regia-action-note">Completa la selezione consensuale prima di avanzare.</p>}
        {nextPhase === 'briefing' && !acknowledgementsComplete && <p className="regia-action-note">Attendi la conferma di tutti i Player.</p>}
        {startBlocked && <p className="regia-action-note">La verità autoritativa della partita non è disponibile.</p>}
      </Panel>

      <BrainSummary brain={brain} gameCode={overview.code} />

      <Panel id="tables" title="Tavoli" meta="PRESENZA" className="regia-panel-tables">
        <div className="regia-table-summary-list">{Array.from({ length: overview.table_count }, (_, index) => {
          const tablePlayers = roster?.filter((player) => player.table_number === index + 1) ?? []
          return <div key={index + 1} className="regia-table-summary"><div className="regia-table-summary-copy"><div><strong>Tavolo {index + 1}</strong><small>{tablePlayers.slice(0, 2).map((player) => player.nickname).join(' · ') || 'Nessun Player'}</small></div><div className="regia-occupancy" aria-label={`${tablePlayers.length} di ${seatsPerTable} posti occupati`}><span style={{ width: `${Math.round((tablePlayers.length / seatsPerTable) * 100)}%` }} /></div></div><b>{tablePlayers.length}<small>/{seatsPerTable}</small></b></div>
        })}</div>
      </Panel>

      <Panel id="players" title="Giocatori" meta={`${occupiedSeats} PRESENTI`} className="regia-panel-players">
        {roster && roster.length > 0 ? <div className="regia-player-table"><div className="regia-player-table-header" aria-hidden="true"><span>Nome</span><span>Tavolo</span><span>Stato</span></div><ul className="regia-player-list">{roster.map((player) => {
          const role = roles?.find((item) => item.player_id === player.player_id)
          return <li key={player.player_id}><span className="regia-player-name"><strong>{player.nickname}</strong><small>Posto {player.seat_number}</small></span><span className="regia-player-table-cell">Tavolo {player.table_number}</span><em className={role?.role_acknowledged ? 'is-confirmed' : ''}>{role ? (role.role_acknowledged ? 'Confermato' : 'In attesa') : 'Connesso'}</em>{role && <span className="sr-only">{roleLabels[role.role]}</span>}</li>
        })}</ul></div> : <p className="regia-empty-state">Nessun Player connesso.</p>}
      </Panel>

      <Panel id="alerts" title="Eventi / alert" meta={alerts.length ? `${alerts.length} ATTIVI` : 'STATO'} className="regia-panel-alerts">
        {alerts.length ? <ul className="regia-alert-list">{alerts.map((alert) => <li key={alert}><span aria-hidden="true">!</span>{alert}</li>)}</ul> : <p className="regia-empty-state">Nessuna anomalia operativa rilevata.</p>}
      </Panel>
    </div>
    <p className="regia-command-center-foot">Snapshot aggiornato dal server · {roster ? 'connesso' : 'caricamento'}</p>
  </section>
}
