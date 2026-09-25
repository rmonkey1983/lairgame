-- v0.73: adapt the persisted BBL V2 authority to the existing evidence and
-- mission runtimes. Delivery remains player_evidence_deliveries; missions
-- remain brain_missions and can only be activated through v0.19 proposals.

create table public.bbl_scenario_evidence_release_commands (
  game_id uuid not null references public.games(id) on delete cascade,
  command_id uuid not null,
  narrative_phase text not null,
  delivered_count integer not null check (delivered_count >= 0),
  created_at timestamptz not null default now(),
  primary key (game_id, command_id)
);
alter table public.bbl_scenario_evidence_release_commands enable row level security;
revoke all on table public.bbl_scenario_evidence_release_commands from public, anon, authenticated;

create or replace function private.release_bbl_scenario_evidence_impl(
  p_game_code text,
  p_command_id uuid
) returns table(game_id uuid, game_code text, narrative_phase text, delivered_count integer, command_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_existing public.bbl_scenario_evidence_release_commands%rowtype;
  v_package public.authoritative_game_packages%rowtype;
  v_release jsonb;
  v_phase text;
  v_rank integer;
  v_count integer := 0;
  v_entry jsonb;
  v_eligibility jsonb;
  v_player public.players%rowtype;
  v_evidence_id text;
  v_table_number integer;
  v_sequence bigint;
  v_delivered_at timestamptz;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true) then
    raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001';
  end if;
  if p_command_id is null or nullif(btrim(coalesce(p_game_code, '')), '') is null then
    raise exception 'INVALID_COMMAND' using errcode = 'P0001';
  end if;

  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(p_game_code)) for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_game.lifecycle <> 'live' then raise exception 'GAME_NOT_LIVE' using errcode = 'P0001'; end if;
  v_phase := lower(v_game.narrative_phase);
  v_rank := case v_phase when 'discovery' then 1 when 'comparison' then 2 when 'pressure' then 3 when 'deliberation' then 4 else 0 end;
  if v_rank = 0 then raise exception 'EVIDENCE_NOT_RELEASED_IN_PHASE' using errcode = 'P0001'; end if;

  select c.* into v_existing from public.bbl_scenario_evidence_release_commands c where c.game_id = v_game.id and c.command_id = p_command_id;
  if found then
    return query select v_game.id, v_game.code, v_existing.narrative_phase, v_existing.delivered_count, v_existing.command_id;
    return;
  end if;

  perform private.assert_bbl_scenario_v2_ready(v_game.id);
  select p.* into v_package from public.authoritative_game_packages p where p.game_id = v_game.id;
  v_release := v_package.package_snapshot->'sourcePayload'->'scenarioReleasePlan';
  for v_entry in select value from jsonb_array_elements(v_package.evidence_catalog->'entries') loop
    if (case v_entry->>'releasePhase' when 'DISCOVERY' then 1 when 'COMPARISON' then 2 when 'PRESSURE' then 3 when 'DELIBERATION' then 4 else 99 end) > v_rank then continue; end if;
    if not exists (select 1 from jsonb_array_elements(v_release->'cumulativeExposure') exposure, jsonb_array_elements_text(exposure->'exposedUnitIds') unit_id where exposure->>'throughPhase' = upper(v_phase) and unit_id = v_entry->'sourceLineage'->>'sourceInformationUnitId') then continue; end if;
    v_evidence_id := v_entry->>'semanticEvidenceId';
    for v_eligibility in select value from jsonb_array_elements(v_entry->'distributionEligibility') loop
      if v_eligibility->>'audienceType' <> 'TABLE' or (v_eligibility->>'audienceRef') !~ '^SCENARIO_TABLE_[1-5]$' then continue; end if;
      v_table_number := substring(v_eligibility->>'audienceRef' from 16)::integer;
      for v_player in select p.* from public.players p join public.game_tables t on t.id = p.table_id where p.game_id = v_game.id and t.game_id = v_game.id and t.table_number = v_table_number loop
        if exists (select 1 from public.player_evidence_deliveries d where d.game_id = v_game.id and d.player_id = v_player.id and d.evidence_id = v_evidence_id) then continue; end if;
        v_sequence := coalesce((select max(d.delivered_sequence) from public.player_evidence_deliveries d where d.game_id = v_game.id and d.player_id = v_player.id), 0) + 1;
        v_delivered_at := now();
        insert into public.player_evidence_deliveries(game_id, player_id, evidence_id, projection_fingerprint, delivered_sequence, delivered_at, fingerprint)
        values (v_game.id, v_player.id, v_evidence_id, 'bbl-v2:' || v_package.evidence_catalog_fingerprint || ':' || v_phase, v_sequence, v_delivered_at, 'bbl-player-evidence-delivery:' || md5(format('%s|%s|%s|%s', v_game.id, v_player.id, v_evidence_id, v_sequence)));
        v_count := v_count + 1;
      end loop;
    end loop;
  end loop;
  insert into public.bbl_scenario_evidence_release_commands(game_id, command_id, narrative_phase, delivered_count)
  values (v_game.id, p_command_id, v_phase, v_count);
  return query select v_game.id, v_game.code, v_phase, v_count, p_command_id;
