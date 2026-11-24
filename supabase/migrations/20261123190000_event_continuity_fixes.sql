-- Event continuity and integrity fixes found by the 2026-11-23 audit.
-- Additive: replaces function bodies, adds columns/tables/indexes, rewrites no
-- applied migration.

-- 1. Role selection is scoped to the current run --------------------------------
alter table public.role_selection_sessions add column if not exists run_closed_at timestamptz;
update public.role_selection_sessions
   set run_closed_at = coalesce(cancelled_at, completed_at, clock_timestamp())
 where run_closed_at is null
   and (status = 'CANCELLED' or (status = 'COMPLETED' and liar_player_id is null));

create or replace function private.cancel_active_role_selection(p_game_id uuid)
returns void language sql security definer set search_path='' as $$
  update public.role_selection_offers set status='CANCELLED',decided_at=clock_timestamp() where game_id=p_game_id and status='PENDING';
  update public.role_selection_sessions set status='CANCELLED',cancelled_at=clock_timestamp() where game_id=p_game_id and status in('SELECTING_LIAR','SELECTING_ACCOMPLICE','BLOCKED');
  update public.role_selection_sessions set run_closed_at=clock_timestamp() where game_id=p_game_id and run_closed_at is null;
$$;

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
     where s.game_id=v_game and s.run_closed_at is null
     group by s.id
     order by s.started_at desc
     limit 1;
end; $$;
-- A blocked selection can be restarted by Staff with fresh offers.
create or replace function private.start_role_selection_impl(p_game_code text,p_command_id uuid)
returns table(session_id uuid,status text,role text,attempt_count integer) language plpgsql security definer set search_path='' as $$
declare v_game public.games%rowtype; v_staff uuid; v_session uuid;
begin
  v_staff:=private.role_selection_staff_id();
  if p_command_id is null then raise exception 'INVALID_COMMAND' using errcode='P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,''))) for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  select c.session_id into v_session from public.role_selection_staff_commands c where c.game_id=v_game.id and c.command_id=p_command_id;
  if v_session is not null then return query select s.id,s.status,case when s.status='SELECTING_LIAR' then 'liar' when s.status='SELECTING_ACCOMPLICE' then 'accomplice' else null end,(select count(*)::integer from public.role_selection_offers o where o.session_id=s.id) from public.role_selection_sessions s where s.id=v_session; return; end if;
  if v_game.lifecycle<>'live' then raise exception 'GAME_NOT_LIVE' using errcode='P0001'; end if;
  if v_game.narrative_phase<>'lobby' then raise exception 'GAME_NOT_IN_LOBBY' using errcode='P0001'; end if;
  if exists(select 1 from public.game_role_assignments r where r.game_id=v_game.id) then raise exception 'ROLES_ALREADY_ASSIGNED' using errcode='P0001'; end if;
  
  if (select count(*) from public.players p where p.game_id=v_game.id)<3 then raise exception 'MIN_PLAYERS_REQUIRED' using errcode='P0001'; end if;
  if exists(select 1 from public.players p where p.game_id=v_game.id and (p.table_id is null or p.seat_number is null)) then raise exception 'ROSTER_NOT_READY' using errcode='P0001'; end if;
  update public.role_selection_sessions s set status='CANCELLED',cancelled_at=clock_timestamp(),run_closed_at=clock_timestamp() where s.game_id=v_game.id and s.status='BLOCKED';
  select s.id into v_session from public.role_selection_sessions s where s.game_id=v_game.id and s.status in('SELECTING_LIAR','SELECTING_ACCOMPLICE') for update;
  if v_session is null then insert into public.role_selection_sessions(game_id,status,started_by) values(v_game.id,'SELECTING_LIAR',v_staff) returning id into v_session; perform private.create_next_role_offer(v_session); end if;
  insert into public.role_selection_staff_commands(game_id,command_id,action,session_id) values(v_game.id,p_command_id,'START',v_session);
  return query select s.id,s.status,case when s.status='SELECTING_LIAR' then 'liar' when s.status='SELECTING_ACCOMPLICE' then 'accomplice' else null end,(select count(*)::integer from public.role_selection_offers o where o.session_id=s.id) from public.role_selection_sessions s where s.id=v_session;
end; $$;
-- Same lock order as advance (game, session, offer) and case-insensitive decision.
create or replace function private.respond_to_my_role_offer_impl(p_game_code text,p_offer_id uuid,p_decision text,p_command_id uuid)
returns table(offer_id uuid,status text,decided_at timestamptz) language plpgsql security definer set search_path='' as $$
declare v_decision text := upper(btrim(coalesce(p_decision,''))); v_game uuid; v_player uuid; v_offer public.role_selection_offers%rowtype; v_session public.role_selection_sessions%rowtype;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) is not true then raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode='P0001'; end if;
  if v_decision not in('ACCEPT','DECLINE') or p_command_id is null then raise exception 'INVALID_DECISION' using errcode='P0001'; end if;
  select g.id,p.id into v_game,v_player from public.games g join public.players p on p.game_id=g.id and p.auth_user_id=auth.uid() where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,'')));
  if v_player is null then raise exception 'PLAYER_NOT_JOINED' using errcode='P0001'; end if;
  perform 1 from public.games g where g.id=v_game for update;
  perform 1 from public.role_selection_sessions s where s.id=(select o.session_id from public.role_selection_offers o where o.id=p_offer_id and o.game_id=v_game) for update;
  select * into v_offer from public.role_selection_offers where id=p_offer_id for update;
  if not found or v_offer.game_id<>v_game or v_offer.player_id<>v_player then raise exception 'ROLE_OFFER_NOT_FOUND' using errcode='P0001'; end if;
  if v_offer.decision_command_id=p_command_id then return query select v_offer.id,v_offer.status,v_offer.decided_at; return; end if;
  if v_offer.status<>'PENDING' then raise exception 'ROLE_OFFER_STALE' using errcode='P0001'; end if;
  if v_offer.expires_at<=clock_timestamp() then update public.role_selection_offers set status='EXPIRED',decided_at=clock_timestamp() where id=v_offer.id returning * into v_offer; return query select v_offer.id,v_offer.status,v_offer.decided_at; return; end if;
  update public.role_selection_offers set status=case when v_decision='ACCEPT' then 'ACCEPTED' else 'DECLINED' end,decided_at=clock_timestamp(),decision_command_id=p_command_id where id=v_offer.id returning * into v_offer;
  select * into v_session from public.role_selection_sessions where id=v_offer.session_id for update;
  if v_offer.status='ACCEPTED' and v_offer.role='liar' then
    update public.role_selection_sessions s set liar_player_id=v_offer.player_id,liar_table_id=p.table_id,status='SELECTING_ACCOMPLICE' from public.players p where s.id=v_session.id and p.id=v_offer.player_id;
  elsif v_offer.status='ACCEPTED' then
    update public.role_selection_sessions set accomplice_player_id=v_offer.player_id where id=v_session.id; perform private.finalize_role_selection(v_session.id);
  end if;
  if v_offer.status='DECLINED' or (v_offer.status='ACCEPTED' and v_offer.role='liar') then perform private.create_next_role_offer(v_session.id); end if;
  perform realtime.send(jsonb_build_object('kind','game_state_changed'),'game_state_changed','game:'||v_game::text,true);
  return query select v_offer.id,v_offer.status,v_offer.decided_at;
