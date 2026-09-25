import type { ScenarioFact, ScenarioLie, ScenarioTruth } from './brain.types'
import type { TruthAtom } from './brain.truth-seed'

export const GAME_SCENARIO_TRUTH_SCHEMA_VERSION = 'game-scenario-truth-v1'
export type GameScenarioTruthSourceType = 'BASE_SCENARIO' | 'PERSONALIZED_PACKAGE'
export type GameScenarioTruthStatus = 'DRAFT' | 'LOCKED'
export type GameScenarioTruth = Readonly<ScenarioTruth & {
  gameId: string
  schemaVersion: string
  sourceType: GameScenarioTruthSourceType
  sourceScenarioVersionId?: string
  controlledLie?: Readonly<{ id: string; truthAtom: TruthAtom; falseAtom: TruthAtom }>
  controlledLieRef?: string
  decisiveDimension?: string
  investigationPairRef?: string
  fragmentGraphRef?: string
  resilientEvidencePlanRef?: string
  tableDistributionRef?: string
  releasePlanRef?: string
  packageFingerprint?: string
  truthFingerprint: string
  status: GameScenarioTruthStatus
  immutable: true
}>

export type GameScenarioTruthInput = Readonly<{
  gameId: string
  sourceType: GameScenarioTruthSourceType
  sourceScenarioVersionId?: string
  liarPlayerId: string
  accomplicePlayerId?: string
  scapegoatPlayerId?: string
  facts: readonly ScenarioFact[]
  lies: readonly ScenarioLie[]
  controlledLie?: Readonly<{ id: string; truthAtom: TruthAtom; falseAtom: TruthAtom }>
  controlledLieRef?: string
  decisiveDimension?: string
  investigationPairRef?: string
  fragmentGraphRef?: string
  resilientEvidencePlanRef?: string
  tableDistributionRef?: string
  releasePlanRef?: string
  packageFingerprint?: string
  status?: GameScenarioTruthStatus
}>
export type GameScenarioTruthViolation = 'GAME_ID_REQUIRED' | 'LIAR_ID_REQUIRED' | 'FACTS_INVALID' | 'LIES_INVALID' | 'SCHEMA_VERSION_INVALID' | 'SOURCE_TYPE_INVALID' | 'BASE_LINEAGE_REQUIRED' | 'PERSONALIZED_INTEGRITY_REQUIRED' | 'CONTROLLED_LIE_INVALID' | 'DECISIVE_DIMENSION_INVALID' | 'FINGERPRINT_INVALID'
export type GameScenarioTruthResult = Readonly<{ valid: true; truth: GameScenarioTruth } | { valid: false; violations: readonly GameScenarioTruthViolation[] }>

