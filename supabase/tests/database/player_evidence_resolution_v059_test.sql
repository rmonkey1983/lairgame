begin;
select plan(9);

select has_function('public', 'resolve_my_player_safe_evidence_content', array['uuid', 'text'], 'safe Player resolver RPC exists');
select is(false, has_table_privilege('authenticated', 'public.game_evidence_content', 'select'), 'Player cannot directly read canonical content');
select is(false, has_table_privilege('anon', 'public.game_evidence_content', 'select'), 'anonymous role cannot directly read canonical content');
select is(1, (select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'resolve_my_player_safe_evidence_content'), 'only one public resolver signature exists');
select is(1, (select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'resolve_my_player_safe_evidence_content_impl'), 'private resolver implementation exists');
select is(0, (select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'materialize_player_evidence_content'), 'freeform materialization remains absent');
select is(0, (select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'resolve_my_player_safe_evidence_content' and pg_get_function_result(p.oid) ~* 'source_fingerprint|catalog_fingerprint|fragment_graph'), 'resolver result excludes internal provenance');
select is(0, (select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'resolve_my_player_safe_evidence_content' and has_function_privilege('anon', p.oid, 'execute')), 'anon cannot execute resolver');
select is(1, (select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'resolve_my_player_safe_evidence_content' and has_function_privilege('authenticated', p.oid, 'execute')), 'authenticated can invoke resolver boundary');

select * from finish();
rollback;
