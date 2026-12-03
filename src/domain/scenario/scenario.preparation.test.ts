import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, normalize, relative } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { prepareScenarioForGame } from './scenario.preparation'

const gameId = 'a0000000-0000-0000-0000-000000000051'
const roster = ['p1', 'p2', 'p3', 'p4'].map((id, index) => ({ player_id: `b0000000-0000-0000-0000-00000000000${index + 1}`, joined_at: `2026-12-03T20:0${index}:00Z`, nickname: id }))

function fakeClient(options: { title?: string | null; players?: typeof roster; failSave?: string } = {}) {
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === 'get_staff_game_overview') return { data: [{ id: gameId, scenario_title: options.title === undefined ? 'La busta nera' : options.title }], error: null }
    if (name === 'get_staff_game_roster') return { data: options.players ?? roster, error: null }
    if (name === 'save_authoritative_game_package_v2') {
      if (options.failSave) return { data: null, error: { message: options.failSave } }
      return { data: [{ id: 'pkg-1', game_id: args.game_id, package_fingerprint: args.package_fingerprint, scenario_version_id: args.scenario_version_id, package_snapshot: args.package_snapshot, evidence_catalog: args.catalog_snapshot, mission_blueprint_snapshot: args.mission_blueprint_snapshot, sequence: 1, created_at: '2026-12-03T20:10:00Z' }], error: null }
    }
    if (name === 'publish_game_scenario_truth_v2') return { data: [{ id: 'truth-1', game_id: args.game_id, truth_fingerprint: args.truth_fingerprint, truth_snapshot: args.truth_snapshot, created_at: '2026-12-03T20:10:00Z', locked_at: '2026-12-03T20:10:00Z' }], error: null }
    return { data: null, error: { message: `unexpected ${name}` } }
  })
  return { client: { rpc } as never, rpc }
}

describe('prepareScenarioForGame (server side)', () => {
  it('builds the scenario for the game and publishes package then truth through the staff RPCs', async () => {
    const { client, rpc } = fakeClient()
    await expect(prepareScenarioForGame(client, ' TEST02 ')).resolves.toBe('PREPARED')
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(['get_staff_game_overview', 'get_staff_game_roster', 'save_authoritative_game_package_v2', 'publish_game_scenario_truth_v2'])
    expect(rpc.mock.calls[0]![1]).toEqual({ p_game_code: 'TEST02' })
    expect(rpc.mock.calls[2]![1]).toMatchObject({ game_id: gameId })
  })

  it('refuses before building when fewer than four players are seated', async () => {
    const { client, rpc } = fakeClient({ players: roster.slice(0, 3) })
    await expect(prepareScenarioForGame(client, 'TEST02')).resolves.toBe('NOT_ENOUGH_PLAYERS')
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('reports an unknown scenario, changed players and denied staff as distinct outcomes', async () => {
    await expect(prepareScenarioForGame(fakeClient({ title: 'Altro scenario' }).client, 'TEST02')).resolves.toBe('SCENARIO_NOT_PLAYABLE')
    await expect(prepareScenarioForGame(fakeClient({ failSave: 'CONFLICTING_PACKAGE' }).client, 'TEST02')).resolves.toBe('PLAYERS_CHANGED')
    await expect(prepareScenarioForGame(fakeClient({ failSave: 'STAFF_ACCESS_DENIED' }).client, 'TEST02')).resolves.toBe('STAFF_ACCESS_DENIED')
  })
})

// The scenario solution must stay on the server: no browser module may (statically or lazily) import the preparation.
describe('browser bundle boundary', () => {
  const src = normalize(join(__dirname, '../..'))
  const files = new Map<string, string>()
  const walk = (dir: string) => readdirSync(dir).forEach((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path)
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) files.set(path, readFileSync(path, 'utf8'))
  })
  walk(src)
  const resolve = (from: string, spec: string) => ['', '.ts', '.tsx'].map((ext) => normalize(join(dirname(from), spec + ext))).find((path) => files.has(path))
  const importPattern = /^(?!import type)(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)/gm

  it('keeps scenario content and its solution out of everything the app loads', () => {
    const reached = new Set<string>()
    const stack = [join(src, 'main.tsx')]
    while (stack.length) {
      const file = stack.pop()!
      if (reached.has(file)) continue
      reached.add(file)
      for (const match of files.get(file)!.matchAll(importPattern)) { const next = resolve(file, match[1] ?? match[2]!); if (next) stack.push(next) }
    }
    // The walk must really cover the app, or the check below would pass on nothing.
    for (const page of ['pages/player/PlayerShellPage.tsx', 'pages/admin/AdminGamePage.tsx', 'domain/session/staff.game.scenario.ts']) expect(reached.has(join(src, page))).toBe(true)
    const serverOnly = ['domain/scenario/scenario.preparation.ts', 'domain/scenario/scenario.authority-catalog.ts', 'domain/scenario/scenario.canonical.ts', 'domain/brain/brain.final-theory-v2.ts']
    expect(serverOnly.filter((path) => reached.has(join(src, path))).map((path) => relative(src, join(src, path)))).toEqual([])
  })
})
