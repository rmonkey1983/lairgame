import type { ReactNode } from 'react'
import { Liar } from '../../components/common/Liar'
import { LineIcon, PlayerAvatar } from './PlayerVisualPrimitives'

type Props = Readonly<{
  phase: string
  progress?: string
  identity?: string
  avatarPath?: string | null
  secondaryMeta?: string
  children: ReactNode
  footer?: ReactNode
  secondary?: ReactNode
  className?: string
  onBack?: () => void
  progressPercent?: number
  phaseMood?: string
}>

export default function PlayerAppShell({ phase, progress, identity, avatarPath, secondaryMeta, children, footer, secondary, className = '', onBack, progressPercent = 50, phaseMood = '' }: Props) {
  const hasFooter = Boolean(secondary || footer)

  return <div className={`player-app-shell ${phaseMood} ${className}`.trim()}>
    <header className="player-app-header">
      {identity ? <PlayerAvatar name={identity} avatarPath={avatarPath} /> : onBack ? <button type="button" className="player-app-back" aria-label="Indietro" onClick={onBack}><LineIcon type="back" size={20} /></button> : null}
      <div className="player-app-titles">
        {(identity || secondaryMeta) && <div className="player-app-identity-chip">{identity && <strong>{identity}</strong>}{secondaryMeta && <span>{secondaryMeta}</span>}</div>}
        <p className="player-app-phase">{phase}</p>
      </div>
      {progress && <span className="player-app-meta">{progress}</span>}
    </header>
    <div className={`player-app-progress ${progressPercent > 0 ? '' : 'is-empty'}`} aria-hidden="true"><Liar nose={0} /><span style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }} /></div>
    <div className="player-app-main">{children}</div>
    {hasFooter && <footer className="player-app-footer">
      {secondary}
      {footer}
    </footer>}
  </div>
}
