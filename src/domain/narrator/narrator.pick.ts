import type { NarrativePhase } from '../game/game.types'
import { NARRATOR_LINES, type NarratorEvent, type NarratorLine } from './narrator.lines'

/** Picks a variant not used yet this evening; once all are used, any variant. `random` is injectable for tests. */
export function pickNarratorLine(event: NarratorEvent, context: { phase?: NarrativePhase; tableNumber?: number }, used: ReadonlySet<string>, random: () => number = Math.random): { line: NarratorLine; text: string } | null {
  const matching = NARRATOR_LINES.filter((line) => line.event === event && (event !== 'act_start' || line.phase === context.phase))
  if (matching.length === 0) return null
  const fresh = matching.filter((line) => !used.has(line.id))
  const pool = fresh.length > 0 ? fresh : matching
  const line = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]!
  return { line, text: line.text.replaceAll('{tavolo}', String(context.tableNumber ?? '')) }
}
