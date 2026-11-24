# Milestone 1.1G — Final Browser QA

Date: 2026-11-07  
Checkout: `/Users/monkeyp_h/Desktop/liar-system`  
Branch: `feature/table-scoring-v1`  
Runtime: OrbStack, isolated local Supabase project `liar-system-1-1g-qa-20261107`

## Decision

**GO for the targeted provisioning correction and the TEST02 browser path in the isolated QA runtime.**  
**NO-GO for claiming a clean 954/954 pgTAP baseline:** the fresh database run executed 928 assertions; the 26-assert TEST02 pressure file aborted because the fresh seed contains no canonical TEST02 authority/truth fixture. The separate reusable-authority TEST02 file also requires that fixture and reported 32 dependent failures. No production or remote database was touched.

## Protection and scope

- Verified the five Milestone 1.1F local commits were present: `a48fa14`, `1121ab9`, `f2d2ef9`, `74b2d40`, `b1759ac`.
- Created a durable pre-change snapshot at `/Users/monkeyp_h/Desktop/liar-system-snapshots/1.1g-pre-20261107-150031`, including tracked/untracked state, worktree archive, patches and SHA-256 manifest.
- Preserved the existing untracked QA artifacts and did not modify the previous QA clone or its completed/partial games.
- No commit, push, merge, deploy, remote database access, reset of an earlier QA game, or destructive cleanup was performed.

## Root cause of `Posto già occupato`

The old provisioning fixture inserted only five Player rows, while the browser harness opened eight new Anonymous Auth sessions and attempted the eight fixed seats. The first five seats were already bound to different Auth UIDs, so `join_game` correctly returned `SEAT_TAKEN`. This was a fixture/session identity mismatch, not a table-capacity or RLS failure.

The first corrective attempt exposed a second, precise harness defect: the app uses the deliberate storage key `liar-system-player-auth`, while the harness initially wrote `sb-127-auth-token`. The app therefore ignored the pre-provisioned session, called Anonymous signup, and generated a replacement UID. The server again correctly rejected the occupied seat. The harness now restores the app's actual Player storage key.

## Changes in the checkout

- `scripts/provision-test02-isolated.ts`
  - Provisions eight unique Anonymous Auth sessions and eight Player rows.
  - Assigns table 1 seats 1–4 and table 2 seats 1–4.
  - Writes a mode `0600` local session manifest for the authorized E2E harness only.
- `scripts/provision-test02-isolated.test.ts`
  - Expects eight unique Auth IDs.
- `scripts/test02-browser-harness.mjs`
  - Restores each preassigned session independently using `liar-system-player-auth`.
  - Keeps private storage state under the QA artifact directory and does not print tokens.

No gameplay rule, Scenario Authority, role assignment rule, RLS policy, scoring weight, or migration was changed.

## Provisioning evidence

Fresh runtime verification on DB port `60422`:

| Check | Result |
|---|---:|
| Players | 8 |
| Distinct Anonymous Auth UIDs | 8 |
| Tables | 2 |
| Seats table 1 / table 2 | 4 / 4 |
| Duplicate game/table/seat rows | 0 |
| Staff session | 1 independent password-authenticated session |
| Migrations from zero | 77 applied |

The manifest contained eight distinct `authUserId` values and the exact seat map above. The browser harness successfully created eight independent Player contexts and reached the Player session route without creating replacement identities.

## Browser TEST02 result

Executed against the consolidated checkout and the new isolated runtime:

1. ENTRA and Quick Profile for eight preassigned Anonymous identities.
2. Staff lifecycle start and role-selection start through Control Room UI.
3. Liar and Accomplice offers accepted through Player UI.
4. Role reveal acknowledged by all eight Players; Capro Espiatorio was shown as Investigator-facing.
5. Staff advanced Briefing, Discovery, Comparison, Pressure and Deliberation.
6. Staff advanced Final Vote only after the role gate was satisfied.
7. Eight Final Vote submissions were made through Player UI and persisted.
8. Six eligible investigative scoring answers were made through the Player scoring UI; Liar and Accomplice were excluded by the server contract.
9. Staff advanced to Reveal and published through `Pubblica classifica` in the Control Room.
10. Player Reveal and final leaderboard were observed; the persisted Player snapshot included the canonical Reveal and both table results.

