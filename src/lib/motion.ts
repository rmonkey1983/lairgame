import gsap from 'gsap'
import { useGSAP } from '@gsap/react'

gsap.registerPlugin(useGSAP)

/** False for reduced motion (and where the preference cannot be read): the final state is shown at once. */
export function motionOk(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: no-preference)').matches
}

export { gsap, useGSAP }
