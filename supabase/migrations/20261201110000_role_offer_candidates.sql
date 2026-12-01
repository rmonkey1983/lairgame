-- Role offers skip two dead ends found in the live multi-phone run:
-- 1. the Liar was offered to a Player alone at their table, so no same-table Accomplice
--    could ever be found and the selection blocked after the Liar had already accepted;
-- 2. Players the Regia marked absent still received private role offers.
-- Same scoring and ordering as before; only the candidate filter changes.
create or replace function private.create_next_role_offer(p_session_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_session public.role_selection_sessions%rowtype; v_role text; v_player uuid; v_attempt integer; v_offer uuid; v_now timestamptz := clock_timestamp();
begin
  select * into v_session from public.role_selection_sessions where id = p_session_id for update;
  if v_session.status not in ('SELECTING_LIAR','SELECTING_ACCOMPLICE') then return null; end if;
  v_role := case when v_session.status = 'SELECTING_LIAR' then 'liar' else 'accomplice' end;
  select p.id into v_player
    from public.players p
    left join public.player_game_profiles prof on prof.game_id = p.game_id and prof.player_id = p.id
   where p.game_id = v_session.game_id
     and p.table_id is not null and p.seat_number is not null
     and not exists (select 1 from public.game_player_exclusions x where x.game_id = p.game_id and x.player_id = p.id)
     and (v_role = 'liar' or (p.table_id = v_session.liar_table_id and p.id <> v_session.liar_player_id))
     and (v_role <> 'liar' or exists (
       select 1 from public.players q
        where q.game_id = p.game_id and q.table_id = p.table_id and q.id <> p.id and q.seat_number is not null
          and not exists (select 1 from public.game_player_exclusions x where x.game_id = q.game_id and x.player_id = q.id)))
     and not exists (select 1 from public.role_selection_offers o where o.session_id = v_session.id and o.role = v_role and o.player_id = p.id)
   order by
     ((case prof.social_style when 'expressive' then 4 when 'balanced' then 3 when 'observer' then 1 else 0 end) * 100
      + (case prof.participation_level when 'high' then 3 when 'medium' then 2 when 'low' then 1 else 0 end) * 10
      + (case prof.exposure_level when 'high' then 3 when 'medium' then 2 when 'low' then 1 else 0 end)) desc,
     pg_catalog.md5(v_session.id::text || p.id::text), p.id
   limit 1;
  if v_player is null then
    update public.role_selection_sessions set status = 'BLOCKED', blocked_reason = case when v_role = 'liar' then 'NO_LIAR_CANDIDATE' else 'NO_SAME_TABLE_ACCOMPLICE_CANDIDATE' end where id = v_session.id;
    return null;
  end if;
  select coalesce(max(o.attempt_number),0)+1 into v_attempt from public.role_selection_offers o where o.session_id = v_session.id and o.role = v_role;
  insert into public.role_selection_offers(session_id,game_id,player_id,role,suitability_score,profile_complete,offered_at,expires_at,attempt_number)
  select v_session.id,v_session.game_id,p.id,v_role,
    ((case prof.social_style when 'expressive' then 4 when 'balanced' then 3 when 'observer' then 1 else 0 end) * 100
     + (case prof.participation_level when 'high' then 3 when 'medium' then 2 when 'low' then 1 else 0 end) * 10
     + (case prof.exposure_level when 'high' then 3 when 'medium' then 2 when 'low' then 1 else 0 end)),
    (prof.player_id is not null), v_now, v_now + interval '30 seconds', v_attempt
    from public.players p left join public.player_game_profiles prof on prof.game_id=p.game_id and prof.player_id=p.id where p.id=v_player
  returning id into v_offer;
  perform realtime.send(jsonb_build_object('kind','role_offer_changed'),'role_offer_changed','player:'||v_player::text,true);
  perform realtime.send(jsonb_build_object('kind','game_state_changed'),'game_state_changed','game:'||v_session.game_id::text,true);
  return v_offer;
end; $$;
revoke all on function private.create_next_role_offer(uuid) from public, anon, authenticated;
