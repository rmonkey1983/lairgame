begin;

select plan(19);

select has_function('private', 'assert_game_authority_ready', array['uuid'], 'authority validator exists');
select ok((select prosecdef from pg_proc where oid = 'private.assert_game_authority_ready(uuid)'::regprocedure), 'authority validator is definer');
select ok((select 'search_path=""' = any(proconfig) from pg_proc where oid = 'private.assert_game_authority_ready(uuid)'::regprocedure), 'authority validator has empty search path');
select has_function('public', 'get_game_authority_status', array['text'], 'sanitized authority status exists');

insert into auth.users (id, aud, role, email, is_anonymous)
values ('00000000-0000-0000-0000-000000000060', 'authenticated', 'authenticated', 'gate-staff@example.test', false),
       ('00000000-0000-0000-0000-000000000061', 'authenticated', 'authenticated', 'gate-player@example.test', true);
insert into public.staff_members (id, auth_user_id, display_name, active)
values ('40000000-0000-0000-0000-000000000060', '00000000-0000-0000-0000-000000000060', 'Gate Staff', true);
insert into public.games (id, event_id, code, lifecycle, narrative_phase, scenario_version_id, reset_enabled)
values ('a0000000-0000-0000-0000-000000000060', 'e0000000-0000-0000-0000-000000000050', 'GATE-WRONG-TRUTH', 'checkin_open', 'lobby', 'e0000000-0000-0000-0000-000000000015', true);
insert into public.games (id, event_id, code, lifecycle, narrative_phase, scenario_version_id, reset_enabled)
values ('a0000000-0000-0000-0000-000000000061', 'e0000000-0000-0000-0000-000000000050', 'GATE-STALE', 'checkin_open', 'lobby', 'e0000000-0000-0000-0000-000000000015', true);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000060', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000060","role":"authenticated","is_anonymous":false}', true);

select throws_ok($$select * from public.transition_game_lifecycle('TEST01', 'checkin_open', 'live', '50000000-0000-0000-0000-000000000060')$$, 'P0001', 'SCENARIO_NOT_READY', 'missing truth rejects start');
reset role;
select is((select lifecycle from public.games where code = 'TEST01'), 'checkin_open', 'missing truth leaves lobby');
set local role authenticated;
select is((select ready from public.get_game_authority_status('TEST01')), false, 'missing truth is reported as not ready');
reset role;

insert into public.players (id, game_id, auth_user_id, nickname)
values ('20000000-0000-0000-0000-000000000060', 'a0000000-0000-0000-0000-000000000050', '00000000-0000-0000-0000-000000000061', 'Gate Player');
insert into public.players (id, game_id, auth_user_id, nickname)
values ('20000000-0000-0000-0000-000000000061', 'a0000000-0000-0000-0000-000000000061', '00000000-0000-0000-0000-000000000061', 'Stale Gate Player');
insert into public.game_scenario_truth (
  game_id, schema_version, source_type, source_scenario_version_id, liar_player_id,
  source_package_fingerprint, decisive_dimension, truth_fingerprint, status, locked_at, truth_snapshot
) values (
  'a0000000-0000-0000-0000-000000000061', 'game-scenario-truth-v1', 'PERSONALIZED_PACKAGE',
  'e0000000-0000-0000-0000-000000000015', '20000000-0000-0000-0000-000000000061',
  'stale-package', 'destination', 'stale-truth', 'LOCKED', now(), '{"status":"DRAFT"}'::jsonb
);
set local role authenticated;
select throws_ok($$select * from public.transition_game_lifecycle('GATE-STALE', 'checkin_open', 'live', '50000000-0000-0000-0000-000000000064')$$, 'P0001', 'SCENARIO_NOT_READY', 'invalid stale truth rejects start');
reset role;
select is((select lifecycle from public.games where code = 'GATE-STALE'), 'checkin_open', 'invalid stale truth leaves lobby');
insert into public.game_scenario_truth (
  game_id, schema_version, source_type, source_scenario_version_id, liar_player_id,
  source_package_fingerprint, controlled_lie_ref, investigation_pair_ref, fragment_graph_ref,
  resilient_evidence_plan_ref, table_distribution_ref, release_plan_ref, decisive_dimension,
  truth_fingerprint, status, truth_snapshot
) values (
  'a0000000-0000-0000-0000-000000000050', 'game-scenario-truth-v1', 'PERSONALIZED_PACKAGE',
  'e0000000-0000-0000-0000-000000000015', '20000000-0000-0000-0000-000000000060',
  'gate-package', 'gate-lie', 'gate-pair', 'gate-graph', 'gate-plan', 'gate-tables', 'gate-release',
  'destination', 'gate-truth', 'DRAFT',
  '{"gameId":"a0000000-0000-0000-0000-000000000050","schemaVersion":"game-scenario-truth-v1","sourceType":"PERSONALIZED_PACKAGE","status":"LOCKED","truthFingerprint":"gate-truth","packageFingerprint":"gate-package","controlledLieRef":"gate-lie","decisiveDimension":"destination","investigationPairRef":"gate-pair","fragmentGraphRef":"gate-graph","resilientEvidencePlanRef":"gate-plan","tableDistributionRef":"gate-tables","releasePlanRef":"gate-release","controlledLie":{},"facts":[],"lies":[]}'::jsonb
);
set local role authenticated;
select throws_ok($$select * from public.transition_game_lifecycle('TEST01', 'checkin_open', 'live', '50000000-0000-0000-0000-000000000061')$$, 'P0001', 'SCENARIO_NOT_READY', 'draft truth rejects start');
reset role;
select is((select lifecycle from public.games where code = 'TEST01'), 'checkin_open', 'draft truth leaves lobby');

