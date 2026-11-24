import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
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
import PlayerRoleCard from './PlayerRoleCard'
import { ActCurtain, Doorway, RevealGate, TalkCover } from './PlayerMoments'
import { getGameAct, getGameActProgress } from '../../domain/game/game.acts'
import { buzz } from '../../lib/haptics'

function PlayerTableFragment({ state }: { state: PlayerGameState }) {
  const visiblePhases = new Set(['discovery', 'comparison', 'pressure', 'deliberation', 'final_vote', 'reveal'])
  if (!visiblePhases.has(state.narrative_phase) || !state.clue_title || !state.clue_body) return null
  return <section className="player-fragment" aria-labelledby="player-table-fragment-title">
    <p className="player-overline">Frammento del tavolo</p>
    <h2 id="player-table-fragment-title">{state.clue_title}</h2>
    <p className="player-copy">{state.clue_body}</p>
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
  const [finalVoteLoading, setFinalVoteLoading] = useState(true)
  const [finalVoteSubmitting, setFinalVoteSubmitting] = useState(false)
  const [finalVoteError, setFinalVoteError] = useState<string | null>(null)
  const [selectedFinalVoteConfidence, setSelectedFinalVoteConfidence] = useState<PlayerFinalVote['confidence']>(null)
  const [finalScoringOptions, setFinalScoringOptions] = useState<PlayerFinalScoringOptions | null>(null)
  const [finalScoringAnswer, setFinalScoringAnswer] = useState<PlayerFinalScoringAnswer | null>(null)
  const [selectedScoringLiarId, setSelectedScoringLiarId] = useState<string | null>(null)
  const [selectedScoringCentralLieId, setSelectedScoringCentralLieId] = useState<string | null>(null)
  const [selectedScoringEvidenceIds, setSelectedScoringEvidenceIds] = useState<string[]>([])
  const [selectedScoringConfidence, setSelectedScoringConfidence] = useState<PlayerFinalScoringAnswer['confidence']>(null)
  const [finalScoringLoading, setFinalScoringLoading] = useState(true)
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
  const [roleSeen, setRoleSeen] = useState(false)
  const [roleOpen, setRoleOpen] = useState(false)
  const [revealOpen, setRevealOpen] = useState(false)
  const [coveredPhase, setCoveredPhase] = useState<string | null>(null)

  const showNewEvidence = useCallback((evidence: NonNullable<typeof newEvidence>) => { buzz([40, 60, 40]); setNewEvidence(evidence) }, [])

  // Unsent choices survive background refetches; the server snapshot only seeds untouched fields.
  const finalVoteDirty = useRef(false)
  const finalScoringDirty = useRef(false)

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
    setRolePartner(null)
    setNewEvidence(null)
    setRoleSeen(false)
    setRoleOpen(false)
    setCoveredPhase(null)
    setRevealOpen(false)
    finalVoteDirty.current = false
    finalScoringDirty.current = false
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

  const narrativePhase = state?.narrative_phase
  useEffect(() => {
    if (state?.narrative_phase !== 'lobby') return
    refetchRoleOffer()
    const poll = window.setInterval(refetchRoleOffer, 2000)
    return () => window.clearInterval(poll)
  }, [refetchRoleOffer, state?.narrative_phase])
  useEffect(() => {
    if (!gameCode || !narrativePhase || narrativePhase === 'lobby') return
    void getMyRolePartner(gameCode).then((result) => { if (result.ok) setRolePartner(result.value) })
  }, [gameCode, narrativePhase])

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
    if (!finalVoteDirty.current) setFinalVoteError(null)
    void Promise.all([loadMyFinalVoteCandidates(gameCode), loadMyFinalVote(gameCode)]).then(([candidatesResult, voteResult]) => {
      if (!candidatesResult.ok) { setFinalVoteError(candidatesResult.error.userMessage); setFinalVoteLoading(false); return }
      if (!voteResult.ok) { setFinalVoteError(voteResult.error.userMessage); setFinalVoteLoading(false); return }
      setFinalVoteCandidates(candidatesResult.value)
      setFinalVote(voteResult.value)
      if (!finalVoteDirty.current) {
        setSelectedFinalVoteTarget(voteResult.value?.target_player_id ?? null)
        setSelectedFinalVoteConfidence(voteResult.value?.confidence ?? null)
      }
      setFinalVoteLoading(false)
    })
  }, [gameCode, state?.narrative_phase])

  const refetchFinalScoring = useCallback(() => {
    if (!gameCode || state?.narrative_phase !== 'final_vote') return
    if (!finalScoringDirty.current) setFinalScoringError(null)
    void Promise.all([loadMyFinalScoringOptions(gameCode), loadMyFinalScoringAnswer(gameCode)]).then(([optionsResult, answerResult]) => {
      if (!optionsResult.ok) { setFinalScoringError(optionsResult.error.userMessage); setFinalScoringLoading(false); return }
      if (!answerResult.ok) { setFinalScoringError(answerResult.error.userMessage); setFinalScoringLoading(false); return }
      setFinalScoringOptions(optionsResult.value)
      setFinalScoringAnswer(answerResult.value)
      if (answerResult.value) finalScoringDirty.current = false
      if (!finalScoringDirty.current) {
        setSelectedScoringLiarId(answerResult.value?.votedLiarPlayerId ?? null)
        setSelectedScoringCentralLieId(answerResult.value?.centralLieId ?? null)
        setSelectedScoringEvidenceIds([...(answerResult.value?.evidenceIds ?? [])])
        setSelectedScoringConfidence(answerResult.value?.confidence ?? null)
      }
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
      void loadMyTableScoringResults(gameCode).then((scoringResult) => { if (scoringResult.ok) setTableScoringResults(scoringResult.value.filter((row) => row.score !== null)) }).catch(() => undefined)
    })
  }, [gameCode, state?.lifecycle, state?.narrative_phase])

  const hasState = state !== null
  const refetchTableTheory = useCallback(() => {
    if (!gameCode || !hasState) return
    void Promise.all([loadMyTableTheory(gameCode), loadMyTableTheoryCandidates(gameCode)]).then(([theory, candidates]) => {
      if (theory.ok) setTableTheoryEntries(theory.value)
      if (candidates.ok) setTableTheoryCandidates(candidates.value)
      if (!theory.ok) setTableTheoryError(theory.error.userMessage)
    })
  }, [gameCode, hasState])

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
      setTableTheoryEntries((current) => [...current.filter((entry) => entry.id !== result.value.id), { ...result.value, tableNumber: state?.table_number ?? 0, suspectedPlayerName: tableTheoryCandidates.find((candidate) => candidate.playerId === result.value.suspectedPlayerId)?.displayName ?? '' }])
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
      finalVoteDirty.current = false
      setFinalVote(result.value)
      setSelectedFinalVoteConfidence(result.value.confidence)
      buzz(80)
    }
    else setFinalVoteError(result.error.userMessage)
    setFinalVoteSubmitting(false)
  }

  // The reconstruction starts from the name just voted; the Player can still change it.
  const votedLiarId = finalScoringOptions?.liarChoices.some((choice) => choice.id === finalVote?.target_player_id) ? finalVote!.target_player_id : null
  const scoringLiarId = selectedScoringLiarId ?? (finalScoringAnswer ? null : votedLiarId)

  async function handleFinalScoringSubmit() {
    if (!gameCode || !scoringLiarId || !selectedScoringCentralLieId || !selectedScoringConfidence || finalScoringSubmitting || finalScoringAnswer) return
    setFinalScoringSubmitting(true)
    setFinalScoringError(null)
    const result = await submitMyFinalScoringAnswer(gameCode, scoringLiarId, selectedScoringCentralLieId, selectedScoringEvidenceIds, selectedScoringConfidence)
    if (!result.ok) setFinalScoringError(result.error.userMessage)
    else {
      finalScoringDirty.current = false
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

  // One channel per game: the latest refetch is read through a ref instead of resubscribing.
  const refetchRef = useRef(refetch)
  useLayoutEffect(() => { refetchRef.current = refetch }, [refetch])
  const gameId = state?.game_id
  useLayoutEffect(() => {
    if (!gameId) return undefined
    return subscribeToPlayerGameState(gameId, () => refetchRef.current())
  }, [gameId])

  // The final-vote snapshot is an external authoritative source; sync it when the phase enters/re-enters final_vote.
  useEffect(() => { refetchFinalVote() }, [refetchFinalVote])
  useEffect(() => { refetchFinalScoring() }, [refetchFinalScoring])
  // Reveal is a server projection and becomes available only after the final phase boundary.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refetchReveal() }, [refetchReveal])
  // Table Theory is a session checkpoint, not a separate final-theory screen.
  useEffect(() => { refetchTableTheory(); refetchFeedback() }, [narrativePhase, refetchFeedback, refetchTableTheory])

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
  const phase = state?.narrative_phase ?? 'lobby'
  const act = getGameAct(phase)
  const phasePresentation = {
    lobby: { mood: 'phase-lobby' }, role_reveal: { mood: 'phase-role' }, briefing: { mood: 'phase-discovery' }, discovery: { mood: 'phase-discovery' }, comparison: { mood: 'phase-comparison' }, pressure: { mood: 'phase-pressure' }, deliberation: { mood: 'phase-deliberation' }, final_vote: { mood: 'phase-vote' }, reveal: { mood: 'phase-reveal' },
  } as const
  const phasePresentationValue = phasePresentation[state?.narrative_phase as keyof typeof phasePresentation] ?? phasePresentation.lobby

  const theoryPanel = theoryAvailable && tableTheoryCheckpoint && !newEvidence ? <PlayerTableTheoryPanel checkpoint={tableTheoryCheckpoint} entries={tableTheoryEntries} candidates={tableTheoryCandidatesWithAvatars} selectedPlayerId={tableTheoryPlayer} confidence={tableTheoryConfidence} reason={tableTheoryReason} submitting={tableTheorySubmitting} error={tableTheoryError} onPlayer={setTableTheoryPlayer} onConfidence={setTableTheoryConfidence} onReason={setTableTheoryReason} onSubmit={() => void handleTableTheorySubmit()} /> : null

  function renderContent() {
    if (!state) return null
    if (newEvidence) return <section className="player-evidence-moment" aria-labelledby="new-evidence-title"><h2 id="new-evidence-title">{newEvidence.presentationKind === 'PROMPT' ? 'Parlatene insieme.' : 'Leggete attentamente.'}</h2><article className="player-evidence-card player-evidence-card-current"><div className="player-evidence-card-heading"><LineIcon type="evidence" weight="duotone" /><span>{newEvidence.presentationKind === 'PROMPT' ? 'Spunto di confronto' : newEvidence.presentationKind === 'DOUBT' ? 'Dubbio' : 'Indizio'}</span></div><p className="player-evidence-text">{newEvidence.text}</p><small>Parlatene con il vostro tavolo.</small></article></section>
    if (state.narrative_phase === 'final_vote') return <><PlayerFinalVotePanel candidates={finalVoteCandidatesWithAvatars} selectedTargetId={selectedFinalVoteTarget} confidence={selectedFinalVoteConfidence} submittedVote={finalVote} loading={finalVoteLoading} submitting={finalVoteSubmitting} error={finalVoteError} onSelect={(id) => { finalVoteDirty.current = true; setSelectedFinalVoteTarget(id) }} onConfidence={(value) => { finalVoteDirty.current = true; setSelectedFinalVoteConfidence(value) }} onSubmit={() => void handleFinalVoteSubmit()} />{finalVote && <PlayerFinalScoringPanel options={finalScoringOptions} answer={finalScoringAnswer} selectedLiarId={scoringLiarId} selectedCentralLieId={selectedScoringCentralLieId} selectedEvidenceIds={selectedScoringEvidenceIds} confidence={selectedScoringConfidence} loading={finalScoringLoading} submitting={finalScoringSubmitting} error={finalScoringError} onLiar={(id) => { finalScoringDirty.current = true; setSelectedScoringLiarId(id) }} onCentralLie={(id) => { finalScoringDirty.current = true; setSelectedScoringCentralLieId(id) }} onEvidence={(id) => { finalScoringDirty.current = true; setSelectedScoringEvidenceIds((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < 2 ? [...current, id] : current) }} onConfidence={(value) => { finalScoringDirty.current = true; setSelectedScoringConfidence(value) }} onSubmit={() => void handleFinalScoringSubmit()} />}</>
    if (state.narrative_phase === 'reveal' || state.lifecycle === 'completed') {
      const tiedWinners = tableScoringResults.filter((result) => result.rank === 1).length > 1
      return feedbackOpen ? <PlayerFeedbackPanel key={feedback?.updatedAt ?? 'new'} existing={feedback} submitting={feedbackSubmitting} error={feedbackError} onSubmit={(input) => void handleFeedbackSubmit(input)} /> : reveal ? <RevealGate open={revealOpen} onOpen={() => setRevealOpen(true)}><PlayerRevealPanel reveal={reveal} aggregates={revealAggregates} keyEvidence={revealKeyEvidence} liarAvatarPath={avatarPathFor(reveal.liar_player_id)} />{tableScoringResults.length > 0 && <section className="player-leaderboard" aria-labelledby="leaderboard-title"><div className="player-leaderboard-heading"><div><h2 id="leaderboard-title" className="player-leaderboard-title mt-3 text-3xl font-semibold text-primary">{tiedWinners ? 'Tavoli vincitori' : 'Il tavolo vincitore'}</h2><p className="player-leaderboard-summary">{tiedWinners ? 'Parità: i tavoli condividono la stessa posizione.' : 'Ha ricostruito la verità meglio di tutti.'}</p></div></div><ol className="player-leaderboard-list">{tableScoringResults.map((result) => <li key={result.tableNumber} className={result.rank === 1 ? 'is-winner' : ''}><span className="player-leaderboard-table">Tavolo {result.tableNumber}</span><strong>{result.score ?? '—'} punti</strong><span className="player-leaderboard-rank">Posizione {result.rank ?? '—'}{tableScoringResults.filter((other) => other.rank !== null && other.rank === result.rank).length > 1 ? ', Parità' : result.rank === 1 ? ', Vincitore' : ''}</span></li>)}</ol></section>}</RevealGate> : <section className="player-waiting-moment" aria-labelledby="waiting-title"><h2 id="waiting-title">La rivelazione è in preparazione</h2><p className="player-copy">{revealError ?? 'Attendi il risultato ufficiale della partita.'}</p></section>
    }
    if (state.narrative_phase === 'deliberation') return <section className="player-waiting-moment" aria-labelledby="waiting-title"><h2 id="waiting-title">Adesso guardatevi negli occhi.</h2><span className="sr-only">Segui la Regia</span><p className="player-copy">Confrontate ciò che sapete. La Regia vi avviserà quando cambia qualcosa.</p></section>
    if (state.narrative_phase === 'briefing') return <section className="player-primary-moment" aria-labelledby="briefing-title"><h2 id="briefing-title">{state.briefing_title}</h2><p className="player-copy">{state.briefing_body}</p></section>
    if (state.narrative_phase === 'discovery') return <section className="player-primary-moment" aria-labelledby="discovery-title"><h2 id="discovery-title">{state.discovery_title}</h2><p className="player-copy">{state.discovery_body}</p><PlayerTableFragment state={state} /></section>
    if (state.narrative_phase === 'comparison') return <section className="player-primary-moment" aria-labelledby="comparison-title"><h2 id="comparison-title">{state.comparison_title}</h2><p className="player-copy">{state.comparison_body}</p><section className="player-pressure-route" aria-labelledby="comparison-route-title"><p className="player-overline">Tavolo obiettivo</p><h3 id="comparison-route-title">Tavolo {state.comparison_target_table_number}</h3><p className="mt-3 text-text">{state.comparison_instruction}</p></section><PlayerTableFragment state={state} /></section>
    if (state.narrative_phase === 'pressure') return <section className="player-pressure-screen" aria-labelledby="pressure-title">
      <article className="player-narrative-card">
        
        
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
    if (state.narrative_phase === 'lobby' || !state.role) return roleOffer ? <PlayerRoleOfferDialog offer={roleOffer} serverOffsetMs={roleOfferOffset} pending={roleOfferPending} error={roleOfferError} onDecision={(decision) => void handleRoleOfferDecision(decision)} /> : <section className="player-lobby-moment" aria-labelledby="lobby-title"><Doorway /><h2 id="lobby-title">Sei dentro.</h2><p>In attesa dell’inizio.</p><ol className="player-rules"><li>Leggi quello che appare qui.</li><li>Chiudi il telefono.</li><li>Parla con chi hai davanti.</li></ol></section>
    return <section className="role-reveal-panel" aria-label="Il tuo ruolo privato"><PlayerRoleCard role={state.role} partner={rolePartner} onSeen={() => setRoleSeen(true)} />{state.role_acknowledged ? <p className="text-success" role="status">Ruolo confermato. Attendi la Regia.</p> : <><button className="action" type="button" disabled={ackPending || !roleSeen} onClick={() => void handleAcknowledge()}>{ackPending ? 'Conferma in corso…' : 'Ho capito il mio ruolo'}</button>{!roleSeen && <p className="player-hint">Prima guarda la carta.</p>}{ackError && <p role="alert" className="text-danger">{ackError}</p>}</>}</section>
  }

  const mission = missions[0]
  const showEvidenceHistory = !feedbackOpen && !['lobby', 'role_reveal', 'final_vote', 'reveal'].includes(state?.narrative_phase ?? '') && state?.lifecycle !== 'completed'
  const missionPanel = !newEvidence && state && state.narrative_phase !== 'final_vote' && state.narrative_phase !== 'reveal' && state.lifecycle !== 'completed' && mission
    ? <section className="player-mission" aria-labelledby="mission-title">
        <p className="player-overline">{mission ? getSimplifiedMissionLabel(mission.type) : 'Prossimo input'}</p>
        <div><h2 id="mission-title">{getPlayerMissionInstruction(mission)}</h2>{mission.target && <p className="mt-3 text-muted">Obiettivo: {mission.target.displayName}</p>}{mission.acknowledgedAt ? <p className="mt-4 text-sm text-success">Input ricevuto</p> : <button className="action mt-4" type="button" disabled={missionAckPending} onClick={() => void handleMissionAcknowledge(mission)}>{missionAckPending ? 'Conferma in corso…' : 'Ho capito'}</button>}</div>
        {missionError && <p className="mt-3 text-sm text-muted" role="status">Input non disponibile in questo momento.</p>}
      </section>
    : null

  const inRoom = Boolean(state?.role && ['briefing', 'discovery', 'comparison', 'pressure', 'deliberation'].includes(phase) && state.lifecycle !== 'completed')
  const finished = phase === 'reveal' || state?.lifecycle === 'completed'
  const footer = newEvidence ? <button className="action player-primary-action" type="button" onClick={() => setNewEvidence(null)}>Ho letto</button>
    : feedbackOpen ? <button className="action action-secondary player-primary-action" type="button" onClick={() => setFeedbackOpen(false)}>Torna alla verità</button>
    : finished && revealOpen && !feedback && reveal ? <button className="action action-secondary player-primary-action" type="button" onClick={() => setFeedbackOpen(true)}>Lascia feedback</button>
    : inRoom ? <div className="player-footer-row"><button className="action action-secondary" type="button" aria-expanded={roleOpen} onClick={() => setRoleOpen((value) => !value)}>Il mio ruolo</button><button className="action" type="button" onClick={() => { setRoleOpen(false); setCoveredPhase(phase) }}>Chiudi e parla</button></div>
    : undefined

  if (!state) return <PageShell title="Un momento">
    <p className="text-muted" role="status">{message}</p><Link className="action action-secondary" to={`/play/${gameCode}`}>Torna al join</Link>
  </PageShell>

  return <main className="player-page">
    <h1 className="sr-only">La tua partita: {act.name}</h1>
    <PlayerAppShell phase={title} identity={state.nickname} avatarPath={currentPlayerAvatarPath} secondaryMeta={`Tavolo ${state.table_number}, posto ${state.seat_number}`} phaseMood={phasePresentationValue.mood} progressPercent={state.lifecycle === 'completed' ? 100 : getGameActProgress(phase)} secondary={showEvidenceHistory ? <PlayerEvidencePanel gameId={state.game_id} gameCode={gameCode} hidden={Boolean(newEvidence)} onNewEvidence={showNewEvidence} /> : undefined} footer={footer} className={`player-session ${phase === 'lobby' || !state.role ? 'player-lobby' : ''}`}>
      <div className="player-stage" key={phase}>
        {state.lifecycle === 'paused' && <p className="player-paused" role="status">Pausa. La Regia riprenderà tra poco.</p>}
        {roleOpen && inRoom && state.role ? <section aria-label="Il mio ruolo"><PlayerRoleCard role={state.role} partner={rolePartner} /></section> : <>{renderContent()}{missionPanel}{theoryPanel}</>}
      </div>
    </PlayerAppShell>
    {coveredPhase === phase && inRoom && !newEvidence && <TalkCover table={state.table_number} onOpen={() => setCoveredPhase(null)} />}
    <ActCurtain phase={phase} />
  </main>
}
