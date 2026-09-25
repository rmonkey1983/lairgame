begin;

select plan(18);

select has_column('public', 'authoritative_game_packages', 'contract_version', 'package contract version is persisted');
select has_column('public', 'authoritative_game_packages', 'source_kind', 'package source kind is persisted');
select has_column('public', 'authoritative_game_packages', 'scenario_version_id', 'package scenario lineage is persisted');
select has_column('public', 'authoritative_game_packages', 'package_snapshot', 'complete V2 package snapshot is persisted');
select has_column('public', 'authoritative_game_packages', 'mission_blueprint_snapshot', 'mission blueprint snapshot is persisted');
select has_column('public', 'game_evidence_content', 'contract_version', 'catalog entry version is persisted');
select has_column('public', 'game_evidence_content', 'source_lineage', 'catalog entry lineage is persisted');
select has_function('public', 'save_authoritative_game_package_v2', array['uuid','uuid','text','jsonb','jsonb','jsonb'], 'V2 package RPC exists');
select has_function('public', 'publish_game_scenario_truth_v2', array['uuid','uuid','text','text','jsonb'], 'V2 truth publication RPC exists');
select is(true, (select relrowsecurity from pg_class where oid = 'public.authoritative_game_packages'::regclass), 'package RLS remains enabled');
select is(true, (select relrowsecurity from pg_class where oid = 'public.game_scenario_truth'::regclass), 'truth RLS remains enabled');
select is(false, has_table_privilege('authenticated', 'public.authoritative_game_packages', 'INSERT'), 'package direct insert denied');
select is(false, has_table_privilege('authenticated', 'public.game_scenario_truth', 'INSERT'), 'truth direct insert denied');
select is(false, has_table_privilege('authenticated', 'public.game_evidence_content', 'INSERT'), 'catalog direct insert denied');
select is(false, has_function_privilege('anon', 'public.save_authoritative_game_package_v2(uuid,uuid,text,jsonb,jsonb,jsonb)', 'execute'), 'anon cannot save V2 package');
select is(false, has_function_privilege('anon', 'public.publish_game_scenario_truth_v2(uuid,uuid,text,text,jsonb)', 'execute'), 'anon cannot publish V2 truth');
select is(true, (select prosecdef from pg_proc where oid = 'private.save_authoritative_game_package_v2_impl(uuid,uuid,text,jsonb,jsonb,jsonb)'::regprocedure), 'V2 package implementation is definer');
select is(true, (select 'search_path=""' = any(proconfig) from pg_proc where oid = 'private.publish_game_scenario_truth_v2_impl(uuid,uuid,text,text,jsonb)'::regprocedure), 'V2 publication has empty search path');

select * from finish();
rollback;
