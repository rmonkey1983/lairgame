-- Optional Player-only avatar persistence. The image is a private Storage
-- object; this table stores only its game-scoped path, never image data.
create table public.player_game_avatars (
  game_id uuid not null references public.games(id) on delete restrict,
  player_id uuid not null,
  avatar_path text not null check (char_length(avatar_path) between 1 and 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (game_id, player_id),
  foreign key (game_id, player_id) references public.players(game_id, id) on delete restrict
);

create index player_game_avatars_game_idx on public.player_game_avatars (game_id);
alter table public.player_game_avatars enable row level security;
revoke all on table public.player_game_avatars from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('player-avatars', 'player-avatars', false, 300000, array['image/webp']::text[])
on conflict (id) do update set public = false, file_size_limit = 300000, allowed_mime_types = array['image/webp']::text[];

create or replace function private.can_access_player_avatar(p_game_id uuid, p_player_id uuid)
returns boolean
language sql security definer set search_path = ''
as $$
  select exists (
    select 1 from public.staff_members s
    where s.auth_user_id = auth.uid() and s.active = true
  ) or exists (
    select 1 from public.players viewer
    join public.players target on target.game_id = viewer.game_id
    where viewer.auth_user_id = auth.uid()
      and target.game_id = p_game_id
      and target.id = p_player_id
  );
$$;
revoke all on function private.can_access_player_avatar(uuid, uuid) from public, anon, authenticated;
grant execute on function private.can_access_player_avatar(uuid, uuid) to authenticated;

create or replace function private.can_write_player_avatar(p_game_id uuid, p_player_id uuid)
returns boolean
language sql security definer set search_path = ''
as $$
  select exists (
    select 1 from public.players p
    where p.game_id = p_game_id and p.id = p_player_id and p.auth_user_id = auth.uid()
  );
$$;
revoke all on function private.can_write_player_avatar(uuid, uuid) from public, anon, authenticated;
grant execute on function private.can_write_player_avatar(uuid, uuid) to authenticated;

create policy player_avatar_insert_own
on storage.objects for insert to authenticated
with check (
  bucket_id = 'player-avatars'
  and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
  and (storage.foldername(name))[2] ~* '^[0-9a-f-]{36}$'
  and (storage.filename(name) = 'avatar.webp')
  and private.can_write_player_avatar(((storage.foldername(name))[1])::uuid, ((storage.foldername(name))[2])::uuid)
);

create policy player_avatar_update_own
on storage.objects for update to authenticated
using (
  bucket_id = 'player-avatars'
  and private.can_write_player_avatar(((storage.foldername(name))[1])::uuid, ((storage.foldername(name))[2])::uuid)
)
with check (
  bucket_id = 'player-avatars'
  and storage.filename(name) = 'avatar.webp'
  and private.can_write_player_avatar(((storage.foldername(name))[1])::uuid, ((storage.foldername(name))[2])::uuid)
);

create policy player_avatar_read_same_game
on storage.objects for select to authenticated
using (
  bucket_id = 'player-avatars'
  and (
    private.can_access_player_avatar(((storage.foldername(name))[1])::uuid, ((storage.foldername(name))[2])::uuid)
  )
);

create or replace function private.save_my_player_avatar_impl(
  p_game_code text,
  p_avatar_path text
)
returns table(game_id uuid, player_id uuid, avatar_path text, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_game_id uuid;
  v_player_id uuid;
  v_path text := btrim(coalesce(p_avatar_path, ''));
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  if v_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/avatar\.webp$' then
    raise exception 'AVATAR_PATH_INVALID' using errcode = 'P0001';
  end if;
  select g.id into v_game_id from public.games g
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if v_game_id is null then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  select p.id into v_player_id from public.players p
   where p.game_id = v_game_id and p.auth_user_id = auth.uid();
  if v_player_id is null then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  if v_path <> v_game_id::text || '/' || v_player_id::text || '/avatar.webp' then
    raise exception 'AVATAR_PATH_INVALID' using errcode = 'P0001';
  end if;
  return query
    insert into public.player_game_avatars(game_id, player_id, avatar_path)
    values (v_game_id, v_player_id, v_path)
    on conflict (game_id, player_id) do update set avatar_path = excluded.avatar_path, updated_at = now()
    returning player_game_avatars.game_id, player_game_avatars.player_id, player_game_avatars.avatar_path, player_game_avatars.updated_at;
end;
$$;
revoke all on function private.save_my_player_avatar_impl(text, text) from public, anon, authenticated;
grant execute on function private.save_my_player_avatar_impl(text, text) to authenticated;

create or replace function public.save_my_player_avatar(game_code text, avatar_path text)
returns table(game_id uuid, player_id uuid, avatar_path text, updated_at timestamptz)
language sql security invoker as $$ select * from private.save_my_player_avatar_impl($1, $2); $$;
revoke all on function public.save_my_player_avatar(text, text) from public, anon, authenticated;
grant execute on function public.save_my_player_avatar(text, text) to authenticated;

create or replace function private.load_my_player_avatars_impl(p_game_code text)
returns table(player_id uuid, display_name text, table_number integer, avatar_path text)
language plpgsql security definer set search_path = '' as $$
declare v_game_id uuid; v_viewer_id uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  select g.id into v_game_id from public.games g
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if v_game_id is null then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  select p.id into v_viewer_id from public.players p where p.game_id = v_game_id and p.auth_user_id = auth.uid();
  if v_viewer_id is null then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  return query
    select p.id, p.nickname, gt.table_number, a.avatar_path
      from public.players p
      left join public.game_tables gt on gt.id = p.table_id and gt.game_id = p.game_id
      left join public.player_game_avatars a on a.game_id = p.game_id and a.player_id = p.id
     where p.game_id = v_game_id
     order by p.nickname, p.id;
end;
$$;
revoke all on function private.load_my_player_avatars_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_player_avatars_impl(text) to authenticated;

create or replace function public.load_my_player_avatars(game_code text)
returns table(player_id uuid, display_name text, table_number integer, avatar_path text)
language sql security invoker as $$ select * from private.load_my_player_avatars_impl($1); $$;
revoke all on function public.load_my_player_avatars(text) from public, anon, authenticated;
grant execute on function public.load_my_player_avatars(text) to authenticated;
