-- v0.25: authoritative final votes and compact Brain decision-set history.
-- No ScenarioTruth, player-facing analysis or AI material is stored here.

alter table public.games add column final_vote_locked_at timestamptz;
alter table public.players add constraint players_game_id_id_key unique (game_id, id);

create table public.game_final_votes (
  session_id uuid not null references public.games(id) on delete restrict,
  voter_player_id uuid not null,
  target_player_id uuid not null,
  confidence text check (confidence is null or confidence in ('LOW','MEDIUM','HIGH')),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (session_id, voter_player_id),
  foreign key (session_id, voter_player_id) references public.players(game_id, id) on delete restrict,
  foreign key (session_id, target_player_id) references public.players(game_id, id) on delete restrict,
  check (voter_player_id <> target_player_id)
);

create index game_final_votes_target_idx on public.game_final_votes (session_id, target_player_id);
alter table public.game_final_votes enable row level security;
revoke all on table public.game_final_votes from public, anon, authenticated;

create table public.brain_decision_history (
  session_id uuid not null references public.games(id) on delete restrict,
  sequence integer not null check (sequence > 0),
  phase text not null,
  decision_id text not null,
  decision_type text not null check (decision_type in ('NO_ACTION','LOW_ENGAGEMENT','HIGH_LIAR_EXPOSURE','LOW_LIAR_EXPOSURE','THEORY_COLLAPSE','TRUST_OPPORTUNITY','INACTIVE_PLAYER','TABLE_IMBALANCE')),
  severity text not null check (severity in ('INFO','LOW','MEDIUM','HIGH')),
  scope jsonb not null check (jsonb_typeof(scope) = 'object'),
  evidence jsonb not null check (jsonb_typeof(evidence) = 'object'),
  set_fingerprint text not null check (btrim(set_fingerprint) <> ''),
  fingerprint text not null check (btrim(fingerprint) <> ''),
  created_at timestamptz not null default now(),
  primary key (session_id, sequence),
  unique (session_id, set_fingerprint, decision_id),
  unique (session_id, fingerprint)
);
create index brain_decision_history_order_idx on public.brain_decision_history(session_id, sequence);
alter table public.brain_decision_history enable row level security;
revoke all on table public.brain_decision_history from public, anon, authenticated;

create or replace function private.broadcast_final_vote_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('kind','game_state_changed'),'game_state_changed','game:' || new.session_id::text,true);
  return new;
end;
$$;
revoke all on function private.broadcast_final_vote_changed() from public, anon, authenticated;
create trigger game_final_votes_broadcast_state_change after insert or update on public.game_final_votes
for each row execute function private.broadcast_final_vote_changed();

create or replace function private.submit_final_vote_impl(p_game_code text, p_target_player_id uuid, p_confidence text default null)
returns table(session_id uuid, voter_player_id uuid, target_player_id uuid, confidence text, submitted_at timestamptz, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_game public.games%rowtype; v_voter uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean,false) is not true then raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode='P0001'; end if;
  if p_confidence is not null and p_confidence not in ('LOW','MEDIUM','HIGH') then raise exception 'INVALID_VOTE_CONFIDENCE' using errcode='P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code,''))) for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  if v_game.final_vote_locked_at is not null then raise exception 'FINAL_VOTE_LOCKED' using errcode='P0001'; end if;
  if v_game.narrative_phase <> 'final_vote' then raise exception 'FINAL_VOTE_PHASE_REQUIRED' using errcode='P0001'; end if;
  select p.id into v_voter from public.players p where p.game_id=v_game.id and p.auth_user_id=auth.uid();
  if v_voter is null then raise exception 'PLAYER_NOT_JOINED' using errcode='P0001'; end if;
  if p_target_player_id is null or p_target_player_id = v_voter or not exists (select 1 from public.players p where p.game_id=v_game.id and p.id=p_target_player_id) then raise exception 'INVALID_VOTE_TARGET' using errcode='P0001'; end if;
  insert into public.game_final_votes(session_id,voter_player_id,target_player_id,confidence)
  values (v_game.id,v_voter,p_target_player_id,p_confidence)
  on conflict on constraint game_final_votes_pkey do update set target_player_id=excluded.target_player_id,confidence=excluded.confidence,updated_at=now();
  return query select v.session_id,v.voter_player_id,v.target_player_id,v.confidence,v.submitted_at,v.updated_at from public.game_final_votes v where v.session_id=v_game.id and v.voter_player_id=v_voter;
