import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { BrainRegiaPanel } from './BrainRegiaPanel'
import type { LiveBrainSnapshot } from '../../infrastructure/brain/brain.realtime'

const snapshot = {
  sessionId: 'game-1', revision: 1, events: { sessionId: 'game-1', nextSequence: 1, events: [] },
  trustGraph: { playerIds: [], edges: [], history: [] }, suspicionGraph: { playerIds: [], edges: [], history: [] },
  metrics: { liarExposure: null, roleExposure: { liar: null, accomplice: null, scapegoat: null }, theoryDiversity: null, participationBalance: null, trustCoverage: null, trustConcentration: null, suspicionCoverage: null, theoryShiftRate: null, averageTheoryChanges: null, liarConfidence: null, playerActivity: [], tableMetrics: [{ tableId: 'table-1', suspicionCoverage: null, theoryDiversity: null, participationBalance: null }] },
  decisions: [], directorProposals: [], regiaProposals: [],
} as unknown as LiveBrainSnapshot
const snapshotWithDecision = {
  ...snapshot,
  metrics: { ...snapshot.metrics, participationBalance: 0.2 },
  decisions: [{ type: 'LOW_ENGAGEMENT', mode: 'SUGGEST', severity: 'LOW', scope: { type: 'TABLE', tableId: 'table-1' }, evidence: { phase: 'discovery', metrics: { participationBalance: 0.2 } }, priority: 'low', reason: 'LOW_ENGAGEMENT', tableId: 'table-1', requiresMcApproval: true }],
} as unknown as LiveBrainSnapshot

describe('BrainRegiaPanel', () => {
  it('renders authoritative null metrics as insufficient data and exposes pending suggest actions', () => {
    render(<BrainRegiaPanel status="LIVE" aiState={{ status: 'DISABLED' }} snapshot={{ ...snapshot, regiaProposals: [{ id: 'p1', controlMode: 'SUGGEST', status: 'PENDING', commandType: 'CHECK_TABLE', payload: { commandType: 'CHECK_TABLE', scope: { type: 'SESSION' } } }] }} error={null} onApprove={vi.fn()} onReject={vi.fn()} onExecute={vi.fn()} />)
    expect(screen.getAllByText('Dati insufficienti')).toHaveLength(6)
    expect(screen.getByText(/Sospetti Dati insufficienti/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Approva' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rifiuta' })).toBeInTheDocument()
  })
  it('shows tables by number and decisions in Italian, without internal codes', () => {
    render(<BrainRegiaPanel status="LIVE" snapshot={snapshotWithDecision} error={null} aiState={{ status: 'DISABLED' }} onApprove={vi.fn()} onReject={vi.fn()} onExecute={vi.fn()} />)
    expect(screen.getAllByText('Tavolo 1').length).toBeGreaterThan(0)
    expect(screen.queryByText(/table-\d|NO_ACTION|LOW_ENGAGEMENT/)).not.toBeInTheDocument()
  })
})
