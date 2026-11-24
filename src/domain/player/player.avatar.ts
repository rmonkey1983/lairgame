import { appError, fail, ok, type AppErrorCode, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { playerSupabaseClient } from '../../lib/supabase/player-client'

export type PlayerAvatarRecord = Readonly<{
  playerId: string
  displayName: string
  tableNumber: number | null
  avatarPath: string | null
}>

function mapError(error: { message: string }): Result<never> {
  const messages: Record<string, { code: AppErrorCode; userMessage: string }> = {
    AUTH_ANONYMOUS_REQUIRED: { code: 'FORBIDDEN', userMessage: 'Questa sessione non può usare un avatar.' },
    GAME_NOT_FOUND: { code: 'NOT_FOUND', userMessage: 'Partita non trovata.' },
    PLAYER_NOT_JOINED: { code: 'PLAYER_NOT_JOINED', userMessage: 'Entra nella partita prima di impostare l’avatar.' },
    AVATAR_PATH_INVALID: { code: 'VALIDATION', userMessage: 'Avatar non valido.' },
  }
  const mapped = messages[error.message]
  return fail(appError(mapped?.code ?? 'UNKNOWN', mapped?.userMessage ?? 'Avatar non disponibile.', { cause: error, retryable: !mapped }))
}

export async function loadMyPlayerAvatars(gameCode: string): Promise<Result<PlayerAvatarRecord[]>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_player_avatars', { game_code: gameCode })
  if (error) { logger.warn('Player avatars load failed', { cause: error }); return mapError(error) }
  return ok((data ?? []).map((row) => ({ playerId: row.player_id, displayName: row.display_name, tableNumber: row.table_number, avatarPath: row.avatar_path })))
}

export async function uploadMyPlayerAvatar(input: { gameCode: string; gameId: string; playerId: string; file: Blob }): Promise<Result<{ avatarPath: string }>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const avatarPath = `${input.gameId}/${input.playerId}/avatar.webp`
  const upload = await playerSupabaseClient.storage.from('player-avatars').upload(avatarPath, input.file, { upsert: true, contentType: input.file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp', cacheControl: '3600' })
  if (upload.error) {
    logger.warn('Player avatar upload failed', { cause: upload.error })
    return fail(appError('NETWORK', 'Foto non caricata. Puoi riprovare o continuare senza avatar.', { cause: upload.error, retryable: true }))
  }
  const { data, error } = await playerSupabaseClient.rpc('save_my_player_avatar', { game_code: input.gameCode, avatar_path: avatarPath })
  if (error) { logger.warn('Player avatar persistence failed', { cause: error }); return mapError(error) }
  return data?.[0] ? ok({ avatarPath: data[0].avatar_path as string }) : fail(appError('UNKNOWN', 'Avatar non disponibile.'))
}

export async function getPlayerAvatarSignedUrl(avatarPath: string): Promise<string | null> {
  if (!playerSupabaseClient || !avatarPath) return null
  const { data, error } = await playerSupabaseClient.storage.from('player-avatars').createSignedUrl(avatarPath, 60 * 60)
  if (error) { logger.warn('Player avatar signed URL failed', { cause: error }); return null }
  return data.signedUrl
}

export async function preparePlayerAvatar(file: File): Promise<Blob> {
  const image = await decodeImage(file)
  const sourceSize = Math.min(image.width, image.height)
  const sourceX = (image.width - sourceSize) / 2
  const sourceY = (image.height - sourceSize) / 2
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  try {
    const context = canvas.getContext('2d')
    if (!context) throw new Error('CANVAS_UNAVAILABLE')
    context.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, 512, 512)
  } finally {
    if ('close' in image && typeof image.close === 'function') image.close()
  }
  for (const quality of [0.82, 0.72, 0.62, 0.52]) {
    const blob = await canvasToBlob(canvas, 'image/webp', quality)
    if (blob.type === 'image/webp' && blob.size <= 300_000) return blob
  }
  // iOS Safari cannot encode WebP and silently returns PNG: use JPEG there.
  for (const quality of [0.82, 0.72, 0.62, 0.52]) {
    const blob = await canvasToBlob(canvas, 'image/jpeg', quality)
    if (blob.type === 'image/jpeg' && blob.size <= 300_000) return blob
  }
  throw new Error('IMAGE_PROCESSING_FAILED')
}

async function decodeImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { /* fallback below */ }
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally { URL.revokeObjectURL(url) }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('IMAGE_PROCESSING_FAILED')), type, quality))
}
