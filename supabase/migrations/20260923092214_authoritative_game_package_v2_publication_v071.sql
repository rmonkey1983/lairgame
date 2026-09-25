-- v0.71: versioned V2 authority on the existing single package/truth slots.
-- V1 rows and RPCs remain readable and are not reinterpreted.

alter table public.authoritative_game_packages
  alter column selected_candidate_ref drop not null,
  alter column role_assignment_ref drop not null,
  alter column investigation_pair_ref drop not null,
  alter column fragment_graph_ref drop not null,
  alter column resilient_evidence_plan_ref drop not null,
  alter column table_distribution_ref drop not null,
  alter column release_plan_ref drop not null,
  alter column decisive_dimension drop not null;

alter table public.authoritative_game_packages
  add column if not exists contract_version text not null default 'authoritative-game-package-v1',
  add column if not exists source_kind text not null default 'PERSONALIZED',
  add column if not exists source_lineage jsonb,
  add column if not exists scenario_version_id uuid references public.scenario_versions(id) on delete restrict,
  add column if not exists package_snapshot jsonb,
  add column if not exists mission_blueprint_snapshot jsonb;

alter table public.authoritative_game_packages
  add constraint authoritative_game_packages_source_kind_check
  check (source_kind in ('PERSONALIZED', 'BBL_SCENARIO'));

alter table public.game_evidence_content
  add column if not exists contract_version text not null default 'canonical-player-evidence-catalog-v0.59a.1',
  add column if not exists presentation_version text,
  add column if not exists release_phase text,
  add column if not exists structural_strength text,
  add column if not exists decisive boolean,
  add column if not exists distribution_eligibility jsonb,
  add column if not exists source_kind text,
  add column if not exists source_lineage jsonb;

alter table public.game_scenario_truth drop constraint if exists game_scenario_truth_schema_version_check;
alter table public.game_scenario_truth drop constraint if exists game_scenario_truth_source_type_check;
alter table public.game_scenario_truth
  add constraint game_scenario_truth_schema_version_check
  check (schema_version in ('game-scenario-truth-v1', 'game-scenario-truth-v2')),
  add constraint game_scenario_truth_source_type_check
  check (source_type in ('BASE_SCENARIO', 'PERSONALIZED_PACKAGE', 'BBL_SCENARIO'));

create or replace function private.save_authoritative_game_package_v2_impl(
  p_game_id uuid,
  p_scenario_version_id uuid,
  p_package_fingerprint text,
  p_package_snapshot jsonb,
  p_catalog_snapshot jsonb,
  p_mission_blueprint_snapshot jsonb
) returns table(
  id uuid, game_id uuid, contract_version text, source_kind text,
  scenario_version_id uuid, package_fingerprint text, status text,
  package_snapshot jsonb, evidence_catalog jsonb, mission_blueprint_snapshot jsonb,
  sequence bigint, created_at timestamptz
)
language plpgsql security definer set search_path = '' as $$
declare
  v_existing public.authoritative_game_packages%rowtype;
  v_catalog_entry jsonb;
  v_catalog_fingerprint text;
  v_sequence bigint;