end;
$$;
revoke all on function private.release_bbl_scenario_evidence_impl(text, uuid) from public, anon, authenticated;
grant execute on function private.release_bbl_scenario_evidence_impl(text, uuid) to authenticated;

create or replace function public.release_bbl_scenario_evidence(game_code text, command_id uuid)
returns table(game_id uuid, game_code text, narrative_phase text, delivered_count integer, command_id uuid)
language sql security invoker as $$ select * from private.release_bbl_scenario_evidence_impl($1, $2); $$;
revoke all on function public.release_bbl_scenario_evidence(text, uuid) from public, anon, authenticated;
grant execute on function public.release_bbl_scenario_evidence(text, uuid) to authenticated;

-- The existing proposal executor remains the only Mission activation command.
-- This trigger closes the BBL-specific freeform gap at the runtime boundary.
create or replace function private.validate_bbl_mission_activation()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_package public.authoritative_game_packages%rowtype;
  v_proposal public.brain_regia_proposals%rowtype;
  v_entry jsonb;
  v_role text;
  v_expected_phase text;
begin
  select p.* into v_package from public.authoritative_game_packages p where p.game_id = new.session_id and p.source_kind = 'BBL_SCENARIO';
  if not found then return new; end if;
  select r.* into v_proposal from public.brain_regia_proposals r where r.session_id = new.session_id and r.proposal_id = new.source_proposal_id;
  v_entry := (select value from jsonb_array_elements(v_package.mission_blueprint_snapshot->'entries') value where value->>'semanticMissionId' = new.mission_id limit 1);
  if v_entry is null then raise exception 'BBL_MISSION_NOT_CANONICAL' using errcode = 'P0001'; end if;
  v_expected_phase := case v_entry->>'allowedPhase' when 'DISCOVERY' then 'INVESTIGATION' when 'COMPARISON' then 'INVESTIGATION' when 'PRESSURE' then 'DOUBT' when 'DELIBERATION' then 'FINAL_THEORY' else '' end;
  if new.mission_type <> v_entry->>'missionType' or new.phase <> v_expected_phase then raise exception 'BBL_MISSION_BLUEPRINT_MISMATCH' using errcode = 'P0001'; end if;
  if new.target_player_id is null and v_entry->>'targetType' = 'PLAYER' then raise exception 'BBL_MISSION_TARGET_REQUIRED' using errcode = 'P0001'; end if;
  if new.target_player_id is not null and v_entry->>'targetType' <> 'PLAYER' then raise exception 'BBL_MISSION_TARGET_INVALID' using errcode = 'P0001'; end if;
  select r.role into v_role from public.game_role_assignments r where r.game_id = new.session_id and r.player_id = new.player_id;
  if v_role is null or not exists (select 1 from jsonb_array_elements_text(v_entry->'eligibleRoles') role where role = upper(v_role)) then raise exception 'BBL_MISSION_ROLE_NOT_ELIGIBLE' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.players p where p.id = new.player_id and p.game_id = new.session_id)
     or (new.target_player_id is not null and not exists (select 1 from public.players p where p.id = new.target_player_id and p.game_id = new.session_id)) then raise exception 'BBL_MISSION_PLAYER_NOT_IN_GAME' using errcode = 'P0001'; end if;
  return new;
end;
$$;
revoke all on function private.validate_bbl_mission_activation() from public, anon, authenticated;
drop trigger if exists brain_missions_bbl_runtime_guard on public.brain_missions;
create trigger brain_missions_bbl_runtime_guard before insert on public.brain_missions for each row execute function private.validate_bbl_mission_activation();