end; $$;

-- 2. Staff can release an absent Player from blocking requirements ---------------
create table public.game_player_exclusions (
  game_id uuid not null references public.games(id) on delete restrict,
  player_id uuid not null,
  excluded_by uuid not null references public.staff_members(id) on delete restrict,
  command_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (game_id, player_id),
  unique (game_id, command_id),
  foreign key (game_id, player_id) references public.players(game_id, id) on delete cascade
);
alter table public.game_player_exclusions enable row level security;
revoke all on table public.game_player_exclusions from public, anon, authenticated;

create or replace function private.set_player_exclusion_impl(p_game_code text, p_player_id uuid, p_excluded boolean, p_command_id uuid)
returns table(excluded_player_id uuid, is_excluded boolean)
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.role_selection_staff_id(); v_game uuid;
begin
  if p_command_id is null or p_excluded is null then raise exception 'INVALID_COMMAND' using errcode = 'P0001'; end if;
  select g.id into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, ''))) for update;
  if v_game is null then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.players p where p.game_id = v_game and p.id = p_player_id) then raise exception 'PLAYER_NOT_FOUND' using errcode = 'P0001'; end if;
  if p_excluded then
    insert into public.game_player_exclusions(game_id, player_id, excluded_by, command_id)
    values (v_game, p_player_id, v_staff, p_command_id) on conflict on constraint game_player_exclusions_pkey do nothing;
  else
    delete from public.game_player_exclusions x where x.game_id = v_game and x.player_id = p_player_id;
  end if;
  perform realtime.send(jsonb_build_object('kind', 'staff_progress_changed'), 'staff_progress_changed', 'game:' || v_game::text, true);
  return query select p_player_id, p_excluded;
end;
$$;
create or replace function public.set_player_exclusion(game_code text, player_id uuid, excluded boolean, command_id uuid)
returns table(excluded_player_id uuid, is_excluded boolean) language sql security invoker as $$ select * from private.set_player_exclusion_impl($1, $2, $3, $4); $$;

create or replace function private.list_player_exclusions_impl(p_game_code text)
returns table(excluded_player_id uuid) language plpgsql security definer set search_path = '' as $$
begin
  perform private.role_selection_staff_id();
  return query select x.player_id from public.game_player_exclusions x join public.games g on g.id = x.game_id
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, ''))) order by x.created_at;
end;
$$;
create or replace function public.list_player_exclusions(game_code text)
returns table(excluded_player_id uuid) language sql security invoker as $$ select * from private.list_player_exclusions_impl($1); $$;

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
  from public.players p where p.game_id = v_game.id and not exists (select 1 from public.game_player_exclusions x where x.game_id = v_game.id and x.player_id = p.id);

  if v_game.final_vote_contract = 'final_theory_v2' then
    select count(distinct t.voter_player_id)::integer into v_submitted
    from public.game_final_theories_v2 t
    join public.players p on p.id = t.voter_player_id and p.game_id = v_game.id
    where t.game_id = v_game.id and not exists (select 1 from public.game_player_exclusions x where x.game_id = v_game.id and x.player_id = p.id);
  else
    select count(distinct v.voter_player_id)::integer into v_submitted
    from public.game_final_votes v
    join public.players p on p.id = v.voter_player_id and p.game_id = v_game.id
    where v.session_id = v_game.id and not exists (select 1 from public.game_player_exclusions x where x.game_id = v_game.id and x.player_id = p.id);
  end if;

  return query select v_submitted, v_eligible, v_game.final_vote_locked_at is not null;
end;
$$;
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
    select count(*)::integer into v_eligible from public.players p where p.game_id = v_game.id and not exists (select 1 from public.game_player_exclusions x where x.game_id = v_game.id and x.player_id = p.id);
    if v_game.final_vote_contract = 'final_theory_v2' then
      select count(distinct t.voter_player_id)::integer into v_submitted
      from public.game_final_theories_v2 t join public.players p on p.id = t.voter_player_id and p.game_id = v_game.id
      where t.game_id = v_game.id and not exists (select 1 from public.game_player_exclusions x where x.game_id = v_game.id and x.player_id = p.id);
    else
      select count(distinct v.voter_player_id)::integer into v_submitted
      from public.game_final_votes v join public.players p on p.id = v.voter_player_id and p.game_id = v_game.id
      where v.session_id = v_game.id and not exists (select 1 from public.game_player_exclusions x where x.game_id = v_game.id and x.player_id = p.id);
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
create or replace function private.load_staff_final_scoring_progress_impl(p_game_code text)
returns table(submitted integer, eligible integer, locked boolean)
language plpgsql security definer set search_path = '' as $$
declare v_game_id uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is true or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active = true) then
    raise exception 'STAFF_AUTH_REQUIRED' using errcode = 'P0001';
  end if;
  select g.id into v_game_id from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if v_game_id is null then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  return query select
    (select count(*)::integer from public.game_final_scoring_answers a join public.game_role_assignments r on r.game_id = a.game_id and r.player_id = a.voter_player_id where a.game_id = v_game_id and r.role in ('investigator', 'scapegoat') and not exists (select 1 from public.game_player_exclusions x where x.game_id = r.game_id and x.player_id = r.player_id)),
    (select count(*)::integer from public.game_role_assignments r where r.game_id = v_game_id and r.role in ('investigator', 'scapegoat') and not exists (select 1 from public.game_player_exclusions x where x.game_id = r.game_id and x.player_id = r.player_id)),
    (select g.final_vote_locked_at is not null from public.games g where g.id = v_game_id);
