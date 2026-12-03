import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { getGameAct, gameActOrder } from '../../domain/game/game.acts'
import { loadStaffRoomPulse } from '../../domain/game/game.pulse'
import { MIN_SCENARIO_PLAYERS } from '../../domain/session/staff.game.scenario'
import type { GameLifecycle, NarrativePhase } from '../../domain/game/game.types'
import type { StaffFinalScoringProgress, StaffFinalVoteProgress, StaffGameOverview, StaffGameRosterPlayer, StaffGameRole } from '../../domain/session/staff.game.read'
import type { LiveBrainRuntimeState } from '../../infrastructure/brain/useLiveBrain'
import { playersPreview, revealNextStep } from './regia-copy'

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
  rankingPublished?: boolean
  scenarioPending: boolean
  onPrepareScenario: () => void
  actions?: ReactNode
  children?: ReactNode
}>

const lifecycleStateLabels: Record<string, string> = { draft: 'Bozza', ready: 'Pronta', checkin_open: 'Check-in aperto', live: 'In corso', paused: 'In pausa', completed: 'Completata', aborted: 'Interrotta' }
const seatsPerTable = 6
function Panel({ id, title, meta, className = '', children }: { id: string; title: string; meta?: string; className?: string; children: ReactNode }) {
  return <article id={`regia-${id}`} className={`regia-command-panel ${className}`} aria-labelledby={`${id}-title`}>
    <header className="regia-command-panel-header"><h2 id={`${id}-title`}>{title}</h2>{meta && <span>{meta}</span>}</header>
    {children}
  </article>
}

function PhaseTimeline({ current, labels }: { current: NarrativePhase; labels: Record<NarrativePhase, string> }) {
  const phases = gameActOrder
  const activeIndex = phases.indexOf(current)
  return <ol className="regia-phase-timeline" aria-label="Progressione delle fasi">
    {phases.map((phase, index) => <li key={phase} className={index < activeIndex ? 'is-complete' : index === activeIndex ? 'is-current' : ''}><span aria-hidden="true">{index < activeIndex ? '✓' : getGameAct(phase).numeral}</span>{labels[phase]}</li>)}
  </ol>
}

type PhaseClock = Readonly<{ phaseChangedAtMs: number; serverOffsetMs: number }>

/** Same clock as the phones and the room screen: the server's phase start, corrected for this device's drift. */
export function ActTimer({ gameCode, phase, minutes }: { gameCode: string; phase: NarrativePhase; minutes: number }) {
  const [clock, setClock] = useState<PhaseClock | null>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    let active = true
    void loadStaffRoomPulse(gameCode).then((result) => {
      if (active && result.ok && result.value.phase === phase) setClock({ phaseChangedAtMs: result.value.phaseChangedAtMs, serverOffsetMs: result.value.serverOffsetMs })
    })
    const tick = window.setInterval(() => setNow(Date.now()), 1000)
    return () => { active = false; window.clearInterval(tick) }
  }, [gameCode, phase])
  if (!clock || !Number.isFinite(clock.phaseChangedAtMs)) return <p className="act-timer"><strong>--:--</strong><span>su {minutes} minuti consigliati</span></p>
  const seconds = Math.max(0, Math.floor((now + clock.serverOffsetMs - clock.phaseChangedAtMs) / 1000))
  return <p className={`act-timer ${seconds > minutes * 60 ? 'is-over' : ''}`}><strong>{String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}</strong><span>su {minutes} minuti consigliati</span></p>
}

function BrainSummary({ brain, gameCode }: { brain: Props['brain']; gameCode: string }) {
  const metrics = brain.snapshot?.metrics
  const percent = (value: number | null | undefined) => value === null || value === undefined ? 'Dati insufficienti' : `${Math.round(value * 100)}%`
  return <Panel id="brain" title="Liar Brain" meta={brain.status === 'LIVE' ? 'In diretta' : undefined} className="regia-panel-brain">
    <div className="regia-brain-summary-status"><span className={`regia-inline-dot ${brain.status === 'LIVE' ? 'is-live' : ''}`} aria-hidden="true" />{brain.status === 'LIVE' ? 'Attivo' : 'In preparazione'}</div>
    <dl className="regia-brain-summary-grid">
      <div><dt>Sospetto</dt><dd>{percent(metrics?.suspicionCoverage)}</dd></div>
      <div><dt>Fiducia</dt><dd>{percent(metrics?.trustCoverage)}</dd></div>
      <div><dt>Partecipazione</dt><dd>{percent(metrics?.participationBalance)}</dd></div>
    </dl>
    <Link className="regia-text-link" to={`/admin/games/${encodeURIComponent(gameCode)}/liar-brain`}>Apri dettagli Brain</Link>
  </Panel>
}

