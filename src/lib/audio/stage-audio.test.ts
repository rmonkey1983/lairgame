import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NarratorLine } from '../../domain/narrator/narrator.lines'
import { createStageAudio } from './stage-audio'

type Listener = () => void
class FakeAudio {
  static instances: FakeAudio[] = []
  static reject = false
  static missing = new Set<string>()
  src: string
  volume = 1
  loop = false
  currentTime = 0
  preload = ''
  paused = true
  plays = 0
  private listeners = new Map<string, Listener[]>()
  constructor(src: string) { this.src = src; FakeAudio.instances.push(this) }
  play() {
    if (FakeAudio.reject || FakeAudio.missing.has(this.src)) return Promise.reject(new Error('blocked'))
    this.plays += 1; this.paused = false; return Promise.resolve()
  }
  pause() { this.paused = true }
  addEventListener(type: string, listener: Listener) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]) }
  removeEventListener(type: string, listener: Listener) { this.listeners.set(type, (this.listeners.get(type) ?? []).filter((item) => item !== listener)) }
  emit(type: string) { for (const listener of this.listeners.get(type) ?? []) listener() }
}

const manifest = { cues: { act: 'sfx/act.mp3', evidence: 'sfx/evidence.mp3', verdict: 'sfx/verdict.mp3', tick: 'sfx/tick.mp3', reveal: 'sfx/reveal.mp3' }, music: { comparison: 'music/comparison.mp3' } }
const voiced: NarratorLine = { id: 'vote_open.1', event: 'vote_open', text: 'Il voto è aperto.', audio: 'vote_open.1.mp3' }
const tableLine: NarratorLine = { id: 'table_quiet.1', event: 'table_quiet', text: 'Tavolo {tavolo}, silenzio.', audio: 'table_quiet.1.mp3' }

async function ready() {
  const audio = createStageAudio({ manifestUrl: '/audio/manifest.json', createAudio: (src) => new FakeAudio(src) as unknown as HTMLAudioElement })
  await audio.preload()
  expect(await audio.unlock()).toBe(true)
  return audio
}
const bySrc = (src: string) => FakeAudio.instances.filter((item) => item.src.endsWith(src))

beforeEach(() => {
  FakeAudio.instances = []; FakeAudio.reject = false; FakeAudio.missing = new Set()
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(manifest) })))
})
afterEach(() => vi.unstubAllGlobals())

describe('createStageAudio', () => {
  it('stays silent and never throws before a user gesture unlocks it', async () => {
    const audio = createStageAudio({ manifestUrl: '/audio/manifest.json', createAudio: (src) => new FakeAudio(src) as unknown as HTMLAudioElement })
    await audio.preload()
    audio.playCue('act')
    audio.playMusic('comparison')
    await audio.speak(voiced)
    expect(FakeAudio.instances.every((item) => item.plays === 0)).toBe(true)
    expect(audio.unlocked).toBe(false)
  })

  it('stays locked when the browser rejects playback', async () => {
    FakeAudio.reject = true
    const audio = createStageAudio({ manifestUrl: '/audio/manifest.json', createAudio: (src) => new FakeAudio(src) as unknown as HTMLAudioElement })
    expect(await audio.unlock()).toBe(false)
    expect(audio.unlocked).toBe(false)
  })

  it('resolves at once for a line without a voice file', async () => {
    const audio = await ready()
    const before = FakeAudio.instances.length
    await audio.speak({ id: 'tie.1', event: 'tie', text: 'Pareggio.' })
    expect(FakeAudio.instances.length).toBe(before)
  })

  it('resolves without throwing when a voice file is missing', async () => {
    const audio = await ready()
    FakeAudio.missing.add('/audio/voice/vote_open.1.mp3')
    await expect(audio.speak(voiced)).resolves.toBeUndefined()
  })

  it('uses the per-table voice file for lines that name a table', async () => {
    const audio = await ready()
    const speaking = audio.speak(tableLine, 4)
    const voice = bySrc('voice/table_quiet.1-t4.mp3')[0]!
    voice.emit('ended')
    await speaking
    expect(voice.plays).toBe(1)
  })

  it('ducks the music while the narrator speaks and restores it after', async () => {
    const audio = await ready()
    audio.setVolume(1)
    audio.playMusic('comparison')
    const music = bySrc('music/comparison.mp3')[0]!
    expect(music.volume).toBeCloseTo(0.6)
    const speaking = audio.speak(voiced)
    expect(music.volume).toBeCloseTo(0.3)
    bySrc('voice/vote_open.1.mp3')[0]!.emit('ended')
    await speaking
    expect(music.volume).toBeCloseTo(0.6)
  })

  it('mutes music and cues', async () => {
    const audio = await ready()
    audio.playMusic('comparison')
    audio.setMuted(true)
    expect(bySrc('music/comparison.mp3')[0]!.volume).toBe(0)
    audio.playCue('act')
    expect(bySrc('sfx/act.mp3')[0]!.plays).toBe(0)
  })
})
