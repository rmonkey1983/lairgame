import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AdminGamePage from './AdminGamePage'

const { getStaffGameOverview, getStaffGameAuthorityStatus, getStaffGameRoster, getStaffGameRoles, getStaffGameClues, getStaffGameComparisons, getStaffGamePressureRoutes, getStaffFinalVoteProgress, getStaffFinalScoringProgress, getStaffTableScoringResults, publishStaffTableScoring, getStaffTableTheories, getStaffPlayerFeedback, assignGameRoles, resetGameForTesting, completeGameAndReset, transitionGameLifecycle, isStaleLifecycleError, transitionGameNarrativePhase, isStaleNarrativePhaseError, subscribeToStaffGameState } = vi.hoisted(() => ({ getStaffGameOverview: vi.fn(), getStaffGameAuthorityStatus: vi.fn(() => Promise.resolve({ ok: true, value: { game_id: 'game-1', game_code: 'TEST01', ready: true } })), getStaffGameRoster: vi.fn(() => Promise.resolve({ ok: true, value: [] as Array<{ player_id: string; nickname: string; table_number: number; seat_number: number; joined_at: string }> })), getStaffGameRoles: vi.fn(() => Promise.resolve({ ok: true, value: [] })), getStaffGameClues: vi.fn(() => Promise.resolve({ ok: true, value: [] as Array<{ table_number: number; title: string; body: string }> })), getStaffGameComparisons: vi.fn(() => Promise.resolve({ ok: true, value: [] as Array<{ source_table_number: number; target_table_number: number; instruction: string }> })), getStaffGamePressureRoutes: vi.fn(() => Promise.resolve({ ok: true, value: [] as Array<{ source_table_number: number; target_table_number: number; title: string; instruction: string }> })), getStaffFinalVoteProgress: vi.fn(() => Promise.resolve({ ok: true, value: { submitted: 0, eligible: 0, locked: false } })), getStaffFinalScoringProgress: vi.fn(() => Promise.resolve({ ok: true, value: { submitted: 0, eligible: 0, locked: false } })), getStaffTableScoringResults: vi.fn(() => Promise.resolve({ ok: true, value: [] })), publishStaffTableScoring: vi.fn(), getStaffTableTheories: vi.fn(() => Promise.resolve({ ok: true, value: [] })), getStaffPlayerFeedback: vi.fn(() => Promise.resolve({ ok: true, value: [] })), assignGameRoles: vi.fn(), resetGameForTesting: vi.fn(), completeGameAndReset: vi.fn(), transitionGameLifecycle: vi.fn(), isStaleLifecycleError: vi.fn((error: { cause?: { message?: string } }) => error.cause?.message === 'STALE_GAME_STATE'), transitionGameNarrativePhase: vi.fn(), isStaleNarrativePhaseError: vi.fn((error: { cause?: { message?: string } }) => error.cause?.message === 'STALE_GAME_STATE'), subscribeToStaffGameState: vi.fn((gameId: string, onStateChanged: () => void, onStatus?: (status: string) => void) => { void gameId; void onStateChanged; void onStatus; return vi.fn() }) }))
vi.mock('../../domain/session/staff.game.read', () => ({ getStaffPlayerProfiles: () => Promise.resolve({ ok: true, value: [] }), getStaffGameOverview, getStaffGameRoster, getStaffGameRoles, getStaffGameClues, getStaffGameComparisons, getStaffGamePressureRoutes, getStaffFinalVoteProgress, getStaffFinalScoringProgress, getStaffTableScoringResults, publishStaffTableScoring, getStaffTableTheories, getStaffPlayerFeedback, getLiarUnveil: () => Promise.resolve({ ok: true, value: { unveiledAt: null } }) }))
vi.mock('../../domain/session/staff.game.missions', () => ({ getStaffMissionOutcomes: vi.fn().mockResolvedValue({ ok: true, value: [] }), setStaffMissionOutcome: vi.fn() }))
vi.mock('../../domain/session/staff.game.authority', () => ({ getStaffGameAuthorityStatus }))
vi.mock('../../domain/session/staff.game.role-selection', () => ({ startRoleSelection: assignGameRoles, getRoleSelectionStatus: vi.fn().mockResolvedValue({ ok: true, value: null }), advanceRoleSelection: vi.fn().mockResolvedValue({ ok: true, value: undefined }) }))
vi.mock('../../domain/session/staff.game.reset.command', () => ({ resetGameForTesting }))
vi.mock('../../domain/session/staff.game.complete.command', () => ({ completeGameAndReset }))
vi.mock('../../domain/session/staff.game.command', () => ({ transitionGameLifecycle, isStaleLifecycleError }))
vi.mock('../../domain/session/staff.game.phase.command', () => ({ transitionGameNarrativePhase, isStaleNarrativePhaseError }))
vi.mock('../../domain/session/staff.player-recovery', () => ({ listPlayerExclusions: () => Promise.resolve({ ok: true, value: [] }), setPlayerExclusion: vi.fn(), listPlayerRecoveryRequests: () => Promise.resolve({ ok: true, value: [] }), createPlayerRecoveryChallenge: vi.fn(), approvePlayerRecovery: vi.fn(), rejectPlayerRecovery: vi.fn() }))
vi.mock('../../domain/session/staff.game.realtime', () => ({ subscribeToStaffGameState }))

