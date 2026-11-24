begin;
select plan(27);

select has_table('public', 'player_recovery_requests', 'recovery request ledger exists');
select has_function('public', 'create_player_recovery_challenge', array['text', 'uuid', 'uuid'], 'Staff challenge RPC exists');
select has_function('public', 'request_player_recovery', array['text', 'text'], 'replacement device request RPC exists');
select has_function('public', 'approve_player_recovery', array['uuid'], 'Staff approval RPC exists');
select has_function('public', 'list_player_recovery_requests', array['text'], 'Staff list RPC exists');

select ok(not has_function_privilege('anon', 'public.create_player_recovery_challenge(text,uuid,uuid)', 'execute'), 'anonymous role cannot create Staff challenges');
select ok(not has_function_privilege('anon', 'public.approve_player_recovery(uuid)', 'execute'), 'anonymous role cannot approve recovery');
select ok(has_function_privilege('authenticated', 'public.request_player_recovery(text,text)', 'execute'), 'authenticated role can request recovery');
select ok(pg_get_functiondef('public.approve_player_recovery(uuid)'::regprocedure) !~* 'service_role|bypassrls', 'approval does not use a service-role bypass');
select ok(pg_get_functiondef('public.request_player_recovery(text,text)'::regprocedure) !~* 'truth_snapshot|role|mission|token', 'request response does not expose game secrets or tokens');
select ok(pg_get_functiondef('private.approve_player_recovery_impl(uuid)'::regprocedure) ~* 'for update', 'approval locks the recovery row');
select ok(pg_get_functiondef('private.approve_player_recovery_impl(uuid)'::regprocedure) ~* 'replacement_auth_user_id', 'approval transfers only the replacement auth UID');
select ok((select attnotnull from pg_attribute where attrelid = 'public.player_recovery_requests'::regclass and attname = 'created_by' and not attisdropped), 'recovery request records the creating Staff actor');

insert into auth.users (id, aud, role, email, is_anonymous) values
  ('00000000-0000-0000-0000-000000000731', 'authenticated', 'authenticated', 'recovery-old@example.test', true),
  ('00000000-0000-0000-0000-000000000732', 'authenticated', 'authenticated', 'recovery-new@example.test', true),
  ('00000000-0000-0000-0000-000000000733', 'authenticated', 'authenticated', 'recovery-staff@example.test', false);
insert into public.staff_members (id, auth_user_id, display_name, active)
values ('40000000-0000-0000-0000-000000000731', '00000000-0000-0000-0000-000000000733', 'Recovery Staff', true);
insert into public.events (id, name) values ('10000000-0000-0000-0000-000000000731', 'Recovery test event');
insert into public.games (id, event_id, code, lifecycle, narrative_phase)
values ('20000000-0000-0000-0000-000000000731', '10000000-0000-0000-0000-000000000731', 'RECOVERY-ONE', 'live', 'final_vote');
insert into public.game_tables (id, game_id, table_number)
values ('30000000-0000-0000-0000-000000000731', '20000000-0000-0000-0000-000000000731', 1);
insert into public.players (id, game_id, auth_user_id, table_id, seat_number, nickname)
values ('50000000-0000-0000-0000-000000000731', '20000000-0000-0000-0000-000000000731', '00000000-0000-0000-0000-000000000731', '30000000-0000-0000-0000-000000000731', 1, 'Recovery Player');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000733', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000733","role":"authenticated","is_anonymous":false}', true);
select is((select count(*) from public.create_player_recovery_challenge('RECOVERY-ONE', '50000000-0000-0000-0000-000000000731', '70000000-0000-0000-0000-000000000730')), 1::bigint, 'Staff creates a real challenge');
reset role;
select is((select count(*) from public.player_recovery_requests where game_id = '20000000-0000-0000-0000-000000000731'), 1::bigint, 'challenge is persisted in the ledger');
select is((select created_by from public.player_recovery_requests where game_id = '20000000-0000-0000-0000-000000000731'), '40000000-0000-0000-0000-000000000731'::uuid, 'challenge records Staff creator');
delete from public.player_recovery_requests where game_id = '20000000-0000-0000-0000-000000000731';
insert into public.player_recovery_requests(
  id, game_id, player_id, previous_auth_user_id, created_by, challenge_digest, command_id, expires_at
) values (
  '60000000-0000-0000-0000-000000000731', '20000000-0000-0000-0000-000000000731', '50000000-0000-0000-0000-000000000731',
  '00000000-0000-0000-0000-000000000731', '40000000-0000-0000-0000-000000000731', md5('recovery-code-731-012345678901234567890123456789'),
  '70000000-0000-0000-0000-000000000731', now() + interval '5 minutes'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000732', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000732","role":"authenticated","is_anonymous":true}', true);
select is((select status from public.request_player_recovery('RECOVERY-ONE', 'recovery-code-731-012345678901234567890123456789')), 'REQUESTED', 'new anonymous identity requests recovery');
reset role;
select is((select replacement_auth_user_id from public.player_recovery_requests where id = '60000000-0000-0000-0000-000000000731'), '00000000-0000-0000-0000-000000000732'::uuid, 'request binds the replacement UID');
set local role authenticated;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000733', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000733","role":"authenticated","is_anonymous":false}', true);
select is((select status from public.approve_player_recovery('60000000-0000-0000-0000-000000000731')), 'APPROVED', 'Staff approval succeeds');
reset role;
select is((select auth_user_id from public.players where id = '50000000-0000-0000-0000-000000000731'), '00000000-0000-0000-0000-000000000732'::uuid, 'approval transfers only Player auth binding');
set local role authenticated;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000731', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000731","role":"authenticated","is_anonymous":true}', true);
select is((select count(*) from public.get_my_join_state('RECOVERY-ONE')), 0::bigint, 'old anonymous UID loses Player access');
select throws_ok($$select * from public.request_player_recovery('RECOVERY-ONE', 'recovery-code-731-012345678901234567890123456789')$$, 'P0001', 'RECOVERY_ALREADY_USED', 'approved challenge cannot be replayed');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000732', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000732","role":"authenticated","is_anonymous":true}', true);
select is((select count(*) from public.get_my_join_state('RECOVERY-ONE')), 1::bigint, 'replacement UID reads the same Player state');
reset role;
select is((select table_id from public.players where id = '50000000-0000-0000-0000-000000000731'), '30000000-0000-0000-0000-000000000731'::uuid, 'table placement is preserved');
select is((select seat_number from public.players where id = '50000000-0000-0000-0000-000000000731'), 1, 'seat placement is preserved');

reset role;
insert into public.player_recovery_requests(
  id, game_id, player_id, previous_auth_user_id, created_by, challenge_digest, command_id, expires_at
) values (
  '60000000-0000-0000-0000-000000000732', '20000000-0000-0000-0000-000000000731', '50000000-0000-0000-0000-000000000731',
  '00000000-0000-0000-0000-000000000732', '40000000-0000-0000-0000-000000000731', md5('expired-code-731-012345678901234567890123456789'),
  '70000000-0000-0000-0000-000000000732', now() - interval '1 minute'
);
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000732', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000732","role":"authenticated","is_anonymous":true}', true);
select throws_ok($$select * from public.request_player_recovery('RECOVERY-ONE', 'expired-code-731-012345678901234567890123456789')$$, 'P0001', 'RECOVERY_CODE_EXPIRED', 'expired challenge is rejected');
reset role;
select is((select status from public.player_recovery_requests where id = '60000000-0000-0000-0000-000000000732'), 'CHALLENGE_CREATED', 'expired request remains immutable after rejected transaction');

select * from finish();
rollback;