end;
$$;
revoke all on function private.submit_final_vote_impl(text,uuid,text) from public, anon, authenticated;
grant execute on function private.submit_final_vote_impl(text,uuid,text) to authenticated;
create or replace function public.submit_final_vote(game_code text, target_player_id uuid, confidence text default null)
returns table(session_id uuid, voter_player_id uuid, target_player_id uuid, confidence text, submitted_at timestamptz, updated_at timestamptz)
language sql security invoker as $$ select * from private.submit_final_vote_impl($1,$2,$3); $$;
revoke execute on function public.submit_final_vote(text,uuid,text) from public, anon, authenticated;
grant execute on function public.submit_final_vote(text,uuid,text) to authenticated;

create or replace function private.load_my_final_vote_impl(p_game_code text)
returns table(session_id uuid, target_player_id uuid, confidence text, submitted_at timestamptz, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean,false) is not true then raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode='P0001'; end if;
  return query select v.session_id,v.target_player_id,v.confidence,v.submitted_at,v.updated_at from public.game_final_votes v join public.games g on g.id=v.session_id join public.players p on p.id=v.voter_player_id and p.game_id=v.session_id where upper(btrim(g.code))=upper(btrim(p_game_code)) and p.auth_user_id=auth.uid();
end;
$$;
revoke all on function private.load_my_final_vote_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_final_vote_impl(text) to authenticated;
create or replace function public.load_my_final_vote(game_code text)
returns table(session_id uuid, target_player_id uuid, confidence text, submitted_at timestamptz, updated_at timestamptz)
language sql security invoker as $$ select * from private.load_my_final_vote_impl($1); $$;
revoke execute on function public.load_my_final_vote(text) from public, anon, authenticated;
grant execute on function public.load_my_final_vote(text) to authenticated;

create or replace function private.load_staff_final_voting_impl(p_session_id uuid)
returns table(session_id uuid, eligible_voter_id uuid, voter_player_id uuid, target_player_id uuid, confidence text, submitted_at timestamptz, locked boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id=auth.uid() and s.active=true) then raise exception 'STAFF_ACCESS_DENIED' using errcode='P0001'; end if;
  return query select p.game_id,p.id,v.voter_player_id,v.target_player_id,v.confidence,v.submitted_at,(g.final_vote_locked_at is not null) from public.games g join public.players p on p.game_id=g.id left join public.game_final_votes v on v.session_id=p.game_id and v.voter_player_id=p.id where g.id=p_session_id order by p.id;
end;
$$;
revoke all on function private.load_staff_final_voting_impl(uuid) from public, anon, authenticated;
grant execute on function private.load_staff_final_voting_impl(uuid) to authenticated;
create or replace function public.load_staff_final_voting(session_id uuid)
returns table(session_id uuid, eligible_voter_id uuid, voter_player_id uuid, target_player_id uuid, confidence text, submitted_at timestamptz, locked boolean)
language sql security invoker as $$ select * from private.load_staff_final_voting_impl($1); $$;
revoke execute on function public.load_staff_final_voting(uuid) from public, anon, authenticated;
grant execute on function public.load_staff_final_voting(uuid) to authenticated;

