import { validateControlledLieTransformation, type ControlledLieCandidate } from './brain.truth-seed.lie'
import type { TrustedTruthMaterial, TrustedTruthMaterialAtom } from './brain.truth-seed.material'
import type { PersonalizedScenarioCandidate } from './brain.scenario-role-binding'

export type InvestigationLineType = 'CORE_LINE' | 'DECOY_LINE'

type InvestigationLineBase = Readonly<{
  id: string
  gameId: string
  type: InvestigationLineType
  sourcePlayerId: string
  trustedMaterialId: string
  trustedMaterialFingerprint: string
  trustedFacts: readonly TrustedTruthMaterialAtom[]
  fingerprint: string
  immutable: true
}>

export type CoreInvestigationLine = Readonly<InvestigationLineBase & {
  type: 'CORE_LINE'
  selectedCandidateId: string
  controlledLie: ControlledLieCandidate
}>

export type DecoyInvestigationLine = Readonly<InvestigationLineBase & {
  type: 'DECOY_LINE'
  potentialScapegoatSource: true
}>

export type InvestigationLine = CoreInvestigationLine | DecoyInvestigationLine

export type InvestigationOverlap = Readonly<{
  dimension: string
  classification: 'SHARED_NON_DECISIVE' | 'DECISIVE_DIMENSION_PRESERVED'
  coreTrustedValues: readonly (string | number | boolean)[]
  decoyTrustedValues: readonly (string | number | boolean)[]
}>

export type InvestigationPair = Readonly<{
  id: string
  gameId: string
  coreLine: CoreInvestigationLine
  decoyLine: DecoyInvestigationLine
  decisiveDimension: string
  overlaps: readonly InvestigationOverlap[]
  fingerprint: string
  immutable: true
}>

export type CoreInvestigationLineInput = Readonly<{
  gameId: string
  selectedCandidate: PersonalizedScenarioCandidate
  trustedMaterial: TrustedTruthMaterial
  controlledLie: ControlledLieCandidate
}>

export type DecoyInvestigationLineInput = Readonly<{
  gameId: string
  liarPlayerId: string
  potentialScapegoatPlayerId: string
  trustedMaterial: TrustedTruthMaterial
}>

export type InvestigationLineViolation =
  | 'GAME_ID_REQUIRED'
  | 'GAME_OWNERSHIP_MISMATCH'
  | 'SELECTED_CANDIDATE_INVALID'
  | 'CONTROLLED_LIE_INVALID'
  | 'CONTROLLED_LIE_NOT_DRAFT'
  | 'CONTROLLED_LIE_CHAIN_MISMATCH'
  | 'CONTROLLED_LIE_TRUTH_NOT_TRUSTED'
  | 'CONTROLLED_LIE_FALSE_VERSION_INVALID'
  | 'TRUSTED_MATERIAL_INVALID'
  | 'TRUSTED_FACTS_REQUIRED'
  | 'DECOY_SOURCE_INVALID'
  | 'DECOY_SOURCE_MUST_DIFFER_FROM_LIAR'
  | 'DECOY_INVENTED_OR_UNTRUSTED_FACT'
  | 'PAIR_LINES_INVALID'
  | 'PAIR_PLAYER_MISMATCH'
  | 'PAIR_GAME_MISMATCH'
  | 'DECISIVE_DIMENSION_INVALID'
  | 'FORBIDDEN_COLLISION'

export type InvestigationLineResult<T extends InvestigationLine> =
  | Readonly<{ valid: true; line: T }>
  | Readonly<{ valid: false; violations: readonly InvestigationLineViolation[] }>

export type InvestigationPairInput = Readonly<{
  coreLine: CoreInvestigationLine
  decoyLine: DecoyInvestigationLine
  decisiveDimension: string
}>

export type InvestigationPairResult =
  | Readonly<{ valid: true; pair: InvestigationPair }>
  | Readonly<{ valid: false; violations: readonly InvestigationLineViolation[] }>

function stable(value: unknown): string { return JSON.stringify(value) }
function nonEmpty(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 }

function factIdentity(fact: TrustedTruthMaterialAtom) {
  return { atomId: fact.atomId, key: fact.key, value: fact.value, valueType: fact.valueType, transformable: fact.transformable,
    sourceTruthSeedId: fact.sourceTruthSeedId, trustOrigin: fact.trustOrigin, provenance: fact.provenance }
}

function freezeFacts(facts: readonly TrustedTruthMaterialAtom[]): readonly TrustedTruthMaterialAtom[] {
  return Object.freeze(facts.map((fact) => Object.freeze({ ...fact, provenance: Object.freeze({ ...fact.provenance }) })))
}

