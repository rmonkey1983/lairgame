begin;

select plan(18);

select ok(not has_function_privilege('anon', 'public.unveil_liar(text)', 'execute'), 'anonymous role cannot unveil');
select ok(not has_function_privilege('anon', 'public.load_my_reveal(text)', 'execute'), 'anonymous role cannot read the reveal');
select ok(not (select prosecdef from pg_proc where oid = 'public.load_my_reveal(text)'::regprocedure), 'Player reveal read is an invoker wrapper');

insert into auth.users (id, aud, role, email, is_anonymous) values
  ('00000000-0000-0000-0000-00000000c001', 'authenticated', 'authenticated', 'unveil-staff@example.test', false),
  ('00000000-0000-0000-0000-00000000c002', 'authenticated', 'authenticated', null, true);
insert into public.staff_members (id, auth_user_id, display_name, active)
values ('40000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000c001', 'Unveil Staff', true);
insert into public.events (id, name) values ('e0000000-0000-0000-0000-00000000c001', 'Unveil gate');
insert into public.games (id, event_id, code, lifecycle, narrative_phase, scenario_version_id, reset_enabled)
values ('a0000000-0000-0000-0000-00000000c001', 'e0000000-0000-0000-0000-00000000c001', 'UNVEIL01', 'live', 'final_vote', 'e0000000-0000-0000-0000-000000000016', true);
insert into public.players (id, game_id, auth_user_id, nickname)
values ('20000000-0000-0000-0000-00000000c002', 'a0000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000c002', 'Gate Player');

-- Staff cannot unveil before the reveal phase.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000c001","role":"authenticated","is_anonymous":false}', true);
select throws_ok($$select * from public.unveil_liar('UNVEIL01')$$, 'P0001', 'REVEAL_PHASE_REQUIRED', 'unveil needs the reveal phase');
reset role;

update public.games set narrative_phase = 'reveal' where id = 'a0000000-0000-0000-0000-00000000c001';

-- In the reveal, before the go, the Player reads nothing about the outcome.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000c002","role":"authenticated","is_anonymous":true}', true);
select is((select status from public.load_my_reveal('UNVEIL01')), 'AWAITING_REGIA', 'reveal read answers that it waits for the Regia');
select is((select liar_player_id from public.load_my_reveal('UNVEIL01')), null::uuid, 'waiting answer carries no role');
select throws_ok($$select * from public.load_my_final_reveal('UNVEIL01')$$, 'P0001', 'REVEAL_AWAITING_REGIA', 'V1 reveal read waits for the Regia');
select throws_ok($$select * from public.load_my_final_reveal_v2_compat('UNVEIL01')$$, 'P0001', 'REVEAL_AWAITING_REGIA', 'V2 reveal read waits for the Regia');
select throws_ok($$select * from public.load_my_simplified_reveal_aggregates('UNVEIL01')$$, 'P0001', 'REVEAL_AWAITING_REGIA', 'vote aggregates wait for the Regia');
select throws_ok($$select * from public.load_my_simplified_reveal_key_evidence('UNVEIL01')$$, 'P0001', 'REVEAL_AWAITING_REGIA', 'key evidence waits for the Regia');
select throws_ok($$select * from public.unveil_liar('UNVEIL01')$$, 'P0001', 'STAFF_ACCESS_DENIED', 'a Player cannot give the go');

-- The Regia gives the go; repeating it keeps the first moment.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000c001","role":"authenticated","is_anonymous":false}', true);
create temporary table first_unveil on commit drop as select liar_unveiled_at from public.unveil_liar('UNVEIL01');
select isnt((select liar_unveiled_at from first_unveil), null, 'unveil records the moment');
select is((select liar_unveiled_at from public.unveil_liar('UNVEIL01')), (select liar_unveiled_at from first_unveil), 'unveil is idempotent');
select is((select liar_unveiled_at from public.get_liar_unveil('UNVEIL01')), (select liar_unveiled_at from first_unveil), 'staff can read the go');

-- After the go the gate opens for the Player.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000c002","role":"authenticated","is_anonymous":true}', true);
select lives_ok($$select private.assert_liar_unveiled('UNVEIL01')$$, 'gate is open after the go');
reset role;

-- Leaving the reveal hides the Liar again.
update public.games set narrative_phase = 'final_vote' where id = 'a0000000-0000-0000-0000-00000000c001';
select is((select liar_unveiled_at from public.games where id = 'a0000000-0000-0000-0000-00000000c001'), null, 'leaving the reveal clears the go');
update public.games set narrative_phase = 'reveal' where id = 'a0000000-0000-0000-0000-00000000c001';
select is((select liar_unveiled_at from public.games where id = 'a0000000-0000-0000-0000-00000000c001'), null, 'returning to the reveal needs a new go');

-- A completed game stays readable without a go.
update public.games set lifecycle = 'completed' where id = 'a0000000-0000-0000-0000-00000000c001';
set local role authenticated;
select lives_ok($$select private.assert_liar_unveiled('UNVEIL01')$$, 'completed game is not gated');
reset role;

select * from finish();
rollback;
