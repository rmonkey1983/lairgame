-- v0.73A: extend the existing Mission runtime with a real TABLE target.
-- TABLE is a target identity, never an implicit Player substitution.

alter table public.brain_missions
  add column target_table_id uuid references public.game_tables(id) on delete restrict;

alter table public.brain_missions
  add constraint brain_missions_single_target_check
  check (not (target_player_id is not null and target_table_id is not null));

drop function private.load_my_player_missions_impl(text);
create function private.load_my_player_missions_impl(p_game_code text)
returns table(
  mission_id text,
  mission_type text,
  target_type text,
  target_display_name text,
  phase text,
  status text,
  acknowledged_at timestamptz
)
language plpgsql security definer set search_path = '' as $$
declare
  v_game_id uuid;
  v_phase text;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED';
  end if;
  select g.id, private.mission_phase_for_narrative(g.narrative_phase)
    into v_game_id, v_phase
    from public.games g
   where upper(g.code) = upper(btrim(p_game_code));
  if v_game_id is null then raise exception 'GAME_NOT_FOUND'; end if;

  return query
    select m.mission_id,
           m.mission_type,
           case when target_player.id is not null then 'PLAYER' when target_table.id is not null then 'TABLE' else null end,
           coalesce(target_player.nickname, 'Tavolo ' || target_table.table_number::text),
           m.phase,
           m.status,
           m.acknowledged_at
      from public.brain_missions m
      join public.players assigned_player on assigned_player.id = m.player_id and assigned_player.game_id = v_game_id
      left join public.players target_player on target_player.id = m.target_player_id and target_player.game_id = v_game_id
      left join public.game_tables target_table on target_table.id = m.target_table_id and target_table.game_id = v_game_id
     where m.session_id = v_game_id
       and assigned_player.auth_user_id = auth.uid()
       and m.status = 'ACTIVE'
       and m.phase = v_phase
     order by m.activated_at asc, m.mission_id asc;
end;
$$;
revoke all on function private.load_my_player_missions_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_player_missions_impl(text) to authenticated;

drop function public.load_my_player_missions(text);
create function public.load_my_player_missions(game_code text)
returns table(
  mission_id text,
  mission_type text,
  target_type text,
  target_display_name text,
  phase text,
  status text,
  acknowledged_at timestamptz
)
language sql security invoker as $$ select * from private.load_my_player_missions_impl($1); $$;
revoke execute on function public.load_my_player_missions(text) from public, anon, authenticated;
grant execute on function public.load_my_player_missions(text) to authenticated;

create or replace function private.validate_bbl_mission_activation()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_package public.authoritative_game_packages%rowtype;
  v_entry jsonb;
  v_role text;
begin
  select p.* into v_package from public.authoritative_game_packages p where p.game_id = new.session_id and p.source_kind = 'BBL_SCENARIO';
  if not found then return new; end if;
  v_entry := (select value from jsonb_array_elements(v_package.mission_blueprint_snapshot->'entries') value where value->>'semanticMissionId' = new.mission_id limit 1);
  if v_entry is null then raise exception 'BBL_MISSION_NOT_CANONICAL' using errcode = 'P0001'; end if;
  if new.mission_type <> v_entry->>'missionType'
     or new.phase <> (case v_entry->>'allowedPhase' when 'DISCOVERY' then 'INVESTIGATION' when 'COMPARISON' then 'INVESTIGATION' when 'PRESSURE' then 'DOUBT' when 'DELIBERATION' then 'FINAL_THEORY' else '' end) then
    raise exception 'BBL_MISSION_BLUEPRINT_MISMATCH' using errcode = 'P0001';
  end if;
  if (v_entry->>'targetType') = 'PLAYER' and (new.target_player_id is null or new.target_table_id is not null) then raise exception 'BBL_MISSION_TARGET_REQUIRED' using errcode = 'P0001'; end if;
  if (v_entry->>'targetType') = 'TABLE' and (new.target_table_id is null or new.target_player_id is not null) then raise exception 'BBL_MISSION_TARGET_REQUIRED' using errcode = 'P0001'; end if;
  if (v_entry->>'targetType') = 'NONE' and (new.target_table_id is not null or new.target_player_id is not null) then raise exception 'BBL_MISSION_TARGET_INVALID' using errcode = 'P0001'; end if;
  select r.role into v_role from public.game_role_assignments r where r.game_id = new.session_id and r.player_id = new.player_id;
  if v_role is null or not exists (select 1 from jsonb_array_elements_text(v_entry->'eligibleRoles') role where role = upper(v_role)) then raise exception 'BBL_MISSION_ROLE_NOT_ELIGIBLE' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.players p where p.id = new.player_id and p.game_id = new.session_id)
     or (new.target_player_id is not null and not exists (select 1 from public.players p where p.id = new.target_player_id and p.game_id = new.session_id))
     or (new.target_table_id is not null and not exists (select 1 from public.game_tables t join public.players owner_player on owner_player.id = new.player_id and owner_player.game_id = new.session_id where t.id = new.target_table_id and t.game_id = new.session_id and t.table_number between 1 and 5 and t.id <> owner_player.table_id)) then
    raise exception 'BBL_MISSION_TARGET_GAME_MISMATCH' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_bbl_mission_activation() from public, anon, authenticated;
