-- V1.2: consensual, server-authoritative LIAR -> ACCOMPLICE selection.
create table public.role_selection_sessions (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete restrict,
  status text not null check (status in ('SELECTING_LIAR','SELECTING_ACCOMPLICE','COMPLETED','BLOCKED','CANCELLED')),
  liar_player_id uuid references public.players(id) on delete set null,
  liar_table_id uuid references public.game_tables(id) on delete set null,
  accomplice_player_id uuid references public.players(id) on delete set null,
  started_by uuid not null references public.staff_members(id) on delete restrict,
  started_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  blocked_reason text,
  cancelled_at timestamptz
);
create unique index role_selection_one_active_session
  on public.role_selection_sessions(game_id)
  where status in ('SELECTING_LIAR','SELECTING_ACCOMPLICE');
alter table public.role_selection_sessions enable row level security;
revoke all on table public.role_selection_sessions from public, anon, authenticated;

create table public.role_selection_offers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.role_selection_sessions(id) on delete restrict,
  game_id uuid not null references public.games(id) on delete restrict,
  player_id uuid references public.players(id) on delete set null,
  role text not null check (role in ('liar','accomplice')),
  status text not null default 'PENDING' check (status in ('PENDING','ACCEPTED','DECLINED','EXPIRED','CANCELLED')),
  suitability_score integer not null,
  profile_complete boolean not null,
  offered_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  decided_at timestamptz,
  decision_command_id uuid,
  attempt_number integer not null check (attempt_number > 0),
  check (expires_at between offered_at + interval '29.999 seconds' and offered_at + interval '30.001 seconds'),
  unique (session_id, role, player_id),
  unique (session_id, role, attempt_number)
);
create unique index role_selection_one_pending_offer
  on public.role_selection_offers(session_id) where status = 'PENDING';
create unique index role_selection_one_accepted_role
  on public.role_selection_offers(session_id, role) where status = 'ACCEPTED';
alter table public.role_selection_offers enable row level security;
revoke all on table public.role_selection_offers from public, anon, authenticated;

