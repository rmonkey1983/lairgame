-- v0.75: extend the existing Player-safe reveal boundary for BBL_SCENARIO V2.
-- V1 remains the same projection; V2 adds only safe labels and the caller's own theory.
drop function if exists public.load_my_final_reveal(text);
drop function if exists private.load_my_final_reveal_impl(text);

create or replace function private.load_my_final_reveal_impl(p_game_code text)
returns table (
  status text,
  liar_player_id uuid,
  liar_display_name text,
  accomplice_player_id uuid,
  accomplice_display_name text,
  scapegoat_player_id uuid,
  scapegoat_display_name text,
  controlled_lie_dimension text,
  truthful_value text,
  altered_value text,
  vote_target_player_id uuid,
  vote_target_display_name text,
  vote_is_correct boolean,
  source_kind text,
  correct_what_label text,
  correct_why_label text,
  scapegoat_is_innocent boolean,
  reveal_narrative text,
  scapegoat_explanation text,
  theory_submitted boolean,
  theory_who_player_id uuid,
  theory_who_display_name text,
  theory_what_choice_id text,
  theory_what_label text,
  theory_why_choice_id text,
  theory_why_label text,
  theory_who_correct boolean,
  theory_what_correct boolean,
  theory_why_correct boolean,
  theory_dimensions_correct integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games%rowtype;
  v_player_id uuid;
  v_truth public.game_scenario_truth%rowtype;
  v_package public.authoritative_game_packages%rowtype;
  v_liar_id uuid;
  v_liar_name text;
  v_accomplice_id uuid;
  v_accomplice_name text;
  v_scapegoat_id uuid;
  v_scapegoat_name text;
  v_vote_target_id uuid;
  v_vote_target_name text;
  v_dimension text;
  v_truthful_value text;
  v_altered_value text;
  v_blueprint jsonb;
  v_theory public.game_final_theories_v2%rowtype;
  v_theory_who_name text;
  v_what_label text;
  v_why_label text;
  v_is_v2 boolean := false;
  v_scapegoat_innocent boolean := null;
  v_narrative text := null;
  v_scapegoat_explanation text := null;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'AUTH_ANONYMOUS_REQUIRED' using errcode = 'P0001';
  end if;

  select g.* into v_game
    from public.games g
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;

  select p.id into v_player_id
    from public.players p
   where p.game_id = v_game.id and p.auth_user_id = auth.uid();
  if v_player_id is null then raise exception 'PLAYER_NOT_JOINED' using errcode = 'P0001'; end if;

  if v_game.narrative_phase <> 'reveal' and v_game.lifecycle <> 'completed' then
    return query select
      'UNAVAILABLE'::text, null::uuid, null::text, null::uuid, null::text, null::uuid, null::text,
      null::text, null::text, null::text, null::uuid, null::text, null::boolean,
      null::text, null::text, null::text, null::boolean, null::text, null::text, null::boolean,
      null::uuid, null::text, null::text, null::text, null::text, null::text, null::boolean,
      null::boolean, null::boolean, null::integer;
    return;
  end if;

  select t.* into v_truth
    from public.game_scenario_truth t
   where t.game_id = v_game.id and t.status = 'LOCKED';
  if not found then raise exception 'REVEAL_NOT_READY' using errcode = 'P0001'; end if;

  -- V1: preserve the v0.61 projection byte-for-byte in meaning.
  if v_truth.source_type <> 'BBL_SCENARIO' then
    if jsonb_typeof(v_truth.truth_snapshot->'controlledLie') <> 'object'
      or jsonb_typeof(v_truth.truth_snapshot->'controlledLie'->'truthAtom') <> 'object'
      or jsonb_typeof(v_truth.truth_snapshot->'controlledLie'->'falseAtom') <> 'object'
    then raise exception 'REVEAL_NOT_READY' using errcode = 'P0001'; end if;

    select p.id, p.nickname into v_liar_id, v_liar_name
      from public.game_role_assignments r join public.players p on p.id = r.player_id and p.game_id = r.game_id
     where r.game_id = v_game.id and r.role = 'liar';
    select p.id, p.nickname into v_accomplice_id, v_accomplice_name
      from public.game_role_assignments r join public.players p on p.id = r.player_id and p.game_id = r.game_id
     where r.game_id = v_game.id and r.role = 'accomplice';
    select p.id, p.nickname into v_scapegoat_id, v_scapegoat_name
      from public.game_role_assignments r join public.players p on p.id = r.player_id and p.game_id = r.game_id
     where r.game_id = v_game.id and r.role = 'scapegoat';
    if v_liar_id is null or v_accomplice_id is null or v_scapegoat_id is null then
      raise exception 'REVEAL_NOT_READY' using errcode = 'P0001';
    end if;
    v_dimension := coalesce(v_truth.truth_snapshot->'controlledLie'->'truthAtom'->>'key', v_truth.truth_snapshot->>'decisiveDimension');
    v_truthful_value := v_truth.truth_snapshot->'controlledLie'->'truthAtom'->>'value';
    v_altered_value := v_truth.truth_snapshot->'controlledLie'->'falseAtom'->>'value';
  else
    -- V2 authority is the locked GameScenarioTruth role binding plus the same
    -- READY package's immutable FinalTheoryBlueprint. Missing links fail closed.
    select p.* into v_package
      from public.authoritative_game_packages p
     where p.game_id = v_game.id and p.status = 'READY_FOR_PUBLICATION'
     order by p.sequence desc limit 1;
    v_blueprint := v_package.package_snapshot->'sourcePayload'->'finalTheoryBlueprint';
    if v_package.id is null or v_package.contract_version <> 'authoritative-game-package-v2'
      or v_package.source_kind <> 'BBL_SCENARIO'
      or v_package.package_fingerprint is distinct from v_truth.source_package_fingerprint
      or v_truth.schema_version <> 'game-scenario-truth-v2'
      or v_truth.truth_snapshot->>'truthFingerprint' is distinct from v_truth.truth_fingerprint
      or v_truth.truth_snapshot->'payload'->>'scenarioCandidateFingerprint' is distinct from v_package.package_snapshot->'sourcePayload'->>'scenarioCandidateFingerprint'
      or jsonb_typeof(v_truth.truth_snapshot->'payload'->'facts') <> 'array'
      or jsonb_typeof(v_truth.truth_snapshot->'roleBindings') <> 'array'
      or jsonb_typeof(v_blueprint) <> 'object'
      or nullif(btrim(coalesce(v_blueprint->>'correctWhatChoiceId', '')), '') is null
      or nullif(btrim(coalesce(v_blueprint->>'correctWhyChoiceId', '')), '') is null
      or not exists (select 1 from jsonb_array_elements(v_blueprint->'whatChoices') c where c->>'id' = v_blueprint->>'correctWhatChoiceId' and c->>'dimension' = 'WHAT' and c->>'canonicalAnswer' = 'true')
      or not exists (select 1 from jsonb_array_elements(v_blueprint->'whyChoices') c where c->>'id' = v_blueprint->>'correctWhyChoiceId' and c->>'dimension' = 'WHY' and c->>'canonicalAnswer' = 'true')
    then raise exception 'REVEAL_NOT_READY' using errcode = 'P0001'; end if;

    select (r->>'playerId')::uuid into v_liar_id from jsonb_array_elements(v_truth.truth_snapshot->'roleBindings') r where r->>'role' = 'LIAR' limit 1;
    select (r->>'playerId')::uuid into v_accomplice_id from jsonb_array_elements(v_truth.truth_snapshot->'roleBindings') r where r->>'role' = 'ACCOMPLICE' limit 1;
    select (r->>'playerId')::uuid into v_scapegoat_id from jsonb_array_elements(v_truth.truth_snapshot->'roleBindings') r where r->>'role' = 'SCAPEGOAT' limit 1;
    if v_liar_id is null or v_accomplice_id is null or v_scapegoat_id is null
      or not exists (select 1 from public.players p where p.id in (v_liar_id, v_accomplice_id, v_scapegoat_id) and p.game_id = v_game.id)
      or not exists (select 1 from jsonb_array_elements(v_truth.truth_snapshot->'payload'->'facts') f where f->>'factId' = 'F03_LIAR_OPENS_EARLY')
      or not exists (select 1 from jsonb_array_elements(v_truth.truth_snapshot->'payload'->'facts') f where f->>'factId' = 'F04_LIAR_READS_CONTENT')
      or not exists (select 1 from jsonb_array_elements(v_truth.truth_snapshot->'payload'->'facts') f where f->>'factId' = 'F05_EARLY_GAME_INFORMATION_DEFINED')
      or not exists (select 1 from jsonb_array_elements(v_truth.truth_snapshot->'payload'->'facts') f where f->>'factId' = 'F06_LIAR_OBTAINS_ADVANTAGE')
      or not exists (select 1 from jsonb_array_elements(v_truth.truth_snapshot->'payload'->'facts') f where f->>'factId' = 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION')
      or not exists (select 1 from jsonb_array_elements(v_truth.truth_snapshot->'payload'->'facts') f where f->>'factId' = 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET')
      or not exists (select 1 from jsonb_array_elements(v_truth.truth_snapshot->'payload'->'facts') f where f->>'factId' = 'F10_ACCESS_IS_DISTINGUISHABLE')
    then raise exception 'REVEAL_NOT_READY' using errcode = 'P0001'; end if;

    select p.nickname into v_liar_name from public.players p where p.id = v_liar_id and p.game_id = v_game.id;
    select p.nickname into v_accomplice_name from public.players p where p.id = v_accomplice_id and p.game_id = v_game.id;
    select p.nickname into v_scapegoat_name from public.players p where p.id = v_scapegoat_id and p.game_id = v_game.id;
    select c->>'label' into v_what_label from jsonb_array_elements(v_blueprint->'whatChoices') c where c->>'id' = v_blueprint->>'correctWhatChoiceId';
    select c->>'label' into v_why_label from jsonb_array_elements(v_blueprint->'whyChoices') c where c->>'id' = v_blueprint->>'correctWhyChoiceId';
    v_is_v2 := true;
    v_scapegoat_innocent := true;
    v_narrative := 'La busta riservata è stata aperta e il suo contenuto è stato letto prima del momento autorizzato. Questo ha creato un vantaggio informativo sull’ordine della discussione del Round 1. Il motivo era ottenere e conservare quel vantaggio.';
    v_scapegoat_explanation := 'Il Capro Espiatorio ha interagito legittimamente con materiale BBL autorizzato, ma non ha compiuto l’azione non autorizzata sulla busta riservata.';
  end if;

  select v.target_player_id, p.nickname into v_vote_target_id, v_vote_target_name
    from public.game_final_votes v join public.players p on p.id = v.target_player_id and p.game_id = v.session_id
   where v.session_id = v_game.id and v.voter_player_id = v_player_id;

  if v_is_v2 then
    select t.* into v_theory from public.game_final_theories_v2 t where t.game_id = v_game.id and t.voter_player_id = v_player_id;
    if v_theory.voter_player_id is not null then
      select p.nickname into v_theory_who_name from public.players p where p.id = v_theory.who_player_id and p.game_id = v_game.id;
      select c->>'label' into v_what_label from jsonb_array_elements(v_blueprint->'whatChoices') c where c->>'id' = v_theory.what_choice_id;
      select c->>'label' into v_why_label from jsonb_array_elements(v_blueprint->'whyChoices') c where c->>'id' = v_theory.why_choice_id;
    end if;
    return query select 'AVAILABLE'::text, v_liar_id, v_liar_name, v_accomplice_id, v_accomplice_name, v_scapegoat_id, v_scapegoat_name,
      null::text, null::text, null::text, v_vote_target_id, v_vote_target_name, case when v_vote_target_id is null then null else v_vote_target_id = v_liar_id end,
      'BBL_SCENARIO'::text, (select c->>'label' from jsonb_array_elements(v_blueprint->'whatChoices') c where c->>'id' = v_blueprint->>'correctWhatChoiceId'),
      (select c->>'label' from jsonb_array_elements(v_blueprint->'whyChoices') c where c->>'id' = v_blueprint->>'correctWhyChoiceId'), v_scapegoat_innocent, v_narrative, v_scapegoat_explanation,
      v_theory.voter_player_id is not null, v_theory.who_player_id, v_theory_who_name, v_theory.what_choice_id, case when v_theory.voter_player_id is null then null else v_what_label end,
      v_theory.why_choice_id, case when v_theory.voter_player_id is null then null else v_why_label end,
      case when v_theory.voter_player_id is null then null else v_theory.who_player_id = v_liar_id end,
      case when v_theory.voter_player_id is null then null else v_theory.what_choice_id = v_blueprint->>'correctWhatChoiceId' end,
      case when v_theory.voter_player_id is null then null else v_theory.why_choice_id = v_blueprint->>'correctWhyChoiceId' end,
      case when v_theory.voter_player_id is null then null else (case when v_theory.who_player_id = v_liar_id then 1 else 0 end) + (case when v_theory.what_choice_id = v_blueprint->>'correctWhatChoiceId' then 1 else 0 end) + (case when v_theory.why_choice_id = v_blueprint->>'correctWhyChoiceId' then 1 else 0 end) end;
    return;
  end if;

  return query select 'AVAILABLE'::text, v_liar_id, v_liar_name, v_accomplice_id, v_accomplice_name, v_scapegoat_id, v_scapegoat_name,
    v_dimension, v_truthful_value, v_altered_value, v_vote_target_id, v_vote_target_name, case when v_vote_target_id is null then null else v_vote_target_id = v_liar_id end,
    'PERSONALIZED'::text, null::text, null::text, null::boolean, null::text, null::text, null::boolean, null::uuid, null::text, null::text, null::text, null::text, null::text, null::boolean, null::boolean, null::boolean, null::integer;
end;
$$;

revoke all on function private.load_my_final_reveal_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_final_reveal_impl(text) to authenticated;

create or replace function public.load_my_final_reveal(game_code text)
returns table (
  status text, liar_player_id uuid, liar_display_name text, accomplice_player_id uuid, accomplice_display_name text,
  scapegoat_player_id uuid, scapegoat_display_name text, controlled_lie_dimension text, truthful_value text, altered_value text,
  vote_target_player_id uuid, vote_target_display_name text, vote_is_correct boolean, source_kind text, correct_what_label text,
  correct_why_label text, scapegoat_is_innocent boolean, reveal_narrative text, scapegoat_explanation text, theory_submitted boolean,
  theory_who_player_id uuid, theory_who_display_name text, theory_what_choice_id text, theory_what_label text,
  theory_why_choice_id text, theory_why_label text, theory_who_correct boolean, theory_what_correct boolean,
  theory_why_correct boolean, theory_dimensions_correct integer
)
language sql security invoker
as $$ select * from private.load_my_final_reveal_impl($1); $$;

revoke all on function public.load_my_final_reveal(text) from public, anon;
grant execute on function public.load_my_final_reveal(text) to authenticated;
