begin;
select plan(44);

select has_table('public','role_selection_sessions','selection sessions exist');
select has_table('public','role_selection_offers','selection offers exist');
select has_table('public','role_selection_staff_commands','selection command audit exists');
select has_function('public','start_role_selection',array['text','uuid'],'start RPC exists');
select has_function('public','get_my_role_offer',array['text'],'player read RPC exists');
select has_function('public','respond_to_my_role_offer',array['text','uuid','text','uuid'],'player response RPC exists');
select has_function('public','advance_role_selection',array['text','uuid'],'staff tick RPC exists');
select has_function('public','get_role_selection_status',array['text'],'staff status RPC exists');
select ok((select relrowsecurity from pg_class where oid='public.role_selection_sessions'::regclass),'sessions use RLS');
select ok((select relrowsecurity from pg_class where oid='public.role_selection_offers'::regclass),'offers use RLS');
select ok(not has_table_privilege('authenticated','public.role_selection_sessions','SELECT'),'Players cannot read sessions directly');
select ok(not has_table_privilege('authenticated','public.role_selection_offers','SELECT'),'Players cannot read offers directly');
select ok(not has_table_privilege('authenticated','public.role_selection_offers','UPDATE'),'Players cannot update offers directly');
select ok((select prosecdef from pg_proc where oid='private.respond_to_my_role_offer_impl(text,uuid,text,uuid)'::regprocedure),'response implementation is definer');
select ok((select 'search_path=""'=any(proconfig) from pg_proc where oid='private.respond_to_my_role_offer_impl(text,uuid,text,uuid)'::regprocedure),'response implementation has empty search path');

insert into auth.users(id,aud,role,email,is_anonymous) values
 ('11000000-0000-0000-0000-000000000001','authenticated','authenticated','v12-staff@example.test',false),
 ('11000000-0000-0000-0000-000000000011','authenticated','authenticated','v12-p1@example.test',true),
 ('11000000-0000-0000-0000-000000000012','authenticated','authenticated','v12-p2@example.test',true),
 ('11000000-0000-0000-0000-000000000013','authenticated','authenticated','v12-p3@example.test',true),
 ('11000000-0000-0000-0000-000000000014','authenticated','authenticated','v12-p4@example.test',true),
 ('11000000-0000-0000-0000-000000000015','authenticated','authenticated','v12-p5@example.test',true);
insert into public.staff_members(id,auth_user_id,display_name,active) values('41000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000001','V12 Staff',true);
insert into public.players(id,game_id,auth_user_id,table_id,seat_number,nickname) values
 ('21000000-0000-0000-0000-000000000011','a0000000-0000-0000-0000-000000000050','11000000-0000-0000-0000-000000000011','b0000000-0000-0000-0000-000000000051',1,'P1'),
 ('21000000-0000-0000-0000-000000000012','a0000000-0000-0000-0000-000000000050','11000000-0000-0000-0000-000000000012','b0000000-0000-0000-0000-000000000051',2,'P2'),
 ('21000000-0000-0000-0000-000000000015','a0000000-0000-0000-0000-000000000050','11000000-0000-0000-0000-000000000015','b0000000-0000-0000-0000-000000000051',3,'P5'),
 ('21000000-0000-0000-0000-000000000013','a0000000-0000-0000-0000-000000000050','11000000-0000-0000-0000-000000000013','b0000000-0000-0000-0000-000000000052',1,'P3'),
 ('21000000-0000-0000-0000-000000000014','a0000000-0000-0000-0000-000000000050','11000000-0000-0000-0000-000000000014','b0000000-0000-0000-0000-000000000052',2,'P4');
insert into public.player_game_profiles(game_id,player_id,participation_level,exposure_level,social_style) values
 ('a0000000-0000-0000-0000-000000000050','21000000-0000-0000-0000-000000000011','high','high','expressive'),
 ('a0000000-0000-0000-0000-000000000050','21000000-0000-0000-0000-000000000012','high','high','balanced'),
 ('a0000000-0000-0000-0000-000000000050','21000000-0000-0000-0000-000000000015','medium','medium','balanced'),
 ('a0000000-0000-0000-0000-000000000050','21000000-0000-0000-0000-000000000013','low','low','observer');
update public.games set lifecycle='live',narrative_phase='lobby' where code='TEST01';

set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-0000-0000-000000000013',true);
select set_config('request.jwt.claims','{"sub":"11000000-0000-0000-0000-000000000013","role":"authenticated","is_anonymous":true}',true);
select throws_ok($$select * from public.start_role_selection('TEST01','51000000-0000-0000-0000-000000000001')$$,'P0001','STAFF_AUTH_REQUIRED','Player cannot start selection');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"11000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}',true);
select is((select status from public.start_role_selection('TEST01','51000000-0000-0000-0000-000000000001')),'SELECTING_LIAR','Staff starts liar selection');
select is((select count(*) from public.start_role_selection('TEST01','51000000-0000-0000-0000-000000000001')),1::bigint,'start retry is idempotent');
select is((select incomplete_profiles from public.get_role_selection_status('TEST01')),1,'status reports players missing Quick Profile, not pending offer count');
reset role;
select is((select player_id from public.role_selection_offers where status='PENDING'),'21000000-0000-0000-0000-000000000011'::uuid,'highest profile is proposed first');
select ok((select abs(extract(epoch from (expires_at-offered_at))-30)<0.001 from public.role_selection_offers where status='PENDING'),'deadline is 30 seconds within timestamp precision');
select is((select count(*) from public.game_role_assignments where game_id='a0000000-0000-0000-0000-000000000050'),0::bigint,'offer does not reveal or assign roles');

