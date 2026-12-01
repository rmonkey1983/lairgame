-- The table pulse measures conversation in the current act only:
-- confirming a secret role is not table activity, and activity from the
-- previous act must not make a fresh act look "in fermento" on the room screen.
create or replace function private.table_pulse(p_game_id uuid, p_table_id uuid, p_window interval)
returns numeric language plpgsql stable security definer set search_path = '' as $$
declare
  v_players integer;
  v_signals integer;
  v_since timestamptz;
begin
  select count(*)::integer into v_players from public.players p where p.game_id = p_game_id and p.table_id = p_table_id;
  if v_players = 0 then return null; end if;
  select greatest(now() - p_window, coalesce(g.narrative_phase_changed_at, now() - p_window)) into v_since
    from public.games g where g.id = p_game_id;
  v_since := coalesce(v_since, now() - p_window);
  select
    (select count(*) from public.game_table_theory_history h where h.game_id = p_game_id and h.game_table_id = p_table_id and h.created_at >= v_since)
  + (select count(*) from public.brain_missions m join public.players p on p.id = m.player_id where p.game_id = p_game_id and p.table_id = p_table_id and m.acknowledged_at >= v_since)
  + (select count(*) from public.game_final_scoring_answers a join public.players p on p.id = a.voter_player_id and p.game_id = a.game_id where a.game_id = p_game_id and p.table_id = p_table_id and a.updated_at >= v_since)
  into v_signals;
  return round(least(1, v_signals::numeric / v_players), 2);
end;
$$;
revoke all on function private.table_pulse(uuid, uuid, interval) from public, anon, authenticated;
grant execute on function private.table_pulse(uuid, uuid, interval) to authenticated;
