import type { TruthAtom, TruthSeed } from './brain.truth-seed'
import type { TruthSeedEligibility } from './brain.truth-seed.safety'
import type { TruthSeedSafetyResolution } from './brain.truth-seed.safety-resolution'
import type { TruthSeedConfirmationResult, TrustedInterpretedAtom } from './brain.truth-seed.confirmation'

export const TRUSTED_TRUTH_MATERIAL_POLICY_VERSION = 'trusted-truth-material-v1'

export type TrustedTruthMaterialAtom = Readonly<Pick<TrustedInterpretedAtom, 'atomId' | 'key' | 'value' | 'valueType' | 'transformable' | 'provenance' | 'sourceTruthSeedId' | 'trustOrigin'>>

export type TrustedTruthMaterial = Readonly<{
  materialId: string
  gameId: string
  playerId: string
  truthSeedId: string
  sourceFingerprint: string
  atoms: readonly TrustedTruthMaterialAtom[]
  safetyResolutionReference: string
  eligibilityOutcome: TruthSeedEligibility['outcome']
  coreLieEligible: boolean
  policyVersion: string
  fingerprint: string
}>

export type TrustedTruthMaterialInput = Readonly<{
  truthSeed: TruthSeed
  confirmation: TruthSeedConfirmationResult
  safetyResolution: TruthSeedSafetyResolution
  eligibility: TruthSeedEligibility
  sourceFingerprint: string
}>

export type TrustedTruthMaterialViolation =
  | 'TRUTH_SEED_NOT_SUBMITTED'
  | 'CURRENT_GAME_CONSENT_REQUIRED'
  | 'OWNERSHIP_MISMATCH'
  | 'SOURCE_FINGERPRINT_MISMATCH'
  | 'SAFETY_NOT_CLEARED'
  | 'ELIGIBILITY_REJECTED'
  | 'ELIGIBILITY_MISMATCH'
  | 'TRUSTED_ATOMS_REQUIRED'
  | 'TRUSTED_ATOM_INVALID'
  | 'TRUSTED_ATOM_NOT_FROM_CONFIRMATION'

export type TrustedTruthMaterialResult =
  | Readonly<{ valid: true; material: TrustedTruthMaterial }>
  | Readonly<{ valid: false; violations: readonly TrustedTruthMaterialViolation[] }>

function stable(value: unknown): string { return JSON.stringify(value) }

function freezeAtom(atom: TrustedTruthMaterialAtom): TrustedTruthMaterialAtom {
  return Object.freeze({ ...atom, provenance: Object.freeze({ ...atom.provenance }) })
}

function freezeMaterial(material: TrustedTruthMaterial): TrustedTruthMaterial {
  return Object.freeze({ ...material, atoms: Object.freeze(material.atoms.map(freezeAtom)) })
}

function validTrustedAtom(atom: TrustedInterpretedAtom, seedId: string): boolean {
  return Boolean(atom?.atomId && atom.key && atom.sourceTruthSeedId === seedId
    && (atom.trustOrigin === 'AUTO_ACCEPTED' || atom.trustOrigin === 'PLAYER_CONFIRMED')
    && Number.isInteger(atom.provenance?.startOffset) && Number.isInteger(atom.provenance?.endOffset)
    && atom.provenance.startOffset >= 0 && atom.provenance.endOffset > atom.provenance.startOffset)
}

