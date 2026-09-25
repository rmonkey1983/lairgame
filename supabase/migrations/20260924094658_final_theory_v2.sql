-- v0.74: structured BBL_SCENARIO final theory. Legacy game_final_votes remains unchanged.
create table public.game_final_theories_v2 (
  game_id uuid not null references public.games(id) on delete restrict,
  voter_player_id uuid not null,
  who_player_id uuid not null,
  what_choice_id text not null check (btrim(what_choice_id) <> ''),
  why_choice_id text not null check (btrim(why_choice_id) <> ''),
  revision integer not null check (revision > 0),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (game_id, voter_player_id),
  foreign key (game_id, voter_player_id) references public.players(game_id, id) on delete restrict,
  foreign key (game_id, who_player_id) references public.players(game_id, id) on delete restrict
);

create table public.game_final_theory_v2_history (
  game_id uuid not null references public.games(id) on delete restrict,
  voter_player_id uuid not null,
  revision integer not null check (revision > 0),
  who_player_id uuid not null,
  what_choice_id text not null,
  why_choice_id text not null,
  submitted_at timestamptz not null default now(),
  primary key (game_id, voter_player_id, revision),
  foreign key (game_id, voter_player_id) references public.players(game_id, id) on delete restrict,
  foreign key (game_id, who_player_id) references public.players(game_id, id) on delete restrict
);

create index game_final_theory_v2_history_order_idx on public.game_final_theory_v2_history(game_id, voter_player_id, revision);
alter table public.game_final_theories_v2 enable row level security;
alter table public.game_final_theory_v2_history enable row level security;
revoke all on table public.game_final_theories_v2 from public, anon, authenticated;
revoke all on table public.game_final_theory_v2_history from public, anon, authenticated;

create or replace function private.broadcast_final_theory_v2_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('kind','game_state_changed'),'game_state_changed','game:' || new.game_id::text,true);
  return new;
end;
$$;
revoke all on function private.broadcast_final_theory_v2_changed() from public, anon, authenticated;
create trigger game_final_theories_v2_broadcast_state_change after insert or update on public.game_final_theories_v2
for each row execute function private.broadcast_final_theory_v2_changed();

create or replace function private.submit_final_theory_v2_impl(p_game_code text, p_who_player_id uuid, p_what_choice_id text, p_why_choice_id text)
returns table(game_id uuid, voter_player_id uuid, who_player_id uuid, what_choice_id text, why_choice_id text, revision integer, submitted_at timestamptz, updated_at timestamptz, locked boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_game public.games%rowtype;
  v_voter uuid;
  v_package jsonb;
  v_blueprint jsonb;
  v_revision integer;
  v_submitted timestamptz;
  v_updated timestamptz;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean,false) is not true then raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode='P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,''))) for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  if v_game.final_vote_locked_at is not null then raise exception 'FINAL_VOTE_LOCKED' using errcode='P0001'; end if;
  if v_game.narrative_phase <> 'final_vote' then raise exception 'FINAL_VOTE_PHASE_REQUIRED' using errcode='P0001'; end if;
  select p.id into v_voter from public.players p where p.game_id=v_game.id and p.auth_user_id=auth.uid();
  if v_voter is null then raise exception 'PLAYER_NOT_JOINED' using errcode='P0001'; end if;
  if p_who_player_id is null or not exists (select 1 from public.players p where p.game_id=v_game.id and p.id=p_who_player_id) then raise exception 'INVALID_THEORY_WHO' using errcode='P0001'; end if;
  select p.package_snapshot into v_package from public.authoritative_game_packages p where p.game_id=v_game.id and p.status='READY_FOR_PUBLICATION' order by p.sequence desc limit 1;
  v_blueprint := v_package->'sourcePayload'->'finalTheoryBlueprint';
  if jsonb_typeof(v_blueprint) <> 'object' or jsonb_array_length(coalesce(v_blueprint->'whatChoices','[]'::jsonb)) < 3 or jsonb_array_length(coalesce(v_blueprint->'whyChoices','[]'::jsonb)) < 3 then raise exception 'FINAL_THEORY_V2_UNAVAILABLE' using errcode='P0001'; end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(v_blueprint->'whatChoices','[]'::jsonb)) c where c->>'id'=p_what_choice_id and c->>'dimension'='WHAT') then raise exception 'INVALID_THEORY_WHAT' using errcode='P0001'; end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(v_blueprint->'whyChoices','[]'::jsonb)) c where c->>'id'=p_why_choice_id and c->>'dimension'='WHY') then raise exception 'INVALID_THEORY_WHY' using errcode='P0001'; end if;
  v_revision := coalesce((select max(h.revision) from public.game_final_theory_v2_history h where h.game_id=v_game.id and h.voter_player_id=v_voter),0)+1;
  insert into public.game_final_theory_v2_history(game_id,voter_player_id,revision,who_player_id,what_choice_id,why_choice_id)
  values(v_game.id,v_voter,v_revision,p_who_player_id,btrim(p_what_choice_id),btrim(p_why_choice_id));
  insert into public.game_final_theories_v2(game_id,voter_player_id,who_player_id,what_choice_id,why_choice_id,revision)
  values(v_game.id,v_voter,p_who_player_id,btrim(p_what_choice_id),btrim(p_why_choice_id),v_revision)
  on conflict on constraint game_final_theories_v2_pkey do update set who_player_id=excluded.who_player_id,what_choice_id=excluded.what_choice_id,why_choice_id=excluded.why_choice_id,revision=excluded.revision,updated_at=now()
  returning public.game_final_theories_v2.submitted_at, public.game_final_theories_v2.updated_at into v_submitted,v_updated;
  return query select v_game.id,v_voter,p_who_player_id,btrim(p_what_choice_id),btrim(p_why_choice_id),v_revision,v_submitted,v_updated,false;
