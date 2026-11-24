import { createTest01AuthoritativeV2 } from '../brain/test01-authoritative-v2.fixture'
import { createTest02AuthoritativeV2 } from '../brain/test02-authoritative-v2.fixture'

type RolePlaceholders = Readonly<{ liar: string; accomplice: string; scapegoat: string; investigator: string }>

const builders = {
  'A Cena Con Il Bugiardo': createTest01AuthoritativeV2,
  'La busta nera': createTest02AuthoritativeV2,
} as const

export function buildScenarioAuthority(scenarioTitle: string | null, gameId: string, players: RolePlaceholders) {
  const build = builders[scenarioTitle as keyof typeof builders] as typeof createTest01AuthoritativeV2 | undefined
  return build ? build(gameId, players) : null
}
