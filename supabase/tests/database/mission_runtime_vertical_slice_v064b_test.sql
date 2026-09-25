begin;

select plan(29);

select has_function('public', 'execute_approved_regia_proposal', array['uuid', 'text'], 'Mission activation command exists');
select has_function('public', 'load_my_player_missions', array['text'], 'Player-safe Mission projection exists');
select ok((select prosecdef from pg_proc where oid = 'private.load_my_player_missions_impl(text)'::regprocedure), 'Player projection is private definer');
select ok(not has_table_privilege('authenticated', 'public.brain_missions', 'SELECT'), 'Player cannot read runtime table directly');

insert into auth.users(id, aud, role, email, is_anonymous)
values
  ('00000000-0000-0000-0000-000000000650', 'authenticated', 'authenticated', 'v064b-staff@example.test', false),
  ('00000000-0000-0000-0000-000000000651', 'authenticated', 'authenticated', 'v064b-player@example.test', true),
  ('00000000-0000-0000-0000-000000000652', 'authenticated', 'authenticated', 'v064b-target@example.test', true),
  ('00000000-0000-0000-0000-000000000653', 'authenticated', 'authenticated', 'v064b-other@example.test', true);
insert into public.staff_members(id, auth_user_id, display_name, active)
values ('40000000-0000-0000-0000-000000000650', '00000000-0000-0000-0000-000000000650', 'V064B Staff', true);
insert into public.events(id, name, status)
values ('e0000000-0000-0000-0000-000000000650', 'V064B Event', 'scheduled');
insert into public.games(id, event_id, code, lifecycle, narrative_phase)
values ('a0000000-0000-0000-0000-000000000650', 'e0000000-0000-0000-0000-000000000650', 'V064B', 'live', 'pressure');
insert into public.game_tables(id, game_id, table_number, label)
values ('b0000000-0000-0000-0000-000000000650', 'a0000000-0000-0000-0000-000000000650', 1, 'V064B table');
insert into public.players(id, game_id, auth_user_id, table_id, seat_number, nickname)
values
  ('20000000-0000-0000-0000-000000000651', 'a0000000-0000-0000-0000-000000000650', '00000000-0000-0000-0000-000000000651', 'b0000000-0000-0000-0000-000000000650', 1, 'V064B Player'),
  ('20000000-0000-0000-0000-000000000652', 'a0000000-0000-0000-0000-000000000650', '00000000-0000-0000-0000-000000000652', 'b0000000-0000-0000-0000-000000000650', 2, 'Luana'),
  ('20000000-0000-0000-0000-000000000653', 'a0000000-0000-0000-0000-000000000650', '00000000-0000-0000-0000-000000000653', 'b0000000-0000-0000-0000-000000000650', 3, 'Other V064B');

insert into public.brain_regia_proposals(session_id, proposal_id, source_proposal_id, control_mode, status, command_type, payload)
values
  ('a0000000-0000-0000-0000-000000000650', 'v064b-proposal-active', 'v064b-director-active', 'SUGGEST', 'APPROVED', 'CHECK_PLAYER', '{"commandType":"CHECK_PLAYER","missionProposal":{"missionId":"v064b-mission-active","type":"QUESTION_PLAYER","playerId":"20000000-0000-0000-0000-000000000651","targetPlayerId":"20000000-0000-0000-0000-000000000652","phase":"DOUBT"}}'::jsonb),
  ('a0000000-0000-0000-0000-000000000650', 'v064b-proposal-failed', 'v064b-director-failed', 'SUGGEST', 'APPROVED', 'CHECK_PLAYER', '{"commandType":"CHECK_PLAYER","missionProposal":{"missionId":"v064b-mission-failed","type":"OBSERVE_PLAYER","playerId":"20000000-0000-0000-0000-000000000651","phase":"DOUBT"}}'::jsonb),
  ('a0000000-0000-0000-0000-000000000650', 'v064b-proposal-invalid-target', 'v064b-director-invalid-target', 'SUGGEST', 'APPROVED', 'CHECK_PLAYER', '{"commandType":"CHECK_PLAYER","missionProposal":{"missionId":"v064b-mission-invalid-target","type":"QUESTION_PLAYER","playerId":"20000000-0000-0000-0000-000000000651","targetPlayerId":"20000000-0000-0000-0000-000000009999","phase":"DOUBT"}}'::jsonb),
  ('a0000000-0000-0000-0000-000000000650', 'v064b-proposal-invalid-phase', 'v064b-director-invalid-phase', 'SUGGEST', 'APPROVED', 'CHECK_PLAYER', '{"commandType":"CHECK_PLAYER","missionProposal":{"missionId":"v064b-mission-invalid-phase","type":"QUESTION_PLAYER","playerId":"20000000-0000-0000-0000-000000000651","targetPlayerId":"20000000-0000-0000-0000-000000000652","phase":"INVESTIGATION"}}'::jsonb),
  ('a0000000-0000-0000-0000-000000000650', 'v064b-proposal-future', 'v064b-director-future', 'SUGGEST', 'APPROVED', 'CHECK_PLAYER', '{"commandType":"CHECK_PLAYER","missionProposal":{"missionId":"v064b-mission-future","type":"QUESTION_PLAYER","playerId":"20000000-0000-0000-0000-000000000651","targetPlayerId":"20000000-0000-0000-0000-000000000652","phase":"DOUBT"}}'::jsonb);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000650', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000650","role":"authenticated","is_anonymous":false}', true);
