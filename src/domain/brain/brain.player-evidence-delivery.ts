import type { PlayerEvidenceProjection } from './brain.player-evidence-projection'

export const PLAYER_EVIDENCE_DELIVERY_POLICY_VERSION = 'player-evidence-delivery-v0.55'
export type PlayerEvidenceDelivery = Readonly<{
  id: string
  gameId: string
  playerId: string
  evidenceId: string
  projectionFingerprint: string
  deliveredSequence: number
  deliveredAt: string
  fingerprint: string
  immutable: true
}>
export type PlayerEvidenceDeliveryViolation = 'INVALID_PROJECTION' | 'GAME_MISMATCH' | 'PLAYER_MISMATCH' | 'EVIDENCE_NOT_AVAILABLE' | 'INVALID_DELIVERY'
export type PlayerEvidenceDeliveryResult = Readonly<{ valid: true; delivery: PlayerEvidenceDelivery } | { valid: false; violations: readonly PlayerEvidenceDeliveryViolation[] }>
const stable = (value: unknown): string => JSON.stringify(value)
function digest(value: unknown): string { const source = stable(value); let hash = 14695981039346656037n; for (let i = 0; i < source.length; i += 1) { hash ^= BigInt(source.charCodeAt(i)); hash = BigInt.asUintN(64, hash * 1099511628211n) }; return hash.toString(16).padStart(16, '0') }
const reference = (prefix: string, value: unknown): string => `${prefix}:${digest(value)}`
const freeze = <T>(value: T): T => Object.freeze(value)

/** Validates the v0.54 projection boundary and normalizes one immutable delivery record. */
export function createPlayerEvidenceDelivery(input: Readonly<{
  id: string
  gameId: string
  playerId: string
  projection: PlayerEvidenceProjection
  evidenceId: string
  deliveredSequence: number
  deliveredAt: string
}>): PlayerEvidenceDeliveryResult {
  const violations: PlayerEvidenceDeliveryViolation[] = []
  if (!input?.projection || input.projection.immutable !== true) violations.push('INVALID_PROJECTION')
  if (input?.projection && input.projection.gameId !== input.gameId) violations.push('GAME_MISMATCH')
  if (input?.projection && input.projection.playerId !== input.playerId) violations.push('PLAYER_MISMATCH')
  if (!input?.evidenceId || !input.projection?.availableEvidenceRefs.some(item => item.evidenceId === input.evidenceId)) violations.push('EVIDENCE_NOT_AVAILABLE')
  if (!input?.id || !Number.isInteger(input.deliveredSequence) || input.deliveredSequence < 1 || !input.deliveredAt) violations.push('INVALID_DELIVERY')
  if (violations.length) return freeze({ valid: false, violations: freeze([...new Set(violations)]) })
  const identity = { id: input.id, gameId: input.gameId, playerId: input.playerId, evidenceId: input.evidenceId, projectionFingerprint: input.projection.projectionFingerprint, deliveredSequence: input.deliveredSequence, deliveredAt: input.deliveredAt, policyVersion: PLAYER_EVIDENCE_DELIVERY_POLICY_VERSION }
  return freeze({ valid: true, delivery: freeze({ ...identity, fingerprint: reference('player-evidence-delivery', identity), immutable: true }) })
}
