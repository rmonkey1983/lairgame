begin;
select plan(15);

select has_table('public', 'game_evidence_content', 'canonical catalog entries table exists');
select has_column('public', 'game_evidence_content', 'source_fingerprint', 'source provenance is persisted');
select has_column('public', 'game_evidence_content', 'catalog_fingerprint', 'catalog fingerprint is persisted');
select has_column('public', 'game_evidence_content', 'fragment_graph_fingerprint', 'graph provenance is persisted');
select is(true, (select relrowsecurity from pg_class where oid = 'public.game_evidence_content'::regclass), 'catalog RLS enabled');
select is(false, has_table_privilege('authenticated', 'public.game_evidence_content', 'select'), 'Staff cannot directly select catalog rows');
select is(false, has_table_privilege('authenticated', 'public.game_evidence_content', 'insert'), 'Staff cannot directly insert catalog rows');
select is(false, has_table_privilege('anon', 'public.game_evidence_content', 'select'), 'anon cannot read catalog rows');
select has_column('public', 'authoritative_game_packages', 'evidence_catalog_fingerprint', 'package links catalog fingerprint');
select has_column('public', 'authoritative_game_packages', 'evidence_catalog', 'package retains canonical catalog before persistence');
select has_function('public', 'save_authoritative_game_package', ARRAY['uuid','text','text','text','text','text','text','text','text','text','jsonb','jsonb'], 'package persistence accepts canonical catalog');
select has_function('public', 'load_authoritative_game_package', ARRAY['uuid'], 'package load returns canonical catalog');
select is(false, has_function_privilege('anon', 'public.save_authoritative_game_package(uuid,text,text,text,text,text,text,text,text,text,jsonb,jsonb)', 'execute'), 'anon cannot persist package catalog');
select is(0, (select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'materialize_player_evidence_content'), 'freeform v0.59 path is removed');
select is(0, (select count(*)::integer from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'player_evidence_content'), 'old freeform table is absent');

select * from finish();
rollback;