drop trigger if exists brain_missions_bbl_runtime_guard on public.brain_missions;
create trigger brain_missions_bbl_runtime_guard before insert on public.brain_missions for each row execute function private.validate_bbl_mission_activation();

create or replace function private.execute_approved_regia_proposal_impl(p_session_id uuid, p_proposal_id text)
returns table(ok boolean, proposal_id text, execution_id text, action text, reason text)
language plpgsql security definer set search_path = '' as $$
declare
  v_proposal public.brain_regia_proposals%rowtype;
  v_execution public.brain_proposal_executions%rowtype;
  v_mission jsonb;
  v_mission_id text;
  v_player_id uuid;
  v_target_id uuid;
  v_target_table_id uuid;
  v_type text;
  v_phase text;
  v_db_phase text;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id=auth.uid() and s.active=true) then return query select false,p_proposal_id,null::text,null::text,'UNAUTHORIZED'; return; end if;
  select r.* into v_proposal from public.brain_regia_proposals r where r.session_id=p_session_id and r.proposal_id=p_proposal_id for update;
  if not found then return query select false,p_proposal_id,null::text,null::text,'PROPOSAL_NOT_FOUND'; return; end if;
  select e.* into v_execution from public.brain_proposal_executions e where e.session_id=p_session_id and e.proposal_id=p_proposal_id;
  if found then
    if v_execution.status = 'EXECUTED' then return query select true,p_proposal_id,v_execution.execution_id,v_execution.action,null::text;
    else return query select false,p_proposal_id,v_execution.execution_id,v_execution.action,coalesce(v_execution.failure_reason,'PERSISTENCE_FAILURE'); return; end if;
  end if;
  if v_proposal.status <> 'APPROVED' then return query select false,p_proposal_id,null::text,null::text,case when v_proposal.status='EXECUTED' then 'ALREADY_EXECUTED' else 'PROPOSAL_NOT_APPROVED' end; return; end if;
  if v_proposal.control_mode <> 'SUGGEST' or v_proposal.command_type not in ('OBSERVE','CHECK_PLAYER','CHECK_TABLE','INCREASE_PARTICIPATION','DIVERSIFY_THEORIES','CREATE_TRUST_OPPORTUNITY','REDUCE_DIRECT_PRESSURE') then return query select false,p_proposal_id,null::text,null::text,'UNSUPPORTED_ACTION'; return; end if;
  v_mission := v_proposal.payload->'missionProposal';
  if v_mission is null or jsonb_typeof(v_mission) <> 'object' then return query select false,p_proposal_id,null::text,null::text,'MISSION_MISSING'; return; end if;
  v_mission_id := v_mission->>'missionId'; v_player_id := nullif(v_mission->>'playerId','')::uuid; v_target_id := nullif(v_mission->>'targetPlayerId','')::uuid; v_target_table_id := nullif(v_mission->>'targetTableId','')::uuid; v_type := v_mission->>'type'; v_phase := v_mission->>'phase';
  if v_mission_id is null or v_type is null or v_phase is null or v_player_id is null then return query select false,p_proposal_id,null::text,null::text,'MISSION_INVALID'; return; end if;
  if v_target_id is not null and v_target_table_id is not null then return query select false,p_proposal_id,null::text,null::text,'MISSION_INVALID'; return; end if;
  select g.narrative_phase into v_db_phase from public.games g where g.id=p_session_id;
  if not found then return query select false,p_proposal_id,null::text,null::text,'SESSION_MISMATCH'; return; end if;
  v_db_phase := case upper(v_db_phase) when 'BRIEFING' then 'SOCIAL_WARMUP' when 'DISCOVERY' then 'INVESTIGATION' when 'COMPARISON' then 'INVESTIGATION' when 'PRESSURE' then 'DOUBT' when 'DELIBERATION' then 'FINAL_THEORY' when 'FINAL_VOTE' then 'VOTING' else upper(v_db_phase) end;
  if v_db_phase <> v_phase or not ((v_type='OBSERVE_PLAYER' and v_phase in ('SOCIAL_WARMUP','TRUST','INVESTIGATION','DOUBT')) or (v_type='VERIFY_STATEMENT' and v_phase in ('INVESTIGATION','DOUBT')) or (v_type='GAIN_TRUST' and v_phase in ('TRUST','INVESTIGATION')) or (v_type='SHARE_INFORMATION' and v_phase in ('TRUST','INVESTIGATION','DOUBT','FINAL_THEORY')) or (v_type='WITHHOLD_INFORMATION' and v_phase in ('INVESTIGATION','DOUBT')) or (v_type='QUESTION_PLAYER' and v_phase in ('TRUST','INVESTIGATION','DOUBT')) or (v_type='PROTECT_PLAYER' and v_phase in ('TRUST','DOUBT')) or (v_type='INFLUENCE_PLAYER' and v_phase in ('DOUBT','FINAL_THEORY')) or (v_type='FORM_ALLIANCE' and v_phase in ('TRUST','DOUBT')) or (v_type='CHANGE_THEORY' and v_phase in ('DOUBT','FINAL_THEORY'))) then return query select false,p_proposal_id,null::text,null::text,'PHASE_CHANGED'; return; end if;
  if not exists (select 1 from public.players p where p.id=v_player_id and p.game_id=p_session_id) then return query select false,p_proposal_id,null::text,null::text,'PLAYER_NOT_FOUND'; return; end if;
  if v_target_id is not null and not exists (select 1 from public.players p where p.id=v_target_id and p.game_id=p_session_id) then return query select false,p_proposal_id,null::text,null::text,'TARGET_NOT_FOUND'; return; end if;
  if v_target_table_id is not null and not exists (select 1 from public.game_tables t join public.players owner_player on owner_player.id=v_player_id and owner_player.game_id=p_session_id where t.id=v_target_table_id and t.game_id=p_session_id and t.table_number between 1 and 5 and t.id <> owner_player.table_id) then return query select false,p_proposal_id,null::text,null::text,'TARGET_TABLE_NOT_FOUND'; return; end if;
  insert into public.brain_proposal_executions(execution_id,session_id,proposal_id,action,status) values ('execution:'||p_session_id::text||':'||p_proposal_id,p_session_id,p_proposal_id,'ACTIVATE_MISSION','EXECUTING') returning * into v_execution;
  insert into public.brain_missions(mission_id,session_id,source_proposal_id,player_id,target_player_id,target_table_id,mission_type,phase,status) values (v_mission_id,p_session_id,p_proposal_id,v_player_id,v_target_id,v_target_table_id,v_type,v_phase,'ACTIVE');
  update public.brain_regia_proposals as r set status='EXECUTED',updated_at=now() where r.session_id=p_session_id and r.proposal_id=p_proposal_id;
  update public.brain_proposal_executions as e set status='EXECUTED',finished_at=now() where e.session_id=p_session_id and e.execution_id=v_execution.execution_id;
  return query select true,p_proposal_id,v_execution.execution_id,'ACTIVATE_MISSION',null::text;