create table public.role_selection_staff_commands (
  game_id uuid not null references public.games(id) on delete restrict,
  command_id uuid not null,
  action text not null check (action in ('START','ADVANCE')),
  session_id uuid not null references public.role_selection_sessions(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  primary key (game_id, command_id)
);
alter table public.role_selection_staff_commands enable row level security;
revoke all on table public.role_selection_staff_commands from public, anon, authenticated;

create or replace function private.role_selection_staff_id()
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_staff uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then
    raise exception 'STAFF_AUTH_REQUIRED' using errcode = 'P0001';
  end if;
  select s.id into v_staff from public.staff_members s where s.auth_user_id = auth.uid() and s.active;
  if v_staff is null then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  return v_staff;
end; $$;
revoke all on function private.role_selection_staff_id() from public, anon, authenticated;
grant execute on function private.role_selection_staff_id() to authenticated;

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
     and (v_role = 'liar' or (p.table_id = v_session.liar_table_id and p.id <> v_session.liar_player_id))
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
grant execute on function private.create_next_role_offer(uuid) to authenticated;

create or replace function private.finalize_role_selection(p_session_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_session public.role_selection_sessions%rowtype;
begin
  select * into v_session from public.role_selection_sessions where id=p_session_id for update;
  if v_session.status='COMPLETED' then return; end if;
  if v_session.liar_player_id is null or v_session.accomplice_player_id is null then raise exception 'ROLE_SELECTION_INCOMPLETE' using errcode='P0001'; end if;
  if exists(select 1 from public.game_role_assignments r where r.game_id=v_session.game_id) then raise exception 'ROLES_ALREADY_ASSIGNED' using errcode='P0001'; end if;
  insert into public.game_role_assignments(player_id,game_id,role) values
    (v_session.liar_player_id,v_session.game_id,'liar'),(v_session.accomplice_player_id,v_session.game_id,'accomplice');
  with remaining as (
    select p.id,row_number() over(order by md5(p.id::text||v_session.id::text),p.id) n
    from public.players p where p.game_id=v_session.game_id and p.id not in(v_session.liar_player_id,v_session.accomplice_player_id)
  ) insert into public.game_role_assignments(player_id,game_id,role)
    select id,v_session.game_id,case when n=1 then 'scapegoat' else 'investigator' end from remaining;
  update public.role_selection_sessions set status='COMPLETED',completed_at=clock_timestamp() where id=v_session.id;
  perform realtime.send(jsonb_build_object('kind','game_state_changed'),'game_state_changed','game:'||v_session.game_id::text,true);
end; $$;
revoke all on function private.finalize_role_selection(uuid) from public, anon, authenticated;
grant execute on function private.finalize_role_selection(uuid) to authenticated;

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
  if exists(select 1 from public.role_selection_sessions s where s.game_id=v_game.id and s.status='BLOCKED') then raise exception 'ROLE_SELECTION_BLOCKED' using errcode='P0001'; end if;
  if (select count(*) from public.players p where p.game_id=v_game.id)<3 then raise exception 'MIN_PLAYERS_REQUIRED' using errcode='P0001'; end if;
  if exists(select 1 from public.players p where p.game_id=v_game.id and (p.table_id is null or p.seat_number is null)) then raise exception 'ROSTER_NOT_READY' using errcode='P0001'; end if;
  select s.id into v_session from public.role_selection_sessions s where s.game_id=v_game.id and s.status in('SELECTING_LIAR','SELECTING_ACCOMPLICE') for update;
  if v_session is null then insert into public.role_selection_sessions(game_id,status,started_by) values(v_game.id,'SELECTING_LIAR',v_staff) returning id into v_session; perform private.create_next_role_offer(v_session); end if;
  insert into public.role_selection_staff_commands(game_id,command_id,action,session_id) values(v_game.id,p_command_id,'START',v_session);
  return query select s.id,s.status,case when s.status='SELECTING_LIAR' then 'liar' when s.status='SELECTING_ACCOMPLICE' then 'accomplice' else null end,(select count(*)::integer from public.role_selection_offers o where o.session_id=s.id) from public.role_selection_sessions s where s.id=v_session;
end; $$;
revoke all on function private.start_role_selection_impl(text,uuid) from public,anon,authenticated; grant execute on function private.start_role_selection_impl(text,uuid) to authenticated;

create or replace function public.start_role_selection(game_code text,command_id uuid)
returns table(session_id uuid,status text,role text,attempt_count integer) language sql security invoker as $$select * from private.start_role_selection_impl($1,$2)$$;
revoke execute on function public.start_role_selection(text,uuid) from public,anon,authenticated; grant execute on function public.start_role_selection(text,uuid) to authenticated;

create or replace function private.advance_role_selection_impl(p_game_code text,p_command_id uuid)
returns table(session_id uuid,status text,role text,attempt_count integer) language plpgsql security definer set search_path='' as $$
declare v_game uuid; v_session uuid;
begin
  perform private.role_selection_staff_id(); if p_command_id is null then raise exception 'INVALID_COMMAND' using errcode='P0001'; end if;
  select g.id into v_game from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,''))) for update;
  if v_game is null then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  select c.session_id into v_session from public.role_selection_staff_commands c where c.game_id=v_game and c.command_id=p_command_id;
  if v_session is null then
    select s.id into v_session from public.role_selection_sessions s where s.game_id=v_game and s.status in('SELECTING_LIAR','SELECTING_ACCOMPLICE') for update;
    if v_session is null then raise exception 'ROLE_SELECTION_NOT_ACTIVE' using errcode='P0001'; end if;
    update public.role_selection_offers o set status='EXPIRED',decided_at=clock_timestamp() where o.session_id=v_session and o.status='PENDING' and o.expires_at<=clock_timestamp();
    if not exists(select 1 from public.role_selection_offers o where o.session_id=v_session and o.status='PENDING') then perform private.create_next_role_offer(v_session); end if;
    insert into public.role_selection_staff_commands(game_id,command_id,action,session_id) values(v_game,p_command_id,'ADVANCE',v_session);
  end if;
  return query select s.id,s.status,case when s.status='SELECTING_LIAR' then 'liar' when s.status='SELECTING_ACCOMPLICE' then 'accomplice' else null end,(select count(*)::integer from public.role_selection_offers o where o.session_id=s.id) from public.role_selection_sessions s where s.id=v_session;
end; $$;
revoke all on function private.advance_role_selection_impl(text,uuid) from public,anon,authenticated; grant execute on function private.advance_role_selection_impl(text,uuid) to authenticated;
create or replace function public.advance_role_selection(game_code text,command_id uuid)
returns table(session_id uuid,status text,role text,attempt_count integer) language sql security invoker as $$select * from private.advance_role_selection_impl($1,$2)$$;
revoke execute on function public.advance_role_selection(text,uuid) from public,anon,authenticated; grant execute on function public.advance_role_selection(text,uuid) to authenticated;

