import { useEffect, useState } from 'react'
import { loadStaffRoomPulse, setStageAudio } from '../../domain/game/game.pulse'

/** Regia control for the room screen sound: volume and mute, saved on the game so the stage device follows. */
export function StageAudioControl({ gameCode }: { gameCode: string }) {
  const [volume, setVolume] = useState<number | null>(null)
  const [muted, setMuted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void loadStaffRoomPulse(gameCode).then((result) => {
      if (!active) return
      // A secondary control: if the settings cannot be read it stays hidden instead of adding an alert to the Regia.
      if (result.ok) { setVolume(Math.round(result.value.audio.volume * 100)); setMuted(result.value.audio.muted) }
    })
    return () => { active = false }
  }, [gameCode])

  async function save(nextVolume: number, nextMuted: boolean) {
    setError(null)
    const result = await setStageAudio(gameCode, nextVolume / 100, nextMuted)
    if (result.ok) setMuted(nextMuted)
    else setError(result.error.userMessage)
  }

  if (volume === null) return null
  return <section className="regia-command-panel mt-6" aria-labelledby="stage-audio-title">
    <header className="regia-command-panel-header"><h2 id="stage-audio-title">Audio schermo sala</h2><span>{muted ? 'MUTO' : `${volume}%`}</span></header>
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <input type="range" min={0} max={100} step={5} value={volume} aria-label="Volume schermo sala" onChange={(event) => setVolume(Number(event.target.value))} onPointerUp={() => void save(volume, muted)} onKeyUp={() => void save(volume, muted)} />
      <button className="action" type="button" onClick={() => void save(volume, !muted)}>{muted ? 'Riattiva il suono' : 'Silenzia la sala'}</button>
    </div>
    {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
  </section>
}
