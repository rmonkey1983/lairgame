begin;
select plan(10);

select has_function('public', 'load_staff_brain_player_signals', array['text'], 'staff Brain signals RPC exists');
select ok(not has_function_privilege('anon', 'public.load_staff_brain_player_signals(text)', 'execute'), 'anon cannot read Brain signals');

-- Fixture: one game with three Players on one table, plus a second game that must stay invisible.
insert into auth.users(id, aud, role, email, is_anonymous)
select ('00000000-0000-0000-0000-00000000400' || n)::uuid, 'authenticated', 'authenticated', 'signals-' || n || '@example.test', n <> 0 from generate_series(0, 4) n;
insert into public.staff_members(id, auth_user_id, display_name, active) values ('40000000-0000-0000-0000-000000004000', '00000000-0000-0000-0000-000000004000', 'Signals staff', true);
insert into public.events(id, name, status) values ('e0000000-0000-0000-0000-000000004000', 'signals event', 'scheduled');
insert into public.games(id, event_id, code, lifecycle, narrative_phase, scenario_version_id) values
 ('a0000000-0000-0000-0000-000000004000', 'e0000000-0000-0000-0000-000000004000', 'SIGNAL1', 'live', 'final_vote', 'e0000000-0000-0000-0000-000000000015'),
 ('a0000000-0000-0000-0000-000000004001', 'e0000000-0000-0000-0000-000000004000', 'SIGNAL2', 'live', 'final_vote', 'e0000000-0000-0000-0000-000000000015');
insert into public.game_tables(id, game_id, table_number, label) values
 ('b0000000-0000-0000-0000-000000004001', 'a0000000-0000-0000-0000-000000004000', 1, 'Signals 1'),
 ('b0000000-0000-0000-0000-000000004002', 'a0000000-0000-0000-0000-000000004001', 1, 'Other 1');
insert into public.players(id, game_id, auth_user_id, table_id, seat_number, nickname)
select ('20000000-0000-0000-0000-00000000400' || n)::uuid, 'a0000000-0000-0000-0000-000000004000', ('00000000-0000-0000-0000-00000000400' || n)::uuid, 'b0000000-0000-0000-0000-000000004001', n, 'Signal P' || n
  from generate_series(1, 3) n;
insert into public.players(id, game_id, auth_user_id, table_id, seat_number, nickname)
values ('20000000-0000-0000-0000-000000004004', 'a0000000-0000-0000-0000-000000004001', '00000000-0000-0000-0000-000000004004', 'b0000000-0000-0000-0000-000000004002', 1, 'Other P');

insert into public.game_table_theory_history(game_id, game_table_id, checkpoint, revision, phase, suspected_player_id, confidence, reason, created_by_player_id, created_at) values
 ('a0000000-0000-0000-0000-000000004000', 'b0000000-0000-0000-0000-000000004001', 'CHECKPOINT_1', 1, 'comparison', '20000000-0000-0000-0000-000000004002', 'LOW', 'segreto del tavolo', '20000000-0000-0000-0000-000000004001', now() - interval '20 minutes'),
 ('a0000000-0000-0000-0000-000000004000', 'b0000000-0000-0000-0000-000000004001', 'CHECKPOINT_2', 1, 'deliberation', '20000000-0000-0000-0000-000000004003', 'HIGH', 'altro segreto', '20000000-0000-0000-0000-000000004002', now() - interval '10 minutes');
insert into public.game_final_votes(session_id, voter_player_id, target_player_id, confidence)
values ('a0000000-0000-0000-0000-000000004000', '20000000-0000-0000-0000-000000004003', '20000000-0000-0000-0000-000000004001', 'MEDIUM');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000004001","role":"authenticated","is_anonymous":true}', true);
select throws_ok($$select * from public.load_staff_brain_player_signals('SIGNAL1')$$, 'P0001', 'STAFF_ACCESS_DENIED', 'a Player cannot read Brain signals');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000004000","role":"authenticated","is_anonymous":false}', true);
select is((select count(*) from public.load_staff_brain_player_signals('SIGNAL1')), 3::bigint, 'staff gets the two theories and the vote of this game only');
select is((select count(*) from public.load_staff_brain_player_signals('SIGNAL1') where signal_kind = 'TABLE_THEORY'), 2::bigint, 'each saved theory is one signal');
select ok((select bool_and(actor_player_id = '20000000-0000-0000-0000-000000004003' and target_player_id = '20000000-0000-0000-0000-000000004001' and confidence = 'MEDIUM' and narrative_phase = 'final_vote')
             from public.load_staff_brain_player_signals('SIGNAL1') where signal_kind = 'FINAL_VOTE'), 'the vote carries voter, target, confidence and phase');
select ok((select bool_and(narrative_phase in ('comparison', 'deliberation')) from public.load_staff_brain_player_signals('SIGNAL1') where signal_kind = 'TABLE_THEORY'), 'theories keep the act they were saved in');
select is((select signal_kind from public.load_staff_brain_player_signals('SIGNAL1') order by occurred_at, signal_id limit 1), 'TABLE_THEORY', 'signals come oldest first');
select ok(not ((select json_agg(r)::text from public.load_staff_brain_player_signals('SIGNAL1') r) ~* 'segreto'), 'free-text reasons never reach the Brain');
select throws_ok($$select * from public.load_staff_brain_player_signals('NOPE')$$, 'P0001', 'GAME_NOT_FOUND', 'an unknown code is rejected');
reset role;

select * from finish();
rollback;
