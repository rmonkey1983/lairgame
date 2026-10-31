import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PlayerShellPage from './PlayerShellPage'

const getState = vi.hoisted(() => vi.fn())
const subscribe = vi.hoisted(() => vi.fn(() => vi.fn()))
const acknowledge = vi.hoisted(() => vi.fn())
const loadMissions = vi.hoisted(() => vi.fn())
const loadReveal = vi.hoisted(() => vi.fn())
const loadRevealAggregates = vi.hoisted(() => vi.fn())
const loadRevealKeyEvidence = vi.hoisted(() => vi.fn())
const loadFinalVoteCandidates = vi.hoisted(() => vi.fn())
const loadFinalVote = vi.hoisted(() => vi.fn())
const submitFinalVote = vi.hoisted(() => vi.fn())
const loadTableTheory = vi.hoisted(() => vi.fn())
const loadTableTheoryCandidates = vi.hoisted(() => vi.fn())
const loadPlayerFeedback = vi.hoisted(() => vi.fn())
const loadPlayerAvatars = vi.hoisted(() => vi.fn())
const getPlayerAvatarSignedUrl = vi.hoisted(() => vi.fn())
const getMyRoleOffer = vi.hoisted(() => vi.fn(() => Promise.resolve({ ok: true, value: null })))
vi.mock('../../domain/player/player.state', () => ({ getMyPlayerState: getState, isPlayerNotJoined: (result: { ok: boolean; error?: { code?: string } }) => !result.ok && result.error?.code === 'PLAYER_NOT_JOINED' }))
vi.mock('../../domain/player/player.realtime', () => ({ subscribeToPlayerGameState: subscribe }))
vi.mock('../../domain/player/player.role', () => ({ acknowledgeMyRole: acknowledge }))
vi.mock('../../domain/player/player.role-selection', () => ({ getMyRoleOffer, getMyRolePartner: vi.fn().mockResolvedValue({ ok: true, value: null }), respondToMyRoleOffer: vi.fn() }))
vi.mock('../../domain/player/player.missions', () => ({ loadMyActiveMissions: loadMissions, getPlayerMissionInstruction: (mission: { type: string; target?: { displayName: string } }) => `${mission.type} ${mission.target?.displayName ?? ''}`.trim() }))
vi.mock('../../domain/player/player.final-vote', () => ({ loadMyFinalVoteCandidates: loadFinalVoteCandidates, loadMyFinalVote: loadFinalVote, submitMyFinalVote: submitFinalVote }))
vi.mock('../../domain/player/player.reveal', () => ({ loadMyFinalReveal: loadReveal, loadMySimplifiedRevealAggregates: loadRevealAggregates, loadMySimplifiedRevealKeyEvidence: loadRevealKeyEvidence }))
vi.mock('../../domain/player/player.table-theory', () => ({ loadMyTableTheory: loadTableTheory, loadMyTableTheoryCandidates: loadTableTheoryCandidates, submitMyTableTheory: vi.fn() }))
vi.mock('../../domain/player/player.feedback', () => ({ loadMyPlayerFeedback: loadPlayerFeedback, saveMyPlayerFeedback: vi.fn() }))
vi.mock('../../domain/player/player.avatar', () => ({ loadMyPlayerAvatars: loadPlayerAvatars, getPlayerAvatarSignedUrl }))

function renderShell() {
  return render(<MemoryRouter initialEntries={['/play/JOIN-ONE/session']}><Routes><Route path="/play/:gameCode/session" element={<PlayerShellPage />} /><Route path="/play/:gameCode" element={<p>join route</p>} /></Routes></MemoryRouter>)
}

