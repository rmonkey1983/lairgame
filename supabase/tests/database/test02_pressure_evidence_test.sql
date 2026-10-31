begin;
select plan(26);
create temp table current_run_checksum as select md5(string_agg(row::text,'|' order by row::text)) checksum from (select to_jsonb(p) row from public.players p where p.game_id='a0000000-0000-0000-0000-000000000051' union all select to_jsonb(d) from public.player_evidence_deliveries d where d.game_id='a0000000-0000-0000-0000-000000000051') baseline;
-- Clone authority into a disposable transaction. Never reset or mutate TEST02.
insert into public.games(id,event_id,code,lifecycle,narrative_phase,scenario_version_id)
select 'a0000000-0000-0000-0000-000000008370',event_id,'PRESSURE-QA','live','discovery',scenario_version_id from public.games where code='TEST02';
insert into public.authoritative_game_packages
select (jsonb_populate_record(null::public.authoritative_game_packages,
 replace(to_jsonb(p)::text,'a0000000-0000-0000-0000-000000000051','a0000000-0000-0000-0000-000000008370')::jsonb || jsonb_build_object('id',gen_random_uuid()))).* from public.authoritative_game_packages p where p.game_id='a0000000-0000-0000-0000-000000000051';
insert into public.game_scenario_truth
select (jsonb_populate_record(null::public.game_scenario_truth,
 replace(replace(to_jsonb(t)::text,'a0000000-0000-0000-0000-000000000051','a0000000-0000-0000-0000-000000008370'),t.truth_fingerprint,t.truth_fingerprint||':pressure-qa')::jsonb || jsonb_build_object('id',gen_random_uuid(),'liar_player_id',null))).* from public.game_scenario_truth t where t.game_id='a0000000-0000-0000-0000-000000000051';
insert into public.game_evidence_content
select (jsonb_populate_record(null::public.game_evidence_content,to_jsonb(c) || jsonb_build_object('game_id','a0000000-0000-0000-0000-000000008370'))).* from public.game_evidence_content c where c.game_id='a0000000-0000-0000-0000-000000000051';
insert into public.game_tables(id,game_id,table_number,label) values
 ('b0000000-0000-0000-0000-000000008371','a0000000-0000-0000-0000-000000008370',1,'Pressure QA 1'),
 ('b0000000-0000-0000-0000-000000008372','a0000000-0000-0000-0000-000000008370',2,'Pressure QA 2');