select is((select count(*) from public.load_staff_mission_outcomes('V064B')), 0::bigint, 'approved proposal has no runtime Mission before execution');
select is((select count(*) from public.execute_approved_regia_proposal('a0000000-0000-0000-0000-000000000650', 'v064b-proposal-active') where ok), 1::bigint, 'Staff executes approved Mission proposal');
select is((select status from public.load_staff_mission_outcomes('V064B') where mission_id = 'v064b-mission-active'), 'ACTIVE', 'executed Mission is ACTIVE');
select is((select count(*) from public.execute_approved_regia_proposal('a0000000-0000-0000-0000-000000000650', 'v064b-proposal-active') where ok), 1::bigint, 'duplicate activation is idempotent');
select is((select count(*) from public.load_staff_mission_outcomes('V064B') where mission_id = 'v064b-mission-active'), 1::bigint, 'duplicate activation does not duplicate runtime Mission');
select is((select reason from public.execute_approved_regia_proposal('a0000000-0000-0000-0000-000000000650', 'v064b-proposal-invalid-target')), 'TARGET_NOT_FOUND', 'invalid target is rejected');
select is((select reason from public.execute_approved_regia_proposal('a0000000-0000-0000-0000-000000000650', 'v064b-proposal-invalid-phase')), 'PHASE_CHANGED', 'invalid phase is rejected');
reset role;
select is((select count(*) from realtime.messages where topic = 'game:a0000000-0000-0000-0000-000000000650' and event = 'mission_state_changed'), 1::bigint, 'activation emits one existing wake-up');
select is((select payload - 'id' from realtime.messages where topic = 'game:a0000000-0000-0000-0000-000000000650' and event = 'mission_state_changed' limit 1), '{"kind":"mission_state_changed"}'::jsonb, 'activation wake-up is minimal');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000651', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000651","role":"authenticated","is_anonymous":true}', true);
select is((select count(*) from public.load_my_player_missions('V064B')), 1::bigint, 'assigned Player receives ACTIVE Mission');
select is((select target_type from public.load_my_player_missions('V064B')), 'PLAYER', 'Player target type is safe');
select is((select target_display_name from public.load_my_player_missions('V064B')), 'Luana', 'Player receives readable target');
select ok(pg_get_function_result('public.load_my_player_missions(text)'::regprocedure) !~* 'target_player_id|source_proposal|brain|score|diagnosis|trust|suspicion', 'Player contract omits IDs and Brain metadata');
select is((select count(*) from public.load_my_player_missions('V064B')), 1::bigint, 'Player refresh preserves ACTIVE Mission');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000652', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000652","role":"authenticated","is_anonymous":true}', true);
select is((select count(*) from public.load_my_player_missions('V064B')), 0::bigint, 'unrelated Player cannot see Mission');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000653', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000653","role":"authenticated","is_anonymous":true}', true);
select is((select count(*) from public.load_my_player_missions('V064B')), 0::bigint, 'another Player cannot see Mission');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000650', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000650","role":"authenticated","is_anonymous":false}', true);
select is((select status from public.set_brain_mission_outcome('V064B', 'v064b-mission-active', 'COMPLETED', 'MC_CONFIRMED', 'v064b-complete')), 'COMPLETED', 'Staff completes Mission through outcome command');
select is((select status from public.set_brain_mission_outcome('V064B', 'v064b-mission-active', 'COMPLETED', null, 'v064b-complete-retry')), 'COMPLETED', 'completion retry is idempotent');
select is((select count(*) from public.load_staff_mission_outcomes('V064B') where mission_id = 'v064b-mission-active' and status = 'COMPLETED'), 1::bigint, 'terminal completion persists');
select is((select count(*) from realtime.messages where topic = 'game:a0000000-0000-0000-0000-000000000650' and event = 'mission_state_changed'), 2::bigint, 'completion emits one existing wake-up');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000651', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000651","role":"authenticated","is_anonymous":true}', true);
select is((select count(*) from public.load_my_player_missions('V064B')), 0::bigint, 'completed Mission is hidden after refresh');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000650', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000650","role":"authenticated","is_anonymous":false}', true);
create temporary table v064b_failed_execution as select * from public.execute_approved_regia_proposal('a0000000-0000-0000-0000-000000000650', 'v064b-proposal-failed');
select is((select count(*) from v064b_failed_execution where ok), 1::bigint, 'second approved Mission executes');
select is((select status from public.set_brain_mission_outcome('V064B', 'v064b-mission-failed', 'FAILED', 'PLAYER_UNABLE', 'v064b-failed')), 'FAILED', 'Staff can record FAILED outcome');
select is((select count(*) from public.load_staff_mission_outcomes('V064B') where status = 'ACTIVE'), 0::bigint, 'no terminal Mission remains ACTIVE');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000650', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000650","role":"authenticated","is_anonymous":false}', true);
select throws_ok($$select * from public.load_my_player_missions('V064B')$$, 'P0001', 'AUTH_ANONYMOUS_REQUIRED', 'non-anonymous Staff cannot use Player projection');

select * from finish();
rollback;
