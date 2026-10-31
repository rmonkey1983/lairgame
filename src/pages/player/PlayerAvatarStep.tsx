import { useEffect, useRef, useState } from 'react'
import { uploadMyPlayerAvatar, preparePlayerAvatar } from '../../domain/player/player.avatar'
import type { PlayerJoinState } from '../../domain/player/player.join'
import { LineIcon, PlayerAvatar } from './PlayerVisualPrimitives'
import PlayerCameraCapture from './PlayerCameraCapture'

type Props = Readonly<{
  gameCode: string
  join: PlayerJoinState
  onComplete: (avatarPath: string | null) => void
  initialAvatarPath?: string | null
}>

export default function PlayerAvatarStep({ gameCode, join, onComplete, initialAvatarPath = null }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [preparedFile, setPreparedFile] = useState<Blob | null>(null)
  const [avatarPath, setAvatarPath] = useState<string | null>(initialAvatarPath)
  const [processing, setProcessing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cameraOpen, setCameraOpen] = useState(false)

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }, [previewUrl])

  async function handleFile(file: File | undefined) {
    if (!file) return
    setProcessing(true)
    setError(null)
    try {
      const prepared = await preparePlayerAvatar(file)
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      setPreparedFile(prepared)
      setPreviewUrl(URL.createObjectURL(prepared))
    } catch {
      setError('Non riesco a preparare questa foto. Prova con un’altra immagine.')
    } finally { setProcessing(false) }
  }

  async function handleUsePhoto() {
    if (!preparedFile || uploading) return
    setUploading(true)
    setError(null)
    const result = await uploadMyPlayerAvatar({ gameCode, gameId: join.game_id, playerId: join.player_id, file: preparedFile })
    if (result.ok) {
      setAvatarPath(result.value.avatarPath)
      onComplete(result.value.avatarPath)
    } else setError(result.error.userMessage)
    setUploading(false)
  }

  function skip() { onComplete(avatarPath) }

  return <section className="player-avatar-step" aria-labelledby="avatar-step-title">
    <p className="player-overline">Profilo</p>
    <h2 id="avatar-step-title" className="player-profile-question">COME VUOI FARTI RICONOSCERE?</h2>
    <p className="player-avatar-copy">Una foto aiuta il tavolo a riconoscerti. È facoltativa.</p>
    <div className="player-avatar-preview-wrap">
      <PlayerAvatar name={join.nickname} src={previewUrl} avatarPath={avatarPath} size="lg" />
    </div>
    {processing && <p className="mt-4 text-muted" role="status">Preparo la foto…</p>}
    {!previewUrl && !processing && <div className="player-avatar-actions">
      <button className="action" type="button" onClick={() => setCameraOpen(true)}><LineIcon type="camera" />Scatta una foto</button>
      <label className="action action-secondary" htmlFor="player-avatar-gallery"><LineIcon type="gallery" />Scegli dalla galleria</label>
      <button className="player-avatar-skip" type="button" onClick={skip}>Salta per ora</button>
    </div>}
    <input ref={cameraRef} id="player-avatar-camera" className="sr-only" type="file" accept="image/*" capture="user" aria-label="Scatta una foto avatar" disabled={processing || uploading} onChange={(event) => { setCameraOpen(false); void handleFile(event.target.files?.[0]); event.target.value = '' }} />
    <input ref={galleryRef} id="player-avatar-gallery" className="sr-only" type="file" accept="image/*" aria-label="Scegli dalla galleria" disabled={processing || uploading} onChange={(event) => { void handleFile(event.target.files?.[0]); event.target.value = '' }} />
    {previewUrl && <div className="player-avatar-actions">
      <button className="action" type="button" onClick={() => void handleUsePhoto()} disabled={uploading}>{uploading ? 'Caricamento…' : 'Usa questa foto'}</button>
      <button className="action action-secondary" type="button" onClick={() => { setPreparedFile(null); setPreviewUrl(null); setCameraOpen(true) }} disabled={uploading}>Cambia foto</button>
      <button className="player-avatar-skip" type="button" onClick={skip} disabled={uploading}>Salta per ora</button>
    </div>}
    {error && <p className="player-avatar-error" role="alert">{error}</p>}
    {cameraOpen && <PlayerCameraCapture fallbackInputRef={cameraRef} onUsePhoto={(file) => { setCameraOpen(false); void handleFile(file) }} onCancel={() => setCameraOpen(false)} />}
  </section>
}
