# TEST01 canonical QA authority

`TEST01_CANONICAL_QA_V1` is deterministic fictional local-QA input. It is not
production content, a contract-test fixture, or a production fallback.

The fixture accepts the actual TEST01 roster as input and lets the existing
Role Engine choose the single LIAR. It then runs the production domain chain:

`trusted material -> Controlled Lie -> scenario compilation/binding -> InvestigationPair -> FragmentGraph -> resilient plan -> table distribution -> phased release -> AuthoritativeGamePackage -> CanonicalPlayerEvidenceCatalog`.

`provisionTest01CanonicalQa` is guarded by all of:

- `environment === development`
- local Supabase hostname (`localhost` or `127.0.0.1`)
- `TEST01_CANONICAL_QA_ENABLED=1`
- game code `TEST01`

It persists only through `save_authoritative_game_package`,
`save_game_scenario_truth`, and `lock_game_scenario_truth`. Fingerprint
idempotency, advisory locks, and conflicting-authority rejection remain server
responsibilities. No truth snapshot or package row is inserted directly.

The existing `reset_game_for_testing` flow is not a canonical-authority reset:
it does not explicitly rebuild immutable package/truth rows. Do not use it as a
silent authority deletion or rebuild mechanism. A full local rebuild requires
an explicit development-only reset contract before it can be added.

## v0.73B reproducible runtime proof

After a clean local reset, run:

```text
npx supabase db reset
npm run qa:v073b
```

The runner creates one local-only Staff identity with deterministic default
credentials, creates 30 anonymous Player sessions through `join_game`, saves
the V2 package and locked truth through the existing Staff RPCs, then executes
the authenticated phase/evidence/mission proof. The defaults are local test
values only and can be overridden with `STAFF_EMAIL`, `STAFF_PASSWORD`, and
`STAFF_DISPLAY_NAME`. No service-role query is used to prove Player-safe
content; it is used only for roster setup/final aggregate inspection.