function freezeLie(lie: ControlledLieCandidate): ControlledLieCandidate {
  return Object.freeze({ ...lie, truthAtom: Object.freeze({ ...lie.truthAtom }), falseAtom: Object.freeze({ ...lie.falseAtom }) })
}

function trustedMaterialIsValid(material: TrustedTruthMaterial): boolean {
  return Boolean(material && nonEmpty(material.gameId) && nonEmpty(material.playerId) && nonEmpty(material.materialId)
    && nonEmpty(material.fingerprint) && material.materialId === material.fingerprint && Array.isArray(material.atoms)
    && material.atoms.length > 0 && material.atoms.every((atom) => nonEmpty(atom.atomId) && nonEmpty(atom.key)
      && atom.sourceTruthSeedId === material.truthSeedId && (atom.trustOrigin === 'AUTO_ACCEPTED' || atom.trustOrigin === 'PLAYER_CONFIRMED')
      && atom.provenance && Number.isInteger(atom.provenance.startOffset) && Number.isInteger(atom.provenance.endOffset)
      && atom.provenance.startOffset >= 0 && atom.provenance.endOffset > atom.provenance.startOffset)
    && new Set(material.atoms.map((atom) => atom.atomId)).size === material.atoms.length)
}

function sameAtom(a: { atomId: string; key: string; value: unknown; valueType: string }, b: { atomId: string; key: string; value: unknown; valueType: string }): boolean {
  return a.atomId === b.atomId && a.key === b.key && a.valueType === b.valueType && Object.is(a.value, b.value)
}

export function createCoreInvestigationLine(input: CoreInvestigationLineInput): InvestigationLineResult<CoreInvestigationLine> {
  const violations: InvestigationLineViolation[] = []
  const { gameId, selectedCandidate: selected, trustedMaterial: material, controlledLie: lie } = input
  if (!nonEmpty(gameId)) violations.push('GAME_ID_REQUIRED')
  if (!trustedMaterialIsValid(material)) violations.push('TRUSTED_MATERIAL_INVALID')
  else if (material.atoms.length === 0) violations.push('TRUSTED_FACTS_REQUIRED')
  if (!material || material.gameId !== gameId || selected?.gameId !== gameId || lie?.gameId !== gameId) violations.push('GAME_OWNERSHIP_MISMATCH')
  const selectedValid = Boolean(selected && nonEmpty(selected.id) && selected.fingerprint === selected.id && nonEmpty(selected.controlledLieId)
    && nonEmpty(selected.sourcePlayerId) && nonEmpty(selected.sourceTruthSeedId) && nonEmpty(selected.sourceAtomId)
    && selected.requiredRole === 'LIAR' && selected.roleBindingStatus === 'BOUND'
    && selected.controlledLieId === lie?.id && selected.sourcePlayerId === lie?.sourcePlayerId
    && selected.sourceTruthSeedId === lie?.sourceTruthSeedId && selected.sourceAtomId === lie?.sourceAtomId
    && sameAtom(selected.truthAtom, lie?.truthAtom ?? selected.truthAtom) && sameAtom(selected.falseAtom, lie?.falseAtom ?? selected.falseAtom))
  if (!selectedValid) violations.push('SELECTED_CANDIDATE_INVALID')
  if (!lie || !nonEmpty(lie.id) || !nonEmpty(lie.fingerprint) || lie.id !== lie.fingerprint) violations.push('CONTROLLED_LIE_INVALID')
  else {
    if (lie.status !== 'DRAFT') violations.push('CONTROLLED_LIE_NOT_DRAFT')
    if (lie.sourcePlayerId !== material?.playerId || lie.sourceTruthSeedId !== material?.truthSeedId
      || lie.truthAtom.atomId !== lie.sourceAtomId || lie.falseAtom.atomId !== lie.sourceAtomId) violations.push('CONTROLLED_LIE_CHAIN_MISMATCH')
    if (!material?.atoms.some((atom) => atom.atomId === lie.sourceAtomId && sameAtom(atom, lie.truthAtom))) violations.push('CONTROLLED_LIE_TRUTH_NOT_TRUSTED')
    if (validateControlledLieTransformation(lie.truthAtom, lie.falseAtom).length !== 0) violations.push('CONTROLLED_LIE_FALSE_VERSION_INVALID')
  }
  if (violations.length) return Object.freeze({ valid: false, violations: Object.freeze([...new Set(violations)]) })

  const facts = freezeFacts(material.atoms)
  const lieSnapshot = freezeLie(lie)
  const identity = { gameId, type: 'CORE_LINE', selectedCandidateId: selected.id, sourcePlayerId: material.playerId,
    materialId: material.materialId, materialFingerprint: material.fingerprint, facts: facts.map(factIdentity), lie: lieSnapshot.fingerprint }
  const fingerprint = `investigation-line:${stable(identity)}`
  return Object.freeze({ valid: true, line: Object.freeze({ id: fingerprint, gameId, type: 'CORE_LINE', sourcePlayerId: material.playerId,
    trustedMaterialId: material.materialId, trustedMaterialFingerprint: material.fingerprint, trustedFacts: facts,
    selectedCandidateId: selected.id, controlledLie: lieSnapshot, fingerprint, immutable: true }) })
}

