-- v0.60: Player-safe candidate projection for the existing authoritative vote.
-- This adds no vote storage and does not alter candidate eligibility rules: the
-- submit RPC remains the final authority and rejects self/cross-game targets.
create or replace function private.load_my_final_vote_candidates_impl(p_game_code text)
returns table(player_id uuid, display_name text)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_player_id uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;

  select g.* into v_game
    from public.games g
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_game.narrative_phase <> 'final_vote' then raise exception 'FINAL_VOTE_PHASE_REQUIRED' using errcode = 'P0001'; end if;

  select p.id into v_player_id
    from public.players p
   where p.game_id = v_game.id and p.auth_user_id = auth.uid();
  if v_player_id is null then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;

  return query
    select p.id, p.nickname
      from public.players p
     where p.game_id = v_game.id and p.id <> v_player_id
     order by p.nickname, p.id;
end; $$;
revoke all on function private.load_my_final_vote_candidates_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_final_vote_candidates_impl(text) to authenticated;

create or replace function public.load_my_final_vote_candidates(game_code text)
returns table(player_id uuid, display_name text)
language sql security invoker as $$
  select * from private.load_my_final_vote_candidates_impl($1);
$$;
revoke all on function public.load_my_final_vote_candidates(text) from public, anon, authenticated;
grant execute on function public.load_my_final_vote_candidates(text) to authenticated;