function chainViolations(input: TrustedTruthMaterialInput): TrustedTruthMaterialViolation[] {
  const { truthSeed: seed, confirmation, safetyResolution: safety, eligibility, sourceFingerprint } = input
  const violations: TrustedTruthMaterialViolation[] = []
  if (seed.participation !== 'SUBMITTED') violations.push('TRUTH_SEED_NOT_SUBMITTED')
  if (!seed.consentForCurrentGame) violations.push('CURRENT_GAME_CONSENT_REQUIRED')
  const sameOwner = confirmation.truthSeedId === seed.id && confirmation.gameId === seed.gameId && confirmation.playerId === seed.playerId
    && safety.truthSeedId === seed.id && safety.gameId === seed.gameId && safety.playerId === seed.playerId
    && eligibility.seedId === seed.id
  if (!sameOwner) violations.push('OWNERSHIP_MISMATCH')
  if (safety.sourceContentFingerprint !== sourceFingerprint) violations.push('SOURCE_FINGERPRINT_MISMATCH')
  if (safety.status !== 'SAFETY_CLEARED_FOR_PIPELINE') violations.push('SAFETY_NOT_CLEARED')
  if (eligibility.outcome === 'REJECTED' || !eligibility.usableAsGeneralGameMaterial) violations.push('ELIGIBILITY_REJECTED')
  if (safety.eligibility?.seedId !== eligibility.seedId || safety.eligibility?.outcome !== eligibility.outcome || safety.eligibility?.usableAsCoreLieSource !== eligibility.usableAsCoreLieSource) violations.push('ELIGIBILITY_MISMATCH')
  return [...new Set(violations)]
}

/** Creates the immutable, non-authoritative bridge into deterministic game logic. */
export function createTrustedTruthMaterial(input: TrustedTruthMaterialInput): TrustedTruthMaterialResult {
  const chain = chainViolations(input)
  const trusted = input.confirmation.trustedAtoms ?? []
  if (trusted.length === 0) chain.push('TRUSTED_ATOMS_REQUIRED')
  const uniqueIds = new Set<string>()
  for (const atom of trusted) {
    if (!validTrustedAtom(atom, input.truthSeed.id)) chain.push('TRUSTED_ATOM_INVALID')
    if (uniqueIds.has(atom.atomId)) chain.push('TRUSTED_ATOM_INVALID')
    uniqueIds.add(atom.atomId)
  }
  if (input.confirmation.status === 'NO_TRUSTED_ATOMS' && trusted.length > 0) chain.push('TRUSTED_ATOM_NOT_FROM_CONFIRMATION')
  if (chain.length > 0) return { valid: false, violations: [...new Set(chain)] }

  const atoms = trusted.map((atom) => freezeAtom({
    atomId: atom.atomId, key: atom.key, value: atom.value, valueType: atom.valueType, transformable: atom.transformable,
    provenance: atom.provenance, sourceTruthSeedId: atom.sourceTruthSeedId, trustOrigin: atom.trustOrigin,
  }))
  const coreLieEligible = input.eligibility.outcome === 'ELIGIBLE' && input.eligibility.usableAsCoreLieSource === true
  const identity = {
    gameId: input.truthSeed.gameId, playerId: input.truthSeed.playerId, truthSeedId: input.truthSeed.id,
    sourceFingerprint: input.sourceFingerprint, safety: input.safetyResolution.fingerprint,
    eligibility: input.eligibility.outcome, coreLieEligible,
    atoms: atoms.map((atom) => ({ atomId: atom.atomId, key: atom.key, value: atom.value, valueType: atom.valueType, transformable: atom.transformable, provenance: atom.provenance, origin: atom.trustOrigin })),
  }
  const fingerprint = `trusted-truth-material:${stable(identity)}`
  return {
    valid: true,
    material: freezeMaterial({
      materialId: fingerprint, gameId: input.truthSeed.gameId, playerId: input.truthSeed.playerId, truthSeedId: input.truthSeed.id,
      sourceFingerprint: input.sourceFingerprint, atoms, safetyResolutionReference: input.safetyResolution.fingerprint,
      eligibilityOutcome: input.eligibility.outcome, coreLieEligible, policyVersion: TRUSTED_TRUTH_MATERIAL_POLICY_VERSION,
      fingerprint,
    }),
  }
}

/** Adapts trusted material to the existing v0.28 input shape; it adds no lie rules. */
export function getControlledLieSourceAtoms(material: TrustedTruthMaterial): readonly TruthAtom[] {
  if (!material.coreLieEligible) return []
  return material.atoms.map((atom) => ({ atomId: atom.atomId, key: atom.key, value: atom.value, valueType: atom.valueType, transformable: atom.transformable }))
}

export function serializeTrustedTruthMaterial(material: TrustedTruthMaterial): TrustedTruthMaterial {
  return freezeMaterial({ ...material, atoms: material.atoms.map((atom) => ({ ...atom, provenance: { ...atom.provenance } })) })
}
