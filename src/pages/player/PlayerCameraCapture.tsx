import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

type Props = Readonly<{
  fallbackInputRef: RefObject<HTMLInputElement | null>
  onUsePhoto: (file: File) => void
  onCancel: () => void
}>

type CameraState = 'starting' | 'live' | 'capturing' | 'captured' | 'error' | 'unavailable'

export default function PlayerCameraCapture({ fallbackInputRef, onUsePhoto, onCancel }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const mountedRef = useRef(true)
  const restartRef = useRef(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<CameraState>('starting')
  const [capturedFile, setCapturedFile] = useState<File | null>(null)
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null)
  const [cameraError, setCameraError] = useState('Accesso alla fotocamera non consentito.')

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  useEffect(() => {
    mountedRef.current = true
    dialogRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') closeCamera() }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      mountedRef.current = false
      document.removeEventListener('keydown', onKeyDown)
      stopStream()
    }
    // The dialog owns one camera lifecycle; stream cleanup is intentionally tied to its unmount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopStream])

  useEffect(() => {
    if (state !== 'starting') return
    let cancelled = false

    async function openStream() {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setState('unavailable')
        return
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
        if (cancelled || !mountedRef.current) { stream.getTracks().forEach((track) => track.stop()); return }
        streamRef.current = stream
        const video = videoRef.current
        if (!video) {
          stopStream()
          setCameraError('Non riesco a riaprire la fotocamera.')
          setState('error')
          return
        }
        video.srcObject = stream
        if (typeof video.play === 'function') await video.play()
        if (cancelled || !mountedRef.current) { stream.getTracks().forEach((track) => track.stop()); return }
        setState('live')
      } catch {
        if (cancelled || !mountedRef.current) return
        stopStream()
        setCameraError(restartRef.current ? 'Non riesco a riaprire la fotocamera.' : 'Accesso alla fotocamera non consentito.')
        setState('error')
      }
    }

    void openStream()
    return () => {
      cancelled = true
    }
  }, [state, stopStream])

  function closeCamera() {
    stopStream()
    onCancel()
  }

  function retryCamera() {
    restartRef.current = true
    setState('starting')
  }

  function retake() {
    restartRef.current = true
    stopStream()
    setCapturedFile(null)
    setCapturedUrl(null)
    setState('starting')
  }

  async function capture() {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || state !== 'live') return
    setState('capturing')
    const width = video.videoWidth || 512
    const height = video.videoHeight || 512
    const side = Math.min(width, height)
    const sourceX = (width - side) / 2
    const sourceY = (height - side) / 2
    canvas.width = 512
    canvas.height = 512
    const context = canvas.getContext('2d')
    if (!context) { stopStream(); setCameraError('Scatto non riuscito. Riprova.'); setState('error'); return }
    context.drawImage(video, sourceX, sourceY, side, side, 0, 0, 512, 512)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', .9))
    if (!mountedRef.current) { stopStream(); return }
    if (!blob) { stopStream(); setCameraError('Scatto non riuscito. Riprova.'); setState('error'); return }
    // Safari ignores the requested WebP type: keep the type actually produced.
    const file = new File([blob], blob.type === 'image/webp' ? 'camera-capture.webp' : 'camera-capture.png', { type: blob.type || 'image/webp' })
    stopStream()
    const nextUrl = URL.createObjectURL(file)
    setCapturedFile(file)
    setCapturedUrl(nextUrl)
    setState('captured')
  }

  function chooseFallback() { stopStream(); fallbackInputRef.current?.click() }

  useEffect(() => {
    if (!capturedUrl) return () => undefined
    return () => { URL.revokeObjectURL(capturedUrl) }
  }, [capturedUrl])

  return <div className="player-camera-backdrop" role="presentation">
    <div className="player-camera-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="player-camera-title" tabIndex={-1}>
      <header className="player-camera-header"><div><h2 id="player-camera-title">La tua foto</h2></div><button className="player-camera-close" type="button" onClick={closeCamera} aria-label="Chiudi fotocamera">×</button></header>
      <div className={`player-camera-stage ${state === 'captured' ? 'is-captured' : ''}`}>
        {state !== 'captured' && <><video ref={videoRef} className="player-camera-video" autoPlay muted playsInline aria-label="Anteprima fotocamera" /><div className="player-camera-crop" aria-hidden="true" /></>}
        {state === 'captured' && capturedUrl && <img className="player-camera-captured" src={capturedUrl} alt="Foto catturata per l’avatar" />}
        {state === 'starting' && <p className="player-camera-status" role="status">Attivo la fotocamera…</p>}
        {state === 'capturing' && <p className="player-camera-status" role="status">Scatto in corso…</p>}
        {state === 'error' && <p className="player-camera-status player-camera-status-error" role="alert">{cameraError}</p>}
        {state === 'unavailable' && <p className="player-camera-status" role="status">Fotocamera non disponibile su questo dispositivo.</p>}
      </div>
      <div className="player-camera-actions">
        {state === 'live' && <button className="action" type="button" onClick={() => void capture()}>Scatta</button>}
        {state === 'captured' && <><button className="action" type="button" onClick={() => capturedFile && onUsePhoto(capturedFile)}>Usa questa foto</button><button className="action action-secondary" type="button" onClick={retake}>Rifai</button></>}
        {(state === 'error' || state === 'unavailable') && <><button className="action" type="button" onClick={retryCamera}>Riprova</button><button className="action action-secondary" type="button" onClick={chooseFallback}>Scegli dalla galleria</button></>}
        <button className="player-avatar-skip" type="button" onClick={closeCamera}>Annulla</button>
      </div>
      <canvas ref={canvasRef} className="sr-only" aria-hidden="true" />
    </div>
  </div>
}