end;
$$;
revoke all on function private.submit_final_theory_v2_impl(text,uuid,text,text) from public, anon, authenticated;
grant execute on function private.submit_final_theory_v2_impl(text,uuid,text,text) to authenticated;
create or replace function public.submit_final_theory_v2(game_code text, who_player_id uuid, what_choice_id text, why_choice_id text)
returns table(game_id uuid, voter_player_id uuid, who_player_id uuid, what_choice_id text, why_choice_id text, revision integer, submitted_at timestamptz, updated_at timestamptz, locked boolean)
language sql security invoker as $$ select * from private.submit_final_theory_v2_impl($1,$2,$3,$4); $$;
revoke all on function public.submit_final_theory_v2(text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.submit_final_theory_v2(text,uuid,text,text) to authenticated;

create or replace function private.load_my_final_theory_v2_impl(p_game_code text)
returns table(game_id uuid, voter_player_id uuid, who_player_id uuid, what_choice_id text, why_choice_id text, revision integer, submitted_at timestamptz, updated_at timestamptz, locked boolean, who_choices jsonb, what_choices jsonb, why_choices jsonb)
language plpgsql security definer set search_path = '' as $$
declare v_game public.games%rowtype; v_player uuid; v_blueprint jsonb; v_row public.game_final_theories_v2%rowtype;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean,false) is not true then raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode='P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,'')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  select p.id into v_player from public.players p where p.game_id=v_game.id and p.auth_user_id=auth.uid();
  if v_player is null then raise exception 'PLAYER_NOT_JOINED' using errcode='P0001'; end if;
  if v_game.narrative_phase <> 'final_vote' and v_game.final_vote_locked_at is null then raise exception 'FINAL_VOTE_PHASE_REQUIRED' using errcode='P0001'; end if;
  select p.package_snapshot->'sourcePayload'->'finalTheoryBlueprint' into v_blueprint from public.authoritative_game_packages p where p.game_id=v_game.id and p.status='READY_FOR_PUBLICATION' order by p.sequence desc limit 1;
  if jsonb_typeof(v_blueprint) <> 'object' or jsonb_array_length(coalesce(v_blueprint->'whatChoices','[]'::jsonb)) < 3 or jsonb_array_length(coalesce(v_blueprint->'whyChoices','[]'::jsonb)) < 3 then raise exception 'FINAL_THEORY_V2_UNAVAILABLE' using errcode='P0001'; end if;
  select t.* into v_row from public.game_final_theories_v2 t where t.game_id=v_game.id and t.voter_player_id=v_player;
  return query select v_game.id,v_player,v_row.who_player_id,v_row.what_choice_id,v_row.why_choice_id,v_row.revision,v_row.submitted_at,v_row.updated_at,v_game.final_vote_locked_at is not null,
    coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'label',p.nickname) order by p.nickname) from public.players p where p.game_id=v_game.id),'[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('id',c->>'id','label',c->>'label') order by c->>'id') from jsonb_array_elements(v_blueprint->'whatChoices') c),'[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('id',c->>'id','label',c->>'label') order by c->>'id') from jsonb_array_elements(v_blueprint->'whyChoices') c),'[]'::jsonb);
