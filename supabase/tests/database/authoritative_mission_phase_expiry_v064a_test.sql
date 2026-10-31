begin;

select plan(30);

select has_function('private', 'mission_phase_for_narrative', array['text'], 'canonical mission phase mapping exists');
select is((select private.mission_phase_for_narrative('comparison')), 'INVESTIGATION', 'comparison uses canonical investigation phase');
select is((select private.mission_phase_for_narrative('pressure')), 'DOUBT', 'pressure uses canonical doubt phase');
select ok((select prosecdef from pg_proc where oid = 'private.transition_game_narrative_phase_impl(text,text,text,uuid)'::regprocedure), 'phase transition remains private definer');
select ok((select 'search_path=""' = any(proconfig) from pg_proc where oid = 'private.transition_game_narrative_phase_impl(text,text,text,uuid)'::regprocedure), 'phase transition keeps empty search path');

insert into auth.users(id, aud, role, email, is_anonymous)
values
  ('00000000-0000-0000-0000-000000000640', 'authenticated', 'authenticated', 'v064a-staff@example.test', false),
  ('00000000-0000-0000-0000-000000000641', 'authenticated', 'authenticated', 'v064a-player@example.test', true),
  ('00000000-0000-0000-0000-000000000642', 'authenticated', 'authenticated', 'v064a-other-player@example.test', true);
insert into public.staff_members(id, auth_user_id, display_name, active)
values ('40000000-0000-0000-0000-000000000640', '00000000-0000-0000-0000-000000000640', 'V064A Staff', true);
insert into public.events(id, name, status)
values ('e0000000-0000-0000-0000-000000000640', 'V064A Event', 'scheduled');
insert into public.games(id, event_id, code, lifecycle, narrative_phase)
values ('a0000000-0000-0000-0000-000000000640', 'e0000000-0000-0000-0000-000000000640', 'V064A', 'live', 'discovery');
insert into public.game_tables(id, game_id, table_number, label)
values ('b0000000-0000-0000-0000-000000000640', 'a0000000-0000-0000-0000-000000000640', 1, 'V064A table');
insert into public.players(id, game_id, auth_user_id, table_id, seat_number, nickname)
values ('20000000-0000-0000-0000-000000000640', 'a0000000-0000-0000-0000-000000000640', '00000000-0000-0000-0000-000000000641', 'b0000000-0000-0000-0000-000000000640', 1, 'V064A Player');
insert into public.events(id, name, status)
values ('e0000000-0000-0000-0000-000000000641', 'V064A Other Event', 'scheduled');
insert into public.games(id, event_id, code, lifecycle, narrative_phase)
values ('a0000000-0000-0000-0000-000000000641', 'e0000000-0000-0000-0000-000000000641', 'V064A-OTHER', 'live', 'discovery');
insert into public.game_tables(id, game_id, table_number, label)
values ('b0000000-0000-0000-0000-000000000641', 'a0000000-0000-0000-0000-000000000641', 1, 'V064A other table');
insert into public.players(id, game_id, auth_user_id, table_id, seat_number, nickname)
values ('20000000-0000-0000-0000-000000000641', 'a0000000-0000-0000-0000-000000000641', '00000000-0000-0000-0000-000000000642', 'b0000000-0000-0000-0000-000000000641', 1, 'V064A Other Player');
insert into public.brain_regia_proposals(session_id, proposal_id, source_proposal_id, control_mode, status, command_type, payload)
values
  ('a0000000-0000-0000-0000-000000000640', 'v064a-proposal-compatible', 'v064a-director', 'SUGGEST', 'EXECUTED', 'CHECK_PLAYER', '{}'::jsonb),
  ('a0000000-0000-0000-0000-000000000640', 'v064a-proposal-incompatible', 'v064a-director-2', 'SUGGEST', 'EXECUTED', 'CHECK_PLAYER', '{}'::jsonb),
  ('a0000000-0000-0000-0000-000000000640', 'v064a-proposal-terminal', 'v064a-director-3', 'SUGGEST', 'EXECUTED', 'CHECK_PLAYER', '{}'::jsonb),
  ('a0000000-0000-0000-0000-000000000641', 'v064a-proposal-other', 'v064a-director-other', 'SUGGEST', 'EXECUTED', 'CHECK_PLAYER', '{}'::jsonb);
insert into public.brain_missions(mission_id, session_id, source_proposal_id, player_id, mission_type, phase, status)
values
  ('v064a-compatible', 'a0000000-0000-0000-0000-000000000640', 'v064a-proposal-compatible', '20000000-0000-0000-0000-000000000640', 'OBSERVE_PLAYER', 'INVESTIGATION', 'ACTIVE'),
  ('v064a-incompatible', 'a0000000-0000-0000-0000-000000000640', 'v064a-proposal-incompatible', '20000000-0000-0000-0000-000000000640', 'OBSERVE_PLAYER', 'DOUBT', 'ACTIVE'),
  ('v064a-completed', 'a0000000-0000-0000-0000-000000000640', 'v064a-proposal-terminal', '20000000-0000-0000-0000-000000000640', 'OBSERVE_PLAYER', 'DOUBT', 'ACTIVE'),
  ('v064a-other-game', 'a0000000-0000-0000-0000-000000000641', 'v064a-proposal-other', '20000000-0000-0000-0000-000000000641', 'OBSERVE_PLAYER', 'DOUBT', 'ACTIVE');
update public.brain_missions set status = 'COMPLETED', outcome_at = now(), outcome_reason = 'MC_CONFIRMED' where mission_id = 'v064a-completed';

create temporary table v064a_event_counts(n bigint not null);
insert into v064a_event_counts
select count(*) from realtime.messages where topic = 'game:a0000000-0000-0000-0000-000000000640' and event = 'mission_state_changed';

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000640', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000640","role":"authenticated","is_anonymous":false}', true);

