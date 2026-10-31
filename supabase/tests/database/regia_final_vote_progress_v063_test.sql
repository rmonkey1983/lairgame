begin;

select plan(16);

select has_function('public', 'load_staff_final_vote_progress', array['text'], 'Staff aggregate progress RPC exists');
select is(false, has_function_privilege('anon', 'public.load_staff_final_vote_progress(text)', 'execute'), 'anonymous cannot execute progress RPC');
select is(true, (select prosecdef from pg_proc where oid = 'private.load_staff_final_vote_progress_impl(text)'::regprocedure), 'progress implementation is private definer');
select is(true, (select 'search_path=""' = any(proconfig) from pg_proc where oid = 'private.load_staff_final_vote_progress_impl(text)'::regprocedure), 'progress implementation has empty search path');

insert into auth.users(id, aud, role, email, is_anonymous) values
  ('00000000-0000-0000-0000-000000000961', 'authenticated', 'authenticated', 'v063-player-1@example.test', true),
  ('00000000-0000-0000-0000-000000000962', 'authenticated', 'authenticated', 'v063-player-2@example.test', true),
  ('00000000-0000-0000-0000-000000000963', 'authenticated', 'authenticated', 'v063-player-3@example.test', true),
  ('00000000-0000-0000-0000-000000000964', 'authenticated', 'authenticated', 'v063-staff@example.test', false);
insert into public.staff_members(id, auth_user_id, display_name, active)
values ('40000000-0000-0000-0000-000000000963', '00000000-0000-0000-0000-000000000964', 'V063 Staff', true);
insert into public.events(id, name, status) values ('e0000000-0000-0000-0000-000000000063', 'V063 Event', 'scheduled');
insert into public.games(id, event_id, code, lifecycle, narrative_phase, scenario_version_id)
values ('a0000000-0000-0000-0000-000000000063', 'e0000000-0000-0000-0000-000000000063', 'V063', 'live', 'final_vote', 'e0000000-0000-0000-0000-000000000015');
insert into public.game_tables(id, game_id, table_number, label)
values ('b0000000-0000-0000-0000-000000000063', 'a0000000-0000-0000-0000-000000000063', 1, 'V063 table');
insert into public.players(id, game_id, auth_user_id, table_id, seat_number, nickname) values
  ('20000000-0000-0000-0000-000000000961', 'a0000000-0000-0000-0000-000000000063', '00000000-0000-0000-0000-000000000961', 'b0000000-0000-0000-0000-000000000063', 1, 'V063 One'),
  ('20000000-0000-0000-0000-000000000962', 'a0000000-0000-0000-0000-000000000063', '00000000-0000-0000-0000-000000000962', 'b0000000-0000-0000-0000-000000000063', 2, 'V063 Two'),
  ('20000000-0000-0000-0000-000000000963', 'a0000000-0000-0000-0000-000000000063', '00000000-0000-0000-0000-000000000963', 'b0000000-0000-0000-0000-000000000063', 3, 'V063 Three');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000964', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000964","role":"authenticated","is_anonymous":false}', true);
select is((select submitted from public.load_staff_final_vote_progress('V063')), 0, 'zero votes reported');
select is((select eligible from public.load_staff_final_vote_progress('V063')), 3, 'eligible denominator uses roster membership');
select is((select locked from public.load_staff_final_vote_progress('V063')), false, 'vote starts unlocked');
select ok((select to_jsonb(p)::text not ilike '%target%' from public.load_staff_final_vote_progress('V063') p), 'aggregate response exposes no vote target');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000961', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000961","role":"authenticated","is_anonymous":true}', true);
select * from public.submit_final_vote('V063', '20000000-0000-0000-0000-000000000962', 'HIGH');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000964', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000964","role":"authenticated","is_anonymous":false}', true);
select is((select submitted from public.load_staff_final_vote_progress('V063')), 1, 'first vote reports one submitted');
select is((select eligible from public.load_staff_final_vote_progress('V063')), 3, 'first vote keeps denominator');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000961', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000961","role":"authenticated","is_anonymous":true}', true);
select * from public.submit_final_vote('V063', '20000000-0000-0000-0000-000000000963', 'LOW');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000964', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000964","role":"authenticated","is_anonymous":false}', true);
select is((select submitted from public.load_staff_final_vote_progress('V063')), 1, 'changing a target does not double-count');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000962', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000962","role":"authenticated","is_anonymous":true}', true);
select * from public.submit_final_vote('V063', '20000000-0000-0000-0000-000000000961', 'MEDIUM');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000964', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000964","role":"authenticated","is_anonymous":false}', true);
select is((select submitted from public.load_staff_final_vote_progress('V063')), 2, 'multiple Players are counted once each');
select throws_ok($$select * from public.transition_game_narrative_phase('V063', 'final_vote', 'reveal', '10000000-0000-0000-0000-000000000262'::uuid)$$, 'P0001', 'FINAL_VOTE_INCOMPLETE', 'Reveal blocked until every eligible Player votes');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000963', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000963","role":"authenticated","is_anonymous":true}', true);
select * from public.submit_final_vote('V063', '20000000-0000-0000-0000-000000000961', 'HIGH');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000964', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000964","role":"authenticated","is_anonymous":false}', true);
select * from public.transition_game_narrative_phase('V063', 'final_vote', 'reveal', '10000000-0000-0000-0000-000000000263'::uuid);
select is((select locked from public.load_staff_final_vote_progress('V063')), true, 'locked state is reported');
select is((select submitted from public.load_staff_final_vote_progress('V063')), 3, 'locked aggregate retains count');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000961', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000961","role":"authenticated","is_anonymous":true}', true);
select throws_ok($$select * from public.load_staff_final_vote_progress('V063')$$, 'P0001', 'STAFF_AUTH_REQUIRED', 'Player cannot read Staff aggregate');
reset role;

select * from finish();
rollback;