end;
$$;
revoke all on function private.load_my_final_theory_v2_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_final_theory_v2_impl(text) to authenticated;
create or replace function public.load_my_final_theory_v2(game_code text)
returns table(game_id uuid, voter_player_id uuid, who_player_id uuid, what_choice_id text, why_choice_id text, revision integer, submitted_at timestamptz, updated_at timestamptz, locked boolean, who_choices jsonb, what_choices jsonb, why_choices jsonb)
language sql security invoker as $$ select * from private.load_my_final_theory_v2_impl($1); $$;
revoke all on function public.load_my_final_theory_v2(text) from public, anon, authenticated;
grant execute on function public.load_my_final_theory_v2(text) to authenticated;

create or replace function private.load_staff_final_theory_v2_results_impl(p_game_code text)
returns table(voter_player_id uuid, who_player_id uuid, what_choice_id text, why_choice_id text, revision integer, who_correct boolean, what_correct boolean, why_correct boolean, dimensions_correct integer, locked boolean)
language plpgsql security definer set search_path = '' as $$
declare v_game public.games%rowtype; v_truth public.game_scenario_truth%rowtype; v_blueprint jsonb; v_liar uuid;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id=auth.uid() and s.active=true) then raise exception 'STAFF_ACCESS_DENIED' using errcode='P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,'')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  select t.* into v_truth from public.game_scenario_truth t where t.game_id=v_game.id and t.status='LOCKED';
  if not found or v_truth.source_type <> 'BBL_SCENARIO' or v_truth.truth_snapshot->'payload'->'reconstruction'->'what'->'fact'->>'factId' <> 'F03_LIAR_OPENS_EARLY' or v_truth.truth_snapshot->'payload'->'reconstruction'->'why'->>'motiveType' <> 'GAINED_UNFAIR_INFORMATION' then raise exception 'FINAL_THEORY_NOT_READY' using errcode='P0001'; end if;
  select p.package_snapshot->'sourcePayload'->'finalTheoryBlueprint' into v_blueprint from public.authoritative_game_packages p where p.game_id=v_game.id and p.status='READY_FOR_PUBLICATION' order by p.sequence desc limit 1;
  select r.player_id into v_liar from public.game_role_assignments r where r.game_id=v_game.id and r.role='liar';
  return query select t.voter_player_id,t.who_player_id,t.what_choice_id,t.why_choice_id,t.revision,t.who_player_id=v_liar,t.what_choice_id=v_blueprint->>'correctWhatChoiceId',t.why_choice_id=v_blueprint->>'correctWhyChoiceId',(case when t.who_player_id=v_liar then 1 else 0 end)+(case when t.what_choice_id=v_blueprint->>'correctWhatChoiceId' then 1 else 0 end)+(case when t.why_choice_id=v_blueprint->>'correctWhyChoiceId' then 1 else 0 end),v_game.final_vote_locked_at is not null from public.game_final_theories_v2 t where t.game_id=v_game.id order by t.voter_player_id;
end;
$$;
revoke all on function private.load_staff_final_theory_v2_results_impl(text) from public, anon, authenticated;
grant execute on function private.load_staff_final_theory_v2_results_impl(text) to authenticated;
create or replace function public.load_staff_final_theory_v2_results(game_code text)
returns table(voter_player_id uuid, who_player_id uuid, what_choice_id text, why_choice_id text, revision integer, who_correct boolean, what_correct boolean, why_correct boolean, dimensions_correct integer, locked boolean)
language sql security invoker as $$ select * from private.load_staff_final_theory_v2_results_impl($1); $$;
revoke all on function public.load_staff_final_theory_v2_results(text) from public, anon, authenticated;
grant execute on function public.load_staff_final_theory_v2_results(text) to authenticated;

-- Keep the existing Regia progress contract source-neutral: BBL uses V2 theories, legacy games use V1 votes.
create or replace function private.load_staff_final_vote_progress_impl(p_game_code text)
returns table(submitted integer, eligible integer, locked boolean)
language plpgsql security definer set search_path = '' as $$
declare v_game public.games%rowtype; v_submitted integer;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id=auth.uid() and s.active=true) then raise exception 'STAFF_AUTH_REQUIRED' using errcode='P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,'')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  if exists (select 1 from public.authoritative_game_packages p where p.game_id=v_game.id and p.source_kind='BBL_SCENARIO' and p.status='READY_FOR_PUBLICATION') then
    select count(*)::integer into v_submitted from public.game_final_theories_v2 t where t.game_id=v_game.id;
  else
    select count(*)::integer into v_submitted from public.game_final_votes v where v.session_id=v_game.id;
  end if;
  return query select v_submitted,(select count(*)::integer from public.players p where p.game_id=v_game.id),v_game.final_vote_locked_at is not null;
end;
$$;
