import { useRef, useState } from 'react'
import { gsap, motionOk, useGSAP } from '../../lib/motion'

type IntroSplashProps = Readonly<{ onComplete: () => void }>

export default function IntroSplash({ onComplete }: IntroSplashProps) {
  const root = useRef<HTMLDivElement>(null)
  const [leaving, setLeaving] = useState(false)

  // A bulb behind the door struggles, then holds; the button waits for the light.
  const { contextSafe } = useGSAP(() => {
    if (!motionOk()) return
    gsap.timeline()
      .set('.intro-poster', { opacity: 0 })
      .to('.intro-poster', { opacity: 0.5, duration: 0.04 }, 0.35)
      .to('.intro-poster', { opacity: 0.04, duration: 0.1 }, 0.42)
      .to('.intro-poster', { opacity: 0.8, duration: 0.04 }, 0.75)
      .to('.intro-poster', { opacity: 0.15, duration: 0.14 }, 0.83)
      .to('.intro-poster', { opacity: 1, duration: 0.06 }, 1.15)
      .fromTo('.intro-poster', { scale: 1.12 }, { scale: 1, duration: 2.6, ease: 'power3.out' }, 1.15)
      .from('.intro-enter', { scaleX: 0, duration: 0.5, ease: 'power4.out' }, 1.5)
  }, { scope: root })

  const enter = contextSafe(() => {
    if (leaving) return
    if (!motionOk()) { onComplete(); return }
    setLeaving(true)
    gsap.timeline({ onComplete })
      .to('.intro-cta', { opacity: 0, duration: 0.15 }, 0)
      .to('.intro-poster', { scale: 2.6, transformOrigin: '46% 34%', duration: 0.7, ease: 'power3.in' }, 0)
      .to('.intro-poster', { opacity: 0, duration: 0.25 }, 0.5)
  })

  return <div ref={root} className="intro-splash" role="dialog" aria-modal="true" aria-label="Introduzione A Cena Con Il Bugiardo">
    <img className="intro-poster" src="/intro-poster.webp" alt="" fetchPriority="high" />
    <h1 className="sr-only">A Cena Con Il Bugiardo. Verità, sospetto, inganno.</h1>
    <div className="intro-cta"><button className="action intro-enter" type="button" onClick={enter}>Entra</button></div>
  </div>
}
