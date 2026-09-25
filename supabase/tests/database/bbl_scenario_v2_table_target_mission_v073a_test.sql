begin;
select plan(14);

select ok(exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'brain_missions' and column_name = 'target_table_id'), 'existing mission runtime has a table target column');
select ok(exists (select 1 from pg_constraint where conrelid = 'public.brain_missions'::regclass and conname = 'brain_missions_single_target_check'), 'mission has one-target invariant');
select ok(not has_table_privilege('authenticated', 'public.brain_missions', 'SELECT'), 'clients still cannot read mission runtime directly');
select ok(pg_get_function_result('public.load_my_player_missions(text)'::regprocedure) ~* 'target_type' and pg_get_function_result('public.load_my_player_missions(text)'::regprocedure) ~* 'target_display_name', 'Player projection exposes only safe target display fields');
select ok(pg_get_function_result('public.load_my_player_missions(text)'::regprocedure) !~* 'target_table_id', 'Player projection does not expose table UUID');
select ok(pg_get_functiondef('private.execute_approved_regia_proposal_impl(uuid,text)'::regprocedure) ~* 'target_table_id', 'existing proposal executor accepts table target identity');
select ok(pg_get_functiondef('private.validate_bbl_mission_activation()'::regprocedure) ~* 'target_table_id', 'BBL runtime guard validates table targets');
select ok(exists (select 1 from pg_trigger where tgrelid = 'public.brain_missions'::regclass and tgname = 'brain_missions_bbl_runtime_guard'), 'BBL target guard is attached to existing runtime');
select ok(not exists (select 1 from pg_class where relname in ('brain_table_missions','bbl_table_missions')), 'no parallel table mission runtime exists');
select ok(pg_get_function_result('public.load_staff_mission_outcomes(text)'::regprocedure) ~* 'target_player_id', 'Staff mission read model preserves Player targets');
select ok(pg_get_functiondef('private.broadcast_player_mission_state_changed()'::regprocedure) ~* 'mission_state_changed', 'table missions reuse existing mission realtime');
select ok(pg_get_functiondef('private.load_my_player_missions_impl(text)'::regprocedure) ~* 'game_tables', 'table target display is resolved within game boundary');
select ok(pg_get_functiondef('private.execute_approved_regia_proposal_impl(uuid,text)'::regprocedure) ~* 'TARGET_TABLE_NOT_FOUND', 'unknown or cross-game table targets fail closed');
select ok(pg_get_functiondef('private.validate_bbl_mission_activation()'::regprocedure) ~* 'BBL_MISSION_TARGET_REQUIRED', 'blueprint target type is enforced at activation');

select * from finish();
rollback;