create or replace function private.append_brain_decision_set_impl(p_session_id uuid,p_phase text,p_set_fingerprint text,p_decisions jsonb)
returns table(session_id uuid, sequence integer, phase text, decision_id text, decision_type text, severity text, scope jsonb, evidence jsonb, set_fingerprint text, fingerprint text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_decision jsonb; v_id text; v_sequence integer; v_count integer := 0;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id=auth.uid() and s.active=true) then raise exception 'STAFF_ACCESS_DENIED' using errcode='P0001'; end if;
  if p_session_id is null or p_phase not in ('lobby','role_reveal','briefing','discovery','comparison','pressure','deliberation','final_vote','reveal','social_warmup','trust','investigation','doubt','final_theory','voting','locked','results') or btrim(coalesce(p_set_fingerprint,''))='' or jsonb_typeof(p_decisions)<>'array' then raise exception 'DECISION_SET_INVALID' using errcode='P0001'; end if;
  perform 1 from public.games g where g.id=p_session_id for update;
  if not found then raise exception 'SESSION_NOT_FOUND' using errcode='P0001'; end if;
  if exists (select 1 from public.brain_decision_history h where h.session_id=p_session_id and h.set_fingerprint=btrim(p_set_fingerprint)) then return query select h.session_id,h.sequence,h.phase,h.decision_id,h.decision_type,h.severity,h.scope,h.evidence,h.set_fingerprint,h.fingerprint,h.created_at from public.brain_decision_history h where h.session_id=p_session_id and h.set_fingerprint=btrim(p_set_fingerprint) order by h.sequence; return; end if;
  for v_decision in select value from jsonb_array_elements(p_decisions) loop
    v_count := v_count + 1;
    v_id := btrim(coalesce(v_decision->>'decisionId',''));
    if v_id='' or v_decision->>'decisionType' not in ('NO_ACTION','LOW_ENGAGEMENT','HIGH_LIAR_EXPOSURE','LOW_LIAR_EXPOSURE','THEORY_COLLAPSE','TRUST_OPPORTUNITY','INACTIVE_PLAYER','TABLE_IMBALANCE') or v_decision->>'severity' not in ('INFO','LOW','MEDIUM','HIGH') or jsonb_typeof(v_decision->'scope')<>'object' or jsonb_typeof(v_decision->'evidence')<>'object' or exists (select 1 from jsonb_object_keys(v_decision->'scope') as key where key not in ('type','tableId','playerId')) or exists (select 1 from jsonb_object_keys(v_decision->'evidence') as key where key not in ('phase','metrics','thresholds','mostSuspectedPlayerId','playerActivity','tableMetrics')) or v_decision::text ~* '"(ScenarioTruth|rawProviderResponse|hiddenTruth|liarSecret)"' then raise exception 'DECISION_INVALID' using errcode='P0001'; end if;
    v_sequence := coalesce((select max(h.sequence) from public.brain_decision_history h where h.session_id=p_session_id),0)+1;
    insert into public.brain_decision_history(session_id,sequence,phase,decision_id,decision_type,severity,scope,evidence,set_fingerprint,fingerprint) values (p_session_id,v_sequence,p_phase,v_id,v_decision->>'decisionType',v_decision->>'severity',v_decision->'scope',v_decision->'evidence',btrim(p_set_fingerprint),btrim(p_set_fingerprint)||':'||v_id) returning public.brain_decision_history.session_id, public.brain_decision_history.sequence, public.brain_decision_history.phase, public.brain_decision_history.decision_id, public.brain_decision_history.decision_type, public.brain_decision_history.severity, public.brain_decision_history.scope, public.brain_decision_history.evidence, public.brain_decision_history.set_fingerprint, public.brain_decision_history.fingerprint, public.brain_decision_history.created_at into session_id, sequence, phase, decision_id, decision_type, severity, scope, evidence, set_fingerprint, fingerprint, created_at;
    return next;
  end loop;
  if v_count=0 then
    v_sequence := coalesce((select max(h.sequence) from public.brain_decision_history h where h.session_id=p_session_id),0)+1;
    insert into public.brain_decision_history(session_id,sequence,phase,decision_id,decision_type,severity,scope,evidence,set_fingerprint,fingerprint) values (p_session_id,v_sequence,p_phase,'__EMPTY__','NO_ACTION','INFO','{"type":"SESSION"}'::jsonb,'{}'::jsonb,btrim(p_set_fingerprint),btrim(p_set_fingerprint)||':__EMPTY__') returning public.brain_decision_history.session_id, public.brain_decision_history.sequence, public.brain_decision_history.phase, public.brain_decision_history.decision_id, public.brain_decision_history.decision_type, public.brain_decision_history.severity, public.brain_decision_history.scope, public.brain_decision_history.evidence, public.brain_decision_history.set_fingerprint, public.brain_decision_history.fingerprint, public.brain_decision_history.created_at into session_id, sequence, phase, decision_id, decision_type, severity, scope, evidence, set_fingerprint, fingerprint, created_at;
    return next;
  end if;
  perform private.append_brain_snapshot_impl(p_session_id,'DECISION_CHANGED',p_phase,null,'decision-set:'||p_session_id::text||':'||btrim(p_set_fingerprint),'{}'::jsonb);
