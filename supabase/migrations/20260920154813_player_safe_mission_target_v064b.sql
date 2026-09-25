-- v0.64B: resolve Mission targets at the Player-safe projection boundary.
-- Runtime authority remains brain_missions; the Player never receives target IDs.

drop function private.load_my_player_missions_impl(text);
create function private.load_my_player_missions_impl(p_game_code text)
returns table(
  mission_id text,
  mission_type text,
  target_type text,
  target_display_name text,
  phase text,
  status text,
  acknowledged_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game_id uuid;
  v_phase text;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED';
  end if;

  select g.id, private.mission_phase_for_narrative(g.narrative_phase)
    into v_game_id, v_phase
    from public.games g
   where upper(g.code) = upper(btrim(p_game_code));

  if v_game_id is null then
    raise exception 'GAME_NOT_FOUND';
  end if;

  return query
    select m.mission_id,
           m.mission_type,
           case when target_player.id is null then null else 'PLAYER' end,
           target_player.nickname,
           m.phase,
           m.status,
           m.acknowledged_at
      from public.brain_missions m
      join public.players assigned_player
        on assigned_player.id = m.player_id
       and assigned_player.game_id = v_game_id
      left join public.players target_player
        on target_player.id = m.target_player_id
       and target_player.game_id = v_game_id
     where m.session_id = v_game_id
       and assigned_player.auth_user_id = auth.uid()
       and m.status = 'ACTIVE'
       and m.phase = v_phase
     order by m.activated_at asc, m.mission_id asc;
end;
$$;

revoke all on function private.load_my_player_missions_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_player_missions_impl(text) to authenticated;

drop function public.load_my_player_missions(text);
create function public.load_my_player_missions(game_code text)
returns table(
  mission_id text,
  mission_type text,
  target_type text,
  target_display_name text,
  phase text,
  status text,
  acknowledged_at timestamptz
)
language sql
security invoker
as $$
  select * from private.load_my_player_missions_impl($1);
$$;

revoke execute on function public.load_my_player_missions(text) from public, anon, authenticated;
grant execute on function public.load_my_player_missions(text) to authenticated;
