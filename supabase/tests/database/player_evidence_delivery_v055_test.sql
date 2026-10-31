begin;
select plan(20);
select has_table('public', 'player_evidence_deliveries', 'delivery table exists');
select has_column('public', 'player_evidence_deliveries', 'evidence_id', 'reference-only evidence column exists');
select has_column('public', 'player_evidence_deliveries', 'projection_fingerprint', 'projection fingerprint is retained');
select col_not_null('public', 'player_evidence_deliveries', 'game_id', 'game ownership required');
select col_not_null('public', 'player_evidence_deliveries', 'player_id', 'player ownership required');
select col_not_null('public', 'player_evidence_deliveries', 'delivered_sequence', 'server sequence required');
select has_index('public', 'player_evidence_deliveries', 'player_evidence_deliveries_player_idx', 'player delivery query index exists');
select is(true, (select relrowsecurity from pg_class where oid = 'public.player_evidence_deliveries'::regclass), 'RLS enabled');
select has_function('public', 'save_player_evidence_delivery', ARRAY['uuid','uuid','text','text'], 'save delivery RPC exists');
select has_function('public', 'load_my_player_evidence_deliveries', ARRAY['uuid'], 'self-read RPC exists');
select is(false, has_table_privilege('authenticated', 'public.player_evidence_deliveries', 'insert'), 'authenticated direct insert denied');
select is(false, has_table_privilege('authenticated', 'public.player_evidence_deliveries', 'select'), 'authenticated direct select denied');

insert into auth.users (id, aud, role, email, is_anonymous) values
 ('00000000-0000-0000-0000-000000000551', 'authenticated', 'authenticated', 'audit-delivery-staff@example.test', false),
 ('00000000-0000-0000-0000-000000000552', 'authenticated', 'authenticated', 'audit-delivery-player@example.test', true),
 ('00000000-0000-0000-0000-000000000553', 'authenticated', 'authenticated', 'audit-delivery-other@example.test', true);
insert into public.staff_members (id, auth_user_id, display_name, active) values
 ('40000000-0000-0000-0000-000000000551', '00000000-0000-0000-0000-000000000551', 'Audit Delivery Staff', true);
insert into public.players (id, game_id, auth_user_id, nickname) values
 ('20000000-0000-0000-0000-000000000552', 'a0000000-0000-0000-0000-000000000050', '00000000-0000-0000-0000-000000000552', 'Audit Recipient'),
 ('20000000-0000-0000-0000-000000000553', 'a0000000-0000-0000-0000-000000000050', '00000000-0000-0000-0000-000000000553', 'Other Recipient');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000551', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000551","role":"authenticated","is_anonymous":false}', true);
select is((select delivered_sequence from public.save_player_evidence_delivery('a0000000-0000-0000-0000-000000000050','20000000-0000-0000-0000-000000000552','audit-evidence-1','audit-projection')), 1::bigint, 'first save returns the inserted row');
select is((select delivered_sequence from public.save_player_evidence_delivery('a0000000-0000-0000-0000-000000000050','20000000-0000-0000-0000-000000000552','audit-evidence-1','audit-projection')), 1::bigint, 'retry returns the established delivery');
select is((select delivered_sequence from public.save_player_evidence_delivery('a0000000-0000-0000-0000-000000000050','20000000-0000-0000-0000-000000000552','audit-evidence-2','audit-projection')), 2::bigint, 'next evidence increments the server sequence');
select throws_ok($$select * from public.save_player_evidence_delivery('a0000000-0000-0000-0000-000000000051','20000000-0000-0000-0000-000000000552','audit-evidence-1','audit-projection')$$, 'P0001', 'PLAYER_NOT_ELIGIBLE', 'cross-game delivery is rejected');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000552', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000552","role":"authenticated","is_anonymous":true}', true);
select is((select count(*) from public.load_my_player_evidence_deliveries('a0000000-0000-0000-0000-000000000050')), 2::bigint, 'recipient reads both own deliveries');
select throws_ok($$select * from public.save_player_evidence_delivery('a0000000-0000-0000-0000-000000000050','20000000-0000-0000-0000-000000000552','audit-evidence-3','audit-projection')$$, 'P0001', 'STAFF_ACCESS_DENIED', 'Player cannot create a delivery');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000553', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000553","role":"authenticated","is_anonymous":true}', true);
select is((select count(*) from public.load_my_player_evidence_deliveries('a0000000-0000-0000-0000-000000000050')), 0::bigint, 'other Player cannot read recipient deliveries');
reset role;
select is((select count(*) from public.player_evidence_deliveries where player_id='20000000-0000-0000-0000-000000000552'), 2::bigint, 'idempotent retry never inserts a duplicate');

select * from finish();
rollback;
