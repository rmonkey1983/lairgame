begin;

select plan(29);

select ok(to_regclass('public.game_final_votes') is not null, 'Final vote table exists');
select ok(to_regclass('public.brain_decision_history') is not null, 'Decision history table exists');
select ok((select relrowsecurity from pg_class where oid='public.game_final_votes'::regclass), 'Final votes use RLS');
select ok((select relrowsecurity from pg_class where oid='public.brain_decision_history'::regclass), 'Decision history uses RLS');
select ok(not has_table_privilege('authenticated','public.game_final_votes','SELECT'), 'Players have no direct vote read');
select ok(not has_table_privilege('authenticated','public.brain_decision_history','SELECT'), 'Clients have no direct decision read');
select ok((select prosecdef from pg_proc where oid='private.submit_final_vote_impl(text,uuid,text)'::regprocedure), 'Vote command is private definer');
select ok((select 'search_path=""' = any(proconfig) from pg_proc where oid='private.submit_final_vote_impl(text,uuid,text)'::regprocedure), 'Vote command has empty search path');
select ok(has_function_privilege('authenticated','public.submit_final_vote(text,uuid,text)','execute'), 'Authenticated players can submit through wrapper');
select ok(not has_function_privilege('anon','private.submit_final_vote_impl(text,uuid,text)','execute'), 'Anonymous role cannot execute private vote command');

insert into auth.users(id,aud,role,email,is_anonymous) values
 ('00000000-0000-0000-0000-000000000911','authenticated','authenticated','vote-player-1@example.test',true),
 ('00000000-0000-0000-0000-000000000912','authenticated','authenticated','vote-player-2@example.test',true),
 ('00000000-0000-0000-0000-000000000913','authenticated','authenticated','vote-player-3@example.test',true),
 ('00000000-0000-0000-0000-000000000914','authenticated','authenticated','vote-player-4@example.test',true),
 ('00000000-0000-0000-0000-000000000915','authenticated','authenticated','vote-staff@example.test',false);
insert into public.staff_members(id,auth_user_id,display_name,active) values ('40000000-0000-0000-0000-000000000911','00000000-0000-0000-0000-000000000915','Vote Staff',true);
insert into public.events(id,name,status) values ('e0000000-0000-0000-0000-000000000911','Vote Event','scheduled');
insert into public.games(id,event_id,code,lifecycle,narrative_phase,scenario_version_id) values ('a0000000-0000-0000-0000-000000000911','e0000000-0000-0000-0000-000000000911','VOTE02','live','final_vote','e0000000-0000-0000-0000-000000000015');
insert into public.game_tables(id,game_id,table_number,label) values ('b0000000-0000-0000-0000-000000000911','a0000000-0000-0000-0000-000000000911',1,'Vote table');
insert into public.players(id,game_id,auth_user_id,table_id,seat_number,nickname) values
 ('20000000-0000-0000-0000-000000000911','a0000000-0000-0000-0000-000000000911','00000000-0000-0000-0000-000000000911','b0000000-0000-0000-0000-000000000911',1,'Vote One'),
 ('20000000-0000-0000-0000-000000000912','a0000000-0000-0000-0000-000000000911','00000000-0000-0000-0000-000000000912','b0000000-0000-0000-0000-000000000911',2,'Vote Two'),
 ('20000000-0000-0000-0000-000000000913','a0000000-0000-0000-0000-000000000911','00000000-0000-0000-0000-000000000913','b0000000-0000-0000-0000-000000000911',3,'Vote Three');