const stable = (value: unknown): string => JSON.stringify(value)
function digest(value: unknown): string { const source = stable(value); let hash = 14695981039346656037n; for (let i = 0; i < source.length; i += 1) { hash ^= BigInt(source.charCodeAt(i)); hash = BigInt.asUintN(64, hash * 1099511628211n) }; return hash.toString(16).padStart(16, '0') }
export function gameScenarioTruthFingerprint(input: GameScenarioTruthInput): string {
  const canonical = {
    gameId: input.gameId,
    sourceType: input.sourceType,
    sourceScenarioVersionId: input.sourceScenarioVersionId,
    liarPlayerId: input.liarPlayerId,
    accomplicePlayerId: input.accomplicePlayerId,
    scapegoatPlayerId: input.scapegoatPlayerId,
    facts: input.facts?.map((fact) => ({ id: fact.id, statement: fact.statement })),
    lies: input.lies?.map((lie) => ({ id: lie.id, statement: lie.statement })),
    controlledLie: input.controlledLie ? {
      id: input.controlledLie.id,
      truthAtom: {
        atomId: input.controlledLie.truthAtom.atomId,
        key: input.controlledLie.truthAtom.key,
        value: input.controlledLie.truthAtom.value,
        valueType: input.controlledLie.truthAtom.valueType,
        transformable: input.controlledLie.truthAtom.transformable,
      },
      falseAtom: {
        atomId: input.controlledLie.falseAtom.atomId,
        key: input.controlledLie.falseAtom.key,
        value: input.controlledLie.falseAtom.value,
        valueType: input.controlledLie.falseAtom.valueType,
        transformable: input.controlledLie.falseAtom.transformable,
      },
    } : undefined,
    controlledLieRef: input.controlledLieRef,
    decisiveDimension: input.decisiveDimension,
    investigationPairRef: input.investigationPairRef,
    fragmentGraphRef: input.fragmentGraphRef,
    resilientEvidencePlanRef: input.resilientEvidencePlanRef,
    tableDistributionRef: input.tableDistributionRef,
    releasePlanRef: input.releasePlanRef,
    packageFingerprint: input.packageFingerprint,
  }
  return `game-scenario-truth:${digest({ schemaVersion: GAME_SCENARIO_TRUTH_SCHEMA_VERSION, ...canonical })}`
}
function atomValid(atom: TruthAtom | undefined): boolean { return !!atom && typeof atom.atomId === 'string' && atom.atomId.trim() !== '' && typeof atom.key === 'string' && atom.key.trim() !== '' && ['STRING', 'NUMBER', 'BOOLEAN'].includes(atom.valueType) }
export function createGameScenarioTruth(input: GameScenarioTruthInput): GameScenarioTruthResult {
  const violations: GameScenarioTruthViolation[] = []
  if (!input || typeof input.gameId !== 'string' || input.gameId.trim() === '') violations.push('GAME_ID_REQUIRED')
  if (typeof input?.liarPlayerId !== 'string' || input.liarPlayerId.trim() === '') violations.push('LIAR_ID_REQUIRED')
  if (!Array.isArray(input?.facts) || input.facts.some((fact) => !fact || typeof fact.id !== 'string' || fact.id.trim() === '' || typeof fact.statement !== 'string')) violations.push('FACTS_INVALID')
  if (!Array.isArray(input?.lies) || input.lies.some((lie) => !lie || typeof lie.id !== 'string' || lie.id.trim() === '' || typeof lie.statement !== 'string')) violations.push('LIES_INVALID')
  if (!['BASE_SCENARIO', 'PERSONALIZED_PACKAGE'].includes(input?.sourceType)) violations.push('SOURCE_TYPE_INVALID')
  if (input?.sourceType === 'BASE_SCENARIO' && (!input.sourceScenarioVersionId || input.sourceScenarioVersionId.trim() === '')) violations.push('BASE_LINEAGE_REQUIRED')
  if (input?.sourceType === 'PERSONALIZED_PACKAGE') {
    if (!input.packageFingerprint || !input.controlledLieRef || !input.decisiveDimension || !input.investigationPairRef || !input.fragmentGraphRef || !input.resilientEvidencePlanRef || !input.tableDistributionRef || !input.releasePlanRef) violations.push('PERSONALIZED_INTEGRITY_REQUIRED')
    if (!atomValid(input.controlledLie?.truthAtom) || !atomValid(input.controlledLie?.falseAtom) || input.controlledLie?.truthAtom.key !== input.controlledLie?.falseAtom.key || Object.is(input.controlledLie?.truthAtom.value, input.controlledLie?.falseAtom.value)) violations.push('CONTROLLED_LIE_INVALID')
    if (!input.decisiveDimension?.trim()) violations.push('DECISIVE_DIMENSION_INVALID')
  }
  if (violations.length) return Object.freeze({ valid: false, violations: Object.freeze([...new Set(violations)]) })
  const canonicalInput = { gameId: input.gameId, sourceType: input.sourceType, sourceScenarioVersionId: input.sourceScenarioVersionId, liarPlayerId: input.liarPlayerId, accomplicePlayerId: input.accomplicePlayerId, scapegoatPlayerId: input.scapegoatPlayerId, facts: input.facts.map((f) => ({ id: f.id, statement: f.statement })), lies: input.lies.map((l) => ({ id: l.id, statement: l.statement })), controlledLie: input.controlledLie, controlledLieRef: input.controlledLieRef, decisiveDimension: input.decisiveDimension, investigationPairRef: input.investigationPairRef, fragmentGraphRef: input.fragmentGraphRef, resilientEvidencePlanRef: input.resilientEvidencePlanRef, tableDistributionRef: input.tableDistributionRef, releasePlanRef: input.releasePlanRef, packageFingerprint: input.packageFingerprint }
  const truth = Object.freeze({ ...canonicalInput, schemaVersion: GAME_SCENARIO_TRUTH_SCHEMA_VERSION, status: input.status ?? 'DRAFT', truthFingerprint: gameScenarioTruthFingerprint(canonicalInput), immutable: true as const, facts: Object.freeze(canonicalInput.facts), lies: Object.freeze(canonicalInput.lies), ...(input.controlledLie ? { controlledLie: Object.freeze({ ...input.controlledLie, truthAtom: Object.freeze({ ...input.controlledLie.truthAtom }), falseAtom: Object.freeze({ ...input.controlledLie.falseAtom }) }) } : {}) }) as GameScenarioTruth
  return Object.freeze({ valid: true as const, truth })
}

export function validateGameScenarioTruth(truth: GameScenarioTruth): readonly GameScenarioTruthViolation[] {
  const result = createGameScenarioTruth(truth)
  if (!result.valid) return result.violations
  return result.truth.truthFingerprint === truth.truthFingerprint ? [] : ['FINGERPRINT_INVALID']
}