beforeEach(() => {
  getState.mockReset()
  subscribe.mockReset()
  subscribe.mockImplementation(() => vi.fn())
  acknowledge.mockReset()
  loadMissions.mockReset()
  loadMissions.mockResolvedValue({ ok: true, value: [] })
  loadReveal.mockReset()
  loadReveal.mockResolvedValue({ ok: true, value: null })
  loadRevealAggregates.mockReset()
  loadRevealAggregates.mockResolvedValue({ ok: true, value: null })
  loadRevealKeyEvidence.mockReset()
  loadRevealKeyEvidence.mockResolvedValue({ ok: true, value: [] })
  loadFinalVoteCandidates.mockReset()
  loadFinalVoteCandidates.mockResolvedValue({ ok: true, value: [] })
  loadFinalVote.mockReset()
  loadFinalVote.mockResolvedValue({ ok: true, value: null })
  submitFinalVote.mockReset()
  loadTableTheory.mockReset()
  loadTableTheory.mockResolvedValue({ ok: true, value: [] })
  loadTableTheoryCandidates.mockReset()
  loadTableTheoryCandidates.mockResolvedValue({ ok: true, value: [] })
  loadPlayerFeedback.mockReset()
  loadPlayerFeedback.mockResolvedValue({ ok: true, value: null })
  loadPlayerAvatars.mockReset()
  loadPlayerAvatars.mockResolvedValue({ ok: true, value: [] })
  getPlayerAvatarSignedUrl.mockReset()
  getPlayerAvatarSignedUrl.mockResolvedValue(null)
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PlayerShellPage', () => {
  it('renders current player state only', async () => {
    getState.mockResolvedValue({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'lobby', nickname: 'Player', table_number: 3, seat_number: 1, role: null } })
    renderShell()
    expect(await screen.findByText('Sei dentro.')).toBeInTheDocument()
    expect(document.querySelector('.player-app-shell')).toHaveClass('player-lobby')
    expect(screen.getByText('Player')).toBeInTheDocument()
    expect(screen.getByText('Tavolo 3 · Posto 1')).toBeInTheDocument()
  })

  it('renders the current player avatar and does not add a redundant Eye icon', async () => {
    getState.mockResolvedValue({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'lobby', nickname: 'Player', table_number: 3, seat_number: 1, role: null } })
    loadPlayerAvatars.mockResolvedValue({ ok: true, value: [{ playerId: 'player-1', displayName: 'Player', tableNumber: 3, avatarPath: 'game-1/player-1/avatar.webp' }] })
    getPlayerAvatarSignedUrl.mockResolvedValue('https://example.test/player.webp')
    renderShell()
    expect(await screen.findByAltText('')).toHaveAttribute('src', 'https://example.test/player.webp')
    expect(document.querySelector('.player-app-phase')).toHaveTextContent('In attesa della Regia')
    expect(document.querySelector('.player-app-phase-icon')).not.toBeInTheDocument()
  })

  it('uses the nickname initial when the current player has no avatar', async () => {
    getState.mockResolvedValue({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'lobby', nickname: 'Sara', table_number: 3, seat_number: 1, role: null } })
    renderShell()
    expect(await screen.findByText('S')).toBeInTheDocument()
    expect(document.querySelector('.player-avatar img')).not.toBeInTheDocument()
  })

  it('keeps the same header avatar while the session phase changes', async () => {
    getState
      .mockResolvedValueOnce({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'lobby', nickname: 'Player', table_number: 3, seat_number: 1, role: null } })
      .mockResolvedValueOnce({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'discovery', nickname: 'Player', table_number: 3, seat_number: 1, role: 'investigator', discovery_title: 'Scoperta' } })
    loadPlayerAvatars.mockResolvedValue({ ok: true, value: [{ playerId: 'player-1', displayName: 'Player', tableNumber: 3, avatarPath: 'game-1/player-1/avatar.webp' }] })
    getPlayerAvatarSignedUrl.mockResolvedValue('https://example.test/player.webp')
    let wakeUp!: () => void
    subscribe.mockImplementationOnce((...args: unknown[]) => { wakeUp = args[1] as () => void; return vi.fn() })
    renderShell()
    await waitFor(() => expect(document.querySelector('.player-app-phase')).toHaveTextContent('In attesa della Regia'))
    expect(loadPlayerAvatars).toHaveBeenCalledTimes(1)
    wakeUp()
    await waitFor(() => expect(document.querySelector('.player-app-phase')).toHaveTextContent('Scoperta'))
    expect(loadPlayerAvatars).toHaveBeenCalledTimes(1)
    expect(screen.getByAltText('')).toHaveAttribute('src', 'https://example.test/player.webp')
  })

  it('shows the private role after role reveal and refetches on the game wake-up', async () => {
    getState
      .mockResolvedValueOnce({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'lobby', nickname: 'Player', table_number: 3, seat_number: 1, role: null } })
      .mockResolvedValueOnce({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'role_reveal', nickname: 'Player', table_number: 3, seat_number: 1, role: 'investigator' } })
    let wakeUp!: () => void
    subscribe.mockImplementationOnce((...args: unknown[]) => { wakeUp = args[1] as () => void; return vi.fn() })
    renderShell()
    expect(await screen.findByText('In attesa dell’inizio.')).toBeInTheDocument()
    wakeUp()
    expect(await screen.findByText('Investigatore')).toBeInTheDocument()
    expect(subscribe).toHaveBeenCalledWith('game-1', expect.any(Function))
  })

  it('masks a scapegoat response at the Player presentation boundary', async () => {
    getState.mockResolvedValue({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'role_reveal', nickname: 'Player', table_number: 3, seat_number: 1, role: 'investigator' } })
    renderShell()
    expect(await screen.findByText('Investigatore')).toBeInTheDocument()
    expect(screen.queryByText('Scapegoat')).not.toBeInTheDocument()
  })

  it('acknowledges the private role and refreshes authoritative state', async () => {
    getState
      .mockResolvedValueOnce({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'role_reveal', nickname: 'Player', table_number: 3, seat_number: 1, role: 'liar', role_acknowledged: false } })
      .mockResolvedValueOnce({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'role_reveal', nickname: 'Player', table_number: 3, seat_number: 1, role: 'liar', role_acknowledged: true } })
    acknowledge.mockResolvedValue({ ok: true, value: undefined })
    renderShell()
    await userEvent.click(await screen.findByRole('button', { name: 'Ho capito il mio ruolo' }))
    expect(acknowledge).toHaveBeenCalledWith('JOIN-ONE')
    expect(await screen.findByText('Ruolo confermato. Attendi la Regia.')).toBeInTheDocument()
  })

  it('renders only the selected public briefing after the phase wake-up', async () => {
    getState
      .mockResolvedValueOnce({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'role_reveal', nickname: 'Player', table_number: 3, seat_number: 1, role: 'investigator', role_acknowledged: false, scenario_title: null, briefing_title: null, briefing_body: null } })
      .mockResolvedValueOnce({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'briefing', nickname: 'Player', table_number: 3, seat_number: 1, role: 'investigator', role_acknowledged: false, scenario_title: 'Scenario', briefing_title: 'Titolo briefing', briefing_body: 'Corpo briefing' } })
    let wakeUp!: () => void
    subscribe.mockImplementationOnce((...args: unknown[]) => { wakeUp = args[1] as () => void; return vi.fn() })
    renderShell()
    expect(await screen.findByText('Investigatore')).toBeInTheDocument()
    expect(screen.queryByText('Titolo briefing')).not.toBeInTheDocument()
    wakeUp()
    expect(await screen.findByText('Titolo briefing')).toBeInTheDocument()
    expect(screen.getByText('Corpo briefing')).toBeInTheDocument()
  })

  it('renders the authoritative active mission and reloads it after a wake-up', async () => {
    getState.mockResolvedValue({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'pressure', nickname: 'Player', table_number: 1, seat_number: 1, role: 'investigator' } })
    loadMissions
      .mockResolvedValueOnce({ ok: true, value: [] })
      .mockResolvedValueOnce({ ok: true, value: [{ missionId: 'mission-1', type: 'QUESTION_PLAYER', target: { type: 'PLAYER', displayName: 'Luana' }, phase: 'DOUBT', status: 'ACTIVE' }] })
    let wakeUp!: () => void
    subscribe.mockImplementationOnce((...args: unknown[]) => { wakeUp = args[1] as () => void; return vi.fn() })
    renderShell()
    expect(screen.queryByText('Nessuna missione attiva.')).not.toBeInTheDocument()
    await waitFor(() => expect(wakeUp).toBeTypeOf('function'))
    wakeUp()
    expect(await screen.findByText('QUESTION_PLAYER Luana')).toBeInTheDocument()
    expect(screen.getByText('Obiettivo: Luana')).toBeInTheDocument()
    expect(screen.queryByText('P12')).not.toBeInTheDocument()
    expect(screen.queryByText('Fase: DOUBT')).not.toBeInTheDocument()
  })

  it('moves from briefing to the Discovery cue without showing stale content', async () => {
    getState
      .mockResolvedValueOnce({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'briefing', nickname: 'Player', table_number: 3, seat_number: 1, role: 'investigator', role_acknowledged: true, scenario_title: 'Scenario', briefing_title: 'Titolo briefing', briefing_body: 'Corpo briefing', discovery_title: null, discovery_body: null } })
      .mockResolvedValueOnce({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'discovery', nickname: 'Player', table_number: 3, seat_number: 1, role: 'investigator', role_acknowledged: true, scenario_title: 'Scenario', briefing_title: null, briefing_body: null, discovery_title: 'Guardatevi intorno', discovery_body: 'Parlate al vostro tavolo.', clue_title: 'Il biglietto', clue_body: 'Un biglietto è stato trovato.' } })
    let wakeUp!: () => void
    subscribe.mockImplementationOnce((...args: unknown[]) => { wakeUp = args[1] as () => void; return vi.fn() })
    renderShell()
    expect(await screen.findByText('Titolo briefing')).toBeInTheDocument()
    wakeUp()
    expect(await screen.findByText('Guardatevi intorno')).toBeInTheDocument()
    expect(screen.getByText('Parlate al vostro tavolo.')).toBeInTheDocument()
    expect(screen.getByText('Frammento del tavolo')).toBeInTheDocument()
    expect(screen.getByText('Il biglietto')).toBeInTheDocument()
    expect(screen.getByText('Un biglietto è stato trovato.')).toBeInTheDocument()
    expect(screen.queryByText('Titolo briefing')).not.toBeInTheDocument()
    expect(screen.queryByText('Il tuo ruolo privato')).not.toBeInTheDocument()
  })

  it('handles missing session without creating replacement identity', async () => {
    getState.mockResolvedValue({ ok: false, error: { userMessage: 'Sessione Player non disponibile.' } })
    renderShell()
    expect(await screen.findByText('Sessione Player non disponibile.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Torna al join' })).toHaveAttribute('href', '/play/JOIN-ONE')
  })

  it('shows only the authoritative comparison route and own clue after the wake-up', async () => {
    getState.mockResolvedValue({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'comparison', nickname: 'Player', table_number: 3, seat_number: 1, role: 'investigator', role_acknowledged: true, scenario_title: 'Scenario', comparison_title: 'Confrontate i frammenti', comparison_body: 'Parlate con il tavolo indicato.', clue_title: 'Il biglietto', clue_body: 'Il vostro frammento.', comparison_target_table_number: 4, comparison_instruction: 'Confrontate a voce il vostro frammento con il Tavolo 4.' } })
    renderShell()
    expect(await screen.findByRole('heading', { name: 'Confrontate i frammenti' })).toBeInTheDocument()
    expect(screen.getByText('Tavolo 4')).toBeInTheDocument()
    expect(screen.getByText('Frammento del tavolo')).toBeInTheDocument()
    expect(screen.queryByText('Tavolo 1')).not.toBeInTheDocument()
  })

  it('renders the directed Pressure pass without a response control', async () => {
    getState.mockResolvedValue({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'pressure', nickname: 'Player', table_number: 1, seat_number: 1, role: 'investigator', role_acknowledged: true, scenario_title: 'Scenario', pressure_title: 'Mettete sotto pressione', pressure_body: 'Fate una domanda diretta.', clue_title: 'Il bicchiere', clue_body: 'Il vostro frammento.', pressure_target_table_number: 3, pressure_route_title: 'La domanda scomoda', pressure_instruction: 'Chiedete a voce al Tavolo 3.' } })
    renderShell()
    expect(await screen.findByRole('heading', { name: 'Mettete sotto pressione' })).toBeInTheDocument()
    expect(screen.getByText('Tavolo 3')).toBeInTheDocument()
    expect(screen.getByText('La domanda scomoda')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Mettete sotto pressione' }).closest('.player-narrative-card')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tavolo 3' }).closest('.player-pressure-route')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /rispondi/i })).not.toBeInTheDocument()
    expect(screen.getAllByRole('heading', { name: 'I tuoi indizi' }).length).toBeGreaterThan(0)
  })

  it('keeps Final Vote as the Player decision even when legacy Final Theory exists', async () => {
    getState.mockResolvedValue({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'final_vote', nickname: 'Player', table_number: 1, seat_number: 1, role: 'investigator' } })
    loadFinalVoteCandidates.mockResolvedValue({ ok: true, value: [{ player_id: 'p2', display_name: 'Ada' }] })
    renderShell()
    expect(await screen.findByRole('heading', { name: 'È il momento.' })).toBeInTheDocument()
    expect(await screen.findByText('Quanto siete sicuri?')).toBeInTheDocument()
    expect(screen.queryByText(/ricostruisci|COSA|PERCHÉ/)).not.toBeInTheDocument()
  })

  it('keeps final reveal unavailable before the reveal phase', async () => {
    getState.mockResolvedValue({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'deliberation', nickname: 'Player', table_number: 1, seat_number: 1, role: 'investigator', clue_title: 'Il bicchiere', clue_body: 'Un bicchiere è stato spostato.' } })
    renderShell()
    expect(await screen.findByText('Segui la Regia')).toBeInTheDocument()
    expect(screen.queryByText('Frammento del tavolo')).not.toBeInTheDocument()
    expect(screen.queryByText('Un bicchiere è stato spostato.')).not.toBeInTheDocument()
    expect(loadReveal).not.toHaveBeenCalled()
  })

  it('renders the authoritative final reveal and own correct vote', async () => {
    getState.mockResolvedValue({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'reveal', nickname: 'Player', table_number: 1, seat_number: 1, role: 'investigator' } })
    loadReveal.mockResolvedValue({ ok: true, value: { status: 'AVAILABLE', liar_player_id: 'liar-1', liar_display_name: 'Geni', accomplice_player_id: 'accomplice-1', accomplice_display_name: 'Ada', scapegoat_player_id: 'scapegoat-1', scapegoat_display_name: 'Luca', controlled_lie_dimension: 'destination', truthful_value: 'Ravenna', altered_value: 'Lucca', vote_target_player_id: 'liar-1', vote_target_display_name: 'Geni', vote_is_correct: true } })
    renderShell()
    expect(await screen.findByRole('heading', { name: /Il bugiardo era Geni/ })).toBeInTheDocument()
    expect(screen.getByText('Hai indovinato.')).toBeInTheDocument()
    expect(screen.getByText(/destination reale era Ravenna/)).toBeInTheDocument()
    expect(screen.getByText(/trasformata in Lucca/)).toBeInTheDocument()
    expect(screen.getByText('Ada')).toBeInTheDocument()
    expect(screen.getByText('Luca')).toBeInTheDocument()
  })

  it('keeps the final reveal after lifecycle completion', async () => {
    getState.mockResolvedValue({ ok: true, value: { game_id: 'game-1', lifecycle: 'completed', narrative_phase: 'reveal', nickname: 'Player', table_number: 1, seat_number: 1, role: 'investigator' } })
    loadReveal.mockResolvedValue({ ok: true, value: { status: 'AVAILABLE', liar_player_id: 'liar-1', liar_display_name: 'Geni', accomplice_player_id: 'accomplice-1', accomplice_display_name: 'Ada', scapegoat_player_id: 'scapegoat-1', scapegoat_display_name: 'Luca', controlled_lie_dimension: 'destination', truthful_value: 'Ravenna', altered_value: 'Lucca', vote_target_player_id: null, vote_target_display_name: null, vote_is_correct: null } })
    renderShell()
    expect(await screen.findByText('Il bugiardo era Geni')).toBeInTheDocument()
    expect(screen.getByText('Nessun voto registrato')).toBeInTheDocument()
  })

  it('returns a reset Player to the join screen without changing Auth state', async () => {
    getState
      .mockResolvedValueOnce({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'role_reveal', nickname: 'Player', table_number: 2, seat_number: 1, role: 'liar' } })
      .mockResolvedValueOnce({ ok: false, error: { code: 'PLAYER_NOT_JOINED', userMessage: 'La tua presenza nella partita non è più attiva.' } })
    let wakeUp!: () => void
    subscribe.mockImplementationOnce((...args: unknown[]) => { wakeUp = args[1] as () => void; return vi.fn() })
    renderShell()
    expect(await screen.findByText('Bugiardo')).toBeInTheDocument()
    wakeUp()
    expect(await screen.findByText('join route')).toBeInTheDocument()
    expect(screen.queryByText('Bugiardo')).not.toBeInTheDocument()
  })

  it('returns to Join on an initial PLAYER_NOT_JOINED result without signing out', async () => {
    getState.mockResolvedValue({ ok: false, error: { code: 'PLAYER_NOT_JOINED', userMessage: 'La tua presenza nella partita non è più attiva.' } })
    renderShell()
    expect(await screen.findByText('join route')).toBeInTheDocument()
    expect(screen.queryByText('Sei dentro.')).not.toBeInTheDocument()
  })

  it('ejects a Player after focus restores a missed reset', async () => {
    getState
      .mockResolvedValueOnce({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'lobby', nickname: 'Player', table_number: 2, seat_number: 1, role: null } })
      .mockResolvedValueOnce({ ok: false, error: { code: 'PLAYER_NOT_JOINED', userMessage: 'La tua presenza nella partita non è più attiva.' } })
    renderShell()
    expect(await screen.findByText('Sei dentro.')).toBeInTheDocument()
    fireEvent(window, new Event('focus'))
    expect(await screen.findByText('join route')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Sei dentro.')).not.toBeInTheDocument())
  })

  it('ejects a Player after visibility is restored', async () => {
    getState
      .mockResolvedValueOnce({ ok: true, value: { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'lobby', nickname: 'Player', table_number: 2, seat_number: 1, role: null } })
      .mockResolvedValueOnce({ ok: false, error: { code: 'PLAYER_NOT_JOINED', userMessage: 'La tua presenza nella partita non è più attiva.' } })
    renderShell()
    expect(await screen.findByText('Sei dentro.')).toBeInTheDocument()
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    fireEvent(document, new Event('visibilitychange'))
    expect(await screen.findByText('join route')).toBeInTheDocument()
    expect(screen.queryByText('Sei dentro.')).not.toBeInTheDocument()
  })

  it('keeps a joined Player in session on focus when membership remains', async () => {
    const snapshot = { game_id: 'game-1', lifecycle: 'live', narrative_phase: 'lobby', nickname: 'Player', table_number: 2, seat_number: 1, role: null }
    getState.mockResolvedValue(snapshot ? { ok: true, value: snapshot } : undefined)
    renderShell()
    expect(await screen.findByText('Sei dentro.')).toBeInTheDocument()
    fireEvent(window, new Event('focus'))
    await waitFor(() => expect(getState).toHaveBeenCalledTimes(2))
    expect(screen.getByText('Sei dentro.')).toBeInTheDocument()
  })
})
