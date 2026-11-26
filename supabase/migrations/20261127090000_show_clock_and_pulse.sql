-- Show dal vivo: a shared act clock, room-screen audio settings and a per-table "polso".
-- The pulse uses only activity the game already records, aggregated per table:
-- never per-person values, never microphone, camera or position.

-- 1. Phase clock and stage audio settings ------------------------------------------------
alter table public.games
  add column narrative_phase_changed_at timestamptz not null default now(),
  add column stage_audio_volume numeric not null default 0.8 check (stage_audio_volume between 0 and 1),
  add column stage_audio_muted boolean not null default false;

create function private.stamp_narrative_phase_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.narrative_phase is distinct from old.narrative_phase then
    new.narrative_phase_changed_at := now();
  end if;
  return new;
end;
$$;
revoke all on function private.stamp_narrative_phase_change() from public, anon, authenticated;
create trigger games_stamp_narrative_phase_change before update of narrative_phase on public.games
  for each row execute function private.stamp_narrative_phase_change();

-- 2. Pulse --------------------------------------------------------------------------------
create function private.table_pulse(p_game_id uuid, p_table_id uuid, p_window interval)
returns numeric language plpgsql stable security definer set search_path = '' as $$
declare
  v_players integer;
  v_signals integer;
  v_since timestamptz := now() - p_window;
begin
  select count(*)::integer into v_players from public.players p where p.game_id = p_game_id and p.table_id = p_table_id;
  if v_players = 0 then return null; end if;
  select
    (select count(*) from public.game_table_theory_history h where h.game_id = p_game_id and h.game_table_id = p_table_id and h.created_at >= v_since)
  + (select count(*) from public.brain_missions m join public.players p on p.id = m.player_id where p.game_id = p_game_id and p.table_id = p_table_id and m.acknowledged_at >= v_since)
  + (select count(*) from public.game_role_acknowledgements k join public.players p on p.id = k.player_id where k.game_id = p_game_id and p.table_id = p_table_id and k.acknowledged_at >= v_since)
  + (select count(*) from public.game_final_scoring_answers a join public.players p on p.id = a.voter_player_id and p.game_id = a.game_id where a.game_id = p_game_id and p.table_id = p_table_id and a.updated_at >= v_since)
  into v_signals;
  return round(least(1, v_signals::numeric / v_players), 2);
end;
$$;
revoke all on function private.table_pulse(uuid, uuid, interval) from public, anon, authenticated;
grant execute on function private.table_pulse(uuid, uuid, interval) to authenticated;

create function private.load_my_game_pulse_impl(p_game_code text)
returns table(narrative_phase text, phase_changed_at timestamptz, server_now timestamptz, arrived_count integer, room_pulse numeric, table_number integer, table_pulse numeric)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_player public.players%rowtype;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  select p.* into v_player from public.players p where p.game_id = v_game.id and p.auth_user_id = auth.uid();
  if not found then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  return query select
    v_game.narrative_phase,
    v_game.narrative_phase_changed_at,
    now(),
    (select count(*)::integer from public.players p where p.game_id = v_game.id),
    (select round(avg(x.pulse), 2) from (select private.table_pulse(v_game.id, gt.id, interval '5 minutes') pulse from public.game_tables gt where gt.game_id = v_game.id) x where x.pulse is not null),
    (select gt.table_number from public.game_tables gt where gt.id = v_player.table_id),
    private.table_pulse(v_game.id, v_player.table_id, interval '5 minutes');
end;
$$;
revoke all on function private.load_my_game_pulse_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_game_pulse_impl(text) to authenticated;
create function public.load_my_game_pulse(game_code text)
returns table(narrative_phase text, phase_changed_at timestamptz, server_now timestamptz, arrived_count integer, room_pulse numeric, table_number integer, table_pulse numeric)
language sql security invoker as $$ select * from private.load_my_game_pulse_impl($1); $$;
revoke execute on function public.load_my_game_pulse(text) from public, anon, authenticated;
grant execute on function public.load_my_game_pulse(text) to authenticated;

create function private.require_active_staff()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v_staff_id uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  select s.id into v_staff_id from public.staff_members s where s.auth_user_id = auth.uid() and s.active;
  if v_staff_id is null then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  return v_staff_id;
end;
$$;
revoke all on function private.require_active_staff() from public, anon, authenticated;
grant execute on function private.require_active_staff() to authenticated;

create function private.load_staff_room_pulse_impl(p_game_code text)
returns table(table_number integer, pulse numeric, narrative_phase text, phase_changed_at timestamptz, server_now timestamptz, arrived_count integer, delivered_evidence_count integer, stage_audio_volume numeric, stage_audio_muted boolean)
language plpgsql security definer set search_path = '' as $$
declare v_game public.games%rowtype;
begin
  perform private.require_active_staff();
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  return query select
    gt.table_number,
    private.table_pulse(v_game.id, gt.id, interval '5 minutes'),
    v_game.narrative_phase,
    v_game.narrative_phase_changed_at,
    now(),
    (select count(*)::integer from public.players p where p.game_id = v_game.id),
    (select count(*)::integer from public.player_evidence_deliveries d where d.game_id = v_game.id),
    v_game.stage_audio_volume,
    v_game.stage_audio_muted
  from public.game_tables gt where gt.game_id = v_game.id order by gt.table_number;
end;
$$;
revoke all on function private.load_staff_room_pulse_impl(text) from public, anon, authenticated;
grant execute on function private.load_staff_room_pulse_impl(text) to authenticated;
create function public.load_staff_room_pulse(game_code text)
returns table(table_number integer, pulse numeric, narrative_phase text, phase_changed_at timestamptz, server_now timestamptz, arrived_count integer, delivered_evidence_count integer, stage_audio_volume numeric, stage_audio_muted boolean)
language sql security invoker as $$ select * from private.load_staff_room_pulse_impl($1); $$;
revoke execute on function public.load_staff_room_pulse(text) from public, anon, authenticated;
grant execute on function public.load_staff_room_pulse(text) to authenticated;

-- 3. Stage audio command --------------------------------------------------------------------
create function private.set_stage_audio_impl(p_game_code text, p_volume numeric, p_muted boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_game_id uuid;
begin
  perform private.require_active_staff();
  if p_volume is null or p_volume < 0 or p_volume > 1 or p_muted is null then raise exception 'INVALID_STAGE_AUDIO' using errcode = 'P0001'; end if;
  update public.games g set stage_audio_volume = p_volume, stage_audio_muted = p_muted, updated_at = now()
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, ''))) returning g.id into v_game_id;
  if v_game_id is null then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  perform realtime.send(jsonb_build_object('kind', 'game_state_changed'), 'game_state_changed', 'game:' || v_game_id::text, true);
end;
$$;
revoke all on function private.set_stage_audio_impl(text, numeric, boolean) from public, anon, authenticated;
grant execute on function private.set_stage_audio_impl(text, numeric, boolean) to authenticated;
create function public.set_stage_audio(game_code text, volume numeric, muted boolean)
returns void language sql security invoker as $$ select private.set_stage_audio_impl($1, $2, $3); $$;
revoke execute on function public.set_stage_audio(text, numeric, boolean) from public, anon, authenticated;
grant execute on function public.set_stage_audio(text, numeric, boolean) to authenticated;
