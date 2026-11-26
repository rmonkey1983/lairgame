begin;
select plan(34);

-- Contract surface ---------------------------------------------------------------------
select has_function('public', 'submit_my_table_theory', array['text','text','uuid','text','text','text','jsonb'], 'Table Theory accepts central lie and evidence');
select hasnt_function('public', 'submit_my_table_theory', array['text','text','uuid','text','text'], 'legacy five-argument Table Theory wrapper is gone');
select has_function('public', 'load_my_table_theory_options', array['text'], 'Table Theory #2 options RPC exists');
select ok((select prosecdef and 'search_path=""' = any(proconfig) from pg_proc where oid = 'private.load_my_table_theory_options_impl(text)'::regprocedure), 'options are a private definer with empty search path');
select ok(not has_function_privilege('anon', 'public.load_my_table_theory_options(text)', 'execute'), 'anon cannot read Table Theory options');

-- Fixture: two tables, roles, published package, locked truth and personal deliveries ----
insert into auth.users(id, aud, role, email, is_anonymous)
select ('00000000-0000-0000-0000-00000000100' || n)::uuid, 'authenticated', 'authenticated', 'tc-v1-' || n || '@example.test', n <> 0
  from generate_series(0, 7) n;
insert into public.staff_members(id, auth_user_id, display_name, active) values ('40000000-0000-0000-0000-000000001000', '00000000-0000-0000-0000-000000001000', 'TC staff', true);
insert into public.events(id, name, status) values ('e0000000-0000-0000-0000-000000001000', 'tc event', 'scheduled');
insert into public.games(id, event_id, code, lifecycle, narrative_phase, scenario_version_id, final_vote_contract)
values ('a0000000-0000-0000-0000-000000001000', 'e0000000-0000-0000-0000-000000001000', 'TCV1', 'live', 'deliberation', 'e0000000-0000-0000-0000-000000000015', 'final_theory_v2');
insert into public.game_tables(id, game_id, table_number, label) values
 ('b0000000-0000-0000-0000-000000001001', 'a0000000-0000-0000-0000-000000001000', 1, 'TC 1'),
 ('b0000000-0000-0000-0000-000000001002', 'a0000000-0000-0000-0000-000000001000', 2, 'TC 2');
-- Table 1: P1 investigator, P2 liar, P3 accomplice, P4 investigator. Table 2: P5 scapegoat, P6 and P7 investigators.
insert into public.players(id, game_id, auth_user_id, table_id, seat_number, nickname)
select ('20000000-0000-0000-0000-00000000100' || n)::uuid, 'a0000000-0000-0000-0000-000000001000', ('00000000-0000-0000-0000-00000000100' || n)::uuid,
       case when n <= 4 then 'b0000000-0000-0000-0000-000000001001' else 'b0000000-0000-0000-0000-000000001002' end::uuid,
       case when n <= 4 then n else n - 4 end, 'TC P' || n
  from generate_series(1, 7) n;
insert into public.game_role_assignments(game_id, player_id, role) values
 ('a0000000-0000-0000-0000-000000001000', '20000000-0000-0000-0000-000000001001', 'investigator'),
 ('a0000000-0000-0000-0000-000000001000', '20000000-0000-0000-0000-000000001002', 'liar'),
 ('a0000000-0000-0000-0000-000000001000', '20000000-0000-0000-0000-000000001003', 'accomplice'),
 ('a0000000-0000-0000-0000-000000001000', '20000000-0000-0000-0000-000000001004', 'investigator'),
 ('a0000000-0000-0000-0000-000000001000', '20000000-0000-0000-0000-000000001005', 'scapegoat'),
 ('a0000000-0000-0000-0000-000000001000', '20000000-0000-0000-0000-000000001006', 'investigator'),
 ('a0000000-0000-0000-0000-000000001000', '20000000-0000-0000-0000-000000001007', 'investigator');
insert into public.authoritative_game_packages(game_id, package_fingerprint, policy_versions, evidence_catalog_fingerprint, evidence_catalog, contract_version, source_kind, scenario_version_id, package_snapshot, mission_blueprint_snapshot, sequence)
values ('a0000000-0000-0000-0000-000000001000', 'tc-package', '{}', 'tc-catalog',
 $catalog${"entries":[
   {"semanticEvidenceId":"E1","decisive":true,"playerSafeContent":{"text":"Ricevuta delle 21:10"}},
   {"semanticEvidenceId":"E2","decisive":true,"playerSafeContent":{"text":"Sigillo integro"}},
   {"semanticEvidenceId":"E3","decisive":false,"playerSafeContent":{"text":"Menu della serata"}},
   {"semanticEvidenceId":"E4","decisive":true,"playerSafeContent":{"text":"Registro del guardaroba"}}]}$catalog$,
 'authoritative-game-package-v2', 'BBL_SCENARIO', 'e0000000-0000-0000-0000-000000000015',
 $pkg${"sourcePayload":{"finalTheoryBlueprint":{"contractVersion":"final-theory-blueprint-v2","whatChoices":[{"id":"WHAT_OK","dimension":"WHAT","label":"Busta aperta prima"},{"id":"WHAT_ALT","dimension":"WHAT","label":"Busta mai aperta"}],"correctWhatChoiceId":"WHAT_OK"}}}$pkg$, '{}', 1);
