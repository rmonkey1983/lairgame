import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PlayerAvatarStep from './PlayerAvatarStep'

const { prepare, upload } = vi.hoisted(() => ({ prepare: vi.fn(), upload: vi.fn() }))
vi.mock('../../domain/player/player.avatar', () => ({ preparePlayerAvatar: prepare, uploadMyPlayerAvatar: upload }))

afterEach(() => cleanup())
beforeEach(() => { prepare.mockReset(); upload.mockReset(); prepare.mockResolvedValue(new Blob(['avatar'], { type: 'image/webp' })); upload.mockResolvedValue({ ok: true, value: { avatarPath: 'g/p/avatar.webp' } }) })

const join = { player_id: 'p1', game_id: 'g1', game_code: 'TEST', nickname: 'Ada', table_number: 1, seat_number: 1, join_status: 'joined' }

describe('PlayerAvatarStep', () => {
  it('allows the Player to skip and continue with the fallback', () => {
    const complete = vi.fn()
    render(<PlayerAvatarStep gameCode="TEST" join={join} onComplete={complete} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continua senza foto' }))
    expect(complete).toHaveBeenCalledWith(null)
    expect(upload).not.toHaveBeenCalled()
  })

  it('shows a short error and keeps the step usable when upload fails', async () => {
    upload.mockResolvedValue({ ok: false, error: { userMessage: 'Foto non caricata.' } })
    render(<PlayerAvatarStep gameCode="TEST" join={join} onComplete={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Scegli dalla galleria'), { target: { files: [new File(['x'], 'avatar.jpg', { type: 'image/jpeg' })] } })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Usa questa foto' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Usa questa foto' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Foto non caricata.'))
    expect(screen.getByRole('button', { name: 'Usa questa foto' })).toBeEnabled()
  })

  it('reopens the camera and retains the fallback input when changing a photo', async () => {
    render(<PlayerAvatarStep gameCode="TEST" join={join} onComplete={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Scegli dalla galleria'), { target: { files: [new File(['x'], 'avatar.jpg', { type: 'image/jpeg' })] } })
    fireEvent.click(await screen.findByRole('button', { name: 'Cambia foto' }))
    expect(await screen.findByRole('dialog', { name: 'La tua foto' })).toBeInTheDocument()
    expect(screen.getByLabelText('Scatta una foto avatar')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Annulla' }))
    expect(screen.getByLabelText('Scegli dalla galleria')).toBeInTheDocument()
  })
})
