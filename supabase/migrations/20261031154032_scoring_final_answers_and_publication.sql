-- Milestone 1.0B: additive final scoring contract and frozen publication.
-- Final Theory V2 remains compatible; this table adds canonical evidence IDs.

create table public.game_final_scoring_answers (
  game_id uuid not null references public.games(id) on delete restrict,
  voter_player_id uuid not null,
  voted_liar_player_id uuid not null,
  central_lie_id text not null check (btrim(central_lie_id) <> ''),
  evidence_ids jsonb not null default '[]'::jsonb,
  confidence text check (confidence in ('LOW','MEDIUM','HIGH')),
  revision integer not null check (revision > 0),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (game_id, voter_player_id),
  foreign key (game_id, voter_player_id) references public.players(game_id,id) on delete restrict,
  foreign key (game_id, voted_liar_player_id) references public.players(game_id,id) on delete restrict,
  check (jsonb_typeof(evidence_ids) = 'array'),
  check (jsonb_array_length(evidence_ids) <= 2)
);

create table public.game_final_scoring_answer_history (
  game_id uuid not null references public.games(id) on delete restrict,
  voter_player_id uuid not null,
  revision integer not null check (revision > 0),
  voted_liar_player_id uuid not null,
  central_lie_id text not null,
  evidence_ids jsonb not null default '[]'::jsonb,
  confidence text check (confidence in ('LOW','MEDIUM','HIGH')),
  submitted_at timestamptz not null default now(),
  primary key (game_id,voter_player_id,revision),
  foreign key (game_id,voter_player_id) references public.players(game_id,id) on delete restrict,
  foreign key (game_id,voted_liar_player_id) references public.players(game_id,id) on delete restrict
);

create table public.game_table_scoring_results (
  game_id uuid not null references public.games(id) on delete restrict,
  table_id uuid not null,
  table_number integer not null,
  score numeric(5,2),
  eligible_count integer not null check (eligible_count >= 0),
  liar_points numeric(5,2) not null default 0,
  central_lie_points numeric(5,2) not null default 0,
  evidence_points numeric(5,2) not null default 0,
  competitive boolean not null,
  rank integer,
  tie_group integer,
  published_at timestamptz not null default now(),
  primary key (game_id,table_id),
  unique (game_id,table_number),
  foreign key (game_id,table_id) references public.game_tables(game_id,id) on delete restrict
);

alter table public.game_final_scoring_answers enable row level security;
alter table public.game_final_scoring_answer_history enable row level security;
alter table public.game_table_scoring_results enable row level security;
revoke all on table public.game_final_scoring_answers, public.game_final_scoring_answer_history, public.game_table_scoring_results from public,anon,authenticated;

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
  if exists(select 1 from jsonb_array_elements_text(v_evidence) e where not exists(select 1 from public.authoritative_game_packages p cross join lateral jsonb_array_elements(p.evidence_catalog->'entries') c where p.game_id=v_game.id and p.status='READY_FOR_PUBLICATION' and c->>'semanticEvidenceId'=e)) then raise exception 'INVALID_SCORING_EVIDENCE' using errcode='P0001'; end if;
  select a.* into v_old from public.game_final_scoring_answers a where a.game_id=v_game.id and a.voter_player_id=v_voter;
  if found and v_old.voted_liar_player_id=p_voted_liar_player_id and v_old.central_lie_id=btrim(p_central_lie_id) and v_old.evidence_ids=v_evidence and v_old.confidence is not distinct from p_confidence then return query select v_game.id,v_voter,v_old.revision,false; return; end if;
  v_revision:=coalesce(v_old.revision,0)+1;
  insert into public.game_final_scoring_answer_history(game_id,voter_player_id,revision,voted_liar_player_id,central_lie_id,evidence_ids,confidence) values(v_game.id,v_voter,v_revision,p_voted_liar_player_id,btrim(p_central_lie_id),v_evidence,p_confidence);
  insert into public.game_final_scoring_answers(game_id,voter_player_id,voted_liar_player_id,central_lie_id,evidence_ids,confidence,revision) values(v_game.id,v_voter,p_voted_liar_player_id,btrim(p_central_lie_id),v_evidence,p_confidence,v_revision)
    on conflict on constraint game_final_scoring_answers_pkey do update set voted_liar_player_id=excluded.voted_liar_player_id,central_lie_id=excluded.central_lie_id,evidence_ids=excluded.evidence_ids,confidence=excluded.confidence,revision=excluded.revision,updated_at=now();
  return query select v_game.id,v_voter,v_revision,false;