function renderPage(path = '/admin/games/TEST01') { return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/admin/games/:gameCode" element={<AdminGamePage />} /><Route path="/admin/games/:gameCode/:page" element={<AdminGamePage />} /><Route path="/admin/games" element={<p>games list</p>} /></Routes></MemoryRouter>) }

describe('AdminGamePage', () => {
  beforeEach(() => { getStaffGameAuthorityStatus.mockResolvedValue({ ok: true, value: { game_id: 'game-1', game_code: 'TEST01', ready: true } }) })
  afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks() })
  it('shows loading, explicit game context and real overview', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: 'Local Venue', table_count: 5, player_count: 2 } })
    renderPage()
    expect(screen.getByRole('status')).toHaveTextContent('Caricamento partita…')
    expect(screen.getByText('TEST01')).toBeInTheDocument()
    expect(await screen.findByText('Local Event')).toBeInTheDocument()
    expect(screen.getAllByText('5').length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Conduzione' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Torna alle partite/ })).toHaveAttribute('href', '/admin/games')
    expect(subscribeToStaffGameState).toHaveBeenCalledWith('game-1', expect.any(Function))
  })
  it('shows the test reset only when enabled and requires confirmation', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'pressure', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', table_count: 5, player_count: 0, reset_enabled: true } })
    renderPage()
    await userEvent.click(await screen.findByText('Zona critica'))
    const resetButton = await screen.findByRole('button', { name: 'Reset partita' })
    await userEvent.click(resetButton)
    expect(await screen.findByRole('dialog', { name: 'Vuoi resettare questa partita?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Annulla' }))
    expect(resetGameForTesting).not.toHaveBeenCalled()
  })
  it('resets the authoritative Regia state after confirmed test reset', async () => {
    getStaffGameOverview
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'completed', narrative_phase: 'reveal', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', table_count: 5, player_count: 0, reset_enabled: true } })
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', table_count: 5, player_count: 0, reset_enabled: true } })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    resetGameForTesting.mockResolvedValue({ ok: true, value: { game_id: 'game-1', game_code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', command_id: 'reset-1', reset_at: '2026-09-10T10:00:00Z' } })
    renderPage()
    await userEvent.click(await screen.findByText('Zona critica'))
    await userEvent.click(await screen.findByRole('button', { name: 'Reset partita' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Resetta e prepara nuova serata' }))
    expect(resetGameForTesting).toHaveBeenCalledWith('TEST01')
    expect(await screen.findByText('Partita resettata. Il game è pronto per una nuova serata.')).toBeInTheDocument()
    expect(screen.getAllByText('Giocatori').length).toBeGreaterThan(0)
  })
  it('refetches the authoritative overview when the game wake-up arrives', async () => {
    let wakeUp!: () => void
    getStaffGameOverview
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    subscribeToStaffGameState.mockImplementationOnce((_gameId: string, callback: () => void) => { wakeUp = callback; return vi.fn() })
    renderPage()
    await screen.findByText('Local Event')
    wakeUp()
    expect(await screen.findAllByText('In corso')).not.toHaveLength(0)
    expect(getStaffGameOverview).toHaveBeenCalledTimes(2)
  })

  it('shows the authoritative Discovery cue for Regia', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'discovery', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0, scenario_title: 'Scenario', scenario_version_number: 1, discovery_title: 'Guardatevi intorno', discovery_body: 'Parlate al vostro tavolo.' } })
    getStaffGameClues.mockResolvedValue({ ok: true, value: [{ table_number: 1, title: 'Il bicchiere', body: 'Frammento uno.' }, { table_number: 2, title: 'La sedia vuota', body: 'Frammento due.' }] })
    renderPage('/admin/games/TEST01/experience')
    expect(await screen.findByRole('heading', { name: 'Guardatevi intorno' })).toBeInTheDocument()
    expect(screen.getByText('Parlate al vostro tavolo.')).toBeInTheDocument()
    expect(screen.getByText('Frammento uno.')).toBeInTheDocument()
    expect(screen.getByText('Frammento due.')).toBeInTheDocument()
  })
  it('shows all directed comparison routes for Regia', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'comparison', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', table_count: 5, player_count: 0, scenario_title: 'Scenario', scenario_version_number: 1, comparison_title: 'Confrontate i frammenti', comparison_body: 'Parlate con il tavolo indicato.' } })
    getStaffGameComparisons.mockResolvedValue({ ok: true, value: [{ source_table_number: 1, target_table_number: 2, instruction: 'Istruzione 1' }, { source_table_number: 2, target_table_number: 3, instruction: 'Istruzione 2' }, { source_table_number: 3, target_table_number: 4, instruction: 'Istruzione 3' }, { source_table_number: 4, target_table_number: 5, instruction: 'Istruzione 4' }, { source_table_number: 5, target_table_number: 1, instruction: 'Istruzione 5' }] })
    renderPage('/admin/games/TEST01/experience')
    expect(await screen.findByRole('heading', { name: 'Confrontate i frammenti' })).toBeInTheDocument()
    expect(screen.getByText('Tavolo 1 → Tavolo 2')).toBeInTheDocument()
    expect(screen.getByText('Tavolo 5 → Tavolo 1')).toBeInTheDocument()
  })
  it('shows aggregate final vote progress without exposing vote targets', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'final_vote', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', table_count: 5, player_count: 30 } })
    getStaffFinalVoteProgress.mockResolvedValue({ ok: true, value: { submitted: 18, eligible: 30, locked: false } })
    renderPage()
    expect(await screen.findByText('Voti ricevuti')).toBeInTheDocument()
    expect(screen.getByText('18 / 30')).toBeInTheDocument()
    expect(screen.getByText('Mancano 12 voti per iniziare la Rivelazione.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Vai alla rivelazione' })).toBeDisabled()
  })
  it('refreshes aggregate final vote progress through the existing game realtime wake-up', async () => {
    let wakeUp!: () => void
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'final_vote', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', table_count: 5, player_count: 30 } })
    getStaffFinalVoteProgress
      .mockResolvedValueOnce({ ok: true, value: { submitted: 0, eligible: 30, locked: false } })
      .mockResolvedValueOnce({ ok: true, value: { submitted: 1, eligible: 30, locked: false } })
    subscribeToStaffGameState.mockImplementationOnce((_gameId: string, callback: () => void) => { wakeUp = callback; return vi.fn() })
    renderPage()
    expect(await screen.findByText('0 / 30')).toBeInTheDocument()
    wakeUp()
    expect(await screen.findByText('1 / 30')).toBeInTheDocument()
  })
  it('renders occupied and empty seats across the selected tables', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 2 } })
    getStaffGameRoster.mockResolvedValue({ ok: true, value: [
      { player_id: 'player-1', nickname: 'Alice', table_number: 1, seat_number: 1, joined_at: '2026-09-10T10:01:00Z' },
      { player_id: 'player-2', nickname: 'Bob', table_number: 3, seat_number: 6, joined_at: '2026-09-10T10:02:00Z' },
    ] })
    renderPage('/admin/games/TEST01/tables')
    expect(await screen.findByText('2 / 30 posti occupati')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tavolo 1' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tavolo 5' })).toBeInTheDocument()
    expect(screen.getAllByText('Alice').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Bob').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Posto vuoto')).toHaveLength(28)
  })
  it('refetches roster together with overview after a wake-up', async () => {
    let wakeUp!: () => void
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    getStaffGameRoster
      .mockResolvedValueOnce({ ok: true, value: [] })
      .mockResolvedValueOnce({ ok: true, value: [{ player_id: 'player-1', nickname: 'Cara', table_number: 2, seat_number: 3, joined_at: '2026-09-10T10:03:00Z' }] })
    subscribeToStaffGameState.mockImplementationOnce((_gameId: string, callback: () => void) => { wakeUp = callback; return vi.fn() })
    renderPage('/admin/games/TEST01/tables')
    await screen.findByText('0 / 30 posti occupati')
    wakeUp()
    expect((await screen.findAllByText('Cara')).length).toBeGreaterThan(0)
    expect(getStaffGameRoster).toHaveBeenCalledTimes(2)
  })
  it('cleans the selected game subscription on unmount', async () => {
    const unsubscribe = vi.fn()
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    subscribeToStaffGameState.mockReturnValueOnce(unsubscribe)
    const { unmount } = renderPage()
    await screen.findByText('Local Event')
    unmount()
    expect(unsubscribe).toHaveBeenCalledOnce()
  })
  it('shows safe not found and error states', async () => {
    getStaffGameOverview.mockResolvedValueOnce({ ok: false, error: { userMessage: 'Partita non trovata.' } })
    renderPage('/admin/games/MISSING')
    expect(await screen.findByRole('alert')).toHaveTextContent('Partita non trovata.')
    cleanup()
    getStaffGameOverview.mockResolvedValueOnce({ ok: false, error: { userMessage: 'Impossibile caricare i dati Regia.' } })
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossibile caricare i dati Regia.')
  })
  it('shows only transitions allowed by the current lifecycle', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    renderPage()
    expect(await screen.findByRole('button', { name: 'Avvia partita' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Interrompi partita' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Zona critica' }))
    expect(await screen.findByRole('button', { name: 'Interrompi partita' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Metti in pausa' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Completa partita' })).not.toBeInTheDocument()
  })
  it('shows the authoritative truth blocker and does not invoke start', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', table_count: 5, player_count: 0 } })
    getStaffGameAuthorityStatus.mockResolvedValue({ ok: true, value: { game_id: 'game-1', game_code: 'TEST01', ready: false } })
    renderPage()
    expect(await screen.findByRole('button', { name: 'Prepara lo scenario' })).toBeDisabled()
    expect(screen.getByText(/Servono almeno 4 giocatori seduti/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Avvia partita' })).not.toBeInTheDocument()
    expect(transitionGameLifecycle).not.toHaveBeenCalled()
  })
  it('disables controls while pending and renders authoritative success', async () => {
    let resolveCommand!: (value: unknown) => void
    getStaffGameOverview
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    transitionGameLifecycle.mockImplementation(() => new Promise((resolve) => { resolveCommand = resolve }))
    renderPage()
    const startButton = await screen.findByRole('button', { name: 'Avvia partita' })
    await userEvent.click(startButton)
    expect(startButton).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Aggiornamento stato partita in corso…')
    resolveCommand({ ok: true, value: { lifecycle: 'live' } })
    expect((await screen.findAllByText('In corso')).length).toBeGreaterThan(0)
    expect(screen.getByRole('status')).toHaveTextContent('Stato partita aggiornato.')
    expect(transitionGameLifecycle).toHaveBeenCalledWith(expect.objectContaining({ gameCode: 'TEST01', expectedLifecycle: 'checkin_open', targetLifecycle: 'live', commandId: expect.any(String) }))
  })
  it('requires confirmation for terminal actions and cancellation does not call RPC', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'reveal', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderPage('/admin/games/TEST01/danger')
    await userEvent.click(await screen.findByRole('button', { name: 'Completa e archivia partita' }))
    expect(window.confirm).toHaveBeenCalled()
    expect(transitionGameLifecycle).not.toHaveBeenCalled()
  })
  it('completes and prepares the same game for a new evening', async () => {
    getStaffGameOverview
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'reveal', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', table_count: 5, player_count: 3, reset_enabled: true } })
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', table_count: 5, player_count: 0, reset_enabled: true } })
    completeGameAndReset.mockResolvedValue({ ok: true, value: { game_id: 'game-1', game_code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', archive_id: 'archive-1', run_number: 1, command_id: 'command-1', completed_at: '2026-09-10T10:00:00Z' } })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderPage('/admin/games/TEST01/danger')
    await userEvent.click(await screen.findByRole('button', { name: 'Completa e archivia partita' }))
    expect(completeGameAndReset).toHaveBeenCalledWith('TEST01', expect.any(String))
    expect(await screen.findByText('Partita completata. Il game è pronto per una nuova serata.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Zona critica' })).toBeInTheDocument()
    expect(getStaffGameOverview).toHaveBeenCalledTimes(2)
  })
  it('shows a clear completion guard error if the backend rejects stale early completion', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'reveal', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    completeGameAndReset.mockResolvedValue({ ok: false, error: { userMessage: 'La partita può essere completata solo dopo la rivelazione finale.', cause: { message: 'GAME_NOT_READY_TO_COMPLETE' } } })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderPage('/admin/games/TEST01/danger')
    await userEvent.click(await screen.findByRole('button', { name: 'Completa e archivia partita' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La partita può essere completata solo dopo la rivelazione finale.')
  })
  it('refetches after stale state and shows a safe message', async () => {
    getStaffGameOverview
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'paused', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    transitionGameLifecycle.mockResolvedValue({ ok: false, error: { userMessage: 'Lo stato della partita è cambiato. Dati aggiornati.', cause: { message: 'STALE_GAME_STATE' } } })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Metti in pausa' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Lo stato della partita è cambiato. Dati aggiornati.')
    expect((await screen.findAllByText('In pausa')).length).toBeGreaterThan(0)
    expect(getStaffGameOverview).toHaveBeenCalledTimes(2)
  })
  it('shows invalid transition errors without raw database details', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    transitionGameLifecycle.mockResolvedValue({ ok: false, error: { userMessage: 'Transizione lifecycle non consentita.', cause: { message: 'INVALID_TRANSITION', code: 'P0001' } } })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Avvia partita' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Transizione lifecycle non consentita.')
    expect(screen.queryByText(/P0001|SQL|function/i)).not.toBeInTheDocument()
  })
  it('shows only the next narrative phase and no skip action', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    renderPage()
    expect(await screen.findByRole('button', { name: 'Vai a scoperta ruoli' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Vai al briefing' })).not.toBeInTheDocument()
  })
  it('disables the narrative command while pending', async () => {
    let resolveCommand!: (value: unknown) => void
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    transitionGameNarrativePhase.mockImplementation(() => new Promise((resolve) => { resolveCommand = resolve }))
    renderPage()
    const phaseButton = await screen.findByRole('button', { name: 'Vai a scoperta ruoli' })
    await userEvent.click(phaseButton)
    expect(phaseButton).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Aggiornamento fase narrativa in corso…')
    resolveCommand({ ok: true, value: { phase: 'role_reveal' } })
  })
  it('refetches authoritative phase after success', async () => {
    getStaffGameOverview
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'role_reveal', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    transitionGameNarrativePhase.mockResolvedValue({ ok: true, value: { phase: 'role_reveal' } })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Vai a scoperta ruoli' }))
    expect((await screen.findAllByText('Scoperta ruoli')).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Vai al briefing' })).toBeInTheDocument()
    expect(transitionGameNarrativePhase).toHaveBeenCalledWith(expect.objectContaining({ gameCode: 'TEST01', expectedPhase: 'lobby', targetPhase: 'role_reveal', commandId: expect.any(String) }))
  })
  it('refetches after a stale narrative phase and shows a safe message', async () => {
    getStaffGameOverview
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
      .mockResolvedValueOnce({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'briefing', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    transitionGameNarrativePhase.mockResolvedValue({ ok: false, error: { userMessage: 'La fase narrativa è cambiata. Dati aggiornati.', cause: { message: 'STALE_GAME_STATE' } } })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Vai a scoperta ruoli' }))
    expect(await screen.findByRole('status')).toHaveTextContent('La fase narrativa è cambiata. Dati aggiornati.')
    expect(screen.getAllByText('Briefing').length).toBeGreaterThan(0)
    expect(getStaffGameOverview).toHaveBeenCalledTimes(2)
  })
  it('does not expose a phase action when reveal is terminal', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'reveal', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    renderPage()
    expect(await screen.findByText('Ultimo atto.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Vai a/ })).not.toBeInTheDocument()
  })
  it('hides the phase action when lifecycle is not live', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'checkin_open', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 0 } })
    renderPage()
    expect(await screen.findByText('Local Event')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Vai a scoperta ruoli' })).not.toBeInTheDocument()
    expect(transitionGameNarrativePhase).not.toHaveBeenCalled()
  })
  it('offers role assignment in live lobby and refetches the authoritative roles', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 3 } })
    assignGameRoles.mockResolvedValue({ ok: true, value: { player_count: 3 } })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Avvia selezione ruoli' }))
    expect(assignGameRoles).toHaveBeenCalledWith('TEST01', expect.any(String))
    expect(transitionGameNarrativePhase).not.toHaveBeenCalled()
    expect(getStaffGameRoles).toHaveBeenCalled()
  })
  it('does not offer role reveal until the role snapshot covers the roster', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'lobby', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 3 } })
    getStaffGameRoster.mockResolvedValue({ ok: true, value: [
      { player_id: 'p1', nickname: 'Alice', table_number: 1, seat_number: 1, joined_at: '2026-09-10T00:00:00Z' },
      { player_id: 'p2', nickname: 'Bob', table_number: 1, seat_number: 2, joined_at: '2026-09-10T00:00:00Z' },
      { player_id: 'p3', nickname: 'Cara', table_number: 1, seat_number: 3, joined_at: '2026-09-10T00:00:00Z' },
    ] })
    renderPage()
    expect(await screen.findByText('Avvia la selezione dei ruoli')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Vai a scoperta ruoli' })).not.toBeInTheDocument()
    expect(transitionGameNarrativePhase).not.toHaveBeenCalled()
  })

  it('shows acknowledgement progress and guards briefing until all Players confirm', async () => {
    getStaffGameOverview.mockResolvedValue({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'role_reveal', created_at: '2026-09-10T10:00:00Z', event_name: 'Local Event', starts_at: null, venue_name: null, table_count: 5, player_count: 3 } })
    getStaffGameRoster.mockResolvedValue({ ok: true, value: [
      { player_id: 'p1', nickname: 'Alice', table_number: 1, seat_number: 1, joined_at: '2026-09-10T00:00:00Z' },
      { player_id: 'p2', nickname: 'Bob', table_number: 1, seat_number: 2, joined_at: '2026-09-10T00:00:00Z' },
      { player_id: 'p3', nickname: 'Cara', table_number: 1, seat_number: 3, joined_at: '2026-09-10T00:00:00Z' },
    ] })
    getStaffGameRoles.mockResolvedValue({ ok: true, value: [
      { player_id: 'p1', nickname: 'Alice', table_number: 1, seat_number: 1, role: 'liar', role_acknowledged: true },
      { player_id: 'p2', nickname: 'Bob', table_number: 1, seat_number: 2, role: 'accomplice', role_acknowledged: false },
      { player_id: 'p3', nickname: 'Cara', table_number: 1, seat_number: 3, role: 'investigator', role_acknowledged: false },
    ] as never })
    renderPage()
    const button = await screen.findByRole('button', { name: 'Vai al briefing' })
    expect(screen.getByText(/Ruoli confermati: 1 \/ 3/)).toBeInTheDocument()
    expect(button).toBeDisabled()
    expect(screen.getByText('Attendi la conferma di tutti i Player.')).toBeInTheDocument()
  })
})
