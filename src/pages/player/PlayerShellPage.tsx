import { coalesceWakeups } from '../../lib/realtime/coalesce'
import { textShape } from '../../lib/text-fit'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
import PlayerRevealPanel from './PlayerRevealPanel'
import { loadMyFinalReveal, loadMySimplifiedRevealAggregates, loadMySimplifiedRevealKeyEvidence, type PlayerFinalReveal, type PlayerRevealAggregates, type PlayerRevealKeyEvidence } from '../../domain/player/player.reveal'
import { getSimplifiedMissionLabel } from '../../domain/player/player.simplified-mission'
import { loadMyTableTheory, loadMyTableTheoryCandidates, loadMyTableTheoryOptions, submitMyTableTheory, type TableTheoryCandidate, type TableTheoryConfidence, type TableTheoryEntry, type TableTheoryOptions } from '../../domain/player/player.table-theory'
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
import { ActHeader } from '../../components/show/ActHeader'
import { Countdown } from '../../components/show/Countdown'
import { NoseLine } from '../../components/show/NoseLine'
import { PulseBar } from '../../components/show/PulseBar'
import { useActCountdown } from '../../domain/game/act-countdown'
import { loadMyGamePulse, type GamePulse } from '../../domain/game/game.pulse'
import type { NarrativePhase } from '../../domain/game/game.types'
import type { NarratorEvent } from '../../domain/narrator/narrator.lines'
import { pickNarratorLine } from '../../domain/narrator/narrator.pick'

const ACT_PHASES = new Set(['discovery', 'comparison', 'pressure', 'deliberation'])

