-- v0.59A: persist the canonical Player-safe evidence catalog together with the
-- validated package. This is presentation provenance, not GameScenarioTruth.
-- Remove the incomplete v0.59 compatibility path: it accepted freeform text
-- from a Staff caller and therefore cannot become canonical content.
drop function if exists public.materialize_player_evidence_content(uuid,text,text,text,text);
drop function if exists private.materialize_player_evidence_content_impl(uuid,text,text,text,text);
drop function if exists public.resolve_my_player_safe_evidence_content(uuid,text);
drop function if exists private.resolve_my_player_safe_evidence_content_impl(uuid,text);
drop table if exists public.player_evidence_content cascade;

create table public.game_evidence_content (
  game_id uuid not null references public.games(id) on delete cascade,
  evidence_id text not null,
  content_version text not null,
  text text not null,
  source_fingerprint text not null,
  content_fingerprint text not null,
  catalog_fingerprint text not null,
  fragment_graph_fingerprint text not null,
  created_at timestamptz not null default now(),
  primary key (game_id, evidence_id, content_version),
  unique (game_id, evidence_id, content_fingerprint),
  check (nullif(btrim(evidence_id), '') is not null),
  check (nullif(btrim(content_version), '') is not null),
  check (nullif(btrim(text), '') is not null),
  check (nullif(btrim(source_fingerprint), '') is not null),
  check (nullif(btrim(content_fingerprint), '') is not null),
  check (nullif(btrim(catalog_fingerprint), '') is not null),
  check (nullif(btrim(fragment_graph_fingerprint), '') is not null)
);
alter table public.game_evidence_content enable row level security;
revoke all on table public.game_evidence_content from public, anon, authenticated;

create or replace function private.game_evidence_content_immutable()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' or tg_op = 'DELETE' then
    raise exception 'CANONICAL_EVIDENCE_CONTENT_IMMUTABLE' using errcode = 'P0001';
  end if;
  return new;
end; $$;
revoke all on function private.game_evidence_content_immutable() from public, anon, authenticated;
create trigger game_evidence_content_immutable
before update or delete on public.game_evidence_content
for each row execute function private.game_evidence_content_immutable();

alter table public.authoritative_game_packages
  add column evidence_catalog_fingerprint text,
  add column evidence_catalog jsonb;

alter table public.authoritative_game_packages
  add constraint authoritative_game_packages_catalog_required
  check (nullif(btrim(evidence_catalog_fingerprint), '') is not null and jsonb_typeof(evidence_catalog) = 'object');

drop function if exists public.save_authoritative_game_package(uuid,text,text,text,text,text,text,text,text,text,jsonb);
drop function if exists private.save_authoritative_game_package_impl(uuid,text,text,text,text,text,text,text,text,text,jsonb);
drop function if exists public.load_authoritative_game_package(uuid);
drop function if exists private.load_authoritative_game_package_impl(uuid);

