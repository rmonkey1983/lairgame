-- Table competition V1 (Game Design V1.0, section 6.3).
-- ACCURACY (0-70) stays individual: 70 x correct investigator votes / eligible investigators.
-- THEORY (0/20) and EVIDENCE (0/5/10) now come from the table's Table Theory #2:
-- the table agrees on the central lie and cites at most two pieces of evidence
-- that reached one of its Players. The individual final vote keeps only the
-- suspect and the confidence. Additive: earlier migrations are untouched.

-- 1. Schema ---------------------------------------------------------------------
alter table public.game_table_theory_history
  add column central_lie_id text,
  add column evidence_ids jsonb not null default '[]'::jsonb;
alter table public.game_table_theory_history
  add constraint game_table_theory_evidence_shape check (jsonb_typeof(evidence_ids) = 'array' and jsonb_array_length(evidence_ids) <= 2),
  add constraint game_table_theory_checkpoint_one_is_suspect_only check (checkpoint = 'CHECKPOINT_2' or (central_lie_id is null and evidence_ids = '[]'::jsonb));

-- The central lie and the evidence move to Table Theory #2: individual answers may omit them.
alter table public.game_final_scoring_answers alter column central_lie_id drop not null;
alter table public.game_final_scoring_answer_history alter column central_lie_id drop not null;

alter table public.game_table_scoring_results
  add column scoring_version text not null default 'table-scoring-v1';

-- 2. Table Theory submission ---------------------------------------------------------
drop function if exists public.submit_my_table_theory(text, text, uuid, text, text);
drop function if exists private.submit_my_table_theory_impl(text, text, uuid, text, text);