begin
  if auth.uid() is null or not exists (
    select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true
  ) then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  if p_game_id is null or p_scenario_version_id is null
    or nullif(btrim(coalesce(p_package_fingerprint, '')), '') is null
    or jsonb_typeof(p_package_snapshot) <> 'object'
    or jsonb_typeof(p_catalog_snapshot) <> 'object'
    or jsonb_typeof(p_mission_blueprint_snapshot) <> 'object'
    or p_package_snapshot->>'contractVersion' <> 'authoritative-game-package-v2'
    or p_package_snapshot->>'sourceKind' <> 'BBL_SCENARIO'
    or p_package_snapshot->>'gameId' <> p_game_id::text
    or p_package_snapshot->>'fingerprint' <> btrim(p_package_fingerprint)
    or p_catalog_snapshot->>'gameId' <> p_game_id::text
    or p_catalog_snapshot->>'contractVersion' <> 'canonical-player-evidence-catalog-v2'
    or p_catalog_snapshot->>'catalogFingerprint' is null
    or p_catalog_snapshot->'sourceLineage'->>'sourceKind' <> 'BBL_SCENARIO'
    or jsonb_typeof(p_catalog_snapshot->'entries') <> 'array'
    or jsonb_array_length(p_catalog_snapshot->'entries') <> 10
    or (select count(distinct value->>'semanticEvidenceId') from jsonb_array_elements(p_catalog_snapshot->'entries')) <> 10
    or p_mission_blueprint_snapshot->>'gameId' <> p_game_id::text
    or p_mission_blueprint_snapshot->>'fingerprint' is null
    or jsonb_typeof(p_mission_blueprint_snapshot->'entries') <> 'array'
    or jsonb_array_length(p_mission_blueprint_snapshot->'entries') <> 15
    or (select count(distinct value->>'semanticMissionId') from jsonb_array_elements(p_mission_blueprint_snapshot->'entries')) <> 15
    or p_package_snapshot->'playerSafeCatalog'->>'catalogFingerprint' <> p_catalog_snapshot->>'catalogFingerprint'
    or p_package_snapshot->'sourcePayload'->'canonicalPlayerEvidenceCatalogRef'->>'catalogFingerprint' <> p_catalog_snapshot->>'catalogFingerprint'
    or p_package_snapshot->'sourcePayload'->'scenarioMissionBlueprintRef'->>'blueprintFingerprint' <> p_mission_blueprint_snapshot->>'fingerprint'
    or p_package_snapshot->'sourcePayload'->'scenarioAuthorityCandidateRef'->>'gameId' <> p_game_id::text
    or p_package_snapshot->'sourcePayload'->'scenarioAuthorityCandidateRef'->>'sourceKind' <> 'BBL_SCENARIO'
  then raise exception 'INVALID_V2_PACKAGE_INPUT' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.games g where g.id = p_game_id and g.scenario_version_id = p_scenario_version_id) then
    raise exception 'GAME_SCENARIO_LINEAGE_MISMATCH' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_game_id::text, 0));
  select p.* into v_existing from public.authoritative_game_packages p where p.game_id = p_game_id;
  if v_existing.id is not null then
    if v_existing.contract_version <> 'authoritative-game-package-v2'
      or v_existing.package_fingerprint <> btrim(p_package_fingerprint)
      or v_existing.scenario_version_id is distinct from p_scenario_version_id
    then raise exception 'CONFLICTING_AUTHORITATIVE_PACKAGE' using errcode = 'P0001'; end if;
    return query select v_existing.id, v_existing.game_id, v_existing.contract_version, v_existing.source_kind,
      v_existing.scenario_version_id, v_existing.package_fingerprint, v_existing.status,
      v_existing.package_snapshot, v_existing.evidence_catalog, v_existing.mission_blueprint_snapshot,
      v_existing.sequence, v_existing.created_at;
    return;
  end if;
  v_sequence := coalesce((select max(p.sequence) from public.authoritative_game_packages p where p.game_id = p_game_id), 0) + 1;
  insert into public.authoritative_game_packages(
    game_id, package_fingerprint, selected_candidate_ref, role_assignment_ref,
    investigation_pair_ref, fragment_graph_ref, resilient_evidence_plan_ref,
    table_distribution_ref, release_plan_ref, decisive_dimension, policy_versions,
    evidence_catalog_fingerprint, evidence_catalog, contract_version, source_kind,
    source_lineage, scenario_version_id, package_snapshot, mission_blueprint_snapshot, sequence
  ) values (
    p_game_id, btrim(p_package_fingerprint),
    p_package_snapshot->'sourceLineage'->>'sourceFingerprint',
    p_package_snapshot->>'sourceKind',
    p_package_snapshot->'investigationRuntimePlan'->>'fingerprint',
    p_package_snapshot->'sourcePayload'->>'scenarioInvestigationGraphRef',
    p_package_snapshot->'sourcePayload'->'scenarioResiliencePlan'->>'fingerprint',
    p_package_snapshot->'sourcePayload'->'scenarioDistributionPlan'->>'fingerprint',
    p_package_snapshot->'sourcePayload'->'scenarioReleasePlan'->>'fingerprint',
    'BBL_SCENARIO', '{}'::jsonb, p_catalog_snapshot->>'catalogFingerprint', p_catalog_snapshot,
    'authoritative-game-package-v2', 'BBL_SCENARIO', p_package_snapshot->'sourceLineage',
    p_scenario_version_id, p_package_snapshot, p_mission_blueprint_snapshot, v_sequence
  ) returning public.authoritative_game_packages.id, public.authoritative_game_packages.game_id,
    public.authoritative_game_packages.contract_version, public.authoritative_game_packages.source_kind,
    public.authoritative_game_packages.scenario_version_id, public.authoritative_game_packages.package_fingerprint,
    public.authoritative_game_packages.status, public.authoritative_game_packages.package_snapshot,
    public.authoritative_game_packages.evidence_catalog, public.authoritative_game_packages.mission_blueprint_snapshot,
    public.authoritative_game_packages.sequence, public.authoritative_game_packages.created_at;
  for v_catalog_entry in select value from jsonb_array_elements(p_catalog_snapshot->'entries') loop
    if nullif(btrim(coalesce(v_catalog_entry->>'semanticEvidenceId','')), '') is null
      or nullif(btrim(coalesce(v_catalog_entry->'playerSafeContent'->>'text','')), '') is null
      or nullif(btrim(coalesce(v_catalog_entry->>'contentFingerprint','')), '') is null
      or v_catalog_entry->'sourceLineage'->>'sourceKind' <> 'BBL_SCENARIO'
      or v_catalog_entry->'playerSafeContent'->>'text' ~* '(ScenarioFact|sourceKind|fingerprint|database|metadata|Brain|FragmentGraph|ControlledLie|decisiveDimension|liarPlayerId|accomplicePlayerId|truthFingerprint|packageFingerprint|sourceAtomRefs|safety)'
    then raise exception 'INVALID_V2_CATALOG_ENTRY' using errcode = 'P0001'; end if;
    insert into public.game_evidence_content(
      game_id, evidence_id, content_version, text, source_fingerprint, content_fingerprint,
      catalog_fingerprint, fragment_graph_fingerprint, contract_version, presentation_version,
      release_phase, structural_strength, decisive, distribution_eligibility, source_kind, source_lineage
    ) values (
      p_game_id, v_catalog_entry->>'semanticEvidenceId', p_catalog_snapshot->>'contractVersion',
      v_catalog_entry->'playerSafeContent'->>'text', p_catalog_snapshot->'sourceLineage'->>'sourceFingerprint',
      v_catalog_entry->>'contentFingerprint', p_catalog_snapshot->>'catalogFingerprint',
      p_package_snapshot->'sourcePayload'->>'scenarioInvestigationGraphRef', p_catalog_snapshot->>'contractVersion',
      v_catalog_entry->'playerSafeContent'->>'presentationVersion', v_catalog_entry->>'releasePhase',
      v_catalog_entry->>'structuralStrength', (v_catalog_entry->>'decisive')::boolean,
      v_catalog_entry->'distributionEligibility', 'BBL_SCENARIO', v_catalog_entry->'sourceLineage'
    );
  end loop;