create or replace function private.save_authoritative_game_package_impl(
  p_game_id uuid, p_package_fingerprint text, p_selected_candidate_ref text, p_role_assignment_ref text,
  p_investigation_pair_ref text, p_fragment_graph_ref text, p_resilient_evidence_plan_ref text,
  p_table_distribution_ref text, p_release_plan_ref text, p_decisive_dimension text, p_policy_versions jsonb,
  p_evidence_catalog jsonb
) returns table(id uuid, game_id uuid, package_fingerprint text, selected_candidate_ref text, role_assignment_ref text,
  investigation_pair_ref text, fragment_graph_ref text, resilient_evidence_plan_ref text, table_distribution_ref text,
  release_plan_ref text, decisive_dimension text, policy_versions jsonb, status text, sequence bigint, created_at timestamptz,
  evidence_catalog_fingerprint text, evidence_catalog jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  v_existing public.authoritative_game_packages%rowtype;
  v_sequence bigint;
  v_entry jsonb;
  v_game_id text;
  v_catalog_fingerprint text;
  v_content_version text;
  v_graph_fingerprint text;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true) then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  if p_game_id is null or nullif(btrim(coalesce(p_package_fingerprint,'')), '') is null or jsonb_typeof(p_evidence_catalog) <> 'object' then raise exception 'INVALID_PACKAGE_INPUT' using errcode = 'P0001'; end if;
  v_game_id := p_evidence_catalog->>'gameId';
  v_catalog_fingerprint := p_evidence_catalog->>'catalogFingerprint';
  v_content_version := p_evidence_catalog->>'contentVersion';
  v_graph_fingerprint := p_evidence_catalog->>'fragmentGraphFingerprint';
  if v_game_id <> p_game_id::text or nullif(btrim(coalesce(v_catalog_fingerprint,'')), '') is null or nullif(btrim(coalesce(v_content_version,'')), '') is null or nullif(btrim(coalesce(v_graph_fingerprint,'')), '') is null or jsonb_typeof(p_evidence_catalog->'entries') <> 'array' or jsonb_array_length(p_evidence_catalog->'entries') = 0 then raise exception 'INVALID_EVIDENCE_CATALOG' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_game_id::text, 0));
  select * into v_existing from public.authoritative_game_packages p where p.game_id = p_game_id;
  if v_existing.id is not null then
    if v_existing.package_fingerprint <> btrim(p_package_fingerprint) or v_existing.evidence_catalog_fingerprint <> v_catalog_fingerprint then raise exception 'CONFLICTING_PACKAGE' using errcode = 'P0001'; end if;
    return query select v_existing.id,v_existing.game_id,v_existing.package_fingerprint,v_existing.selected_candidate_ref,v_existing.role_assignment_ref,v_existing.investigation_pair_ref,v_existing.fragment_graph_ref,v_existing.resilient_evidence_plan_ref,v_existing.table_distribution_ref,v_existing.release_plan_ref,v_existing.decisive_dimension,v_existing.policy_versions,v_existing.status,v_existing.sequence,v_existing.created_at,v_existing.evidence_catalog_fingerprint,v_existing.evidence_catalog;
    return;
  end if;
  for v_entry in select value from jsonb_array_elements(p_evidence_catalog->'entries') loop
    if nullif(btrim(coalesce(v_entry->>'evidenceId','')), '') is null or nullif(btrim(coalesce(v_entry->>'text','')), '') is null or nullif(btrim(coalesce(v_entry->>'sourceFingerprint','')), '') is null or nullif(btrim(coalesce(v_entry->>'contentFingerprint','')), '') is null then raise exception 'INVALID_EVIDENCE_CATALOG_ENTRY' using errcode = 'P0001'; end if;
    if v_entry->>'text' ~* '(core|decoy|shared|hard|soft|noise|decisiveDimension|controlledLie|liarPlayerId|accomplicePlayerId|truthFingerprint|packageFingerprint|fragmentGraphRef|sourceAtomRefs|safety|brain|metadata)' then raise exception 'UNSAFE_EVIDENCE_CATALOG_TEXT' using errcode = 'P0001'; end if;
  end loop;
  v_sequence := coalesce((select max(p.sequence) from public.authoritative_game_packages p where p.game_id = p_game_id), 0) + 1;
  return query insert into public.authoritative_game_packages(game_id,package_fingerprint,selected_candidate_ref,role_assignment_ref,investigation_pair_ref,fragment_graph_ref,resilient_evidence_plan_ref,table_distribution_ref,release_plan_ref,decisive_dimension,policy_versions,evidence_catalog_fingerprint,evidence_catalog,sequence)
  values (p_game_id,btrim(p_package_fingerprint),btrim(p_selected_candidate_ref),btrim(p_role_assignment_ref),btrim(p_investigation_pair_ref),btrim(p_fragment_graph_ref),btrim(p_resilient_evidence_plan_ref),btrim(p_table_distribution_ref),btrim(p_release_plan_ref),btrim(p_decisive_dimension),p_policy_versions,btrim(v_catalog_fingerprint),p_evidence_catalog,v_sequence)
  returning public.authoritative_game_packages.id,public.authoritative_game_packages.game_id,public.authoritative_game_packages.package_fingerprint,public.authoritative_game_packages.selected_candidate_ref,public.authoritative_game_packages.role_assignment_ref,public.authoritative_game_packages.investigation_pair_ref,public.authoritative_game_packages.fragment_graph_ref,public.authoritative_game_packages.resilient_evidence_plan_ref,public.authoritative_game_packages.table_distribution_ref,public.authoritative_game_packages.release_plan_ref,public.authoritative_game_packages.decisive_dimension,public.authoritative_game_packages.policy_versions,public.authoritative_game_packages.status,public.authoritative_game_packages.sequence,public.authoritative_game_packages.created_at,public.authoritative_game_packages.evidence_catalog_fingerprint,public.authoritative_game_packages.evidence_catalog;
  for v_entry in select value from jsonb_array_elements(p_evidence_catalog->'entries') loop
    insert into public.game_evidence_content(game_id,evidence_id,content_version,text,source_fingerprint,content_fingerprint,catalog_fingerprint,fragment_graph_fingerprint)
    values (p_game_id,btrim(v_entry->>'evidenceId'),btrim(v_content_version),btrim(v_entry->>'text'),btrim(v_entry->>'sourceFingerprint'),btrim(v_entry->>'contentFingerprint'),btrim(v_catalog_fingerprint),btrim(v_graph_fingerprint));
  end loop;
