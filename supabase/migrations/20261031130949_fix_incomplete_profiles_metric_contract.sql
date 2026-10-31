-- Milestone 0.4B: report roster players missing Quick Profile.
-- Keep RPC shape stable for Control Room; correct metric semantics only.
create or replace function private.get_role_selection_status_impl(p_game_code text)
returns table(session_id uuid,status text,selection_role text,attempt_count integer,pending_expires_at timestamptz,incomplete_profiles integer,blocked_reason text)
language plpgsql security definer set search_path='' as $$
declare v_game uuid;
begin
  perform private.role_selection_staff_id();
  select g.id into v_game
    from public.games g
   where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,'')));
  if v_game is null then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  return query
    select s.id,
           s.status,
           case when s.status='SELECTING_LIAR' then 'liar'
                when s.status='SELECTING_ACCOMPLICE' then 'accomplice'
                else null end,
           count(o.id)::integer,
           max(o.expires_at) filter(where o.status='PENDING'),
           (select count(*)::integer
              from public.players p
              left join public.player_game_profiles prof
                on prof.game_id=p.game_id and prof.player_id=p.id
             where p.game_id=s.game_id and prof.player_id is null),
           s.blocked_reason
      from public.role_selection_sessions s
      left join public.role_selection_offers o on o.session_id=s.id
     where s.game_id=v_game
     group by s.id
     order by s.started_at desc
     limit 1;
end; $$;
revoke all on function private.get_role_selection_status_impl(text) from public,anon,authenticated;
grant execute on function private.get_role_selection_status_impl(text) to authenticated;
