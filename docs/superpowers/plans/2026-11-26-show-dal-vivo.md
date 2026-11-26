# Show dal vivo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Liar System the "Show dal vivo" look, a narrator with voice, music and sound on the room screen, a synchronized act clock and a per-table "polso", without adding phone time or changing game rules.

**Architecture:** Additive SQL (phase timestamp, stage audio settings, two read RPCs) feeds a small client domain (`game.pulse.ts`, countdown). Shared "show" components and CSS tokens restyle the room screen first, then the phone screens one at a time. The narrator is a typed line catalog plus a picker; the room screen plays it through a stage-only audio engine that degrades to captions when audio files are missing.

**Tech Stack:** React 19, TypeScript, Vite 8, Tailwind 4 + `src/styles/globals.css`, GSAP via `src/lib/motion.ts`, Supabase (PostgreSQL RPC, private Realtime), Vitest + Testing Library, pgTAP.

**Spec:** `docs/superpowers/specs/2026-11-26-show-dal-vivo-design.md`

## Global Constraints

- Phases never advance by themselves: the countdown shows `gameActs[phase].minutes` and commands nothing.
- Phones: no new notifications, no vibration for pulse, timer and pulse only on screens the guest already opens. Phones play no audio.
- Narrator speaks about whole tables only, never names a person or a role, never states case facts or hints before reveal.
- Room screen: no roles, no table theories, no scores before reveal (same rule as today's `AdminStagePage`).
- Pulse comes only from recorded game activity, aggregated per table; never microphone, camera or position; never per-person values.
- Expired countdown never goes negative: label `Ultimi minuti`.
- Arrival counter without pre-registration shows only arrivals (e.g. `23 a tavola`).
- Respect `prefers-reduced-motion` via `motionOk()`; glows only via `box-shadow`/`text-shadow` on few elements, no large filters or blurs.
- Phones 360–430 px wide; room screen 1920×1080.
- Titles in Archivo 800; Rakkas only for the logo and act names in curtains. Official logo unchanged.
- Audio: only commercially licensed or self-generated files, listed in `public/audio/LICENSES.md`.
- Regia keeps its sober style; it controls stage volume and mute.
- `AGENTS.md`: additive migrations only, never edit applied ones; RLS deny-by-default; Broadcast only wakes clients; no secrets in `VITE_*`; no remote Supabase operations.
- Copy in Italian.

## Review Focus

1. **Room screen opened without a user gesture** (browser blocks audio): it must show `Accendi il suono`, stay silent and keep captions working — no thrown errors. Test in Task 5.
2. **Phone clock wrong by minutes**: countdown must use the server offset from `server_now`, so all screens agree. Test in Task 2.
3. **Room screen reloaded mid-act**: it must not replay the act-start line or repeat a line already used this evening. Test in Task 6.
4. **Quiet table at the start of an act or table with no players**: no `table_quiet` line before half of the suggested act time; a table with no players has `pulse = null`, never a division by zero. Tests in Tasks 1 and 6.
5. **Voice files not produced yet** (decision pending): every narrator line still shows as a caption; missing audio is skipped silently. Test in Task 5.

---

### Task 1: Phase clock, stage audio settings and pulse RPCs

**Files:**
- Create: `supabase/migrations/20261127090000_show_clock_and_pulse.sql`
- Create: `supabase/tests/database/show_clock_and_pulse_test.sql`
- Modify: `src/lib/supabase/database.types.ts` (regenerate with `npx supabase gen types typescript --local`)

**Interfaces:**
- Produces (SQL):
  - `games.narrative_phase_changed_at timestamptz not null default now()`, set by a `before update` trigger whenever `narrative_phase` changes.
  - `games.stage_audio_volume numeric not null default 0.8 check (between 0 and 1)`, `games.stage_audio_muted boolean not null default false`.
  - `public.load_my_game_pulse(game_code text) returns table(narrative_phase text, phase_changed_at timestamptz, server_now timestamptz, arrived_count integer, room_pulse numeric, table_number integer, table_pulse numeric)` — anonymous joined Player only.
  - `public.load_staff_room_pulse(game_code text) returns table(table_number integer, pulse numeric, narrative_phase text, phase_changed_at timestamptz, server_now timestamptz, arrived_count integer, delivered_evidence_count integer, stage_audio_volume numeric, stage_audio_muted boolean)` — active staff only; one row per table.
  - `public.set_stage_audio(game_code text, volume numeric, muted boolean) returns void` — active staff only; sends the existing `game_state_changed` broadcast.
  - `private.table_pulse(p_game_id uuid, p_table_id uuid, p_window interval) returns numeric`.

Pulse algorithm (spec §8, window 5 minutes):

```text
signals = count within now()-window of:
  game_table_theory_history rows for the table (created_at)
  brain_missions acknowledged by Players of the table (acknowledged_at; brain_missions.session_id = game id)
  game_role_acknowledgements of Players of the table (acknowledged_at)
  game_final_scoring_answers of Players of the table (updated_at)
players = Players seated at the table
pulse = null if players = 0, else least(1, signals / players)
room_pulse = avg(pulse) over tables with players
```

- [ ] **Step 1: Write the failing pgTAP test** `show_clock_and_pulse_test.sql`, fixture in a transaction like `table_competition_v1_test.sql` (two tables, one empty). Assertions:
  - `has_function` for the three public RPCs; `anon` has no execute on any of them.
  - updating `narrative_phase` changes `narrative_phase_changed_at`; updating another column does not.
  - as a Player: `load_my_game_pulse` returns exactly one row with that Player's `table_number`, `arrived_count` equal to players in the game, `table_pulse` between 0 and 1.
  - after one table-theory insert for table 1: `table_pulse` for table 1 > 0.
  - as staff: `load_staff_room_pulse` returns one row per table; the empty table has `pulse is null`.
  - no column of either RPC result matches `role|liar|nickname` (check with `row_to_json(...)::text !~* ...`).
  - a Player calling `load_staff_room_pulse` or `set_stage_audio` raises `STAFF_ACCESS_DENIED`; `set_stage_audio` with volume `1.5` raises `INVALID_STAGE_AUDIO`.
- [ ] **Step 2: Run it** — `npx supabase test db --local` → FAIL (functions missing).
- [ ] **Step 3: Write the migration** with the interfaces above. Private impl functions are `security definer set search_path = ''`; public wrappers `security invoker`; revoke from `public, anon`, grant `authenticated`, following `20261126120000_table_competition_v1.sql`.
- [ ] **Step 4: Apply and test** — `npx supabase migration up --local && npx supabase test db --local` → `Result: PASS`; `npx supabase db lint --local --schema public,private --fail-on error` → exit 0.
- [ ] **Step 5: Regenerate types**, `npx tsc -b` → no errors.
- [ ] **Step 6: Commit** — `feat: phase clock, stage audio settings and table pulse`.

### Task 2: Client pulse reads and act countdown

**Files:**
- Create: `src/domain/game/game.pulse.ts`, `src/domain/game/game.pulse.test.ts`
- Create: `src/domain/game/act-countdown.ts`, `src/domain/game/act-countdown.test.ts`

**Interfaces:**
- Consumes: Task 1 RPCs.
- Produces:
  - `type GamePulse = { phase: NarrativePhase; phaseChangedAtMs: number; serverOffsetMs: number; arrivedCount: number; roomPulse: number | null; tableNumber: number; tablePulse: number | null }`
  - `type StaffRoomPulse = { phase: NarrativePhase; phaseChangedAtMs: number; serverOffsetMs: number; arrivedCount: number; deliveredEvidenceCount: number; audio: { volume: number; muted: boolean }; tables: { tableNumber: number; pulse: number | null }[] }`
  - `loadMyGamePulse(gameCode: string): Promise<Result<GamePulse>>`, `loadStaffRoomPulse(gameCode: string): Promise<Result<StaffRoomPulse>>`, `setStageAudio(gameCode: string, volume: number, muted: boolean): Promise<Result<void>>`
  - `actCountdown(nowMs: number, serverOffsetMs: number, phaseChangedAtMs: number, minutes: number): { remainingSeconds: number; label: string; overtime: boolean; elapsedRatio: number }` — `label` is `mm:ss` or `Ultimi minuti`; `elapsedRatio` is elapsed/suggested, clamped to `[0, 1]`.
  - `useActCountdown(input: { phaseChangedAtMs: number; serverOffsetMs: number; minutes: number } | null): ReturnType<typeof actCountdown> | null` — ticks every second.
  - `serverOffsetMs = Date.parse(server_now) - Date.now()` at read time.

- [ ] **Step 1: Write failing tests**
  - `actCountdown(now, 0, now - 60_000, 15)` → `{ remainingSeconds: 840, label: '14:00', overtime: false }`.
  - clock skew: `actCountdown(now, -180_000, now - 240_000, 15)` → `label: '10:00'` (phone 3 minutes fast).
  - `actCountdown(now, 0, now - 16 * 60_000, 15)` → `{ remainingSeconds: 0, label: 'Ultimi minuti', overtime: true, elapsedRatio: 1 }`.
  - `loadMyGamePulse` maps a mocked RPC row to `GamePulse` and keeps `null` pulses as `null`; RPC error `PLAYER_NOT_JOINED` maps to `code: 'PLAYER_NOT_JOINED'` (pattern: `player.table-theory.ts`).
- [ ] **Step 2: Run** — `npx vitest run src/domain/game` → FAIL.
- [ ] **Step 3: Implement** the interfaces.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — `feat: client pulse reads and act countdown`.

### Task 3: Show tokens and base components

**Files:**
- Modify: `src/styles/globals.css` (add a `/* show */` section; keep existing tokens)
- Create: `src/components/show/ActHeader.tsx`, `Countdown.tsx`, `PulseBar.tsx`, `NoseLine.tsx`, `src/components/show/show.test.tsx`

**Interfaces:**
- Produces:
  - CSS tokens on `:root`: `--show-black: #07070a; --show-red: #ff2b47; --show-orange: #ff8a3d; --show-muted: #9a9aa6; --show-panel: #14141b; --show-line: #26262f; --show-glow: 0 0 18px rgba(255,43,71,.55)`; classes `.show-surface`, `.show-action` (primary button: red→orange gradient, 14px radius, glow).
  - `ActHeader({ phase }: { phase: string })` — `Atto {numeral} · {name}` from `getGameAct`, uppercase, red.
  - `Countdown({ countdown, caption, size }: { countdown: ReturnType<typeof actCountdown>; caption: string; size: 'md' | 'xl' })` — tabular digits; when `overtime` it adds class `is-overtime` (slow pulse, disabled with reduced motion).
  - `PulseBar({ label, value, caption }: { label: string; value: number | null; caption?: string })` — `role="meter"`, `aria-valuemin=0`, `aria-valuemax=100`, `aria-valuenow` rounded percent; `null` renders the label with `—` and no fill.
  - `NoseLine({ grow }: { grow: number })` — red glowing line whose width animates to `grow` (0–1) with GSAP when `motionOk()`, else set directly.

- [ ] **Step 1: Write failing tests**: `Countdown` renders `14:00` and the caption; overtime renders `Ultimi minuti` with class `is-overtime`; `PulseBar` value `0.42` → `aria-valuenow="42"`; `null` → text `—` and no `aria-valuenow`; `ActHeader phase="comparison"` → `Atto IV · Il confronto`.
- [ ] **Step 2: Run** `npx vitest run src/components/show` → FAIL.
- [ ] **Step 3: Implement** tokens and components.
- [ ] **Step 4: Run** → PASS; `npm run lint` clean.
- [ ] **Step 5: Commit** — `feat: show tokens and base components`.

### Task 4: Narrator catalog and picker

**Files:**
- Create: `src/domain/narrator/narrator.lines.ts`, `src/domain/narrator/narrator.pick.ts`, `src/domain/narrator/narrator.test.ts`

**Interfaces:**
- Produces:
  - `type NarratorEvent = 'room_open' | 'act_start' | 'evidence_released' | 'table_quiet' | 'table_buzzing' | 'vote_open' | 'vote_last_minute' | 'vote_closed' | 'reveal_waiting' | 'tie' | 'winner'`
  - `type NarratorLine = Readonly<{ id: string; event: NarratorEvent; phase?: NarrativePhase; text: string; audio?: string }>` — `text` may contain only the placeholder `{tavolo}`; `audio` is a file name under `public/audio/voice/`.
  - `NARRATOR_LINES: readonly NarratorLine[]`
  - `pickNarratorLine(event: NarratorEvent, context: { phase?: NarrativePhase; tableNumber?: number }, used: ReadonlySet<string>, random?: () => number): { line: NarratorLine; text: string } | null` — filters by event and (for `act_start`) phase; prefers lines not in `used`; when all matching lines are used it picks among all of them; fills `{tavolo}`; returns `null` if no line exists.

Catalog content rules: at least 2 variants per event, and for `act_start` at least 2 per phase from `role_reveal` to `reveal`. Voice: direct, incalzante, ironico. Examples to keep:
- `act_start` / `comparison`: «Alzatevi. Qualcuno, a un altro tavolo, sa esattamente ciò che vi manca.»
- `table_quiet`: «Tavolo {tavolo}, siete molto tranquilli. Chi tace, di solito, ha qualcosa da nascondere.»
- `vote_last_minute`: «Un minuto. Poi nessun ripensamento.»

- [ ] **Step 1: Write failing tests**: every event has ≥ 2 lines; every phase `role_reveal…reveal` has ≥ 2 `act_start` lines; no `text` contains a placeholder other than `{tavolo}`; no `text` matches `/bugiardo è|complice è|capro/i`; three picks with an accumulating `used` set never repeat while unused lines remain; `{tavolo}` is replaced with `3`; unknown phase for `act_start` returns `null`.
- [ ] **Step 2: Run** `npx vitest run src/domain/narrator` → FAIL.
- [ ] **Step 3: Write the catalog and picker.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — `feat: narrator line catalog and picker`.

### Task 5: Stage audio engine and Regia audio controls

**Files:**
- Create: `src/lib/audio/stage-audio.ts`, `src/lib/audio/stage-audio.test.ts`
- Create: `public/audio/manifest.json`, `public/audio/LICENSES.md`, `public/audio/sfx/` and `public/audio/music/` with licensed files
- Modify: `src/pages/admin/AdminGamePage.tsx` — add a "Schermo sala: volume / silenzia" control in the existing `Schermo sala` area, calling `setStageAudio`

**Interfaces:**
- Consumes: `NarratorLine` (Task 4), `setStageAudio` (Task 2).
- Produces:
  - manifest shape: `{ "cues": { "act": "sfx/act.mp3", "evidence": "...", "verdict": "...", "tick": "...", "reveal": "..." }, "music": { "<NarrativePhase>": "music/....mp3" } }`
  - `type StageCue = 'act' | 'evidence' | 'verdict' | 'tick' | 'reveal'`
  - `createStageAudio(options: { manifestUrl: string; createAudio?: (src: string) => HTMLAudioElement }): StageAudio`
  - `interface StageAudio { readonly unlocked: boolean; unlock(): Promise<boolean>; preload(): Promise<void>; playCue(cue: StageCue): void; playMusic(phase: NarrativePhase): void; speak(line: NarratorLine, tableNumber?: number): Promise<void>; setVolume(volume: number): void; setMuted(muted: boolean): void; dispose(): void }`
  - Music ducks to 30% while `speak` plays; `speak` resolves immediately when `line.audio` is missing or fails to load.

- [ ] **Step 1: Write failing tests** with a fake `createAudio`: before `unlock()` every play call is a no-op and nothing throws; `unlock()` returning false (play rejected) keeps `unlocked=false`; `speak` on a line without `audio` resolves without creating an element; a missing file (fake `play()` rejects) resolves and does not throw; `setMuted(true)` sets volume 0 on music and voice; music volume is 0.3×master during `speak` and restored after.
- [ ] **Step 2: Run** `npx vitest run src/lib/audio` → FAIL.
- [ ] **Step 3: Implement** the engine, add the licensed sound and music files and list each with source and license in `LICENSES.md`; add the Regia control.
- [ ] **Step 4: Run** → PASS; `npx tsc -b`, `npm run lint` clean.
- [ ] **Step 5: Commit** — `feat: stage audio engine and Regia volume control`.

### Task 6: Room screen as the stage

**Files:**
- Modify: `src/pages/admin/AdminStagePage.tsx`, `src/pages/admin/AdminStagePage.test.tsx`, `src/styles/globals.css` (stage section)
- Create: `src/pages/admin/stage-narration.ts`, `src/pages/admin/stage-narration.test.ts`

**Interfaces:**
- Consumes: Tasks 2–5.
- Produces: `decideStageNarration(previous: StaffRoomPulse | null, current: StaffRoomPulse, countdown: ReturnType<typeof actCountdown>, spoken: ReadonlySet<string>): { event: NarratorEvent; tableNumber?: number; key: string; cue?: StageCue } | null` — `key` identifies the moment (e.g. `act_start:comparison`, `table_quiet:comparison:4`) and is stored in `spoken` so a moment is narrated once per evening.

Rules:
- phase changed → `act_start` (cue `act`); entering `final_vote` → `vote_open`; entering `reveal` → `reveal_waiting`.
- `deliveredEvidenceCount` increased → `evidence_released` (cue `evidence`).
- `table_quiet` only when `countdown.elapsedRatio >= 0.5`, table pulse `< 0.2` and not `null`, phases `discovery | comparison | pressure | deliberation`; at most one table per refresh.
- `table_buzzing` when a table pulse `>= 0.8`, once per table per act.
- `final_vote` and `remainingSeconds <= 60` → `vote_last_minute` (cue `tick`).
- at reveal with published results: tie at rank 1 → `tie`, else `winner` (cue `verdict`).

Page layout (spec §7 tappa 2, mockup `show-dal-vivo.html`): act header, big title (`getGameAct(phase).line`), `Countdown size="xl"`, one card per table with `PulseBar` and caption (`in fermento` ≥ 0.8, `discute` ≥ 0.4, `troppo silenzioso…` < 0.2 after half act, otherwise empty), narrator caption at the bottom. Keep today's lobby QR, unveil and ranking flows with the new style. First screen shows a full-width button `Accendi il suono` that calls `unlock()` + `preload()` and requests fullscreen. `spoken` is persisted in `sessionStorage` under `liar-stage-spoken:<gameCode>` (wrapped in try/catch).

- [ ] **Step 1: Write failing tests** for `decideStageNarration`: phase change returns `act_start` once and `null` when its key is already in `spoken`; quiet table at `elapsedRatio 0.3` → `null`, at `0.6` → `table_quiet` with that table; empty table (`pulse null`) never `table_quiet`; evidence count 2→3 → `evidence_released`; last minute in `final_vote` → `vote_last_minute`.
- [ ] **Step 2: Extend `AdminStagePage.test.tsx`**: without unlocking, the page shows `Accendi il suono` and the narrator caption still renders; the roles RPC is not called before the unveil button (existing guarantee); no text matches a role word before reveal.
- [ ] **Step 3: Run** → FAIL.
- [ ] **Step 4: Implement** `stage-narration.ts` and the page.
- [ ] **Step 5: Run** `npx vitest run src/pages/admin` → PASS.
- [ ] **Step 6: Browser check** at 1920×1080 against local Supabase (`TEST02` after `npm run qa:test02-fixture`): lobby, an act with the clock, reveal. Save screenshots, compare with the mockup.
- [ ] **Step 7: Commit** — `feat: room screen as the stage with narrator and sound`.

### Task 7: Phone arrival screen

**Files:**
- Modify: `src/pages/player/PlayerShellPage.tsx` (lobby branch), `src/pages/player/PlayerShellPage.test.tsx`, `src/styles/globals.css`

**Interfaces:**
- Consumes: `loadMyGamePulse` (Task 2), `NoseLine`, `pickNarratorLine('room_open', …)` (text only).

Screen: `Sei dentro, {nickname}.`, `Tavolo N · posto M`, `NoseLine`, `{arrivedCount} a tavola` in large digits, one narrator line, the existing waiting state as a secondary button. Refresh the pulse on the existing realtime wake-up and on mount; no polling faster than today.

- [ ] **Step 1: Failing test**: lobby state with mocked pulse `arrivedCount: 23` shows `23` and `a tavola`; no element with `role="meter"` on this screen.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Browser check** at 375×812 on `TEST01`. **Step 6: Commit** — `feat: show arrival screen on the phone`.

### Task 8: Phone act screen

**Files:**
- Modify: `src/pages/player/PlayerShellPage.tsx` (act phases `discovery | comparison | pressure | deliberation`), `PlayerShellPage.test.tsx`, `src/styles/globals.css`

Screen order: `ActHeader`, short title (`getGameAct(phase).line`), `Countdown size="md" caption="al prossimo atto"`, narrator line (`act_start`, text only), the existing mission / evidence / table-theory content unchanged in behaviour, then two `PulseBar`s: `Temperatura della sala` (`roomPulse`) and `Il tuo tavolo` (`tablePulse`). Existing `ActCurtain` keeps playing on phase change.

- [ ] **Step 1: Failing tests**: in `comparison` with pulse mocked, the page shows `Atto IV · Il confronto`, a countdown, two meters with the right labels; the existing table-theory test still passes.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Browser check** at 375×812. **Step 6: Commit** — `feat: show act screen on the phone`.

### Task 9: Phone vote screen

**Files:**
- Modify: `src/pages/player/PlayerFinalVotePanel.tsx`, `src/pages/player/PlayerFinalVotePanel.test.tsx`, `src/pages/player/PlayerShellPage.tsx` (pass countdown), `src/styles/globals.css`

Screen: `ActHeader`, title `Un nome.`, `Countdown size="md" caption="alla chiusura"`, two-column candidate cards (nickname + `tavolo N`, selected card with red glow; long nicknames wrap, never overflow), confidence, one `Conferma il voto` button. Behaviour of submission unchanged.

- [ ] **Step 1: Failing tests**: candidates show `tavolo N`; a 40-character nickname renders inside a card with class `show-candidate` (its CSS sets `overflow-wrap: anywhere`); button text `Conferma il voto`; existing submit test passes.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Browser check.** **Step 6: Commit** — `feat: show vote screen on the phone`.

### Task 10: Remaining player screens in the show style

**Files:**
- Modify: `src/pages/player/PlayerEntryPage.tsx`, `PlayerProfilePage.tsx`, `PlayerAvatarStep.tsx`, `PlayerRoleCard.tsx`, `PlayerEvidencePanel.tsx`, `PlayerTableTheoryPanel.tsx`, `PlayerRevealPanel.tsx`, `PlayerFeedbackPanel.tsx`, `src/styles/globals.css`

Visual-only: apply tokens, `show-action` primary buttons, Archivo 800 titles. No flow or copy changes except where Task 11 says so.

- [ ] **Step 1:** Run `npx vitest run src/pages/player` → record the passing baseline.
- [ ] **Step 2: Restyle** the screens.
- [ ] **Step 3:** Run the same command → still PASS; `npm run lint` clean.
- [ ] **Step 4: Browser check** at 375×812 of each screen reachable on `TEST01`, with `prefers-reduced-motion` on once.
- [ ] **Step 5: Commit** — `style: show look on the remaining player screens`.

### Task 11: UX fixes found in review

**Files:**
- Modify: `src/pages/player/PlayerProfilePage.tsx`, `src/pages/player/PlayerAvatarStep.tsx` and their tests
- Modify: `src/components/admin/BrainRegiaPanel.tsx` (and the Liar Brain page it renders in `AdminGamePage.tsx`), `src/components/admin/BrainRegiaPanel.test.tsx`
- Create: `src/domain/brain/brain.labels.ts`, `src/domain/brain/brain.labels.test.ts`

**Interfaces:**
- Produces: `brainDecisionLabel(type: BrainDecisionType): string` (Italian, e.g. `NO_ACTION` → `Nessun intervento necessario`, `INACTIVE_PLAYER` → `Un giocatore è inattivo`); `brainTableLabel(tableRef: string, tableNumber?: number): string` → `Tavolo N`, never `table-N`.

Fixes: one numbered profile path (avatar is step 1 of 4, then 2/4, 3/4, 4/4); active `Continua` uses `show-action`; `Continua senza foto` styled as an enabled secondary button. The duplicate question (spec §10) is **not** removed until the client decides.

- [ ] **Step 1: Failing tests**: profile shows `1/4` on avatar and `2/4` on the next question; `brainDecisionLabel` covers every `BrainDecisionType` (iterate the union's runtime list) with a non-empty Italian string; Brain panel renders `Tavolo 1` and no text matching `/table-\d|NO_ACTION/`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Full gates**: `npx tsc -b`, `npm run lint`, `npx vitest run`, `npm run build`, `npx supabase test db --local` → all pass.
- [ ] **Step 6: Commit** — `fix: profile progress, button affordance and readable Liar Brain labels`.

### Task 12: Narrator voice files (blocked on the client's voice decision)

**Files:**
- Create: `scripts/generate-narrator-voice.mjs` (only if a synthetic voice is chosen), `public/audio/voice/*.mp3`
- Modify: `src/domain/narrator/narrator.lines.ts` (fill `audio` on each line), `public/audio/LICENSES.md`

Do not start until the client chooses synthetic voice (which service, budget) or a voice actor (spec §10). Either way the output is one file per `NarratorLine.id`, named `<id>.mp3`; lines with `{tavolo}` get one file per table number 1–5 named `<id>-t<N>.mp3`, and the stage resolves that name in `speak`. API keys stay in local environment variables, never in `VITE_*` or the repository.

- [ ] **Step 1:** Add a Vitest check that every `NarratorLine.audio` exists under `public/audio/voice/`.
- [ ] **Step 2:** Produce the files, fill `audio`, run the check → PASS.
- [ ] **Step 3:** Browser check on the room screen with sound on. **Step 4: Commit** — `feat: narrator voice`.
