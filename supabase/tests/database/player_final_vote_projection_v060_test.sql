begin;
select plan(11);

select has_function('public', 'load_my_final_vote_candidates', array['text'], 'Player candidate projection RPC exists');
select ok((select prosecdef from pg_proc where oid='private.load_my_final_vote_candidates_impl(text)'::regprocedure), 'candidate projection is private definer');
select ok((select 'search_path=""' = any(proconfig) from pg_proc where oid='private.load_my_final_vote_candidates_impl(text)'::regprocedure), 'candidate projection has empty search path');
select ok(has_function_privilege('authenticated','public.load_my_final_vote_candidates(text)','execute'), 'authenticated Players can invoke candidate projection');
select ok(not has_function_privilege('anon','private.load_my_final_vote_candidates_impl(text)','execute'), 'anon cannot execute private candidate projection');
select is(0, (select count(*)::integer from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='load_my_final_vote_candidates' and pg_get_function_result(p.oid) ~* 'role|liar|score|brain|suspicion|trust'), 'candidate response has no hidden metadata');
select is(0, (select count(*)::integer from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='load_my_final_vote_candidates' and has_function_privilege('anon',p.oid,'execute')), 'anon cannot invoke candidate projection');

insert into auth.users(id,aud,role,email,is_anonymous) values
 ('00000000-0000-0000-0000-000000000921','authenticated','authenticated','candidate-one@example.test',true),
 ('00000000-0000-0000-0000-000000000922','authenticated','authenticated','candidate-two@example.test',true),
 ('00000000-0000-0000-0000-000000000923','authenticated','authenticated','candidate-three@example.test',true),
 ('00000000-0000-0000-0000-000000000924','authenticated','authenticated','candidate-outsider@example.test',true);
insert into public.events(id,name,status) values ('e0000000-0000-0000-0000-000000000061','Candidate Event','scheduled');
insert into public.games(id,event_id,code,lifecycle,narrative_phase,scenario_version_id) values ('a0000000-0000-0000-0000-000000000061','e0000000-0000-0000-0000-000000000061','VOTE04','live','final_vote','e0000000-0000-0000-0000-000000000015');
insert into public.game_tables(id,game_id,table_number,label) values ('b0000000-0000-0000-0000-000000000071','a0000000-0000-0000-0000-000000000061',1,'Candidate table');
insert into public.players(id,game_id,auth_user_id,table_id,seat_number,nickname) values
 ('20000000-0000-0000-0000-000000000921','a0000000-0000-0000-0000-000000000061','00000000-0000-0000-0000-000000000921','b0000000-0000-0000-0000-000000000071',1,'Candidate One'),
 ('20000000-0000-0000-0000-000000000922','a0000000-0000-0000-0000-000000000061','00000000-0000-0000-0000-000000000922','b0000000-0000-0000-0000-000000000071',2,'Candidate Two'),
 ('20000000-0000-0000-0000-000000000923','a0000000-0000-0000-0000-000000000061','00000000-0000-0000-0000-000000000923','b0000000-0000-0000-0000-000000000071',3,'Candidate Three');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000921',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000921","role":"authenticated","is_anonymous":true}',true);
select is((select count(*) from public.load_my_final_vote_candidates('VOTE04')),2::bigint,'projection returns same-game candidates excluding self');
select is((select string_agg(display_name,',' order by display_name) from public.load_my_final_vote_candidates('VOTE04')),'Candidate Three,Candidate Two','projection returns Player-safe names');
select throws_ok($$select * from public.load_my_final_vote_candidates('UNKNOWN')$$,'P0001','GAME_NOT_FOUND','unknown game is rejected');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000924',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000924","role":"authenticated","is_anonymous":true}',true);
select throws_ok($$select * from public.load_my_final_vote_candidates('VOTE04')$$,'P0001','PLAYER_NOT_JOINED','wrong Player identity cannot hydrate candidates');

select * from finish();
rollback;
