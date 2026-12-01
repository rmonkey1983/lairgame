begin;
select plan(34);

select has_function('public','submit_final_theory_v2',array['text','uuid','text','text'],'V2 submission RPC exists');
select has_function('public','load_my_final_theory_v2',array['text'],'V2 Player projection exists');
select ok((select prosecdef from pg_proc where oid='private.submit_final_theory_v2_impl(text,uuid,text,text)'::regprocedure),'V2 submit is private definer');
select ok((select 'search_path=""' = any(proconfig) from pg_proc where oid='private.submit_final_theory_v2_impl(text,uuid,text,text)'::regprocedure),'V2 submit has empty search path');
select ok(not has_table_privilege('authenticated','public.game_final_theories_v2','SELECT'),'Players have no direct V2 theory read');

insert into auth.users(id,aud,role,email,is_anonymous) values
 ('00000000-0000-0000-0000-000000000741','authenticated','authenticated','v074-one@example.test',true),
 ('00000000-0000-0000-0000-000000000742','authenticated','authenticated','v074-two@example.test',true),
 ('00000000-0000-0000-0000-000000000744','authenticated','authenticated','v074-three@example.test',true),
 ('00000000-0000-0000-0000-000000000745','authenticated','authenticated','v074-four@example.test',true),
 ('00000000-0000-0000-0000-000000000743','authenticated','authenticated','v074-staff@example.test',false);
insert into public.staff_members(id,auth_user_id,display_name,active) values ('40000000-0000-0000-0000-000000000743','00000000-0000-0000-0000-000000000743','v074 staff',true);
insert into public.events(id,name,status) values ('e0000000-0000-0000-0000-000000000074','v074 event','scheduled');
insert into public.games(id,event_id,code,lifecycle,narrative_phase,scenario_version_id,final_vote_contract) values ('a0000000-0000-0000-0000-000000000074','e0000000-0000-0000-0000-000000000074','V074','live','final_vote','e0000000-0000-0000-0000-000000000015','final_theory_v2');
insert into public.game_tables(id,game_id,table_number,label) values ('b0000000-0000-0000-0000-000000000074','a0000000-0000-0000-0000-000000000074',1,'v074 table');
insert into public.players(id,game_id,auth_user_id,table_id,seat_number,nickname) values
 ('20000000-0000-0000-0000-000000000741','a0000000-0000-0000-0000-000000000074','00000000-0000-0000-0000-000000000741','b0000000-0000-0000-0000-000000000074',1,'One'),
 ('20000000-0000-0000-0000-000000000742','a0000000-0000-0000-0000-000000000074','00000000-0000-0000-0000-000000000742','b0000000-0000-0000-0000-000000000074',2,'Two'),
 ('20000000-0000-0000-0000-000000000744','a0000000-0000-0000-0000-000000000074','00000000-0000-0000-0000-000000000744','b0000000-0000-0000-0000-000000000074',3,'Three'),
 ('20000000-0000-0000-0000-000000000745','a0000000-0000-0000-0000-000000000074','00000000-0000-0000-0000-000000000745','b0000000-0000-0000-0000-000000000074',4,'Four');
insert into public.game_role_assignments(game_id,player_id,role) values
 ('a0000000-0000-0000-0000-000000000074','20000000-0000-0000-0000-000000000742','liar'),
 ('a0000000-0000-0000-0000-000000000074','20000000-0000-0000-0000-000000000744','accomplice'),
 ('a0000000-0000-0000-0000-000000000074','20000000-0000-0000-0000-000000000745','scapegoat');
insert into public.authoritative_game_packages(game_id,package_fingerprint,policy_versions,evidence_catalog_fingerprint,evidence_catalog,contract_version,source_kind,scenario_version_id,package_snapshot,mission_blueprint_snapshot,sequence)
values ('a0000000-0000-0000-0000-000000000074','v074-package','{}','v074-catalog','{}','authoritative-game-package-v2','BBL_SCENARIO','e0000000-0000-0000-0000-000000000015','{"sourcePayload":{"scenarioCandidateFingerprint":"v074-candidate","finalTheoryBlueprint":{"contractVersion":"final-theory-blueprint-v2","whatChoices":[{"id":"WHAT_OK","dimension":"WHAT"}],"whyChoices":[{"id":"WHY_OK","dimension":"WHY"}],"correctWhatChoiceId":"WHAT_OK","correctWhyChoiceId":"WHY_OK"}}}','{}',1);

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000741',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000741","role":"authenticated","is_anonymous":true}',true);
select throws_ok($$select * from public.submit_final_theory_v2('V074','20000000-0000-0000-0000-000000000742','WHAT_OK','WHY_OK')$$,'P0001','FINAL_THEORY_V2_UNAVAILABLE','invalid incomplete blueprint fails closed');
reset role;