/** Same line for the same game and phase on every phone and reload: a stable pseudo-random pick. */
function stableNarratorText(event: NarratorEvent, phase: NarrativePhase, seed: string): string | null {
  let hash = 0
  for (const char of `${seed}:${phase}`) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return pickNarratorLine(event, { phase }, new Set(), () => (hash % 1000) / 1000)?.text ?? null
}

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
  const [tableTheoryOptions, setTableTheoryOptions] = useState<TableTheoryOptions | null>(null)
  const [tableTheoryCentralLie, setTableTheoryCentralLie] = useState<string | null>(null)
  const [tableTheoryEvidence, setTableTheoryEvidence] = useState<string[]>([])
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
  const [pulse, setPulse] = useState<GamePulse | null>(null)

  const showNewEvidence = useCallback((evidence: NonNullable<typeof newEvidence>) => { buzz([40, 60, 40]); setNewEvidence(evidence) }, [])

  // Unsent choices survive background refetches; the server snapshot only seeds untouched fields.
  const finalVoteDirty = useRef(false)
  // The individual scoring answer mirrors the final vote (suspect + confidence); this guards one catch-up sync per vote.
  const finalScoringSync = useRef<string | null>(null)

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
    setFinalScoringError(null)
    setReveal(null)
    setRevealError(null)
    setRevealAggregates(null)
    setRevealKeyEvidence([])
    setTableScoringResults([])
    setTableTheoryEntries([])
    setTableTheoryCandidates([])
    setTableTheoryOptions(null)
    setTableTheoryCentralLie(null)
    setTableTheoryEvidence([])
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
    finalScoringSync.current = null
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
    void Promise.all([loadMyFinalScoringOptions(gameCode), loadMyFinalScoringAnswer(gameCode)]).then(([optionsResult, answerResult]) => {
      if (!optionsResult.ok) { setFinalScoringError(optionsResult.error.userMessage); return }
      if (!answerResult.ok) { setFinalScoringError(answerResult.error.userMessage); return }
      setFinalScoringOptions(optionsResult.value)
      setFinalScoringAnswer(answerResult.value)
    })
  }, [gameCode, state?.narrative_phase])

  const refetchReveal = useCallback(() => {
    if (!gameCode || (state?.narrative_phase !== 'reveal' && state?.lifecycle !== 'completed')) return
    setRevealError(null)
    // The reveal comes first: until the Regia gives the go there is nothing else to fetch.
    void loadMyFinalReveal(gameCode).then((result) => {
      if (!result.ok) { setRevealError(result.error.userMessage); return }
      setReveal(result.value)
      if (!result.value) return
      void Promise.all([loadMySimplifiedRevealAggregates(gameCode), loadMySimplifiedRevealKeyEvidence(gameCode)]).then(([aggregateResult, keyEvidenceResult]) => {
        if (aggregateResult.ok) setRevealAggregates(aggregateResult.value)
        if (keyEvidenceResult.ok) setRevealKeyEvidence(keyEvidenceResult.value)
      })
      void loadMyTableScoringResults(gameCode).then((scoringResult) => { if (scoringResult.ok) setTableScoringResults(scoringResult.value.filter((row) => row.score !== null)) }).catch(() => undefined)
    })
  }, [gameCode, state?.lifecycle, state?.narrative_phase])

  const hasState = state !== null
  const refetchTableTheory = useCallback(() => {
    if (!gameCode || !hasState) return
    void Promise.all([loadMyTableTheory(gameCode), loadMyTableTheoryCandidates(gameCode), loadMyTableTheoryOptions(gameCode)]).then(([theory, candidates, options]) => {
      if (theory.ok) setTableTheoryEntries(theory.value)
      if (candidates.ok) setTableTheoryCandidates(candidates.value)
      if (options.ok) setTableTheoryOptions(options.value)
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
    if (tableTheoryCheckpoint === 'CHECKPOINT_2' && !tableTheoryCentralLie) return
    setTableTheorySubmitting(true)
    setTableTheoryError(null)
    const result = await submitMyTableTheory(gameCode, { checkpoint: tableTheoryCheckpoint, suspectedPlayerId: tableTheoryPlayer, confidence: tableTheoryConfidence, reason: tableTheoryReason, centralLieId: tableTheoryCentralLie, evidenceIds: tableTheoryEvidence })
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

  const scoringRequired = finalScoringOptions?.required === true && !finalScoringOptions.locked
  const scoringInSync = !scoringRequired || (finalScoringAnswer?.votedLiarPlayerId === finalVote?.target_player_id && finalScoringAnswer?.confidence === finalVote?.confidence)

  // Table competition V1: the scored individual answer is the final vote itself (suspect + confidence).
  const syncFinalScoring = useCallback(async (targetPlayerId: string, confidence: NonNullable<PlayerFinalVote['confidence']>) => {
    if (!gameCode) return
    finalScoringSync.current = `${targetPlayerId}:${confidence}`
    setFinalScoringError(null)
    const result = await submitMyFinalScoringAnswer(gameCode, targetPlayerId, null, [], confidence)
    if (!result.ok) { setFinalScoringError(result.error.userMessage); return }
    const answer = await loadMyFinalScoringAnswer(gameCode)
    if (answer.ok) setFinalScoringAnswer(answer.value)
  }, [gameCode])

  useEffect(() => {
    if (!finalVote?.confidence || scoringInSync || finalVoteSubmitting) return
    if (finalScoringSync.current === `${finalVote.target_player_id}:${finalVote.confidence}`) return
    void syncFinalScoring(finalVote.target_player_id, finalVote.confidence)
  }, [finalVote, finalVoteSubmitting, scoringInSync, syncFinalScoring])

  async function handleFinalVoteSubmit() {
    if (!gameCode || !selectedFinalVoteTarget || !selectedFinalVoteConfidence || finalVoteSubmitting) return
    if (finalVote && finalVote.target_player_id === selectedFinalVoteTarget && finalVote.confidence === selectedFinalVoteConfidence && scoringInSync) return
    setFinalVoteSubmitting(true)
    setFinalVoteError(null)
    const result = await submitMyFinalVote(gameCode, selectedFinalVoteTarget, selectedFinalVoteConfidence)
    if (result.ok) {
      finalVoteDirty.current = false
      setFinalVote(result.value)
      setSelectedFinalVoteConfidence(result.value.confidence)
      buzz(80)
      if (scoringRequired && result.value.confidence) await syncFinalScoring(result.value.target_player_id, result.value.confidence)
    }
    else setFinalVoteError(result.error.userMessage)
    setFinalVoteSubmitting(false)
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

  // Passive information only: no notification or vibration is tied to the pulse (spec §4).
  const refetchPulse = useCallback(() => {
    if (!gameCode || !hasState) return
    void loadMyGamePulse(gameCode).then((result) => { if (result.ok) setPulse(result.value) })
  }, [gameCode, hasState])

  const refetch = useCallback(() => {
    void getMyPlayerState(gameCode ?? '').then((result) => {
      applyAuthoritativeState(result)
    })
    refetchPulse()
    refetchMissions()
    refetchFinalVote()
    refetchFinalScoring()
    refetchReveal()
    refetchTableTheory()
    refetchFeedback()
  }, [applyAuthoritativeState, gameCode, refetchFeedback, refetchFinalScoring, refetchFinalVote, refetchMissions, refetchPulse, refetchReveal, refetchTableTheory])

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
    // Thirty phones wake on the same broadcast: collapse bursts and spread the trailing reload.
    const wake = coalesceWakeups(() => refetchRef.current(), 600, 400)
    const stop = subscribeToPlayerGameState(gameId, wake)
    return () => { wake.cancel(); stop() }
  }, [gameId])

  // The final-vote snapshot is an external authoritative source; sync it when the phase enters/re-enters final_vote.
  useEffect(() => { refetchFinalVote() }, [refetchFinalVote])
  useEffect(() => { refetchFinalScoring() }, [refetchFinalScoring])
  // Reveal is a server projection and becomes available only after the final phase boundary.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refetchReveal() }, [refetchReveal])
  // Table Theory is a session checkpoint, not a separate final-theory screen.
  useEffect(() => { refetchTableTheory(); refetchFeedback() }, [narrativePhase, refetchFeedback, refetchTableTheory])
  useEffect(() => { refetchPulse() }, [narrativePhase, refetchPulse])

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
  const clockInput = useMemo(() => pulse && pulse.phase === phase ? { phaseChangedAtMs: pulse.phaseChangedAtMs, serverOffsetMs: pulse.serverOffsetMs, minutes: getGameAct(pulse.phase).minutes } : null, [pulse, phase])
  const countdown = useActCountdown(clockInput)
  const narratorText = useMemo(() => stableNarratorText(phase === 'lobby' ? 'room_open' : 'act_start', phase as NarrativePhase, gameCode ?? ''), [gameCode, phase])
  const actHud = state && ACT_PHASES.has(phase) && !newEvidence && state.lifecycle !== 'completed'
    ? <section className="player-act-hud" aria-label="Atto in corso"><ActHeader phase={phase} />{countdown && <Countdown countdown={countdown} caption="al prossimo atto" size="md" />}{narratorText && <p className="player-voice">«{narratorText}»</p>}</section>
    : null
  const pulsePanel = actHud && pulse
    ? <section className="player-pulse" aria-label="Il polso della serata"><PulseBar label="Temperatura della sala" value={pulse.roomPulse} /><PulseBar label="Il tuo tavolo" value={pulse.tablePulse} /></section>
    : null
  const phasePresentation = {
    lobby: { mood: 'phase-lobby' }, role_reveal: { mood: 'phase-role' }, briefing: { mood: 'phase-discovery' }, discovery: { mood: 'phase-discovery' }, comparison: { mood: 'phase-comparison' }, pressure: { mood: 'phase-pressure' }, deliberation: { mood: 'phase-deliberation' }, final_vote: { mood: 'phase-vote' }, reveal: { mood: 'phase-reveal' },
  } as const
  const phasePresentationValue = phasePresentation[state?.narrative_phase as keyof typeof phasePresentation] ?? phasePresentation.lobby

  const theoryPanel = theoryAvailable && tableTheoryCheckpoint && !newEvidence ? <PlayerTableTheoryPanel checkpoint={tableTheoryCheckpoint} entries={tableTheoryEntries} candidates={tableTheoryCandidatesWithAvatars} selectedPlayerId={tableTheoryPlayer} confidence={tableTheoryConfidence} reason={tableTheoryReason} submitting={tableTheorySubmitting} error={tableTheoryError} onPlayer={setTableTheoryPlayer} onConfidence={setTableTheoryConfidence} onReason={setTableTheoryReason} options={tableTheoryOptions} selectedCentralLieId={tableTheoryCentralLie} selectedEvidenceIds={tableTheoryEvidence} onCentralLie={setTableTheoryCentralLie} onEvidence={(id) => setTableTheoryEvidence((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < 2 ? [...current, id] : current)} onSubmit={() => void handleTableTheorySubmit()} /> : null

  function renderContent() {
    if (!state) return null
    if (newEvidence) return <section className="player-evidence-moment" aria-labelledby="new-evidence-title"><h2 id="new-evidence-title">{newEvidence.presentationKind === 'PROMPT' ? 'Parlatene insieme.' : 'Leggete attentamente.'}</h2><article className="player-evidence-card player-evidence-card-current"><div className="player-evidence-card-heading"><LineIcon type="evidence" weight="duotone" /><span>{newEvidence.presentationKind === 'PROMPT' ? 'Spunto di confronto' : newEvidence.presentationKind === 'DOUBT' ? 'Dubbio' : 'Indizio'}</span></div><p className="player-evidence-text">{newEvidence.text}</p><small>Parlatene con il vostro tavolo.</small></article></section>
    if (state.narrative_phase === 'final_vote') return <><PlayerFinalVotePanel countdown={countdown} candidates={finalVoteCandidatesWithAvatars} selectedTargetId={selectedFinalVoteTarget} confidence={selectedFinalVoteConfidence} submittedVote={finalVote} loading={finalVoteLoading} submitting={finalVoteSubmitting} error={finalVoteError ?? finalScoringError} onSelect={(id) => { finalVoteDirty.current = true; setSelectedFinalVoteTarget(id) }} onConfidence={(value) => { finalVoteDirty.current = true; setSelectedFinalVoteConfidence(value) }} onSubmit={() => void handleFinalVoteSubmit()} /></>
    if (state.narrative_phase === 'reveal' || state.lifecycle === 'completed') {
      const tiedWinners = tableScoringResults.filter((result) => result.rank === 1).length > 1
      return feedbackOpen ? <PlayerFeedbackPanel key={feedback?.updatedAt ?? 'new'} existing={feedback} submitting={feedbackSubmitting} error={feedbackError} onSubmit={(input) => void handleFeedbackSubmit(input)} /> : reveal ? <RevealGate open={revealOpen} onOpen={() => setRevealOpen(true)}><PlayerRevealPanel reveal={reveal} aggregates={revealAggregates} keyEvidence={revealKeyEvidence} liarAvatarPath={avatarPathFor(reveal.liar_player_id)} />{tableScoringResults.length > 0 && <section className="player-leaderboard" aria-labelledby="leaderboard-title"><div className="player-leaderboard-heading"><div><h2 id="leaderboard-title" className="player-leaderboard-title mt-3 text-3xl font-semibold text-primary">{tiedWinners ? 'Tavoli vincitori' : 'Il tavolo vincitore'}</h2><p className="player-leaderboard-summary">{tiedWinners ? 'Parità: i tavoli condividono la stessa posizione.' : 'Ha ricostruito la verità meglio di tutti.'}</p></div></div><ol className="player-leaderboard-list">{tableScoringResults.map((result) => <li key={result.tableNumber} className={result.rank === 1 ? 'is-winner' : ''}><span className="player-leaderboard-table">Tavolo {result.tableNumber}</span><strong>{result.score ?? '—'} punti</strong><span className="player-leaderboard-rank">Posizione {result.rank ?? '—'}{tableScoringResults.filter((other) => other.rank !== null && other.rank === result.rank).length > 1 ? ', Parità' : result.rank === 1 ? ', Vincitore' : ''}</span></li>)}</ol></section>}</RevealGate> : <section className="player-waiting-moment" aria-labelledby="waiting-title"><h2 id="waiting-title">Qualcuno vi ha mentito per tutta la sera.</h2><p className="player-copy">{revealError ?? 'Aspettate il via della Regia: svelerete il Bugiardo tutti insieme.'}</p></section>
    }
    if (state.narrative_phase === 'deliberation') return <section className="player-waiting-moment" aria-labelledby="waiting-title"><h2 id="waiting-title">Adesso guardatevi negli occhi.</h2><span className="sr-only">Segui la Regia</span><p className="player-copy">Confrontate ciò che sapete. La Regia vi avviserà quando cambia qualcosa.</p></section>
    if (state.narrative_phase === 'briefing') return <section className="player-primary-moment" aria-labelledby="briefing-title"><h2 id="briefing-title">{state.briefing_title}</h2><p className="player-copy">{state.briefing_body}</p></section>
    if (state.narrative_phase === 'discovery') return <section className="player-primary-moment" aria-labelledby="discovery-title"><h2 id="discovery-title">{state.discovery_title}</h2><p className="player-copy">{state.discovery_body}</p><PlayerTableFragment state={state} /></section>
    if (state.narrative_phase === 'comparison') return <section className="player-primary-moment" aria-labelledby="comparison-title"><h2 id="comparison-title">{state.comparison_title}</h2><p className="player-copy">{state.comparison_body}</p>{state.comparison_target_table_number != null && <section className="player-pressure-route" aria-labelledby="comparison-route-title"><p className="player-overline">Tavolo obiettivo</p><h3 id="comparison-route-title">Tavolo {state.comparison_target_table_number}</h3>{state.comparison_instruction && <p className="mt-3 text-text">{state.comparison_instruction}</p>}</section>}<PlayerTableFragment state={state} /></section>
    if (state.narrative_phase === 'pressure') return <section className="player-pressure-screen" aria-labelledby="pressure-title">
      <article className="player-narrative-card">
        <h2 id="pressure-title">{state.pressure_title}</h2>
        <p className="player-narrative-copy whitespace-pre-wrap">{state.pressure_body}</p>
      </article>
      {state.pressure_target_table_number != null && <section className="player-pressure-route" aria-labelledby="pressure-route-title">
        <p className="player-pressure-route-label">Tavolo sotto pressione</p>
        <h3 id="pressure-route-title">Tavolo {state.pressure_target_table_number}</h3>
        {state.pressure_route_title && <p className="player-pressure-route-name">{state.pressure_route_title}</p>}
        {state.pressure_instruction && <p className="player-pressure-route-copy whitespace-pre-wrap">{state.pressure_instruction}</p>}
      </section>}
    </section>
    if (state.narrative_phase === 'lobby' || !state.role) return roleOffer ? <PlayerRoleOfferDialog offer={roleOffer} serverOffsetMs={roleOfferOffset} pending={roleOfferPending} error={roleOfferError} onDecision={(decision) => void handleRoleOfferDecision(decision)} /> : <section className="player-lobby-moment" aria-labelledby="lobby-title"><Doorway /><h2 id="lobby-title" style={textShape(`Sei dentro, ${state.nickname}.`)}>Sei dentro, {state.nickname}.</h2><p>Tavolo {state.table_number} · posto {state.seat_number}</p><NoseLine grow={0.46} />{pulse && <p className="player-arrivals"><strong>{pulse.arrivedCount}</strong> <span>in sala</span></p>}{narratorText && <p className="player-voice">«{narratorText}»</p>}<p className="player-waiting-status" role="status">In attesa dell’inizio.</p><ol className="player-rules"><li>Leggi quello che appare qui.</li><li>Chiudi il telefono.</li><li>Parla con chi hai davanti.</li></ol></section>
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
        {roleOpen && inRoom && state.role ? <section aria-label="Il mio ruolo"><PlayerRoleCard role={state.role} partner={rolePartner} /></section> : <>{actHud}{renderContent()}{missionPanel}{theoryPanel}{pulsePanel}</>}
      </div>
    </PlayerAppShell>
    {coveredPhase === phase && inRoom && !newEvidence && <TalkCover table={state.table_number} onOpen={() => setCoveredPhase(null)} />}
    <ActCurtain phase={phase} />
  </main>
}
