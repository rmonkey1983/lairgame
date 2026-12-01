begin;

select plan(22);

select has_function('public', 'load_my_final_reveal', array['text'], 'Player reveal RPC exists');
select ok(not (select prosecdef from pg_proc where oid = 'public.load_my_final_reveal(text)'::regprocedure), 'Player reveal wrapper is invoker');
select ok(not has_function_privilege('anon', 'public.load_my_final_reveal(text)', 'execute'), 'anonymous role cannot execute reveal RPC');
select ok(not has_table_privilege('authenticated', 'public.game_scenario_truth', 'SELECT'), 'Player cannot read raw GameScenarioTruth');
select ok(not has_table_privilege('authenticated', 'public.authoritative_game_packages', 'SELECT'), 'Player cannot read raw package');

insert into auth.users (id, aud, role, email, is_anonymous)
values
 ('00000000-0000-0000-0000-000000000081', 'authenticated', 'authenticated', 'reveal-1@example.test', true),
 ('00000000-0000-0000-0000-000000000082', 'authenticated', 'authenticated', 'reveal-2@example.test', true),
 ('00000000-0000-0000-0000-000000000083', 'authenticated', 'authenticated', 'reveal-3@example.test', true),
 ('00000000-0000-0000-0000-000000000084', 'authenticated', 'authenticated', 'reveal-4@example.test', true);
insert into public.games (id, event_id, code, lifecycle, narrative_phase, scenario_version_id, reset_enabled)
values
 ('a0000000-0000-0000-0000-000000000081', 'e0000000-0000-0000-0000-000000000050', 'REVEAL01', 'live', 'final_vote', 'e0000000-0000-0000-0000-000000000015', true),
 ('a0000000-0000-0000-0000-000000000082', 'e0000000-0000-0000-0000-000000000050', 'REVEAL-OTHER', 'live', 'reveal', 'e0000000-0000-0000-0000-000000000015', true);
insert into public.game_tables (id, game_id, table_number, label)
values ('b0000000-0000-0000-0000-000000000081', 'a0000000-0000-0000-0000-000000000081', 1, 'Reveal table');
insert into public.players (id, game_id, auth_user_id, nickname, table_id, seat_number)
values
 ('20000000-0000-0000-0000-000000000081', 'a0000000-0000-0000-0000-000000000081', '00000000-0000-0000-0000-000000000081', 'Player One', 'b0000000-0000-0000-0000-000000000081', 1),
 ('20000000-0000-0000-0000-000000000082', 'a0000000-0000-0000-0000-000000000081', '00000000-0000-0000-0000-000000000082', 'Geni', 'b0000000-0000-0000-0000-000000000081', 2),
 ('20000000-0000-0000-0000-000000000083', 'a0000000-0000-0000-0000-000000000081', '00000000-0000-0000-0000-000000000083', 'Ada', 'b0000000-0000-0000-0000-000000000081', 3),
 ('20000000-0000-0000-0000-000000000084', 'a0000000-0000-0000-0000-000000000081', '00000000-0000-0000-0000-000000000084', 'Luca', 'b0000000-0000-0000-0000-000000000081', 4);
insert into public.game_role_assignments (player_id, game_id, role)
values
 ('20000000-0000-0000-0000-000000000082', 'a0000000-0000-0000-0000-000000000081', 'liar'),
 ('20000000-0000-0000-0000-000000000083', 'a0000000-0000-0000-0000-000000000081', 'accomplice'),
 ('20000000-0000-0000-0000-000000000084', 'a0000000-0000-0000-0000-000000000081', 'scapegoat'),
 ('20000000-0000-0000-0000-000000000081', 'a0000000-0000-0000-0000-000000000081', 'investigator');
