begin;
select plan(4);

-- TEST01 table 1: Ada (absent, best profile), Bea, Cleo. Table 2: Dino alone, best profile.
insert into auth.users(id,aud,role,email,is_anonymous) values
 ('12000000-0000-0000-0000-000000000001','authenticated','authenticated','offer-staff@example.test',false),
 ('12000000-0000-0000-0000-000000000011','authenticated','authenticated',null,true),
 ('12000000-0000-0000-0000-000000000012','authenticated','authenticated',null,true),
 ('12000000-0000-0000-0000-000000000013','authenticated','authenticated',null,true),
 ('12000000-0000-0000-0000-000000000014','authenticated','authenticated',null,true);
insert into public.staff_members(id,auth_user_id,display_name,active) values('42000000-0000-0000-0000-000000000001','12000000-0000-0000-0000-000000000001','Offer Staff',true);
insert into public.players(id,game_id,auth_user_id,table_id,seat_number,nickname) values
 ('22000000-0000-0000-0000-000000000011','a0000000-0000-0000-0000-000000000050','12000000-0000-0000-0000-000000000011','b0000000-0000-0000-0000-000000000051',1,'Ada'),
 ('22000000-0000-0000-0000-000000000012','a0000000-0000-0000-0000-000000000050','12000000-0000-0000-0000-000000000012','b0000000-0000-0000-0000-000000000051',2,'Bea'),
 ('22000000-0000-0000-0000-000000000013','a0000000-0000-0000-0000-000000000050','12000000-0000-0000-0000-000000000013','b0000000-0000-0000-0000-000000000051',3,'Cleo'),
 ('22000000-0000-0000-0000-000000000014','a0000000-0000-0000-0000-000000000050','12000000-0000-0000-0000-000000000014','b0000000-0000-0000-0000-000000000052',1,'Dino');
insert into public.player_game_profiles(game_id,player_id,participation_level,exposure_level,social_style) values
 ('a0000000-0000-0000-0000-000000000050','22000000-0000-0000-0000-000000000011','high','high','expressive'),
 ('a0000000-0000-0000-0000-000000000050','22000000-0000-0000-0000-000000000012','high','high','balanced'),
 ('a0000000-0000-0000-0000-000000000050','22000000-0000-0000-0000-000000000013','low','low','observer'),
 ('a0000000-0000-0000-0000-000000000050','22000000-0000-0000-0000-000000000014','high','high','expressive');
insert into public.game_player_exclusions(game_id, player_id, excluded_by, command_id)
values ('a0000000-0000-0000-0000-000000000050','22000000-0000-0000-0000-000000000011','42000000-0000-0000-0000-000000000001','52000000-0000-0000-0000-000000000099');
update public.games set lifecycle='live',narrative_phase='lobby' where code='TEST01';

set local role authenticated;
select set_config('request.jwt.claim.sub','12000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"12000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}',true);
select is((select status from public.start_role_selection('TEST01','52000000-0000-0000-0000-000000000001')),'SELECTING_LIAR','Staff starts liar selection');
reset role;

select isnt((select player_id from public.role_selection_offers where status='PENDING' and role='liar'),'22000000-0000-0000-0000-000000000011'::uuid,'an absent Player is never offered a role');
select isnt((select player_id from public.role_selection_offers where status='PENDING' and role='liar'),'22000000-0000-0000-0000-000000000014'::uuid,'the Liar is never offered to a Player alone at the table');
select is((select player_id from public.role_selection_offers where status='PENDING' and role='liar'),'22000000-0000-0000-0000-000000000012'::uuid,'the best present Player with a table partner gets the offer');

select * from finish();
rollback;
