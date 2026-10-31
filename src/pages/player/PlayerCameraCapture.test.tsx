import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PlayerCameraCapture from './PlayerCameraCapture'

const getUserMedia = vi.fn()
const play = vi.fn()

function makeStream() {
  const stop = vi.fn()
  return { stream: { getTracks: () => [{ stop }] } as unknown as MediaStream, stop }
}

function renderCamera(onCancel = vi.fn()) {
  const fallbackInput = document.createElement('input')
  fallbackInput.type = 'file'
  const fallbackInputRef = { current: fallbackInput }
  return { ...render(<PlayerCameraCapture fallbackInputRef={fallbackInputRef} onUsePhoto={vi.fn()} onCancel={onCancel} />), fallbackInput }
}

async function waitForLive() { await waitFor(() => expect(screen.getByRole('button', { name: 'Scatta' })).toBeInTheDocument()) }

function mockCaptureCanvas() {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['photo'], { type: 'image/webp' })))
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, value: 640 })
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, value: 480 })
}

beforeEach(() => {
  getUserMedia.mockReset()
  play.mockReset().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play)
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:camera')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
})

afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('PlayerCameraCapture', () => {
  it('camera -> capture -> preview', async () => {
    const first = makeStream()
    getUserMedia.mockResolvedValue(first.stream)
    mockCaptureCanvas()
    renderCamera()
    await waitForLive()
    fireEvent.click(screen.getByRole('button', { name: 'Scatta' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Usa questa foto' })).toBeInTheDocument())
    expect(screen.getByAltText('Foto catturata per l\'avatar')).toBeInTheDocument()
    expect(first.stop).toHaveBeenCalledTimes(1)
  })

  it('preview -> Rifai reopens the camera with a new MediaStream', async () => {
    const first = makeStream()
    const second = makeStream()
    getUserMedia.mockResolvedValueOnce(first.stream).mockResolvedValueOnce(second.stream)
    mockCaptureCanvas()
    renderCamera()
    await waitForLive()
    fireEvent.click(screen.getByRole('button', { name: 'Scatta' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rifai' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Rifai' }))
    await waitForLive()
    expect(getUserMedia).toHaveBeenCalledTimes(2)
    expect(first.stop).toHaveBeenCalledTimes(1)
    expect(second.stop).not.toHaveBeenCalled()
    expect(screen.queryByAltText('Foto catturata per l\'avatar')).not.toBeInTheDocument()
  })

  it('captures again after Rifai and supports repeated retakes without leaks', async () => {
    const streams = [makeStream(), makeStream(), makeStream()]
    getUserMedia.mockResolvedValueOnce(streams[0].stream).mockResolvedValueOnce(streams[1].stream).mockResolvedValueOnce(streams[2].stream)
    mockCaptureCanvas()
    renderCamera()
    await waitForLive()
    fireEvent.click(screen.getByRole('button', { name: 'Scatta' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rifai' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Rifai' }))
    await waitForLive()
    fireEvent.click(screen.getByRole('button', { name: 'Scatta' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rifai' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Rifai' }))
    await waitForLive()
    fireEvent.click(screen.getByRole('button', { name: 'Scatta' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Usa questa foto' })).toBeInTheDocument())
    expect(getUserMedia).toHaveBeenCalledTimes(3)
    expect(streams[0].stop).toHaveBeenCalledTimes(1)
    expect(streams[1].stop).toHaveBeenCalledTimes(1)
    expect(streams[2].stop).toHaveBeenCalledTimes(1)
  })

  it('stops the active stream when Annulla is clicked after Rifai', async () => {
    const first = makeStream()
    const second = makeStream()
    getUserMedia.mockResolvedValueOnce(first.stream).mockResolvedValueOnce(second.stream)
    mockCaptureCanvas()
    const onCancel = vi.fn()
    renderCamera(onCancel)
    await waitForLive()
    fireEvent.click(screen.getByRole('button', { name: 'Scatta' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rifai' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Rifai' }))
    await waitForLive()
    fireEvent.click(screen.getByRole('button', { name: 'Annulla' }))
    expect(second.stop).toHaveBeenCalledTimes(1)
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('shows a local retake error when permission is denied during restart', async () => {
    const first = makeStream()
    getUserMedia.mockResolvedValueOnce(first.stream).mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'))
    mockCaptureCanvas()
    renderCamera()
    await waitForLive()
    fireEvent.click(screen.getByRole('button', { name: 'Scatta' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rifai' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Rifai' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Non riesco a riaprire la fotocamera.'))
    expect(screen.getByRole('button', { name: 'Riprova' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Scegli dalla galleria' })).toBeInTheDocument()
  })

  it('stops tracks on unmount and keeps the gallery fallback available', async () => {
    const first = makeStream()
    getUserMedia.mockResolvedValue(first.stream)
    const { unmount, fallbackInput } = renderCamera()
    const click = vi.spyOn(fallbackInput, 'click')
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled())
    unmount()
    expect(first.stop).toHaveBeenCalledTimes(1)

    getUserMedia.mockRejectedValue(new DOMException('denied', 'NotAllowedError'))
    const rendered = renderCamera()
    const fallbackClick = vi.spyOn(rendered.fallbackInput, 'click')
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Accesso alla fotocamera non consentito.'))
    fireEvent.click(screen.getByRole('button', { name: 'Scegli dalla galleria' }))
    expect(click).not.toHaveBeenCalled()
    expect(fallbackClick).toHaveBeenCalledTimes(1)
  })
})
