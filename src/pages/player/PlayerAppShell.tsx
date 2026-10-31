import type { ReactNode } from 'react'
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
      <div className="player-app-phase-wrap">
        {identity ? <PlayerAvatar name={identity} avatarPath={avatarPath} /> : onBack ? <button type="button" className="player-app-back" aria-label="Indietro" onClick={onBack}><LineIcon type="back" size={20} /></button> : <span className="player-app-back-placeholder" aria-hidden="true" />}
        <p className="player-app-phase">{phase}</p>
      </div>
      <div className="player-app-meta">
        {progress && <span>{progress}</span>}
      </div>
    </header>
    <div className="player-app-progress" aria-hidden="true"><span style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }} /></div>
    {(identity || secondaryMeta) && <div className="player-app-identity-chip">{identity && <span>{identity}</span>}{secondaryMeta && <span>{secondaryMeta}</span>}</div>}
    <main className="player-app-main">{children}</main>
    {hasFooter && <footer className="player-app-footer">
      {secondary}
      {footer}
    </footer>}
  </div>
}
