-- V1.1: make the existing Table Theory command retry-safe and expose only
-- already delivered, decisive Player-safe evidence at reveal.

alter table public.game_table_theory_history
  add column submission_fingerprint text;

create unique index game_table_theory_submission_fingerprint_idx
  on public.game_table_theory_history (game_id, game_table_id, checkpoint, submission_fingerprint)
  where submission_fingerprint is not null;

create or replace function private.submit_my_table_theory_impl(
  p_game_code text,
  p_checkpoint text,
  p_suspected_player_id uuid,
  p_confidence text,
  p_reason text
)
returns table(id uuid, game_id uuid, game_table_id uuid, checkpoint text, revision integer, phase text, suspected_player_id uuid, confidence text, reason text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_player public.players%rowtype;
  v_table public.game_tables%rowtype;
  v_existing public.game_table_theory_history%rowtype;
  v_revision integer;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_submission_fingerprint text;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  if p_checkpoint not in ('CHECKPOINT_1', 'CHECKPOINT_2') or p_confidence not in ('LOW', 'MEDIUM', 'HIGH') or char_length(v_reason) not between 1 and 280 then
    raise exception 'TABLE_THEORY_INVALID' using errcode = 'P0001';
  end if;
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, ''))) for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if (p_checkpoint = 'CHECKPOINT_1' and v_game.narrative_phase not in ('discovery', 'comparison', 'pressure'))
     or (p_checkpoint = 'CHECKPOINT_2' and v_game.narrative_phase not in ('deliberation', 'final_vote')) then
    raise exception 'TABLE_THEORY_CHECKPOINT_CLOSED' using errcode = 'P0001';
  end if;
  select p.* into v_player from public.players p where p.game_id = v_game.id and p.auth_user_id = auth.uid();
  if not found then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  select gt.* into v_table from public.game_tables gt where gt.id = v_player.table_id and gt.game_id = v_game.id for update;
  if not found then raise exception 'TABLE_NOT_FOUND' using errcode = 'P0001'; end if;
  if p_suspected_player_id is null or p_suspected_player_id = v_player.id or not exists (select 1 from public.players target where target.game_id = v_game.id and target.id = p_suspected_player_id) then
    raise exception 'INVALID_THEORY_TARGET' using errcode = 'P0001';
  end if;

  -- The fingerprint is derived server-side from the logical submission. It is
  -- stable across transport retries but changes when the theory changes.
  v_submission_fingerprint := md5(jsonb_build_array(p_checkpoint, p_suspected_player_id, upper(p_confidence), v_reason)::text);
  select h.* into v_existing
    from public.game_table_theory_history h
   where h.game_id = v_game.id
     and h.game_table_id = v_table.id
     and h.checkpoint = p_checkpoint
     and h.submission_fingerprint = v_submission_fingerprint;
  if found then
    return query select v_existing.id, v_existing.game_id, v_existing.game_table_id, v_existing.checkpoint, v_existing.revision, v_existing.phase, v_existing.suspected_player_id, v_existing.confidence, v_existing.reason, v_existing.created_at;
    return;
  end if;

  select coalesce(max(h.revision), 0) + 1 into v_revision
    from public.game_table_theory_history h
   where h.game_id = v_game.id and h.game_table_id = v_table.id and h.checkpoint = p_checkpoint;
  return query
    insert into public.game_table_theory_history(game_id, game_table_id, checkpoint, revision, phase, suspected_player_id, confidence, reason, created_by_player_id, submission_fingerprint)
    values (v_game.id, v_table.id, p_checkpoint, v_revision, v_game.narrative_phase, p_suspected_player_id, p_confidence, v_reason, v_player.id, v_submission_fingerprint)
    returning public.game_table_theory_history.id, public.game_table_theory_history.game_id, public.game_table_theory_history.game_table_id, public.game_table_theory_history.checkpoint, public.game_table_theory_history.revision, public.game_table_theory_history.phase, public.game_table_theory_history.suspected_player_id, public.game_table_theory_history.confidence, public.game_table_theory_history.reason, public.game_table_theory_history.created_at;
  perform realtime.send(jsonb_build_object('kind', 'game_state_changed'), 'game_state_changed', 'game:' || v_game.id::text, true);
end;
$$;

-- Existing public wrapper signature and grants remain unchanged.