end; $$;

revoke all on function private.save_authoritative_game_package_v2_impl(uuid,uuid,text,jsonb,jsonb,jsonb) from public, anon, authenticated;
grant execute on function private.save_authoritative_game_package_v2_impl(uuid,uuid,text,jsonb,jsonb,jsonb) to authenticated;

create or replace function public.save_authoritative_game_package_v2(
  game_id uuid, scenario_version_id uuid, package_fingerprint text,
  package_snapshot jsonb, catalog_snapshot jsonb, mission_blueprint_snapshot jsonb
) returns table(id uuid, game_id uuid, contract_version text, source_kind text, scenario_version_id uuid,
  package_fingerprint text, status text, package_snapshot jsonb, evidence_catalog jsonb,
  mission_blueprint_snapshot jsonb, sequence bigint, created_at timestamptz)
language sql security invoker as $$ select * from private.save_authoritative_game_package_v2_impl($1,$2,$3,$4,$5,$6); $$;
revoke all on function public.save_authoritative_game_package_v2(uuid,uuid,text,jsonb,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.save_authoritative_game_package_v2(uuid,uuid,text,jsonb,jsonb,jsonb) to authenticated;

create or replace function private.publish_game_scenario_truth_v2_impl(
  p_game_id uuid, p_scenario_version_id uuid, p_package_fingerprint text,
  p_truth_fingerprint text, p_truth_snapshot jsonb
) returns table(id uuid, game_id uuid, schema_version text, source_type text,
  source_scenario_version_id uuid, liar_player_id uuid, source_package_fingerprint text,
  truth_fingerprint text, status text, truth_snapshot jsonb, created_at timestamptz, locked_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_package public.authoritative_game_packages%rowtype;
  v_existing public.game_scenario_truth%rowtype;
  v_liar_player_id uuid;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true) then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  if p_game_id is null or p_scenario_version_id is null or nullif(btrim(coalesce(p_package_fingerprint,'')),'') is null or nullif(btrim(coalesce(p_truth_fingerprint,'')),'') is null or jsonb_typeof(p_truth_snapshot) <> 'object' then raise exception 'INVALID_V2_TRUTH_INPUT' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_game_id::text, 0));
  select p.* into v_package from public.authoritative_game_packages p where p.game_id = p_game_id;
  if not found or v_package.contract_version <> 'authoritative-game-package-v2' or v_package.source_kind <> 'BBL_SCENARIO' or v_package.status <> 'READY_FOR_PUBLICATION' or v_package.package_fingerprint <> p_package_fingerprint or v_package.scenario_version_id is distinct from p_scenario_version_id then raise exception 'AUTHORITATIVE_PACKAGE_NOT_READY' using errcode = 'P0001'; end if;
  if p_truth_snapshot->>'contractVersion' <> 'game-scenario-truth-v2' or p_truth_snapshot->>'gameId' <> p_game_id::text or p_truth_snapshot->>'sourceKind' <> 'BBL_SCENARIO' or p_truth_snapshot->>'truthFingerprint' <> btrim(p_truth_fingerprint) or p_truth_snapshot->>'status' <> 'LOCKED' or p_truth_snapshot->>'immutable' <> 'true' or p_truth_snapshot->'payload'->>'scenarioCandidateFingerprint' <> v_package->'package_snapshot'->'sourcePayload'->>'scenarioCandidateFingerprint' or jsonb_typeof(p_truth_snapshot->'payload'->'facts') <> 'array' or jsonb_array_length(p_truth_snapshot->'payload'->'facts') <> 10 or jsonb_typeof(p_truth_snapshot->'roleBindings') <> 'array' then raise exception 'INVALID_V2_TRUTH_SNAPSHOT' using errcode = 'P0001'; end if;
  select (item->>'playerId')::uuid into v_liar_player_id from jsonb_array_elements(p_truth_snapshot->'roleBindings') item where item->>'role' = 'LIAR' limit 1;
  if v_liar_player_id is null or not exists (select 1 from public.players p where p.id = v_liar_player_id and p.game_id = p_game_id) then raise exception 'LIAR_GAME_MISMATCH' using errcode = 'P0001'; end if;
  select t.* into v_existing from public.game_scenario_truth t where t.game_id = p_game_id;
  if v_existing.id is not null then
    if v_existing.schema_version <> 'game-scenario-truth-v2' or v_existing.truth_fingerprint <> btrim(p_truth_fingerprint) then raise exception 'CONFLICTING_GAME_TRUTH' using errcode = 'P0001'; end if;
    return query select v_existing.id,v_existing.game_id,v_existing.schema_version,v_existing.source_type,v_existing.source_scenario_version_id,v_existing.liar_player_id,v_existing.source_package_fingerprint,v_existing.truth_fingerprint,v_existing.status,v_existing.truth_snapshot,v_existing.created_at,v_existing.locked_at;
    return;
  end if;
  return query insert into public.game_scenario_truth(game_id,schema_version,source_type,source_scenario_version_id,liar_player_id,source_package_fingerprint,truth_fingerprint,status,truth_snapshot,locked_at)
    values (p_game_id,'game-scenario-truth-v2','BBL_SCENARIO',p_scenario_version_id,v_liar_player_id,btrim(p_package_fingerprint),btrim(p_truth_fingerprint),'LOCKED',p_truth_snapshot,now())
    returning public.game_scenario_truth.id,public.game_scenario_truth.game_id,public.game_scenario_truth.schema_version,public.game_scenario_truth.source_type,public.game_scenario_truth.source_scenario_version_id,public.game_scenario_truth.liar_player_id,public.game_scenario_truth.source_package_fingerprint,public.game_scenario_truth.truth_fingerprint,public.game_scenario_truth.status,public.game_scenario_truth.truth_snapshot,public.game_scenario_truth.created_at,public.game_scenario_truth.locked_at;
end; $$;

revoke all on function private.publish_game_scenario_truth_v2_impl(uuid,uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function private.publish_game_scenario_truth_v2_impl(uuid,uuid,text,text,jsonb) to authenticated;
create or replace function public.publish_game_scenario_truth_v2(game_id uuid, scenario_version_id uuid, package_fingerprint text, truth_fingerprint text, truth_snapshot jsonb)
returns table(id uuid, game_id uuid, schema_version text, source_type text, source_scenario_version_id uuid, liar_player_id uuid, source_package_fingerprint text, truth_fingerprint text, status text, truth_snapshot jsonb, created_at timestamptz, locked_at timestamptz)
language sql security invoker as $$ select * from private.publish_game_scenario_truth_v2_impl($1,$2,$3,$4,$5); $$;
revoke all on function public.publish_game_scenario_truth_v2(uuid,uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.publish_game_scenario_truth_v2(uuid,uuid,text,text,jsonb) to authenticated;