export function createDecoyInvestigationLine(input: DecoyInvestigationLineInput): InvestigationLineResult<DecoyInvestigationLine> {
  const violations: InvestigationLineViolation[] = []
  const { gameId, liarPlayerId, potentialScapegoatPlayerId, trustedMaterial: material } = input
  if (!nonEmpty(gameId)) violations.push('GAME_ID_REQUIRED')
  if (!trustedMaterialIsValid(material)) violations.push('TRUSTED_MATERIAL_INVALID')
  else if (material.atoms.length === 0) violations.push('TRUSTED_FACTS_REQUIRED')
  if (!material || material.gameId !== gameId) violations.push('GAME_OWNERSHIP_MISMATCH')
  if (!nonEmpty(liarPlayerId) || !nonEmpty(potentialScapegoatPlayerId)) violations.push('DECOY_SOURCE_INVALID')
  if (liarPlayerId === potentialScapegoatPlayerId) violations.push('DECOY_SOURCE_MUST_DIFFER_FROM_LIAR')
  if (material && material.playerId !== potentialScapegoatPlayerId) violations.push('DECOY_SOURCE_INVALID')
  if (violations.length) return Object.freeze({ valid: false, violations: Object.freeze([...new Set(violations)]) })

  const facts = freezeFacts(material.atoms)
  const identity = { gameId, type: 'DECOY_LINE', sourcePlayerId: material.playerId, materialId: material.materialId,
    materialFingerprint: material.fingerprint, facts: facts.map(factIdentity) }
  const fingerprint = `investigation-line:${stable(identity)}`
  return Object.freeze({ valid: true, line: Object.freeze({ id: fingerprint, gameId, type: 'DECOY_LINE', sourcePlayerId: material.playerId,
    trustedMaterialId: material.materialId, trustedMaterialFingerprint: material.fingerprint, trustedFacts: facts,
    potentialScapegoatSource: true, fingerprint, immutable: true }) })
}

export function serializeInvestigationLine<T extends InvestigationLine>(line: T): T {
  const common = { ...line, trustedFacts: freezeFacts(line.trustedFacts) }
  return Object.freeze(line.type === 'CORE_LINE' ? { ...common, controlledLie: freezeLie(line.controlledLie) } : common) as T
}

function valuesForDimension(line: InvestigationLine, dimension: string): readonly (string | number | boolean)[] {
  return [...new Set(line.trustedFacts.filter((fact) => fact.key === dimension).map((fact) => fact.value))]
    .sort((a, b) => `${typeof a}:${String(a)}`.localeCompare(`${typeof b}:${String(b)}`))
}

