-- Canonical end-of-session/reset command. Complete and manual Reset are
-- intent-specific wrappers over the same atomic archive + cleanup primitive.

alter table public.game_postgame_archives
  add column if not exists intent text not null default 'complete'
  check (intent in ('complete', 'reset'));

alter table public.game_completion_commands
  add column if not exists intent text not null default 'complete'
  check (intent in ('complete', 'reset'));

create policy player_avatar_delete_staff
on storage.objects for delete to authenticated
using (
  bucket_id = 'player-avatars'
  and exists (
    select 1 from public.staff_members s
    where s.auth_user_id = auth.uid() and s.active = true
  )
);

drop function if exists public.complete_game_and_reset(text, uuid);
drop function if exists private.complete_game_and_reset_impl(text, uuid);
drop function if exists public.reset_game_for_testing(text, uuid);
drop function if exists private.reset_game_for_testing_impl(text, uuid);

-- Session projections are deliberately removed in dependency order. In
-- particular, game_final_votes has two composite RESTRICT FKs to players;
-- deleting players first raises PostgreSQL 23503 and leaves the reset undone.
create or replace function private.delete_game_session_runtime(p_game_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.game_scenario_truth where game_id = p_game_id;
  delete from public.brain_missions where session_id = p_game_id;
  delete from public.brain_proposal_executions where session_id = p_game_id;
  delete from public.brain_regia_proposals where session_id = p_game_id;
  delete from public.brain_events where session_id = p_game_id;
  delete from public.brain_trust_state where session_id = p_game_id;
  delete from public.brain_suspicion_state where session_id = p_game_id;
  delete from public.brain_snapshots where session_id = p_game_id;
  delete from public.brain_decision_history where session_id = p_game_id;

  -- Final Vote and Final Theory are session projections, not the archive.
  delete from public.game_final_votes where session_id = p_game_id;
  delete from public.game_final_theories_v2 where game_id = p_game_id;
  delete from public.game_final_theory_v2_history where game_id = p_game_id;
  delete from public.game_table_theory_history where game_id = p_game_id;
  delete from public.player_game_feedback where game_id = p_game_id;
  delete from public.player_game_profiles where game_id = p_game_id;
  delete from public.player_game_avatars where game_id = p_game_id;
  delete from public.player_evidence_deliveries where game_id = p_game_id;
  delete from public.game_role_acknowledgements where game_id = p_game_id;
  delete from public.game_role_assignments where game_id = p_game_id;

  -- Only after every player-dependent runtime projection is gone.
  delete from public.players where game_id = p_game_id;
end;
$$;
revoke all on function private.delete_game_session_runtime(uuid) from public, anon, authenticated;
grant execute on function private.delete_game_session_runtime(uuid) to authenticated;

create or replace function private.prepare_game_for_next_event(
  p_game_code text,
  p_command_id uuid,
  p_intent text
)
returns table(
  game_id uuid,
  game_code text,
  lifecycle text,
  narrative_phase text,
  archive_id uuid,
  run_number integer,
  command_id uuid,
  completed_at timestamptz,
  avatar_paths text[]
)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_staff_id uuid;
  v_existing public.game_completion_commands%rowtype;
  v_archive public.game_postgame_archives%rowtype;
  v_run integer;
  v_completed_at timestamptz := now();
  v_avatar_paths text[] := '{}'::text[];
  v_code text := upper(btrim(coalesce(p_game_code, '')));
  v_intent text := lower(btrim(coalesce(p_intent, '')));
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is true then raise exception 'STAFF_AUTH_REQUIRED' using errcode = 'P0001'; end if;
  select s.id into v_staff_id
    from public.staff_members s
   where s.auth_user_id = auth.uid() and s.active = true;
  if v_staff_id is null then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  if v_code = '' or p_command_id is null or v_intent not in ('complete', 'reset') then
    raise exception 'INVALID_COMMAND' using errcode = 'P0001';
  end if;

  select g.* into v_game
    from public.games g
   where upper(btrim(g.code)) = v_code
   for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_intent = 'reset' and not v_game.reset_enabled then
    raise exception 'GAME_RESET_DISABLED' using errcode = 'P0001';
  end if;

  select c.* into v_existing
    from public.game_completion_commands c
   where c.game_id = v_game.id and c.command_id = p_command_id;
  if found then
    select a.* into v_archive
      from public.game_postgame_archives a
     where a.id = v_existing.archive_id;
    select coalesce(array_agg(value ->> 'avatar_path'), '{}'::text[])
      into v_avatar_paths
      from jsonb_array_elements(coalesce(v_archive.snapshot -> 'avatars', '[]'::jsonb));
    return query select v_game.id, v_game.code, 'checkin_open'::text,
      'lobby'::text, v_archive.id, v_archive.run_number,
      v_existing.command_id, v_archive.completed_at, v_avatar_paths;
    return;
  end if;

  if v_game.lifecycle = 'checkin_open'
     and v_game.narrative_phase = 'lobby'
     and not exists (select 1 from public.players p where p.game_id = v_game.id) then
    select a.* into v_archive
      from public.game_postgame_archives a
     where a.game_id = v_game.id
     order by a.run_number desc
     limit 1;
    if v_archive.id is null then
      raise exception 'GAME_NOT_COMPLETABLE' using errcode = 'P0001';
    end if;
    select coalesce(array_agg(value ->> 'avatar_path'), '{}'::text[])
      into v_avatar_paths
      from jsonb_array_elements(coalesce(v_archive.snapshot -> 'avatars', '[]'::jsonb));
    insert into public.game_completion_commands(game_id, command_id, archive_id, staff_member_id, intent)
    values (v_game.id, p_command_id, v_archive.id, v_staff_id, v_intent);
    return query select v_game.id, v_game.code, 'checkin_open'::text,
      'lobby'::text, v_archive.id, v_archive.run_number,
      p_command_id, v_archive.completed_at, v_avatar_paths;
    return;
  end if;

  if v_intent = 'complete'
     and (v_game.lifecycle not in ('live', 'paused') or v_game.narrative_phase <> 'reveal') then
    raise exception 'GAME_NOT_READY_TO_COMPLETE' using errcode = 'P0001';
  end if;

  select coalesce(max(a.run_number), 0) + 1
    into v_run
    from public.game_postgame_archives a
   where a.game_id = v_game.id;

  insert into public.game_postgame_archives(game_id, run_number, completed_at, intent, snapshot)
  values (
    v_game.id, v_run, v_completed_at, v_intent,
    jsonb_build_object(
      'intent', v_intent,
      'game', (select to_jsonb(g) from public.games g where g.id = v_game.id),
      'players', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at, x.id) from public.players x where x.game_id = v_game.id), '[]'::jsonb),
      'roles', coalesce((select jsonb_agg(to_jsonb(x) order by x.player_id) from public.game_role_assignments x where x.game_id = v_game.id), '[]'::jsonb),
      'roleAcknowledgements', coalesce((select jsonb_agg(to_jsonb(x) order by x.player_id) from public.game_role_acknowledgements x where x.game_id = v_game.id), '[]'::jsonb),
      'profiles', coalesce((select jsonb_agg(to_jsonb(x) order by x.player_id) from public.player_game_profiles x where x.game_id = v_game.id), '[]'::jsonb),
      'avatars', coalesce((select jsonb_agg(to_jsonb(x) order by x.player_id) from public.player_game_avatars x where x.game_id = v_game.id), '[]'::jsonb),
      'evidenceDeliveries', coalesce((select jsonb_agg(to_jsonb(x) order by x.delivered_sequence, x.id) from public.player_evidence_deliveries x where x.game_id = v_game.id), '[]'::jsonb),
      'tableTheory', coalesce((select jsonb_agg(to_jsonb(x) order by x.game_table_id, x.checkpoint, x.revision) from public.game_table_theory_history x where x.game_id = v_game.id), '[]'::jsonb),
      'finalVotes', coalesce((select jsonb_agg(to_jsonb(x) order by x.voter_player_id) from public.game_final_votes x where x.session_id = v_game.id), '[]'::jsonb),
      'finalTheory', coalesce((select jsonb_agg(to_jsonb(x) order by x.voter_player_id) from public.game_final_theories_v2 x where x.game_id = v_game.id), '[]'::jsonb),
      'finalTheoryHistory', coalesce((select jsonb_agg(to_jsonb(x) order by x.voter_player_id, x.revision) from public.game_final_theory_v2_history x where x.game_id = v_game.id), '[]'::jsonb),
      'feedback', coalesce((select jsonb_agg(to_jsonb(x) order by x.player_id) from public.player_game_feedback x where x.game_id = v_game.id), '[]'::jsonb),
      'scenarioTruth', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.game_scenario_truth x where x.game_id = v_game.id), '[]'::jsonb),
      'brainMissions', coalesce((select jsonb_agg(to_jsonb(x) order by x.activated_at, x.mission_id) from public.brain_missions x where x.session_id = v_game.id), '[]'::jsonb),
      'brainProposals', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at, x.proposal_id) from public.brain_regia_proposals x where x.session_id = v_game.id), '[]'::jsonb),
      'brainProposalExecutions', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at, x.execution_id) from public.brain_proposal_executions x where x.session_id = v_game.id), '[]'::jsonb),
      'brainEvents', coalesce((select jsonb_agg(to_jsonb(x) order by x.sequence) from public.brain_events x where x.session_id = v_game.id), '[]'::jsonb),
      'brainTrust', coalesce((select jsonb_agg(to_jsonb(x) order by x.source_player_id, x.target_player_id) from public.brain_trust_state x where x.session_id = v_game.id), '[]'::jsonb),
      'brainSuspicion', coalesce((select jsonb_agg(to_jsonb(x) order by x.source_player_id) from public.brain_suspicion_state x where x.session_id = v_game.id), '[]'::jsonb),
      'brainSnapshots', coalesce((select jsonb_agg(to_jsonb(x) order by x.sequence) from public.brain_snapshots x where x.session_id = v_game.id), '[]'::jsonb),
      'brainDecisions', coalesce((select jsonb_agg(to_jsonb(x) order by x.sequence) from public.brain_decision_history x where x.session_id = v_game.id), '[]'::jsonb),
      'phaseCommands', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.game_narrative_phase_commands x where x.game_id = v_game.id), '[]'::jsonb)
    )
  ) returning * into v_archive;

  select coalesce(array_agg(a.avatar_path order by a.player_id), '{}'::text[])
    into v_avatar_paths
    from public.player_game_avatars a
   where a.game_id = v_game.id;

  perform pg_catalog.set_config('app.allow_session_reset', 'on', true);
  perform private.delete_game_session_runtime(v_game.id);

  update public.games
     set lifecycle = 'checkin_open', narrative_phase = 'lobby',
         final_vote_locked_at = null, updated_at = now()
   where id = v_game.id;
  insert into public.game_completion_commands(game_id, command_id, archive_id, staff_member_id, intent)
  values (v_game.id, p_command_id, v_archive.id, v_staff_id, v_intent);
  return query select v_game.id, v_game.code, 'checkin_open'::text,
    'lobby'::text, v_archive.id, v_archive.run_number,
    p_command_id, v_archive.completed_at, v_avatar_paths;
