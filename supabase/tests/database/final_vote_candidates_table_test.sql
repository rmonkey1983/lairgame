begin;
select plan(3);

insert into auth.users(id, aud, role, email, is_anonymous)
select ('00000000-0000-0000-0000-00000000300' || n)::uuid, 'authenticated', 'authenticated', 'fvc-' || n || '@example.test', true from generate_series(1, 2) n;
insert into public.events(id, name, status) values ('e0000000-0000-0000-0000-000000003000', 'fvc event', 'scheduled');
insert into public.games(id, event_id, code, lifecycle, narrative_phase, scenario_version_id)
values ('a0000000-0000-0000-0000-000000003000', 'e0000000-0000-0000-0000-000000003000', 'FVC1', 'live', 'final_vote', 'e0000000-0000-0000-0000-000000000015');
insert into public.game_tables(id, game_id, table_number, label) values
 ('b0000000-0000-0000-0000-000000003001', 'a0000000-0000-0000-0000-000000003000', 1, 'FVC 1'),
 ('b0000000-0000-0000-0000-000000003002', 'a0000000-0000-0000-0000-000000003000', 2, 'FVC 2');
insert into public.players(id, game_id, auth_user_id, table_id, seat_number, nickname) values
 ('20000000-0000-0000-0000-000000003001', 'a0000000-0000-0000-0000-000000003000', '00000000-0000-0000-0000-000000003001', 'b0000000-0000-0000-0000-000000003001', 1, 'Ada'),
 ('20000000-0000-0000-0000-000000003002', 'a0000000-0000-0000-0000-000000003000', '00000000-0000-0000-0000-000000003002', 'b0000000-0000-0000-0000-000000003002', 1, 'Bruno');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000003001","role":"authenticated","is_anonymous":true}', true);
select is((select count(*) from public.load_my_final_vote_candidates('FVC1')), 1::bigint, 'the voter is not a candidate');
select is((select table_number from public.load_my_final_vote_candidates('FVC1')), 2, 'each candidate carries its table number');
select ok(not ((select row_to_json(r)::text from public.load_my_final_vote_candidates('FVC1') r) ~* 'role'), 'candidates carry no roles');
reset role;

select * from finish();
rollback;
