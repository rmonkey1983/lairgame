-- Liar Brain reads what the Players actually do: every saved table theory and every
-- final vote becomes a "who suspects whom" signal. Staff only, read only, no free text.
create function private.load_staff_brain_player_signals_impl(p_game_code text)
returns table(signal_id text, signal_kind text, actor_player_id uuid, target_player_id uuid, confidence text, narrative_phase text, occurred_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_game_id uuid;
  v_phase text;
begin
  perform private.require_active_staff();
  select g.id, g.narrative_phase into v_game_id, v_phase
    from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if v_game_id is null then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  return query
  select x.signal_id, x.signal_kind, x.actor_player_id, x.target_player_id, x.confidence, x.narrative_phase, x.occurred_at
    from (
      select 'theory:' || h.id::text as signal_id, 'TABLE_THEORY'::text as signal_kind, h.created_by_player_id as actor_player_id,
             h.suspected_player_id as target_player_id, h.confidence, h.phase as narrative_phase, h.created_at as occurred_at
        from public.game_table_theory_history h
       where h.game_id = v_game_id
      union all
      select 'vote:' || v.voter_player_id::text, 'FINAL_VOTE', v.voter_player_id, v.target_player_id, v.confidence, 'final_vote', v.updated_at
        from public.game_final_votes v
       where v.session_id = v_game_id
    ) x
   order by x.occurred_at, x.signal_id;
end;
$$;
revoke all on function private.load_staff_brain_player_signals_impl(text) from public, anon, authenticated;
grant execute on function private.load_staff_brain_player_signals_impl(text) to authenticated;

create function public.load_staff_brain_player_signals(game_code text)
returns table(signal_id text, signal_kind text, actor_player_id uuid, target_player_id uuid, confidence text, narrative_phase text, occurred_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select * from private.load_staff_brain_player_signals_impl(game_code);
$$;
revoke all on function public.load_staff_brain_player_signals(text) from public, anon;
grant execute on function public.load_staff_brain_player_signals(text) to authenticated;
