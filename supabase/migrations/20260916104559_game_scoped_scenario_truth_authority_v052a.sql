-- v0.52A: one immutable, Game-scoped runtime truth slot. Scenario versions remain templates.
create table public.game_scenario_truth (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  schema_version text not null check (schema_version = 'game-scenario-truth-v1'),
  source_type text not null check (source_type in ('BASE_SCENARIO','PERSONALIZED_PACKAGE')),
  source_scenario_version_id uuid references public.scenario_versions(id) on delete restrict,
  liar_player_id uuid not null references public.players(id) on delete restrict,
  source_package_fingerprint text,
  publication_fingerprint text,
  controlled_lie_ref text,
  decisive_dimension text,
  investigation_pair_ref text,
  fragment_graph_ref text,
  resilient_evidence_plan_ref text,
  table_distribution_ref text,
  release_plan_ref text,
  truth_fingerprint text not null,
  status text not null default 'DRAFT' check (status in ('DRAFT','LOCKED')),
  truth_snapshot jsonb not null,
  created_at timestamptz not null default now(),
  locked_at timestamptz,
  unique (game_id),
  unique (truth_fingerprint),
  check (jsonb_typeof(truth_snapshot) = 'object'),
  check ((status = 'DRAFT' and locked_at is null) or (status = 'LOCKED' and locked_at is not null))
);
create or replace function private.game_scenario_truth_immutable() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' or old.status = 'LOCKED' then raise exception 'LOCKED_GAME_TRUTH_IMMUTABLE' using errcode='P0001'; end if;
  return new;
end; $$;
create trigger game_scenario_truth_immutable before update or delete on public.game_scenario_truth for each row execute function private.game_scenario_truth_immutable();
alter table public.game_scenario_truth enable row level security;
revoke all on table public.game_scenario_truth from public, anon, authenticated;

create or replace function private.save_game_scenario_truth_impl(
  p_game_id uuid, p_schema_version text, p_source_type text, p_source_scenario_version_id uuid,
  p_liar_player_id uuid, p_source_package_fingerprint text, p_decisive_dimension text,
  p_truth_fingerprint text, p_truth_snapshot jsonb
) returns table(id uuid, game_id uuid, schema_version text, source_type text, source_scenario_version_id uuid, liar_player_id uuid, source_package_fingerprint text, decisive_dimension text, truth_fingerprint text, status text, truth_snapshot jsonb, created_at timestamptz, locked_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_existing public.game_scenario_truth%rowtype;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id=auth.uid() and s.active=true) then raise exception 'STAFF_ACCESS_DENIED' using errcode='P0001'; end if;
  if p_game_id is null or p_liar_player_id is null or p_schema_version <> 'game-scenario-truth-v1' or p_source_type not in ('BASE_SCENARIO','PERSONALIZED_PACKAGE') or nullif(btrim(coalesce(p_truth_fingerprint,'')),'') is null or jsonb_typeof(p_truth_snapshot) <> 'object' then raise exception 'INVALID_TRUTH_INPUT' using errcode='P0001'; end if;
  if not exists (select 1 from public.players p where p.id=p_liar_player_id and p.game_id=p_game_id) then raise exception 'LIAR_GAME_MISMATCH' using errcode='P0001'; end if;
  if p_source_type='BASE_SCENARIO' and not exists (select 1 from public.games g where g.id=p_game_id and g.scenario_version_id=p_source_scenario_version_id) then raise exception 'SCENARIO_LINEAGE_MISMATCH' using errcode='P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_game_id::text, 0));
  select * into v_existing from public.game_scenario_truth t where t.game_id=p_game_id;
  if v_existing.id is not null then
    if v_existing.truth_fingerprint <> p_truth_fingerprint then raise exception 'CONFLICTING_GAME_TRUTH' using errcode='P0001'; end if;
    return query select v_existing.id,v_existing.game_id,v_existing.schema_version,v_existing.source_type,v_existing.source_scenario_version_id,v_existing.liar_player_id,v_existing.source_package_fingerprint,v_existing.decisive_dimension,v_existing.truth_fingerprint,v_existing.status,v_existing.truth_snapshot,v_existing.created_at,v_existing.locked_at; return;
  end if;
  return query insert into public.game_scenario_truth(game_id,schema_version,source_type,source_scenario_version_id,liar_player_id,source_package_fingerprint,decisive_dimension,truth_fingerprint,truth_snapshot)
  values (p_game_id,p_schema_version,p_source_type,p_source_scenario_version_id,p_liar_player_id,p_source_package_fingerprint,p_decisive_dimension,btrim(p_truth_fingerprint),p_truth_snapshot)
  returning public.game_scenario_truth.id,public.game_scenario_truth.game_id,public.game_scenario_truth.schema_version,public.game_scenario_truth.source_type,public.game_scenario_truth.source_scenario_version_id,public.game_scenario_truth.liar_player_id,public.game_scenario_truth.source_package_fingerprint,public.game_scenario_truth.decisive_dimension,public.game_scenario_truth.truth_fingerprint,public.game_scenario_truth.status,public.game_scenario_truth.truth_snapshot,public.game_scenario_truth.created_at,public.game_scenario_truth.locked_at;
