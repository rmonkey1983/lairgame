begin;
select plan(14);

select has_function('public', 'assign_game_roles', array['text', 'uuid'], 'legacy assignment RPC remains present');
select has_function('public', 'get_staff_game_roles', array['text'], 'Staff role read RPC exists');
select ok((select prosecdef from pg_proc where oid = 'private.assign_game_roles_impl(text,uuid)'::regprocedure), 'legacy implementation is definer');
select ok(not (select prosecdef from pg_proc where oid = 'public.assign_game_roles(text,uuid)'::regprocedure), 'legacy wrapper is invoker');
select ok(not has_table_privilege('authenticated', 'public.game_role_assignments', 'SELECT'), 'roles are not directly readable');
select ok(not has_table_privilege('authenticated', 'public.game_role_assignments', 'INSERT'), 'roles are not directly writable');
select ok(pg_get_function_result('public.get_staff_game_roles(text)'::regprocedure) !~* 'auth_user_id', 'Staff role read omits auth user id');

insert into auth.users (id, aud, role, email, is_anonymous) values
 ('00000000-0000-0000-0000-000000000101','authenticated','authenticated','role-staff@example.test',false),
 ('00000000-0000-0000-0000-000000000102','authenticated','authenticated','role-other@example.test',false),
 ('00000000-0000-0000-0000-000000000103','authenticated','authenticated','role-three@example.test',false),
 ('00000000-0000-0000-0000-000000000104','authenticated','authenticated','role-four@example.test',false);
insert into public.staff_members (id, auth_user_id, display_name, active)
values ('40000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-000000000101','Role Staff',true);
insert into public.players (id, game_id, auth_user_id, table_id, seat_number, nickname) values
 ('20000000-0000-0000-0000-000000000101','a0000000-0000-0000-0000-000000000050','00000000-0000-0000-0000-000000000101','b0000000-0000-0000-0000-000000000051',1,'One'),
 ('20000000-0000-0000-0000-000000000102','a0000000-0000-0000-0000-000000000050','00000000-0000-0000-0000-000000000102','b0000000-0000-0000-0000-000000000051',2,'Two'),
 ('20000000-0000-0000-0000-000000000103','a0000000-0000-0000-0000-000000000050','00000000-0000-0000-0000-000000000103','b0000000-0000-0000-0000-000000000051',3,'Three'),
 ('20000000-0000-0000-0000-000000000104','a0000000-0000-0000-0000-000000000050','00000000-0000-0000-0000-000000000104','b0000000-0000-0000-0000-000000000051',4,'Four');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000101',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000101","role":"authenticated","is_anonymous":false}',true);
select throws_ok($$select * from public.assign_game_roles('TEST01','60000000-0000-0000-0000-000000000101')$$,'P0001','ROLE_SELECTION_CONSENT_REQUIRED','legacy RPC cannot bypass consent');
select throws_ok($$select * from public.assign_game_roles('TEST01','60000000-0000-0000-0000-000000000102')$$,'P0001','ROLE_SELECTION_CONSENT_REQUIRED','legacy retry remains blocked');
reset role;

insert into public.game_role_assignments (player_id, game_id, role) values
 ('20000000-0000-0000-0000-000000000101','a0000000-0000-0000-0000-000000000050','liar'),
 ('20000000-0000-0000-0000-000000000102','a0000000-0000-0000-0000-000000000050','accomplice'),
 ('20000000-0000-0000-0000-000000000103','a0000000-0000-0000-0000-000000000050','scapegoat'),
 ('20000000-0000-0000-0000-000000000104','a0000000-0000-0000-0000-000000000050','investigator');
set local role authenticated;
select is((select count(*) from public.get_staff_game_roles('TEST01')),4::bigint,'Staff reads assigned roster');
select is((select count(*) from public.get_staff_game_roles('TEST01') where role='liar'),1::bigint,'Staff sees one liar');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000102',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000102","role":"authenticated","is_anonymous":true}',true);
select throws_ok($$select * from public.get_staff_game_roles('TEST01')$$,'P0001','STAFF_AUTH_REQUIRED','Player cannot read Staff roster');
select throws_ok($$select * from public.assign_game_roles('TEST01','60000000-0000-0000-0000-000000000103')$$,'P0001','ROLE_SELECTION_CONSENT_REQUIRED','Player cannot use legacy assignment');
reset role;

select is((select count(*) from public.game_role_assignments where game_id='a0000000-0000-0000-0000-000000000050'),4::bigint,'manual fixture has complete roster');
select * from finish();
rollback;