insert into public.game_scenario_truth(game_id, schema_version, source_type, source_scenario_version_id, liar_player_id, source_package_fingerprint, truth_fingerprint, status, truth_snapshot, locked_at)
values ('a0000000-0000-0000-0000-000000001000', 'game-scenario-truth-v2', 'BBL_SCENARIO', 'e0000000-0000-0000-0000-000000000015', '20000000-0000-0000-0000-000000001002', 'tc-package', 'tc-truth', 'LOCKED', '{"truthFingerprint":"tc-truth"}', now());
insert into public.player_evidence_deliveries(game_id, player_id, evidence_id, projection_fingerprint, delivered_sequence, fingerprint) values
 ('a0000000-0000-0000-0000-000000001000', '20000000-0000-0000-0000-000000001001', 'E1', 'tc', 1, 'tc-1'),
 ('a0000000-0000-0000-0000-000000001000', '20000000-0000-0000-0000-000000001004', 'E3', 'tc', 2, 'tc-2'),
 ('a0000000-0000-0000-0000-000000001000', '20000000-0000-0000-0000-000000001005', 'E2', 'tc', 3, 'tc-3'),
 ('a0000000-0000-0000-0000-000000001000', '20000000-0000-0000-0000-000000001006', 'E4', 'tc', 4, 'tc-4');


-- Table Theory #2: validation -----------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001001","role":"authenticated","is_anonymous":true}', true);
select throws_ok($$select * from public.submit_my_table_theory('TCV1','CHECKPOINT_1','20000000-0000-0000-0000-000000001002','HIGH','primo sospetto')$$, 'P0001', 'TABLE_THEORY_CHECKPOINT_CLOSED', 'checkpoint 1 is closed during deliberation');
select throws_ok($$select * from public.submit_my_table_theory('TCV1','CHECKPOINT_2','20000000-0000-0000-0000-000000001002','HIGH','senza menzogna')$$, 'P0001', 'INVALID_THEORY_WHAT', 'checkpoint 2 requires the central lie');
select throws_ok($$select * from public.submit_my_table_theory('TCV1','CHECKPOINT_2','20000000-0000-0000-0000-000000001002','HIGH','scelta inventata','WHAT_BAD')$$, 'P0001', 'INVALID_THEORY_WHAT', 'unknown central lie is rejected');
select throws_ok($$select * from public.submit_my_table_theory('TCV1','CHECKPOINT_2','20000000-0000-0000-0000-000000001002','HIGH','prova di altri','WHAT_OK','["E2"]')$$, 'P0001', 'INVALID_THEORY_EVIDENCE', 'evidence that never reached the table is rejected');
select throws_ok($$select * from public.submit_my_table_theory('TCV1','CHECKPOINT_2','20000000-0000-0000-0000-000000001002','HIGH','doppia','WHAT_OK','["E1","E1"]')$$, 'P0001', 'INVALID_THEORY_EVIDENCE', 'duplicate evidence is rejected');
select throws_ok($$select * from public.submit_my_table_theory('TCV1','CHECKPOINT_2','20000000-0000-0000-0000-000000001002','HIGH','troppe','WHAT_OK','["E1","E3","E2"]')$$, 'P0001', 'INVALID_THEORY_EVIDENCE', 'more than two pieces of evidence are rejected');
select throws_ok($$select * from public.submit_my_table_theory('TCV1','CHECKPOINT_2','20000000-0000-0000-0000-000000001001','HIGH','me stesso','WHAT_OK','[]')$$, 'P0001', 'INVALID_THEORY_TARGET', 'a Player cannot suspect themself');

select is((select jsonb_array_length(evidence_choices) from public.load_my_table_theory_options('TCV1')), 2, 'options list the two pieces of evidence delivered to table 1');
select ok((select evidence_choices @> '[{"id":"E3","label":"Menu della serata"}]'::jsonb from public.load_my_table_theory_options('TCV1')), 'a teammate delivery is citable with its Player-safe text');
select is((select jsonb_array_length(central_lie_choices) from public.load_my_table_theory_options('TCV1')), 2, 'options list the canonical central-lie choices');

