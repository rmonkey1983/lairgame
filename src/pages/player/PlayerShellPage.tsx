import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageShell } from '../../components/common/PageShell'
import { getMyPlayerState, isPlayerNotJoined, type PlayerGameState } from '../../domain/player/player.state'
import { acknowledgeMyRole } from '../../domain/player/player.role'
import { subscribeToPlayerGameState } from '../../domain/player/player.realtime'
import { acknowledgeMyMission, getPlayerMissionInstruction, loadMyActiveMissions, type PlayerActiveMission } from '../../domain/player/player.missions'
import { loadMyFinalVote, loadMyFinalVoteCandidates, submitMyFinalVote, type PlayerFinalVote, type PlayerFinalVoteCandidate } from '../../domain/player/player.final-vote'
import { loadMyFinalScoringAnswer, loadMyFinalScoringOptions, loadMyTableScoringResults, submitMyFinalScoringAnswer, type PlayerFinalScoringAnswer, type PlayerFinalScoringOptions, type PlayerTableScoringResult } from '../../domain/player/player.final-scoring'
import PlayerEvidencePanel from './PlayerEvidencePanel'
import PlayerFinalVotePanel from './PlayerFinalVotePanel'
import PlayerFinalScoringPanel from './PlayerFinalScoringPanel'
import PlayerRevealPanel from './PlayerRevealPanel'
import { loadMyFinalReveal, loadMySimplifiedRevealAggregates, loadMySimplifiedRevealKeyEvidence, type PlayerFinalReveal, type PlayerRevealAggregates, type PlayerRevealKeyEvidence } from '../../domain/player/player.reveal'
import { getSimplifiedMissionLabel } from '../../domain/player/player.simplified-mission'
import { loadMyTableTheory, loadMyTableTheoryCandidates, submitMyTableTheory, type TableTheoryCandidate, type TableTheoryConfidence, type TableTheoryEntry } from '../../domain/player/player.table-theory'
import { loadMyPlayerFeedback, saveMyPlayerFeedback, type PlayerFeedback, type PlayerFeedbackInput } from '../../domain/player/player.feedback'
import PlayerTableTheoryPanel from './PlayerTableTheoryPanel'
import PlayerFeedbackPanel from './PlayerFeedbackPanel'
import PlayerAppShell from './PlayerAppShell'
import { LineIcon } from './PlayerVisualPrimitives'
import { loadMyPlayerAvatars, type PlayerAvatarRecord } from '../../domain/player/player.avatar'
import { getMyRoleOffer, getMyRolePartner, respondToMyRoleOffer, type MyRoleOffer } from '../../domain/player/player.role-selection'
import PlayerRoleOfferDialog from './PlayerRoleOfferDialog'