end; $$;
revoke all on function private.save_authoritative_game_package_impl(uuid,text,text,text,text,text,text,text,text,text,jsonb,jsonb) from public, anon, authenticated;
grant execute on function private.save_authoritative_game_package_impl(uuid,text,text,text,text,text,text,text,text,text,jsonb,jsonb) to authenticated;

create or replace function public.save_authoritative_game_package(game_id uuid, package_fingerprint text, selected_candidate_ref text, role_assignment_ref text, investigation_pair_ref text, fragment_graph_ref text, resilient_evidence_plan_ref text, table_distribution_ref text, release_plan_ref text, decisive_dimension text, policy_versions jsonb, evidence_catalog jsonb)
returns table(id uuid, game_id uuid, package_fingerprint text, selected_candidate_ref text, role_assignment_ref text, investigation_pair_ref text, fragment_graph_ref text, resilient_evidence_plan_ref text, table_distribution_ref text, release_plan_ref text, decisive_dimension text, policy_versions jsonb, status text, sequence bigint, created_at timestamptz, evidence_catalog_fingerprint text, evidence_catalog jsonb)
language sql security invoker as $$ select * from private.save_authoritative_game_package_impl($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12); $$;
revoke all on function public.save_authoritative_game_package(uuid,text,text,text,text,text,text,text,text,text,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.save_authoritative_game_package(uuid,text,text,text,text,text,text,text,text,text,jsonb,jsonb) to authenticated;

-- Compatibility signature retained only so older callers fail closed instead
-- of silently bypassing the canonical catalog argument.
create or replace function public.save_authoritative_game_package(
  game_id uuid, package_fingerprint text, selected_candidate_ref text, role_assignment_ref text,
  investigation_pair_ref text, fragment_graph_ref text, resilient_evidence_plan_ref text,
  table_distribution_ref text, release_plan_ref text, decisive_dimension text, policy_versions jsonb
) returns void language plpgsql security invoker as $$
begin
  raise exception 'CATALOG_REQUIRED' using errcode = 'P0001';
end; $$;
revoke all on function public.save_authoritative_game_package(uuid,text,text,text,text,text,text,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.save_authoritative_game_package(uuid,text,text,text,text,text,text,text,text,text,jsonb) to authenticated;

create or replace function private.load_authoritative_game_package_impl(p_game_id uuid)
returns table(id uuid, game_id uuid, package_fingerprint text, selected_candidate_ref text, role_assignment_ref text,
  investigation_pair_ref text, fragment_graph_ref text, resilient_evidence_plan_ref text, table_distribution_ref text,
  release_plan_ref text, decisive_dimension text, policy_versions jsonb, status text, sequence bigint, created_at timestamptz,
  evidence_catalog_fingerprint text, evidence_catalog jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true) then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  return query select p.id,p.game_id,p.package_fingerprint,p.selected_candidate_ref,p.role_assignment_ref,p.investigation_pair_ref,p.fragment_graph_ref,p.resilient_evidence_plan_ref,p.table_distribution_ref,p.release_plan_ref,p.decisive_dimension,p.policy_versions,p.status,p.sequence,p.created_at,p.evidence_catalog_fingerprint,p.evidence_catalog from public.authoritative_game_packages p where p.game_id = p_game_id;
end; $$;
revoke all on function private.load_authoritative_game_package_impl(uuid) from public, anon, authenticated;
grant execute on function private.load_authoritative_game_package_impl(uuid) to authenticated;
create or replace function public.load_authoritative_game_package(game_id uuid)
returns table(id uuid, game_id uuid, package_fingerprint text, selected_candidate_ref text, role_assignment_ref text, investigation_pair_ref text, fragment_graph_ref text, resilient_evidence_plan_ref text, table_distribution_ref text, release_plan_ref text, decisive_dimension text, policy_versions jsonb, status text, sequence bigint, created_at timestamptz, evidence_catalog_fingerprint text, evidence_catalog jsonb)
language sql security invoker as $$ select * from private.load_authoritative_game_package_impl($1); $$;
revoke all on function public.load_authoritative_game_package(uuid) from public, anon, authenticated;
grant execute on function public.load_authoritative_game_package(uuid) to authenticated;
