import type { BrainEvent, BrainEventStore } from './brain.events'
import { getCurrentSuspicion, setSuspicion, validateSuspicionSelection, type SuspicionConfidence, type SuspicionGraph } from './brain.suspicion'
import type { GamePhase } from './brain.types'

/** What a Player did on the phone that says "I suspect this person": a saved table theory or a final vote. */
export type PlayerSignal = Readonly<{
  signalId: string
  kind: 'TABLE_THEORY' | 'FINAL_VOTE'
  actorPlayerId: string
  targetPlayerId: string
  confidence: SuspicionConfidence | null
  narrativePhase: string
  occurredAt: string
}>

// The Brain only reasons about suspicion during investigation, doubt and the final theory.
const suspicionPhase: Record<string, GamePhase> = {
  discovery: 'INVESTIGATION', comparison: 'INVESTIGATION', pressure: 'DOUBT', deliberation: 'FINAL_THEORY', final_vote: 'FINAL_THEORY',
}

/**
 * Folds Player signals into the Brain's suspicion graph and event store, in time order.
 * Each signal becomes a first choice, a change of target or a change of confidence; a repeat adds nothing.
 * Persisted staff inputs are kept and come first.
 */
export function mergePlayerSignals(input: { events: BrainEventStore; suspicionGraph: SuspicionGraph; signals: readonly PlayerSignal[] }): { events: BrainEventStore; suspicionGraph: SuspicionGraph } {
  let graph = input.suspicionGraph
  const events: BrainEvent[] = [...input.events.events]
  let sequence = events.reduce((max, event) => Math.max(max, event.sequence), 0)
  const ordered = [...input.signals].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.signalId.localeCompare(b.signalId))
  for (const signal of ordered) {
    const phase = suspicionPhase[signal.narrativePhase]
    if (!phase) continue
    const confidence = signal.confidence ?? 'MEDIUM'
    const selection = { sourcePlayerId: signal.actorPlayerId, targetPlayerId: signal.targetPlayerId, phase, confidence }
    if (!validateSuspicionSelection(graph, selection).valid) continue
    const current = getCurrentSuspicion(graph, signal.actorPlayerId)
    const base = { id: `signal:${signal.signalId}`, sessionId: input.events.sessionId, phase, actorPlayerId: signal.actorPlayerId, targetPlayerId: signal.targetPlayerId }
    let event: BrainEvent | null = null
    if (!current) event = { ...base, sequence: sequence + 1, type: 'SUSPICION_SELECTED', payload: { confidence } }
    else if (current.targetPlayerId !== signal.targetPlayerId) event = { ...base, sequence: sequence + 1, type: 'SUSPICION_TARGET_CHANGED', payload: { previousTargetPlayerId: current.targetPlayerId, newTargetPlayerId: signal.targetPlayerId, confidence } }
    else if (current.confidence !== confidence) event = { ...base, sequence: sequence + 1, type: 'SUSPICION_CONFIDENCE_CHANGED', payload: { targetPlayerId: signal.targetPlayerId, previousConfidence: current.confidence, newConfidence: confidence } }
    if (!event) continue
    sequence += 1
    events.push(event)
    graph = setSuspicion(graph, selection)
  }
  return { events: { sessionId: input.events.sessionId, events }, suspicionGraph: graph }
}