exception when others then
  if v_execution.execution_id is not null then update public.brain_proposal_executions as e set status='EXECUTION_FAILED',failure_reason='PERSISTENCE_FAILURE',finished_at=now() where e.session_id=p_session_id and e.execution_id=v_execution.execution_id; update public.brain_regia_proposals as r set status='EXECUTION_FAILED',updated_at=now() where r.session_id=p_session_id and r.proposal_id=p_proposal_id; end if;
  return query select false,p_proposal_id,coalesce(v_execution.execution_id,'execution:'||p_session_id::text||':'||p_proposal_id),'ACTIVATE_MISSION','PERSISTENCE_FAILURE';
end;
$$;
revoke all on function private.execute_approved_regia_proposal_impl(uuid,text) from public, anon, authenticated;
grant execute on function private.execute_approved_regia_proposal_impl(uuid,text) to authenticated;

drop function public.load_staff_mission_outcomes(text);
drop function private.load_staff_mission_outcomes_impl(text);
create function private.load_staff_mission_outcomes_impl(p_game_code text)
returns table(mission_id text, mission_type text, player_id uuid, target_player_id uuid, target_table_id uuid, target_type text, target_display_name text, phase text, status text, acknowledged_at timestamptz, outcome_at timestamptz, outcome_reason text)
language plpgsql security definer set search_path = '' as $$
declare v_game_id uuid;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true) then raise exception 'STAFF_ACCESS_DENIED'; end if;
  select g.id into v_game_id from public.games g where upper(g.code) = upper(btrim(p_game_code));
  if v_game_id is null then raise exception 'GAME_NOT_FOUND'; end if;
  return query
    select m.mission_id,m.mission_type,m.player_id,m.target_player_id,m.target_table_id,
           case when target_player.id is not null then 'PLAYER' when target_table.id is not null then 'TABLE' else null end,
           coalesce(target_player.nickname, 'Tavolo ' || target_table.table_number::text),
           m.phase,m.status,m.acknowledged_at,m.outcome_at,m.outcome_reason
      from public.brain_missions m
      left join public.players target_player on target_player.id = m.target_player_id and target_player.game_id = v_game_id
      left join public.game_tables target_table on target_table.id = m.target_table_id and target_table.game_id = v_game_id
     where m.session_id = v_game_id
     order by m.activated_at,m.mission_id;
end;
$$;
revoke all on function private.load_staff_mission_outcomes_impl(text) from public, anon, authenticated;
grant execute on function private.load_staff_mission_outcomes_impl(text) to authenticated;
create function public.load_staff_mission_outcomes(game_code text)
returns table(mission_id text, mission_type text, player_id uuid, target_player_id uuid, target_table_id uuid, target_type text, target_display_name text, phase text, status text, acknowledged_at timestamptz, outcome_at timestamptz, outcome_reason text)
language sql security invoker as $$ select * from private.load_staff_mission_outcomes_impl($1); $$;
revoke execute on function public.load_staff_mission_outcomes(text) from public, anon, authenticated;
grant execute on function public.load_staff_mission_outcomes(text) to authenticated;