end;
$$;
create or replace function private.assert_final_scoring_complete_on_reveal()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_eligible integer; v_submitted integer;
begin
  if new.from_phase = 'final_vote' and new.to_phase = 'reveal' then
    select count(*)::integer into v_eligible from public.game_role_assignments r where r.game_id = new.game_id and r.role in ('investigator', 'scapegoat') and not exists (select 1 from public.game_player_exclusions x where x.game_id = r.game_id and x.player_id = r.player_id);
    select count(*)::integer into v_submitted from public.game_final_scoring_answers a join public.game_role_assignments r on r.game_id = a.game_id and r.player_id = a.voter_player_id where a.game_id = new.game_id and r.role in ('investigator', 'scapegoat') and not exists (select 1 from public.game_player_exclusions x where x.game_id = r.game_id and x.player_id = r.player_id);
    if v_submitted < v_eligible then raise exception 'FINAL_SCORING_INCOMPLETE' using errcode = 'P0001', detail = format('submitted=%s eligible=%s', v_submitted, v_eligible); end if;
  end if;
  return new;
end;
$$;
CREATE OR REPLACE FUNCTION private.require_game_roles_before_reveal()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_players integer; v_roles integer;
begin
  if old.narrative_phase is distinct from new.narrative_phase and new.narrative_phase in ('role_reveal','briefing') then
    select count(*)::integer into v_players from public.players where game_id=new.id;
    select count(*)::integer into v_roles from public.game_role_assignments where game_id=new.id;
    if v_roles<>v_players or (exists(select 1 from public.role_selection_sessions s where s.game_id=new.id and s.run_closed_at is null) and not exists(select 1 from public.role_selection_sessions s where s.game_id=new.id and s.run_closed_at is null and s.status='COMPLETED')) then raise exception 'ROLE_SELECTION_REQUIRED' using errcode='P0001'; end if;
    if new.narrative_phase='briefing' then
      if exists(select 1 from public.game_role_assignments r where r.game_id=new.id and not exists(select 1 from public.game_role_acknowledgements k where k.game_id=r.game_id and k.player_id=r.player_id) and not exists (select 1 from public.game_player_exclusions x where x.game_id = r.game_id and x.player_id = r.player_id)) then
        raise exception 'ROLE_ACKNOWLEDGEMENT_REQUIRED' using errcode='P0001';
      end if;
    end if;
  end if; return new;
end; $function$;

-- 3. Scoring: hide roles on screen, accept delivered evidence only, 1-1-3 ranks ---
-- Every assigned Player sees the same screen; only investigator/scapegoat answers
-- enter progress, gates and competitive scores (filtered by role below).
drop trigger if exists final_scoring_answer_eligible on public.game_final_scoring_answers;

create or replace function private.load_my_final_scoring_options_impl(p_game_code text)
returns table(
  game_id uuid,
  voter_player_id uuid,
  required boolean,
  locked boolean,
  submitted boolean,
  liar_choices jsonb,
  central_lie_choices jsonb,
  evidence_choices jsonb
)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_player_id uuid;
  v_role text;
  v_blueprint jsonb;
  v_package public.authoritative_game_packages%rowtype;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  select g.* into v_game from public.games g
  where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  select p.id into v_player_id from public.players p where p.game_id = v_game.id and p.auth_user_id = auth.uid();
  if v_player_id is null then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  select r.role into v_role from public.game_role_assignments r where r.game_id = v_game.id and r.player_id = v_player_id;
  select p.* into v_package from public.authoritative_game_packages p where p.game_id = v_game.id and p.status = 'READY_FOR_PUBLICATION' order by p.sequence desc limit 1;
  v_blueprint := v_package.package_snapshot->'sourcePayload'->'finalTheoryBlueprint';
  return query select
    v_game.id,
    v_player_id,
    v_role is not null,
    v_game.final_vote_locked_at is not null,
    exists (select 1 from public.game_final_scoring_answers a where a.game_id = v_game.id and a.voter_player_id = v_player_id),
    case when v_role is not null then coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'label', p.nickname) order by p.nickname) from public.players p where p.game_id = v_game.id and p.id <> v_player_id), '[]'::jsonb) else '[]'::jsonb end,
    case when v_role is not null then coalesce((select jsonb_agg(jsonb_build_object('id', c->>'id', 'label', c->>'label') order by c->>'id') from jsonb_array_elements(coalesce(v_blueprint->'whatChoices', '[]'::jsonb)) c where c->>'dimension' = 'WHAT'), '[]'::jsonb) else '[]'::jsonb end,
    case when v_role is not null then coalesce((select jsonb_agg(jsonb_build_object('id', d.evidence_id, 'label', c->'playerSafeContent'->>'text') order by d.delivered_sequence, d.evidence_id) from public.player_evidence_deliveries d cross join lateral jsonb_array_elements(coalesce(v_package.evidence_catalog->'entries', '[]'::jsonb)) c where d.game_id = v_game.id and d.player_id = v_player_id and c->>'semanticEvidenceId' = d.evidence_id), '[]'::jsonb) else '[]'::jsonb end;