select is((select revision from public.submit_my_table_theory('TCV1','CHECKPOINT_2','20000000-0000-0000-0000-000000001002','MEDIUM','prima lettura','WHAT_ALT','["E1"]')), 1, 'first Table Theory #2 is revision 1');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001004","role":"authenticated","is_anonymous":true}', true);
select is((select revision from public.submit_my_table_theory('TCV1','CHECKPOINT_2','20000000-0000-0000-0000-000000001002','HIGH','la ricevuta smentisce','WHAT_OK','["E1","E3"]')), 2, 'a teammate revises the table answer');
select is((select revision from public.submit_my_table_theory('TCV1','CHECKPOINT_2','20000000-0000-0000-0000-000000001002','HIGH','la ricevuta smentisce','WHAT_OK','["E1","E3"]')), 2, 'a transport retry is idempotent');
select is((select central_lie_label from public.load_my_table_theory('TCV1') where revision = 2), 'Busta aperta prima', 'the table reads its central lie with the canonical label');
select is((select evidence_ids from public.load_my_table_theory('TCV1') where revision = 2), '["E1","E3"]'::jsonb, 'the table reads its cited evidence');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001006","role":"authenticated","is_anonymous":true}', true);
select is((select revision from public.submit_my_table_theory('TCV1','CHECKPOINT_2','20000000-0000-0000-0000-000000001002','LOW','il guardaroba','WHAT_ALT','["E2","E4"]')), 1, 'table 2 submits its own theory');
select is((select count(*) from public.load_my_table_theory('TCV1')), 1::bigint, 'a table never reads another table theory');
reset role;

-- Individual vote: suspect + confidence ------------------------------------------------------
update public.games set narrative_phase = 'final_vote' where id = 'a0000000-0000-0000-0000-000000001000';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001002","role":"authenticated","is_anonymous":true}', true);
select throws_ok($$select * from public.submit_final_scoring_answer('TCV1','20000000-0000-0000-0000-000000001002',null,'[]','HIGH')$$, 'P0001', 'SELF_VOTE_NOT_ALLOWED', 'self-vote is rejected server side');
select is((select jsonb_array_length(central_lie_choices) + jsonb_array_length(evidence_choices) from public.load_my_final_scoring_options('TCV1')), 0, 'the individual vote no longer asks for central lie or evidence');
select ok((select liar_choices @> '[{"label":"TC P5, tavolo 2"}]'::jsonb from public.load_my_final_scoring_options('TCV1')), 'vote choices show alias and table');
select lives_ok($$select * from public.submit_final_scoring_answer('TCV1','20000000-0000-0000-0000-000000001005',null,'[]','HIGH')$$, 'the liar votes like everyone else');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001003","role":"authenticated","is_anonymous":true}', true);
select lives_ok($$select * from public.submit_final_scoring_answer('TCV1','20000000-0000-0000-0000-000000001002',null,'[]','LOW')$$, 'the accomplice vote is accepted');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001001","role":"authenticated","is_anonymous":true}', true);
select lives_ok($$select * from public.submit_final_scoring_answer('TCV1','20000000-0000-0000-0000-000000001002',null,'[]','HIGH')$$, 'investigator votes without central lie');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001004","role":"authenticated","is_anonymous":true}', true);
select * from public.submit_final_scoring_answer('TCV1','20000000-0000-0000-0000-000000001003',null,'[]','MEDIUM');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001005","role":"authenticated","is_anonymous":true}', true);
select * from public.submit_final_scoring_answer('TCV1','20000000-0000-0000-0000-000000001002',null,'[]','MEDIUM');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001006","role":"authenticated","is_anonymous":true}', true);
select * from public.submit_final_scoring_answer('TCV1','20000000-0000-0000-0000-000000001002',null,'[]','HIGH');
-- P7 does not vote: the missing vote counts zero and keeps the denominator.
reset role;

-- Lock, reveal and publication ---------------------------------------------------------------
update public.games set final_vote_locked_at = now() where id = 'a0000000-0000-0000-0000-000000001000';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001001","role":"authenticated","is_anonymous":true}', true);
select throws_ok($$select * from public.submit_my_table_theory('TCV1','CHECKPOINT_2','20000000-0000-0000-0000-000000001002','HIGH','dopo la chiusura','WHAT_OK','["E1"]')$$, 'P0001', 'TABLE_THEORY_CHECKPOINT_CLOSED', 'Table Theory #2 is frozen once the vote locks');
reset role;
update public.games set narrative_phase = 'reveal' where id = 'a0000000-0000-0000-0000-000000001000';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001000","role":"authenticated","is_anonymous":false}', true);
select * from public.publish_table_scoring('TCV1');
-- Table 1: 2 eligible, 1 correct vote = 35; WHAT_OK = 20; E1 decisive + E3 not decisive = 5.
select is((select score from public.load_staff_table_scoring_results('TCV1') where table_number = 1), 60.00::numeric, 'table 1 scores 35 + 20 + 5');
-- Table 2: 3 eligible with the Scapegoat, 2 correct votes = 46.67; WHAT_ALT = 0; E2 + E4 decisive = 10.
select is((select score from public.load_staff_table_scoring_results('TCV1') where table_number = 2), 56.67::numeric, 'table 2 scores 46.67 + 0 + 10, missing vote counted as zero');
select is((select central_lie_points from public.load_staff_table_scoring_results('TCV1') where table_number = 1), 20.00::numeric, 'theory points come from Table Theory #2');
select is((select rank from public.load_staff_table_scoring_results('TCV1') where table_number = 1), 1, 'table 1 ranks first');
reset role;
select is((select scoring_version from public.game_table_scoring_results where game_id = 'a0000000-0000-0000-0000-000000001000' and table_number = 1), 'table-competition-v1', 'the snapshot records the scoring version');

select * from finish();
rollback;
