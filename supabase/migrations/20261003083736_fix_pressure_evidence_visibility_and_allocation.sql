-- Allocate each table's released evidence to individual players.
-- Table audience remains authoritative for the pool; delivery is player-level.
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
  v_player public.players%rowtype;
  v_evidence_id text;
  v_player_count integer;
  v_table_evidence_index integer;
  v_player_position integer;
  v_sequence bigint;
  v_delivered_at timestamptz;
  v_legacy_discovery_e2 boolean;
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

  -- The table still owns the eligible pool. The stable seat order chooses the
  -- recipient, and the modulo keeps the allocation deterministic when pool
  -- and roster sizes differ.
  for v_table_number in 1..5 loop
    select count(*)::integer into v_player_count
    from public.players p
    join public.game_tables t on t.id = p.table_id
    where p.game_id = v_game.id and t.game_id = v_game.id and t.table_number = v_table_number;
    if v_player_count = 0 then continue; end if;
    v_table_evidence_index := 0;

    for v_entry in select value from jsonb_array_elements(v_package.evidence_catalog->'entries') loop
      if not exists (
        select 1 from jsonb_array_elements(v_entry->'distributionEligibility') eligibility
        where eligibility->>'audienceType' = 'TABLE'
          and eligibility->>'audienceRef' = 'SCENARIO_TABLE_' || v_table_number::text
      ) then continue; end if;

      -- Count the entire authoritative table pool so positions never shift by phase.
      v_table_evidence_index := v_table_evidence_index + 1;
      v_legacy_discovery_e2 := v_package.package_snapshot->'sourcePayload'->>'scenarioTemplateId' = 'S02'
        and v_entry->'sourceLineage'->>'sourceInformationUnitId' = 's02-a-luca-absence'
        and v_entry->>'releasePhase' = 'COMPARISON'
        and v_phase = 'discovery';
      if not v_legacy_discovery_e2 and (case v_entry->>'releasePhase' when 'DISCOVERY' then 1 when 'COMPARISON' then 2 when 'PRESSURE' then 3 when 'DELIBERATION' then 4 else 99 end) > v_rank then continue; end if;
      if not v_legacy_discovery_e2 and not exists (select 1 from jsonb_array_elements(v_release->'cumulativeExposure') exposure, jsonb_array_elements_text(exposure->'exposedUnitIds') unit_id where exposure->>'throughPhase' = upper(v_phase) and unit_id = v_entry->'sourceLineage'->>'sourceInformationUnitId') then continue; end if;

      v_player_position := ((v_table_evidence_index - 1) % v_player_count) + 1;
      select p.* into v_player
      from public.players p
      where p.id = (
        select ranked.id
        from (
          select p.id, row_number() over (order by p.seat_number nulls last, p.id) as position
          from public.players p
          join public.game_tables t on t.id = p.table_id
          where p.game_id = v_game.id and t.game_id = v_game.id and t.table_number = v_table_number
        ) ranked
        where ranked.position = v_player_position
      );

      v_evidence_id := v_entry->>'semanticEvidenceId';
      if exists (select 1 from public.player_evidence_deliveries d join public.players recipient on recipient.id = d.player_id join public.game_tables audience on audience.id = recipient.table_id where d.game_id = v_game.id and d.evidence_id = v_evidence_id and audience.game_id = v_game.id and audience.table_number = v_table_number) then continue; end if;
      v_sequence := coalesce((select max(d.delivered_sequence) from public.player_evidence_deliveries d where d.game_id = v_game.id and d.player_id = v_player.id), 0) + 1;
      v_delivered_at := now();
      insert into public.player_evidence_deliveries(game_id, player_id, evidence_id, projection_fingerprint, delivered_sequence, delivered_at, fingerprint)
      values (v_game.id, v_player.id, v_evidence_id, 'bbl-v2:' || v_package.evidence_catalog_fingerprint || ':' || v_phase, v_sequence, v_delivered_at, 'bbl-player-evidence-delivery:' || md5(format('%s|%s|%s|%s', v_game.id, v_player.id, v_evidence_id, v_sequence)));
      v_count := v_count + 1;
    end loop;
  end loop;

  insert into public.bbl_scenario_evidence_release_commands(game_id, command_id, narrative_phase, delivered_count)
  values (v_game.id, p_command_id, v_phase, v_count);
  return query select v_game.id, v_game.code, v_phase, v_count, p_command_id;
end;
$$;
revoke all on function private.release_bbl_scenario_evidence_impl(text, uuid) from public, anon, authenticated;
grant execute on function private.release_bbl_scenario_evidence_impl(text, uuid) to authenticated;

-- Additive Player-safe presentation projection. The existing resolver remains
-- unchanged and authorizes ownership/delivery before presentation is resolved.
create or replace function private.resolve_my_player_safe_evidence_content_v2_impl(p_game_id uuid, p_evidence_id text)
returns table(game_id uuid, player_id uuid, evidence_id text, text text, content_version text, fingerprint text, presentation_kind text)
language plpgsql security definer set search_path = '' as $$
declare v_kind text := 'INFORMATION'; v_unit text;
begin
  -- Authorize before reading private catalog lineage. Never expose that lineage.
  perform 1 from private.resolve_my_player_safe_evidence_content_impl(p_game_id, p_evidence_id);
  select e->'sourceLineage'->>'sourceInformationUnitId' into v_unit
  from public.authoritative_game_packages p, jsonb_array_elements(p.evidence_catalog->'entries') e
  where p.game_id = p_game_id and e->>'semanticEvidenceId' = p_evidence_id
    and p.package_snapshot->'sourcePayload'->>'scenarioTemplateId' = 'S02';
  v_kind := case v_unit
    when 's02-b-prior-knowledge' then 'DOUBT'
    when 's02-b-reseal' then 'DOUBT'
    when 's02-a-access-distinction' then 'PROMPT'
    else 'INFORMATION' end;
  return query select c.game_id,c.player_id,c.evidence_id,c.text,c.content_version,c.fingerprint,v_kind
  from private.resolve_my_player_safe_evidence_content_impl(p_game_id,p_evidence_id) c;
end; $$;
revoke all on function private.resolve_my_player_safe_evidence_content_v2_impl(uuid,text) from public,anon,authenticated;
grant execute on function private.resolve_my_player_safe_evidence_content_v2_impl(uuid,text) to authenticated;
create or replace function public.resolve_my_player_safe_evidence_content_v2(game_id uuid,evidence_id text)
returns table(game_id uuid, player_id uuid, evidence_id text, text text, content_version text, fingerprint text, presentation_kind text)
language sql security invoker set search_path = '' as $$
  select * from private.resolve_my_player_safe_evidence_content_v2_impl($1,$2);
$$;
revoke all on function public.resolve_my_player_safe_evidence_content_v2(uuid,text) from public,anon,authenticated;
grant execute on function public.resolve_my_player_safe_evidence_content_v2(uuid,text) to authenticated;
