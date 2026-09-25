-- v0.61: Player-safe final result. Raw authority remains private.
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
  vote_is_correct boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games%rowtype;
  v_player_id uuid;
  v_truth public.game_scenario_truth%rowtype;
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
    return query select 'UNAVAILABLE'::text, null::uuid, null::text, null::uuid, null::text,
      null::uuid, null::text, null::text, null::text, null::text, null::uuid, null::text, null::boolean;
    return;
  end if;

  select t.* into v_truth
    from public.game_scenario_truth t
   where t.game_id = v_game.id and t.status = 'LOCKED';
  if not found or jsonb_typeof(v_truth.truth_snapshot->'controlledLie') <> 'object'
    or jsonb_typeof(v_truth.truth_snapshot->'controlledLie'->'truthAtom') <> 'object'
    or jsonb_typeof(v_truth.truth_snapshot->'controlledLie'->'falseAtom') <> 'object'
  then
    raise exception 'REVEAL_NOT_READY' using errcode = 'P0001';
  end if;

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
  if nullif(btrim(coalesce(v_dimension, '')), '') is null
    or nullif(btrim(coalesce(v_truthful_value, '')), '') is null
    or nullif(btrim(coalesce(v_altered_value, '')), '') is null
  then raise exception 'REVEAL_NOT_READY' using errcode = 'P0001'; end if;

  select v.target_player_id, p.nickname
    into v_vote_target_id, v_vote_target_name
    from public.game_final_votes v
    join public.players p on p.id = v.target_player_id and p.game_id = v.session_id
   where v.session_id = v_game.id and v.voter_player_id = v_player_id;

  return query select 'AVAILABLE'::text, v_liar_id, v_liar_name, v_accomplice_id, v_accomplice_name,
    v_scapegoat_id, v_scapegoat_name, v_dimension, v_truthful_value, v_altered_value,
    v_vote_target_id, v_vote_target_name,
    case when v_vote_target_id is null then null else v_vote_target_id = v_liar_id end;
end;
$$;

revoke all on function private.load_my_final_reveal_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_final_reveal_impl(text) to authenticated;

create or replace function public.load_my_final_reveal(game_code text)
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
  vote_is_correct boolean
)
language sql
security invoker
as $$ select * from private.load_my_final_reveal_impl($1); $$;

revoke all on function public.load_my_final_reveal(text) from public, anon;
grant execute on function public.load_my_final_reveal(text) to authenticated;
