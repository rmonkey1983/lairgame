-- v0.51 persists only an already validated v0.50 READY_FOR_PUBLICATION package.
create table public.authoritative_game_packages (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  package_fingerprint text not null,
  selected_candidate_ref text not null,
  role_assignment_ref text not null,
  investigation_pair_ref text not null,
  fragment_graph_ref text not null,
  resilient_evidence_plan_ref text not null,
  table_distribution_ref text not null,
  release_plan_ref text not null,
  decisive_dimension text not null,
  policy_versions jsonb not null,
  status text not null default 'READY_FOR_PUBLICATION' check (status = 'READY_FOR_PUBLICATION'),
  sequence bigint not null,
  created_at timestamptz not null default now(),
  unique (game_id, package_fingerprint),
  unique (game_id)
);
create index authoritative_game_packages_game_sequence_idx on public.authoritative_game_packages(game_id, sequence);
alter table public.authoritative_game_packages enable row level security;
revoke all on table public.authoritative_game_packages from public, anon, authenticated;

create or replace function private.save_authoritative_game_package_impl(
  p_game_id uuid, p_package_fingerprint text, p_selected_candidate_ref text, p_role_assignment_ref text,
  p_investigation_pair_ref text, p_fragment_graph_ref text, p_resilient_evidence_plan_ref text,
  p_table_distribution_ref text, p_release_plan_ref text, p_decisive_dimension text, p_policy_versions jsonb
) returns table(id uuid, game_id uuid, package_fingerprint text, selected_candidate_ref text, role_assignment_ref text,
  investigation_pair_ref text, fragment_graph_ref text, resilient_evidence_plan_ref text, table_distribution_ref text,
  release_plan_ref text, decisive_dimension text, policy_versions jsonb, status text, sequence bigint, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_existing public.authoritative_game_packages%rowtype; v_sequence bigint;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true) then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  if p_game_id is null or nullif(btrim(coalesce(p_package_fingerprint,'')), '') is null then raise exception 'INVALID_PACKAGE_INPUT' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_game_id::text, 0));
  select * into v_existing from public.authoritative_game_packages p where p.game_id = p_game_id;
  if v_existing.id is not null then
    if v_existing.package_fingerprint <> btrim(p_package_fingerprint) then raise exception 'CONFLICTING_PACKAGE' using errcode = 'P0001'; end if;
    return query select v_existing.id,v_existing.game_id,v_existing.package_fingerprint,v_existing.selected_candidate_ref,v_existing.role_assignment_ref,v_existing.investigation_pair_ref,v_existing.fragment_graph_ref,v_existing.resilient_evidence_plan_ref,v_existing.table_distribution_ref,v_existing.release_plan_ref,v_existing.decisive_dimension,v_existing.policy_versions,v_existing.status,v_existing.sequence,v_existing.created_at;
    return;
  end if;
  v_sequence := coalesce((select max(p.sequence) from public.authoritative_game_packages p where p.game_id = p_game_id), 0) + 1;
  insert into public.authoritative_game_packages(game_id,package_fingerprint,selected_candidate_ref,role_assignment_ref,investigation_pair_ref,fragment_graph_ref,resilient_evidence_plan_ref,table_distribution_ref,release_plan_ref,decisive_dimension,policy_versions,sequence)
  values (p_game_id,btrim(p_package_fingerprint),btrim(p_selected_candidate_ref),btrim(p_role_assignment_ref),btrim(p_investigation_pair_ref),btrim(p_fragment_graph_ref),btrim(p_resilient_evidence_plan_ref),btrim(p_table_distribution_ref),btrim(p_release_plan_ref),btrim(p_decisive_dimension),p_policy_versions,v_sequence)
  returning public.authoritative_game_packages.id,public.authoritative_game_packages.game_id,public.authoritative_game_packages.package_fingerprint,public.authoritative_game_packages.selected_candidate_ref,public.authoritative_game_packages.role_assignment_ref,public.authoritative_game_packages.investigation_pair_ref,public.authoritative_game_packages.fragment_graph_ref,public.authoritative_game_packages.resilient_evidence_plan_ref,public.authoritative_game_packages.table_distribution_ref,public.authoritative_game_packages.release_plan_ref,public.authoritative_game_packages.decisive_dimension,public.authoritative_game_packages.policy_versions,public.authoritative_game_packages.status,public.authoritative_game_packages.sequence,public.authoritative_game_packages.created_at;
end; $$;
revoke all on function private.save_authoritative_game_package_impl(uuid,text,text,text,text,text,text,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function private.save_authoritative_game_package_impl(uuid,text,text,text,text,text,text,text,text,text,jsonb) to authenticated;

create or replace function public.save_authoritative_game_package(game_id uuid, package_fingerprint text, selected_candidate_ref text, role_assignment_ref text, investigation_pair_ref text, fragment_graph_ref text, resilient_evidence_plan_ref text, table_distribution_ref text, release_plan_ref text, decisive_dimension text, policy_versions jsonb)
returns table(id uuid, game_id uuid, package_fingerprint text, selected_candidate_ref text, role_assignment_ref text, investigation_pair_ref text, fragment_graph_ref text, resilient_evidence_plan_ref text, table_distribution_ref text, release_plan_ref text, decisive_dimension text, policy_versions jsonb, status text, sequence bigint, created_at timestamptz)
language sql security invoker as $$ select * from private.save_authoritative_game_package_impl($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11); $$;
revoke all on function public.save_authoritative_game_package(uuid,text,text,text,text,text,text,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.save_authoritative_game_package(uuid,text,text,text,text,text,text,text,text,text,jsonb) to authenticated;

create or replace function private.load_authoritative_game_package_impl(p_game_id uuid)
returns table(id uuid, game_id uuid, package_fingerprint text, selected_candidate_ref text, role_assignment_ref text, investigation_pair_ref text, fragment_graph_ref text, resilient_evidence_plan_ref text, table_distribution_ref text, release_plan_ref text, decisive_dimension text, policy_versions jsonb, status text, sequence bigint, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true) then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  return query select p.id,p.game_id,p.package_fingerprint,p.selected_candidate_ref,p.role_assignment_ref,p.investigation_pair_ref,p.fragment_graph_ref,p.resilient_evidence_plan_ref,p.table_distribution_ref,p.release_plan_ref,p.decisive_dimension,p.policy_versions,p.status,p.sequence,p.created_at from public.authoritative_game_packages p where p.game_id = p_game_id;
end; $$;
revoke all on function private.load_authoritative_game_package_impl(uuid) from public, anon, authenticated;
grant execute on function private.load_authoritative_game_package_impl(uuid) to authenticated;
create or replace function public.load_authoritative_game_package(game_id uuid)
returns table(id uuid, game_id uuid, package_fingerprint text, selected_candidate_ref text, role_assignment_ref text, investigation_pair_ref text, fragment_graph_ref text, resilient_evidence_plan_ref text, table_distribution_ref text, release_plan_ref text, decisive_dimension text, policy_versions jsonb, status text, sequence bigint, created_at timestamptz)
language sql security invoker as $$ select * from private.load_authoritative_game_package_impl($1); $$;
revoke all on function public.load_authoritative_game_package(uuid) from public, anon, authenticated;
grant execute on function public.load_authoritative_game_package(uuid) to authenticated;
