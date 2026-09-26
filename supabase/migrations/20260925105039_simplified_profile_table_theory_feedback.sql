-- Simplified V1: private Player profile, append-only table theories and
-- post-game feedback. These surfaces are additive and do not alter role
-- binding, final vote confidence, ScenarioTruth or legacy Coin/Auction history.

create table public.player_game_profiles (
  game_id uuid not null references public.games(id) on delete restrict,
  player_id uuid not null,
  participation_level text not null check (participation_level in ('low', 'medium', 'high')),
  exposure_level text not null check (exposure_level in ('low', 'medium', 'high')),
  social_style text not null check (social_style in ('observer', 'balanced', 'expressive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (game_id, player_id),
  foreign key (game_id, player_id) references public.players(game_id, id) on delete restrict
);

create index player_game_profiles_game_idx on public.player_game_profiles (game_id);
alter table public.player_game_profiles enable row level security;
revoke all on table public.player_game_profiles from public, anon, authenticated;

create table public.game_table_theory_history (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete restrict,
  game_table_id uuid not null references public.game_tables(id) on delete restrict,
  checkpoint text not null check (checkpoint in ('CHECKPOINT_1', 'CHECKPOINT_2')),
  revision integer not null check (revision > 0),
  phase text not null check (phase in ('discovery', 'comparison', 'pressure', 'deliberation', 'final_vote')),
  suspected_player_id uuid not null,
  confidence text not null check (confidence in ('LOW', 'MEDIUM', 'HIGH')),
  reason text not null check (char_length(btrim(reason)) between 1 and 280),
  created_by_player_id uuid not null,
  created_at timestamptz not null default now(),
  unique (game_id, game_table_id, checkpoint, revision),
  foreign key (game_id, game_table_id) references public.game_tables(game_id, id) on delete restrict,
  foreign key (game_id, suspected_player_id) references public.players(game_id, id) on delete restrict,
  foreign key (game_id, created_by_player_id) references public.players(game_id, id) on delete restrict
);

create index game_table_theory_history_lookup_idx on public.game_table_theory_history (game_id, game_table_id, checkpoint, revision);
alter table public.game_table_theory_history enable row level security;
revoke all on table public.game_table_theory_history from public, anon, authenticated;

create table public.player_game_feedback (
  game_id uuid not null references public.games(id) on delete restrict,
  player_id uuid not null,
  fun smallint not null check (fun between 1 and 5),
  involvement smallint not null check (involvement between 1 and 5),
  comfort smallint not null check (comfort between 1 and 5),
  recommend_score smallint not null check (recommend_score between 0 and 10),
  memorable_moment text check (memorable_moment is null or char_length(memorable_moment) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (game_id, player_id),
  foreign key (game_id, player_id) references public.players(game_id, id) on delete restrict
);

create index player_game_feedback_game_idx on public.player_game_feedback (game_id);
alter table public.player_game_feedback enable row level security;
revoke all on table public.player_game_feedback from public, anon, authenticated;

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
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  if p_participation_level not in ('low', 'medium', 'high') or p_exposure_level not in ('low', 'medium', 'high') or p_social_style not in ('observer', 'balanced', 'expressive') then
    raise exception 'PROFILE_INVALID' using errcode = 'P0001';
  end if;
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_game.narrative_phase not in ('lobby', 'role_reveal') then raise exception 'PROFILE_PHASE_CLOSED' using errcode = 'P0001'; end if;
  select p.* into v_player from public.players p where p.game_id = v_game.id and p.auth_user_id = auth.uid();
  if not found then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  return query
    insert into public.player_game_profiles(game_id, player_id, participation_level, exposure_level, social_style)
    values (v_game.id, v_player.id, p_participation_level, p_exposure_level, p_social_style)
    on conflict (game_id, player_id) do update set
      participation_level = excluded.participation_level,
      exposure_level = excluded.exposure_level,
      social_style = excluded.social_style,
      updated_at = now()
    returning public.player_game_profiles.game_id, public.player_game_profiles.player_id, public.player_game_profiles.participation_level, public.player_game_profiles.exposure_level, public.player_game_profiles.social_style, public.player_game_profiles.updated_at;
end;
$$;
revoke all on function private.save_my_player_profile_impl(text, text, text, text) from public, anon, authenticated;
grant execute on function private.save_my_player_profile_impl(text, text, text, text) to authenticated;

create or replace function public.save_my_player_profile(game_code text, participation_level text, exposure_level text, social_style text)
returns table(game_id uuid, player_id uuid, participation_level text, exposure_level text, social_style text, updated_at timestamptz)
language sql security invoker as $$ select * from private.save_my_player_profile_impl($1, $2, $3, $4); $$;
revoke execute on function public.save_my_player_profile(text, text, text, text) from public, anon, authenticated;
grant execute on function public.save_my_player_profile(text, text, text, text) to authenticated;

create or replace function private.load_my_player_profile_impl(p_game_code text)
returns table(game_id uuid, player_id uuid, participation_level text, exposure_level text, social_style text, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  return query
    select p.game_id, p.player_id, p.participation_level, p.exposure_level, p.social_style, p.updated_at
      from public.player_game_profiles p
      join public.games g on g.id = p.game_id
      join public.players pl on pl.id = p.player_id and pl.game_id = p.game_id and pl.auth_user_id = auth.uid()
     where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
end;
$$;
revoke all on function private.load_my_player_profile_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_player_profile_impl(text) to authenticated;

create or replace function public.load_my_player_profile(game_code text)
returns table(game_id uuid, player_id uuid, participation_level text, exposure_level text, social_style text, updated_at timestamptz)
language sql security invoker as $$ select * from private.load_my_player_profile_impl($1); $$;
revoke execute on function public.load_my_player_profile(text) from public, anon, authenticated;
grant execute on function public.load_my_player_profile(text) to authenticated;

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
  v_revision integer;
  v_reason text := btrim(coalesce(p_reason, ''));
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
  select coalesce(max(h.revision), 0) + 1 into v_revision
    from public.game_table_theory_history h
   where h.game_id = v_game.id and h.game_table_id = v_table.id and h.checkpoint = p_checkpoint;
  return query
    insert into public.game_table_theory_history(game_id, game_table_id, checkpoint, revision, phase, suspected_player_id, confidence, reason, created_by_player_id)
    values (v_game.id, v_table.id, p_checkpoint, v_revision, v_game.narrative_phase, p_suspected_player_id, p_confidence, v_reason, v_player.id)
    returning public.game_table_theory_history.id, public.game_table_theory_history.game_id, public.game_table_theory_history.game_table_id, public.game_table_theory_history.checkpoint, public.game_table_theory_history.revision, public.game_table_theory_history.phase, public.game_table_theory_history.suspected_player_id, public.game_table_theory_history.confidence, public.game_table_theory_history.reason, public.game_table_theory_history.created_at;
  perform realtime.send(jsonb_build_object('kind', 'game_state_changed'), 'game_state_changed', 'game:' || v_game.id::text, true);
end;
$$;
revoke all on function private.submit_my_table_theory_impl(text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function private.submit_my_table_theory_impl(text, text, uuid, text, text) to authenticated;

create or replace function public.submit_my_table_theory(game_code text, checkpoint text, suspected_player_id uuid, confidence text, reason text)
returns table(id uuid, game_id uuid, game_table_id uuid, checkpoint text, revision integer, phase text, suspected_player_id uuid, confidence text, reason text, created_at timestamptz)
language sql security invoker as $$ select * from private.submit_my_table_theory_impl($1, $2, $3, $4, $5); $$;
revoke execute on function public.submit_my_table_theory(text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.submit_my_table_theory(text, text, uuid, text, text) to authenticated;

create or replace function private.load_my_table_theory_impl(p_game_code text)
returns table(id uuid, game_id uuid, game_table_id uuid, table_number integer, checkpoint text, revision integer, phase text, suspected_player_id uuid, suspected_player_name text, confidence text, reason text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;
  return query
    select h.id, h.game_id, h.game_table_id, gt.table_number, h.checkpoint, h.revision, h.phase, h.suspected_player_id, target.nickname, h.confidence, h.reason, h.created_at
      from public.game_table_theory_history h
      join public.games g on g.id = h.game_id
      join public.players owner on owner.game_id = h.game_id and owner.table_id = h.game_table_id and owner.auth_user_id = auth.uid()
      join public.game_tables gt on gt.id = h.game_table_id and gt.game_id = h.game_id
      join public.players target on target.id = h.suspected_player_id and target.game_id = h.game_id
     where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')))
     order by h.checkpoint, h.revision;
end;
$$;
revoke all on function private.load_my_table_theory_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_table_theory_impl(text) to authenticated;

create or replace function public.load_my_table_theory(game_code text)
returns table(id uuid, game_id uuid, game_table_id uuid, table_number integer, checkpoint text, revision integer, phase text, suspected_player_id uuid, suspected_player_name text, confidence text, reason text, created_at timestamptz)
language sql security invoker as $$ select * from private.load_my_table_theory_impl($1); $$;
revoke execute on function public.load_my_table_theory(text) from public, anon, authenticated;
grant execute on function public.load_my_table_theory(text) to authenticated;

create or replace function private.load_my_table_theory_candidates_impl(p_game_code text)
returns table(player_id uuid, display_name text)
language plpgsql security definer set search_path = '' as $$
declare v_game_id uuid; v_player_id uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001'; end if;
  select g.id into v_game_id from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if v_game_id is null then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  select p.id into v_player_id from public.players p where p.game_id = v_game_id and p.auth_user_id = auth.uid();
  if v_player_id is null then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;
  return query select p.id, p.nickname from public.players p where p.game_id = v_game_id and p.id <> v_player_id order by p.nickname, p.id;
end;
$$;
revoke all on function private.load_my_table_theory_candidates_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_table_theory_candidates_impl(text) to authenticated;

create or replace function public.load_my_table_theory_candidates(game_code text)
returns table(player_id uuid, display_name text)
language sql security invoker as $$ select * from private.load_my_table_theory_candidates_impl($1); $$;
revoke execute on function public.load_my_table_theory_candidates(text) from public, anon, authenticated;
grant execute on function public.load_my_table_theory_candidates(text) to authenticated;

create or replace function private.load_staff_table_theories_impl(p_game_code text)
returns table(id uuid, game_id uuid, game_table_id uuid, table_number integer, checkpoint text, revision integer, phase text, suspected_player_id uuid, suspected_player_name text, confidence text, reason text, created_by_player_id uuid, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_game_id uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active) then
    raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001';
  end if;
  select g.id into v_game_id from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if v_game_id is null then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  return query
    select h.id, h.game_id, h.game_table_id, gt.table_number, h.checkpoint, h.revision, h.phase, h.suspected_player_id, target.nickname, h.confidence, h.reason, h.created_by_player_id, h.created_at
      from public.game_table_theory_history h
      join public.game_tables gt on gt.id = h.game_table_id and gt.game_id = h.game_id
      join public.players target on target.id = h.suspected_player_id and target.game_id = h.game_id
     where h.game_id = v_game_id
     order by gt.table_number, h.checkpoint, h.revision;
end;
$$;
revoke all on function private.load_staff_table_theories_impl(text) from public, anon, authenticated;
grant execute on function private.load_staff_table_theories_impl(text) to authenticated;

create or replace function public.load_staff_table_theories(game_code text)
returns table(id uuid, game_id uuid, game_table_id uuid, table_number integer, checkpoint text, revision integer, phase text, suspected_player_id uuid, suspected_player_name text, confidence text, reason text, created_by_player_id uuid, created_at timestamptz)
language sql security invoker as $$ select * from private.load_staff_table_theories_impl($1); $$;
revoke execute on function public.load_staff_table_theories(text) from public, anon, authenticated;
grant execute on function public.load_staff_table_theories(text) to authenticated;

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
declare v_game public.games%rowtype; v_player public.players%rowtype; v_moment text := nullif(btrim(p_memorable_moment), '');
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
    on conflict (game_id, player_id) do update set fun = excluded.fun, involvement = excluded.involvement, comfort = excluded.comfort, recommend_score = excluded.recommend_score, memorable_moment = excluded.memorable_moment, updated_at = now()
    returning public.player_game_feedback.game_id, public.player_game_feedback.player_id, public.player_game_feedback.fun, public.player_game_feedback.involvement, public.player_game_feedback.comfort, public.player_game_feedback.recommend_score, public.player_game_feedback.memorable_moment, public.player_game_feedback.updated_at;
end;
$$;
revoke all on function private.save_my_player_feedback_impl(text, smallint, smallint, smallint, smallint, text) from public, anon, authenticated;
grant execute on function private.save_my_player_feedback_impl(text, smallint, smallint, smallint, smallint, text) to authenticated;

create or replace function public.save_my_player_feedback(game_code text, fun smallint, involvement smallint, comfort smallint, recommend_score smallint, memorable_moment text default null)
returns table(game_id uuid, player_id uuid, fun smallint, involvement smallint, comfort smallint, recommend_score smallint, memorable_moment text, updated_at timestamptz)
language sql security invoker as $$ select * from private.save_my_player_feedback_impl($1, $2, $3, $4, $5, $6); $$;
revoke execute on function public.save_my_player_feedback(text, smallint, smallint, smallint, smallint, text) from public, anon, authenticated;
grant execute on function public.save_my_player_feedback(text, smallint, smallint, smallint, smallint, text) to authenticated;

create or replace function private.load_my_player_feedback_impl(p_game_code text)
returns table(game_id uuid, player_id uuid, fun smallint, involvement smallint, comfort smallint, recommend_score smallint, memorable_moment text, updated_at timestamptz)
language sql security definer set search_path = '' as $$
  select f.game_id, f.player_id, f.fun, f.involvement, f.comfort, f.recommend_score, f.memorable_moment, f.updated_at
    from public.player_game_feedback f
    join public.games g on g.id = f.game_id
    join public.players p on p.id = f.player_id and p.game_id = f.game_id and p.auth_user_id = auth.uid()
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
$$;
revoke all on function private.load_my_player_feedback_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_player_feedback_impl(text) to authenticated;

create or replace function public.load_my_player_feedback(game_code text)
returns table(game_id uuid, player_id uuid, fun smallint, involvement smallint, comfort smallint, recommend_score smallint, memorable_moment text, updated_at timestamptz)
language sql security invoker as $$ select * from private.load_my_player_feedback_impl($1); $$;
revoke execute on function public.load_my_player_feedback(text) from public, anon, authenticated;
grant execute on function public.load_my_player_feedback(text) to authenticated;

create or replace function private.load_staff_player_feedback_impl(p_game_code text)
returns table(game_id uuid, player_id uuid, nickname text, fun smallint, involvement smallint, comfort smallint, recommend_score smallint, memorable_moment text, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_game_id uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean) or not exists (select 1 from public.staff_members s where s.auth_user_id = auth.uid() and s.active) then raise exception 'STAFF_ACCESS_DENIED' using errcode = 'P0001'; end if;
  select g.id into v_game_id from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if v_game_id is null then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  return query select f.game_id, f.player_id, p.nickname, f.fun, f.involvement, f.comfort, f.recommend_score, f.memorable_moment, f.updated_at from public.player_game_feedback f join public.players p on p.id = f.player_id and p.game_id = f.game_id where f.game_id = v_game_id order by f.updated_at, f.player_id;
end;
$$;
revoke all on function private.load_staff_player_feedback_impl(text) from public, anon, authenticated;
grant execute on function private.load_staff_player_feedback_impl(text) to authenticated;

create or replace function public.load_staff_player_feedback(game_code text)
returns table(game_id uuid, player_id uuid, nickname text, fun smallint, involvement smallint, comfort smallint, recommend_score smallint, memorable_moment text, updated_at timestamptz)
language sql security invoker as $$ select * from private.load_staff_player_feedback_impl($1); $$;
revoke execute on function public.load_staff_player_feedback(text) from public, anon, authenticated;
grant execute on function public.load_staff_player_feedback(text) to authenticated;
