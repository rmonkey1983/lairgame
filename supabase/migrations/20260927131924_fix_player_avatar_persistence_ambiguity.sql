-- Fix avatar association persistence without changing the Player contract.
-- The original function used an unqualified conflict target whose names also
-- exist as RETURNS TABLE variables (PostgreSQL 42702).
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
  select g.id into v_game_id
    from public.games as g
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if v_game_id is null then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  select p.id into v_player_id
    from public.players as p
   where p.game_id = v_game_id and p.auth_user_id = auth.uid();
  if v_player_id is null then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  if v_path <> v_game_id::text || '/' || v_player_id::text || '/avatar.webp' then
    raise exception 'AVATAR_PATH_INVALID' using errcode = 'P0001';
  end if;

  return query
    insert into public.player_game_avatars as pga (game_id, player_id, avatar_path)
    values (v_game_id, v_player_id, v_path)
    on conflict on constraint player_game_avatars_pkey
    do update set avatar_path = excluded.avatar_path, updated_at = pg_catalog.now()
    returning pga.game_id, pga.player_id, pga.avatar_path, pga.updated_at;
end;
$$;

revoke all on function private.save_my_player_avatar_impl(text, text) from public, anon, authenticated;
grant execute on function private.save_my_player_avatar_impl(text, text) to authenticated;
