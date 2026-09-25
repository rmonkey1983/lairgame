begin;
select plan(15);

select has_function('public', 'release_bbl_scenario_evidence', array['text','uuid'], 'BBL evidence release command exists');
select ok((select prosecdef from pg_proc where oid = 'private.release_bbl_scenario_evidence_impl(text,uuid)'::regprocedure), 'BBL release implementation is private definer');
select ok(not has_table_privilege('authenticated', 'public.bbl_scenario_evidence_release_commands', 'SELECT'), 'release audit table is not browser-readable');
select ok(not has_table_privilege('authenticated', 'public.player_evidence_deliveries', 'INSERT'), 'delivery table remains closed to browser');
select has_function('public', 'resolve_my_player_safe_evidence_content', array['uuid','text'], 'existing Player-safe resolver remains the boundary');
select ok((select pg_get_function_result('public.resolve_my_player_safe_evidence_content(uuid,text)'::regprocedure) !~* 'source_fingerprint|catalog_fingerprint|distribution|ScenarioFact|path'), 'Player resolver excludes BBL internal metadata');
select ok((select pg_get_function_result('public.release_bbl_scenario_evidence(text,uuid)'::regprocedure) !~* 'content|catalog|fingerprint'), 'release command returns only operational counts');
select is((select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'release_bbl_scenario_evidence' and has_function_privilege('anon', p.oid, 'execute')), 0, 'anonymous cannot release BBL evidence');
select is((select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'release_bbl_scenario_evidence' and has_function_privilege('authenticated', p.oid, 'execute')), 1, 'authenticated reaches Staff-gated release boundary');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000000', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000000","role":"authenticated","is_anonymous":true}', true);
select throws_ok($$select * from public.release_bbl_scenario_evidence('TEST01', '00000000-0000-0000-0000-000000000073')$$, 'P0001', 'STAFF_ACCESS_DENIED', 'Player cannot release BBL evidence');
reset role;
select ok(to_regclass('public.brain_missions') is not null, 'existing mission runtime is reused');
select ok(to_regclass('public.player_evidence_deliveries') is not null, 'existing evidence delivery runtime is reused');
select ok(not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relname in ('bbl_player_evidence_deliveries', 'bbl_scenario_missions')), 'no parallel BBL runtime tables exist');
select ok((select tgname from pg_trigger where tgrelid = 'public.brain_missions'::regclass and tgname = 'brain_missions_bbl_runtime_guard') is not null, 'BBL mission activation guard uses existing runtime table');
select ok((select prosecdef from pg_proc where oid = 'private.validate_bbl_mission_activation()'::regprocedure), 'BBL mission activation guard is private definer');

select * from finish();
rollback;