insert into public.game_scenario_truth (game_id, schema_version, source_type, source_scenario_version_id, liar_player_id, truth_fingerprint, truth_snapshot, status, locked_at)
values ('a0000000-0000-0000-0000-000000000081', 'game-scenario-truth-v1', 'BASE_SCENARIO', 'e0000000-0000-0000-0000-000000000015', '20000000-0000-0000-0000-000000000082', 'reveal-truth', '{"controlledLie":{"truthAtom":{"key":"destination","value":"Ravenna"},"falseAtom":{"key":"destination","value":"Lucca"}}}'::jsonb, 'LOCKED', now());
insert into public.game_final_votes (session_id, voter_player_id, target_player_id)
values ('a0000000-0000-0000-0000-000000000081', '20000000-0000-0000-0000-000000000081', '20000000-0000-0000-0000-000000000082'),
       ('a0000000-0000-0000-0000-000000000081', '20000000-0000-0000-0000-000000000082', '20000000-0000-0000-0000-000000000083');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000081', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000081","role":"authenticated","is_anonymous":true}', true);
select is((select status from public.load_my_final_reveal('REVEAL01')), 'UNAVAILABLE', 'pre-reveal response is unavailable');
select is((select liar_player_id from public.load_my_final_reveal('REVEAL01')), null::uuid, 'pre-reveal response contains no roles');
reset role;
update public.games set narrative_phase = 'reveal', liar_unveiled_at = now() where id in ('a0000000-0000-0000-0000-000000000081', 'a0000000-0000-0000-0000-000000000082');
set local role authenticated;
select is((select status from public.load_my_final_reveal('REVEAL01')), 'AVAILABLE', 'reveal response is available');
select is((select liar_display_name from public.load_my_final_reveal('REVEAL01')), 'Geni', 'LIAR display name is authoritative');
select is((select accomplice_display_name from public.load_my_final_reveal('REVEAL01')), 'Ada', 'ACCOMPLICE display name is authoritative');
select is((select scapegoat_display_name from public.load_my_final_reveal('REVEAL01')), 'Luca', 'SCAPEGOAT display name is authoritative');
select is((select truthful_value from public.load_my_final_reveal('REVEAL01')), 'Ravenna', 'truthful controlled-lie value is correct');
select is((select altered_value from public.load_my_final_reveal('REVEAL01')), 'Lucca', 'altered controlled-lie value is correct');
select is((select vote_target_display_name from public.load_my_final_reveal('REVEAL01')), 'Geni', 'own vote is returned');
select is((select vote_is_correct from public.load_my_final_reveal('REVEAL01')), true, 'correct vote is marked correct');
select ok(not ((select row_to_json(r)::text from public.load_my_final_reveal('REVEAL01') r) ~* '(fingerprint|truth_snapshot|sourceAtom|brain|graph|metadata)'), 'safe response has no internal metadata');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000082', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000082","role":"authenticated","is_anonymous":true}', true);
select is((select vote_is_correct from public.load_my_final_reveal('REVEAL01')), false, 'wrong vote is marked incorrect');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000083', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000083","role":"authenticated","is_anonymous":true}', true);
select is((select vote_target_player_id from public.load_my_final_reveal('REVEAL01')), null::uuid, 'missing own vote is neutral');

select throws_ok($$select * from public.load_my_final_reveal('REVEAL-OTHER')$$, 'P0001', 'PLAYER_NOT_JOINED', 'cross-game Player is denied');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000084', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000084","role":"authenticated","is_anonymous":false}', true);
select throws_ok($$select * from public.load_my_final_reveal('REVEAL01')$$, 'P0001', 'AUTH_ANONYMOUS_REQUIRED', 'non-anonymous session is denied');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000099', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000099","role":"authenticated","is_anonymous":true}', true);
select throws_ok($$select * from public.load_my_final_reveal('REVEAL01')$$, 'P0001', 'PLAYER_NOT_JOINED', 'unknown anonymous identity is denied');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000081', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000081","role":"authenticated","is_anonymous":true}', true);
reset role;
update public.games set lifecycle = 'completed', narrative_phase = 'reveal' where id = 'a0000000-0000-0000-0000-000000000081';
set local role authenticated;
select is((select status from public.load_my_final_reveal('REVEAL01')), 'AVAILABLE', 'completed game preserves reveal');

reset role;
select * from finish();
rollback;
