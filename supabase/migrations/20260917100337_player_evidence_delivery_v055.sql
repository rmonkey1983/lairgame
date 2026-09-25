-- v0.55 official Player evidence delivery. Projection validation remains the application boundary.
create table public.player_evidence_deliveries (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  evidence_id text not null,
  projection_fingerprint text not null,
  delivered_sequence bigint not null check (delivered_sequence > 0),
  delivered_at timestamptz not null default now(),
  fingerprint text not null,
  unique (game_id, player_id, evidence_id)
);
create index player_evidence_deliveries_player_idx on public.player_evidence_deliveries(game_id, player_id, delivered_sequence);
alter table public.player_evidence_deliveries enable row level security;
revoke all on table public.player_evidence_deliveries from public, anon, authenticated;

create or replace function private.save_player_evidence_delivery_impl(
  p_game_id uuid, p_player_id uuid, p_evidence_id text, p_projection_fingerprint text
) returns table(id uuid, game_id uuid, player_id uuid, evidence_id text, projection_fingerprint text, delivered_sequence bigint, delivered_at timestamptz, fingerprint text)
language plpgsql security definer set search_path = '' as $$
declare v_existing public.player_evidence_deliveries%rowtype; v_sequence bigint; v_fingerprint text; v_delivered_at timestamptz;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true) then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  if p_game_id is null or p_player_id is null or nullif(btrim(coalesce(p_evidence_id,'')), '') is null or nullif(btrim(coalesce(p_projection_fingerprint,'')), '') is null then raise exception 'INVALID_DELIVERY_INPUT' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(format('%s:%s', p_game_id, p_player_id), 0));
  if not exists (select 1 from public.players p where p.id = p_player_id and p.game_id = p_game_id) then raise exception 'PLAYER_NOT_ELIGIBLE' using errcode = 'P0001'; end if;
  select * into v_existing from public.player_evidence_deliveries d where d.game_id = p_game_id and d.player_id = p_player_id and d.evidence_id = btrim(p_evidence_id);
  if found then return query select v_existing.id,v_existing.game_id,v_existing.player_id,v_existing.evidence_id,v_existing.projection_fingerprint,v_existing.delivered_sequence,v_existing.delivered_at,v_existing.fingerprint; return; end if;
  v_sequence := coalesce((select max(d.delivered_sequence) from public.player_evidence_deliveries d where d.game_id = p_game_id and d.player_id = p_player_id), 0) + 1;
  v_delivered_at := now();
  v_fingerprint := 'player-evidence-delivery:' || md5(format('%s|%s|%s|%s|%s|%s', p_game_id, p_player_id, btrim(p_evidence_id), btrim(p_projection_fingerprint), v_sequence, v_delivered_at));
  insert into public.player_evidence_deliveries(game_id,player_id,evidence_id,projection_fingerprint,delivered_sequence,delivered_at,fingerprint)
  values(p_game_id,p_player_id,btrim(p_evidence_id),btrim(p_projection_fingerprint),v_sequence,v_delivered_at,v_fingerprint)
  returning public.player_evidence_deliveries.id,public.player_evidence_deliveries.game_id,public.player_evidence_deliveries.player_id,public.player_evidence_deliveries.evidence_id,public.player_evidence_deliveries.projection_fingerprint,public.player_evidence_deliveries.delivered_sequence,public.player_evidence_deliveries.delivered_at,public.player_evidence_deliveries.fingerprint;
end; $$;
revoke all on function private.save_player_evidence_delivery_impl(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function private.save_player_evidence_delivery_impl(uuid,uuid,text,text) to authenticated;

create or replace function public.save_player_evidence_delivery(game_id uuid, player_id uuid, evidence_id text, projection_fingerprint text)
returns table(id uuid, game_id uuid, player_id uuid, evidence_id text, projection_fingerprint text, delivered_sequence bigint, delivered_at timestamptz, fingerprint text)
language sql security invoker as $$ select * from private.save_player_evidence_delivery_impl($1,$2,$3,$4); $$;
revoke all on function public.save_player_evidence_delivery(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.save_player_evidence_delivery(uuid,uuid,text,text) to authenticated;

create or replace function private.load_my_player_evidence_deliveries_impl(p_game_id uuid)
returns table(id uuid, game_id uuid, player_id uuid, evidence_id text, projection_fingerprint text, delivered_sequence bigint, delivered_at timestamptz, fingerprint text)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then raise exception 'PLAYER_AUTH_REQUIRED' using errcode = 'P0001'; end if;
  return query select d.id,d.game_id,d.player_id,d.evidence_id,d.projection_fingerprint,d.delivered_sequence,d.delivered_at,d.fingerprint
    from public.player_evidence_deliveries d join public.players p on p.id=d.player_id
   where d.game_id=p_game_id and p.auth_user_id=auth.uid() and p.game_id=p_game_id
   order by d.delivered_sequence, d.id;
end; $$;
revoke all on function private.load_my_player_evidence_deliveries_impl(uuid) from public, anon, authenticated;
grant execute on function private.load_my_player_evidence_deliveries_impl(uuid) to authenticated;
create or replace function public.load_my_player_evidence_deliveries(game_id uuid)
returns table(id uuid, game_id uuid, player_id uuid, evidence_id text, projection_fingerprint text, delivered_sequence bigint, delivered_at timestamptz, fingerprint text)
language sql security invoker as $$ select * from private.load_my_player_evidence_deliveries_impl($1); $$;
revoke all on function public.load_my_player_evidence_deliveries(uuid) from public, anon, authenticated;
grant execute on function public.load_my_player_evidence_deliveries(uuid) to authenticated;