set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-0000-0000-000000000013',true);
select set_config('request.jwt.claims','{"sub":"11000000-0000-0000-0000-000000000013","role":"authenticated","is_anonymous":true}',true);
select is((select count(*) from public.get_my_role_offer('TEST01')),0::bigint,'other Player cannot read candidate offer');
reset role;

update public.role_selection_offers o
   set offered_at=t.offered_at,
       expires_at=t.offered_at + interval '30 seconds'
  from (select clock_timestamp()-interval '31 seconds' as offered_at) t
 where o.status='PENDING';
set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"11000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}',true);
select is((select status from public.advance_role_selection('TEST01','51000000-0000-0000-0000-000000000002')),'SELECTING_LIAR','offline timeout is recovered by next Staff tick');
reset role;
select is((select status from public.role_selection_offers where player_id='21000000-0000-0000-0000-000000000011'),'EXPIRED','timeout is audited as expired');
select is((select player_id from public.role_selection_offers where status='PENDING'),'21000000-0000-0000-0000-000000000012'::uuid,'next liar candidate is selected');

set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-0000-0000-000000000012',true);
select set_config('request.jwt.claims','{"sub":"11000000-0000-0000-0000-000000000012","role":"authenticated","is_anonymous":true}',true);
select is((select status from public.respond_to_my_role_offer('TEST01',(select offer_id from public.get_my_role_offer('TEST01')),'DECLINE','51000000-0000-0000-0000-000000000003')),'DECLINED','candidate can decline');
reset role;
select is((select player_id from public.role_selection_offers where status='PENDING'),'21000000-0000-0000-0000-000000000015'::uuid,'declined liar is excluded from next offer');

set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-0000-0000-000000000015',true);
select set_config('request.jwt.claims','{"sub":"11000000-0000-0000-0000-000000000015","role":"authenticated","is_anonymous":true}',true);
select is((select status from public.respond_to_my_role_offer('TEST01',(select offer_id from public.get_my_role_offer('TEST01')),'ACCEPT','51000000-0000-0000-0000-000000000004')),'ACCEPTED','liar can accept');
reset role;
select is((select status from public.role_selection_sessions),'SELECTING_ACCOMPLICE','accepting liar starts accomplice selection');
select is((select p.table_id from public.role_selection_offers o join public.players p on p.id=o.player_id where o.status='PENDING'),(select liar_table_id from public.role_selection_sessions),'accomplice offer is on liar table');
select isnt((select player_id from public.role_selection_offers where status='PENDING'),(select liar_player_id from public.role_selection_sessions),'liar is excluded from accomplice pool');

set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-0000-0000-000000000011',true);
select set_config('request.jwt.claims','{"sub":"11000000-0000-0000-0000-000000000011","role":"authenticated","is_anonymous":true}',true);
select is((select offer_id from public.get_my_role_offer('TEST01')),(select offer_id from public.get_my_role_offer('TEST01')),'refresh returns the same offer');
select is((select expires_at from public.get_my_role_offer('TEST01')),(select expires_at from public.get_my_role_offer('TEST01')),'refresh does not extend deadline');
select is((select status from public.respond_to_my_role_offer('TEST01',(select offer_id from public.get_my_role_offer('TEST01')),'ACCEPT','51000000-0000-0000-0000-000000000005')),'ACCEPTED','accomplice accepts');
select is((select status from public.respond_to_my_role_offer('TEST01',(select offer_id from public.get_my_role_offer('TEST01')),'ACCEPT','51000000-0000-0000-0000-000000000005')),'ACCEPTED','same decision command is idempotent');
select throws_ok($$select * from public.respond_to_my_role_offer('TEST01',(select offer_id from public.get_my_role_offer('TEST01')),'DECLINE','51000000-0000-0000-0000-000000000006')$$,'P0001','ROLE_OFFER_STALE','contrary decision loses after acceptance');
reset role;
select is((select status from public.role_selection_sessions),'COMPLETED','two acceptances complete selection');
select is((select count(*) from public.game_role_assignments where game_id='a0000000-0000-0000-0000-000000000050'),5::bigint,'finalization assigns every Player');
select is((select count(*) from public.game_role_assignments where game_id='a0000000-0000-0000-0000-000000000050' and role='liar'),1::bigint,'one liar is assigned');
select is((select count(*) from public.game_role_assignments where game_id='a0000000-0000-0000-0000-000000000050' and role='accomplice'),1::bigint,'one accomplice is assigned');
select is((select count(*) from public.game_role_assignments l join public.players lp on lp.id=l.player_id join public.game_role_assignments a on a.game_id=l.game_id and a.role='accomplice' join public.players ap on ap.id=a.player_id where l.role='liar' and lp.table_id=ap.table_id),1::bigint,'final liar and accomplice share a table');
select throws_ok($$select * from public.assign_game_roles('TEST01','51000000-0000-0000-0000-000000000007')$$,'P0001','ROLE_SELECTION_CONSENT_REQUIRED','legacy assignment cannot bypass consent');
select lives_ok($$select private.cancel_active_role_selection('a0000000-0000-0000-0000-000000000050')$$,'reset cleanup is safe after completion');

select * from finish();
rollback;