end;
$$;
create or replace function private.submit_final_scoring_answer_impl(p_game_code text,p_voted_liar_player_id uuid,p_central_lie_id text,p_evidence_ids jsonb,p_confidence text)
returns table(game_id uuid,voter_player_id uuid,revision integer,locked boolean)
language plpgsql security definer set search_path='' as $$
declare v_game public.games%rowtype; v_voter uuid; v_old public.game_final_scoring_answers%rowtype; v_revision integer; v_evidence jsonb:=coalesce(p_evidence_ids,'[]'::jsonb);
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) is not true then raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode='P0001'; end if;
  if jsonb_typeof(v_evidence)<>'array' or jsonb_array_length(v_evidence)>2 or (select count(*) from jsonb_array_elements_text(v_evidence))<>(select count(distinct value) from jsonb_array_elements_text(v_evidence)) then raise exception 'INVALID_SCORING_EVIDENCE' using errcode='P0001'; end if;
  if p_confidence is not null and p_confidence not in ('LOW','MEDIUM','HIGH') then raise exception 'INVALID_CONFIDENCE' using errcode='P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,''))) for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  if v_game.final_vote_locked_at is not null then raise exception 'FINAL_VOTE_LOCKED' using errcode='P0001'; end if;
  if v_game.narrative_phase<>'final_vote' then raise exception 'FINAL_VOTE_PHASE_REQUIRED' using errcode='P0001'; end if;
  select p.id into v_voter from public.players p where p.game_id=v_game.id and p.auth_user_id=auth.uid();
  if v_voter is null then raise exception 'PLAYER_NOT_JOINED' using errcode='P0001'; end if;
  if not exists(select 1 from public.players p where p.game_id=v_game.id and p.id=p_voted_liar_player_id) then raise exception 'INVALID_THEORY_WHO' using errcode='P0001'; end if;
  if not exists(select 1 from public.authoritative_game_packages p cross join lateral jsonb_array_elements(p.package_snapshot->'sourcePayload'->'finalTheoryBlueprint'->'whatChoices') c where p.game_id=v_game.id and p.status='READY_FOR_PUBLICATION' and c->>'id'=btrim(coalesce(p_central_lie_id,'')) and c->>'dimension'='WHAT') then raise exception 'INVALID_THEORY_WHAT' using errcode='P0001'; end if;
  if exists(select 1 from jsonb_array_elements_text(v_evidence) e where not exists(select 1 from public.authoritative_game_packages p cross join lateral jsonb_array_elements(p.evidence_catalog->'entries') c where p.game_id=v_game.id and p.status='READY_FOR_PUBLICATION' and c->>'semanticEvidenceId'=e) or not exists(select 1 from public.player_evidence_deliveries d where d.game_id=v_game.id and d.player_id=v_voter and d.evidence_id=e)) then raise exception 'INVALID_SCORING_EVIDENCE' using errcode='P0001'; end if;
  select a.* into v_old from public.game_final_scoring_answers a where a.game_id=v_game.id and a.voter_player_id=v_voter;
  if found and v_old.voted_liar_player_id=p_voted_liar_player_id and v_old.central_lie_id=btrim(p_central_lie_id) and v_old.evidence_ids=v_evidence and v_old.confidence is not distinct from p_confidence then return query select v_game.id,v_voter,v_old.revision,false; return; end if;
  if not exists(select 1 from public.game_role_assignments r where r.game_id=v_game.id and r.player_id=v_voter) then raise exception 'SCORING_NOT_REQUIRED' using errcode='P0001'; end if;
  v_revision:=coalesce(v_old.revision,0)+1;
  insert into public.game_final_scoring_answer_history(game_id,voter_player_id,revision,voted_liar_player_id,central_lie_id,evidence_ids,confidence) values(v_game.id,v_voter,v_revision,p_voted_liar_player_id,btrim(p_central_lie_id),v_evidence,p_confidence);
  insert into public.game_final_scoring_answers(game_id,voter_player_id,voted_liar_player_id,central_lie_id,evidence_ids,confidence,revision) values(v_game.id,v_voter,p_voted_liar_player_id,btrim(p_central_lie_id),v_evidence,p_confidence,v_revision)
    on conflict on constraint game_final_scoring_answers_pkey do update set voted_liar_player_id=excluded.voted_liar_player_id,central_lie_id=excluded.central_lie_id,evidence_ids=excluded.evidence_ids,confidence=excluded.confidence,revision=excluded.revision,updated_at=now();
  return query select v_game.id,v_voter,v_revision,false;
end; $$;
create or replace function private.publish_table_scoring_impl(p_game_code text)
returns table(table_number integer,score numeric,eligible_count integer,liar_points numeric,central_lie_points numeric,evidence_points numeric,competitive boolean,rank integer,tie_group integer)
language plpgsql security definer set search_path='' as $$
declare v_game public.games%rowtype;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or not exists(select 1 from public.staff_members s where s.auth_user_id=auth.uid() and s.active) then raise exception 'STAFF_ACCESS_DENIED' using errcode='P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,''))) for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  if v_game.final_vote_locked_at is null or v_game.narrative_phase<>'reveal' or not exists(select 1 from public.game_scenario_truth t where t.game_id=v_game.id and t.status='LOCKED') then raise exception 'REVEAL_NOT_READY' using errcode='P0001'; end if;
  if exists(select 1 from public.game_table_scoring_results r where r.game_id=v_game.id) then return query select r.table_number,r.score,r.eligible_count,r.liar_points,r.central_lie_points,r.evidence_points,r.competitive,r.rank,r.tie_group from public.game_table_scoring_results r where r.game_id=v_game.id order by r.rank nulls last,r.table_number; return; end if;
  with canonical as(select p.package_snapshot->'sourcePayload'->'finalTheoryBlueprint'->>'correctWhatChoiceId' central_lie_id,coalesce((select array_agg(c->>'semanticEvidenceId') from jsonb_array_elements(p.evidence_catalog->'entries') c where c->>'decisive'='true'),array[]::text[]) evidence_ids from public.authoritative_game_packages p where p.game_id=v_game.id and p.status='READY_FOR_PUBLICATION' order by p.sequence desc limit 1), eligible as(select p.table_id,gt.table_number,p.id,case when a.voted_liar_player_id=liar.player_id then 70 else 0 end::numeric lp,case when a.central_lie_id=c.central_lie_id then 20 else 0 end::numeric cp,(least(2,(select count(*) from jsonb_array_elements_text(coalesce(a.evidence_ids,'[]'::jsonb)) e where e=any(c.evidence_ids))::integer)*5)::numeric ep from public.players p join public.game_tables gt on gt.id=p.table_id and gt.game_id=p.game_id join public.game_role_assignments role on role.game_id=p.game_id and role.player_id=p.id left join public.game_role_assignments liar on liar.game_id=p.game_id and liar.role='liar' left join public.game_final_scoring_answers a on a.game_id=p.game_id and a.voter_player_id=p.id cross join canonical c where p.game_id=v_game.id and role.role in('investigator','scapegoat') and (a.voter_player_id is not null or not exists(select 1 from public.game_player_exclusions x where x.game_id=p.game_id and x.player_id=p.id))), scores as(select gt.id table_id,gt.table_number,count(e.id)::integer eligible_count,round(coalesce(avg(e.lp),0),2) lp,round(coalesce(avg(e.cp),0),2) cp,round(coalesce(avg(e.ep),0),2) ep,case when count(e.id)=0 then null else round(avg(e.lp+e.cp+e.ep),2) end score,count(e.id)>0 competitive from public.game_tables gt left join eligible e on e.table_id=gt.id where gt.game_id=v_game.id group by gt.id,gt.table_number), ranked as(select s.*,case when s.score is null then null else rank() over(order by s.score desc)::integer end r,case when s.score is null then null else rank() over(order by s.score desc)::integer end tg from scores s)
  insert into public.game_table_scoring_results(game_id,table_id,table_number,score,eligible_count,liar_points,central_lie_points,evidence_points,competitive,rank,tie_group) select v_game.id,ranked.table_id,ranked.table_number,ranked.score,ranked.eligible_count,ranked.lp,ranked.cp,ranked.ep,ranked.competitive,ranked.r,ranked.tg from ranked;
  perform realtime.send(jsonb_build_object('kind','game_state_changed'),'game_state_changed','game:'||v_game.id::text,true);
  return query select r.table_number,r.score,r.eligible_count,r.liar_points,r.central_lie_points,r.evidence_points,r.competitive,r.rank,r.tie_group from public.game_table_scoring_results r where r.game_id=v_game.id order by r.rank nulls last,r.table_number;
