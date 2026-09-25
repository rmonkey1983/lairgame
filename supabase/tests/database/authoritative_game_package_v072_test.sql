begin;

select plan(11);

select has_function('private', 'assert_bbl_scenario_v2_ready', array['uuid'], 'BBL V2 authority helper exists');
select ok((select prosecdef from pg_proc where oid = 'private.assert_bbl_scenario_v2_ready(uuid)'::regprocedure), 'BBL V2 helper is definer');
select ok((select 'search_path=""' = any(proconfig) from pg_proc where oid = 'private.assert_bbl_scenario_v2_ready(uuid)'::regprocedure), 'BBL V2 helper has empty search path');
select has_function('private', 'assert_game_authority_ready', array['uuid'], 'source-aware authority gate exists');

insert into auth.users (id, aud, role, email, is_anonymous)
values ('00000000-0000-0000-0000-000000000072', 'authenticated', 'authenticated', 'v072-staff@example.test', false);
insert into public.staff_members (id, auth_user_id, display_name, active)
values ('40000000-0000-0000-0000-000000000072', '00000000-0000-0000-0000-000000000072', 'V072 Staff', true);
insert into public.games (id, event_id, code, lifecycle, narrative_phase, scenario_version_id, reset_enabled)
values ('a0000000-0000-0000-0000-000000000072', 'e0000000-0000-0000-0000-000000000050', 'GATE-V072', 'checkin_open', 'lobby', 'e0000000-0000-0000-0000-000000000015', true);
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000072', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000072","role":"authenticated","is_anonymous":false}', true);
select is((select ready from public.get_game_authority_status('GATE-V072')), false, 'missing BBL V2 authority is not ready');
select throws_ok($$select * from public.transition_game_lifecycle('GATE-V072', 'checkin_open', 'live', '50000000-0000-0000-0000-000000000072')$$, 'P0001', 'SCENARIO_NOT_READY', 'missing BBL V2 authority cannot start');
reset role;
select is((select lifecycle from public.games where code = 'GATE-V072'), 'checkin_open', 'failed BBL V2 gate leaves game in checkin');

select is(false, has_function_privilege('anon', 'private.assert_bbl_scenario_v2_ready(uuid)', 'EXECUTE'), 'private helper is not callable by anon');
select is(false, has_table_privilege('authenticated', 'public.authoritative_game_packages', 'INSERT'), 'package direct writes remain denied');
select is(false, has_table_privilege('authenticated', 'public.game_scenario_truth', 'INSERT'), 'truth direct writes remain denied');
select is(false, has_table_privilege('authenticated', 'public.game_evidence_content', 'INSERT'), 'catalog direct writes remain denied');

select * from finish();
rollback;