create or replace function private.get_my_role_offer_impl(p_game_code text)
returns table(offer_id uuid,role text,status text,offered_at timestamptz,expires_at timestamptz,server_now timestamptz) language plpgsql security definer set search_path='' as $$
declare v_game uuid; v_player uuid; v_offer uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) is not true then raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode='P0001'; end if;
  select g.id,p.id into v_game,v_player from public.games g join public.players p on p.game_id=g.id and p.auth_user_id=auth.uid() where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,'')));
  if v_player is null then raise exception 'PLAYER_NOT_JOINED' using errcode='P0001'; end if;
  select o.id into v_offer from public.role_selection_offers o join public.role_selection_sessions s on s.id=o.session_id where o.game_id=v_game and o.player_id=v_player and s.status<>'CANCELLED' order by o.offered_at desc limit 1 for update of o;
  if v_offer is not null then update public.role_selection_offers o set status='EXPIRED',decided_at=clock_timestamp() where o.id=v_offer and o.status='PENDING' and o.expires_at<=clock_timestamp(); end if;
  return query select o.id,o.role,o.status,o.offered_at,o.expires_at,clock_timestamp() from public.role_selection_offers o where o.id=v_offer;
end; $$;
revoke all on function private.get_my_role_offer_impl(text) from public,anon,authenticated; grant execute on function private.get_my_role_offer_impl(text) to authenticated;
create or replace function public.get_my_role_offer(game_code text)
returns table(offer_id uuid,role text,status text,offered_at timestamptz,expires_at timestamptz,server_now timestamptz) language sql security invoker as $$select * from private.get_my_role_offer_impl($1)$$;
revoke execute on function public.get_my_role_offer(text) from public,anon,authenticated; grant execute on function public.get_my_role_offer(text) to authenticated;

create or replace function private.respond_to_my_role_offer_impl(p_game_code text,p_offer_id uuid,p_decision text,p_command_id uuid)
returns table(offer_id uuid,status text,decided_at timestamptz) language plpgsql security definer set search_path='' as $$
declare v_game uuid; v_player uuid; v_offer public.role_selection_offers%rowtype; v_session public.role_selection_sessions%rowtype;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) is not true then raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode='P0001'; end if;
  if upper(coalesce(p_decision,'')) not in('ACCEPT','DECLINE') or p_command_id is null then raise exception 'INVALID_DECISION' using errcode='P0001'; end if;
  select g.id,p.id into v_game,v_player from public.games g join public.players p on p.game_id=g.id and p.auth_user_id=auth.uid() where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,'')));
  if v_player is null then raise exception 'PLAYER_NOT_JOINED' using errcode='P0001'; end if;
  select * into v_offer from public.role_selection_offers where id=p_offer_id for update;
  if not found or v_offer.game_id<>v_game or v_offer.player_id<>v_player then raise exception 'ROLE_OFFER_NOT_FOUND' using errcode='P0001'; end if;
  if v_offer.decision_command_id=p_command_id then return query select v_offer.id,v_offer.status,v_offer.decided_at; return; end if;
  if v_offer.status<>'PENDING' then raise exception 'ROLE_OFFER_STALE' using errcode='P0001'; end if;
  if v_offer.expires_at<=clock_timestamp() then update public.role_selection_offers set status='EXPIRED',decided_at=clock_timestamp() where id=v_offer.id returning * into v_offer; return query select v_offer.id,v_offer.status,v_offer.decided_at; return; end if;
  update public.role_selection_offers set status=case when p_decision='ACCEPT' then 'ACCEPTED' else 'DECLINED' end,decided_at=clock_timestamp(),decision_command_id=p_command_id where id=v_offer.id returning * into v_offer;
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
revoke all on function private.respond_to_my_role_offer_impl(text,uuid,text,uuid) from public,anon,authenticated; grant execute on function private.respond_to_my_role_offer_impl(text,uuid,text,uuid) to authenticated;
create or replace function public.respond_to_my_role_offer(game_code text,offer_id uuid,decision text,command_id uuid)
returns table(offer_id uuid,status text,decided_at timestamptz) language sql security invoker as $$select * from private.respond_to_my_role_offer_impl($1,$2,$3,$4)$$;
revoke execute on function public.respond_to_my_role_offer(text,uuid,text,uuid) from public,anon,authenticated; grant execute on function public.respond_to_my_role_offer(text,uuid,text,uuid) to authenticated;

create or replace function private.get_role_selection_status_impl(p_game_code text)
returns table(session_id uuid,status text,selection_role text,attempt_count integer,pending_expires_at timestamptz,incomplete_profiles integer,blocked_reason text) language plpgsql security definer set search_path='' as $$
declare v_game uuid;
begin
  perform private.role_selection_staff_id(); select g.id into v_game from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,'')));
  if v_game is null then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  return query select s.id,s.status,case when s.status='SELECTING_LIAR' then 'liar' when s.status='SELECTING_ACCOMPLICE' then 'accomplice' else null end,count(o.id)::integer,max(o.expires_at) filter(where o.status='PENDING'),count(o.id) filter(where not o.profile_complete)::integer,s.blocked_reason from public.role_selection_sessions s left join public.role_selection_offers o on o.session_id=s.id where s.game_id=v_game group by s.id order by s.started_at desc limit 1;