Persisted counts after publication:

| Relation | Count |
|---|---:|
| `game_final_votes` | 8 |
| `game_final_scoring_answers` | 6 |
| `game_table_scoring_results` | 2 |

Results in this run:

| Table | Score | Rank |
|---|---:|---:|
| 1 | 20.00 | 1 |
| 2 | 20.00 | 1 |

The equal rank is a real server result for the deliberately symmetric synthetic answers, not a frontend fallback. The scoring rows were created by the server-side publication RPC. Repeating the Staff publication command kept exactly two result rows (`2` rows, `2` distinct tables), demonstrating idempotent publication. No `Completa partita` command was used.

Private browser evidence was kept outside Git under `/tmp/liar-1-1g-browser-final/`; the principal screenshot was `reveal/player-1-reveal-leaderboard.png`. Session files and traces are not included in this report.

## Regression results

### PASS

- TypeScript: `npx tsc --noEmit`.
- Vitest: **109 files passed; 655 tests passed; 3 tests skipped**.
- ESLint: `npm run lint`.
- Vite build: `npm run build`.
- Fresh isolated migration application: **77/77**.
- Core pgTAP/RLS/RPC suites outside the TEST02 fixture-dependent files: passed.
- Browser provisioning: 8 unique identities, 8 seats, no duplicate Player/Auth binding.
- Role privacy, role acknowledgement, Final Vote lock path, Player-safe scoring options, server publication and Reveal path: exercised in QA.

### FAIL / INCOMPLETE

- Full fresh pgTAP command: **928 assertions executed, 26 not executed because `test02_pressure_evidence_test.sql` aborts at `SCENARIO_NOT_READY`**.
- `test02_reusable_authority_reset_test.sql`: the fresh seed lacks the required TEST02 package/truth authority, so its initial authority checks fail and 32 dependent assertions fail (`GAME_NOT_COMPLETABLE`, `SCENARIO_NOT_READY`, and downstream expected-state failures).

These failures identify a reproducibility/fixture contract gap, not a demonstrated migration regression. The existing test files assume a canonical TEST02 authority fixture that is not included in a bare migration-plus-default-seed database. The baseline remains **954/954 historical**, while this fresh unprovisioned run is **928 executed + 26 blocked by missing fixture setup**.

### SKIP

- The three existing Vitest skips remain unchanged and were not altered to obtain PASS.
- A second full eight-browser post-refresh assertion was not used as a new PASS claim where the local Vite/API load timed out under concurrent reload; the persisted counts, successful initial eight-context harness run, Player Reveal evidence and one direct refreshed Player snapshot remain the authoritative evidence for this run.

## Recovery and remaining risks

- Anonymous identity recovery is still not implemented. A lost session cannot safely be replaced by nickname or seat. A future recovery contract must require Staff authorization plus proof-of-possession, one-time expiry, audit logging, revocation and concurrency tests while preserving the existing Player row, role and votes.
- pgTAP should be made reproducible by explicitly provisioning the canonical TEST02 authority/truth fixture inside an isolated disposable test setup before the two TEST02-dependent files run, or by splitting those tests into a fixture-gated suite. This was not weakened or patched in this milestone.
- The equal-score tie is valid for this synthetic answer set; it is not evidence of ranking differentiation.

## Final GO / NO-GO

**GO** to continue UI refinement based on the corrected eight-player provisioning and the demonstrated Final Vote → scoring → publish → Reveal flow in isolated QA.  
**NO-GO** to sign off the database regression as a clean baseline or to treat anonymous-session recovery as production-ready until the fixture-isolated pgTAP run reaches 954/954 and the recovery contract is implemented and tested.
