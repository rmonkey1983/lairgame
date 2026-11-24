-- Two consecutive evenings on one game: recovery, scoring, reset, role restart.
begin;
select plan(38);

create function pg_temp.act(n integer) returns void language plpgsql as $$
declare v_sub text := '91000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0');
begin
  perform set_config('request.jwt.claim.sub', v_sub, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_sub, 'role', 'authenticated', 'is_anonymous', n < 90)::text, true);
end $$;
create function pg_temp.decline_all(g text) returns void language plpgsql as $$
declare k integer; i integer; r record;
begin
  for k in 1..8 loop for i in 1..4 loop
    perform pg_temp.act(i);
    for r in select * from public.get_my_role_offer(g) where status = 'PENDING' loop
      perform public.respond_to_my_role_offer(g, r.offer_id, 'DECLINE', gen_random_uuid());
    end loop;
  end loop; end loop;
end $$;
create function pg_temp.accept_all(g text) returns void language plpgsql as $$
declare k integer; i integer; r record;
begin
  for k in 1..4 loop for i in 1..4 loop
    perform pg_temp.act(i);
    for r in select * from public.get_my_role_offer(g) where status = 'PENDING' loop
      perform public.respond_to_my_role_offer(g, r.offer_id, 'accept', gen_random_uuid());
    end loop;
  end loop; end loop;
end $$;

