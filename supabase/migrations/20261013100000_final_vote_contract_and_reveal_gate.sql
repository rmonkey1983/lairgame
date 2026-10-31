-- Final-vote runtime contract is explicit per game.
-- Existing games keep the Player submit_final_vote contract. V2 games opt in
-- explicitly; package presence alone must not change the runtime contract.
alter table public.games
  add column final_vote_contract text not null default 'submit_final_vote';

alter table public.games
  add constraint games_final_vote_contract_check
  check (final_vote_contract in ('submit_final_vote', 'final_theory_v2'));

create or replace function private.load_staff_final_vote_progress_impl(p_game_code text)
returns table(submitted integer, eligible integer, locked boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_submitted integer;
  v_eligible integer;
begin
  if auth.uid() is null
     or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is true
     or not exists (
       select 1 from public.staff_members s
       where s.auth_user_id = auth.uid() and s.active = true
     ) then
    raise exception 'STAFF_AUTH_REQUIRED' using errcode = 'P0001';
  end if;

  select g.* into v_game
  from public.games g
  where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;

  select count(*)::integer into v_eligible
  from public.players p where p.game_id = v_game.id;

  if v_game.final_vote_contract = 'final_theory_v2' then
    select count(distinct t.voter_player_id)::integer into v_submitted
    from public.game_final_theories_v2 t
    join public.players p on p.id = t.voter_player_id and p.game_id = v_game.id
    where t.game_id = v_game.id;
  else
    select count(distinct v.voter_player_id)::integer into v_submitted
    from public.game_final_votes v
    join public.players p on p.id = v.voter_player_id and p.game_id = v_game.id
    where v.session_id = v_game.id;
  end if;

  return query select v_submitted, v_eligible, v_game.final_vote_locked_at is not null;
end;
$$;

revoke all on function private.load_staff_final_vote_progress_impl(text) from public, anon, authenticated;
grant execute on function private.load_staff_final_vote_progress_impl(text) to authenticated;

create or replace function private.transition_game_narrative_phase_impl(
  p_game_code text, p_expected_phase text, p_target_phase text, p_command_id uuid
) returns table(game_id uuid, game_code text, previous_phase text, phase text, command_id uuid, changed_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_staff_id uuid;
  v_audit public.game_narrative_phase_commands%rowtype;
  v_code text := upper(btrim(coalesce(p_game_code, '')));
  v_expected text := lower(btrim(coalesce(p_expected_phase, '')));
  v_target text := lower(btrim(coalesce(p_target_phase, '')));
  v_target_mission_phase text;
  v_eligible integer;
  v_submitted integer;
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
  if not ((v_expected = 'lobby' and v_target = 'role_reveal') or (v_expected = 'role_reveal' and v_target = 'briefing') or
          (v_expected = 'briefing' and v_target = 'discovery') or (v_expected = 'discovery' and v_target = 'comparison') or
          (v_expected = 'comparison' and v_target = 'pressure') or (v_expected = 'pressure' and v_target = 'deliberation') or
          (v_expected = 'deliberation' and v_target = 'final_vote') or (v_expected = 'final_vote' and v_target = 'reveal')) then
    raise exception 'INVALID_PHASE_TRANSITION' using errcode = 'P0001';
  end if;

  if v_expected = 'final_vote' and v_target = 'reveal' then
    select count(*)::integer into v_eligible from public.players p where p.game_id = v_game.id;
    if v_game.final_vote_contract = 'final_theory_v2' then
      select count(distinct t.voter_player_id)::integer into v_submitted
      from public.game_final_theories_v2 t join public.players p on p.id = t.voter_player_id and p.game_id = v_game.id
      where t.game_id = v_game.id;
    else
      select count(distinct v.voter_player_id)::integer into v_submitted
      from public.game_final_votes v join public.players p on p.id = v.voter_player_id and p.game_id = v_game.id
      where v.session_id = v_game.id;
    end if;
    if v_submitted < v_eligible then
      raise exception 'FINAL_VOTE_INCOMPLETE' using errcode = 'P0001', detail = format('submitted=%s eligible=%s', v_submitted, v_eligible);
    end if;
  end if;

  v_target_mission_phase := private.mission_phase_for_narrative(v_target);
  update public.brain_missions as m set status = 'EXPIRED', outcome_at = now(), outcome_reason = 'PHASE_ENDED'
   where m.session_id = v_game.id and m.status = 'ACTIVE' and m.phase <> v_target_mission_phase;
  update public.games set narrative_phase = v_target, updated_at = now() where id = v_game.id;
  insert into public.game_narrative_phase_commands(command_id, game_id, staff_member_id, from_phase, to_phase)
  values (p_command_id, v_game.id, v_staff_id, v_expected, v_target) returning created_at into v_audit.created_at;
  return query select v_game.id, v_game.code, v_expected, v_target, p_command_id, v_audit.created_at;
end;
$$;

revoke all on function private.transition_game_narrative_phase_impl(text,text,text,uuid) from public, anon;
grant execute on function private.transition_game_narrative_phase_impl(text,text,text,uuid) to authenticated;
