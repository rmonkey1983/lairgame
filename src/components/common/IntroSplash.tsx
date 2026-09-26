import { useEffect, useState } from 'react'

type IntroSplashProps = Readonly<{
  onComplete: () => void
}>

const words = [
  { text: 'BUGIA', x: '9%', y: '18%', dx: '-34px', dy: '-18px', rotate: '-8deg', scale: '.86', delay: '.8s', depth: 'far' },
  { text: 'VERITÀ', x: '72%', y: '13%', dx: '28px', dy: '-22px', rotate: '7deg', scale: '.7', delay: '1.05s', depth: 'far' },
  { text: 'SOSPETTO', x: '2%', y: '42%', dx: '-42px', dy: '6px', rotate: '-5deg', scale: '.72', delay: '1.25s', depth: 'near' },
  { text: 'DUBBIO', x: '75%', y: '34%', dx: '35px', dy: '-4px', rotate: '9deg', scale: '.92', delay: '.9s', depth: 'behind' },
  { text: 'ALLEANZA', x: '4%', y: '72%', dx: '-25px', dy: '24px', rotate: '-10deg', scale: '.68', delay: '1.45s', depth: 'far' },
  { text: 'TRADIMENTO', x: '64%', y: '77%', dx: '40px', dy: '30px', rotate: '8deg', scale: '.64', delay: '1.6s', depth: 'far' },
  { text: 'BLUFF', x: '18%', y: '84%', dx: '-18px', dy: '34px', rotate: '5deg', scale: '.82', delay: '1.1s', depth: 'near' },
  { text: 'INDIZIO', x: '78%', y: '59%', dx: '34px', dy: '12px', rotate: '-6deg', scale: '.78', delay: '1.3s', depth: 'near' },
  { text: 'COMPLICE', x: '23%', y: '8%', dx: '-22px', dy: '-28px', rotate: '-4deg', scale: '.58', delay: '1.7s', depth: 'behind' },
  { text: 'ACCUSA', x: '56%', y: '88%', dx: '20px', dy: '38px', rotate: '-7deg', scale: '.74', delay: '1.5s', depth: 'near' },
] as const

export default function IntroSplash({ onComplete }: IntroSplashProps) {
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const mediaQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
    const updateMotionPreference = () => setReducedMotion(mediaQuery?.matches ?? false)
    updateMotionPreference()
    mediaQuery?.addEventListener?.('change', updateMotionPreference)
    const timer = window.setTimeout(onComplete, mediaQuery?.matches ? 700 : 5000)
    return () => {
      window.clearTimeout(timer)
      mediaQuery?.removeEventListener?.('change', updateMotionPreference)
    }
  }, [onComplete])

  return <div className={`intro-splash ${reducedMotion ? 'is-reduced-motion' : ''}`} role="dialog" aria-label="Introduzione A Cena Con Il Bugiardo">
    <div className="intro-splash-glow" aria-hidden="true" />
    <div className="intro-splash-word-field" aria-hidden="true">
      {words.map((word) => <span
        className={`intro-word intro-word-${word.depth}`}
        key={word.text}
        style={{ '--word-x': word.x, '--word-y': word.y, '--word-dx': word.dx, '--word-dy': word.dy, '--word-rotate': word.rotate, '--word-scale': word.scale, '--word-delay': word.delay } as React.CSSProperties}
      ><span>{word.text}</span></span>)}
    </div>
    <div className="intro-splash-center">
      <div className="intro-splash-character-wrap">
        <img className="intro-splash-character" src="/paw-logo.png" alt="" />
      </div>
      <div className="intro-splash-title" aria-label="A Cena Con Il Bugiardo">
        <span>A CENA CON</span>
        <strong>IL BUGIARDO</strong>
      </div>
      <p className="intro-splash-copy">Qui tutti hanno qualcosa da nascondere.</p>
    </div>
    <button className="intro-splash-skip" type="button" onClick={onComplete}>Salta intro</button>
  </div>
}