function PlayerTableFragment({ state }: { state: PlayerGameState }) {
  const visiblePhases = new Set(['discovery', 'comparison', 'pressure', 'deliberation', 'final_vote', 'reveal'])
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
  const [message, setMessage] = useState('Caricamento…')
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
  const [selectedFinalVoteConfidence, setSelectedFinalVoteConfidence] = useState<PlayerFinalVote['confidence']>(null)
  const [finalScoringOptions, setFinalScoringOptions] = useState<PlayerFinalScoringOptions | null>(null)
  const [finalScoringAnswer, setFinalScoringAnswer] = useState<PlayerFinalScoringAnswer | null>(null)
  const [selectedScoringLiarId, setSelectedScoringLiarId] = useState<string | null>(null)
  const [selectedScoringCentralLieId, setSelectedScoringCentralLieId] = useState<string | null>(null)
  const [selectedScoringEvidenceIds, setSelectedScoringEvidenceIds] = useState<string[]>([])
  const [selectedScoringConfidence, setSelectedScoringConfidence] = useState<PlayerFinalScoringAnswer['confidence']>(null)
  const [finalScoringLoading, setFinalScoringLoading] = useState(false)
  const [finalScoringSubmitting, setFinalScoringSubmitting] = useState(false)
  const [finalScoringError, setFinalScoringError] = useState<string | null>(null)
  const [reveal, setReveal] = useState<PlayerFinalReveal | null>(null)
  const [revealError, setRevealError] = useState<string | null>(null)
  const [revealAggregates, setRevealAggregates] = useState<PlayerRevealAggregates | null>(null)
  const [revealKeyEvidence, setRevealKeyEvidence] = useState<PlayerRevealKeyEvidence[]>([])
  const [tableScoringResults, setTableScoringResults] = useState<PlayerTableScoringResult[]>([])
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
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [newEvidence, setNewEvidence] = useState<{ text: string; evidenceId: string; presentationKind?: 'INFORMATION' | 'DOUBT' | 'PROMPT' } | null>(null)
  const [playerAvatars, setPlayerAvatars] = useState<PlayerAvatarRecord[]>([])
  const [roleOffer, setRoleOffer] = useState<MyRoleOffer | null>(null)
  const [roleOfferOffset, setRoleOfferOffset] = useState(0)
  const [roleOfferPending, setRoleOfferPending] = useState(false)
  const [roleOfferError, setRoleOfferError] = useState<string | null>(null)
  const [rolePartner, setRolePartner] = useState<string | null>(null)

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
    setSelectedFinalVoteConfidence(null)
    setFinalScoringOptions(null)
    setFinalScoringAnswer(null)
    setSelectedScoringLiarId(null)
    setSelectedScoringCentralLieId(null)
    setSelectedScoringEvidenceIds([])
    setSelectedScoringConfidence(null)
    setFinalScoringError(null)
    setReveal(null)
    setRevealError(null)
    setRevealAggregates(null)
    setRevealKeyEvidence([])
    setTableScoringResults([])
    setTableTheoryEntries([])
    setTableTheoryCandidates([])
    setFeedback(null)
    setFeedbackError(null)
    setFeedbackOpen(false)
    setPlayerAvatars([])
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

  const refetchPlayerAvatars = useCallback(() => {
    if (!gameCode) return
    void loadMyPlayerAvatars(gameCode).then((result) => { if (result.ok) setPlayerAvatars(result.value) })
  }, [gameCode])

  const refetchRoleOffer = useCallback(() => {
    if (!gameCode) return
    void getMyRoleOffer(gameCode).then((result) => {
      if (!result.ok) { setRoleOfferError(result.error.userMessage); return }
      setRoleOffer(result.value)
      if (result.value) setRoleOfferOffset(new Date(result.value.server_now).getTime() - Date.now())
    })
  }, [gameCode])

  useEffect(() => {
    if (state?.narrative_phase !== 'lobby') return
    refetchRoleOffer()
    const poll = window.setInterval(refetchRoleOffer, 2000)
    return () => window.clearInterval(poll)
  }, [refetchRoleOffer, state?.narrative_phase])
  useEffect(() => {
    if (!gameCode || state?.narrative_phase === 'lobby') return
    void getMyRolePartner(gameCode).then((result) => { if (result.ok) setRolePartner(result.value) })
  }, [gameCode, state?.narrative_phase])

  async function handleRoleOfferDecision(decision: 'ACCEPT' | 'DECLINE') {
    if (!gameCode || !roleOffer || roleOfferPending) return
    setRoleOfferPending(true); setRoleOfferError(null)
    const result = await respondToMyRoleOffer(gameCode, roleOffer.offer_id, decision, crypto.randomUUID())
    if (!result.ok) setRoleOfferError(result.error.userMessage)
    await Promise.all([getMyPlayerState(gameCode).then(applyAuthoritativeState), getMyRoleOffer(gameCode).then((offer) => { if (offer.ok) setRoleOffer(offer.value) })])
    setRoleOfferPending(false)
  }

  const refetchFinalVote = useCallback(() => {
    if (!gameCode || state?.narrative_phase !== 'final_vote') return
    setFinalVoteLoading(true)
    setFinalVoteError(null)
    void Promise.all([loadMyFinalVoteCandidates(gameCode), loadMyFinalVote(gameCode)]).then(([candidatesResult, voteResult]) => {
      if (!candidatesResult.ok) { setFinalVoteError(candidatesResult.error.userMessage); setFinalVoteLoading(false); return }
      if (!voteResult.ok) { setFinalVoteError(voteResult.error.userMessage); setFinalVoteLoading(false); return }
      setFinalVoteCandidates(candidatesResult.value)
      setFinalVote(voteResult.value)
      setSelectedFinalVoteTarget(voteResult.value?.target_player_id ?? null)
      setSelectedFinalVoteConfidence(voteResult.value?.confidence ?? null)
      setFinalVoteLoading(false)
    })
  }, [gameCode, state?.narrative_phase])

  const refetchFinalScoring = useCallback(() => {
    if (!gameCode || state?.narrative_phase !== 'final_vote') return
    setFinalScoringLoading(true)
    setFinalScoringError(null)
    void Promise.all([loadMyFinalScoringOptions(gameCode), loadMyFinalScoringAnswer(gameCode)]).then(([optionsResult, answerResult]) => {
      if (!optionsResult.ok) { setFinalScoringError(optionsResult.error.userMessage); setFinalScoringLoading(false); return }
      if (!answerResult.ok) { setFinalScoringError(answerResult.error.userMessage); setFinalScoringLoading(false); return }
      setFinalScoringOptions(optionsResult.value)
      setFinalScoringAnswer(answerResult.value)
      setSelectedScoringLiarId(answerResult.value?.votedLiarPlayerId ?? null)
      setSelectedScoringCentralLieId(answerResult.value?.centralLieId ?? null)
      setSelectedScoringEvidenceIds([...(answerResult.value?.evidenceIds ?? [])])
      setSelectedScoringConfidence(answerResult.value?.confidence ?? null)
      setFinalScoringLoading(false)
    })
  }, [gameCode, state?.narrative_phase])

  const refetchReveal = useCallback(() => {
    if (!gameCode || (state?.narrative_phase !== 'reveal' && state?.lifecycle !== 'completed')) return
    setRevealError(null)
    void Promise.all([loadMyFinalReveal(gameCode), loadMySimplifiedRevealAggregates(gameCode), loadMySimplifiedRevealKeyEvidence(gameCode)]).then(([result, aggregateResult, keyEvidenceResult]) => {
      if (result.ok) setReveal(result.value)
      else setRevealError(result.error.userMessage)
      if (aggregateResult.ok) setRevealAggregates(aggregateResult.value)
      if (keyEvidenceResult.ok) setRevealKeyEvidence(keyEvidenceResult.value)
      void loadMyTableScoringResults(gameCode).then((scoringResult) => { if (scoringResult.ok) setTableScoringResults(scoringResult.value) }).catch(() => undefined)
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

  const tableTheoryCheckpoint: 'CHECKPOINT_1' | 'CHECKPOINT_2' | null = state?.narrative_phase === 'comparison' ? 'CHECKPOINT_1' : state?.narrative_phase === 'deliberation' ? 'CHECKPOINT_2' : null
  const theoryAvailable = Boolean(tableTheoryCheckpoint && tableTheoryCandidates.length > 0)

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
    if (!gameCode || !selectedFinalVoteTarget || !selectedFinalVoteConfidence || finalVoteSubmitting) return
    if (finalVote && finalVote.target_player_id === selectedFinalVoteTarget && finalVote.confidence === selectedFinalVoteConfidence) return
    setFinalVoteSubmitting(true)
    setFinalVoteError(null)
    const result = await submitMyFinalVote(gameCode, selectedFinalVoteTarget, selectedFinalVoteConfidence)
    if (result.ok) {
      setFinalVote(result.value)
      setSelectedFinalVoteConfidence(result.value.confidence)
    }
    else setFinalVoteError(result.error.userMessage)
    setFinalVoteSubmitting(false)
  }

  async function handleFinalScoringSubmit() {
    if (!gameCode || !selectedScoringLiarId || !selectedScoringCentralLieId || !selectedScoringConfidence || finalScoringSubmitting || finalScoringAnswer) return
    setFinalScoringSubmitting(true)
    setFinalScoringError(null)
    const result = await submitMyFinalScoringAnswer(gameCode, selectedScoringLiarId, selectedScoringCentralLieId, selectedScoringEvidenceIds, selectedScoringConfidence)
    if (!result.ok) setFinalScoringError(result.error.userMessage)
    else {
      const answer = await loadMyFinalScoringAnswer(gameCode)
      if (answer.ok) setFinalScoringAnswer(answer.value)
    }
    setFinalScoringSubmitting(false)
  }

  useEffect(() => {
    let active = true
    void getMyPlayerState(gameCode ?? '').then((result) => {
      if (!active) return
      applyAuthoritativeState(result)
      if (result.ok) { refetchMissions(); refetchPlayerAvatars() }
    })
    return () => { active = false }
  }, [applyAuthoritativeState, gameCode, refetchMissions, refetchPlayerAvatars])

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
    refetchFinalScoring()
    refetchReveal()
    refetchTableTheory()
    refetchFeedback()
  }, [applyAuthoritativeState, gameCode, refetchFeedback, refetchFinalScoring, refetchFinalVote, refetchMissions, refetchReveal, refetchTableTheory])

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

  useLayoutEffect(() => {
    if (!state?.game_id) return undefined
    return subscribeToPlayerGameState(state.game_id, refetch)
  }, [refetch, state?.game_id])

  // The final-vote snapshot is an external authoritative source; sync it when the phase enters/re-enters final_vote.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refetchFinalVote() }, [refetchFinalVote])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refetchFinalScoring() }, [refetchFinalScoring])
  // Reveal is a server projection and becomes available only after the final phase boundary.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refetchReveal() }, [refetchReveal])
  // Table Theory is a session checkpoint, not a separate final-theory screen.
  useEffect(() => { refetchTableTheory(); refetchFeedback() }, [refetchFeedback, refetchTableTheory])

  const avatarPathFor = useCallback((playerId: string) => playerAvatars.find((avatar) => avatar.playerId === playerId)?.avatarPath ?? null, [playerAvatars])
  const currentPlayerAvatarPath = state ? playerAvatars.find((avatar) => avatar.displayName === state.nickname)?.avatarPath ?? null : null
  const finalVoteCandidatesWithAvatars = finalVoteCandidates.map((candidate) => ({ ...candidate, avatar_path: avatarPathFor(candidate.player_id) }))
  const tableTheoryCandidatesWithAvatars = tableTheoryCandidates.map((candidate) => ({ ...candidate, avatarPath: avatarPathFor(candidate.playerId) }))

  const title = state?.narrative_phase === 'briefing' ? 'Briefing'
    : state?.narrative_phase === 'discovery' ? 'Scoperta'
    : state?.narrative_phase === 'comparison' ? 'Confronto'
    : state?.narrative_phase === 'pressure' ? 'Pressione'
    : state?.narrative_phase === 'deliberation' ? 'Deliberazione'
    : state?.narrative_phase === 'final_vote' ? 'Voto finale'
    : state?.narrative_phase === 'reveal' ? 'Rivelazione'
    : state?.narrative_phase === 'lobby' ? 'In attesa della Regia' : 'Il tuo ruolo'
  const phasePresentation = {
    lobby: { mood: 'phase-lobby' }, role_reveal: { mood: 'phase-role' }, briefing: { mood: 'phase-discovery' }, discovery: { mood: 'phase-discovery' }, comparison: { mood: 'phase-comparison' }, pressure: { mood: 'phase-pressure' }, deliberation: { mood: 'phase-deliberation' }, final_vote: { mood: 'phase-vote' }, reveal: { mood: 'phase-reveal' },
  } as const
  const phasePresentationValue = phasePresentation[state?.narrative_phase as keyof typeof phasePresentation] ?? phasePresentation.lobby

  function renderContent() {
    if (!state) return null
    if (newEvidence) return <section className="player-evidence-moment" aria-labelledby="new-evidence-title"><p className="player-overline">{newEvidence.presentationKind === 'PROMPT' ? 'Confronto · Spunto' : newEvidence.presentationKind === 'DOUBT' ? 'Nuovo dubbio' : 'Scoperta · Nuovo indizio'}</p><h2 id="new-evidence-title" className="mt-3 text-3xl font-semibold text-primary">{newEvidence.presentationKind === 'PROMPT' ? 'Parlatene insieme.' : 'Leggete attentamente.'}</h2><article className="player-evidence-card player-evidence-card-current"><div className="player-evidence-card-heading"><LineIcon type="evidence" weight="duotone" /><span>{newEvidence.presentationKind === 'PROMPT' ? 'Spunto di confronto' : newEvidence.presentationKind === 'DOUBT' ? 'Dubbio' : 'Indizio'}</span></div><p className="player-evidence-text">{newEvidence.text}</p><small>Parlatene con il vostro tavolo.</small></article></section>
    if (theoryAvailable && tableTheoryCheckpoint) return <PlayerTableTheoryPanel checkpoint={tableTheoryCheckpoint} entries={tableTheoryEntries} candidates={tableTheoryCandidatesWithAvatars} selectedPlayerId={tableTheoryPlayer} confidence={tableTheoryConfidence} reason={tableTheoryReason} submitting={tableTheorySubmitting} error={tableTheoryError} onPlayer={setTableTheoryPlayer} onConfidence={setTableTheoryConfidence} onReason={setTableTheoryReason} onSubmit={() => void handleTableTheorySubmit()} />
    if (state.narrative_phase === 'final_vote') return <><PlayerFinalVotePanel candidates={finalVoteCandidatesWithAvatars} selectedTargetId={selectedFinalVoteTarget} confidence={selectedFinalVoteConfidence} submittedVote={finalVote} loading={finalVoteLoading} submitting={finalVoteSubmitting} error={finalVoteError} onSelect={setSelectedFinalVoteTarget} onConfidence={setSelectedFinalVoteConfidence} onSubmit={() => void handleFinalVoteSubmit()} /><PlayerFinalScoringPanel options={finalScoringOptions} answer={finalScoringAnswer} selectedLiarId={selectedScoringLiarId} selectedCentralLieId={selectedScoringCentralLieId} selectedEvidenceIds={selectedScoringEvidenceIds} confidence={selectedScoringConfidence} loading={finalScoringLoading} submitting={finalScoringSubmitting} error={finalScoringError} onLiar={setSelectedScoringLiarId} onCentralLie={setSelectedScoringCentralLieId} onEvidence={(id) => setSelectedScoringEvidenceIds((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < 2 ? [...current, id] : current)} onConfidence={setSelectedScoringConfidence} onSubmit={() => void handleFinalScoringSubmit()} /></>
    if (state.narrative_phase === 'reveal' || state.lifecycle === 'completed') return feedbackOpen ? <PlayerFeedbackPanel key={feedback?.updatedAt ?? 'new'} existing={feedback} submitting={feedbackSubmitting} error={feedbackError} onSubmit={(input) => void handleFeedbackSubmit(input)} /> : reveal ? <><PlayerRevealPanel reveal={reveal} aggregates={revealAggregates} keyEvidence={revealKeyEvidence} liarAvatarPath={avatarPathFor(reveal.liar_player_id)} />{tableScoringResults.length > 0 && <section className="player-final-scoring" aria-labelledby="leaderboard-title"><p className="player-overline">Classifica finale</p><h2 id="leaderboard-title" className="mt-3 text-3xl font-semibold text-primary">Il tavolo vincitore</h2>{tableScoringResults.map((result) => <p key={result.tableNumber} className="mt-3 text-text">Tavolo {result.tableNumber}: <strong>{result.score ?? '—'} punti</strong> · posizione {result.rank ?? '—'}{result.rank === 1 ? ' · vincitore' : ''}</p>)}</section>}</> : <section className="player-waiting-moment" aria-labelledby="waiting-title"><p className="player-overline">Rivelazione</p><h2 id="waiting-title" className="text-3xl font-semibold text-primary">La rivelazione è in preparazione</h2><p className="mt-4 leading-7 text-text">{revealError ?? 'Attendi il risultato autorevole della partita.'}</p></section>
    if (state.narrative_phase === 'deliberation') return <section className="player-waiting-moment" aria-labelledby="waiting-title"><span className="player-passive-pulse" aria-hidden="true"><LineIcon type="conversation" weight="duotone" size={32} /></span><p className="player-overline">Momento del tavolo</p><h2 id="waiting-title" className="text-3xl font-semibold text-primary">Adesso guardatevi negli occhi.</h2><span className="sr-only">Segui la Regia</span><p className="mt-4 leading-7 text-text">Confrontate ciò che sapete. La Regia vi avviserà quando cambia qualcosa.</p></section>
    if (state.narrative_phase === 'briefing') return <section className="player-primary-moment" aria-labelledby="briefing-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">{state.scenario_title}</p><h2 id="briefing-title" className="mt-3 text-3xl font-semibold text-primary">{state.briefing_title}</h2><p className="mt-4 whitespace-pre-wrap leading-7 text-text">{state.briefing_body}</p></section>
    if (state.narrative_phase === 'discovery') return <section className="player-primary-moment" aria-labelledby="discovery-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">{state.scenario_title}</p><h2 id="discovery-title" className="mt-3 text-3xl font-semibold text-primary">{state.discovery_title}</h2><p className="mt-4 whitespace-pre-wrap leading-7 text-text">{state.discovery_body}</p><PlayerTableFragment state={state} /></section>
    if (state.narrative_phase === 'comparison') return <section aria-labelledby="comparison-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">{state.scenario_title}</p><h2 id="comparison-title" className="mt-3 text-3xl font-semibold text-primary">{state.comparison_title}</h2><p className="mt-6 whitespace-pre-wrap leading-7 text-text">{state.comparison_body}</p><section className="mt-8 border-t border-border pt-5" aria-labelledby="comparison-route-title"><p className="player-overline">Tavolo obiettivo</p><h3 id="comparison-route-title" className="mt-2 text-2xl font-semibold text-primary">Tavolo {state.comparison_target_table_number}</h3><p className="mt-3 text-text">{state.comparison_instruction}</p></section><PlayerTableFragment state={state} /></section>
    if (state.narrative_phase === 'pressure') return <section className="player-pressure-screen" aria-labelledby="pressure-title">
      <article className="player-narrative-card">
        <span className="player-narrative-mark" aria-hidden="true" />
        <p className="player-narrative-scenario">{state.scenario_title}</p>
        <h2 id="pressure-title">{state.pressure_title}</h2>
        <p className="player-narrative-copy whitespace-pre-wrap">{state.pressure_body}</p>
      </article>
      <section className="player-pressure-route" aria-labelledby="pressure-route-title">
        <p className="player-pressure-route-label">Tavolo sotto pressione</p>
        <h3 id="pressure-route-title">Tavolo {state.pressure_target_table_number}</h3>
        {state.pressure_route_title && <p className="player-pressure-route-name">{state.pressure_route_title}</p>}
        <p className="player-pressure-route-copy whitespace-pre-wrap">{state.pressure_instruction}</p>
      </section>
    </section>
    if (state.narrative_phase === 'lobby' || !state.role) return roleOffer ? <PlayerRoleOfferDialog offer={roleOffer} serverOffsetMs={roleOfferOffset} pending={roleOfferPending} error={roleOfferError} onDecision={(decision) => void handleRoleOfferDecision(decision)} /> : <section className="player-lobby-moment" aria-labelledby="lobby-title"><p className="player-overline">La serata comincia qui</p><h2 id="lobby-title" className="mt-3 text-3xl font-semibold">Sei dentro.</h2><p className="mt-4 text-muted">In attesa dell’inizio.</p></section>
    return <section className="role-reveal-panel" aria-labelledby="role-reveal-title"><p className="player-overline">Il tuo ruolo è…</p><div className="role-reveal-emblem" aria-hidden="true"><LineIcon type="role" weight="duotone" size={38} /></div><h2 id="role-reveal-title" className="role-reveal-name mt-3 text-4xl font-semibold text-primary">{state.role === 'liar' ? 'Bugiardo' : state.role === 'accomplice' ? 'Complice' : 'Investigatore'}</h2>{rolePartner && <p className="mt-4">Il tuo partner è <strong>{rolePartner}</strong>.</p>}{state.role_acknowledged ? <p className="mt-6 text-success">Ruolo confermato. Attendi la Regia.</p> : <><button className="action mt-6" type="button" disabled={ackPending} onClick={() => void handleAcknowledge()}>{ackPending ? 'Conferma in corso…' : 'Ho capito il mio ruolo'}</button>{ackError && <p role="alert" className="mt-3 text-danger">{ackError}</p>}</>}</section>
  }

  const mission = missions[0]
  const showEvidenceHistory = !feedbackOpen && !['final_vote', 'reveal'].includes(state?.narrative_phase ?? '') && state?.lifecycle !== 'completed'
  const missionPanel = !newEvidence && !theoryAvailable && state && state.narrative_phase !== 'final_vote' && state.narrative_phase !== 'reveal' && state.lifecycle !== 'completed' && mission
    ? <section className="player-mission" aria-labelledby="mission-title">
        <p className="player-overline">{mission ? getSimplifiedMissionLabel(mission.type) : 'Prossimo input'}</p>
        <div><h2 id="mission-title" className="text-2xl font-semibold text-primary">{getPlayerMissionInstruction(mission)}</h2>{mission.target && <p className="mt-3 text-muted">Obiettivo: {mission.target.displayName}</p>}{mission.acknowledgedAt ? <p className="mt-4 text-sm text-success">Input ricevuto</p> : <button className="action mt-4" type="button" disabled={missionAckPending} onClick={() => void handleMissionAcknowledge(mission)}>{missionAckPending ? 'Conferma in corso…' : 'HO CAPITO'}</button>}</div>
        {missionError && <p className="mt-3 text-sm text-muted" role="status">Input non disponibile in questo momento.</p>}
      </section>
    : null

  return <PageShell eyebrow="Player session" title={title}>
    {state ? <PlayerAppShell phase={title} identity={state.nickname} avatarPath={currentPlayerAvatarPath} secondaryMeta={`Tavolo ${state.table_number} · Posto ${state.seat_number}`} phaseMood={phasePresentationValue.mood} progress={state.narrative_phase === 'reveal' ? 'Scopri' : state.narrative_phase === 'final_vote' ? 'Decidi' : 'Ascolta'} progressPercent={state.narrative_phase === 'reveal' || state.lifecycle === 'completed' ? 100 : state.narrative_phase === 'final_vote' ? 82 : 48} secondary={showEvidenceHistory ? <PlayerEvidencePanel gameId={state.game_id} gameCode={gameCode} hidden={Boolean(newEvidence)} onNewEvidence={setNewEvidence} /> : undefined} footer={newEvidence ? <button className="action player-primary-action" type="button" onClick={() => setNewEvidence(null)}>Ho letto</button> : (state.narrative_phase === 'reveal' || state.lifecycle === 'completed') && !feedbackOpen && !feedback ? <button className="action player-primary-action" type="button" onClick={() => setFeedbackOpen(true)}>Lascia feedback</button> : undefined} className={`player-session player-shell ${state.narrative_phase === 'lobby' || !state.role ? 'player-lobby' : ''}`}>
      <div className="player-stage">{renderContent()}{missionPanel}</div>
    </PlayerAppShell> : <div className="max-w-md"><p className="text-muted">{message}</p><Link className="action action-secondary form-action mt-6 w-fit" to={`/play/${gameCode}`}>Torna al join</Link></div>}
  </PageShell>
}