create or replace function private.load_my_simplified_reveal_key_evidence_impl(p_game_code text)
returns table(status text, key_evidence jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_player_id uuid;
  v_evidence jsonb;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  select p.id into v_player_id from public.players p where p.game_id = v_game.id and p.auth_user_id = auth.uid();
  if v_player_id is null then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  if v_game.narrative_phase <> 'reveal' and v_game.lifecycle <> 'completed' then
    return query select 'UNAVAILABLE'::text, '[]'::jsonb;
    return;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('evidenceId', d.evidence_id, 'text', c.text) order by d.delivered_sequence), '[]'::jsonb)
    into v_evidence
    from public.player_evidence_deliveries d
    join public.game_evidence_content c on c.game_id = d.game_id and c.evidence_id = d.evidence_id
    join lateral (
      select value as entry
        from public.authoritative_game_packages package
        cross join lateral jsonb_array_elements(package.evidence_catalog->'entries')
       where package.game_id = v_game.id
         and package.status = 'READY_FOR_PUBLICATION'
       order by package.sequence desc
       limit 1
    ) catalog on catalog.entry->>'semanticEvidenceId' = d.evidence_id
   where d.game_id = v_game.id
     and d.player_id = v_player_id
     and catalog.entry->>'decisive' = 'true';
  return query select 'AVAILABLE'::text, v_evidence;
end;
$$;

revoke all on function private.load_my_simplified_reveal_key_evidence_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_simplified_reveal_key_evidence_impl(text) to authenticated;

create or replace function public.load_my_simplified_reveal_key_evidence(game_code text)
returns table(status text, key_evidence jsonb)
language sql security invoker
as $$ select * from private.load_my_simplified_reveal_key_evidence_impl($1); $$;

revoke all on function public.load_my_simplified_reveal_key_evidence(text) from public, anon;
grant execute on function public.load_my_simplified_reveal_key_evidence(text) to authenticated;

-- The V1 aggregate projection grouped by the display values only. Include the
-- authoritative suspect ids as well so the Player-safe change projection is
-- executable when histories contain different suspects.
create or replace function private.load_my_simplified_reveal_aggregates_impl(p_game_code text)
returns table(status text, vote_distribution jsonb, confidence_distribution jsonb, theory_changes jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_game.narrative_phase <> 'reveal' and v_game.lifecycle <> 'completed' then raise exception 'REVEAL_NOT_READY' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.players p where p.game_id = v_game.id and p.auth_user_id = auth.uid()) then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  return query select
    'AVAILABLE'::text,
    coalesce((select jsonb_agg(jsonb_build_object('playerId', p.id, 'displayName', p.nickname, 'votes', v.votes) order by p.nickname, p.id)
      from (select target_player_id, count(*)::integer as votes from public.game_final_votes where session_id = v_game.id group by target_player_id) v
      join public.players p on p.game_id = v_game.id and p.id = v.target_player_id), '[]'::jsonb),
    jsonb_build_object(
      'LOW', (select count(*)::integer from public.game_final_votes where session_id = v_game.id and confidence = 'LOW'),
      'MEDIUM', (select count(*)::integer from public.game_final_votes where session_id = v_game.id and confidence = 'MEDIUM'),
      'HIGH', (select count(*)::integer from public.game_final_votes where session_id = v_game.id and confidence = 'HIGH'),
      'UNSET', (select count(*)::integer from public.game_final_votes where session_id = v_game.id and confidence is null)
    ),
    coalesce((select jsonb_agg(jsonb_build_object(
      'tableNumber', grouped.table_number,
      'checkpoint', grouped.checkpoint,
      'revisions', grouped.revisions,
      'initialPlayerName', grouped.initial_suspect,
      'finalPlayerName', grouped.final_suspect,
      'initialConfidence', grouped.initial_confidence,
      'finalConfidence', grouped.final_confidence
    ) order by grouped.table_number, grouped.checkpoint)
      from (
        select gt.table_number, h.checkpoint, count(*)::integer as revisions,
          initial.suspected_player_id as initial_suspected_player_id,
          final.suspected_player_id as final_suspected_player_id,
          (array_agg(initial_player.nickname order by initial.revision))[1] as initial_suspect,
          (array_agg(final_player.nickname order by final.revision desc))[1] as final_suspect,
          (array_agg(initial.confidence order by initial.revision))[1] as initial_confidence,
          (array_agg(final.confidence order by final.revision desc))[1] as final_confidence
        from public.game_table_theory_history h
        join public.game_tables gt on gt.game_id = h.game_id and gt.id = h.game_table_id
        join public.game_table_theory_history initial on initial.game_id = h.game_id and initial.game_table_id = h.game_table_id and initial.checkpoint = h.checkpoint and initial.revision = 1
        join public.game_table_theory_history final on final.game_id = h.game_id and final.game_table_id = h.game_table_id and final.checkpoint = h.checkpoint and final.revision = (select max(last.revision) from public.game_table_theory_history last where last.game_id = h.game_id and last.game_table_id = h.game_table_id and last.checkpoint = h.checkpoint)
        join public.players initial_player on initial_player.game_id = h.game_id and initial_player.id = initial.suspected_player_id
        join public.players final_player on final_player.game_id = h.game_id and final_player.id = final.suspected_player_id
        where h.game_id = v_game.id
        group by gt.table_number, h.checkpoint, initial.revision, final.revision, initial.suspected_player_id, final.suspected_player_id, initial_player.nickname, final_player.nickname, initial.confidence, final.confidence
        having count(*) > 1 or initial.suspected_player_id is distinct from final.suspected_player_id or initial.confidence is distinct from final.confidence
      ) grouped), '[]'::jsonb);
