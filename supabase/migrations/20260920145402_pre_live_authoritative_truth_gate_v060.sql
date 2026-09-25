-- v0.60: a Game cannot enter LIVE without persisted authoritative truth.
-- This gate validates existing authority only; it never creates or repairs it.

create or replace function private.assert_game_authority_ready(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games%rowtype;
  v_truth public.game_scenario_truth%rowtype;
  v_package public.authoritative_game_packages%rowtype;
  v_snapshot jsonb;
begin
  select g.* into v_game from public.games g where g.id = p_game_id;
  if not found then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;

  select t.* into v_truth from public.game_scenario_truth t where t.game_id = p_game_id;
  if not found or v_truth.status <> 'LOCKED' then
    raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001';
  end if;
  v_snapshot := v_truth.truth_snapshot;

  if v_truth.game_id <> p_game_id
    or v_truth.schema_version <> 'game-scenario-truth-v1'
    or v_truth.source_type <> 'PERSONALIZED_PACKAGE'
    or v_truth.source_scenario_version_id is distinct from v_game.scenario_version_id
    or nullif(btrim(coalesce(v_truth.truth_fingerprint, '')), '') is null
    or v_snapshot->>'gameId' <> p_game_id::text
    or v_snapshot->>'schemaVersion' <> 'game-scenario-truth-v1'
    or v_snapshot->>'sourceType' <> 'PERSONALIZED_PACKAGE'
    or v_snapshot->>'status' <> 'LOCKED'
    or v_snapshot->>'truthFingerprint' <> v_truth.truth_fingerprint
    or nullif(btrim(coalesce(v_truth.source_package_fingerprint, '')), '') is null
    or nullif(btrim(coalesce(v_truth.liar_player_id::text, '')), '') is null
    or nullif(btrim(coalesce(v_truth.decisive_dimension, '')), '') is null
    or v_snapshot->>'packageFingerprint' <> v_truth.source_package_fingerprint
    or nullif(btrim(coalesce(v_snapshot->>'controlledLieRef', '')), '') is null
    or nullif(btrim(coalesce(v_snapshot->>'decisiveDimension', '')), '') is null
    or nullif(btrim(coalesce(v_snapshot->>'investigationPairRef', '')), '') is null
    or nullif(btrim(coalesce(v_snapshot->>'fragmentGraphRef', '')), '') is null
    or nullif(btrim(coalesce(v_snapshot->>'resilientEvidencePlanRef', '')), '') is null
    or nullif(btrim(coalesce(v_snapshot->>'tableDistributionRef', '')), '') is null
    or nullif(btrim(coalesce(v_snapshot->>'releasePlanRef', '')), '') is null
    or jsonb_typeof(v_snapshot->'controlledLie') <> 'object'
    or jsonb_typeof(v_snapshot->'facts') <> 'array'
    or jsonb_typeof(v_snapshot->'lies') <> 'array'
  then
    raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.players p where p.id = v_truth.liar_player_id and p.game_id = p_game_id) then
    raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001';
  end if;

  select p.* into v_package
    from public.authoritative_game_packages p
   where p.game_id = p_game_id
     and p.package_fingerprint = v_truth.source_package_fingerprint;
  if not found or v_package.status <> 'READY_FOR_PUBLICATION'
    or v_package.decisive_dimension <> v_snapshot->>'decisiveDimension'
    or v_package.selected_candidate_ref <> v_snapshot->>'controlledLieRef'
    or v_package.investigation_pair_ref <> v_snapshot->>'investigationPairRef'
    or v_package.fragment_graph_ref <> v_snapshot->>'fragmentGraphRef'
    or v_package.resilient_evidence_plan_ref <> v_snapshot->>'resilientEvidencePlanRef'
    or v_package.table_distribution_ref <> v_snapshot->>'tableDistributionRef'
    or v_package.release_plan_ref <> v_snapshot->>'releasePlanRef'
    or nullif(btrim(coalesce(v_package.evidence_catalog_fingerprint, '')), '') is null
    or jsonb_typeof(v_package.evidence_catalog) <> 'object'
    or v_package.evidence_catalog->>'gameId' <> p_game_id::text
    or v_package.evidence_catalog->>'catalogFingerprint' <> v_package.evidence_catalog_fingerprint
    or jsonb_typeof(v_package.evidence_catalog->'entries') <> 'array'
    or jsonb_array_length(v_package.evidence_catalog->'entries') = 0
  then
    raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function private.get_game_authority_status_impl(p_game_code text)
returns table (game_id uuid, game_code text, ready boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games%rowtype;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is true then
    raise exception 'STAFF_AUTH_REQUIRED' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.staff_members s
    where s.auth_user_id = auth.uid() and s.active = true
  ) then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;

  select g.* into v_game
    from public.games g
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;

  begin
    perform private.assert_game_authority_ready(v_game.id);
  exception when others then
    if sqlerrm = 'SCENARIO_NOT_READY' then
      return query select v_game.id, v_game.code, false;
      return;
    end if;
    raise;
  end;
  return query select v_game.id, v_game.code, true;
end;
$$;

revoke all on function private.get_game_authority_status_impl(text) from public, anon;
grant execute on function private.get_game_authority_status_impl(text) to authenticated;

create or replace function public.get_game_authority_status(p_game_code text)
returns table (game_id uuid, game_code text, ready boolean)
language sql
security invoker
as $$ select * from private.get_game_authority_status_impl($1); $$;

revoke all on function public.get_game_authority_status(text) from public, anon;
grant execute on function public.get_game_authority_status(text) to authenticated;

revoke all on function private.assert_game_authority_ready(uuid) from public, anon, authenticated;

alter function private.transition_game_lifecycle_impl(text, text, text, uuid)
  rename to transition_game_lifecycle_unchecked_impl;

create or replace function private.transition_game_lifecycle_impl(
  p_game_code text,
  p_expected_lifecycle text,
  p_target_lifecycle text,
  p_command_id uuid
)
returns table (
  game_id uuid,
  game_code text,
  previous_lifecycle text,
  lifecycle text,
  command_id uuid,
  changed_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game_id uuid;
  v_expected text := lower(btrim(coalesce(p_expected_lifecycle, '')));
  v_target text := lower(btrim(coalesce(p_target_lifecycle, '')));
begin
  if v_expected = 'checkin_open' and v_target = 'live' then
    select g.id into v_game_id
      from public.games g
     where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
    if found then perform private.assert_game_authority_ready(v_game_id); end if;
  end if;
  return query select * from private.transition_game_lifecycle_unchecked_impl(p_game_code, p_expected_lifecycle, p_target_lifecycle, p_command_id);
end;
$$;

revoke all on function private.transition_game_lifecycle_unchecked_impl(text, text, text, uuid) from public, anon, authenticated;
revoke all on function private.transition_game_lifecycle_impl(text, text, text, uuid) from public, anon;
grant execute on function private.transition_game_lifecycle_impl(text, text, text, uuid) to authenticated;