end; $$;
revoke all on function private.save_game_scenario_truth_impl(uuid,text,text,uuid,uuid,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function private.save_game_scenario_truth_impl(uuid,text,text,uuid,uuid,text,text,text,jsonb) to authenticated;
create or replace function public.save_game_scenario_truth(game_id uuid, schema_version text, source_type text, source_scenario_version_id uuid, liar_player_id uuid, source_package_fingerprint text, decisive_dimension text, truth_fingerprint text, truth_snapshot jsonb)
returns table(id uuid, game_id uuid, schema_version text, source_type text, source_scenario_version_id uuid, liar_player_id uuid, source_package_fingerprint text, decisive_dimension text, truth_fingerprint text, status text, truth_snapshot jsonb, created_at timestamptz, locked_at timestamptz)
language sql security invoker as $$ select * from private.save_game_scenario_truth_impl($1,$2,$3,$4,$5,$6,$7,$8,$9); $$;
revoke all on function public.save_game_scenario_truth(uuid,text,text,uuid,uuid,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.save_game_scenario_truth(uuid,text,text,uuid,uuid,text,text,text,jsonb) to authenticated;

create or replace function private.lock_game_scenario_truth_impl(p_game_id uuid, p_truth_fingerprint text)
returns table(id uuid, game_id uuid, truth_fingerprint text, status text, locked_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v public.game_scenario_truth%rowtype;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id=auth.uid() and s.active=true) then raise exception 'STAFF_ACCESS_DENIED' using errcode='P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_game_id::text, 0)); select * into v from public.game_scenario_truth where public.game_scenario_truth.game_id=p_game_id;
  if v.id is null then raise exception 'GAME_TRUTH_NOT_FOUND' using errcode='P0001'; end if;
  if v.truth_fingerprint <> p_truth_fingerprint then raise exception 'TRUTH_FINGERPRINT_MISMATCH' using errcode='P0001'; end if;
  if v.status='DRAFT' then return query update public.game_scenario_truth set status='LOCKED',locked_at=now() where public.game_scenario_truth.id=v.id returning public.game_scenario_truth.id,public.game_scenario_truth.game_id,public.game_scenario_truth.truth_fingerprint,public.game_scenario_truth.status,public.game_scenario_truth.locked_at; else return query select v.id,v.game_id,v.truth_fingerprint,v.status,v.locked_at; end if;
end; $$;
revoke all on function private.lock_game_scenario_truth_impl(uuid,text) from public, anon, authenticated;
grant execute on function private.lock_game_scenario_truth_impl(uuid,text) to authenticated;
create or replace function public.lock_game_scenario_truth(game_id uuid, truth_fingerprint text)
returns table(id uuid, game_id uuid, truth_fingerprint text, status text, locked_at timestamptz)
language sql security invoker as $$ select * from private.lock_game_scenario_truth_impl($1,$2); $$;
revoke all on function public.lock_game_scenario_truth(uuid,text) from public, anon, authenticated;
grant execute on function public.lock_game_scenario_truth(uuid,text) to authenticated;
