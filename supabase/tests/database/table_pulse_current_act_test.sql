begin;
select plan(3);

-- Fixture: one table with two Players in the discovery act.
insert into auth.users(id, aud, role, email, is_anonymous)
select ('00000000-0000-0000-0000-00000000300' || n)::uuid, 'authenticated', 'authenticated', 'pulse-' || n || '@example.test', true from generate_series(1, 2) n;
insert into public.events(id, name, status) values ('e0000000-0000-0000-0000-000000003000', 'pulse event', 'scheduled');
insert into public.games(id, event_id, code, lifecycle, narrative_phase, scenario_version_id)
values ('a0000000-0000-0000-0000-000000003000', 'e0000000-0000-0000-0000-000000003000', 'PULSE1', 'live', 'discovery', 'e0000000-0000-0000-0000-000000000015');
insert into public.game_tables(id, game_id, table_number, label) values ('b0000000-0000-0000-0000-000000003001', 'a0000000-0000-0000-0000-000000003000', 1, 'Pulse 1');
insert into public.players(id, game_id, auth_user_id, table_id, seat_number, nickname)
select ('20000000-0000-0000-0000-00000000300' || n)::uuid, 'a0000000-0000-0000-0000-000000003000', ('00000000-0000-0000-0000-00000000300' || n)::uuid, 'b0000000-0000-0000-0000-000000003001', n, 'Pulse P' || n
  from generate_series(1, 2) n;

-- Confirming a secret role is not table conversation.
insert into public.game_role_acknowledgements(player_id, game_id)
select ('20000000-0000-0000-0000-00000000300' || n)::uuid, 'a0000000-0000-0000-0000-000000003000' from generate_series(1, 2) n;
select is(private.table_pulse('a0000000-0000-0000-0000-000000003000', 'b0000000-0000-0000-0000-000000003001', interval '5 minutes'), 0::numeric, 'role confirmations do not heat the table');

-- A theory saved in the previous act does not count once a new act starts.
insert into public.game_table_theory_history(game_id, game_table_id, checkpoint, revision, phase, suspected_player_id, confidence, reason, created_by_player_id, created_at)
values ('a0000000-0000-0000-0000-000000003000', 'b0000000-0000-0000-0000-000000003001', 'CHECKPOINT_1', 1, 'comparison', '20000000-0000-0000-0000-000000003002', 'LOW', 'prima', '20000000-0000-0000-0000-000000003001', now() - interval '2 minutes');
update public.games set narrative_phase = 'pressure' where id = 'a0000000-0000-0000-0000-000000003000';
update public.games set narrative_phase_changed_at = now() - interval '1 minute' where id = 'a0000000-0000-0000-0000-000000003000';
select is(private.table_pulse('a0000000-0000-0000-0000-000000003000', 'b0000000-0000-0000-0000-000000003001', interval '5 minutes'), 0::numeric, 'activity from the previous act does not carry over');

insert into public.game_table_theory_history(game_id, game_table_id, checkpoint, revision, phase, suspected_player_id, confidence, reason, created_by_player_id)
values ('a0000000-0000-0000-0000-000000003000', 'b0000000-0000-0000-0000-000000003001', 'CHECKPOINT_1', 2, 'comparison', '20000000-0000-0000-0000-000000003001', 'HIGH', 'adesso', '20000000-0000-0000-0000-000000003002');
select is(private.table_pulse('a0000000-0000-0000-0000-000000003000', 'b0000000-0000-0000-0000-000000003001', interval '5 minutes'), 0.5::numeric, 'activity in the current act still counts');

select * from finish();
rollback;