end; $$;

-- 4. Staff-only wake-ups: a vote must not make every Player refetch ----------------
create or replace function private.broadcast_staff_progress_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('kind', 'staff_progress_changed'), 'staff_progress_changed',
    'game:' || coalesce(to_jsonb(new)->>'game_id', to_jsonb(new)->>'session_id'), true);
  return new;
end;
$$;
drop trigger if exists game_final_votes_broadcast_state_change on public.game_final_votes;
create trigger game_final_votes_broadcast_state_change after insert or update on public.game_final_votes for each row execute function private.broadcast_staff_progress_changed();
drop trigger if exists game_final_theories_v2_broadcast_state_change on public.game_final_theories_v2;
create trigger game_final_theories_v2_broadcast_state_change after insert or update on public.game_final_theories_v2 for each row execute function private.broadcast_staff_progress_changed();
create trigger game_final_scoring_answers_broadcast after insert or update on public.game_final_scoring_answers for each row execute function private.broadcast_staff_progress_changed();
create trigger player_recovery_requests_broadcast after insert or update on public.player_recovery_requests for each row execute function private.broadcast_staff_progress_changed();

-- 5. Player recovery: expiry, cancellation, idempotency, typable code --------------
create or replace function private.expire_player_recovery(p_game_id uuid, p_player_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.player_recovery_requests set status = 'EXPIRED'
   where game_id = p_game_id and player_id = p_player_id
     and status in ('CHALLENGE_CREATED', 'REQUESTED') and expires_at <= now();
$$;

create or replace function private.create_player_recovery_challenge_impl(
  p_game_code text, p_player_id uuid, p_command_id uuid
)
returns table(request_id uuid, game_code text, player_id uuid, nickname text, expires_at timestamptz, challenge_code text)
language plpgsql security definer set search_path = '' as $$
declare
  v_staff_id uuid := private.require_recovery_staff();
  v_game public.games%rowtype;
  v_player public.players%rowtype;
  v_request public.player_recovery_requests%rowtype;
  v_bytes bytea := extensions.gen_random_bytes(12);
  v_code text;
  v_digest text;
begin
  -- 12 unambiguous characters (60 bits), shown as XXXX-XXXX-XXXX.
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (get_byte(v_bytes, i) % 32) + 1, 1), '' order by i) into v_code from generate_series(0, 11) i;
  v_digest := encode(sha256(convert_to(v_code, 'UTF8')), 'hex');
  v_code := substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4) || '-' || substr(v_code, 9, 4);
  if p_command_id is null then raise exception 'COMMAND_ID_REQUIRED' using errcode = 'P0001'; end if;
  select g.* into v_game from public.games g
    where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  select p.* into v_player from public.players p
    where p.id = p_player_id and p.game_id = v_game.id;
  if not found then raise exception 'PLAYER_NOT_FOUND' using errcode = 'P0001'; end if;
  perform private.expire_player_recovery(v_game.id, v_player.id);
  -- A transport retry rotates the still-unclaimed code of the same request.
  update public.player_recovery_requests r set challenge_digest = v_digest
   where r.command_id = p_command_id and r.game_id = v_game.id and r.player_id = v_player.id and r.status = 'CHALLENGE_CREATED'
  returning r.* into v_request;
  if found then
    return query select v_request.id, v_game.code, v_player.id, v_player.nickname, v_request.expires_at, v_code;
    return;
  end if;
  if exists (select 1 from public.player_recovery_requests r
    where r.game_id = v_game.id and r.player_id = v_player.id
      and r.status in ('CHALLENGE_CREATED', 'REQUESTED') and r.expires_at > now()) then
    raise exception 'RECOVERY_ALREADY_PENDING' using errcode = 'P0001';
  end if;
  insert into public.player_recovery_requests(
    game_id, player_id, previous_auth_user_id, created_by, challenge_digest, command_id, expires_at
  ) values (
    v_game.id, v_player.id, v_player.auth_user_id, v_staff_id,
    v_digest, p_command_id, now() + interval '5 minutes'
  ) returning * into v_request;
  return query select v_request.id, v_game.code, v_player.id, v_player.nickname, v_request.expires_at, v_code;
exception when unique_violation then
  raise exception 'RECOVERY_ALREADY_PENDING' using errcode = 'P0001';
