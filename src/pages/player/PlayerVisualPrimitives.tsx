import { useEffect, useState } from 'react'
import {
  ArrowCounterClockwise,
  ArrowLeft,
  CameraPlus,
  ChatsCircle,
  CheckCircle,
  CaretRight,
  Detective,
  Eye,
  FileMagnifyingGlass,
  Images,
  LockKey,
  MaskHappy,
  Pulse,
  SealCheck,
  SealQuestion,
  Stack,
  Strategy,
  UserCircle,
  UsersThree,
  type Icon,
  type IconWeight,
} from '@phosphor-icons/react'
import { getPlayerAvatarSignedUrl } from '../../domain/player/player.avatar'

export function PlayerAvatar({ name, size = 'md', avatarPath, src }: { name: string; size?: 'md' | 'lg'; avatarPath?: string | null; src?: string | null }) {
  const [signedAvatar, setSignedAvatar] = useState<{ path: string; url: string | null } | null>(null)
  useEffect(() => {
    let active = true
    if (!src && avatarPath) void getPlayerAvatarSignedUrl(avatarPath).then((url) => { if (active) setSignedAvatar({ path: avatarPath, url }) })
    return () => { active = false }
  }, [avatarPath, src])
  const displayUrl = src ?? (signedAvatar?.path === avatarPath ? signedAvatar?.url : null)
  return <span className={`player-avatar player-avatar-${size}`}>
    {displayUrl ? <img src={displayUrl} alt="" /> : <span aria-hidden="true">{name.trim().charAt(0).toUpperCase() || '?'}</span>}
  </span>
}

export function PlayerChoiceCard({ name, meta, avatarPath, selected, onSelect }: { name: string; meta?: string; avatarPath?: string | null; selected: boolean; onSelect: () => void }) {
  return <button type="button" className={`player-choice-card ${selected ? 'is-selected' : ''}`} aria-pressed={selected} onClick={onSelect}>
    <span className="choice-portrait"><PlayerAvatar name={name} avatarPath={avatarPath} /><i className="choice-nose" aria-hidden="true" /></span>
    <span className="player-choice-card-copy"><strong>{name}</strong>{meta && <small>{meta}</small>}</span>
    <span className="player-choice-card-mark" aria-hidden="true">{selected && <LineIcon type="check" weight="fill" size={18} />}</span>
  </button>
}

export function SegmentedConfidence({ name, value, onChange, disabled = false }: { disabled?: boolean; name: string; value: 'LOW' | 'MEDIUM' | 'HIGH' | null; onChange: (value: 'LOW' | 'MEDIUM' | 'HIGH') => void }) {
  return <div className="player-segmented-control" role="radiogroup" aria-label="Livello di sicurezza">
    {([['LOW', 'Poco'], ['MEDIUM', 'Abbastanza'], ['HIGH', 'Molto']] as const).map(([option, label]) => <label key={option} className={value === option ? 'is-selected' : ''}>
      <input aria-label={`${label} sicuro`} type="radio" name={name} checked={value === option} disabled={disabled} onChange={() => onChange(option)} />
      {label}
    </label>)}
  </div>
}

export type PlayerPhaseIcon = 'back' | 'discovery' | 'comparison' | 'pressure' | 'deliberation' | 'tableTheory' | 'evidence' | 'conversation' | 'finalVote' | 'reveal' | 'role' | 'check'
export type PlayerUtilityIcon = 'camera' | 'gallery' | 'profile' | 'evidenceArchive' | 'voteLocked' | 'reset' | 'success' | 'chevron'
export type PlayerIconName = PlayerPhaseIcon | PlayerUtilityIcon

const playerIcons: Record<PlayerIconName, Icon> = {
  back: ArrowLeft,
  discovery: Eye,
  comparison: UsersThree,
  pressure: Pulse,
  deliberation: Strategy,
  tableTheory: Detective,
  evidence: FileMagnifyingGlass,
  conversation: ChatsCircle,
  finalVote: SealCheck,
  reveal: SealQuestion,
  role: MaskHappy,
  check: CheckCircle,
  camera: CameraPlus,
  gallery: Images,
  profile: UserCircle,
  evidenceArchive: Stack,
  voteLocked: LockKey,
  reset: ArrowCounterClockwise,
  success: CheckCircle,
  chevron: CaretRight,
}

export function LineIcon({ type, weight = 'regular', size = 22 }: { type: PlayerIconName; weight?: IconWeight; size?: number }) {
  const IconComponent = playerIcons[type]
  return <IconComponent className="player-line-icon" size={size} weight={weight} aria-hidden="true" />
}