end;
$$;

revoke all on function private.prepare_game_for_next_event(text, uuid, text) from public, anon, authenticated;
grant execute on function private.prepare_game_for_next_event(text, uuid, text) to authenticated;

create function private.complete_game_and_reset_impl(p_game_code text, p_command_id uuid)
returns table(game_id uuid, game_code text, lifecycle text, narrative_phase text, archive_id uuid, run_number integer, command_id uuid, completed_at timestamptz, avatar_paths text[])
language sql security definer set search_path = ''
as $$ select * from private.prepare_game_for_next_event($1, $2, 'complete'); $$;
revoke all on function private.complete_game_and_reset_impl(text, uuid) from public, anon, authenticated;
grant execute on function private.complete_game_and_reset_impl(text, uuid) to authenticated;

create function private.reset_game_for_testing_impl(p_game_code text, p_command_id uuid)
returns table(game_id uuid, game_code text, lifecycle text, narrative_phase text, command_id uuid, reset_at timestamptz, avatar_paths text[])
language sql security definer set search_path = ''
as $$ select game_id, game_code, lifecycle, narrative_phase, command_id, completed_at, avatar_paths from private.prepare_game_for_next_event($1, $2, 'reset'); $$;
revoke all on function private.reset_game_for_testing_impl(text, uuid) from public, anon, authenticated;
grant execute on function private.reset_game_for_testing_impl(text, uuid) to authenticated;

create function public.complete_game_and_reset(game_code text, command_id uuid)
returns table(game_id uuid, game_code text, lifecycle text, narrative_phase text, archive_id uuid, run_number integer, command_id uuid, completed_at timestamptz, avatar_paths text[])
language sql security invoker
as $$ select * from private.complete_game_and_reset_impl($1, $2); $$;
revoke all on function public.complete_game_and_reset(text, uuid) from public, anon, authenticated;
grant execute on function public.complete_game_and_reset(text, uuid) to authenticated;

create function public.reset_game_for_testing(game_code text, command_id uuid)
returns table(game_id uuid, game_code text, lifecycle text, narrative_phase text, command_id uuid, reset_at timestamptz, avatar_paths text[])
language sql security invoker
as $$ select * from private.reset_game_for_testing_impl($1, $2); $$;
revoke all on function public.reset_game_for_testing(text, uuid) from public, anon, authenticated;
grant execute on function public.reset_game_for_testing(text, uuid) to authenticated;
