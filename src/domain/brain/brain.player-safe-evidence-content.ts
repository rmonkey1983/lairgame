import type { PlayerEvidenceDelivery } from './brain.player-evidence-delivery'
import type { InvestigationFragment } from './brain.fragment-graph'

export const PLAYER_SAFE_EVIDENCE_CONTENT_POLICY_VERSION = 'player-safe-evidence-content-v0.58'

export type PlayerSafeEvidenceSource = Readonly<{
  gameId: string
  evidenceId: string
  text: string
  contentVersion: string
  immutable: true
}>

export type PlayerSafeEvidenceContent = Readonly<{
  presentationKind?: 'INFORMATION' | 'DOUBT' | 'PROMPT'
  gameId: string
  playerId: string
  evidenceId: string
  text: string
  contentVersion: string
  fingerprint: string
  immutable: true
}>

export type PlayerSafeEvidenceContentViolation =
  | 'DELIVERY_REQUIRED' | 'DELIVERY_GAME_MISMATCH' | 'DELIVERY_PLAYER_MISMATCH'
  | 'SOURCE_REQUIRED' | 'SOURCE_GAME_MISMATCH' | 'SOURCE_EVIDENCE_MISMATCH'
  | 'SOURCE_INVALID' | 'UNSAFE_CONTENT'

export type PlayerSafeEvidenceContentResult = Readonly<
  | { valid: true; content: PlayerSafeEvidenceContent }
  | { valid: false; violations: readonly PlayerSafeEvidenceContentViolation[] }
>

export type CanonicalEvidenceAtom = Readonly<{ atomId: string; key: string; value: string | number | boolean }>

const stable = (value: unknown): string => JSON.stringify(value)
function digest(value: unknown): string {
  const source = stable(value)
  let hash = 14695981039346656037n
  for (let index = 0; index < source.length; index += 1) {
    hash ^= BigInt(source.charCodeAt(index))
    hash = BigInt.asUintN(64, hash * 1099511628211n)
  }
  return hash.toString(16).padStart(16, '0')
}
const freeze = <T>(value: T): T => Object.freeze(value)

// Content is supplied by an approved server-side source. These tokens identify
// internal authority and must never cross the Player boundary in that source.
const unsafe = /(?:\b(?:HARD|SOFT|NOISE|CORE|DECOY|provider|story|TruthSeed)\b|decisiveDimension|controlledLie|liarPlayerId|truthFingerprint|packageFingerprint|fragmentGraphRef|distributionRef|releasePlanRef)/i

/** Deterministically renders only trusted atom values represented by a fragment. */
export function renderCanonicalPlayerEvidenceText(input: Readonly<{ fragment: InvestigationFragment; atoms: readonly CanonicalEvidenceAtom[] }>): string | null {
  if (!input?.fragment || !Array.isArray(input.atoms)) return null
  const refs = input.fragment.sourceAtomRefs.filter((ref) => ref.kind === 'TRUSTED_ATOM')
  if (!refs.length || refs.some((ref) => ref.line === 'SHARED' || !ref.atomId)) return null
  const values = refs.map((ref) => input.atoms.find((atom) => atom.atomId === ref.atomId)).filter((atom): atom is CanonicalEvidenceAtom => Boolean(atom))
  if (values.length !== refs.length || values.some((atom) => unsafe.test(atom.key) || unsafe.test(String(atom.value)))) return null
  const rendered = values.map((atom) => `${atom.key}: ${String(atom.value)}`).join(' · ')
  return rendered ? `Una testimonianza verificata riporta: ${rendered}.` : null
}

export function resolvePlayerSafeEvidenceContent(input: Readonly<{
  gameId: string
  playerId: string
  delivery?: PlayerEvidenceDelivery | null
  source?: PlayerSafeEvidenceSource | null
}>): PlayerSafeEvidenceContentResult {
  const violations: PlayerSafeEvidenceContentViolation[] = []
  const delivery = input?.delivery
  const source = input?.source
  if (!delivery || delivery.immutable !== true) violations.push('DELIVERY_REQUIRED')
  if (delivery && delivery.gameId !== input.gameId) violations.push('DELIVERY_GAME_MISMATCH')
  if (delivery && delivery.playerId !== input.playerId) violations.push('DELIVERY_PLAYER_MISMATCH')
  if (!source || source.immutable !== true) violations.push('SOURCE_REQUIRED')
  if (source && source.gameId !== input.gameId) violations.push('SOURCE_GAME_MISMATCH')
  if (source && delivery && source.evidenceId !== delivery.evidenceId) violations.push('SOURCE_EVIDENCE_MISMATCH')
  if (source && (typeof source.text !== 'string' || source.text.trim() === '' || typeof source.contentVersion !== 'string' || source.contentVersion.trim() === '')) violations.push('SOURCE_INVALID')
  if (source && unsafe.test(source.text)) violations.push('UNSAFE_CONTENT')
  if (violations.length) return freeze({ valid: false, violations: freeze([...new Set(violations)]) })
  const identity = { gameId: input.gameId, playerId: input.playerId, evidenceId: delivery!.evidenceId, text: source!.text.trim(), contentVersion: source!.contentVersion, policyVersion: PLAYER_SAFE_EVIDENCE_CONTENT_POLICY_VERSION }
  return freeze({ valid: true, content: freeze({ ...identity, fingerprint: `player-safe-evidence-content:${digest(identity)}`, immutable: true }) })
}