end; $$;
revoke all on function private.submit_final_scoring_answer_impl(text,uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function private.submit_final_scoring_answer_impl(text,uuid,text,jsonb,text) to authenticated;
create or replace function public.submit_final_scoring_answer(game_code text,voted_liar_player_id uuid,central_lie_id text,evidence_ids jsonb,confidence text)
returns table(game_id uuid,voter_player_id uuid,revision integer,locked boolean) language sql security invoker as $$ select * from private.submit_final_scoring_answer_impl($1,$2,$3,$4,$5); $$;
revoke all on function public.submit_final_scoring_answer(text,uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.submit_final_scoring_answer(text,uuid,text,jsonb,text) to authenticated;

create or replace function private.publish_table_scoring_impl(p_game_code text)
returns table(table_number integer,score numeric,eligible_count integer,liar_points numeric,central_lie_points numeric,evidence_points numeric,competitive boolean,rank integer,tie_group integer)
language plpgsql security definer set search_path='' as $$
declare v_game public.games%rowtype;
begin
  if auth.uid() is null or not exists(select 1 from public.staff_members s where s.auth_user_id=auth.uid() and s.active) then raise exception 'STAFF_ACCESS_DENIED' using errcode='P0001'; end if;
  select g.* into v_game from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,''))) for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  if v_game.final_vote_locked_at is null or v_game.narrative_phase<>'reveal' or not exists(select 1 from public.game_scenario_truth t where t.game_id=v_game.id and t.status='LOCKED') then raise exception 'REVEAL_NOT_READY' using errcode='P0001'; end if;
  if exists(select 1 from public.game_table_scoring_results r where r.game_id=v_game.id) then return query select r.table_number,r.score,r.eligible_count,r.liar_points,r.central_lie_points,r.evidence_points,r.competitive,r.rank,r.tie_group from public.game_table_scoring_results r where r.game_id=v_game.id order by r.rank nulls last,r.table_number; return; end if;
  with canonical as(select p.package_snapshot->'sourcePayload'->'finalTheoryBlueprint'->>'correctWhatChoiceId' central_lie_id,coalesce((select array_agg(c->>'semanticEvidenceId') from jsonb_array_elements(p.evidence_catalog->'entries') c where c->>'decisive'='true'),array[]::text[]) evidence_ids from public.authoritative_game_packages p where p.game_id=v_game.id and p.status='READY_FOR_PUBLICATION' order by p.sequence desc limit 1), eligible as(select p.table_id,gt.table_number,p.id,case when a.voted_liar_player_id=liar.player_id then 70 else 0 end::numeric lp,case when a.central_lie_id=c.central_lie_id then 20 else 0 end::numeric cp,(least(2,(select count(*) from jsonb_array_elements_text(coalesce(a.evidence_ids,'[]'::jsonb)) e where e=any(c.evidence_ids))::integer)*5)::numeric ep from public.players p join public.game_tables gt on gt.id=p.table_id and gt.game_id=p.game_id join public.game_role_assignments role on role.game_id=p.game_id and role.player_id=p.id left join public.game_role_assignments liar on liar.game_id=p.game_id and liar.role='liar' left join public.game_final_scoring_answers a on a.game_id=p.game_id and a.voter_player_id=p.id cross join canonical c where p.game_id=v_game.id and role.role in('investigator','scapegoat')), scores as(select gt.id table_id,gt.table_number,count(e.id)::integer eligible_count,round(coalesce(avg(e.lp),0),2) lp,round(coalesce(avg(e.cp),0),2) cp,round(coalesce(avg(e.ep),0),2) ep,case when count(e.id)=0 then null else round(avg(e.lp+e.cp+e.ep),2) end score,count(e.id)>0 competitive from public.game_tables gt left join eligible e on e.table_id=gt.id where gt.game_id=v_game.id group by gt.id,gt.table_number), ranked as(select s.*,case when s.score is null then null else dense_rank() over(order by s.score desc)::integer end r,case when s.score is null then null else dense_rank() over(order by s.score desc)::integer end tg from scores s)
  insert into public.game_table_scoring_results(game_id,table_id,table_number,score,eligible_count,liar_points,central_lie_points,evidence_points,competitive,rank,tie_group) select v_game.id,ranked.table_id,ranked.table_number,ranked.score,ranked.eligible_count,ranked.lp,ranked.cp,ranked.ep,ranked.competitive,ranked.r,ranked.tg from ranked;
  return query select r.table_number,r.score,r.eligible_count,r.liar_points,r.central_lie_points,r.evidence_points,r.competitive,r.rank,r.tie_group from public.game_table_scoring_results r where r.game_id=v_game.id order by r.rank nulls last,r.table_number;
end; $$;
revoke all on function private.publish_table_scoring_impl(text) from public,anon,authenticated;
grant execute on function private.publish_table_scoring_impl(text) to authenticated;
create or replace function public.publish_table_scoring(game_code text) returns table(table_number integer,score numeric,eligible_count integer,liar_points numeric,central_lie_points numeric,evidence_points numeric,competitive boolean,rank integer,tie_group integer) language sql security invoker as $$ select * from private.publish_table_scoring_impl($1); $$;
revoke all on function public.publish_table_scoring(text) from public,anon,authenticated;
grant execute on function public.publish_table_scoring(text) to authenticated;

