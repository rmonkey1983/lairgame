import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageShell } from '../../components/common/PageShell'
import { getMyPlayerState, isPlayerNotJoined, type PlayerGameState } from '../../domain/player/player.state'
import { acknowledgeMyRole } from '../../domain/player/player.role'
import { subscribeToPlayerGameState } from '../../domain/player/player.realtime'
import { acknowledgeMyMission, getPlayerMissionInstruction, loadMyActiveMissions, type PlayerActiveMission } from '../../domain/player/player.missions'
import { loadMyFinalVote, loadMyFinalVoteCandidates, submitMyFinalVote, type PlayerFinalVote, type PlayerFinalVoteCandidate } from '../../domain/player/player.final-vote'
import { loadMyFinalTheoryV2, submitMyFinalTheoryV2, type PlayerFinalTheoryV2 } from '../../domain/player/player.final-theory-v2'
import PlayerEvidencePanel from './PlayerEvidencePanel'
import PlayerFinalVotePanel from './PlayerFinalVotePanel'
import PlayerFinalTheoryPanel from './PlayerFinalTheoryPanel'
import PlayerRevealPanel from './PlayerRevealPanel'
import { loadMyFinalReveal, loadMySimplifiedRevealAggregates, type PlayerFinalReveal, type PlayerRevealAggregates } from '../../domain/player/player.reveal'
import { getSimplifiedMissionLabel } from '../../domain/player/player.simplified-mission'
import { loadMyTableTheory, loadMyTableTheoryCandidates, submitMyTableTheory, type TableTheoryCandidate, type TableTheoryConfidence, type TableTheoryEntry } from '../../domain/player/player.table-theory'
import { loadMyPlayerFeedback, saveMyPlayerFeedback, type PlayerFeedback, type PlayerFeedbackInput } from '../../domain/player/player.feedback'
import PlayerTableTheoryPanel from './PlayerTableTheoryPanel'
import PlayerFeedbackPanel from './PlayerFeedbackPanel'

function PlayerTableFragment({ state }: { state: PlayerGameState }) {
  const visiblePhases = new Set(['discovery', 'comparison', 'pressure', 'auction', 'deliberation', 'final_vote', 'reveal'])
  if (!visiblePhases.has(state.narrative_phase) || !state.clue_title || !state.clue_body) return null
  return <section className="player-fragment" aria-labelledby="player-table-fragment-title">
    <p className="text-sm uppercase tracking-[0.16em] text-muted">Frammento del tavolo</p>
    <h2 id="player-table-fragment-title" className="mt-2 text-2xl font-semibold text-primary">{state.clue_title}</h2>
    <p className="mt-3 whitespace-pre-wrap leading-7 text-text">{state.clue_body}</p>
  </section>
}

