-- v0.59 immutable Player-facing content derived from canonical evidence.
create table public.player_evidence_content (
  game_id uuid not null references public.games(id) on delete cascade,
  evidence_id text not null,
  content_version text not null,
  text text not null,
  content_fingerprint text not null,
  created_at timestamptz not null default now(),
  primary key (game_id, evidence_id, content_version),
  unique (game_id, evidence_id, content_fingerprint),
  check (nullif(btrim(evidence_id), '') is not null),
  check (nullif(btrim(content_version), '') is not null),
  check (nullif(btrim(text), '') is not null),
  check (nullif(btrim(content_fingerprint), '') is not null)
);
alter table public.player_evidence_content enable row level security;
revoke all on table public.player_evidence_content from public, anon, authenticated;

create or replace function private.materialize_player_evidence_content_impl(
  p_game_id uuid, p_evidence_id text, p_content_version text, p_text text, p_content_fingerprint text
) returns table(game_id uuid, evidence_id text, content_version text, text text, content_fingerprint text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_existing public.player_evidence_content%rowtype;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true) then raise exception 'STAFF_ACCESS_DENIED' using errcode='P0001'; end if;
  if p_game_id is null or nullif(btrim(coalesce(p_evidence_id,'')), '') is null or nullif(btrim(coalesce(p_content_version,'')), '') is null or nullif(btrim(coalesce(p_text,'')), '') is null or nullif(btrim(coalesce(p_content_fingerprint,'')), '') is null then raise exception 'INVALID_CONTENT_INPUT' using errcode='P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(format('%s:%s:%s', p_game_id, btrim(p_evidence_id), btrim(p_content_version)), 0));
  select * into v_existing from public.player_evidence_content c where c.game_id=p_game_id and c.evidence_id=btrim(p_evidence_id) and c.content_version=btrim(p_content_version);
  if found then
    if v_existing.content_fingerprint <> btrim(p_content_fingerprint) or v_existing.text <> btrim(p_text) then raise exception 'CONFLICTING_IMMUTABLE_CONTENT' using errcode='P0001'; end if;
    return query select v_existing.game_id,v_existing.evidence_id,v_existing.content_version,v_existing.text,v_existing.content_fingerprint,v_existing.created_at; return;
  end if;
  return query insert into public.player_evidence_content(game_id,evidence_id,content_version,text,content_fingerprint)
    values (p_game_id,btrim(p_evidence_id),btrim(p_content_version),btrim(p_text),btrim(p_content_fingerprint))
    returning public.player_evidence_content.game_id,public.player_evidence_content.evidence_id,public.player_evidence_content.content_version,public.player_evidence_content.text,public.player_evidence_content.content_fingerprint,public.player_evidence_content.created_at;
end; $$;
revoke all on function private.materialize_player_evidence_content_impl(uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function private.materialize_player_evidence_content_impl(uuid,text,text,text,text) to authenticated;
create or replace function public.materialize_player_evidence_content(game_id uuid, evidence_id text, content_version text, text text, content_fingerprint text)
returns table(game_id uuid, evidence_id text, content_version text, text text, content_fingerprint text, created_at timestamptz)
language sql security invoker as $$ select * from private.materialize_player_evidence_content_impl($1,$2,$3,$4,$5); $$;
revoke all on function public.materialize_player_evidence_content(uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.materialize_player_evidence_content(uuid,text,text,text,text) to authenticated;

create or replace function private.resolve_my_player_safe_evidence_content_impl(p_game_id uuid, p_evidence_id text)
returns table(game_id uuid, player_id uuid, evidence_id text, text text, content_version text, fingerprint text)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then raise exception 'PLAYER_AUTH_REQUIRED' using errcode='P0001'; end if;
  return query select c.game_id,p.id,c.evidence_id,c.text,c.content_version,c.content_fingerprint
    from public.player_evidence_deliveries d join public.players p on p.id=d.player_id
    join public.player_evidence_content c on c.game_id=d.game_id and c.evidence_id=d.evidence_id
   where d.game_id=p_game_id and d.evidence_id=btrim(p_evidence_id) and p.auth_user_id=auth.uid() and p.game_id=p_game_id;
end; $$;
revoke all on function private.resolve_my_player_safe_evidence_content_impl(uuid,text) from public, anon, authenticated;
grant execute on function private.resolve_my_player_safe_evidence_content_impl(uuid,text) to authenticated;
create or replace function public.resolve_my_player_safe_evidence_content(game_id uuid, evidence_id text)
returns table(game_id uuid, player_id uuid, evidence_id text, text text, content_version text, fingerprint text)
language sql security invoker as $$ select * from private.resolve_my_player_safe_evidence_content_impl($1,$2); $$;
revoke all on function public.resolve_my_player_safe_evidence_content(uuid,text) from public, anon, authenticated;
grant execute on function public.resolve_my_player_safe_evidence_content(uuid,text) to authenticated;