insert into auth.users(id, aud, role, email, is_anonymous)
select ('91000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, 'authenticated', 'authenticated', 'continuity-' || i || '@example.test', i < 90
from unnest(array[1,2,3,4,5,6,99]) i;
insert into public.staff_members(auth_user_id, display_name, active) values ('91000000-0000-0000-0000-000000000099', 'Continuity', true);
insert into public.events(id, name, status) values ('92000000-0000-0000-0000-000000000001', 'Continuity', 'scheduled');
insert into public.games(id, event_id, code, lifecycle, narrative_phase, scenario_version_id, reset_enabled)
values ('93000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-000000000001', 'CONT-ONE', 'checkin_open', 'lobby', 'e0000000-0000-0000-0000-000000000015', true);
insert into public.game_tables(id, game_id, table_number) values
 ('94000000-0000-0000-0000-000000000001', '93000000-0000-0000-0000-000000000001', 1),
 ('94000000-0000-0000-0000-000000000002', '93000000-0000-0000-0000-000000000001', 2);

select pg_temp.act(1); set local role authenticated;
select throws_ok($$select * from public.join_game('CONT-ONE', 'A', 1, 7)$$, 'P0001', 'SEAT_INVALID', 'seat above six is rejected');
select throws_ok($$select * from public.join_game('CONT-ONE', repeat('x', 41), 1, 1)$$, 'P0001', 'NICKNAME_INVALID', 'long nickname is rejected');
select is((select count(*) from public.join_game('CONT-ONE', 'Anna', 1, 1)), 1::bigint, 'first join');
select pg_temp.act(2);
select throws_ok($$select * from public.join_game('CONT-ONE', ' ANNA ', 1, 2)$$, 'P0001', 'NICKNAME_TAKEN', 'duplicate nickname is rejected');
select is((select count(*) from public.join_game('CONT-ONE', 'Bea', 1, 2)), 1::bigint, 'second join');
select pg_temp.act(3); select is((select count(*) from public.join_game('CONT-ONE', 'Carlo', 2, 1)), 1::bigint, 'third join');
select pg_temp.act(4); select is((select count(*) from public.join_game('CONT-ONE', 'Dino', 2, 2)), 1::bigint, 'fourth join');
reset role; update public.games set lifecycle = 'live' where code = 'CONT-ONE'; set local role authenticated;

-- Role selection: block, restart, complete.
select pg_temp.act(99);
select is((select status from public.start_role_selection('CONT-ONE', gen_random_uuid())), 'SELECTING_LIAR', 'selection starts');
select pg_temp.decline_all('CONT-ONE'); select pg_temp.act(99);
select is((select status from public.get_role_selection_status('CONT-ONE')), 'BLOCKED', 'universal decline blocks selection');
select is((select status from public.start_role_selection('CONT-ONE', gen_random_uuid())), 'SELECTING_LIAR', 'Staff restarts a blocked selection');
select pg_temp.accept_all('CONT-ONE'); select pg_temp.act(99);
select is((select status from public.get_role_selection_status('CONT-ONE')), 'COMPLETED', 'case-insensitive accept completes selection');
select is((select count(*) from public.get_staff_game_roles('CONT-ONE')), 4::bigint, 'every Player has a role');

-- Absent Player no longer blocks acknowledgement.
select is((select phase from public.transition_game_narrative_phase('CONT-ONE', 'lobby', 'role_reveal', gen_random_uuid())), 'role_reveal', 'role reveal opens');
select pg_temp.act(1); select lives_ok($$select * from public.acknowledge_my_role('CONT-ONE')$$, 'ack 1');
select pg_temp.act(2); select lives_ok($$select * from public.acknowledge_my_role('CONT-ONE')$$, 'ack 2');
select pg_temp.act(3); select lives_ok($$select * from public.acknowledge_my_role('CONT-ONE')$$, 'ack 3');
select throws_ok($$select * from public.set_player_exclusion('CONT-ONE', null, true, gen_random_uuid())$$, 'P0001', 'STAFF_AUTH_REQUIRED', 'Players cannot exclude');
select pg_temp.act(99);
select throws_ok($$select * from public.transition_game_narrative_phase('CONT-ONE', 'role_reveal', 'briefing', gen_random_uuid())$$, 'P0001', 'ROLE_ACKNOWLEDGEMENT_REQUIRED', 'missing ack still blocks');
select lives_ok($$select * from public.set_player_exclusion('CONT-ONE', (select player_id from public.get_staff_game_roster('CONT-ONE') where nickname = 'Dino'), true, gen_random_uuid())$$, 'Staff excludes an absent Player');
select is((select phase from public.transition_game_narrative_phase('CONT-ONE', 'role_reveal', 'briefing', gen_random_uuid())), 'briefing', 'excluded Player no longer blocks');
select is((select eligible from public.load_staff_final_vote_progress('CONT-ONE')), 3, 'excluded Player leaves vote requirements');

-- Recovery: expiry, replay, cancellation.
create temp table rec on commit drop as select * from public.create_player_recovery_challenge('CONT-ONE', (select player_id from public.get_staff_game_roster('CONT-ONE') where nickname = 'Anna'), '95000000-0000-0000-0000-000000000001');
select matches((select challenge_code from rec), '^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$', 'recovery code is typable');
select is((select request_id from public.create_player_recovery_challenge('CONT-ONE', (select player_id from rec), '95000000-0000-0000-0000-000000000001')), (select request_id from rec), 'same command returns same request');
select throws_ok($$select * from public.create_player_recovery_challenge('CONT-ONE', (select player_id from rec), gen_random_uuid())$$, 'P0001', 'RECOVERY_ALREADY_PENDING', 'open request still blocks a second one');
reset role; update public.player_recovery_requests set expires_at = now() - interval '1 minute' where game_id = '93000000-0000-0000-0000-000000000001'; set local role authenticated;
create temp table rec2 on commit drop as select * from public.create_player_recovery_challenge('CONT-ONE', (select player_id from rec), gen_random_uuid());
select isnt((select request_id from rec2), (select request_id from rec), 'expired request no longer blocks');
select is((select status from public.reject_player_recovery((select request_id from rec2))), 'REJECTED', 'Staff can cancel');
create temp table rec3 on commit drop as select * from public.create_player_recovery_challenge('CONT-ONE', (select player_id from rec), gen_random_uuid());
select pg_temp.act(5);
select is((select status from public.request_player_recovery('CONT-ONE', lower(replace((select challenge_code from rec3), '-', ' ')))), 'REQUESTED', 'code tolerates case and separators');
select pg_temp.act(99);
select is((select status from public.approve_player_recovery((select request_id from rec3))), 'APPROVED', 'recovery approved');

-- Final vote wake-ups are Staff-only; completion clears scoring and recovery.
reset role;
update public.games set narrative_phase = 'final_vote' where code = 'CONT-ONE';
insert into public.game_final_votes(session_id, voter_player_id, target_player_id, confidence)
select p.game_id, p.id, (select id from public.players where game_id = p.game_id and nickname = 'Carlo'), 'LOW' from public.players p where p.game_id = '93000000-0000-0000-0000-000000000001' and p.nickname = 'Bea';
select is((select count(*) from realtime.messages where topic = 'game:93000000-0000-0000-0000-000000000001' and event = 'staff_progress_changed' and payload->>'kind' = 'staff_progress_changed') > 0, true, 'vote wakes Staff only');
insert into public.game_final_scoring_answers(game_id, voter_player_id, voted_liar_player_id, central_lie_id, revision)
select p.game_id, p.id, (select id from public.players where game_id = p.game_id and nickname = 'Carlo'), 'x', 1 from public.players p where p.game_id = '93000000-0000-0000-0000-000000000001' and p.nickname in ('Anna', 'Bea');
insert into public.game_table_scoring_results(game_id, table_id, table_number, score, eligible_count, competitive, rank, tie_group)
select game_id, id, table_number, 50, 1, true, 1, 1 from public.game_tables where game_id = '93000000-0000-0000-0000-000000000001';
update public.games set narrative_phase = 'reveal' where code = 'CONT-ONE';
set local role authenticated; select pg_temp.act(99);
select is((select lifecycle from public.complete_game_and_reset('CONT-ONE', gen_random_uuid())), 'checkin_open', 'first evening completes with scoring and recovery rows');
reset role;
select is((select jsonb_array_length(snapshot->'finalScoring') from public.game_postgame_archives where game_id = '93000000-0000-0000-0000-000000000001'), 2, 'scoring is archived');
select is((select (snapshot->'playerRecovery')::text like '%challenge_digest%' from public.game_postgame_archives where game_id = '93000000-0000-0000-0000-000000000001'), false, 'archive has no recovery digest');
set local role authenticated; select pg_temp.act(99);
select is((select count(*) from public.load_staff_table_scoring_results('CONT-ONE')), 0::bigint, 'no leaderboard leaks into the second evening');
select is((select count(*) from public.get_role_selection_status('CONT-ONE')), 0::bigint, 'no stale role selection in the second evening');
select is((select count(*) from public.list_player_exclusions('CONT-ONE')), 0::bigint, 'exclusions are cleared');
select is(has_function_privilege('authenticated', 'private.delete_game_session_runtime(uuid)', 'execute'), false, 'cleanup helper is internal');
select is(has_function_privilege('anon', 'public.get_staff_game_roles(text)', 'execute'), false, 'anon cannot execute Staff roles RPC');
select is(has_function_privilege('anon', 'public.set_player_exclusion(text,uuid,boolean,uuid)', 'execute'), false, 'anon cannot execute exclusion RPC');

select * from finish();
rollback;