update public.authoritative_game_packages set package_snapshot=$json${"sourcePayload":{"scenarioCandidateFingerprint":"v074-candidate","finalTheoryBlueprint":{"contractVersion":"final-theory-blueprint-v2","whatChoices":[{"id":"WHAT_OK","dimension":"WHAT","label":"Apertura non autorizzata della busta","canonicalAnswer":true},{"id":"WHAT_ALT","dimension":"WHAT","label":"Consultazione autorizzata","canonicalAnswer":false},{"id":"WHAT_THIRD","dimension":"WHAT","label":"Ordine cambiato","canonicalAnswer":false}],"whyChoices":[{"id":"WHY_OK","dimension":"WHY","label":"Ottenere un vantaggio informativo","canonicalAnswer":true},{"id":"WHY_ALT","dimension":"WHY","label":"Proteggere un altro partecipante","canonicalAnswer":false},{"id":"WHY_THIRD","dimension":"WHY","label":"Evitare un ritardo","canonicalAnswer":false}],"correctWhatChoiceId":"WHAT_OK","correctWhyChoiceId":"WHY_OK"}}}$json$ where game_id='a0000000-0000-0000-0000-000000000074';
insert into public.game_scenario_truth(game_id,schema_version,source_type,source_scenario_version_id,liar_player_id,source_package_fingerprint,truth_fingerprint,status,truth_snapshot,locked_at)
values ('a0000000-0000-0000-0000-000000000074','game-scenario-truth-v2','BBL_SCENARIO','e0000000-0000-0000-0000-000000000015','20000000-0000-0000-0000-000000000742','v074-package','v074-truth','LOCKED',$truth${"truthFingerprint":"v074-truth","roleBindings":[{"playerId":"20000000-0000-0000-0000-000000000742","role":"LIAR"},{"playerId":"20000000-0000-0000-0000-000000000744","role":"ACCOMPLICE"},{"playerId":"20000000-0000-0000-0000-000000000745","role":"SCAPEGOAT"}],"payload":{"scenarioCandidateFingerprint":"v074-candidate","facts":[{"factId":"F03_LIAR_OPENS_EARLY"},{"factId":"F04_LIAR_READS_CONTENT"},{"factId":"F05_EARLY_GAME_INFORMATION_DEFINED"},{"factId":"F06_LIAR_OBTAINS_ADVANTAGE"},{"factId":"F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION"},{"factId":"F09_SCAPEGOAT_ACTION_IS_NOT_SECRET"},{"factId":"F10_ACCESS_IS_DISTINGUISHABLE"}],"reconstruction":{"what":{"fact":{"factId":"F03_LIAR_OPENS_EARLY"}},"why":{"motiveType":"GAINED_UNFAIR_INFORMATION"}}}}$truth$,now());
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000741',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000741","role":"authenticated","is_anonymous":true}',true);
select * from public.submit_final_theory_v2('V074','20000000-0000-0000-0000-000000000742','WHAT_OK','WHY_OK');
select throws_ok($$select * from public.submit_final_theory_v2('V074','20000000-0000-0000-0000-000000000999','WHAT_OK','WHY_OK')$$,'P0001','INVALID_THEORY_WHO','cross-game WHO rejected');
select throws_ok($$select * from public.submit_final_theory_v2('V074','20000000-0000-0000-0000-000000000742','BAD','WHY_OK')$$,'P0001','INVALID_THEORY_WHAT','unknown WHAT rejected');
select throws_ok($$select * from public.submit_final_theory_v2('V074','20000000-0000-0000-0000-000000000742','WHAT_OK','BAD')$$,'P0001','INVALID_THEORY_WHY','unknown WHY rejected');
select is((select revision from public.load_my_final_theory_v2('V074')),1,'own V2 theory reloads at revision one');
reset role;
select is((select count(*) from public.game_final_theory_v2_history where game_id='a0000000-0000-0000-0000-000000000074'),1::bigint,'history contains one immutable submission');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000742',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000742","role":"authenticated","is_anonymous":true}',true);
select * from public.submit_final_theory_v2('V074','20000000-0000-0000-0000-000000000742','WHAT_OK','WHY_OK');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000744',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000744","role":"authenticated","is_anonymous":true}',true);
select * from public.submit_final_theory_v2('V074','20000000-0000-0000-0000-000000000742','WHAT_OK','WHY_OK');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000745',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000745","role":"authenticated","is_anonymous":true}',true);
select * from public.submit_final_theory_v2('V074','20000000-0000-0000-0000-000000000742','WHAT_OK','WHY_OK');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000741',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000741","role":"authenticated","is_anonymous":true}',true);
select is((select count(*) from public.load_my_final_theory_v2('V074')),1::bigint,'own projection returns one row');
reset role;
select is((select count(*) from public.game_final_theories_v2 where game_id='a0000000-0000-0000-0000-000000000074'),4::bigint,'one current theory exists per eligible Player');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000742',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000742","role":"authenticated","is_anonymous":true}',true);
select is((select who_player_id from public.load_my_final_theory_v2('V074')),'20000000-0000-0000-0000-000000000742'::uuid,'Player projection contains only the caller own theory');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000743',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000743","role":"authenticated","is_anonymous":false}',true);
select is((select submitted from public.load_staff_final_vote_progress('V074')),4,'Regia progress counts V2 theories');
select is((select max(dimensions_correct) from public.load_staff_final_theory_v2_results('V074')),3,'Staff evaluation preserves three dimensions');
select is((select bool_and(not locked) from public.load_staff_final_theory_v2_results('V074')),true,'correctness is Staff-only before lock');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000745',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000745","role":"authenticated","is_anonymous":true}',true);
select * from public.submit_final_scoring_answer('V074','20000000-0000-0000-0000-000000000742','WHAT_OK','[]'::jsonb,'HIGH');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000743',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000743","role":"authenticated","is_anonymous":false}',true);
select * from public.transition_game_narrative_phase('V074','final_vote','reveal','10000000-0000-0000-0000-000000000741'::uuid);
select is((select bool_and(locked) from public.load_staff_final_theory_v2_results('V074')),true,'phase boundary locks V2 theory');
-- The Regia gives the go before Players can read the outcome.
select * from public.unveil_liar('V074');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000741',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000741","role":"authenticated","is_anonymous":true}',true);
select is((select source_kind from public.load_my_final_reveal('V074')), 'BBL_SCENARIO', 'Player reveal uses the V2 projection');
select is((select correct_what_label from public.load_my_final_reveal('V074')), 'Apertura non autorizzata della busta', 'V2 WHAT comes from the locked blueprint');
select is((select correct_why_label from public.load_my_final_reveal('V074')), 'Ottenere un vantaggio informativo', 'V2 WHY comes from the locked blueprint');
select is((select accomplice_display_name from public.load_my_final_reveal('V074')), 'Three', 'V2 ACCOMPLICE comes from locked role binding');
select is((select scapegoat_display_name from public.load_my_final_reveal('V074')), 'Four', 'V2 SCAPEGOAT comes from locked role binding');
select is((select scapegoat_is_innocent from public.load_my_final_reveal('V074')), true, 'Scapegoat innocence is explicit');
select is((select theory_submitted from public.load_my_final_reveal('V074')), true, 'own theory is returned');
select is((select theory_who_correct from public.load_my_final_reveal('V074')), true, 'own WHO result is correct');
select is((select theory_what_correct from public.load_my_final_reveal('V074')), true, 'own WHAT result is correct');
select is((select theory_why_correct from public.load_my_final_reveal('V074')), true, 'own WHY result is correct');
select is((select theory_dimensions_correct from public.load_my_final_reveal('V074')), 3, 'own theory returns 3 of 3');
select ok(not ((select row_to_json(r)::text from public.load_my_final_reveal('V074') r) ~* '(F03|F04|F05|F08|fingerprint|truth_snapshot|package|blueprint|matrix)'), 'V2 reveal contains no internal authority metadata');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000741',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000741","role":"authenticated","is_anonymous":true}',true);
select throws_ok($$select * from public.submit_final_theory_v2('V074','20000000-0000-0000-0000-000000000742','WHAT_ALT','WHY_ALT')$$,'P0001','FINAL_VOTE_LOCKED','locked theory cannot be revised');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000742',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000742","role":"authenticated","is_anonymous":true}',true);
select is((select theory_submitted from public.load_my_final_reveal('V074')), true, 'theory Player gets a reveal');
select is((select theory_dimensions_correct from public.load_my_final_reveal('V074')), 3, 'theory Player gets evaluated result');
select is((select reveal_narrative is not null from public.load_my_final_reveal('V074')), true, 'canonical narrative remains available after complete theory vote');
reset role;

select * from finish();
rollback;