end;
$$;
revoke all on function private.append_brain_decision_set_impl(uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function private.append_brain_decision_set_impl(uuid,text,text,jsonb) to authenticated;
create or replace function public.append_brain_decision_set(session_id uuid, phase text, set_fingerprint text, decisions jsonb)
returns table(session_id uuid, sequence integer, phase text, decision_id text, decision_type text, severity text, scope jsonb, evidence jsonb, set_fingerprint text, fingerprint text, created_at timestamptz)
language sql security invoker as $$ select * from private.append_brain_decision_set_impl($1,$2,$3,$4); $$;
revoke execute on function public.append_brain_decision_set(uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.append_brain_decision_set(uuid,text,text,jsonb) to authenticated;

create or replace function private.load_brain_decision_history_impl(p_session_id uuid)
returns table(session_id uuid, sequence integer, phase text, decision_id text, decision_type text, severity text, scope jsonb, evidence jsonb, set_fingerprint text, fingerprint text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id=auth.uid() and s.active=true) then raise exception 'STAFF_ACCESS_DENIED' using errcode='P0001'; end if;
  return query select h.session_id,h.sequence,h.phase,h.decision_id,h.decision_type,h.severity,h.scope,h.evidence,h.set_fingerprint,h.fingerprint,h.created_at from public.brain_decision_history h where h.session_id=p_session_id order by h.sequence;
end;
$$;
revoke all on function private.load_brain_decision_history_impl(uuid) from public, anon, authenticated;
grant execute on function private.load_brain_decision_history_impl(uuid) to authenticated;
create or replace function public.load_brain_decision_history(session_id uuid)
returns table(session_id uuid, sequence integer, phase text, decision_id text, decision_type text, severity text, scope jsonb, evidence jsonb, set_fingerprint text, fingerprint text, created_at timestamptz)
language sql security invoker as $$ select * from private.load_brain_decision_history_impl($1); $$;
revoke execute on function public.load_brain_decision_history(uuid) from public, anon, authenticated;
grant execute on function public.load_brain_decision_history(uuid) to authenticated;

-- Leaving final_vote is the existing, authoritative phase lock.
create or replace function private.lock_final_vote_on_reveal()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.to_phase='reveal' and new.from_phase='final_vote' then
    update public.games set final_vote_locked_at=coalesce(final_vote_locked_at,now()) where id=new.game_id;
    insert into public.brain_snapshots(session_id,sequence,phase,reason,related_entity_id,fingerprint,metrics)
    values (new.game_id,coalesce((select max(s.sequence) from public.brain_snapshots s where s.session_id=new.game_id),0)+1,'reveal','FINAL_VOTE_LOCKED',new.command_id::text,'final-vote-locked:'||new.game_id::text||':'||new.command_id::text,'{}'::jsonb)
    on conflict (session_id,fingerprint) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.lock_final_vote_on_reveal() from public, anon, authenticated;
create trigger final_vote_lock_on_reveal after insert on public.game_narrative_phase_commands for each row execute function private.lock_final_vote_on_reveal();

create or replace function private.capture_brain_command_snapshot()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_phase text; v_reason text; v_entity text; v_fingerprint text;
begin
  select g.narrative_phase into v_phase from public.games g where g.id=coalesce(new.session_id,old.session_id);
  if tg_table_name='brain_regia_proposals' and new.status='APPROVED' then v_reason='INTERVENTION_APPROVED'; v_entity=new.proposal_id::text; v_fingerprint='regia-approved:'||new.session_id::text||':'||new.proposal_id::text;
  elsif tg_table_name='brain_missions' then v_reason=case when new.status='ACTIVE' and tg_op='INSERT' then 'MISSION_ACTIVATED' when new.status in ('COMPLETED','FAILED','EXPIRED') then 'MISSION_OUTCOME' else null end; v_entity=new.mission_id::text; v_fingerprint=case when v_reason is null then null else 'mission:'||v_reason||':'||new.session_id::text||':'||new.mission_id::text||':'||coalesce(new.outcome_at::text,new.activated_at::text,'') end;
  end if;
  if v_reason is not null then
    perform 1 from public.games g where g.id = new.session_id for update;
    insert into public.brain_snapshots(session_id,sequence,phase,reason,related_entity_id,fingerprint,metrics)
    values (new.session_id,coalesce((select max(s.sequence) from public.brain_snapshots s where s.session_id=new.session_id),0)+1,v_phase,v_reason,v_entity,v_fingerprint,'{}'::jsonb)
    on conflict (session_id,fingerprint) do nothing;
  end if;
  return coalesce(new,old);
end;
$$;
revoke all on function private.capture_brain_command_snapshot() from public, anon, authenticated;
create trigger brain_regia_approved_snapshot after update of status on public.brain_regia_proposals for each row when (new.status='APPROVED' and old.status is distinct from new.status) execute function private.capture_brain_command_snapshot();
create trigger brain_mission_snapshot after insert or update of status on public.brain_missions for each row execute function private.capture_brain_command_snapshot();
