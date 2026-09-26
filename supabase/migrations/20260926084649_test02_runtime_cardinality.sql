-- TEST02 keeps the existing BBL Scenario V2 bootstrap and varies only the
-- approved evidence/audience cardinality: eight entries across TABLE A/B.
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
  if v_truth.game_id <> p_game_id or v_truth.source_scenario_version_id is distinct from v_game.scenario_version_id or v_truth.source_package_fingerprint <> v_package.package_fingerprint or nullif(btrim(coalesce(v_truth.truth_fingerprint, '')), '') is null or v_truth_snapshot->>'contractVersion' <> 'game-scenario-truth-v2' or v_truth_snapshot->>'gameId' <> p_game_id::text or v_truth_snapshot->>'sourceKind' <> 'BBL_SCENARIO' or v_truth_snapshot->>'status' <> 'LOCKED' or v_truth_snapshot->>'truthFingerprint' <> v_truth.truth_fingerprint or v_truth_snapshot->'sourceLineage' <> v_pkg->'sourceLineage' or v_truth_snapshot->'roleBindings' <> v_pkg->'roleBindings' or v_truth_snapshot->'payload'->>'scenarioCandidateFingerprint' <> v_pkg->'sourcePayload'->>'scenarioCandidateFingerprint' or v_truth_snapshot->'payload'->>'investigationRuntimePlanRef' <> v_runtime->>'fingerprint' or jsonb_array_length(v_truth_snapshot->'payload'->'facts') <> 10 or jsonb_typeof(v_truth_snapshot->'payload'->'reconstruction') <> 'object' then raise exception 'SCENARIO_NOT_READY' using errcode = 'P0001'; end if;
end;
$$;

revoke all on function private.assert_bbl_scenario_v2_ready(uuid) from public, anon, authenticated;
grant execute on function private.assert_bbl_scenario_v2_ready(uuid) to authenticated;
