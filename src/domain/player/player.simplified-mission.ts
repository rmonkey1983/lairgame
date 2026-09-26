import type { PlayerMissionType } from './player.missions'

export type SimplifiedMissionKind = 'PROMPT' | 'INFORMATION' | 'DOUBT'

const mapping: Readonly<Record<PlayerMissionType, SimplifiedMissionKind>> = {
  OBSERVE_PLAYER: 'PROMPT',
  VERIFY_STATEMENT: 'DOUBT',
  GAIN_TRUST: 'PROMPT',
  SHARE_INFORMATION: 'INFORMATION',
  WITHHOLD_INFORMATION: 'INFORMATION',
  QUESTION_PLAYER: 'PROMPT',
  PROTECT_PLAYER: 'PROMPT',
  INFLUENCE_PLAYER: 'PROMPT',
  FORM_ALLIANCE: 'PROMPT',
  CHANGE_THEORY: 'DOUBT',
}

export function getSimplifiedMissionKind(type: PlayerMissionType): SimplifiedMissionKind {
  return mapping[type]
}

export function getSimplifiedMissionLabel(type: PlayerMissionType): string {
  const kind = getSimplifiedMissionKind(type)
  return kind === 'PROMPT' ? 'Parla' : kind === 'INFORMATION' ? 'Informazione' : 'Dubbio'
}