insert into public.events(id,name,status) values ('e0000000-0000-0000-0000-000000000912','Vote Event 2','scheduled');
insert into public.games(id,event_id,code,lifecycle,narrative_phase,scenario_version_id) values ('a0000000-0000-0000-0000-000000000912','e0000000-0000-0000-0000-000000000912','VOTE03','live','final_vote','e0000000-0000-0000-0000-000000000015');
insert into public.game_tables(id,game_id,table_number,label) values ('b0000000-0000-0000-0000-000000000912','a0000000-0000-0000-0000-000000000912',1,'Vote table 2');
insert into public.players(id,game_id,auth_user_id,table_id,seat_number,nickname) values ('20000000-0000-0000-0000-000000000914','a0000000-0000-0000-0000-000000000912','00000000-0000-0000-0000-000000000914','b0000000-0000-0000-0000-000000000912',1,'Vote Four');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000911',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000911","role":"authenticated","is_anonymous":true}',true);
select is((select target_player_id from public.submit_final_vote('VOTE02','20000000-0000-0000-0000-000000000912','HIGH')), '20000000-0000-0000-0000-000000000912'::uuid, 'Player submits own final vote');
select is((select count(*) from public.load_my_final_vote('VOTE02')),1::bigint,'Player reads only own vote');
select throws_ok($$select * from public.submit_final_vote('VOTE02','20000000-0000-0000-0000-000000000914','LOW')$$,'P0001','INVALID_VOTE_TARGET','Cross-session target is rejected');
select throws_ok($$select * from public.submit_final_vote('VOTE02','20000000-0000-0000-0000-000000000911','LOW')$$,'P0001','INVALID_VOTE_TARGET','Self vote is rejected');
select throws_ok($$select * from public.submit_final_vote('VOTE02','00000000-0000-0000-0000-000000000999','LOW')$$,'P0001','INVALID_VOTE_TARGET','Unknown target is rejected');
reset role;
select is((select count(*) from public.game_final_votes where session_id='a0000000-0000-0000-0000-000000000911'),1::bigint,'Only one vote row exists per voter');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000915',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000915","role":"authenticated","is_anonymous":false}',true);
select is((select count(*) from public.load_staff_final_voting('a0000000-0000-0000-0000-000000000911')),3::bigint,'Staff hydration returns eligible voters');
select is((select count(*) from public.load_brain_decision_history('a0000000-0000-0000-0000-000000000911')),0::bigint,'Decision history starts empty');
select is((select count(*) from public.append_brain_decision_set('a0000000-0000-0000-0000-000000000911','final_vote','set-1','[{"decisionId":"d1","decisionType":"HIGH_LIAR_EXPOSURE","severity":"HIGH","scope":{"type":"SESSION"},"evidence":{"phase":"VOTING","metrics":{}}}]'::jsonb)),1::bigint,'Meaningful decision set is persisted');
select is((select count(*) from public.append_brain_decision_set('a0000000-0000-0000-0000-000000000911','final_vote','set-1','[{"decisionId":"d1","decisionType":"HIGH_LIAR_EXPOSURE","severity":"HIGH","scope":{"type":"SESSION"},"evidence":{"phase":"VOTING","metrics":{}}}]'::jsonb)),1::bigint,'Identical decision set is idempotent');
select is((select count(*) from public.load_brain_decision_history('a0000000-0000-0000-0000-000000000911')),1::bigint,'Decision history remains deduplicated');
select throws_ok($$select * from public.append_brain_decision_set('a0000000-0000-0000-0000-000000000911','final_vote','set-secret','[{"decisionId":"d2","decisionType":"NO_ACTION","severity":"INFO","scope":{"type":"SESSION"},"evidence":{"phase":"VOTING","ScenarioTruth":{}}}]'::jsonb)$$,'P0001','DECISION_INVALID','ScenarioTruth is rejected from decision evidence');
reset role;
select is((select count(*) from public.brain_snapshots where session_id='a0000000-0000-0000-0000-000000000911' and reason='DECISION_CHANGED'),1::bigint,'Decision persistence creates one snapshot');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000912',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000912","role":"authenticated","is_anonymous":true}',true);
select * from public.submit_final_vote('VOTE02','20000000-0000-0000-0000-000000000911','HIGH');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000913',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000913","role":"authenticated","is_anonymous":true}',true);
select * from public.submit_final_vote('VOTE02','20000000-0000-0000-0000-000000000911','HIGH');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000915',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000915","role":"authenticated","is_anonymous":false}',true);
select * from public.transition_game_narrative_phase('VOTE02','final_vote','reveal','10000000-0000-0000-0000-000000000251'::uuid);
reset role;
select is((select narrative_phase from public.games where code='VOTE02'),'reveal','Final vote transition enters reveal');
select is((select count(*) from public.brain_snapshots where session_id='a0000000-0000-0000-0000-000000000911' and reason='FINAL_VOTE_LOCKED'),1::bigint,'Final vote lock creates one snapshot');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000911',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000911","role":"authenticated","is_anonymous":true}',true);
select throws_ok($$select * from public.submit_final_vote('VOTE02','20000000-0000-0000-0000-000000000913','HIGH')$$,'P0001','FINAL_VOTE_LOCKED','Locked vote cannot be changed');
reset role;
select is((select final_vote_locked_at is not null from public.games where code='VOTE02'),true,'Final vote lock is authoritative');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000914',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000914","role":"authenticated","is_anonymous":true}',true);
select throws_ok($$select * from public.load_staff_final_voting('a0000000-0000-0000-0000-000000000911')$$,'P0001','STAFF_ACCESS_DENIED','Player cannot hydrate Staff voting data');
select throws_ok($$select * from public.submit_final_vote('VOTE02','20000000-0000-0000-0000-000000000912','HIGH')$$,'P0001','FINAL_VOTE_LOCKED','Player cannot vote after lock');
reset role;

select * from finish();
rollback;