insert into public.authoritative_game_packages (
  game_id, package_fingerprint, selected_candidate_ref, role_assignment_ref, investigation_pair_ref,
  fragment_graph_ref, resilient_evidence_plan_ref, table_distribution_ref, release_plan_ref,
  decisive_dimension, policy_versions, evidence_catalog_fingerprint, evidence_catalog, sequence
) values (
  'a0000000-0000-0000-0000-000000000050', 'gate-package', 'gate-lie', 'gate-roles', 'gate-pair',
  'gate-graph', 'gate-plan', 'gate-tables', 'gate-release', 'destination', '{}', 'gate-catalog',
  '{"gameId":"a0000000-0000-0000-0000-000000000050","catalogFingerprint":"gate-catalog","contentVersion":"v1","fragmentGraphFingerprint":"gate-graph","entries":[{"evidenceId":"gate-evidence","text":"A neutral local observation.","sourceFingerprint":"gate-source","contentFingerprint":"gate-content"}]}'::jsonb, 1
);
update public.game_scenario_truth
   set status = 'LOCKED', locked_at = now()
 where game_id = 'a0000000-0000-0000-0000-000000000050';
set local role authenticated;
select is((select ready from public.get_game_authority_status('TEST01')), true, 'valid locked truth is ready');
reset role;
select is((select count(*) from public.game_scenario_truth where game_id = 'a0000000-0000-0000-0000-000000000050'), 1::bigint, 'one TEST01 truth exists before start');
select is((select count(*) from public.authoritative_game_packages where game_id = 'a0000000-0000-0000-0000-000000000050'), 1::bigint, 'one package exists before start');
set local role authenticated;
select is((select lifecycle from public.transition_game_lifecycle('TEST01', 'checkin_open', 'live', '50000000-0000-0000-0000-000000000063')), 'live', 'valid locked truth starts game');
reset role;
select is((select lifecycle from public.games where code = 'TEST01'), 'live', 'successful start changes lifecycle');
select is((select count(*) from public.game_scenario_truth where game_id = 'a0000000-0000-0000-0000-000000000050'), 1::bigint, 'start does not create or mutate truth');
select is((select count(*) from public.authoritative_game_packages where game_id = 'a0000000-0000-0000-0000-000000000050'), 1::bigint, 'start does not create or mutate package');
select is((select count(*) from public.game_lifecycle_commands where game_id = 'a0000000-0000-0000-0000-000000000050'), 1::bigint, 'successful start has one lifecycle audit');

reset role;
select * from finish();
rollback;
