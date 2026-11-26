begin;
select plan(20);

select has_function('public', 'load_my_game_pulse', array['text'], 'player pulse RPC exists');
select has_function('public', 'load_staff_room_pulse', array['text'], 'staff room pulse RPC exists');
select has_function('public', 'set_stage_audio', array['text','numeric','boolean'], 'stage audio RPC exists');
select ok(not has_function_privilege('anon', 'public.load_my_game_pulse(text)', 'execute')
      and not has_function_privilege('anon', 'public.load_staff_room_pulse(text)', 'execute')
      and not has_function_privilege('anon', 'public.set_stage_audio(text,numeric,boolean)', 'execute'), 'anon cannot call the show RPCs');

-- Fixture: table 1 with two Players, table 2 empty.
insert into auth.users(id, aud, role, email, is_anonymous)
select ('00000000-0000-0000-0000-00000000200' || n)::uuid, 'authenticated', 'authenticated', 'show-' || n || '@example.test', n <> 0 from generate_series(0, 2) n;
insert into public.staff_members(id, auth_user_id, display_name, active) values ('40000000-0000-0000-0000-000000002000', '00000000-0000-0000-0000-000000002000', 'Show staff', true);
insert into public.events(id, name, status) values ('e0000000-0000-0000-0000-000000002000', 'show event', 'scheduled');
insert into public.games(id, event_id, code, lifecycle, narrative_phase, scenario_version_id)
values ('a0000000-0000-0000-0000-000000002000', 'e0000000-0000-0000-0000-000000002000', 'SHOW1', 'live', 'discovery', 'e0000000-0000-0000-0000-000000000015');
insert into public.game_tables(id, game_id, table_number, label) values
 ('b0000000-0000-0000-0000-000000002001', 'a0000000-0000-0000-0000-000000002000', 1, 'Show 1'),
 ('b0000000-0000-0000-0000-000000002002', 'a0000000-0000-0000-0000-000000002000', 2, 'Show 2');
insert into public.players(id, game_id, auth_user_id, table_id, seat_number, nickname)
select ('20000000-0000-0000-0000-00000000200' || n)::uuid, 'a0000000-0000-0000-0000-000000002000', ('00000000-0000-0000-0000-00000000200' || n)::uuid, 'b0000000-0000-0000-0000-000000002001', n, 'Show P' || n
  from generate_series(1, 2) n;

-- Phase clock
update public.games set narrative_phase_changed_at = now() - interval '10 minutes' where id = 'a0000000-0000-0000-0000-000000002000';
update public.games set lifecycle = lifecycle where id = 'a0000000-0000-0000-0000-000000002000';
select ok((select narrative_phase_changed_at < now() - interval '9 minutes' from public.games where id = 'a0000000-0000-0000-0000-000000002000'), 'an update that keeps the phase keeps the phase clock');
update public.games set narrative_phase = 'comparison' where id = 'a0000000-0000-0000-0000-000000002000';
select ok((select narrative_phase_changed_at >= now() - interval '1 minute' from public.games where id = 'a0000000-0000-0000-0000-000000002000'), 'a phase change resets the phase clock');

-- Player view
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000002001","role":"authenticated","is_anonymous":true}', true);
select is((select count(*) from public.load_my_game_pulse('SHOW1')), 1::bigint, 'a Player gets exactly one pulse row');
select is((select table_number from public.load_my_game_pulse('SHOW1')), 1, 'the row is the Player own table');
select is((select arrived_count from public.load_my_game_pulse('SHOW1')), 2, 'arrived count counts Players in the game');
select is((select table_pulse from public.load_my_game_pulse('SHOW1')), 0::numeric, 'no recent activity means pulse zero');
select ok(not ((select row_to_json(r)::text from public.load_my_game_pulse('SHOW1') r) ~* '(role|liar|nickname)'), 'player pulse carries no roles or names');
select throws_ok($$select * from public.load_staff_room_pulse('SHOW1')$$, 'P0001', 'STAFF_ACCESS_DENIED', 'a Player cannot read the room pulse');
select throws_ok($$select public.set_stage_audio('SHOW1', 0.5, false)$$, 'P0001', 'STAFF_ACCESS_DENIED', 'a Player cannot change stage audio');
reset role;

insert into public.game_table_theory_history(game_id, game_table_id, checkpoint, revision, phase, suspected_player_id, confidence, reason, created_by_player_id)
values ('a0000000-0000-0000-0000-000000002000', 'b0000000-0000-0000-0000-000000002001', 'CHECKPOINT_1', 1, 'comparison', '20000000-0000-0000-0000-000000002002', 'LOW', 'primo sospetto', '20000000-0000-0000-0000-000000002001');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000002001","role":"authenticated","is_anonymous":true}', true);
select ok((select table_pulse > 0 and table_pulse <= 1 from public.load_my_game_pulse('SHOW1')), 'a recent table theory raises the table pulse within 0..1');

-- Staff view
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000002000","role":"authenticated","is_anonymous":false}', true);
select is((select count(*) from public.load_staff_room_pulse('SHOW1')), 2::bigint, 'staff gets one row per table');
select ok((select pulse is null from public.load_staff_room_pulse('SHOW1') where table_number = 2), 'an empty table has no pulse');
select throws_ok($$select public.set_stage_audio('SHOW1', 1.5, false)$$, 'P0001', 'INVALID_STAGE_AUDIO', 'volume above 1 is rejected');
reset role;
create temp table messages_before_audio as
  select count(*) filter (where event = 'game_state_changed') players, count(*) filter (where event = 'staff_progress_changed') staff
    from realtime.messages where topic = 'game:a0000000-0000-0000-0000-000000002000';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000002000","role":"authenticated","is_anonymous":false}', true);
select public.set_stage_audio('SHOW1', 0.4, true);
select ok((select bool_and(stage_audio_volume = 0.4 and stage_audio_muted) from public.load_staff_room_pulse('SHOW1')), 'stage audio settings round-trip');
reset role;
select is((select count(*) from realtime.messages where topic = 'game:a0000000-0000-0000-0000-000000002000' and event = 'game_state_changed'), (select players from messages_before_audio), 'a volume change does not wake the Players');
select is((select count(*) from realtime.messages where topic = 'game:a0000000-0000-0000-0000-000000002000' and event = 'staff_progress_changed'), (select staff from messages_before_audio) + 1, 'a volume change wakes the staff screens once');

select * from finish();
rollback;