create function private.submit_my_table_theory_impl(
  p_game_code text,
  p_checkpoint text,
  p_suspected_player_id uuid,
  p_confidence text,
  p_reason text,
  p_central_lie_id text,
  p_evidence_ids jsonb
)
returns table(id uuid, game_id uuid, game_table_id uuid, checkpoint text, revision integer, phase text, suspected_player_id uuid, confidence text, reason text, central_lie_id text, evidence_ids jsonb, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_player public.players%rowtype;
  v_table public.game_tables%rowtype;
  v_existing public.game_table_theory_history%rowtype;
  v_package public.authoritative_game_packages%rowtype;
  v_revision integer;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_central_lie text := nullif(btrim(coalesce(p_central_lie_id, '')), '');
  v_evidence jsonb := coalesce(p_evidence_ids, '[]'::jsonb);
  v_submission_fingerprint text;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  if p_checkpoint not in ('CHECKPOINT_1', 'CHECKPOINT_2') or p_confidence not in ('LOW', 'MEDIUM', 'HIGH') or char_length(v_reason) not between 1 and 280 then
    raise exception 'TABLE_THEORY_INVALID' using errcode = 'P0001';
  end if;
  if jsonb_typeof(v_evidence) <> 'array' or jsonb_array_length(v_evidence) > 2
     or exists (select 1 from jsonb_array_elements(v_evidence) e where jsonb_typeof(e) <> 'string')
     or (select count(*) from jsonb_array_elements_text(v_evidence)) <> (select count(distinct value) from jsonb_array_elements_text(v_evidence)) then
    raise exception 'INVALID_THEORY_EVIDENCE' using errcode = 'P0001';
  end if;
  if p_checkpoint = 'CHECKPOINT_1' and (v_central_lie is not null or jsonb_array_length(v_evidence) > 0) then
    raise exception 'TABLE_THEORY_INVALID' using errcode = 'P0001';
  end if;
  if p_checkpoint = 'CHECKPOINT_2' and v_central_lie is null then
    raise exception 'INVALID_THEORY_WHAT' using errcode = 'P0001';
  end if;

  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, ''))) for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if (p_checkpoint = 'CHECKPOINT_1' and v_game.narrative_phase not in ('discovery', 'comparison', 'pressure'))
     or (p_checkpoint = 'CHECKPOINT_2' and (v_game.narrative_phase not in ('deliberation', 'final_vote') or v_game.final_vote_locked_at is not null)) then
    raise exception 'TABLE_THEORY_CHECKPOINT_CLOSED' using errcode = 'P0001';
  end if;
  select p.* into v_player from public.players p where p.game_id = v_game.id and p.auth_user_id = auth.uid();
  if not found then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  select gt.* into v_table from public.game_tables gt where gt.id = v_player.table_id and gt.game_id = v_game.id for update;
  if not found then raise exception 'TABLE_NOT_FOUND' using errcode = 'P0001'; end if;
  if p_suspected_player_id is null or p_suspected_player_id = v_player.id or not exists (select 1 from public.players target where target.game_id = v_game.id and target.id = p_suspected_player_id) then
    raise exception 'INVALID_THEORY_TARGET' using errcode = 'P0001';
  end if;

  if p_checkpoint = 'CHECKPOINT_2' then
    select p.* into v_package from public.authoritative_game_packages p
     where p.game_id = v_game.id and p.status = 'READY_FOR_PUBLICATION' order by p.sequence desc limit 1;
    if not found or not exists (
      select 1 from jsonb_array_elements(coalesce(v_package.package_snapshot->'sourcePayload'->'finalTheoryBlueprint'->'whatChoices', '[]'::jsonb)) c
       where c->>'id' = v_central_lie and c->>'dimension' = 'WHAT') then
      raise exception 'INVALID_THEORY_WHAT' using errcode = 'P0001';
    end if;
    -- Citable evidence: published in the catalog and delivered to at least one Player of this table.
    if exists (
      select 1 from jsonb_array_elements_text(v_evidence) e
       where not exists (select 1 from jsonb_array_elements(coalesce(v_package.evidence_catalog->'entries', '[]'::jsonb)) c where c->>'semanticEvidenceId' = e)
          or not exists (select 1 from public.player_evidence_deliveries d join public.players holder on holder.id = d.player_id and holder.game_id = d.game_id
                          where d.game_id = v_game.id and holder.table_id = v_table.id and d.evidence_id = e)) then
      raise exception 'INVALID_THEORY_EVIDENCE' using errcode = 'P0001';
    end if;
  end if;

  -- Stable across transport retries, different when any part of the theory changes.
  v_submission_fingerprint := md5(jsonb_build_array(p_checkpoint, p_suspected_player_id, upper(p_confidence), v_reason, v_central_lie, v_evidence)::text);
  select h.* into v_existing
    from public.game_table_theory_history h
   where h.game_id = v_game.id and h.game_table_id = v_table.id and h.checkpoint = p_checkpoint and h.submission_fingerprint = v_submission_fingerprint;
  if found then
    return query select v_existing.id, v_existing.game_id, v_existing.game_table_id, v_existing.checkpoint, v_existing.revision, v_existing.phase, v_existing.suspected_player_id, v_existing.confidence, v_existing.reason, v_existing.central_lie_id, v_existing.evidence_ids, v_existing.created_at;
    return;
  end if;

  select coalesce(max(h.revision), 0) + 1 into v_revision
    from public.game_table_theory_history h
   where h.game_id = v_game.id and h.game_table_id = v_table.id and h.checkpoint = p_checkpoint;
  return query
    insert into public.game_table_theory_history as h(game_id, game_table_id, checkpoint, revision, phase, suspected_player_id, confidence, reason, created_by_player_id, submission_fingerprint, central_lie_id, evidence_ids)
    values (v_game.id, v_table.id, p_checkpoint, v_revision, v_game.narrative_phase, p_suspected_player_id, p_confidence, v_reason, v_player.id, v_submission_fingerprint, v_central_lie, v_evidence)
    returning h.id, h.game_id, h.game_table_id, h.checkpoint, h.revision, h.phase, h.suspected_player_id, h.confidence, h.reason, h.central_lie_id, h.evidence_ids, h.created_at;
  perform realtime.send(jsonb_build_object('kind', 'game_state_changed'), 'game_state_changed', 'game:' || v_game.id::text, true);