end; $$;
revoke all on function private.get_role_selection_status_impl(text) from public,anon,authenticated; grant execute on function private.get_role_selection_status_impl(text) to authenticated;
create or replace function public.get_role_selection_status(game_code text)
returns table(session_id uuid,status text,selection_role text,attempt_count integer,pending_expires_at timestamptz,incomplete_profiles integer,blocked_reason text) language sql security invoker as $$select * from private.get_role_selection_status_impl($1)$$;
revoke execute on function public.get_role_selection_status(text) from public,anon,authenticated; grant execute on function public.get_role_selection_status(text) to authenticated;

-- The legacy one-shot RPC can no longer bypass consent.
create or replace function private.assign_game_roles_impl(p_game_code text,p_command_id uuid)
returns table(game_id uuid,game_code text,command_id uuid,player_count integer,assigned_at timestamptz)
language plpgsql security definer set search_path='' as $$begin raise exception 'ROLE_SELECTION_CONSENT_REQUIRED' using errcode='P0001'; end$$;

-- Cancel the active run before deleting Players; historical offers remain as audit rows.
create or replace function private.cancel_active_role_selection(p_game_id uuid)
returns void language sql security definer set search_path='' as $$
  update public.role_selection_offers set status='CANCELLED',decided_at=clock_timestamp() where game_id=p_game_id and status='PENDING';
  update public.role_selection_sessions set status='CANCELLED',cancelled_at=clock_timestamp() where game_id=p_game_id and status in('SELECTING_LIAR','SELECTING_ACCOMPLICE','BLOCKED');
$$;
revoke all on function private.cancel_active_role_selection(uuid) from public,anon,authenticated; grant execute on function private.cancel_active_role_selection(uuid) to authenticated;

create or replace function private.require_game_roles_before_reveal()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_players integer; v_roles integer;
begin
  if old.narrative_phase is distinct from new.narrative_phase and new.narrative_phase in ('role_reveal','briefing') then
    select count(*)::integer into v_players from public.players where game_id=new.id;
    select count(*)::integer into v_roles from public.game_role_assignments where game_id=new.id;
    if v_roles<>v_players or (exists(select 1 from public.role_selection_sessions s where s.game_id=new.id) and not exists(select 1 from public.role_selection_sessions s where s.game_id=new.id and s.status='COMPLETED')) then raise exception 'ROLE_SELECTION_REQUIRED' using errcode='P0001'; end if;
    if new.narrative_phase='briefing' then
      if (select count(*)::integer from public.game_role_acknowledgements where game_id=new.id) <> v_roles then
        raise exception 'ROLE_ACKNOWLEDGEMENT_REQUIRED' using errcode='P0001';
      end if;
    end if;
  end if; return new;
end; $$;

-- Extend the latest local reset helper without changing its established cleanup contract.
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
revoke all on function private.delete_game_session_runtime(uuid) from public,anon,authenticated;
grant execute on function private.delete_game_session_runtime(uuid) to authenticated;

create or replace function private.get_my_role_partner_impl(p_game_code text)
returns table(partner_name text) language plpgsql security definer set search_path='' as $$
declare v_game public.games%rowtype; v_player uuid; v_role text;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) is not true then raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode='P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,'')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  select p.id into v_player from public.players p where p.game_id=v_game.id and p.auth_user_id=auth.uid();
  if v_player is null then raise exception 'PLAYER_NOT_JOINED' using errcode='P0001'; end if;
  if v_game.narrative_phase='lobby' then return; end if;
  select r.role into v_role from public.game_role_assignments r where r.game_id=v_game.id and r.player_id=v_player;
  if v_role not in('liar','accomplice') then return; end if;
  return query select p.nickname from public.game_role_assignments r join public.players p on p.id=r.player_id where r.game_id=v_game.id and r.role=case when v_role='liar' then 'accomplice' else 'liar' end;
end; $$;
revoke all on function private.get_my_role_partner_impl(text) from public,anon,authenticated; grant execute on function private.get_my_role_partner_impl(text) to authenticated;
create or replace function public.get_my_role_partner(game_code text) returns table(partner_name text) language sql security invoker as $$select * from private.get_my_role_partner_impl($1)$$;
revoke execute on function public.get_my_role_partner(text) from public,anon,authenticated; grant execute on function public.get_my_role_partner(text) to authenticated;
