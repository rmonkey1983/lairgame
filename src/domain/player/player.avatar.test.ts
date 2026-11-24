import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { preparePlayerAvatar } from './player.avatar'

vi.mock('../../lib/supabase/player-client', () => ({ playerSupabaseClient: null }))

const close = vi.fn()
const drawImage = vi.fn()
beforeEach(() => {
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 800, height: 600, close }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks() })

describe('preparePlayerAvatar', () => {
  const file = new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })

  it('crops to a square and compresses to the Storage size limit', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementationOnce((callback) => callback(new Blob([new Uint8Array(300_001)], { type: 'image/webp' })))
      .mockImplementationOnce((callback) => callback(new Blob(['small'], { type: 'image/webp' })))
    const blob = await preparePlayerAvatar(file)
    expect(blob.type).toBe('image/webp')
    expect(blob.size).toBeLessThanOrEqual(300_000)
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 100, 0, 600, 600, 0, 0, 512, 512)
    expect(close).toHaveBeenCalledOnce()
  })

  it('rejects a photo that remains larger than the bucket allows', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob([new Uint8Array(300_001)], { type: 'image/webp' })))
    await expect(preparePlayerAvatar(file)).rejects.toThrow('IMAGE_PROCESSING_FAILED')
  })

  it('rejects a browser encoder fallback that is not WebP', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['png'], { type: 'image/png' })))
    await expect(preparePlayerAvatar(file)).rejects.toThrow('IMAGE_PROCESSING_FAILED')
  })

  it('falls back to JPEG when the browser cannot encode WebP', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => callback(new Blob(['x'], { type: type === 'image/jpeg' ? 'image/jpeg' : 'image/png' })))
    expect((await preparePlayerAvatar(file)).type).toBe('image/jpeg')
  })

  it('releases the decoded bitmap when canvas drawing fails', async () => {
    drawImage.mockImplementationOnce(() => { throw new Error('DRAW_FAILED') })
    await expect(preparePlayerAvatar(file)).rejects.toThrow('DRAW_FAILED')
    expect(close).toHaveBeenCalledOnce()
  })
})
