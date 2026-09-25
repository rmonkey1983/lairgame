import type { CanonicalPlayerEvidenceCatalogV2, CanonicalPlayerEvidenceEntryV2 } from './brain.canonical-player-evidence-catalog-v2'
import type { ScenarioReleasePlan, ScenarioInvestigationPhase } from '../scenario/scenario.downstream-contracts'
import type { PlayerEvidenceProjection } from './brain.player-evidence-projection'

export const BBL_PLAYER_EVIDENCE_RUNTIME_VERSION = 'bbl-player-evidence-runtime-v0.73'

export type BblPlayerEvidenceViolation =
  | 'CATALOG_INVALID' | 'RELEASE_PLAN_INVALID' | 'GAME_MISMATCH' | 'PLAYER_MISMATCH'
  | 'TABLE_INVALID' | 'PHASE_NOT_RELEASED' | 'DISTRIBUTION_INVALID' | 'REFERENCE_MISMATCH'

export type BblPlayerEvidenceResult = Readonly<
  | { valid: true; projection: PlayerEvidenceProjection; entries: readonly CanonicalPlayerEvidenceEntryV2[] }
  | { valid: false; violations: readonly BblPlayerEvidenceViolation[] }
>

const phases: readonly ScenarioInvestigationPhase[] = ['DISCOVERY', 'COMPARISON', 'PRESSURE', 'DELIBERATION']
const rank = (phase: ScenarioInvestigationPhase): number => phases.indexOf(phase)
const freeze = <T>(value: T): T => Object.freeze(value)

function audienceTableNumber(value: string): number | undefined {
  const match = /^SCENARIO_TABLE_([1-5])$/.exec(value)
  return match ? Number(match[1]) : undefined
}

/** Builds the existing generic Player projection from the frozen BBL V2 catalog.
 * It consumes release/distribution authority; it never recomputes either plan. */
export function createBblPlayerEvidenceProjection(input: Readonly<{
  gameId: string
  playerId: string
  playerGameId: string
  tableNumber: number
  catalog: CanonicalPlayerEvidenceCatalogV2
  releasePlan: ScenarioReleasePlan
  currentPhase: ScenarioInvestigationPhase
}>): BblPlayerEvidenceResult {
  const violations: BblPlayerEvidenceViolation[] = []
  if (!input?.catalog?.immutable || input.catalog.sourceKind !== 'BBL_SCENARIO') violations.push('CATALOG_INVALID')
  if (!input?.releasePlan?.immutable || input.releasePlan.gameId !== input?.gameId) violations.push('RELEASE_PLAN_INVALID')
  if (input?.catalog?.gameId !== input?.gameId || input?.playerGameId !== input?.gameId) violations.push('GAME_MISMATCH')
  if (!input?.playerId?.trim()) violations.push('PLAYER_MISMATCH')
  if (!Number.isInteger(input?.tableNumber) || input.tableNumber < 1 || input.tableNumber > 5) violations.push('TABLE_INVALID')
  if (!phases.includes(input?.currentPhase)) violations.push('PHASE_NOT_RELEASED')
  if (input?.catalog?.sourceLineage.sourceKind !== 'BBL_SCENARIO' || input?.releasePlan?.distributionPlanFingerprint === '') violations.push('REFERENCE_MISMATCH')
  if (violations.length) return freeze({ valid: false, violations: freeze([...new Set(violations)]) })

  const entries = input.catalog.entries.filter((entry) =>
    rank(entry.releasePhase as ScenarioInvestigationPhase) <= rank(input.currentPhase)
    && entry.distributionEligibility.some((eligibility) => eligibility.audienceType === 'TABLE' && audienceTableNumber(eligibility.audienceRef) === input.tableNumber),
  )
  if (entries.some((entry) => entry.releasePhase === 'LEGACY_UNSPECIFIED')) violations.push('DISTRIBUTION_INVALID')
  const release = input.releasePlan.cumulativeExposure.find((item) => item.throughPhase === input.currentPhase)
  const releasedUnits = new Set(release?.exposedUnitIds ?? [])
  const eligible = entries.filter((entry) => entry.sourceLineage.sourceKind === 'BBL_SCENARIO' && releasedUnits.has(entry.sourceLineage.sourceInformationUnitId))
  if (!release) violations.push('PHASE_NOT_RELEASED')
  if (violations.length) return freeze({ valid: false, violations: freeze([...new Set(violations)]) })

  const evidenceRefs = eligible.map((entry) => ({ evidenceId: entry.semanticEvidenceId }))
  const identity = { gameId: input.gameId, playerId: input.playerId, tableNumber: input.tableNumber, phase: input.currentPhase, evidenceIds: evidenceRefs.map((entry) => entry.evidenceId), policyVersion: BBL_PLAYER_EVIDENCE_RUNTIME_VERSION }
  const projection: PlayerEvidenceProjection = freeze({
    gameId: input.gameId,
    playerId: input.playerId,
    tableId: `SCENARIO_TABLE_${input.tableNumber}`,
    releasePhase: input.currentPhase === 'DISCOVERY' ? 'INVESTIGATION' : input.currentPhase === 'COMPARISON' ? 'INVESTIGATION' : input.currentPhase === 'PRESSURE' ? 'DOUBT' : 'FINAL_THEORY',
    availableEvidenceRefs: freeze(evidenceRefs),
    projectionFingerprint: `bbl-player-evidence:${JSON.stringify(identity)}`,
    immutable: true,
  })
  return freeze({ valid: true, projection, entries: freeze([...eligible]) })
}

export function resolveBblPlayerSafeEvidence(input: Readonly<{ gameId: string; playerId: string; entry: CanonicalPlayerEvidenceEntryV2 }>) {
  if (input.entry.sourceLineage.sourceKind !== 'BBL_SCENARIO' || input.entry.sourceLineage.scenarioBlueprintFingerprint === '') return null
  return freeze({ gameId: input.gameId, playerId: input.playerId, evidenceId: input.entry.semanticEvidenceId, text: input.entry.playerSafeContent.text, contentVersion: input.entry.playerSafeContent.presentationVersion, fingerprint: input.entry.contentFingerprint, immutable: true as const })
}