end;
$$;
revoke all on function private.submit_my_table_theory_impl(text, text, uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function private.submit_my_table_theory_impl(text, text, uuid, text, text, text, jsonb) to authenticated;

create function public.submit_my_table_theory(game_code text, checkpoint text, suspected_player_id uuid, confidence text, reason text, central_lie_id text default null, evidence_ids jsonb default '[]'::jsonb)
returns table(id uuid, game_id uuid, game_table_id uuid, checkpoint text, revision integer, phase text, suspected_player_id uuid, confidence text, reason text, central_lie_id text, evidence_ids jsonb, created_at timestamptz)
language sql security invoker as $$ select * from private.submit_my_table_theory_impl($1, $2, $3, $4, $5, $6, $7); $$;
revoke execute on function public.submit_my_table_theory(text, text, uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.submit_my_table_theory(text, text, uuid, text, text, text, jsonb) to authenticated;

-- 3. Table Theory reads ----------------------------------------------------------------
drop function if exists public.load_my_table_theory(text);
drop function if exists private.load_my_table_theory_impl(text);

create function private.load_my_table_theory_impl(p_game_code text)
returns table(id uuid, game_id uuid, game_table_id uuid, table_number integer, checkpoint text, revision integer, phase text, suspected_player_id uuid, suspected_player_name text, confidence text, reason text, central_lie_id text, central_lie_label text, evidence_ids jsonb, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  return query
    select h.id, h.game_id, h.game_table_id, gt.table_number, h.checkpoint, h.revision, h.phase, h.suspected_player_id, target.nickname, h.confidence, h.reason,
           h.central_lie_id, private.table_theory_central_lie_label(h.game_id, h.central_lie_id), h.evidence_ids, h.created_at
      from public.game_table_theory_history h
      join public.games g on g.id = h.game_id
      join public.players owner on owner.game_id = h.game_id and owner.table_id = h.game_table_id and owner.auth_user_id = auth.uid()
      join public.game_tables gt on gt.id = h.game_table_id and gt.game_id = h.game_id
      join public.players target on target.id = h.suspected_player_id and target.game_id = h.game_id
     where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')))
     order by h.checkpoint, h.revision;
end;
$$;

create function private.table_theory_central_lie_label(p_game_id uuid, p_central_lie_id text)
returns text language sql stable security definer set search_path = '' as $$
  select c->>'label'
    from public.authoritative_game_packages p
    cross join lateral jsonb_array_elements(coalesce(p.package_snapshot->'sourcePayload'->'finalTheoryBlueprint'->'whatChoices', '[]'::jsonb)) c
   where p.game_id = p_game_id and p.status = 'READY_FOR_PUBLICATION' and c->>'id' = p_central_lie_id and c->>'dimension' = 'WHAT'
   order by p.sequence desc limit 1;
$$;
revoke all on function private.table_theory_central_lie_label(uuid, text) from public, anon, authenticated;
grant execute on function private.table_theory_central_lie_label(uuid, text) to authenticated;

revoke all on function private.load_my_table_theory_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_table_theory_impl(text) to authenticated;
create function public.load_my_table_theory(game_code text)
returns table(id uuid, game_id uuid, game_table_id uuid, table_number integer, checkpoint text, revision integer, phase text, suspected_player_id uuid, suspected_player_name text, confidence text, reason text, central_lie_id text, central_lie_label text, evidence_ids jsonb, created_at timestamptz)
language sql security invoker as $$ select * from private.load_my_table_theory_impl($1); $$;
revoke execute on function public.load_my_table_theory(text) from public, anon, authenticated;
grant execute on function public.load_my_table_theory(text) to authenticated;

drop function if exists public.load_staff_table_theories(text);
drop function if exists private.load_staff_table_theories_impl(text);
create function private.load_staff_table_theories_impl(p_game_code text)
returns table(id uuid, game_id uuid, game_table_id uuid, table_number integer, checkpoint text, revision integer, phase text, suspected_player_id uuid, suspected_player_name text, confidence text, reason text, central_lie_id text, central_lie_label text, evidence_ids jsonb, created_by_player_id uuid, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_game_id uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active) then
    raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001';
  end if;
  select g.id into v_game_id from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if v_game_id is null then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  return query
    select h.id, h.game_id, h.game_table_id, gt.table_number, h.checkpoint, h.revision, h.phase, h.suspected_player_id, target.nickname, h.confidence, h.reason,
           h.central_lie_id, private.table_theory_central_lie_label(h.game_id, h.central_lie_id), h.evidence_ids, h.created_by_player_id, h.created_at
      from public.game_table_theory_history h
      join public.game_tables gt on gt.id = h.game_table_id and gt.game_id = h.game_id
      join public.players target on target.id = h.suspected_player_id and target.game_id = h.game_id
     where h.game_id = v_game_id
     order by gt.table_number, h.checkpoint, h.revision;
end;
$$;
revoke all on function private.load_staff_table_theories_impl(text) from public, anon, authenticated;
grant execute on function private.load_staff_table_theories_impl(text) to authenticated;
create function public.load_staff_table_theories(game_code text)
returns table(id uuid, game_id uuid, game_table_id uuid, table_number integer, checkpoint text, revision integer, phase text, suspected_player_id uuid, suspected_player_name text, confidence text, reason text, central_lie_id text, central_lie_label text, evidence_ids jsonb, created_by_player_id uuid, created_at timestamptz)
language sql security invoker as $$ select * from private.load_staff_table_theories_impl($1); $$;
revoke execute on function public.load_staff_table_theories(text) from public, anon, authenticated;
grant execute on function public.load_staff_table_theories(text) to authenticated;

-- Choices for Table Theory #2: canonical central-lie options and evidence that reached this table.
create function private.load_my_table_theory_options_impl(p_game_code text)
returns table(central_lie_choices jsonb, evidence_choices jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  v_game_id uuid;
  v_table_id uuid;
  v_package public.authoritative_game_packages%rowtype;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  select g.id into v_game_id from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if v_game_id is null then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  select p.table_id into v_table_id from public.players p where p.game_id = v_game_id and p.auth_user_id = auth.uid();
  if v_table_id is null then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  select p.* into v_package from public.authoritative_game_packages p
   where p.game_id = v_game_id and p.status = 'READY_FOR_PUBLICATION' order by p.sequence desc limit 1;
  return query select
    coalesce((select jsonb_agg(jsonb_build_object('id', c->>'id', 'label', c->>'label') order by c->>'id')
                from jsonb_array_elements(coalesce(v_package.package_snapshot->'sourcePayload'->'finalTheoryBlueprint'->'whatChoices', '[]'::jsonb)) c
               where c->>'dimension' = 'WHAT'), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('id', delivered.evidence_id, 'label', delivered.label) order by delivered.first_sequence, delivered.evidence_id)
                from (select d.evidence_id, min(d.delivered_sequence) first_sequence, min(c->'playerSafeContent'->>'text') label
                        from public.player_evidence_deliveries d
                        join public.players holder on holder.id = d.player_id and holder.game_id = d.game_id
                        cross join lateral jsonb_array_elements(coalesce(v_package.evidence_catalog->'entries', '[]'::jsonb)) c
                       where d.game_id = v_game_id and holder.table_id = v_table_id and c->>'semanticEvidenceId' = d.evidence_id
                       group by d.evidence_id) delivered), '[]'::jsonb);
end;
$$;
revoke all on function private.load_my_table_theory_options_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_table_theory_options_impl(text) to authenticated;
create function public.load_my_table_theory_options(game_code text)
returns table(central_lie_choices jsonb, evidence_choices jsonb)
language sql security invoker as $$ select * from private.load_my_table_theory_options_impl($1); $$;
revoke execute on function public.load_my_table_theory_options(text) from public, anon, authenticated;
grant execute on function public.load_my_table_theory_options(text) to authenticated;

-- 4. Individual final vote: suspect + confidence, no self-vote ---------------------------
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
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  select p.id into v_player_id from public.players p where p.game_id = v_game.id and p.auth_user_id = auth.uid();
  if v_player_id is null then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  select r.role into v_role from public.game_role_assignments r where r.game_id = v_game.id and r.player_id = v_player_id;
  -- Central lie and evidence are answered by the table in Table Theory #2: the lists stay empty here.
  return query select
    v_game.id,
    v_player_id,
    v_role is not null,
    v_game.final_vote_locked_at is not null,
    exists (select 1 from public.game_final_scoring_answers a where a.game_id = v_game.id and a.voter_player_id = v_player_id),
    case when v_role is not null then coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'label', p.nickname || ', tavolo ' || gt.table_number) order by p.nickname, gt.table_number)
                                                    from public.players p join public.game_tables gt on gt.id = p.table_id and gt.game_id = p.game_id
                                                   where p.game_id = v_game.id and p.id <> v_player_id), '[]'::jsonb) else '[]'::jsonb end,
    '[]'::jsonb,
    '[]'::jsonb;