function validLineSnapshot(line: InvestigationLine): boolean {
  if (!line || line.immutable !== true || !nonEmpty(line.gameId) || !nonEmpty(line.sourcePlayerId)
    || !nonEmpty(line.trustedMaterialId) || line.trustedMaterialId !== line.trustedMaterialFingerprint
    || !nonEmpty(line.fingerprint) || line.id !== line.fingerprint || !Array.isArray(line.trustedFacts)
    || line.trustedFacts.length === 0 || !line.trustedFacts.every((fact) => nonEmpty(fact.atomId) && nonEmpty(fact.key)
      && nonEmpty(fact.sourceTruthSeedId) && (fact.trustOrigin === 'AUTO_ACCEPTED' || fact.trustOrigin === 'PLAYER_CONFIRMED')
      && Number.isInteger(fact.provenance?.startOffset) && Number.isInteger(fact.provenance?.endOffset)
      && fact.provenance.startOffset >= 0 && fact.provenance.endOffset > fact.provenance.startOffset)) return false
  if (line.type === 'DECOY_LINE') {
    if (line.potentialScapegoatSource !== true || Object.hasOwn(line, 'controlledLie')) return false
    const identity = { gameId: line.gameId, type: 'DECOY_LINE', sourcePlayerId: line.sourcePlayerId,
      materialId: line.trustedMaterialId, materialFingerprint: line.trustedMaterialFingerprint, facts: line.trustedFacts.map(factIdentity) }
    const fingerprint = `investigation-line:${stable(identity)}`
    return line.id === fingerprint && line.fingerprint === fingerprint
  }
  if (line.type !== 'CORE_LINE' || !nonEmpty(line.selectedCandidateId) || line.controlledLie?.status !== 'DRAFT') return false
  const lie = line.controlledLie
  const lieFingerprint = `controlled-lie:${lie.sourceTruthSeedId}:${lie.sourceAtomId}:${lie.transformationKind}:${typeof lie.falseAtom.value}:${String(lie.falseAtom.value)}`
  if (lie.id !== lie.fingerprint || lie.fingerprint !== lieFingerprint) return false
  const coreIdentity = { gameId: line.gameId, type: 'CORE_LINE', selectedCandidateId: line.selectedCandidateId, sourcePlayerId: line.sourcePlayerId,
    materialId: line.trustedMaterialId, materialFingerprint: line.trustedMaterialFingerprint, facts: line.trustedFacts.map(factIdentity), lie: line.controlledLie.fingerprint }
  const coreFingerprint = `investigation-line:${stable(coreIdentity)}`
  return line.id === coreFingerprint && line.fingerprint === coreFingerprint && line.controlledLie.gameId === line.gameId
    && line.controlledLie.sourcePlayerId === line.sourcePlayerId
    && line.trustedFacts.some((fact) => fact.atomId === line.controlledLie.sourceAtomId
      && fact.sourceTruthSeedId === line.controlledLie.sourceTruthSeedId && sameAtom(fact, line.controlledLie.truthAtom))
    && validateControlledLieTransformation(line.controlledLie.truthAtom, line.controlledLie.falseAtom).length === 0
}

/** Pairs two already-constructed lines and records semantic overlap; it makes no solvability claim. */
export function createInvestigationPair(input: InvestigationPairInput): InvestigationPairResult {
  const { coreLine, decoyLine, decisiveDimension } = input
  const violations: InvestigationLineViolation[] = []
  if (!validLineSnapshot(coreLine) || !validLineSnapshot(decoyLine)) violations.push('PAIR_LINES_INVALID')
  if (coreLine?.sourcePlayerId === decoyLine?.sourcePlayerId) violations.push('PAIR_PLAYER_MISMATCH')
  if (coreLine?.gameId !== decoyLine?.gameId) violations.push('PAIR_GAME_MISMATCH')
  if (!nonEmpty(decisiveDimension) || decisiveDimension !== coreLine?.controlledLie?.truthAtom?.key
    || !coreLine?.trustedFacts.some((fact) => fact.key === decisiveDimension && sameAtom(fact, coreLine.controlledLie.truthAtom))) {
    violations.push('DECISIVE_DIMENSION_INVALID')
  }
  const decoyDecisiveValues = valuesForDimension(decoyLine, decisiveDimension)
  if (decoyDecisiveValues.some((value) => Object.is(value, coreLine?.controlledLie?.falseAtom?.value))) violations.push('FORBIDDEN_COLLISION')
  if (violations.length) return Object.freeze({ valid: false, violations: Object.freeze([...new Set(violations)]) })

  const dimensions = [...new Set([...coreLine.trustedFacts, ...decoyLine.trustedFacts].map((fact) => fact.key))].sort()
  const overlaps = dimensions.flatMap((dimension) => {
    const coreValues = valuesForDimension(coreLine, dimension)
    const decoyValues = valuesForDimension(decoyLine, dimension)
    if (!coreValues.length || !decoyValues.length) return []
    return [Object.freeze({ dimension, classification: dimension === decisiveDimension ? 'DECISIVE_DIMENSION_PRESERVED' as const : 'SHARED_NON_DECISIVE' as const,
      coreTrustedValues: Object.freeze(coreValues), decoyTrustedValues: Object.freeze(decoyValues) })]
  })
  const identity = { gameId: coreLine.gameId, core: coreLine.fingerprint, decoy: decoyLine.fingerprint, decisiveDimension, overlaps }
  const fingerprint = `investigation-pair:${stable(identity)}`
  return Object.freeze({ valid: true, pair: Object.freeze({ id: fingerprint, gameId: coreLine.gameId, coreLine: serializeInvestigationLine(coreLine),
    decoyLine: serializeInvestigationLine(decoyLine), decisiveDimension, overlaps: Object.freeze(overlaps), fingerprint, immutable: true }) })
}
