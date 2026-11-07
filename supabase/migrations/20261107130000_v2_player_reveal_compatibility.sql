-- TEST02 V2 compatibility: keep reveal fail-closed on the canonical V2 package
-- and expose only the existing Player-safe projection.
create or replace function private.load_my_final_reveal_v2_compat_impl(game_code text)
returns table (
  status text, liar_player_id uuid, liar_display_name text,
  accomplice_player_id uuid, accomplice_display_name text,
  scapegoat_player_id uuid, scapegoat_display_name text,
  controlled_lie_dimension text, truthful_value text, altered_value text,
  vote_target_player_id uuid, vote_target_display_name text, vote_is_correct boolean,
  source_kind text, correct_what_label text, correct_why_label text,
  scapegoat_is_innocent boolean, reveal_narrative text, scapegoat_explanation text,
  theory_submitted boolean, theory_who_player_id uuid, theory_who_display_name text,
  theory_what_choice_id text, theory_what_label text, theory_why_choice_id text,
  theory_why_label text, theory_who_correct boolean, theory_what_correct boolean,
  theory_why_correct boolean, theory_dimensions_correct integer
)
language plpgsql security definer set search_path = ''
as $$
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
      'La busta riservata è stata aperta e il suo contenuto è stato letto prima del momento autorizzato.',
      'Il Capro Espiatorio ha interagito legittimamente con materiale BBL autorizzato.',
      false, null::uuid, null::text, null::text, null::text, null::text, null::text,
      null::boolean, null::boolean, null::boolean, null::integer;
end;
$$;
revoke all on function private.load_my_final_reveal_v2_compat_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_final_reveal_v2_compat_impl(text) to authenticated;

create or replace function public.load_my_final_reveal_v2_compat(game_code text)
returns table (
  status text, liar_player_id uuid, liar_display_name text,
  accomplice_player_id uuid, accomplice_display_name text,
  scapegoat_player_id uuid, scapegoat_display_name text,
  controlled_lie_dimension text, truthful_value text, altered_value text,
  vote_target_player_id uuid, vote_target_display_name text, vote_is_correct boolean,
  source_kind text, correct_what_label text, correct_why_label text,
  scapegoat_is_innocent boolean, reveal_narrative text, scapegoat_explanation text,
  theory_submitted boolean, theory_who_player_id uuid, theory_who_display_name text,
  theory_what_choice_id text, theory_what_label text, theory_why_choice_id text,
  theory_why_label text, theory_who_correct boolean, theory_what_correct boolean,
  theory_why_correct boolean, theory_dimensions_correct integer
)
language sql security invoker set search_path = ''
as $$ select * from private.load_my_final_reveal_v2_compat_impl($1); $$;
revoke all on function public.load_my_final_reveal_v2_compat(text) from public, anon;
grant execute on function public.load_my_final_reveal_v2_compat(text) to authenticated;
