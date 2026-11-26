import type { NarrativePhase } from '../../domain/game/game.types'
import type { NarratorLine } from '../../domain/narrator/narrator.lines'

/** Room screen only: phones never play audio (spec §3). */
export type StageCue = 'act' | 'evidence' | 'verdict' | 'tick' | 'reveal'
type Manifest = { cues: Partial<Record<StageCue, string>>; music: Partial<Record<NarrativePhase, string>> }

export interface StageAudio {
  readonly unlocked: boolean
  unlock(): Promise<boolean>
  preload(): Promise<void>
  playCue(cue: StageCue): void
  playMusic(phase: NarrativePhase): void
  speak(line: NarratorLine, tableNumber?: number): Promise<void>
  setVolume(volume: number): void
  setMuted(muted: boolean): void
  dispose(): void
}

const MUSIC_LEVEL = 0.6
const DUCK_LEVEL = 0.3
const ignore = () => undefined

export function createStageAudio(options: { manifestUrl: string; createAudio?: (src: string) => HTMLAudioElement }): StageAudio {
  const createAudio = options.createAudio ?? ((src: string) => new Audio(src))
  const base = options.manifestUrl.slice(0, options.manifestUrl.lastIndexOf('/') + 1)
  let manifest: Manifest | null = null
  let unlocked = false
  let master = 0.8
  let muted = false
  let ducked = false
  const cues = new Map<StageCue, HTMLAudioElement>()
  const music = new Map<NarrativePhase, HTMLAudioElement>()
  let currentMusic: HTMLAudioElement | null = null
  const voices = new Set<HTMLAudioElement>()

  const musicVolume = () => muted ? 0 : master * (ducked ? DUCK_LEVEL : MUSIC_LEVEL)
  const applyVolumes = () => {
    if (currentMusic) currentMusic.volume = musicVolume()
    for (const voice of voices) voice.volume = muted ? 0 : master
  }

  async function preload() {
    if (manifest) return
    try {
      const response = await fetch(options.manifestUrl)
      manifest = response.ok ? await response.json() as Manifest : { cues: {}, music: {} }
    } catch { manifest = { cues: {}, music: {} } }
    for (const [cue, path] of Object.entries(manifest.cues) as [StageCue, string][]) { const element = createAudio(base + path); element.preload = 'auto'; cues.set(cue, element) }
    for (const [phase, path] of Object.entries(manifest.music) as [NarrativePhase, string][]) { const element = createAudio(base + path); element.preload = 'auto'; element.loop = true; music.set(phase, element) }
  }

  return {
    get unlocked() { return unlocked },
    async unlock() {
      await preload()
      const probe = cues.get('tick') ?? [...cues.values()][0]
      if (!probe) { unlocked = true; return true }
      const volume = probe.volume
      probe.volume = 0
      try { await probe.play(); probe.pause(); probe.currentTime = 0; unlocked = true } catch { unlocked = false }
      probe.volume = volume
      return unlocked
    },
    preload,
    playCue(cue) {
      const element = cues.get(cue)
      if (!unlocked || muted || !element) return
      element.currentTime = 0
      element.volume = master
      element.play().catch(ignore)
    },
    playMusic(phase) {
      if (!unlocked) return
      const next = music.get(phase) ?? null
      if (currentMusic && currentMusic !== next) currentMusic.pause()
      currentMusic = next
      if (!next) return
      next.volume = musicVolume()
      next.play().catch(ignore)
    },
    speak(line, tableNumber) {
      if (!unlocked || !line.audio) return Promise.resolve()
      const file = tableNumber !== undefined && line.text.includes('{tavolo}') ? line.audio.replace(/\.mp3$/, `-t${tableNumber}.mp3`) : line.audio
      const voice = createAudio(`${base}voice/${file}`)
      voices.add(voice)
      voice.volume = muted ? 0 : master
      ducked = true
      applyVolumes()
      return new Promise<void>((resolve) => {
        const done = () => {
          voice.removeEventListener('ended', done)
          voice.removeEventListener('error', done)
          voices.delete(voice)
          ducked = voices.size > 0
          applyVolumes()
          resolve()
        }
        voice.addEventListener('ended', done)
        voice.addEventListener('error', done)
        voice.play().catch(done)
      })
    },
    setVolume(volume) { master = Math.min(1, Math.max(0, volume)); applyVolumes() },
    setMuted(value) { muted = value; applyVolumes() },
    dispose() {
      currentMusic?.pause()
      for (const element of [...cues.values(), ...music.values(), ...voices]) element.pause()
      voices.clear()
    },
  }
}