insert into auth.users(id,aud,role,email,is_anonymous)
select ('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,'authenticated','authenticated','pressure-qa-'||n||'@example.test',n<>8370 from generate_series(8370,8375) n;
insert into public.staff_members(id,auth_user_id,display_name,active) values ('40000000-0000-0000-0000-000000008370','00000000-0000-0000-0000-000000008370','Pressure QA Staff',true);
insert into public.players(id,game_id,auth_user_id,table_id,seat_number,nickname)
select ('20000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,'a0000000-0000-0000-0000-000000008370',('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,
 case when n<=8372 then 'b0000000-0000-0000-0000-000000008371'::uuid else 'b0000000-0000-0000-0000-000000008372'::uuid end,case when n<=8372 then n-8370 else n-8372 end,'QA '||n from generate_series(8371,8375) n;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000008370","role":"authenticated","is_anonymous":false}',true);
select is((select delivered_count from public.release_bbl_scenario_evidence('PRESSURE-QA','90000000-0000-0000-0000-000000008370')),4,'Discovery creates four personal deliveries');
select is((select delivered_count from public.release_bbl_scenario_evidence('PRESSURE-QA','90000000-0000-0000-0000-000000008370')),4,'same command returns its historical count');
select is((select delivered_count from public.release_bbl_scenario_evidence('PRESSURE-QA','90000000-0000-0000-0000-000000008371')),0,'Discovery new command creates no duplicates');
reset role;
select is((select count(*) from public.player_evidence_deliveries where game_id='a0000000-0000-0000-0000-000000008370'),4::bigint,'Discovery persists four rows');
select is((select count(distinct player_id) from public.player_evidence_deliveries where game_id='a0000000-0000-0000-0000-000000008370'),4::bigint,'four different Players receive Discovery');
select is((select count(*) from public.player_evidence_deliveries where game_id='a0000000-0000-0000-0000-000000008370' and player_id='20000000-0000-0000-0000-000000008375'),0::bigint,'extra Player receives no filler evidence');
-- Only the cloned test game changes phase.
update public.games set narrative_phase='pressure' where code='PRESSURE-QA';
set local role authenticated;
select is((select delivered_count from public.release_bbl_scenario_evidence('PRESSURE-QA','90000000-0000-0000-0000-000000008372')),2,'Pressure creates E5 and E6 only');
select is((select delivered_count from public.release_bbl_scenario_evidence('PRESSURE-QA','90000000-0000-0000-0000-000000008372')),2,'Pressure same-command retry returns historical count');
select is((select delivered_count from public.release_bbl_scenario_evidence('PRESSURE-QA','90000000-0000-0000-0000-000000008373')),0,'Pressure fresh-command retry creates zero rows');
reset role;
select is((select count(*) from public.player_evidence_deliveries where game_id='a0000000-0000-0000-0000-000000008370'),6::bigint,'total remains four Discovery plus two Pressure');
select is((select count(distinct evidence_id) from public.player_evidence_deliveries where game_id='a0000000-0000-0000-0000-000000008370'),6::bigint,'cumulative release does not redistribute Discovery');
select is((select player_id from public.player_evidence_deliveries where game_id='a0000000-0000-0000-0000-000000008370' and evidence_id='scenario-player-evidence:ca1a5bde4a66a634'),'20000000-0000-0000-0000-000000008372'::uuid,'E5 goes to table 1 seat 2');
select is((select player_id from public.player_evidence_deliveries where game_id='a0000000-0000-0000-0000-000000008370' and evidence_id='scenario-player-evidence:5611b55ce5c73a1c'),'20000000-0000-0000-0000-000000008375'::uuid,'E6 goes to table 2 seat 3');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000008372","role":"authenticated","is_anonymous":true}',true);
select is((select presentation_kind from public.resolve_my_player_safe_evidence_content_v2('a0000000-0000-0000-0000-000000008370','scenario-player-evidence:ca1a5bde4a66a634')),'DOUBT','E5 has Player-safe doubt presentation');
select ok((select text from public.resolve_my_player_safe_evidence_content_v2('a0000000-0000-0000-0000-000000008370','scenario-player-evidence:ca1a5bde4a66a634')) like '%busta%','E5 content is readable');
select throws_ok($$select * from public.resolve_my_player_safe_evidence_content_v2('a0000000-0000-0000-0000-000000008370','scenario-player-evidence:5611b55ce5c73a1c')$$,'P0001','PLAYER_EVIDENCE_NOT_DELIVERED','E6 denied to another Player');
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000008375","role":"authenticated","is_anonymous":true}',true);
select is((select presentation_kind from public.resolve_my_player_safe_evidence_content_v2('a0000000-0000-0000-0000-000000008370','scenario-player-evidence:5611b55ce5c73a1c')),'INFORMATION','E6 has factual fragment presentation');
select ok((select text from public.resolve_my_player_safe_evidence_content_v2('a0000000-0000-0000-0000-000000008370','scenario-player-evidence:5611b55ce5c73a1c')) like '%Se serve%','E6 content is readable');
reset role;
update public.games set narrative_phase='deliberation' where code='PRESSURE-QA';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000008370","role":"authenticated","is_anonymous":false}',true);
select is((select delivered_count from public.release_bbl_scenario_evidence('PRESSURE-QA','90000000-0000-0000-0000-000000008374')),2,'clone Deliberation releases E7 and E8');
select is((select delivered_count from public.release_bbl_scenario_evidence('PRESSURE-QA','90000000-0000-0000-0000-000000008375')),0,'clone Deliberation retry creates zero duplicates');
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000008373","role":"authenticated","is_anonymous":true}',true);
select is((select presentation_kind from public.resolve_my_player_safe_evidence_content_v2('a0000000-0000-0000-0000-000000008370','scenario-player-evidence:b75e68971c7043a5')),'PROMPT','E7 is a conversation trigger, not an archived fact');
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000008371","role":"authenticated","is_anonymous":true}',true);
select is((select presentation_kind from public.resolve_my_player_safe_evidence_content_v2('a0000000-0000-0000-0000-000000008370','scenario-player-evidence:dd9ff64647f4231d')),'DOUBT','E8 remains interpretive doubt');
reset role;
select is((select count(*) from public.player_evidence_deliveries where game_id='a0000000-0000-0000-0000-000000008370'),8::bigint,'all eight canonical items delivered without silent loss');
select is((select narrative_phase from public.games where code='TEST02'),'lobby','isolated TEST02 fixture remains unchanged');
select is((select count(*) from public.players where game_id='a0000000-0000-0000-0000-000000000051'),5::bigint,'current five TEST02 Players remain intact');
select is((select md5(string_agg(row::text,'|' order by row::text)) from (select to_jsonb(p) row from public.players p where p.game_id='a0000000-0000-0000-0000-000000000051' union all select to_jsonb(d) from public.player_evidence_deliveries d where d.game_id='a0000000-0000-0000-0000-000000000051') final_state),(select checksum from current_run_checksum),'current Player and delivery rows remain byte-for-byte unchanged');
select * from finish();
rollback;