end;
$$;
revoke all on function private.load_my_simplified_reveal_aggregates_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_simplified_reveal_aggregates_impl(text) to authenticated;

-- V1 profile/feedback commands used an unqualified conflict target. Keep the
-- existing contracts and only remove the PL/pgSQL output-variable ambiguity.
create or replace function private.save_my_player_profile_impl(
  p_game_code text,
  p_participation_level text,
  p_exposure_level text,
  p_social_style text
)
returns table(game_id uuid, player_id uuid, participation_level text, exposure_level text, social_style text, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_player public.players%rowtype;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001'; end if;
  if p_participation_level not in ('low', 'medium', 'high') or p_exposure_level not in ('low', 'medium', 'high') or p_social_style not in ('observer', 'balanced', 'expressive') then raise exception 'PROFILE_INVALID' using errcode = 'P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_game.narrative_phase not in ('lobby', 'role_reveal') then raise exception 'PROFILE_PHASE_CLOSED' using errcode = 'P0001'; end if;
  select p.* into v_player from public.players p where p.game_id = v_game.id and p.auth_user_id = auth.uid();
  if not found then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  return query
    insert into public.player_game_profiles(game_id, player_id, participation_level, exposure_level, social_style)
    values (v_game.id, v_player.id, p_participation_level, p_exposure_level, p_social_style)
    on conflict on constraint player_game_profiles_pkey do update set
      participation_level = excluded.participation_level,
      exposure_level = excluded.exposure_level,
      social_style = excluded.social_style,
      updated_at = now()
    returning public.player_game_profiles.game_id, public.player_game_profiles.player_id, public.player_game_profiles.participation_level, public.player_game_profiles.exposure_level, public.player_game_profiles.social_style, public.player_game_profiles.updated_at;
end;
$$;
revoke all on function private.save_my_player_profile_impl(text, text, text, text) from public, anon, authenticated;
grant execute on function private.save_my_player_profile_impl(text, text, text, text) to authenticated;

create or replace function private.save_my_player_feedback_impl(
  p_game_code text,
  p_fun smallint,
  p_involvement smallint,
  p_comfort smallint,
  p_recommend_score smallint,
  p_memorable_moment text
)
returns table(game_id uuid, player_id uuid, fun smallint, involvement smallint, comfort smallint, recommend_score smallint, memorable_moment text, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_player public.players%rowtype;
  v_moment text := nullif(btrim(p_memorable_moment), '');
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001'; end if;
  if p_fun not between 1 and 5 or p_involvement not between 1 and 5 or p_comfort not between 1 and 5 or p_recommend_score not between 0 and 10 or char_length(coalesce(v_moment, '')) > 500 then raise exception 'FEEDBACK_INVALID' using errcode = 'P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_game.lifecycle <> 'completed' and v_game.narrative_phase <> 'reveal' then raise exception 'FEEDBACK_NOT_READY' using errcode = 'P0001'; end if;
  select p.* into v_player from public.players p where p.game_id = v_game.id and p.auth_user_id = auth.uid();
  if not found then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  return query
    insert into public.player_game_feedback(game_id, player_id, fun, involvement, comfort, recommend_score, memorable_moment)
    values (v_game.id, v_player.id, p_fun, p_involvement, p_comfort, p_recommend_score, v_moment)
    on conflict on constraint player_game_feedback_pkey do update set
      fun = excluded.fun, involvement = excluded.involvement, comfort = excluded.comfort,
      recommend_score = excluded.recommend_score, memorable_moment = excluded.memorable_moment, updated_at = now()
    returning public.player_game_feedback.game_id, public.player_game_feedback.player_id, public.player_game_feedback.fun, public.player_game_feedback.involvement, public.player_game_feedback.comfort, public.player_game_feedback.recommend_score, public.player_game_feedback.memorable_moment, public.player_game_feedback.updated_at;
end;
$$;
revoke all on function private.save_my_player_feedback_impl(text, smallint, smallint, smallint, smallint, text) from public, anon, authenticated;
grant execute on function private.save_my_player_feedback_impl(text, smallint, smallint, smallint, smallint, text) to authenticated;