select is((select count(*) from public.load_incompatible_brain_missions('V064A')), 1::bigint, 'legacy compatibility helper identifies incompatible active mission');
select is((select phase from public.transition_game_narrative_phase('V064A', 'discovery', 'comparison', '10000000-0000-0000-0000-000000000640')), 'comparison', 'phase transition succeeds');
reset role;
select is((select status from public.brain_missions where mission_id = 'v064a-compatible'), 'ACTIVE', 'compatible active mission survives');
select is((select status from public.brain_missions where mission_id = 'v064a-incompatible'), 'EXPIRED', 'incompatible active mission expires');
select is((select outcome_reason from public.brain_missions where mission_id = 'v064a-incompatible'), 'PHASE_ENDED', 'expiry uses existing phase-ended reason');
select ok((select outcome_at is not null from public.brain_missions where mission_id = 'v064a-incompatible'), 'expiry stores outcome timestamp');
select is((select status from public.brain_missions where mission_id = 'v064a-completed'), 'COMPLETED', 'completed mission remains unchanged');
select is((select narrative_phase from public.games where code = 'V064A'), 'comparison', 'destination phase is persisted atomically');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000640', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000640","role":"authenticated","is_anonymous":false}', true);
select is((select count(*) from public.load_incompatible_brain_missions('V064A')), 0::bigint, 'expired missions are excluded from incompatibility helper');

select is((select count(*) from public.transition_game_narrative_phase('V064A', 'discovery', 'comparison', '10000000-0000-0000-0000-000000000640')), 1::bigint, 'same command retry is idempotent');
reset role;
select is((select count(*) from public.brain_missions where status = 'EXPIRED' and session_id = 'a0000000-0000-0000-0000-000000000640'), 1::bigint, 'retry does not duplicate expiry');
select is((select count(*) from public.game_narrative_phase_commands where game_id = 'a0000000-0000-0000-0000-000000000640'), 1::bigint, 'retry does not duplicate phase audit');
select is((select count(*) from realtime.messages where topic = 'game:a0000000-0000-0000-0000-000000000640' and event = 'mission_state_changed') - (select n from v064a_event_counts), 1::bigint, 'expiry emits one existing mission wake-up');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000640', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000640","role":"authenticated","is_anonymous":false}', true);
select is((select count(*) from public.transition_game_narrative_phase('V064A', 'comparison', 'pressure', '10000000-0000-0000-0000-000000000641')), 1::bigint, 'second phase transition succeeds');
reset role;
select is((select status from public.brain_missions where mission_id = 'v064a-compatible'), 'EXPIRED', 'remaining incompatible active mission expires');
select is((select count(*) from public.brain_missions where status = 'EXPIRED' and session_id = 'a0000000-0000-0000-0000-000000000640'), 2::bigint, 'multiple incompatible missions are expired across transitions');
select is((select narrative_phase from public.games where code = 'V064A'), 'pressure', 'second destination phase is persisted');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000641', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000641","role":"authenticated","is_anonymous":true}', true);
select is((select count(*) from public.load_my_player_missions('V064A')), 0::bigint, 'Player projection does not return expired missions');
select is((select count(*) from public.load_my_player_missions('V064A') where status <> 'ACTIVE'), 0::bigint, 'Player projection remains active-only');

reset role;
select is((select status from public.brain_missions where mission_id = 'v064a-other-game'), 'ACTIVE', 'cross-game mission is untouched');

insert into public.brain_regia_proposals(session_id, proposal_id, source_proposal_id, control_mode, status, command_type, payload)
values ('a0000000-0000-0000-0000-000000000640', 'v064a-proposal-failure', 'v064a-director-4', 'SUGGEST', 'EXECUTED', 'CHECK_PLAYER', '{}'::jsonb);
insert into public.brain_missions(mission_id, session_id, source_proposal_id, player_id, mission_type, phase, status)
values ('v064a-failure', 'a0000000-0000-0000-0000-000000000640', 'v064a-proposal-failure', '20000000-0000-0000-0000-000000000640', 'OBSERVE_PLAYER', 'DOUBT', 'ACTIVE');
create function public.v064a_fail_expiry() returns trigger language plpgsql as $$ begin raise exception 'V064A_EXPIRY_FAILURE'; end; $$;
create trigger v064a_fail_expiry before update of status on public.brain_missions
for each row when (old.session_id = 'a0000000-0000-0000-0000-000000000640'::uuid and old.mission_id = 'v064a-failure')
execute function public.v064a_fail_expiry();
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000640', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000640","role":"authenticated","is_anonymous":false}', true);
select throws_ok($$select * from public.transition_game_narrative_phase('V064A', 'pressure', 'deliberation', '10000000-0000-0000-0000-000000000643')$$, 'P0001', 'V064A_EXPIRY_FAILURE', 'expiry failure rejects the phase transition');
reset role;
select is((select narrative_phase from public.games where code = 'V064A'), 'pressure', 'expiry failure rolls back destination phase');
select is((select status from public.brain_missions where mission_id = 'v064a-failure'), 'ACTIVE', 'expiry failure rolls back mission mutation');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000640', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000640","role":"authenticated","is_anonymous":false}', true);
select throws_ok($$select * from public.transition_game_narrative_phase('V064A', 'pressure', 'reveal', '10000000-0000-0000-0000-000000000642')$$, 'P0001', 'INVALID_PHASE_TRANSITION', 'invalid transition remains fail closed');
reset role;
select is((select narrative_phase from public.games where code = 'V064A'), 'pressure', 'failed transition does not mutate phase');

select * from finish();
rollback;
