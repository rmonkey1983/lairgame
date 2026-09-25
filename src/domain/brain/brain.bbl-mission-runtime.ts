import type { AuthoritativeGamePackageV2 } from './brain.authoritative-contract-v2'
import type { MissionInstance, MissionType, GamePhase } from './brain.types'
import type { ScenarioMissionBlueprintEntry } from '../scenario/scenario.mission-blueprint'
import type { ScenarioMissionBlueprint } from '../scenario/scenario.mission-blueprint'
import type { ScenarioRole } from '../scenario/scenario.types'

export type BblMissionRuntimeViolation =
  | 'PACKAGE_INVALID' | 'MISSION_UNKNOWN' | 'GAME_MISMATCH' | 'ROLE_NOT_ELIGIBLE'
  | 'PHASE_NOT_ALLOWED' | 'TARGET_REQUIRED' | 'TARGET_INVALID' | 'TARGET_GAME_MISMATCH'
  | 'MISSION_NOT_RUNTIME_SAFE'

export type BblMissionRuntimeResult = Readonly<
  | { valid: true; mission: MissionInstance; blueprintEntry: ScenarioMissionBlueprintEntry }
  | { valid: false; violations: readonly BblMissionRuntimeViolation[] }
>

const phaseMap: Readonly<Record<string, GamePhase>> = { DISCOVERY: 'INVESTIGATION', COMPARISON: 'INVESTIGATION', PRESSURE: 'DOUBT', DELIBERATION: 'FINAL_THEORY' }
const allowedTypes = new Set<MissionType>(['OBSERVE_PLAYER', 'VERIFY_STATEMENT', 'GAIN_TRUST', 'SHARE_INFORMATION', 'QUESTION_PLAYER', 'PROTECT_PLAYER', 'INFLUENCE_PLAYER', 'FORM_ALLIANCE', 'CHANGE_THEORY'])
const freeze = <T>(value: T): T => Object.freeze(value)

/** Adapts one frozen blueprint entry into the existing MissionInstance contract.
 * It does not insert or activate runtime state. Activation remains the v0.19 proposal path. */
export function instantiateBblScenarioMission(input: Readonly<{
  package: AuthoritativeGamePackageV2
  missionBlueprint: ScenarioMissionBlueprint
  missionSemanticId: string
  player: Readonly<{ playerId: string; gameId: string; role: ScenarioRole; tableId?: string }>
  target?: Readonly<{ playerId: string; gameId: string }>
  targetTable?: Readonly<{ tableId: string; gameId: string }>
  currentPhase: string
}>): BblMissionRuntimeResult {
  const violations: BblMissionRuntimeViolation[] = []
  const pkg = input?.package
  if (!pkg || pkg.sourceKind !== 'BBL_SCENARIO' || pkg.status !== 'READY_FOR_PUBLICATION') violations.push('PACKAGE_INVALID')
  if (!input?.missionBlueprint || input.missionBlueprint.gameId !== input?.player?.gameId || (pkg?.sourcePayload.sourceKind === 'BBL_SCENARIO' && input.missionBlueprint.fingerprint !== pkg.sourcePayload.scenarioMissionBlueprintRef.blueprintFingerprint)) violations.push('PACKAGE_INVALID')
  const entry = input?.missionBlueprint?.entries.find((candidate) => candidate.semanticMissionId === input?.missionSemanticId)
  if (!entry) violations.push('MISSION_UNKNOWN')
  if (pkg && input?.player?.gameId !== pkg.gameId) violations.push('GAME_MISMATCH')
  if (entry && !entry.eligibleRoles.includes(input.player.role)) violations.push('ROLE_NOT_ELIGIBLE')
  const phase = entry ? phaseMap[entry.allowedPhase] : undefined
  const current = phaseMap[input?.currentPhase ?? ''] ?? input?.currentPhase
  if (entry && (!phase || phase !== current)) violations.push('PHASE_NOT_ALLOWED')
  if (entry?.targetType === 'PLAYER' && !input?.target) violations.push('TARGET_REQUIRED')
  if (entry?.targetType === 'PLAYER' && input?.target && input.target.playerId === input.player.playerId) violations.push('TARGET_INVALID')
  if (entry?.targetType === 'TABLE' && !input?.targetTable) violations.push('TARGET_REQUIRED')
  if (entry?.targetType === 'TABLE' && input?.targetTable && input.targetTable.tableId.trim() === '') violations.push('TARGET_INVALID')
  if (entry?.targetType === 'TABLE' && input?.targetTable && input.targetTable.gameId !== input.player.gameId) violations.push('TARGET_GAME_MISMATCH')
  if (entry?.targetType === 'TABLE' && input?.targetTable && input.player.tableId && input.targetTable.tableId === input.player.tableId) violations.push('TARGET_INVALID')
  if (entry?.targetType === 'NONE' && (input?.target || input?.targetTable)) violations.push('TARGET_INVALID')
  if (entry?.targetType === 'PLAYER' && input?.targetTable) violations.push('TARGET_INVALID')
  if (entry?.targetType === 'TABLE' && input?.target) violations.push('TARGET_INVALID')
  if (input?.target && input.target.gameId !== input.player.gameId) violations.push('TARGET_GAME_MISMATCH')
  if (entry && !allowedTypes.has(entry.missionType)) violations.push('MISSION_NOT_RUNTIME_SAFE')
  if (violations.length || !entry || !phase) return freeze({ valid: false, violations: freeze([...new Set(violations)]) })
  const mission: MissionInstance = freeze({ missionId: entry.semanticMissionId, type: entry.missionType, playerId: input.player.playerId, ...(input.target ? { targetPlayerId: input.target.playerId } : {}), ...(input.targetTable ? { targetTableId: input.targetTable.tableId } : {}), phase, status: 'PROPOSED', exposureLevel: 'low' })
  return freeze({ valid: true, mission, blueprintEntry: entry })
}
