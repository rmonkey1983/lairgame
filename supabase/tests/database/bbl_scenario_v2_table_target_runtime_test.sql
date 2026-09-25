begin;
select plan(14);

insert into auth.users(id, aud, role, email, is_anonymous)
values
  ('00000000-0000-0000-0000-000000000735', 'authenticated', 'authenticated', 'v073a-staff@example.test', false),
  ('00000000-0000-0000-0000-000000000736', 'authenticated', 'authenticated', 'v073a-owner@example.test', true),
  ('00000000-0000-0000-0000-000000000737', 'authenticated', 'authenticated', 'v073a-target@example.test', true);
insert into public.staff_members(id, auth_user_id, display_name, active)
values ('40000000-0000-0000-0000-000000000735', '00000000-0000-0000-0000-000000000735', 'V073A Staff', true);
insert into public.events(id, name, status) values ('e0000000-0000-0000-0000-000000000735', 'V073A Event', 'scheduled');
insert into public.games(id, event_id, code, lifecycle, narrative_phase)
values ('a0000000-0000-0000-0000-000000000735', 'e0000000-0000-0000-0000-000000000735', 'V073AT', 'live', 'pressure');
insert into public.game_tables(id, game_id, table_number, label)
values
  ('b0000000-0000-0000-0000-000000000735', 'a0000000-0000-0000-0000-000000000735', 1, 'V073A Tavolo 1'),
  ('b0000000-0000-0000-0000-000000000736', 'a0000000-0000-0000-0000-000000000735', 2, 'V073A Tavolo 2');
insert into public.players(id, game_id, auth_user_id, table_id, seat_number, nickname)
values
  ('20000000-0000-0000-0000-000000000736', 'a0000000-0000-0000-0000-000000000735', '00000000-0000-0000-0000-000000000736', 'b0000000-0000-0000-0000-000000000735', 1, 'Owner'),
  ('20000000-0000-0000-0000-000000000737', 'a0000000-0000-0000-0000-000000000735', '00000000-0000-0000-0000-000000000737', 'b0000000-0000-0000-0000-000000000736', 1, 'Target');
insert into public.brain_regia_proposals(session_id, proposal_id, source_proposal_id, control_mode, status, command_type, payload)
values ('a0000000-0000-0000-0000-000000000735', 'v073a-table-proposal', 'v073a-director', 'SUGGEST', 'APPROVED', 'CHECK_TABLE', jsonb_build_object('commandType','CHECK_TABLE','missionProposal',jsonb_build_object('missionId','v073a-table-mission','type','QUESTION_PLAYER','playerId','20000000-0000-0000-0000-000000000736','targetTableId','b0000000-0000-0000-0000-000000000736','phase','DOUBT')));

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000735', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000735","role":"authenticated","is_anonymous":false}', true);
select is((select count(*) from public.execute_approved_regia_proposal('a0000000-0000-0000-0000-000000000735', 'v073a-table-proposal') where ok), 1::bigint, 'Staff activates a table-target Mission through the existing proposal executor');
select is((select target_table_id from public.load_staff_mission_outcomes('V073AT') where mission_id = 'v073a-table-mission'), 'b0000000-0000-0000-0000-000000000736'::uuid, 'table target is persisted');
select is((select target_type from public.load_staff_mission_outcomes('V073AT') where mission_id = 'v073a-table-mission'), 'TABLE', 'Staff sees TABLE target type');
select is((select target_display_name from public.load_staff_mission_outcomes('V073AT') where mission_id = 'v073a-table-mission'), 'Tavolo 2', 'Staff sees readable table target');
select is((select count(*) from realtime.messages where topic = 'game:a0000000-0000-0000-0000-000000000735' and event = 'mission_state_changed'), 1::bigint, 'table activation reuses existing mission wake-up');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000736', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000736","role":"authenticated","is_anonymous":true}', true);
select is((select target_type from public.load_my_player_missions('V073AT')), 'TABLE', 'Mission owner receives table target type');
select is((select target_display_name from public.load_my_player_missions('V073AT')), 'Tavolo 2', 'Mission owner receives safe table display');
select ok(pg_get_function_result('public.load_my_player_missions(text)'::regprocedure) !~* 'target_table_id', 'Player never receives table UUID');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000737', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000737","role":"authenticated","is_anonymous":true}', true);
select is((select count(*) from public.load_my_player_missions('V073AT')), 0::bigint, 'target table members do not receive the owner Mission');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000735', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000735","role":"authenticated","is_anonymous":false}', true);
select is((select count(*) from public.execute_approved_regia_proposal('a0000000-0000-0000-0000-000000000735', 'v073a-table-proposal') where ok), 1::bigint, 'table activation retry is idempotent');
select is((select count(*) from public.load_staff_mission_outcomes('V073AT') where mission_id = 'v073a-table-mission'), 1::bigint, 'retry does not duplicate table Mission');
select is((select status from public.set_brain_mission_outcome('V073AT', 'v073a-table-mission', 'COMPLETED', 'MC_CONFIRMED', 'v073a-table-complete')), 'COMPLETED', 'Staff completes table Mission with existing outcome flow');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000736', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000736","role":"authenticated","is_anonymous":true}', true);
select is((select count(*) from public.load_my_player_missions('V073AT')), 0::bigint, 'completed table Mission leaves Player active projection');
select is((select count(*) from realtime.messages where topic = 'game:a0000000-0000-0000-0000-000000000735' and event = 'mission_state_changed'), 2::bigint, 'completion reuses existing mission wake-up');

select * from finish();
rollback;
