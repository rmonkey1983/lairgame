-- Safe, staff-authorized recovery for a lost anonymous Player identity.
-- The challenge is never sufficient by itself: Staff creates it for the exact
-- Player, the replacement device binds itself to it, and Staff approves the
-- atomic auth UID transfer.

create table public.player_recovery_requests (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete restrict,
  player_id uuid not null,
  previous_auth_user_id uuid not null references auth.users(id) on delete restrict,
  replacement_auth_user_id uuid references auth.users(id) on delete restrict,
  created_by uuid not null references public.staff_members(id) on delete restrict,
  challenge_digest text not null unique,
  command_id uuid not null unique,
  status text not null default 'CHALLENGE_CREATED'
    check (status in ('CHALLENGE_CREATED', 'REQUESTED', 'APPROVED', 'EXPIRED', 'REJECTED')),
  expires_at timestamptz not null,
  requested_at timestamptz,
  approved_by uuid references public.staff_members(id) on delete restrict,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (game_id, player_id) references public.players(game_id, id) on delete restrict
);

create index player_recovery_requests_staff_idx
  on public.player_recovery_requests(game_id, status, expires_at);
create unique index player_recovery_active_player_idx
  on public.player_recovery_requests(game_id, player_id)
  where status in ('CHALLENGE_CREATED', 'REQUESTED');

alter table public.player_recovery_requests enable row level security;
revoke all on table public.player_recovery_requests from public, anon, authenticated;

create or replace function private.require_recovery_staff()
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_staff_id uuid;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is true then
    raise exception 'STAFF_AUTH_REQUIRED' using errcode = 'P0001';
  end if;
  select s.id into v_staff_id from public.staff_members s
   where s.auth_user_id = auth.uid() and s.active = true;
  if v_staff_id is null then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  return v_staff_id;
end;
$$;

create or replace function private.create_player_recovery_challenge_impl(
  p_game_code text, p_player_id uuid, p_command_id uuid
)
returns table(request_id uuid, game_code text, player_id uuid, nickname text, expires_at timestamptz, challenge_code text)
language plpgsql security definer set search_path = '' as $$
declare
  v_staff_id uuid := private.require_recovery_staff();
  v_game public.games%rowtype;
  v_player public.players%rowtype;
  v_request public.player_recovery_requests%rowtype;
  v_code text := replace(extensions.gen_random_uuid()::text, '-', '') || replace(extensions.gen_random_uuid()::text, '-', '');
begin
  if p_command_id is null then raise exception 'COMMAND_ID_REQUIRED' using errcode = 'P0001'; end if;
  select g.* into v_game from public.games g
    where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  select p.* into v_player from public.players p
    where p.id = p_player_id and p.game_id = v_game.id;
  if not found then raise exception 'PLAYER_NOT_FOUND' using errcode = 'P0001'; end if;
  if exists (select 1 from public.player_recovery_requests r
    where r.game_id = v_game.id and r.player_id = v_player.id
      and r.status in ('CHALLENGE_CREATED', 'REQUESTED') and r.expires_at > now()) then
    raise exception 'RECOVERY_ALREADY_PENDING' using errcode = 'P0001';
  end if;
  insert into public.player_recovery_requests(
    game_id, player_id, previous_auth_user_id, created_by, challenge_digest, command_id, expires_at
  ) values (
    v_game.id, v_player.id, v_player.auth_user_id, v_staff_id,
    md5(v_code), p_command_id, now() + interval '5 minutes'
  ) returning * into v_request;
  return query select v_request.id, v_game.code, v_player.id, v_player.nickname, v_request.expires_at, v_code;
exception when unique_violation then
  raise exception 'RECOVERY_ALREADY_PENDING' using errcode = 'P0001';
end;
$$;

create or replace function public.create_player_recovery_challenge(
  game_code text, player_id uuid, command_id uuid
)
returns table(request_id uuid, game_code text, player_id uuid, nickname text, expires_at timestamptz, challenge_code text)
language sql security invoker as $$
  select * from private.create_player_recovery_challenge_impl($1, $2, $3);
$$;

