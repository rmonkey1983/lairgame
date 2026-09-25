-- v0.63: Staff-safe aggregate progress for the authoritative final vote.
-- The eligible voter set is the same roster used by submit_final_vote and the
-- existing Staff final-voting projection: every Player row in the Game.

create or replace function private.load_staff_final_vote_progress_impl(p_game_code text)
returns table(submitted integer, eligible integer, locked boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game_id uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is true then
    raise exception 'STAFF_AUTH_REQUIRED' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.staff_members s
    where s.auth_user_id = auth.uid() and s.active = true
  ) then
    raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001';
  end if;

  select g.id into v_game_id
  from public.games g
  where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;

  return query
  select
    (select count(distinct v.voter_player_id)::integer
       from public.game_final_votes v
       join public.players vp on vp.id = v.voter_player_id and vp.game_id = v.session_id
      where v.session_id = v_game_id),
    (select count(*)::integer from public.players p where p.game_id = v_game_id),
    (select g.final_vote_locked_at is not null from public.games g where g.id = v_game_id);
end;
$$;

revoke all on function private.load_staff_final_vote_progress_impl(text) from public, anon, authenticated;
grant execute on function private.load_staff_final_vote_progress_impl(text) to authenticated;

create or replace function public.load_staff_final_vote_progress(game_code text)
returns table(submitted integer, eligible integer, locked boolean)
language sql
security invoker
as $$ select * from private.load_staff_final_vote_progress_impl($1); $$;

revoke execute on function public.load_staff_final_vote_progress(text) from public, anon, authenticated;
grant execute on function public.load_staff_final_vote_progress(text) to authenticated;