end;
$$;

create or replace function private.submit_final_scoring_answer_impl(p_game_code text, p_voted_liar_player_id uuid, p_central_lie_id text, p_evidence_ids jsonb, p_confidence text)
returns table(game_id uuid, voter_player_id uuid, revision integer, locked boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_voter uuid;
  v_old public.game_final_scoring_answers%rowtype;
  v_revision integer;
  v_central_lie text := nullif(btrim(coalesce(p_central_lie_id, '')), '');
  v_evidence jsonb := coalesce(p_evidence_ids, '[]'::jsonb);
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) is not true then raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001'; end if;
  if jsonb_typeof(v_evidence) <> 'array' or jsonb_array_length(v_evidence) > 2 or (select count(*) from jsonb_array_elements_text(v_evidence)) <> (select count(distinct value) from jsonb_array_elements_text(v_evidence)) then raise exception 'INVALID_SCORING_EVIDENCE' using errcode = 'P0001'; end if;
  if p_confidence is not null and p_confidence not in ('LOW','MEDIUM','HIGH') then raise exception 'INVALID_CONFIDENCE' using errcode = 'P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, ''))) for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_game.final_vote_locked_at is not null then raise exception 'FINAL_VOTE_LOCKED' using errcode = 'P0001'; end if;
  if v_game.narrative_phase <> 'final_vote' then raise exception 'FINAL_VOTE_PHASE_REQUIRED' using errcode = 'P0001'; end if;
  select p.id into v_voter from public.players p where p.game_id = v_game.id and p.auth_user_id = auth.uid();
  if v_voter is null then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  if p_voted_liar_player_id = v_voter then raise exception 'SELF_VOTE_NOT_ALLOWED' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.players p where p.game_id = v_game.id and p.id = p_voted_liar_player_id) then raise exception 'INVALID_THEORY_WHO' using errcode = 'P0001'; end if;
  -- Optional legacy fields: still validated when sent, never used by table-competition-v1 scoring.
  if v_central_lie is not null and not exists (select 1 from public.authoritative_game_packages p cross join lateral jsonb_array_elements(p.package_snapshot->'sourcePayload'->'finalTheoryBlueprint'->'whatChoices') c where p.game_id = v_game.id and p.status = 'READY_FOR_PUBLICATION' and c->>'id' = v_central_lie and c->>'dimension' = 'WHAT') then raise exception 'INVALID_THEORY_WHAT' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_array_elements_text(v_evidence) e where not exists (select 1 from public.authoritative_game_packages p cross join lateral jsonb_array_elements(p.evidence_catalog->'entries') c where p.game_id = v_game.id and p.status = 'READY_FOR_PUBLICATION' and c->>'semanticEvidenceId' = e) or not exists (select 1 from public.player_evidence_deliveries d where d.game_id = v_game.id and d.player_id = v_voter and d.evidence_id = e)) then raise exception 'INVALID_SCORING_EVIDENCE' using errcode = 'P0001'; end if;
  select a.* into v_old from public.game_final_scoring_answers a where a.game_id = v_game.id and a.voter_player_id = v_voter;
  if found and v_old.voted_liar_player_id = p_voted_liar_player_id and v_old.central_lie_id is not distinct from v_central_lie and v_old.evidence_ids = v_evidence and v_old.confidence is not distinct from p_confidence then return query select v_game.id, v_voter, v_old.revision, false; return; end if;
  if not exists (select 1 from public.game_role_assignments r where r.game_id = v_game.id and r.player_id = v_voter) then raise exception 'SCORING_NOT_REQUIRED' using errcode = 'P0001'; end if;
  v_revision := coalesce(v_old.revision, 0) + 1;
  insert into public.game_final_scoring_answer_history(game_id, voter_player_id, revision, voted_liar_player_id, central_lie_id, evidence_ids, confidence) values (v_game.id, v_voter, v_revision, p_voted_liar_player_id, v_central_lie, v_evidence, p_confidence);
  insert into public.game_final_scoring_answers(game_id, voter_player_id, voted_liar_player_id, central_lie_id, evidence_ids, confidence, revision) values (v_game.id, v_voter, p_voted_liar_player_id, v_central_lie, v_evidence, p_confidence, v_revision)
    on conflict on constraint game_final_scoring_answers_pkey do update set voted_liar_player_id = excluded.voted_liar_player_id, central_lie_id = excluded.central_lie_id, evidence_ids = excluded.evidence_ids, confidence = excluded.confidence, revision = excluded.revision, updated_at = now();
  return query select v_game.id, v_voter, v_revision, false;
