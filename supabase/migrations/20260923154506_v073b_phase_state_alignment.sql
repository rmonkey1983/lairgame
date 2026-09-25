-- v0.73B: restore the active V1 phase graph after the later v0.64A
-- replacement recreated the removed Auction edge. Keep the authoritative
-- phase-expiry side effect; only the accepted state graph is corrected.

create or replace function private.transition_game_narrative_phase_impl(
  p_game_code text,
  p_expected_phase text,
  p_target_phase text,
  p_command_id uuid
) returns table(
  game_id uuid,
  game_code text,
  previous_phase text,
  phase text,
  command_id uuid,
  changed_at timestamptz
)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_staff_id uuid;
  v_audit public.game_narrative_phase_commands%rowtype;
  v_code text := upper(btrim(coalesce(p_game_code, '')));
  v_expected text := lower(btrim(coalesce(p_expected_phase, '')));
  v_target text := lower(btrim(coalesce(p_target_phase, '')));
  v_target_mission_phase text;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is true then raise exception 'STAFF_AUTH_REQUIRED' using errcode = 'P0001'; end if;
  select s.id into v_staff_id from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true;
  if not found then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  if p_command_id is null or v_code = '' then raise exception 'INVALID_COMMAND' using errcode = 'P0001'; end if;
  if v_expected not in ('lobby','role_reveal','briefing','discovery','comparison','pressure','deliberation','final_vote','reveal')
     or v_target not in ('lobby','role_reveal','briefing','discovery','comparison','pressure','deliberation','final_vote','reveal') then
    raise exception 'INVALID_PHASE' using errcode = 'P0001';
  end if;
  select g.* into v_game from public.games g where upper(btrim(g.code)) = v_code for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  select a.* into v_audit from public.game_narrative_phase_commands a where a.game_id = v_game.id and a.command_id = p_command_id;
  if found then
    if v_audit.from_phase <> v_expected or v_audit.to_phase <> v_target then raise exception 'CONFLICT' using errcode = 'P0001'; end if;
    return query select v_audit.game_id, v_game.code, v_audit.from_phase, v_audit.to_phase, v_audit.command_id, v_audit.created_at;
    return;
  end if;
  if v_game.lifecycle <> 'live' then raise exception 'GAME_NOT_LIVE' using errcode = 'P0001'; end if;
  if v_game.narrative_phase <> v_expected then raise exception 'STALE_GAME_STATE' using errcode = 'P0001'; end if;
  if not ((v_expected = 'lobby' and v_target = 'role_reveal') or
          (v_expected = 'role_reveal' and v_target = 'briefing') or
          (v_expected = 'briefing' and v_target = 'discovery') or
          (v_expected = 'discovery' and v_target = 'comparison') or
          (v_expected = 'comparison' and v_target = 'pressure') or
          (v_expected = 'pressure' and v_target = 'deliberation') or
          (v_expected = 'deliberation' and v_target = 'final_vote') or
          (v_expected = 'final_vote' and v_target = 'reveal')) then
    raise exception 'INVALID_PHASE_TRANSITION' using errcode = 'P0001';
  end if;
  v_target_mission_phase := private.mission_phase_for_narrative(v_target);
  update public.brain_missions as m
     set status = 'EXPIRED', outcome_at = now(), outcome_reason = 'PHASE_ENDED'
   where m.session_id = v_game.id and m.status = 'ACTIVE' and m.phase <> v_target_mission_phase;
  update public.games set narrative_phase = v_target, updated_at = now() where id = v_game.id;
  insert into public.game_narrative_phase_commands(command_id, game_id, staff_member_id, from_phase, to_phase)
  values (p_command_id, v_game.id, v_staff_id, v_expected, v_target)
  returning created_at into v_audit.created_at;
  return query select v_game.id, v_game.code, v_expected, v_target, p_command_id, v_audit.created_at;
end;
$$;

revoke all on function private.transition_game_narrative_phase_impl(text, text, text, uuid) from public, anon;
grant execute on function private.transition_game_narrative_phase_impl(text, text, text, uuid) to authenticated;
