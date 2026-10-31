-- Persist failed Brain execution audit after a subtransaction rollback.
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
  v_execution_id text := 'execution:'||p_session_id::text||':'||p_proposal_id;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id=auth.uid() and s.active=true) then return query select false,p_proposal_id,null::text,null::text,'UNAUTHORIZED'; return; end if;
  select r.* into v_proposal from public.brain_regia_proposals r where r.session_id=p_session_id and r.proposal_id=p_proposal_id for update;
  if not found then return query select false,p_proposal_id,null::text,null::text,'PROPOSAL_NOT_FOUND'; return; end if;
  select e.* into v_execution from public.brain_proposal_executions e where e.session_id=p_session_id and e.proposal_id=p_proposal_id;
  if found then
    if v_execution.status = 'EXECUTED' then return query select true,p_proposal_id,v_execution.execution_id,v_execution.action,null::text; return;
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
  insert into public.brain_proposal_executions(execution_id,session_id,proposal_id,action,status) values (v_execution_id,p_session_id,p_proposal_id,'ACTIVATE_MISSION','EXECUTING') returning * into v_execution;
  insert into public.brain_missions(mission_id,session_id,source_proposal_id,player_id,target_player_id,target_table_id,mission_type,phase,status) values (v_mission_id,p_session_id,p_proposal_id,v_player_id,v_target_id,v_target_table_id,v_type,v_phase,'ACTIVE');
  update public.brain_regia_proposals as r set status='EXECUTED',updated_at=now() where r.session_id=p_session_id and r.proposal_id=p_proposal_id;
  update public.brain_proposal_executions as e set status='EXECUTED',finished_at=now() where e.session_id=p_session_id and e.execution_id=v_execution.execution_id;
  return query select true,p_proposal_id,v_execution.execution_id,'ACTIVATE_MISSION',null::text;
exception when others then
  if v_execution_id is not null then
    insert into public.brain_proposal_executions(execution_id,session_id,proposal_id,action,status,failure_reason,finished_at)
    values (v_execution_id,p_session_id,p_proposal_id,'ACTIVATE_MISSION','EXECUTION_FAILED','PERSISTENCE_FAILURE',now())
    on conflict on constraint brain_proposal_executions_session_id_proposal_id_key do update set status=excluded.status,failure_reason=excluded.failure_reason,finished_at=excluded.finished_at;
    update public.brain_regia_proposals as r set status='EXECUTION_FAILED',updated_at=now() where r.session_id=p_session_id and r.proposal_id=p_proposal_id;
  end if;
  return query select false,p_proposal_id,v_execution_id,'ACTIVATE_MISSION','PERSISTENCE_FAILURE';
end;
$$;
revoke all on function private.execute_approved_regia_proposal_impl(uuid,text) from public,anon,authenticated;
grant execute on function private.execute_approved_regia_proposal_impl(uuid,text) to authenticated;
