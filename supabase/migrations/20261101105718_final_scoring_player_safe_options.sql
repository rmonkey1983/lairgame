-- Milestone 1.1C: Player-safe scoring options and server-enforced completion.
-- Only INVESTIGATOR and SCAPEGOAT submit scoring answers. LIAR/ACCOMPLICE
-- remain eligible for Final Vote but never enter competitive scoring.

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
    v_role in ('investigator', 'scapegoat'),
    v_game.final_vote_locked_at is not null,
    exists (select 1 from public.game_final_scoring_answers a where a.game_id = v_game.id and a.voter_player_id = v_player_id),
    case when v_role in ('investigator', 'scapegoat') then coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'label', p.nickname) order by p.nickname) from public.players p where p.game_id = v_game.id and p.id <> v_player_id), '[]'::jsonb) else '[]'::jsonb end,
    case when v_role in ('investigator', 'scapegoat') then coalesce((select jsonb_agg(jsonb_build_object('id', c->>'id', 'label', c->>'label') order by c->>'id') from jsonb_array_elements(coalesce(v_blueprint->'whatChoices', '[]'::jsonb)) c where c->>'dimension' = 'WHAT'), '[]'::jsonb) else '[]'::jsonb end,
    case when v_role in ('investigator', 'scapegoat') then coalesce((select jsonb_agg(jsonb_build_object('id', d.evidence_id, 'label', c->'playerSafeContent'->>'text') order by d.delivered_sequence, d.evidence_id) from public.player_evidence_deliveries d cross join lateral jsonb_array_elements(coalesce(v_package.evidence_catalog->'entries', '[]'::jsonb)) c where d.game_id = v_game.id and d.player_id = v_player_id and c->>'semanticEvidenceId' = d.evidence_id), '[]'::jsonb) else '[]'::jsonb end;
end;
$$;
revoke all on function private.load_my_final_scoring_options_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_final_scoring_options_impl(text) to authenticated;

create or replace function public.load_my_final_scoring_options(game_code text)
returns table(game_id uuid, voter_player_id uuid, required boolean, locked boolean, submitted boolean, liar_choices jsonb, central_lie_choices jsonb, evidence_choices jsonb)
language sql security invoker as $$ select * from private.load_my_final_scoring_options_impl($1); $$;
revoke all on function public.load_my_final_scoring_options(text) from public, anon, authenticated;
grant execute on function public.load_my_final_scoring_options(text) to authenticated;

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
    (select count(*)::integer from public.game_final_scoring_answers a join public.game_role_assignments r on r.game_id = a.game_id and r.player_id = a.voter_player_id where a.game_id = v_game_id and r.role in ('investigator', 'scapegoat')),
    (select count(*)::integer from public.game_role_assignments r where r.game_id = v_game_id and r.role in ('investigator', 'scapegoat')),
    (select g.final_vote_locked_at is not null from public.games g where g.id = v_game_id);
end;
$$;
revoke all on function private.load_staff_final_scoring_progress_impl(text) from public, anon, authenticated;
grant execute on function private.load_staff_final_scoring_progress_impl(text) to authenticated;

create or replace function public.load_staff_final_scoring_progress(game_code text)
returns table(submitted integer, eligible integer, locked boolean)
language sql security invoker as $$ select * from private.load_staff_final_scoring_progress_impl($1); $$;
revoke all on function public.load_staff_final_scoring_progress(text) from public, anon, authenticated;
grant execute on function public.load_staff_final_scoring_progress(text) to authenticated;

create or replace function private.assert_final_scoring_answer_eligible()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.game_role_assignments r where r.game_id = new.game_id and r.player_id = new.voter_player_id and r.role in ('investigator', 'scapegoat')) then
    raise exception 'SCORING_NOT_REQUIRED' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function private.assert_final_scoring_answer_eligible() from public, anon, authenticated;
drop trigger if exists final_scoring_answer_eligible on public.game_final_scoring_answers;
create trigger final_scoring_answer_eligible before insert or update on public.game_final_scoring_answers for each row execute function private.assert_final_scoring_answer_eligible();

create or replace function private.assert_final_scoring_complete_on_reveal()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_eligible integer; v_submitted integer;
begin
  if new.from_phase = 'final_vote' and new.to_phase = 'reveal' then
    select count(*)::integer into v_eligible from public.game_role_assignments r where r.game_id = new.game_id and r.role in ('investigator', 'scapegoat');
    select count(*)::integer into v_submitted from public.game_final_scoring_answers a join public.game_role_assignments r on r.game_id = a.game_id and r.player_id = a.voter_player_id where a.game_id = new.game_id and r.role in ('investigator', 'scapegoat');
    if v_submitted < v_eligible then raise exception 'FINAL_SCORING_INCOMPLETE' using errcode = 'P0001', detail = format('submitted=%s eligible=%s', v_submitted, v_eligible); end if;
  end if;
  return new;
end;
$$;
revoke all on function private.assert_final_scoring_complete_on_reveal() from public, anon, authenticated;
drop trigger if exists final_scoring_complete_on_reveal on public.game_narrative_phase_commands;
create constraint trigger final_scoring_complete_on_reveal after insert on public.game_narrative_phase_commands deferrable initially immediate for each row execute function private.assert_final_scoring_complete_on_reveal();