export default function PlayerShellPage() {
  const { gameCode } = useParams()
  const navigate = useNavigate()
  const [state, setState] = useState<PlayerGameState | null>(null)
  const [message, setMessage] = useState('Caricamento sessione…')
  const [ackPending, setAckPending] = useState(false)
  const [ackError, setAckError] = useState<string | null>(null)
  const [missions, setMissions] = useState<PlayerActiveMission[]>([])
  const [missionError, setMissionError] = useState<string | null>(null)
  const [missionAckPending, setMissionAckPending] = useState(false)
  const [finalVoteCandidates, setFinalVoteCandidates] = useState<PlayerFinalVoteCandidate[]>([])
  const [finalVote, setFinalVote] = useState<PlayerFinalVote | null>(null)
  const [selectedFinalVoteTarget, setSelectedFinalVoteTarget] = useState<string | null>(null)
  const [finalVoteLoading, setFinalVoteLoading] = useState(false)
  const [finalVoteSubmitting, setFinalVoteSubmitting] = useState(false)
  const [finalVoteError, setFinalVoteError] = useState<string | null>(null)
  const [finalTheory, setFinalTheory] = useState<PlayerFinalTheoryV2 | null>(null)
  const [finalTheoryAvailable, setFinalTheoryAvailable] = useState(false)
  const [selectedTheoryWho, setSelectedTheoryWho] = useState<string | null>(null)
  const [selectedTheoryWhat, setSelectedTheoryWhat] = useState<string | null>(null)
  const [selectedTheoryWhy, setSelectedTheoryWhy] = useState<string | null>(null)
  const [finalTheorySubmitting, setFinalTheorySubmitting] = useState(false)
  const [reveal, setReveal] = useState<PlayerFinalReveal | null>(null)
  const [revealError, setRevealError] = useState<string | null>(null)
  const [revealAggregates, setRevealAggregates] = useState<PlayerRevealAggregates | null>(null)
  const [tableTheoryEntries, setTableTheoryEntries] = useState<TableTheoryEntry[]>([])
  const [tableTheoryCandidates, setTableTheoryCandidates] = useState<TableTheoryCandidate[]>([])
  const [tableTheoryPlayer, setTableTheoryPlayer] = useState('')
  const [tableTheoryConfidence, setTableTheoryConfidence] = useState<TableTheoryConfidence>('MEDIUM')
  const [tableTheoryReason, setTableTheoryReason] = useState('')
  const [tableTheorySubmitting, setTableTheorySubmitting] = useState(false)
  const [tableTheoryError, setTableTheoryError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<PlayerFeedback | null>(null)
  const [feedbackError, setFeedbackError] = useState<string | null>(null)
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false)

  const returnToJoin = useCallback(() => {
    setState(null)
    setAckError(null)
    setMissions([])
    setMissionError(null)
    setMissionAckPending(false)
    setFinalVoteCandidates([])
    setFinalVote(null)
    setSelectedFinalVoteTarget(null)
    setFinalVoteError(null)
    setFinalTheory(null)
    setFinalTheoryAvailable(false)
    setSelectedTheoryWho(null)
    setSelectedTheoryWhat(null)
    setSelectedTheoryWhy(null)
    setReveal(null)
    setRevealError(null)
    setRevealAggregates(null)
    setTableTheoryEntries([])
    setTableTheoryCandidates([])
    setFeedback(null)
    setFeedbackError(null)
    navigate(`/play/${gameCode}`, { replace: true })
  }, [gameCode, navigate])

  const applyAuthoritativeState = useCallback((result: Awaited<ReturnType<typeof getMyPlayerState>>) => {
    if (isPlayerNotJoined(result)) {
      returnToJoin()
      return
    }
    if (result.ok && result.value) setState(result.value)
    else if (!result.ok) setMessage(result.error.userMessage)
  }, [returnToJoin])

  const refetchMissions = useCallback(() => {
    if (!gameCode) return
    void loadMyActiveMissions(gameCode).then((result) => {
      if (result.ok) {
        setMissions(result.value)
        setMissionError(null)
      } else setMissionError(result.error.userMessage)
    })
  }, [gameCode])

  const refetchFinalVote = useCallback(() => {
    if (!gameCode || state?.narrative_phase !== 'final_vote') return
    setFinalVoteLoading(true)
    setFinalVoteError(null)
    void Promise.all([loadMyFinalVoteCandidates(gameCode), loadMyFinalVote(gameCode), loadMyFinalTheoryV2(gameCode)]).then(([candidatesResult, voteResult, theoryResult]) => {
      if (!candidatesResult.ok) { setFinalVoteError(candidatesResult.error.userMessage); setFinalVoteLoading(false); return }
      if (!voteResult.ok) { setFinalVoteError(voteResult.error.userMessage); setFinalVoteLoading(false); return }
      setFinalVoteCandidates(candidatesResult.value)
      setFinalVote(voteResult.value)
      setSelectedFinalVoteTarget(voteResult.value?.target_player_id ?? null)
      if (theoryResult.ok) {
        setFinalTheory(theoryResult.value)
        setFinalTheoryAvailable(theoryResult.value !== null)
        setSelectedTheoryWho(theoryResult.value?.whoPlayerId ?? null)
        setSelectedTheoryWhat(theoryResult.value?.whatChoiceId ?? null)
        setSelectedTheoryWhy(theoryResult.value?.whyChoiceId ?? null)
      }
      setFinalVoteLoading(false)
    })
  }, [gameCode, state?.narrative_phase])

  const refetchReveal = useCallback(() => {
    if (!gameCode || (state?.narrative_phase !== 'reveal' && state?.lifecycle !== 'completed')) return
    setRevealError(null)
    void Promise.all([loadMyFinalReveal(gameCode), loadMySimplifiedRevealAggregates(gameCode)]).then(([result, aggregateResult]) => {
      if (result.ok) setReveal(result.value)
      else setRevealError(result.error.userMessage)
      if (aggregateResult.ok) setRevealAggregates(aggregateResult.value)
    })
  }, [gameCode, state?.lifecycle, state?.narrative_phase])

  const refetchTableTheory = useCallback(() => {
    if (!gameCode) return
    void Promise.all([loadMyTableTheory(gameCode), loadMyTableTheoryCandidates(gameCode)]).then(([theory, candidates]) => {
      if (theory.ok) setTableTheoryEntries(theory.value)
      if (candidates.ok) setTableTheoryCandidates(candidates.value)
      if (!theory.ok) setTableTheoryError(theory.error.userMessage)
    })
  }, [gameCode])

  const refetchFeedback = useCallback(() => {
    if (!gameCode || (state?.narrative_phase !== 'reveal' && state?.lifecycle !== 'completed')) return
    void loadMyPlayerFeedback(gameCode).then((result) => {
      if (result.ok) setFeedback(result.value)
      else setFeedbackError(result.error.userMessage)
    })
  }, [gameCode, state?.lifecycle, state?.narrative_phase])

  const tableTheoryCheckpoint: 'CHECKPOINT_1' | 'CHECKPOINT_2' | null = state && ['discovery', 'comparison'].includes(state.narrative_phase) ? 'CHECKPOINT_1' : state && ['deliberation', 'final_vote'].includes(state.narrative_phase) ? 'CHECKPOINT_2' : null

  async function handleTableTheorySubmit() {
    if (!gameCode || !tableTheoryCheckpoint || tableTheorySubmitting || !tableTheoryPlayer || !tableTheoryReason.trim()) return
    setTableTheorySubmitting(true)
    setTableTheoryError(null)
    const result = await submitMyTableTheory(gameCode, { checkpoint: tableTheoryCheckpoint, suspectedPlayerId: tableTheoryPlayer, confidence: tableTheoryConfidence, reason: tableTheoryReason })
    if (result.ok) {
      setTableTheoryEntries((current) => [...current, result.value])
      setTableTheoryReason('')
    } else setTableTheoryError(result.error.userMessage)
    setTableTheorySubmitting(false)
  }

  async function handleFeedbackSubmit(input: PlayerFeedbackInput) {
    if (!gameCode || feedbackSubmitting) return
    setFeedbackSubmitting(true)
    setFeedbackError(null)
    const result = await saveMyPlayerFeedback(gameCode, input)
    if (result.ok) setFeedback(result.value)
    else setFeedbackError(result.error.userMessage)
    setFeedbackSubmitting(false)
  }

  async function handleMissionAcknowledge(mission: PlayerActiveMission) {
    if (!gameCode || missionAckPending || mission.acknowledgedAt) return
    setMissionAckPending(true)
    const result = await acknowledgeMyMission(gameCode, mission.missionId)
    if (result.ok) refetchMissions()
    else setMissionError(result.error.userMessage)
    setMissionAckPending(false)
  }

  async function handleFinalVoteSubmit() {
    if (finalTheoryAvailable) {
      if (!gameCode || !selectedTheoryWho || !selectedTheoryWhat || !selectedTheoryWhy || finalTheorySubmitting || finalTheory?.locked) return
      setFinalTheorySubmitting(true)
      setFinalVoteError(null)
      const result = await submitMyFinalTheoryV2(gameCode, selectedTheoryWho, selectedTheoryWhat, selectedTheoryWhy)
      if (result.ok) {
        setFinalTheory({ ...result.value, whoChoices: finalTheory?.whoChoices ?? [], whatChoices: finalTheory?.whatChoices ?? [], whyChoices: finalTheory?.whyChoices ?? [] })
      } else setFinalVoteError(result.error.userMessage)
      setFinalTheorySubmitting(false)
      return
    }
    if (!gameCode || !selectedFinalVoteTarget || finalVoteSubmitting || finalVote) return
    setFinalVoteSubmitting(true)
    setFinalVoteError(null)
    const result = await submitMyFinalVote(gameCode, selectedFinalVoteTarget)
    if (result.ok) setFinalVote(result.value)
    else setFinalVoteError(result.error.userMessage)
    setFinalVoteSubmitting(false)
  }

  useEffect(() => {
    let active = true
    void getMyPlayerState(gameCode ?? '').then((result) => {
      if (!active) return
      applyAuthoritativeState(result)
      if (result.ok) refetchMissions()
    })
    return () => { active = false }
  }, [applyAuthoritativeState, gameCode, refetchMissions])

  async function handleAcknowledge() {
    if (!gameCode || ackPending || state?.role_acknowledged) return
    setAckPending(true)
    setAckError(null)
    const result = await acknowledgeMyRole(gameCode)
    if (!result.ok) setAckError(result.error.userMessage)
    else {
      const fresh = await getMyPlayerState(gameCode)
      applyAuthoritativeState(fresh)
    }
    setAckPending(false)
  }

  const refetch = useCallback(() => {
    void getMyPlayerState(gameCode ?? '').then((result) => {
      applyAuthoritativeState(result)
    })
    refetchMissions()
    refetchFinalVote()
    refetchReveal()
    refetchTableTheory()
    refetchFeedback()
  }, [applyAuthoritativeState, gameCode, refetchFeedback, refetchFinalVote, refetchMissions, refetchReveal, refetchTableTheory])

  useEffect(() => {
    const handleFocus = () => refetch()
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refetch()
    }
    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [refetch])

  useEffect(() => {
    if (!state?.game_id) return undefined
    return subscribeToPlayerGameState(state.game_id, refetch)
  }, [refetch, state?.game_id])

  // The final-vote snapshot is an external authoritative source; sync it when the phase enters/re-enters final_vote.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refetchFinalVote() }, [refetchFinalVote])
  // Reveal is a server projection and becomes available only after the final phase boundary.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refetchReveal() }, [refetchReveal])
  // Table Theory is a session checkpoint, not a separate final-theory screen.
  useEffect(() => { refetchTableTheory(); refetchFeedback() }, [refetchFeedback, refetchTableTheory])

  const title = state?.narrative_phase === 'briefing' ? 'Briefing'
    : state?.narrative_phase === 'discovery' ? 'Scoperta'
    : state?.narrative_phase === 'comparison' ? 'Confronto'
    : state?.narrative_phase === 'pressure' ? 'Pressione'
    : state?.narrative_phase === 'deliberation' ? 'Deliberazione'
    : state?.narrative_phase === 'final_vote' ? 'Voto finale'
    : state?.narrative_phase === 'reveal' ? 'Rivelazione'
    : state?.narrative_phase === 'lobby' ? 'In attesa della Regia' : 'Il tuo ruolo'

  function renderContent() {
    if (!state) return null
    if (state.narrative_phase === 'final_vote') return <>{finalTheoryAvailable ? <PlayerFinalTheoryPanel candidates={finalVoteCandidates} theory={finalTheory} selectedWho={selectedTheoryWho} selectedWhat={selectedTheoryWhat} selectedWhy={selectedTheoryWhy} loading={finalVoteLoading} submitting={finalTheorySubmitting} error={finalVoteError} onWho={setSelectedTheoryWho} onWhat={setSelectedTheoryWhat} onWhy={setSelectedTheoryWhy} onSubmit={() => void handleFinalVoteSubmit()} /> : <PlayerFinalVotePanel candidates={finalVoteCandidates} selectedTargetId={selectedFinalVoteTarget} submittedVote={finalVote} loading={finalVoteLoading} submitting={finalVoteSubmitting} error={finalVoteError} onSelect={setSelectedFinalVoteTarget} onSubmit={() => void handleFinalVoteSubmit()} />}<PlayerTableFragment state={state} /></>
    if (state.narrative_phase === 'reveal' || state.lifecycle === 'completed') return <>{reveal ? <PlayerRevealPanel reveal={reveal} aggregates={revealAggregates} /> : <section className="player-waiting-moment" aria-labelledby="waiting-title"><p className="player-overline">Rivelazione</p><h2 id="waiting-title" className="text-3xl font-semibold text-primary">La rivelazione è in preparazione</h2><p className="mt-4 leading-7 text-text">{revealError ?? 'Attendi il risultato autorevole della partita.'}</p></section>}<PlayerFeedbackPanel key={feedback?.updatedAt ?? 'new'} existing={feedback} submitting={feedbackSubmitting} error={feedbackError} onSubmit={(input) => void handleFeedbackSubmit(input)} /><PlayerTableFragment state={state} /></>
    if (state.narrative_phase === 'deliberation') return <><section className="player-waiting-moment" aria-labelledby="waiting-title"><p className="player-overline">Il prossimo momento</p><h2 id="waiting-title" className="text-3xl font-semibold text-primary">Segui la Regia</h2><p className="mt-4 leading-7 text-text">La prossima istruzione arriverà dalla Regia.</p></section><PlayerTableFragment state={state} /></>
    if (state.narrative_phase === 'briefing') return <section className="player-primary-moment" aria-labelledby="briefing-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">{state.scenario_title}</p><h2 id="briefing-title" className="mt-3 text-3xl font-semibold text-primary">{state.briefing_title}</h2><p className="mt-4 whitespace-pre-wrap leading-7 text-text">{state.briefing_body}</p></section>
    if (state.narrative_phase === 'discovery') return <><section className="player-primary-moment" aria-labelledby="discovery-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">{state.scenario_title}</p><h2 id="discovery-title" className="mt-3 text-3xl font-semibold text-primary">{state.discovery_title}</h2><p className="mt-4 whitespace-pre-wrap leading-7 text-text">{state.discovery_body}</p></section><PlayerTableFragment state={state} /></>
    if (state.narrative_phase === 'comparison') return <><section aria-labelledby="comparison-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">{state.scenario_title}</p><h2 id="comparison-title" className="mt-3 text-3xl font-semibold text-primary">{state.comparison_title}</h2><p className="mt-6 whitespace-pre-wrap leading-7 text-text">{state.comparison_body}</p><section className="mt-10 border-t border-border pt-6" aria-labelledby="comparison-route-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">Tavolo obiettivo</p><h3 id="comparison-route-title" className="mt-2 text-2xl font-semibold text-primary">Tavolo {state.comparison_target_table_number}</h3><p className="mt-4 whitespace-pre-wrap leading-7 text-text">{state.comparison_instruction}</p></section></section><PlayerTableFragment state={state} /></>
    if (state.narrative_phase === 'pressure') return <><section aria-labelledby="pressure-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">{state.scenario_title}</p><h2 id="pressure-title" className="mt-3 text-3xl font-semibold text-primary">{state.pressure_title}</h2><p className="mt-6 whitespace-pre-wrap leading-7 text-text">{state.pressure_body}</p><section className="mt-10 border-t border-border pt-6" aria-labelledby="pressure-route-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">Tavolo sotto pressione</p><h3 id="pressure-route-title" className="mt-2 text-2xl font-semibold text-primary">Tavolo {state.pressure_target_table_number}</h3><p className="mt-2 font-semibold text-primary">{state.pressure_route_title}</p><p className="mt-4 whitespace-pre-wrap leading-7 text-text">{state.pressure_instruction}</p></section></section><PlayerTableFragment state={state} /></>
    if (state.narrative_phase === 'lobby' || !state.role) return <section className="player-lobby-moment" aria-labelledby="lobby-title"><p className="player-overline">La serata comincia qui</p><h2 id="lobby-title" className="mt-3 text-3xl font-semibold">Sei dentro.</h2><p className="mt-4 text-muted">Attendi l’inizio.</p></section>
    return <section className="role-reveal-panel" aria-labelledby="role-reveal-title"><p className="player-overline">Il tuo ruolo è…</p><h2 id="role-reveal-title" className="role-reveal-name mt-3 text-4xl font-semibold text-primary">{state.role === 'liar' ? 'Bugiardo' : state.role === 'accomplice' ? 'Complice' : 'Investigatore'}</h2>{state.role_acknowledged ? <p className="mt-6 text-success">Ruolo confermato. Attendi la Regia.</p> : <><button className="action mt-6" type="button" disabled={ackPending} onClick={() => void handleAcknowledge()}>{ackPending ? 'Conferma in corso…' : 'Ho capito il mio ruolo'}</button>{ackError && <p role="alert" className="mt-3 text-danger">{ackError}</p>}</>}</section>
  }

  return <PageShell eyebrow="Player session" title={title}>
    {state ? <div className="player-session player-shell max-w-2xl">
      <div className="player-session-bar"><span className="player-live"><i aria-hidden="true" /> LIVE</span><span className="player-identity">{state.nickname}</span><span className="player-placement">{`Tavolo ${state.table_number} · Posto ${state.seat_number}`}</span></div>
      <div className="player-stage">
        {renderContent()}
        {tableTheoryCheckpoint && <PlayerTableTheoryPanel checkpoint={tableTheoryCheckpoint} entries={tableTheoryEntries} candidates={tableTheoryCandidates} selectedPlayerId={tableTheoryPlayer} confidence={tableTheoryConfidence} reason={tableTheoryReason} submitting={tableTheorySubmitting} error={tableTheoryError} onPlayer={setTableTheoryPlayer} onConfidence={setTableTheoryConfidence} onReason={setTableTheoryReason} onSubmit={() => void handleTableTheorySubmit()} />}
        <PlayerEvidencePanel gameId={state.game_id} />
        <section className="player-mission mt-10 border-t border-border pt-6" aria-labelledby="mission-title">
          <p className="text-sm uppercase tracking-[0.16em] text-muted">{missions[0] ? getSimplifiedMissionLabel(missions[0].type) : 'Prossimo input'}</p>
          {missions[0] ? <div className="mt-3"><h2 id="mission-title" className="text-2xl font-semibold text-primary">{getPlayerMissionInstruction(missions[0])}</h2>{missions[0].target && <p className="mt-3 text-muted">Obiettivo: {missions[0].target.displayName}</p>}<p className="mt-3 text-sm text-muted">Apri, leggi, poi torna alla conversazione.</p>{missions[0].phase && <p className="mt-3 text-sm text-muted">Fase: {missions[0].phase}</p>}{missions[0].acknowledgedAt ? <p className="mt-4 text-sm text-success">Input ricevuto</p> : <button className="action mt-4" type="button" disabled={missionAckPending} onClick={() => void handleMissionAcknowledge(missions[0])}>{missionAckPending ? 'Conferma in corso…' : 'HO CAPITO'}</button>}</div> : <p id="mission-title" className="mt-3 text-muted">Nessuna missione attiva.</p>}
          {missionError && <p className="mt-3 text-sm text-muted" role="status">Input non disponibile in questo momento.</p>}
        </section>
      </div>
      <div className="player-session-footer"><span>Sessione attiva</span></div>
    </div> : <div className="max-w-md"><p className="text-muted">{message}</p><Link className="action action-secondary form-action mt-6 w-fit" to={`/play/${gameCode}`}>Torna al join</Link></div>}
  </PageShell>
}