create or replace function private.request_player_recovery_impl(p_game_code text, p_challenge_code text)
returns table(request_id uuid, game_code text, player_id uuid, status text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_request public.player_recovery_requests%rowtype;
  v_code text := btrim(coalesce(p_challenge_code, ''));
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  if char_length(v_code) < 32 then raise exception 'RECOVERY_CODE_INVALID' using errcode = 'P0001'; end if;
  select r.* into v_request
    from public.player_recovery_requests r
    join public.games g on g.id = r.game_id
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')))
     and r.challenge_digest = md5(v_code)
   for update;
  if not found then raise exception 'RECOVERY_CODE_INVALID' using errcode = 'P0001'; end if;
  if v_request.expires_at <= now() then
    update public.player_recovery_requests set status = 'EXPIRED' where id = v_request.id;
    raise exception 'RECOVERY_CODE_EXPIRED' using errcode = 'P0001';
  end if;
  if v_request.status = 'APPROVED' then raise exception 'RECOVERY_ALREADY_USED' using errcode = 'P0001'; end if;
  if v_request.status not in ('CHALLENGE_CREATED', 'REQUESTED') then raise exception 'RECOVERY_NOT_AVAILABLE' using errcode = 'P0001'; end if;
  if v_request.replacement_auth_user_id is not null and v_request.replacement_auth_user_id <> auth.uid() then
    raise exception 'RECOVERY_CODE_BOUND' using errcode = 'P0001';
  end if;
  update public.player_recovery_requests
     set replacement_auth_user_id = auth.uid(), status = 'REQUESTED', requested_at = coalesce(requested_at, now())
   where id = v_request.id;
  return query select v_request.id, (select g.code from public.games g where g.id = v_request.game_id), v_request.player_id, 'REQUESTED'::text, v_request.expires_at;
end;
$$;

create or replace function public.request_player_recovery(game_code text, challenge_code text)
returns table(request_id uuid, game_code text, player_id uuid, status text, expires_at timestamptz)
language sql security invoker as $$
  select * from private.request_player_recovery_impl($1, $2);
$$;

create or replace function private.approve_player_recovery_impl(p_request_id uuid)
returns table(request_id uuid, game_id uuid, player_id uuid, status text, approved_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_staff_id uuid := private.require_recovery_staff();
  v_request public.player_recovery_requests%rowtype;
  v_player public.players%rowtype;
begin
  select * into v_request from public.player_recovery_requests where id = p_request_id for update;
  if not found then raise exception 'RECOVERY_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_request.status = 'APPROVED' then
    return query select v_request.id, v_request.game_id, v_request.player_id, v_request.status, v_request.approved_at;
    return;
  end if;
  if v_request.status <> 'REQUESTED' or v_request.expires_at <= now() or v_request.replacement_auth_user_id is null then
    raise exception 'RECOVERY_NOT_READY' using errcode = 'P0001';
  end if;
  select p.* into v_player from public.players p where p.id = v_request.player_id and p.game_id = v_request.game_id for update;
  if not found or v_player.auth_user_id <> v_request.previous_auth_user_id then
    raise exception 'RECOVERY_IDENTITY_CHANGED' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.players p where p.game_id = v_request.game_id and p.auth_user_id = v_request.replacement_auth_user_id) then
    raise exception 'RECOVERY_REPLACEMENT_ALREADY_JOINED' using errcode = 'P0001';
  end if;
  update public.players set auth_user_id = v_request.replacement_auth_user_id, updated_at = now()
   where id = v_player.id and auth_user_id = v_request.previous_auth_user_id;
  update public.player_recovery_requests as r
     set status = 'APPROVED', approved_by = v_staff_id, approved_at = now()
   where r.id = v_request.id and r.status = 'REQUESTED';
  if not found then raise exception 'RECOVERY_CONCURRENT' using errcode = 'P0001'; end if;
  return query select v_request.id, v_request.game_id, v_request.player_id, 'APPROVED'::text, now();
end;
$$;

create or replace function public.approve_player_recovery(request_id uuid)
returns table(request_id uuid, game_id uuid, player_id uuid, status text, approved_at timestamptz)
language sql security invoker as $$
  select * from private.approve_player_recovery_impl($1);
$$;

create or replace function private.list_player_recovery_requests_impl(p_game_code text)
returns table(request_id uuid, player_id uuid, nickname text, table_number integer, seat_number integer, status text, expires_at timestamptz, requested_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_recovery_staff();
  return query select r.id, p.id, p.nickname, gt.table_number, p.seat_number, r.status, r.expires_at, r.requested_at
    from public.player_recovery_requests r
    join public.games g on g.id = r.game_id
    join public.players p on p.id = r.player_id and p.game_id = r.game_id
    join public.game_tables gt on gt.id = p.table_id and gt.game_id = p.game_id
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')))
   order by r.created_at desc;
end;
$$;

create or replace function public.list_player_recovery_requests(game_code text)
returns table(request_id uuid, player_id uuid, nickname text, table_number integer, seat_number integer, status text, expires_at timestamptz, requested_at timestamptz)
language sql security invoker as $$ select * from private.list_player_recovery_requests_impl($1); $$;

revoke all on function private.require_recovery_staff(), private.create_player_recovery_challenge_impl(text, uuid, uuid), private.request_player_recovery_impl(text, text), private.approve_player_recovery_impl(uuid), private.list_player_recovery_requests_impl(text) from public, anon, authenticated;
grant execute on function private.require_recovery_staff(), private.create_player_recovery_challenge_impl(text, uuid, uuid), private.request_player_recovery_impl(text, text), private.approve_player_recovery_impl(uuid), private.list_player_recovery_requests_impl(text) to authenticated;
revoke all on function public.create_player_recovery_challenge(text, uuid, uuid), public.request_player_recovery(text, text), public.approve_player_recovery(uuid), public.list_player_recovery_requests(text) from public, anon;
grant execute on function public.create_player_recovery_challenge(text, uuid, uuid), public.request_player_recovery(text, text), public.approve_player_recovery(uuid), public.list_player_recovery_requests(text) to authenticated;
