import { getGameAct } from '../../domain/game/game.acts'

export function ActHeader({ phase }: { phase: string }) {
  const act = getGameAct(phase)
  return <p className="show-act">Atto {act.numeral} · {act.name}</p>
}
