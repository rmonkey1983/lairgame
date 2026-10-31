-- Keep reusable BBL package/catalog authority immutable while rebuilding only
-- run-bound player references after a reset.
create or replace function private.sync_bbl_truth_to_current_roles(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_truth public.game_scenario_truth%rowtype;
  v_liar uuid;
  v_bindings jsonb;
begin
  select t.* into v_truth
    from public.game_scenario_truth t
   where t.game_id = p_game_id
     and t.schema_version = 'game-scenario-truth-v2'
     and t.source_type = 'BBL_SCENARIO';
  if not found or jsonb_typeof(v_truth.truth_snapshot->'roleBindings') <> 'array' then return; end if;

  select r.player_id into v_liar
    from public.game_role_assignments r
   where r.game_id = p_game_id and r.role = 'liar';
  if v_liar is null then return; end if;

  select jsonb_agg(
    case
      when exists (
        select 1 from public.game_role_assignments r
         where r.game_id = p_game_id and upper(r.role) = upper(item.value->>'role')
      ) then jsonb_set(
        item.value,
        '{playerId}',
        to_jsonb((select r.player_id from public.game_role_assignments r where r.game_id = p_game_id and upper(r.role) = upper(item.value->>'role') order by r.player_id limit 1)),
        true
      )
      else item.value
    end order by item.ordinality
  ) into v_bindings
    from jsonb_array_elements(v_truth.truth_snapshot->'roleBindings') with ordinality item(value, ordinality);

  perform pg_catalog.set_config('app.allow_session_reset', 'on', true);
  update public.game_scenario_truth
     set liar_player_id = v_liar,
         truth_snapshot = jsonb_set(
           jsonb_set(v_truth.truth_snapshot, '{roleBindings}', coalesce(v_bindings, '[]'::jsonb), true),
           '{payload,reconstruction,who,playerId}',
           to_jsonb(v_liar),
           true
         )
   where id = v_truth.id;
end;
$$;

revoke all on function private.sync_bbl_truth_to_current_roles(uuid) from public, anon, authenticated;
grant execute on function private.sync_bbl_truth_to_current_roles(uuid) to authenticated;

create or replace function private.rebind_game_scenario_truth_to_roles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.sync_bbl_truth_to_current_roles(new.game_id);
  return new;
end;
$$;

revoke all on function private.rebind_game_scenario_truth_to_roles() from public, anon, authenticated;
grant execute on function private.rebind_game_scenario_truth_to_roles() to authenticated;

drop trigger if exists game_scenario_truth_rebind_after_role_assignment on public.game_role_assignments;
create trigger game_scenario_truth_rebind_after_role_assignment
after insert on public.game_role_assignments
for each row execute function private.rebind_game_scenario_truth_to_roles();

-- BBL V2 package roleBindings are canonical template data and retain the
-- original run's player IDs. Readiness compares their role contract, while
-- requiring the truth snapshot and current role assignments to agree on the
-- run-bound IDs.
create or replace function private.assert_bbl_scenario_v2_ready(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games%rowtype;
  v_package public.authoritative_game_packages%rowtype;
  v_truth public.game_scenario_truth%rowtype;
  v_pkg jsonb;
  v_truth_snapshot jsonb;
  v_catalog jsonb;
  v_missions jsonb;
  v_distribution jsonb;
  v_release jsonb;
  v_runtime jsonb;
  v_expected_catalog_count integer;
  v_expected_audience_count integer;
begin
  select g.* into v_game from public.games g where g.id = p_game_id;
  if not found then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;

  select p.* into v_package from public.authoritative_game_packages p where p.game_id = p_game_id;
  if not found or v_package.contract_version <> 'authoritative-game-package-v2' or v_package.source_kind <> 'BBL_SCENARIO' or v_package.status <> 'READY_FOR_PUBLICATION' or v_package.scenario_version_id is distinct from v_game.scenario_version_id or nullif(btrim(coalesce(v_package.package_fingerprint, '')), '') is null or jsonb_typeof(v_package.package_snapshot) <> 'object' or jsonb_typeof(v_package.evidence_catalog) <> 'object' or jsonb_typeof(v_package.mission_blueprint_snapshot) <> 'object' then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;

  v_pkg := v_package.package_snapshot;
  v_catalog := v_package.evidence_catalog;
  v_missions := v_package.mission_blueprint_snapshot;
  v_runtime := v_pkg->'investigationRuntimePlan';
  v_distribution := v_pkg->'sourcePayload'->'scenarioDistributionPlan';
  v_release := v_pkg->'sourcePayload'->'scenarioReleasePlan';
  v_expected_catalog_count := case when v_pkg->'sourceLineage'->>'sourceId' = 'S02' then 8 else 10 end;
  v_expected_audience_count := case when v_pkg->'sourceLineage'->>'sourceId' = 'S02' then 2 else 5 end;

  if v_pkg->>'contractVersion' <> 'authoritative-game-package-v2' or v_pkg->>'gameId' <> p_game_id::text or v_pkg->>'sourceKind' <> 'BBL_SCENARIO' or v_pkg->>'status' <> 'READY_FOR_PUBLICATION' or v_pkg->>'fingerprint' <> v_package.package_fingerprint or v_pkg->'sourceLineage'->>'sourceKind' <> 'BBL_SCENARIO' or nullif(btrim(coalesce(v_pkg->'sourceLineage'->>'sourceId', '')), '') is null or (v_pkg->'sourceLineage'->>'sourceVersion')::integer <= 0 or nullif(btrim(coalesce(v_pkg->'sourceLineage'->>'sourceFingerprint', '')), '') is null or jsonb_typeof(v_pkg->'roleBindings') <> 'array' or jsonb_array_length(v_pkg->'roleBindings') < 4 or (select count(*) from jsonb_array_elements(v_pkg->'roleBindings') item where item->>'role' = 'LIAR') <> 1 or (select count(*) from jsonb_array_elements(v_pkg->'roleBindings') item where item->>'role' = 'ACCOMPLICE') <> 1 or (select count(*) from jsonb_array_elements(v_pkg->'roleBindings') item where item->>'role' = 'SCAPEGOAT') <> 1 or (select count(*) from jsonb_array_elements(v_pkg->'roleBindings') item where item->>'role' = 'INVESTIGATOR') < 1 or jsonb_typeof(v_pkg->'sourcePayload') <> 'object' or v_pkg->'sourcePayload'->>'sourceKind' <> 'BBL_SCENARIO' or nullif(btrim(coalesce(v_pkg->'sourcePayload'->>'scenarioCandidateFingerprint', '')), '') is null or jsonb_array_length(v_pkg->'sourcePayload'->'scenarioFacts') <> 10 or v_pkg->'sourcePayload'->'scenarioAuthorityCandidateRef'->>'gameId' <> p_game_id::text or v_pkg->'sourcePayload'->'scenarioAuthorityCandidateRef'->>'sourceKind' <> 'BBL_SCENARIO' or v_pkg->'sourcePayload'->'scenarioAuthorityCandidateRef'->>'candidateFingerprint' <> v_pkg->'sourceLineage'->>'sourceFingerprint' then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;

  if v_runtime->>'gameId' <> p_game_id::text or v_runtime->>'sourceKind' <> 'BBL_SCENARIO' or v_runtime->>'sourceFingerprint' <> v_pkg->'sourcePayload'->>'scenarioInvestigationGraphRef' or v_runtime->>'distributionPlanRef' <> v_package.table_distribution_ref or v_runtime->>'releasePlanRef' <> v_package.release_plan_ref or jsonb_typeof(v_runtime->'informationUnits') <> 'array' or jsonb_typeof(v_runtime->'decisivePaths') <> 'array' or v_pkg->'sourcePayload'->>'scenarioInvestigationGraphRef' <> v_package.fragment_graph_ref then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;

  if v_catalog->>'contractVersion' <> 'canonical-player-evidence-catalog-v2' or v_catalog->>'gameId' <> p_game_id::text or v_catalog->>'sourceKind' <> 'BBL_SCENARIO' or v_catalog->>'catalogFingerprint' <> v_package.evidence_catalog_fingerprint or jsonb_array_length(v_catalog->'entries') <> v_expected_catalog_count or (select count(distinct value->>'semanticEvidenceId') from jsonb_array_elements(v_catalog->'entries')) <> v_expected_catalog_count or v_pkg->'playerSafeCatalog'->>'catalogFingerprint' <> v_catalog->>'catalogFingerprint' or (select count(distinct audience->>'audienceRef') from jsonb_array_elements(v_catalog->'entries') entry, jsonb_array_elements(entry->'distributionEligibility') audience) <> v_expected_audience_count then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;

  if v_missions->>'gameId' <> p_game_id::text or nullif(btrim(coalesce(v_missions->>'fingerprint', '')), '') is null or jsonb_array_length(v_missions->'entries') <> 15 or (select count(distinct value->>'semanticMissionId') from jsonb_array_elements(v_missions->'entries')) <> 15 or v_pkg->'sourcePayload'->'scenarioMissionBlueprintRef'->>'blueprintFingerprint' <> v_missions->>'fingerprint' then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;

  if v_distribution->>'gameId' <> p_game_id::text or jsonb_array_length(v_distribution->'assignments') = 0 or not exists (select 1 from jsonb_array_elements(v_distribution->'assignments') value where value->'audience'->>'audienceRef' = 'SCENARIO_PATH_A') or not exists (select 1 from jsonb_array_elements(v_distribution->'assignments') value where value->'audience'->>'audienceRef' = 'SCENARIO_PATH_B') or not exists (select 1 from jsonb_array_elements(v_distribution->'scapegoatAmbiguityFactRefs') value where value->>'factId' = 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION') or not exists (select 1 from jsonb_array_elements(v_distribution->'scapegoatAmbiguityFactRefs') value where value->>'factId' = 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET') or not exists (select 1 from jsonb_array_elements(v_distribution->'scapegoatAmbiguityFactRefs') value where value->>'factId' = 'F10_ACCESS_IS_DISTINGUISHABLE') then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;

  if v_release->>'gameId' <> p_game_id::text or v_release->>'graphFingerprint' <> v_pkg->'sourcePayload'->>'scenarioInvestigationGraphRef' or v_release->>'distributionPlanFingerprint' <> v_package.table_distribution_ref or v_release->>'earliestCompleteReconstructionPhase' <> 'DELIBERATION' or coalesce((v_release->>'completeReconstructionBeforeDeliberation')::boolean, true) is true or jsonb_typeof(v_release->'cumulativeExposure') <> 'array' then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;

  select t.* into v_truth from public.game_scenario_truth t where t.game_id = p_game_id;
  if not found or v_truth.schema_version <> 'game-scenario-truth-v2' or v_truth.source_type <> 'BBL_SCENARIO' or v_truth.status <> 'LOCKED' then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;
  v_truth_snapshot := v_truth.truth_snapshot;
  if v_truth.game_id <> p_game_id or v_truth.source_scenario_version_id is distinct from v_game.scenario_version_id or v_truth.source_package_fingerprint <> v_package.package_fingerprint or nullif(btrim(coalesce(v_truth.truth_fingerprint, '')), '') is null or v_truth_snapshot->>'contractVersion' <> 'game-scenario-truth-v2' or v_truth_snapshot->>'gameId' <> p_game_id::text or v_truth_snapshot->>'sourceKind' <> 'BBL_SCENARIO' or v_truth_snapshot->>'status' <> 'LOCKED' or v_truth_snapshot->>'truthFingerprint' <> v_truth.truth_fingerprint or v_truth_snapshot->'sourceLineage' <> v_pkg->'sourceLineage' or v_truth_snapshot->'payload'->>'scenarioCandidateFingerprint' <> v_pkg->'sourcePayload'->>'scenarioCandidateFingerprint' or v_truth_snapshot->'payload'->>'investigationRuntimePlanRef' <> v_runtime->>'fingerprint' or jsonb_array_length(v_truth_snapshot->'payload'->'facts') <> 10 or jsonb_typeof(v_truth_snapshot->'payload'->'reconstruction') <> 'object' then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;

  if (select jsonb_agg(item - 'playerId' order by item->>'role') from jsonb_array_elements(v_truth_snapshot->'roleBindings') item) is distinct from (select jsonb_agg(item - 'playerId' order by item->>'role') from jsonb_array_elements(v_pkg->'roleBindings') item) then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;
  if exists (select 1 from public.game_role_assignments r where r.game_id = p_game_id) then
    if not exists (select 1 from public.game_role_assignments r where r.game_id = p_game_id and r.role = 'liar' and v_truth.liar_player_id = r.player_id and v_truth_snapshot->'roleBindings' @> jsonb_build_array(jsonb_build_object('role', 'LIAR', 'playerId', r.player_id::text))) then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.players p where p.id = v_truth.liar_player_id and p.game_id = p_game_id) then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;
  end if;
end;
$$;

revoke all on function private.assert_bbl_scenario_v2_ready(uuid) from public, anon, authenticated;
grant execute on function private.assert_bbl_scenario_v2_ready(uuid) to authenticated;

-- The Admin readiness projection must use the same source-specific authority
-- predicate as the release command.
create or replace function private.get_game_authority_status_impl(p_game_code text)
returns table (game_id uuid, game_code text, ready boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games%rowtype;
  v_is_bbl boolean;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is true then raise exception 'STAFF_AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true) then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  select exists (select 1 from public.authoritative_game_packages p where p.game_id = v_game.id and p.source_kind = 'BBL_SCENARIO') into v_is_bbl;
  begin
    if v_is_bbl then perform private.assert_bbl_scenario_v2_ready(v_game.id); else perform private.assert_game_authority_ready(v_game.id); end if;
  exception when others then
    if sqlerrm = 'SCENARIO_NOT_READY' then return query select v_game.id, v_game.code, false; return; end if;
    raise;
  end;
  return query select v_game.id, v_game.code, true;
end;
$$;

revoke all on function private.get_game_authority_status_impl(text) from public, anon;
grant execute on function private.get_game_authority_status_impl(text) to authenticated;

-- Repair any already-running BBL game deterministically; this touches only
-- run-bound truth references and never rewrites the reusable package/catalog.
do $$
declare
  v_game_id uuid;
begin
  for v_game_id in
    select g.id
      from public.games g
      join public.game_scenario_truth t on t.game_id = g.id
     where t.schema_version = 'game-scenario-truth-v2'
       and t.source_type = 'BBL_SCENARIO'
       and exists (select 1 from public.game_role_assignments r where r.game_id = g.id and r.role = 'liar')
  loop
    perform private.sync_bbl_truth_to_current_roles(v_game_id);
  end loop;
end;
$$;