export function RegiaDashboardGrid({ overview, roster, roles, phaseLabels, allowed, nextPhase, phaseActionLabels, canAssign, rolesAssigned, acknowledgementsComplete, acknowledgedCount, commandPending, phaseCommandPending, roleCommandPending, authorityReady, onTransition, onPhase, onAssignRoles, lifecycleActionLabel, brain, finalVoteProgress, finalScoringProgress, rankingPublished = false, scenarioPending, onPrepareScenario, actions, children }: Props) {
  const act = getGameAct(overview.narrative_phase)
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
  const live = currentLifecycle === 'live'
  const setup = currentLifecycle !== 'live' && currentLifecycle !== 'paused'
  const shortOfPlayers = MIN_SCENARIO_PLAYERS - occupiedSeats
  const missing = (progress: { submitted: number; eligible: number } | null) => !progress || progress.submitted < progress.eligible
  const [nextAction, nextActionPrerequisite] = ((): [string, string] => {
    if (currentLifecycle === 'paused') return ['Riprendi la partita', 'I giocatori vedono «Pausa».']
    if (startBlocked) return ['Prepara lo scenario', shortOfPlayers > 0 ? `Servono almeno ${MIN_SCENARIO_PLAYERS} giocatori seduti: ${shortOfPlayers === 1 ? 'ne manca 1' : `ne mancano ${shortOfPlayers}`}.` : 'I giocatori ci sono. Dopo potrai avviare la partita.']
    if (setup) return [allowed[0] ? lifecycleActionLabel(currentLifecycle, allowed[0]) : 'Nessuna azione', currentLifecycle === 'checkin_open' ? 'Aspetta che tutti siano seduti.' : '']
    if (canAssign) return ['Avvia la selezione dei ruoli', 'Il sistema propone i ruoli segreti in privato.']
    if (currentPhase === 'lobby' && !rolesAssigned) return ['Attendi le risposte sui ruoli', 'Completa la selezione consensuale prima di avanzare.']
    if (nextPhase === 'briefing' && !acknowledgementsComplete) return [phaseActionLabels[currentPhase], 'Attendi la conferma di tutti i Player.']
    if (nextPhase === 'reveal' && (missing(finalVoteProgress) || missing(finalScoringProgress))) return [phaseActionLabels[currentPhase], 'Servono tutti i voti.']
    if (nextPhase) return [phaseActionLabels[currentPhase], 'Puoi procedere.']
    return revealNextStep(rankingPublished)
  })()

  return <section id="regia-dashboard" className="regia-command-center" aria-labelledby="regia-dashboard-title">
    <div className="sr-only"><h2 id="regia-dashboard-title">Quadro operativo Regia</h2></div>
    <PhaseTimeline current={currentPhase} labels={phaseLabels} />
    <div className="regia-command-grid">
      <Panel id="summary" title="Serata" className="regia-panel-summary">
        <div className="regia-summary-status"><i className={`regia-inline-dot ${overview.lifecycle === 'live' ? 'is-live' : ''}`} aria-hidden="true" /><strong>{lifecycleStateLabels[overview.lifecycle] ?? overview.lifecycle}</strong></div>
        <dl className="regia-summary-stats">
          <div><dt>Giocatori</dt><dd>{occupiedSeats} <small>/ {capacity}</small></dd></div>
          <div><dt>Tavoli</dt><dd>{overview.table_count}</dd></div>
        </dl>
      </Panel>

      <Panel id="phase" title="Adesso" meta={lifecycleStateLabels[overview.lifecycle] ?? overview.lifecycle} className="regia-panel-phase">
        <div className="regia-phase-heading"><div><p className="regia-panel-label">Fase</p><p className="regia-phase-title">{phaseLabels[currentPhase] ?? overview.narrative_phase}</p></div></div>
        <div className="regia-next-action" aria-live="polite"><p className="regia-panel-label">Prossimo passo</p><strong>{nextAction}</strong>{nextActionPrerequisite && <span>{nextActionPrerequisite}</span>}</div>
        {rolesAssigned && <p className="regia-phase-note">Ruoli confermati: {acknowledgedCount} / {roles?.length ?? 0}{!acknowledgementsComplete && ', in attesa dei Player'}</p>}
        {currentPhase === 'final_vote' && finalVoteProgress && <div className="regia-phase-note" aria-live="polite"><strong>Voti ricevuti</strong><br /><span className="regia-phase-title">{finalVoteProgress.submitted} / {finalVoteProgress.eligible}</span><br />{finalVoteProgress.locked ? 'Votazione chiusa.' : finalVoteProgress.submitted >= finalVoteProgress.eligible ? 'Tutti i voti sono stati ricevuti.' : `Mancano ${finalVoteProgress.eligible - finalVoteProgress.submitted} voti per iniziare la Rivelazione.`}</div>}
        {currentPhase === 'final_vote' && finalScoringProgress && <div className="regia-phase-note" aria-live="polite"><strong>Voti in classifica</strong><br /><span className="regia-phase-title">{finalScoringProgress.submitted} / {finalScoringProgress.eligible}</span><br />{finalScoringProgress.submitted >= finalScoringProgress.eligible ? 'Contano tutti per la classifica.' : `Ne mancano ${finalScoringProgress.eligible - finalScoringProgress.submitted} per la classifica.`}</div>}
        {canAssign && <button className="action regia-primary-action" type="button" disabled={roleCommandPending || overview.player_count < 3 || roles === null} onClick={onAssignRoles}>{roleCommandPending ? 'Avvio…' : 'Avvia selezione ruoli'}</button>}
        {startBlocked && <button className="action regia-primary-action" type="button" disabled={scenarioPending || shortOfPlayers > 0} onClick={onPrepareScenario}>{scenarioPending ? 'Preparazione…' : 'Prepara lo scenario'}</button>}
        {nextPhase && live && !canAssign && <button className="action regia-primary-action" type="button" disabled={phaseCommandPending || (nextPhase === 'role_reveal' && !rolesAssigned) || (nextPhase === 'briefing' && !acknowledgementsComplete) || (nextPhase === 'reveal' && currentPhase === 'final_vote' && (!finalVoteProgress || finalVoteProgress.submitted < finalVoteProgress.eligible || !finalScoringProgress || finalScoringProgress.submitted < finalScoringProgress.eligible))} onClick={() => onPhase(nextPhase)}>{phaseCommandPending ? 'Aggiornamento…' : phaseActionLabels[currentPhase]}</button>}
        {actions}
        {allowed.filter((target) => target !== 'completed' && target !== 'aborted').map((target) => {
          const blocked = target === 'live' && startBlocked
          if (blocked) return null
          return <button key={target} className={setup ? 'action regia-primary-action' : 'action action-secondary'} type="button" disabled={commandPending} onClick={() => onTransition(target)}>{commandPending ? 'Operazione…' : lifecycleActionLabel(currentLifecycle, target)}</button>
        })}
        {!nextPhase && live && <p className="regia-empty-state">Ultimo atto.</p>}
      </Panel>

      <Panel id="script" title="Copione" meta={act.numeral === '0' ? undefined : `Atto ${act.numeral}`} className="regia-panel-script">
        <ActTimer key={currentPhase} gameCode={overview.code} phase={currentPhase} minutes={act.minutes} />
        <blockquote>{act.script}</blockquote>
        <p className="regia-phase-note">{act.watch}</p>
      </Panel>

      <BrainSummary brain={brain} gameCode={overview.code} />

      <Panel id="tables" title="Tavoli" className="regia-panel-tables">
        <div className="regia-table-summary-list">{Array.from({ length: overview.table_count }, (_, index) => {
          const tablePlayers = roster?.filter((player) => player.table_number === index + 1) ?? []
          return <div key={index + 1} className="regia-table-summary"><div className="regia-table-summary-copy"><div><strong>Tavolo {index + 1}</strong><small>{playersPreview(tablePlayers.map((player) => player.nickname))}</small></div><div className="regia-occupancy" aria-label={`${tablePlayers.length} di ${seatsPerTable} posti occupati`}><span style={{ width: `${Math.round((tablePlayers.length / seatsPerTable) * 100)}%` }} /></div></div><b>{tablePlayers.length}<small>/{seatsPerTable}</small></b></div>
        })}</div>
      </Panel>

      <Panel id="alerts" title="Da controllare" className="regia-panel-alerts">
        {alerts.length ? <ul className="regia-alert-list">{alerts.map((alert) => <li key={alert}><span aria-hidden="true">!</span>{alert}</li>)}</ul> : <p className="regia-empty-state">Tutto in ordine.</p>}
      </Panel>
    </div>
    {children}
  </section>
}
