import { useEffect, useState } from 'react'
import { ArrowRight, CardsThree, MagnifyingGlass, MaskHappy, Scales, UsersThree } from '@phosphor-icons/react'

type IntroSplashProps = Readonly<{ onComplete: () => void }>

const cards = [
  { label: 'Bugia', position: 'intro-card-left-top', icon: MaskHappy, description: 'Ciò che non viene detto' },
  { label: 'Sospetto', position: 'intro-card-left-bottom', icon: MagnifyingGlass, description: 'Cerca il dettaglio' },
  { label: 'Verità', position: 'intro-card-right-top', icon: Scales, description: 'Ogni storia ha un peso' },
  { label: 'Bluff', position: 'intro-card-right-middle', icon: CardsThree, description: 'Rischia la tua versione' },
  { label: 'Complice', position: 'intro-card-right-bottom', icon: UsersThree, description: 'Nessuno gioca da solo' },
] as const

export default function IntroSplash({ onComplete }: IntroSplashProps) {
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const mediaQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
    const updateMotionPreference = () => setReducedMotion(mediaQuery?.matches ?? false)
    updateMotionPreference()
    mediaQuery?.addEventListener?.('change', updateMotionPreference)
    return () => mediaQuery?.removeEventListener?.('change', updateMotionPreference)
  }, [])

  return <div className={`intro-splash ${reducedMotion ? 'is-reduced-motion' : ''}`} role="dialog" aria-label="Introduzione A Cena Con Il Bugiardo">
    <img className="intro-poster" src="/intro-poster.webp" alt="A Cena Con Il Bugiardo: verità, sospetto, inganno" />
    <div className="intro-splash-architecture" aria-hidden="true"><span className="intro-arch intro-arch-left" /><span className="intro-arch intro-arch-right" /><span className="intro-arch-glow" /></div>
    <div className="intro-splash-glow" aria-hidden="true" />
    <header className="intro-brand-lockup"><span className="intro-brand-rule" aria-hidden="true" /><p>A CENA CON IL</p><h1>BUGIARDO</h1><span className="intro-brand-tagline">Verità, sospetto, inganno.</span><span className="intro-brand-rule" aria-hidden="true" /></header>
    <div className="intro-network" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M8 26 C27 27, 28 35, 46 42 S72 25, 92 24" /><path d="M7 59 C26 58, 30 51, 49 49 S73 44, 94 45" /><path d="M9 29 C28 35, 31 66, 49 69 S76 66, 92 76" /><path d="M49 44 C61 53, 73 57, 94 61" /><path d="M52 62 C67 74, 74 78, 92 81" /><circle cx="27" cy="29" r=".55" /><circle cx="71" cy="28" r=".55" /><circle cx="31" cy="59" r=".55" /><circle cx="74" cy="57" r=".55" /><circle cx="68" cy="73" r=".55" /><circle cx="49" cy="49" r=".7" /></svg></div>
    <div className="intro-card-field" aria-label="Le dinamiche del gioco">{cards.map((card) => { const Icon = card.icon; return <div className={`intro-card ${card.position}`} key={card.label}><Icon size={22} weight="duotone" aria-hidden="true" /><span>{card.label}</span><small>{card.description}</small></div> })}</div>
    <div className="intro-splash-character-wrap"><div className="intro-character-halo" aria-hidden="true" /><img className="intro-splash-character" src="/paw-logo.png" alt="" /></div>
    <div className="intro-cta-wrap"><button className="intro-enter" type="button" onClick={onComplete}><span>ENTRA</span><ArrowRight size={25} weight="light" aria-hidden="true" /></button><p className="intro-cta-note">La cena sta per iniziare</p></div>
  </div>
}
