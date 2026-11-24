import { chromium } from 'playwright'
import fs from 'node:fs/promises'
import path from 'node:path'

const baseUrl = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4174'
const gameCode = process.env.E2E_GAME_CODE ?? 'TEST02-1D'
const artifactDir = process.env.E2E_ARTIFACT_DIR ?? path.resolve('output/playwright/milestone-1-1d')
const sessionManifestPath = process.env.E2E_SESSION_MANIFEST
const manifest = sessionManifestPath ? JSON.parse(await fs.readFile(sessionManifestPath, 'utf8')) : null
const playerCount = manifest?.players?.length ?? 8
const players = manifest?.players ?? Array.from({ length: playerCount }, (_, index) => ({ nickname: `1D Player ${index + 1}`, table: index < 4 ? 1 : 2, seat: index < 4 ? index + 1 : index - 3 }))
const supabaseApiUrl = process.env.E2E_SUPABASE_URL ?? 'http://127.0.0.1:54321'

function storageStateFor(session) {
  if (!session) return undefined
  // The app intentionally isolates Player auth from other Supabase clients.
  // Reuse that contract so a pre-provisioned Anonymous identity is restored
  // instead of silently creating a new UID and colliding with its seat.
  const storageKey = 'liar-system-player-auth'
  return { cookies: [], origins: [{ origin: new URL(baseUrl).origin, localStorage: [{ name: storageKey, value: JSON.stringify(session) }] }] }
}

await fs.mkdir(path.join(artifactDir, 'storage'), { recursive: true })
await fs.mkdir(path.join(artifactDir, 'screenshots'), { recursive: true })
await fs.mkdir(path.join(artifactDir, 'traces'), { recursive: true })

async function withRetry(action, attempts = 3) {
  let lastError
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try { return await action() } catch (error) { lastError = error; if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, attempt * 750)) }
  }
  throw lastError
}

async function persistPrivateStorageState(context, filePath) {
  const state = await context.storageState()
  await fs.writeFile(filePath, JSON.stringify(state, null, 2), { mode: 0o600 })
}

async function preparePlayer(browser, player, index) {
  const storagePath = path.join(artifactDir, 'storage', `player-${index + 1}.json`)
  const hasStorage = await fs.access(storagePath).then(() => true).catch(() => false)
  const context = await browser.newContext({ storageState: hasStorage ? storagePath : storageStateFor(player.session) })
  await context.tracing.start({ screenshots: true, snapshots: false, sources: false })
  const page = await context.newPage()
  try {
    await withRetry(() => page.goto(`${baseUrl}/play/${encodeURIComponent(gameCode)}`, { waitUntil: 'domcontentloaded', timeout: 30_000 }))
    const enter = page.getByRole('button', { name: 'Entra', exact: true }).first()
    if (await enter.isVisible().catch(() => false)) { await enter.click({ force: true }); await page.locator('[role="dialog"]').waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => undefined) }
    if (await page.getByLabel('Nickname').isVisible().catch(() => false)) {
      await page.getByLabel('Nickname').fill(player.nickname)
      await page.getByLabel('Numero tavolo').fill(String(player.table))
      await page.getByLabel('Numero posto').fill(String(player.seat))
      await page.getByRole('button', { name: 'Entra nel gioco' }).click()
      await page.waitForURL(`**/play/${gameCode}/profile`, { timeout: 30_000 })
      await page.getByRole('button', { name: 'Continua senza foto' }).click()
      for (const label of ['Partecipo', 'Serena', 'Equilibrato']) { await page.getByText(label, { exact: true }).click(); await page.getByRole('button', { name: /Continua|Entra nella serata/ }).click() }
      await page.waitForURL(`**/play/${gameCode}/session`, { timeout: 30_000 })
    }
    await persistPrivateStorageState(context, storagePath)
    await page.screenshot({ path: path.join(artifactDir, 'screenshots', `player-${index + 1}-session.png`), fullPage: true })
    return { context, page, storagePath }
  } catch (error) {
    await page.screenshot({ path: path.join(artifactDir, 'screenshots', `player-${index + 1}-failure.png`), fullPage: true }).catch(() => undefined)
    await context.tracing.stop({ path: path.join(artifactDir, 'traces', `player-${index + 1}-failure.zip`) }).catch(() => undefined)
    await context.close()
    throw error
  }
}

const browser = await chromium.launch({ headless: true })
const sessions = []
try {
  for (const [index, player] of players.entries()) sessions.push(await preparePlayer(browser, player, index))
  console.log(JSON.stringify({ gameCode, playerContexts: sessions.length, storageStates: sessions.map(({ storagePath }) => path.relative(process.cwd(), storagePath)) }))
} finally {
  for (const { context } of sessions) await context.tracing.stop({ path: path.join(artifactDir, 'traces', 'player-session.zip') }).catch(() => undefined)
  await Promise.all(sessions.map(({ context }) => context.close()))
  await browser.close()
}
