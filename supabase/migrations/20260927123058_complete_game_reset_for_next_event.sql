-- Complete a live game and prepare the same game code for a future event.
-- The archive is intentionally private and additive: live projections can be
-- cleared without losing the post-game material needed by Staff analytics.
create table public.game_postgame_archives (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete restrict,
  run_number integer not null check (run_number > 0),
  completed_at timestamptz not null default now(),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  unique (game_id, run_number)
);
create index game_postgame_archives_game_idx on public.game_postgame_archives(game_id, run_number desc);
alter table public.game_postgame_archives enable row level security;
revoke all on table public.game_postgame_archives from public, anon, authenticated;

create table public.game_completion_commands (
  game_id uuid not null references public.games(id) on delete restrict,
  command_id uuid not null,
  archive_id uuid not null references public.game_postgame_archives(id) on delete restrict,
  staff_member_id uuid not null references public.staff_members(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (game_id, command_id)
);
alter table public.game_completion_commands enable row level security;
revoke all on table public.game_completion_commands from public, anon, authenticated;

-- The locked truth is immutable during gameplay. This narrowly-scoped
-- transaction setting permits only the authoritative reset RPC to retire it
-- after its complete snapshot has been written.
create or replace function private.game_scenario_truth_immutable()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('app.allow_session_reset', true) = 'on' then return old; end if;
  if tg_op = 'DELETE' or old.status = 'LOCKED' then
    raise exception 'LOCKED_GAME_TRUTH_IMMUTABLE' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function private.complete_game_and_reset_impl(
  p_game_code text,
  p_command_id uuid
)
returns table(
  game_id uuid,
  game_code text,
  lifecycle text,
  narrative_phase text,
  archive_id uuid,
  run_number integer,
  command_id uuid,
  completed_at timestamptz
)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_staff_id uuid;
  v_existing public.game_completion_commands%rowtype;
  v_archive public.game_postgame_archives%rowtype;
  v_run integer;
  v_completed_at timestamptz := now();
  v_code text := upper(btrim(coalesce(p_game_code, '')));
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is true then raise exception 'STAFF_AUTH_REQUIRED' using errcode = 'P0001'; end if;
  select s.id into v_staff_id from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true;
  if v_staff_id is null then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  if v_code = '' or p_command_id is null then raise exception 'INVALID_COMMAND' using errcode = 'P0001'; end if;

  select g.* into v_game from public.games g where upper(btrim(g.code)) = v_code for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;

  select c.* into v_existing from public.game_completion_commands c where c.game_id = v_game.id and c.command_id = p_command_id;
  if found then
    select a.* into v_archive from public.game_postgame_archives a where a.id = v_existing.archive_id;
    return query select v_game.id, v_game.code, 'checkin_open'::text, 'lobby'::text, v_archive.id, v_archive.run_number, v_existing.command_id, v_archive.completed_at;
    return;
  end if;

  if v_game.lifecycle = 'checkin_open' and v_game.narrative_phase = 'lobby'
     and not exists (select 1 from public.players p where p.game_id = v_game.id) then
    select a.* into v_archive from public.game_postgame_archives a where a.game_id = v_game.id order by a.run_number desc limit 1;
    if v_archive.id is null then raise exception 'GAME_NOT_COMPLETABLE' using errcode = 'P0001'; end if;
    insert into public.game_completion_commands(game_id, command_id, archive_id, staff_member_id)
    values (v_game.id, p_command_id, v_archive.id, v_staff_id);
    return query select v_game.id, v_game.code, 'checkin_open'::text, 'lobby'::text, v_archive.id, v_archive.run_number, p_command_id, v_archive.completed_at;
    return;
  end if;

  if v_game.lifecycle not in ('live', 'paused') or v_game.narrative_phase <> 'reveal' then
    raise exception 'GAME_NOT_READY_TO_COMPLETE' using errcode = 'P0001';
  end if;
  select coalesce(max(a.run_number), 0) + 1 into v_run from public.game_postgame_archives a where a.game_id = v_game.id;

  insert into public.game_postgame_archives(game_id, run_number, completed_at, snapshot)
  values (
    v_game.id, v_run, v_completed_at,
    jsonb_build_object(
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

  perform pg_catalog.set_config('app.allow_session_reset', 'on', true);
  delete from public.game_scenario_truth where game_id = v_game.id;
  delete from public.brain_missions where session_id = v_game.id;
  delete from public.brain_proposal_executions where session_id = v_game.id;
  delete from public.brain_regia_proposals where session_id = v_game.id;
  delete from public.brain_events where session_id = v_game.id;
  delete from public.brain_trust_state where session_id = v_game.id;
  delete from public.brain_suspicion_state where session_id = v_game.id;
  delete from public.brain_snapshots where session_id = v_game.id;
  delete from public.brain_decision_history where session_id = v_game.id;
  delete from public.game_final_theories_v2 where game_id = v_game.id;
  delete from public.game_final_theory_v2_history where game_id = v_game.id;
  delete from public.game_final_votes where session_id = v_game.id;
  delete from public.game_table_theory_history where game_id = v_game.id;
  delete from public.player_game_feedback where game_id = v_game.id;
  delete from public.player_game_profiles where game_id = v_game.id;
  delete from public.player_game_avatars where game_id = v_game.id;
  delete from public.player_evidence_deliveries where game_id = v_game.id;
  delete from public.game_role_acknowledgements where game_id = v_game.id;
  delete from public.game_role_assignments where game_id = v_game.id;
  delete from public.players where game_id = v_game.id;

  update public.games set lifecycle = 'checkin_open', narrative_phase = 'lobby', final_vote_locked_at = null, updated_at = now() where id = v_game.id;
  insert into public.game_completion_commands(game_id, command_id, archive_id, staff_member_id) values (v_game.id, p_command_id, v_archive.id, v_staff_id);
  return query select v_game.id, v_game.code, 'checkin_open'::text, 'lobby'::text, v_archive.id, v_archive.run_number, p_command_id, v_archive.completed_at;
end;
$$;

revoke all on function private.complete_game_and_reset_impl(text, uuid) from public, anon, authenticated;
grant execute on function private.complete_game_and_reset_impl(text, uuid) to authenticated;

create or replace function public.complete_game_and_reset(game_code text, command_id uuid)
returns table(game_id uuid, game_code text, lifecycle text, narrative_phase text, archive_id uuid, run_number integer, command_id uuid, completed_at timestamptz)
language sql security invoker
as $$ select * from private.complete_game_and_reset_impl($1, $2); $$;
revoke all on function public.complete_game_and_reset(text, uuid) from public, anon, authenticated;
grant execute on function public.complete_game_and_reset(text, uuid) to authenticated;
