import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PlayerEvidencePanel from './PlayerEvidencePanel'

const listMine = vi.hoisted(() => vi.fn())
const getJoin = vi.hoisted(() => vi.fn())
const realtime = vi.hoisted(() => vi.fn())
const client = vi.hoisted(() => ({}))
const resolveMine = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase/player-client', () => ({ playerSupabaseClient: client }))
vi.mock('../../domain/player/player.join', () => ({ getMyJoinState: getJoin }))
vi.mock('../../infrastructure/brain/player-evidence-delivery.persistence', () => ({ createPlayerEvidenceDeliveryPersistence: () => ({ listMine }) }))
vi.mock('../../infrastructure/brain/player-evidence-realtime', () => ({ createPlayerEvidenceRealtime: realtime }))
vi.mock('../../infrastructure/brain/player-safe-evidence-content.resolver', () => ({ createPlayerSafeEvidenceContentResolver: () => ({ resolveMine }) }))

// Evidence ids are data for the app, not text for screen readers: read them from the attribute.
const renderedEvidenceIds = () => [...document.querySelectorAll('[data-evidence-id]')].map((node) => node.getAttribute('data-evidence-id') ?? '')
const delivery = (id: string, sequence: number, playerId = 'player-a') => ({ id, gameId: 'game-1', playerId, evidenceId: `evidence-${id}`, projectionFingerprint: 'projection', deliveredSequence: sequence, deliveredAt: `2026-09-17T10:0${sequence}:00Z`, fingerprint: 'delivery', immutable: true as const })

beforeEach(() => { resolveMine.mockImplementation(async (_game: string, evidenceId: string) => ({ gameId: 'game-1', playerId: 'player-a', evidenceId, text: `Clue for ${evidenceId}`, contentVersion: 'v1', fingerprint: `fp-${evidenceId}`, immutable: true })); getJoin.mockResolvedValue({ ok: true, value: { player_id: 'player-a' } }); realtime.mockReturnValue({ subscribe: vi.fn(), stop: vi.fn() }) })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PlayerEvidencePanel', () => {
  it('uses the game code for the current Player subscription', async () => {
    listMine.mockResolvedValue([])
    render(<PlayerEvidencePanel gameId="game-1" gameCode="TEST02" />)
    await waitFor(() => expect(getJoin).toHaveBeenCalledWith('TEST02'))
    await waitFor(() => expect(realtime).toHaveBeenCalledWith(client, 'player-a', expect.any(Function)))
  })

  it('archives INFORMATION and DOUBT, and presents PROMPT once outside the archive', async () => {
    listMine.mockResolvedValue([delivery('info', 1), delivery('doubt', 2), delivery('prompt', 3)])
    resolveMine.mockImplementation(async (_game: string, evidenceId: string) => ({ evidenceId, text: evidenceId, presentationKind: evidenceId.endsWith('prompt') ? 'PROMPT' : evidenceId.endsWith('doubt') ? 'DOUBT' : 'INFORMATION' }))
    const onNew = vi.fn()
    render(<PlayerEvidencePanel gameId="game-1" gameCode="TEST02" onNewEvidence={onNew} />)
    await waitFor(() => expect(onNew).toHaveBeenCalledWith({ text: 'evidence-prompt', evidenceId: 'evidence-prompt', presentationKind: 'PROMPT' }))
    expect(screen.getByText('Dubbio')).toBeInTheDocument()
    expect(screen.getByText('Indizio')).toBeInTheDocument()
    expect(screen.getByText('2 indizi raccolti')).toBeInTheDocument()
    expect(screen.queryByText('evidence-prompt')).not.toBeInTheDocument()
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    expect(onNew).toHaveBeenCalledOnce()
  })

  it('keeps the subscription mounted while the reading moment hides the archive', async () => {
    listMine.mockResolvedValue([delivery('d1', 1)])
    const stop = vi.fn()
    realtime.mockReturnValue({ subscribe: vi.fn(), stop })
    const { rerender } = render(<PlayerEvidencePanel gameId="game-1" gameCode="TEST02" />)
    await screen.findByText('1 indizio raccolto')
    await waitFor(() => expect(realtime).toHaveBeenCalled())
    rerender(<PlayerEvidencePanel gameId="game-1" gameCode="TEST02" hidden />)
    expect(stop).not.toHaveBeenCalled()
    expect(screen.getAllByRole('heading', { name: 'I tuoi indizi', hidden: true })[0].closest('section')).toHaveAttribute('hidden')
  })
  it('renders own persisted references and an empty state', async () => {
    listMine.mockResolvedValueOnce([delivery('d2', 2), delivery('d1', 1)])
    render(<PlayerEvidencePanel gameId="game-1" />)
    expect(await screen.findByText('2 indizi raccolti')).toBeInTheDocument()
    expect(renderedEvidenceIds().filter((id) => /^evidence-d[12]$/.test(id))).toEqual(['evidence-d1', 'evidence-d2'])
    listMine.mockResolvedValueOnce([])
    cleanup()
    render(<PlayerEvidencePanel gameId="game-1" />)
    expect(await screen.findByText('Nessun indizio raccolto, per ora.')).toBeInTheDocument()
  })

  it('deduplicates and orders realtime deliveries, then reconciles on focus', async () => {
    listMine.mockResolvedValue([delivery('d1', 1)])
    let receive!: (event: unknown) => void
    realtime.mockImplementation((_client: unknown, _player: string, onEvent: (event: unknown) => void) => { receive = onEvent; return { subscribe: vi.fn(), stop: vi.fn() } })
    render(<PlayerEvidencePanel gameId="game-1" />)
    await screen.findByText('1 indizio raccolto')
    receive({ gameId: 'game-1', playerId: 'player-a', deliveryId: 'd2', evidenceId: 'evidence-d2', deliveredSequence: 2, deliveredAt: '2026-09-17T10:02:00Z', eventFingerprint: 'event', immutable: true })
    receive({ gameId: 'game-1', playerId: 'player-a', deliveryId: 'd2', evidenceId: 'evidence-d2', deliveredSequence: 2, deliveredAt: '2026-09-17T10:02:00Z', eventFingerprint: 'event', immutable: true })
    await waitFor(() => expect(renderedEvidenceIds().filter((id) => id === 'evidence-d2')).toHaveLength(1))
    window.dispatchEvent(new Event('focus'))
    expect(listMine).toHaveBeenCalledTimes(2)
  })

  it('keeps existing evidence visible during a transient load error', async () => {
    listMine.mockResolvedValueOnce([delivery('d1', 1)]).mockRejectedValueOnce(new Error('offline'))
    render(<PlayerEvidencePanel gameId="game-1" />)
    await waitFor(() => expect(renderedEvidenceIds()).toContain('evidence-d1'))
    window.dispatchEvent(new Event('focus'))
    await waitFor(() => expect(renderedEvidenceIds()).toContain('evidence-d1'))
  })
})