end;
$$;
create or replace function private.request_player_recovery_impl(p_game_code text, p_challenge_code text)
returns table(request_id uuid, game_code text, player_id uuid, status text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_request public.player_recovery_requests%rowtype;
  v_code text := btrim(coalesce(p_challenge_code, ''));
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  if char_length(v_code) < 12 then raise exception 'RECOVERY_CODE_INVALID' using errcode = 'P0001'; end if;
  select r.* into v_request
    from public.player_recovery_requests r
    join public.games g on g.id = r.game_id
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')))
     and r.challenge_digest in (md5(v_code), encode(sha256(convert_to(regexp_replace(upper(v_code), '[^A-Z0-9]', '', 'g'), 'UTF8')), 'hex'))
   for update;
  if not found then raise exception 'RECOVERY_CODE_INVALID' using errcode = 'P0001'; end if;
  if v_request.expires_at <= now() then
    raise exception 'RECOVERY_CODE_EXPIRED' using errcode = 'P0001';
  end if;
  if v_request.status = 'APPROVED' then raise exception 'RECOVERY_ALREADY_USED' using errcode = 'P0001'; end if;
  if v_request.status not in ('CHALLENGE_CREATED', 'REQUESTED') then raise exception 'RECOVERY_NOT_AVAILABLE' using errcode = 'P0001'; end if;
  if v_request.replacement_auth_user_id is not null and v_request.replacement_auth_user_id <> auth.uid() then
    raise exception 'RECOVERY_CODE_BOUND' using errcode = 'P0001';
  end if;
  update public.player_recovery_requests
     set replacement_auth_user_id = auth.uid(), status = 'REQUESTED', requested_at = coalesce(requested_at, now())
   where id = v_request.id;
  return query select v_request.id, (select g.code from public.games g where g.id = v_request.game_id), v_request.player_id, 'REQUESTED'::text, v_request.expires_at;
end;
$$;
create or replace function private.list_player_recovery_requests_impl(p_game_code text)
returns table(request_id uuid, player_id uuid, nickname text, table_number integer, seat_number integer, status text, expires_at timestamptz, requested_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_recovery_staff();
  return query select r.id, p.id, p.nickname, gt.table_number, p.seat_number, case when r.status in ('CHALLENGE_CREATED', 'REQUESTED') and r.expires_at <= now() then 'EXPIRED' else r.status end, r.expires_at, r.requested_at
    from public.player_recovery_requests r
    join public.games g on g.id = r.game_id
    join public.players p on p.id = r.player_id and p.game_id = r.game_id
    join public.game_tables gt on gt.id = p.table_id and gt.game_id = p.game_id
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')))
   order by r.created_at desc;
end;
$$;

create or replace function private.reject_player_recovery_impl(p_request_id uuid)
returns table(request_id uuid, status text) language plpgsql security definer set search_path = '' as $$
declare v_request public.player_recovery_requests%rowtype;
begin
  perform private.require_recovery_staff();
  select * into v_request from public.player_recovery_requests r where r.id = p_request_id for update;
  if not found then raise exception 'RECOVERY_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_request.status = 'APPROVED' then raise exception 'RECOVERY_ALREADY_USED' using errcode = 'P0001'; end if;
  if v_request.status in ('CHALLENGE_CREATED', 'REQUESTED') then
    update public.player_recovery_requests r set status = 'REJECTED' where r.id = v_request.id returning r.* into v_request;
  end if;
  return query select v_request.id, v_request.status;
end;
$$;
create or replace function public.reject_player_recovery(request_id uuid)
returns table(recovery_request_id uuid, status text) language sql security invoker as $$ select * from private.reject_player_recovery_impl($1); $$;

-- 6. Archive and cleanup cover scoring, exclusions and recovery --------------------
create or replace function private.delete_game_session_runtime(p_game_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform private.cancel_active_role_selection(p_game_id);
  perform pg_catalog.set_config('app.allow_session_reset','on',true);
  update public.game_scenario_truth set liar_player_id=null where game_id=p_game_id and liar_player_id is not null;
  delete from public.brain_missions where session_id=p_game_id;
  delete from public.brain_proposal_executions where session_id=p_game_id;
  delete from public.brain_regia_proposals where session_id=p_game_id;
  delete from public.brain_events where session_id=p_game_id;
  delete from public.brain_trust_state where session_id=p_game_id;
  delete from public.brain_suspicion_state where session_id=p_game_id;
  delete from public.brain_snapshots where session_id=p_game_id;
  delete from public.brain_decision_history where session_id=p_game_id;
  delete from public.game_final_scoring_answer_history where game_id=p_game_id;
  delete from public.game_final_scoring_answers where game_id=p_game_id;
  delete from public.game_table_scoring_results where game_id=p_game_id;
  delete from public.player_recovery_requests where game_id=p_game_id;
  delete from public.game_player_exclusions where game_id=p_game_id;
  delete from public.game_final_votes where session_id=p_game_id;
  delete from public.game_final_theories_v2 where game_id=p_game_id;
  delete from public.game_final_theory_v2_history where game_id=p_game_id;
  delete from public.game_table_theory_history where game_id=p_game_id;
  delete from public.player_game_feedback where game_id=p_game_id;
  delete from public.player_game_profiles where game_id=p_game_id;
  delete from public.player_game_avatars where game_id=p_game_id;
  delete from public.player_evidence_deliveries where game_id=p_game_id;
  delete from public.game_role_acknowledgements where game_id=p_game_id;
  delete from public.game_role_assignments where game_id=p_game_id;
  delete from public.players where game_id=p_game_id;
end; $$;
CREATE OR REPLACE FUNCTION private.prepare_game_for_next_event(p_game_code text, p_command_id uuid, p_intent text)
 RETURNS TABLE(game_id uuid, game_code text, lifecycle text, narrative_phase text, archive_id uuid, run_number integer, command_id uuid, completed_at timestamp with time zone, avatar_paths text[])
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      'finalScoring', coalesce((select jsonb_agg(to_jsonb(x) order by x.voter_player_id) from public.game_final_scoring_answers x where x.game_id = v_game.id), '[]'::jsonb),
      'finalScoringHistory', coalesce((select jsonb_agg(to_jsonb(x) order by x.voter_player_id, x.revision) from public.game_final_scoring_answer_history x where x.game_id = v_game.id), '[]'::jsonb),
      'tableScoring', coalesce((select jsonb_agg(to_jsonb(x) order by x.table_number) from public.game_table_scoring_results x where x.game_id = v_game.id), '[]'::jsonb),
      'playerExclusions', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.game_player_exclusions x where x.game_id = v_game.id), '[]'::jsonb),
      'playerRecovery', coalesce((select jsonb_agg(to_jsonb(x) - 'challenge_digest' order by x.created_at) from public.player_recovery_requests x where x.game_id = v_game.id), '[]'::jsonb),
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
$function$;

-- 7. Join: bounded seat and nickname, unique nickname per game ---------------------
CREATE OR REPLACE FUNCTION private.join_game_impl(p_game_code text, p_nickname text, p_table_number integer, p_seat_number integer)
 RETURNS TABLE(player_id uuid, game_id uuid, game_code text, nickname text, table_number integer, seat_number integer, join_status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_game public.games%rowtype;
  v_table public.game_tables%rowtype;
  v_player public.players%rowtype;
  v_existing public.players%rowtype;
  v_code text := upper(btrim(coalesce(p_game_code, '')));
  v_nickname text := btrim(coalesce(p_nickname, ''));
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  if v_code = '' then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;

  select * into v_game from public.games where upper(btrim(public.games.code)) = v_code;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;

  select * into v_existing from public.players
    where public.players.game_id = v_game.id and public.players.auth_user_id = auth.uid();
  if found then
    select public.game_tables.table_number into v_table.table_number from public.game_tables
      where public.game_tables.id = v_existing.table_id;
    if v_existing.nickname <> v_nickname or v_table.table_number <> p_table_number
      or v_existing.seat_number <> p_seat_number then
      raise exception 'CONFLICT' using errcode = 'P0001';
    end if;
    return query select v_existing.id, v_existing.game_id, v_game.code, v_existing.nickname,
      v_table.table_number, v_existing.seat_number, 'joined'::text;
    return;
  end if;

  if v_game.lifecycle <> 'checkin_open' then raise exception 'GAME_NOT_OPEN' using errcode = 'P0001'; end if;
  if p_table_number is null or p_table_number <= 0 or p_seat_number is null or p_seat_number not between 1 and 6 then
    raise exception 'SEAT_INVALID' using errcode = 'P0001';
  end if;
  if v_nickname = '' or char_length(v_nickname) > 40 then raise exception 'NICKNAME_INVALID' using errcode = 'P0001'; end if;

  select * into v_table from public.game_tables
    where public.game_tables.game_id = v_game.id and public.game_tables.table_number = p_table_number;
  if not found then raise exception 'TABLE_NOT_FOUND' using errcode = 'P0001'; end if;

  -- Serialize joins so two Players cannot take the same name concurrently.
  perform 1 from public.games g where g.id = v_game.id for update;
  if exists (select 1 from public.players p where p.game_id = v_game.id and lower(btrim(p.nickname)) = lower(v_nickname)) then
    raise exception 'NICKNAME_TAKEN' using errcode = 'P0001';
  end if;
  begin
    insert into public.players (game_id, auth_user_id, table_id, seat_number, nickname)
      values (v_game.id, auth.uid(), v_table.id, p_seat_number, v_nickname) returning * into v_player;
  exception when unique_violation then
    select * into v_existing from public.players
      where public.players.game_id = v_game.id and public.players.auth_user_id = auth.uid();
    if found then raise exception 'CONFLICT' using errcode = 'P0001'; end if;
    raise exception 'SEAT_TAKEN' using errcode = 'P0001';
  end;

  return query select v_player.id, v_player.game_id, v_game.code, v_player.nickname,
    v_table.table_number, v_player.seat_number, 'joined'::text;
end;
$function$;

-- 8. Reveal copy belongs to scenario S02 only -------------------------------------
CREATE OR REPLACE FUNCTION private.load_my_final_reveal_v2_compat_impl(game_code text)
 RETURNS TABLE(status text, liar_player_id uuid, liar_display_name text, accomplice_player_id uuid, accomplice_display_name text, scapegoat_player_id uuid, scapegoat_display_name text, controlled_lie_dimension text, truthful_value text, altered_value text, vote_target_player_id uuid, vote_target_display_name text, vote_is_correct boolean, source_kind text, correct_what_label text, correct_why_label text, scapegoat_is_innocent boolean, reveal_narrative text, scapegoat_explanation text, theory_submitted boolean, theory_who_player_id uuid, theory_who_display_name text, theory_what_choice_id text, theory_what_label text, theory_why_choice_id text, theory_why_label text, theory_who_correct boolean, theory_what_correct boolean, theory_why_correct boolean, theory_dimensions_correct integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_game public.games;
  v_truth public.game_scenario_truth;
  v_package public.authoritative_game_packages;
  v_blueprint jsonb;
  v_liar uuid; v_accomplice uuid; v_scapegoat uuid; v_player uuid;
  v_vote_target uuid;
begin
  select * into v_game from public.games where upper(btrim(code)) = upper(btrim(coalesce(game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_game.narrative_phase <> 'reveal' and v_game.lifecycle <> 'completed' then
    return query select 'UNAVAILABLE', null::uuid, null::text, null::uuid, null::text, null::uuid, null::text,
      null::text, null::text, null::text, null::uuid, null::text, null::boolean, null::text, null::text, null::text,
      null::boolean, null::text, null::text, null::boolean, null::uuid, null::text, null::text, null::text, null::text,
      null::text, null::boolean, null::boolean, null::boolean, null::integer;
    return;
  end if;
  select p.id into v_player from public.players p where p.game_id = v_game.id and p.auth_user_id = auth.uid();
  if v_player is null then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  select t.* into v_truth from public.game_scenario_truth t where t.game_id = v_game.id and t.status = 'LOCKED';
  select p.* into v_package from public.authoritative_game_packages p where p.game_id = v_game.id and p.status = 'READY_FOR_PUBLICATION' order by p.sequence desc limit 1;
  v_blueprint := v_package.package_snapshot->'sourcePayload'->'finalTheoryBlueprint';
  if v_truth.id is null or v_truth.source_type <> 'BBL_SCENARIO' or v_truth.schema_version <> 'game-scenario-truth-v2'
    or v_package.id is null or v_package.contract_version <> 'authoritative-game-package-v2'
    or v_package.source_kind <> 'BBL_SCENARIO' or v_package.package_fingerprint is distinct from v_truth.source_package_fingerprint
    or jsonb_typeof(v_truth.truth_snapshot->'roleBindings') <> 'array'
    or jsonb_typeof(v_truth.truth_snapshot->'payload'->'facts') <> 'array'
    or jsonb_typeof(v_blueprint) <> 'object'
    or not exists (select 1 from jsonb_array_elements(v_blueprint->'whatChoices') c where c->>'id' = v_blueprint->>'correctWhatChoiceId' and c->>'canonicalAnswer' = 'true')
    or not exists (select 1 from jsonb_array_elements(v_blueprint->'whyChoices') c where c->>'id' = v_blueprint->>'correctWhyChoiceId' and c->>'canonicalAnswer' = 'true')
  then raise exception 'REVEAL_NOT_READY' using errcode = 'P0001'; end if;
  select (r->>'playerId')::uuid into v_liar from jsonb_array_elements(v_truth.truth_snapshot->'roleBindings') r where r->>'role' = 'LIAR' limit 1;
  select (r->>'playerId')::uuid into v_accomplice from jsonb_array_elements(v_truth.truth_snapshot->'roleBindings') r where r->>'role' = 'ACCOMPLICE' limit 1;
  select (r->>'playerId')::uuid into v_scapegoat from jsonb_array_elements(v_truth.truth_snapshot->'roleBindings') r where r->>'role' = 'SCAPEGOAT' limit 1;
  select target_player_id into v_vote_target from public.game_final_votes where session_id = v_game.id and voter_player_id = v_player;
  return query
    select 'AVAILABLE',
      v_liar, (select nickname from public.players where id = v_liar),
      v_accomplice, (select nickname from public.players where id = v_accomplice),
      v_scapegoat, (select nickname from public.players where id = v_scapegoat),
      null::text, null::text, null::text,
      v_vote_target, (select nickname from public.players where id = v_vote_target),
      case when v_vote_target is null then null else v_vote_target = v_liar end,
      'BBL_SCENARIO',
      (select c->>'label' from jsonb_array_elements(v_blueprint->'whatChoices') c where c->>'id' = v_blueprint->>'correctWhatChoiceId'),
      (select c->>'label' from jsonb_array_elements(v_blueprint->'whyChoices') c where c->>'id' = v_blueprint->>'correctWhyChoiceId'),
      true,
      case when v_package.package_snapshot->'sourcePayload'->>'scenarioTemplateId' = 'S02' then 'La busta riservata è stata aperta e il suo contenuto è stato letto prima del momento autorizzato.' end,
      case when v_package.package_snapshot->'sourcePayload'->>'scenarioTemplateId' = 'S02' then 'Il Capro Espiatorio ha interagito legittimamente con materiale BBL autorizzato.' end,
      false, null::uuid, null::text, null::text, null::text, null::text, null::text,
      null::boolean, null::boolean, null::boolean, null::integer;
end;
$function$;

-- 9. Real Quick Profiles for the Regia Brain -----------------------------------------
create or replace function private.get_staff_player_profiles_impl(p_game_code text)
returns table(player_id uuid, participation_level text, exposure_level text, social_style text)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.role_selection_staff_id();
  return query select f.player_id, f.participation_level, f.exposure_level, f.social_style
    from public.player_game_profiles f join public.games g on g.id = f.game_id
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
end;
$$;
create or replace function public.get_staff_player_profiles(game_code text)
returns table(player_id uuid, participation_level text, exposure_level text, social_style text)
language sql security invoker as $$ select * from private.get_staff_player_profiles_impl($1); $$;

-- 10. iOS Safari cannot encode WebP: JPEG is accepted as fallback ----------------------
update storage.buckets set allowed_mime_types = array['image/webp', 'image/jpeg']::text[] where id = 'player-avatars';

-- 12. Least privilege -----------------------------------------------------------------
revoke all on function
  private.delete_game_session_runtime(uuid), private.cancel_active_role_selection(uuid),
  private.create_next_role_offer(uuid), private.finalize_role_selection(uuid),
  private.sync_bbl_truth_to_current_roles(uuid), private.assert_bbl_scenario_v2_ready(uuid),
  private.expire_player_recovery(uuid, uuid), private.broadcast_staff_progress_changed()
from public, anon, authenticated;
revoke all on function private.game_scenario_truth_immutable() from public, anon, authenticated;
revoke all on function public.get_staff_game_roles(text), private.get_staff_game_roles_impl(text) from public, anon;
grant execute on function public.get_staff_game_roles(text), private.get_staff_game_roles_impl(text) to authenticated;
revoke all on function
  private.set_player_exclusion_impl(text, uuid, boolean, uuid), private.list_player_exclusions_impl(text),
  private.reject_player_recovery_impl(uuid), private.get_staff_player_profiles_impl(text),
  public.set_player_exclusion(text, uuid, boolean, uuid), public.list_player_exclusions(text),
  public.reject_player_recovery(uuid), public.get_staff_player_profiles(text)
from public, anon, authenticated;
grant execute on function
  private.set_player_exclusion_impl(text, uuid, boolean, uuid), private.list_player_exclusions_impl(text),
  private.reject_player_recovery_impl(uuid), private.get_staff_player_profiles_impl(text),
  public.set_player_exclusion(text, uuid, boolean, uuid), public.list_player_exclusions(text),
  public.reject_player_recovery(uuid), public.get_staff_player_profiles(text)
to authenticated;

-- 13. Indexes on runtime foreign keys (session cleanup deletes Players) ----------------
create index if not exists players_auth_user_id_idx on public.players(auth_user_id);
create index if not exists brain_missions_player_idx on public.brain_missions(player_id);
create index if not exists brain_missions_target_player_idx on public.brain_missions(target_player_id);
create index if not exists brain_missions_target_table_idx on public.brain_missions(target_table_id);
create index if not exists player_evidence_deliveries_player_idx on public.player_evidence_deliveries(player_id);
create index if not exists game_table_theory_history_table_idx on public.game_table_theory_history(game_table_id);
create index if not exists game_table_theory_history_suspect_idx on public.game_table_theory_history(game_id, suspected_player_id);
create index if not exists game_table_theory_history_author_idx on public.game_table_theory_history(game_id, created_by_player_id);
create index if not exists game_final_theories_v2_who_idx on public.game_final_theories_v2(game_id, who_player_id);
create index if not exists game_final_theory_v2_history_who_idx on public.game_final_theory_v2_history(game_id, who_player_id);
create index if not exists game_final_scoring_answers_liar_idx on public.game_final_scoring_answers(game_id, voted_liar_player_id);
create index if not exists game_final_scoring_history_liar_idx on public.game_final_scoring_answer_history(game_id, voted_liar_player_id);
create index if not exists role_selection_offers_player_idx on public.role_selection_offers(player_id);
create index if not exists role_selection_sessions_game_idx on public.role_selection_sessions(game_id, started_at desc);
create index if not exists role_selection_staff_commands_session_idx on public.role_selection_staff_commands(session_id);
create index if not exists game_scenario_truth_liar_idx on public.game_scenario_truth(liar_player_id);

