begin;
select plan(2);
select is(0, (select count(*)::integer from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'player_evidence_content'), 'obsolete freeform content table is removed');
select is(0, (select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'materialize_player_evidence_content'), 'obsolete freeform materialization RPC is removed');
select * from finish();
rollback;