create or replace function private.load_my_table_scoring_results_impl(p_game_code text)
returns table(table_number integer,score numeric,rank integer,tie_group integer,competitive boolean)
language plpgsql security definer set search_path='' as $$ declare v_game_id uuid; v_player uuid; begin select g.id into v_game_id from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,''))) and g.narrative_phase='reveal'; if v_game_id is null then raise exception 'REVEAL_NOT_READY' using errcode='P0001'; end if; select p.id into v_player from public.players p where p.game_id=v_game_id and p.auth_user_id=auth.uid(); if v_player is null then raise exception 'PLAYER_NOT_JOINED' using errcode='P0001'; end if; return query select r.table_number,r.score,r.rank,r.tie_group,r.competitive from public.game_table_scoring_results r where r.game_id=v_game_id order by r.rank nulls last,r.table_number; end; $$;
revoke all on function private.load_my_table_scoring_results_impl(text) from public,anon,authenticated;
grant execute on function private.load_my_table_scoring_results_impl(text) to authenticated;
create or replace function public.load_my_table_scoring_results(game_code text) returns table(table_number integer,score numeric,rank integer,tie_group integer,competitive boolean) language sql security invoker as $$ select * from private.load_my_table_scoring_results_impl($1); $$;
revoke all on function public.load_my_table_scoring_results(text) from public,anon,authenticated;
grant execute on function public.load_my_table_scoring_results(text) to authenticated;

create or replace function private.load_my_final_scoring_answer_impl(p_game_code text)
returns table(voter_player_id uuid,voted_liar_player_id uuid,central_lie_id text,evidence_ids jsonb,confidence text,revision integer,locked boolean)
language plpgsql security definer set search_path='' as $$
declare v_game public.games%rowtype; v_player uuid; v_answer public.game_final_scoring_answers%rowtype;
begin
  select g.* into v_game from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,'')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  select p.id into v_player from public.players p where p.game_id=v_game.id and p.auth_user_id=auth.uid();
  if v_player is null then raise exception 'PLAYER_NOT_JOINED' using errcode='P0001'; end if;
  select a.* into v_answer from public.game_final_scoring_answers a where a.game_id=v_game.id and a.voter_player_id=v_player;
  return query select v_player,v_answer.voted_liar_player_id,v_answer.central_lie_id,v_answer.evidence_ids,v_answer.confidence,v_answer.revision,v_game.final_vote_locked_at is not null;
end; $$;
revoke all on function private.load_my_final_scoring_answer_impl(text) from public,anon,authenticated;
grant execute on function private.load_my_final_scoring_answer_impl(text) to authenticated;
create or replace function public.load_my_final_scoring_answer(game_code text)
returns table(voter_player_id uuid,voted_liar_player_id uuid,central_lie_id text,evidence_ids jsonb,confidence text,revision integer,locked boolean)
language sql security invoker as $$ select * from private.load_my_final_scoring_answer_impl($1); $$;
revoke all on function public.load_my_final_scoring_answer(text) from public,anon,authenticated;
grant execute on function public.load_my_final_scoring_answer(text) to authenticated;

create or replace function private.load_staff_table_scoring_results_impl(p_game_code text)
returns table(table_number integer,score numeric,eligible_count integer,liar_points numeric,central_lie_points numeric,evidence_points numeric,competitive boolean,rank integer,tie_group integer)
language plpgsql security definer set search_path='' as $$
declare v_game_id uuid;
begin
  if auth.uid() is null or not exists(select 1 from public.staff_members s where s.auth_user_id=auth.uid() and s.active) then raise exception 'STAFF_ACCESS_DENIED' using errcode='P0001'; end if;
  select g.id into v_game_id from public.games g where upper(btrim(g.code))=upper(btrim(coalesce(p_game_code,'')));
  if v_game_id is null then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  return query select r.table_number,r.score,r.eligible_count,r.liar_points,r.central_lie_points,r.evidence_points,r.competitive,r.rank,r.tie_group from public.game_table_scoring_results r where r.game_id=v_game_id order by r.rank nulls last,r.table_number;
end; $$;
revoke all on function private.load_staff_table_scoring_results_impl(text) from public,anon,authenticated;
grant execute on function private.load_staff_table_scoring_results_impl(text) to authenticated;
create or replace function public.load_staff_table_scoring_results(game_code text)
returns table(table_number integer,score numeric,eligible_count integer,liar_points numeric,central_lie_points numeric,evidence_points numeric,competitive boolean,rank integer,tie_group integer)
language sql security invoker as $$ select * from private.load_staff_table_scoring_results_impl($1); $$;
revoke all on function public.load_staff_table_scoring_results(text) from public,anon,authenticated;
grant execute on function public.load_staff_table_scoring_results(text) to authenticated;