end;
$$;

-- 5. Publication: table-competition-v1 ------------------------------------------------------
create or replace function private.publish_table_scoring_impl(p_game_code text)
returns table(table_number integer, score numeric, eligible_count integer, liar_points numeric, central_lie_points numeric, evidence_points numeric, competitive boolean, rank integer, tie_group integer)
language plpgsql security definer set search_path = '' as $$
declare v_game public.games%rowtype;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active) then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, ''))) for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_game.final_vote_locked_at is null or v_game.narrative_phase <> 'reveal' or not exists (select 1 from public.game_scenario_truth t where t.game_id = v_game.id and t.status = 'LOCKED') then raise exception 'REVEAL_NOT_READY' using errcode = 'P0001'; end if;
  if exists (select 1 from public.game_table_scoring_results r where r.game_id = v_game.id) then
    return query select r.table_number, r.score, r.eligible_count, r.liar_points, r.central_lie_points, r.evidence_points, r.competitive, r.rank, r.tie_group from public.game_table_scoring_results r where r.game_id = v_game.id order by r.rank nulls last, r.table_number;
    return;
  end if;
  with canonical as (
    select p.package_snapshot->'sourcePayload'->'finalTheoryBlueprint'->>'correctWhatChoiceId' central_lie_id,
           coalesce((select array_agg(c->>'semanticEvidenceId') from jsonb_array_elements(p.evidence_catalog->'entries') c where c->>'decisive' = 'true'), array[]::text[]) evidence_ids
      from public.authoritative_game_packages p
     where p.game_id = v_game.id and p.status = 'READY_FOR_PUBLICATION' order by p.sequence desc limit 1
  ), eligible as (
    -- Investigators and the Scapegoat assigned to the table; a missing vote counts zero.
    select p.table_id, p.id, case when a.voted_liar_player_id = liar.player_id then 70 else 0 end::numeric lp
      from public.players p
      join public.game_role_assignments role on role.game_id = p.game_id and role.player_id = p.id
      left join public.game_role_assignments liar on liar.game_id = p.game_id and liar.role = 'liar'
      left join public.game_final_scoring_answers a on a.game_id = p.game_id and a.voter_player_id = p.id
     where p.game_id = v_game.id and role.role in ('investigator', 'scapegoat')
       and (a.voter_player_id is not null or not exists (select 1 from public.game_player_exclusions x where x.game_id = p.game_id and x.player_id = p.id))
  ), final_theory as (
    -- The latest Table Theory #2 revision is the table's answer; it is frozen when the vote locks.
    select distinct on (h.game_table_id) h.game_table_id, h.central_lie_id, h.evidence_ids
      from public.game_table_theory_history h
     where h.game_id = v_game.id and h.checkpoint = 'CHECKPOINT_2'
     order by h.game_table_id, h.revision desc
  ), scores as (
    select gt.id table_id, gt.table_number, count(e.id)::integer eligible_count,
           round(coalesce(avg(e.lp), 0), 2) lp,
           (case when ft.central_lie_id = c.central_lie_id then 20 else 0 end)::numeric cp,
           (least(2, (select count(distinct ev) from jsonb_array_elements_text(coalesce(ft.evidence_ids, '[]'::jsonb)) ev where ev = any(c.evidence_ids))::integer) * 5)::numeric ep
      from public.game_tables gt
      cross join canonical c
      left join eligible e on e.table_id = gt.id
      left join final_theory ft on ft.game_table_id = gt.id
     where gt.game_id = v_game.id
     group by gt.id, gt.table_number, ft.central_lie_id, ft.evidence_ids, c.central_lie_id, c.evidence_ids
  ), totals as (
    select s.*, case when s.eligible_count = 0 then null else s.lp + s.cp + s.ep end score, s.eligible_count > 0 competitive from scores s
  ), ranked as (
    select t.*, case when t.score is null then null else rank() over (order by t.score desc nulls last)::integer end r from totals t
  )
  insert into public.game_table_scoring_results(game_id, table_id, table_number, score, eligible_count, liar_points, central_lie_points, evidence_points, competitive, rank, tie_group, scoring_version)
  select v_game.id, ranked.table_id, ranked.table_number, ranked.score, ranked.eligible_count, ranked.lp, ranked.cp, ranked.ep, ranked.competitive, ranked.r, ranked.r, 'table-competition-v1' from ranked;
  perform realtime.send(jsonb_build_object('kind', 'game_state_changed'), 'game_state_changed', 'game:' || v_game.id::text, true);
  return query select r.table_number, r.score, r.eligible_count, r.liar_points, r.central_lie_points, r.evidence_points, r.competitive, r.rank, r.tie_group from public.game_table_scoring_results r where r.game_id = v_game.id order by r.rank nulls last, r.table_number;
end;
$$;
