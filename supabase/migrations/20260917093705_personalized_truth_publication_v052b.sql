-- v0.52B atomic personalized publication.
-- Payload is structured and sanitized; package remains the authority input.
create or replace function private.publish_personalized_game_truth_impl(
  p_game_id uuid, p_package_fingerprint text, p_source_scenario_version_id uuid,
  p_liar_player_id uuid, p_decisive_dimension text, p_truth_fingerprint text,
  p_publication_fingerprint text, p_truth_snapshot jsonb
) returns table(game_id uuid, package_fingerprint text, truth_fingerprint text, publication_fingerprint text, status text)
language plpgsql security definer set search_path = '' as $$
declare v_game public.games%rowtype; v_pkg public.authoritative_game_packages%rowtype; v_truth public.game_scenario_truth%rowtype;
begin
  if auth.uid() is null or not exists (select 1 from public.staff_members s where s.auth_user_id=auth.uid() and s.active=true) then raise exception 'STAFF_ACCESS_DENIED' using errcode='P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_game_id::text, 0));
  select * into v_game from public.games where id=p_game_id for update; if not found then raise exception 'GAME_NOT_FOUND' using errcode='P0001'; end if;
  if v_game.lifecycle not in ('draft','ready','checkin_open') then raise exception 'INVALID_PUBLICATION_LIFECYCLE' using errcode='P0001'; end if;
  select * into v_pkg from public.authoritative_game_packages p where p.game_id=p_game_id and p.package_fingerprint=p_package_fingerprint;
  if not found or v_pkg.status <> 'READY_FOR_PUBLICATION' then raise exception 'PACKAGE_NOT_READY' using errcode='P0001'; end if;
  if v_game.scenario_version_id is distinct from p_source_scenario_version_id then raise exception 'SCENARIO_LINEAGE_MISMATCH' using errcode='P0001'; end if;
  if not exists (select 1 from public.players p where p.id=p_liar_player_id and p.game_id=p_game_id) then raise exception 'LIAR_GAME_MISMATCH' using errcode='P0001'; end if;
  if v_pkg.decisive_dimension <> p_decisive_dimension or p_truth_fingerprint is null or p_publication_fingerprint is null or jsonb_typeof(p_truth_snapshot) <> 'object' then raise exception 'TRUTH_PACKAGE_MISMATCH' using errcode='P0001'; end if;
  select * into v_truth from public.game_scenario_truth t where t.game_id=p_game_id;
  if v_truth.id is not null then
    if v_truth.truth_fingerprint <> p_truth_fingerprint or v_truth.source_package_fingerprint <> p_package_fingerprint then raise exception 'CONFLICTING_GAME_TRUTH' using errcode='P0001'; end if;
    return query select p_game_id,p_package_fingerprint,p_truth_fingerprint,p_publication_fingerprint,'ALREADY_PUBLISHED'; return;
  end if;
  insert into public.game_scenario_truth(game_id,schema_version,source_type,source_scenario_version_id,liar_player_id,source_package_fingerprint,publication_fingerprint,decisive_dimension,truth_fingerprint,status,truth_snapshot,locked_at)
  values(p_game_id,'game-scenario-truth-v1','PERSONALIZED_PACKAGE',p_source_scenario_version_id,p_liar_player_id,p_package_fingerprint,p_publication_fingerprint,p_decisive_dimension,p_truth_fingerprint,'LOCKED',p_truth_snapshot,now());
  return query select p_game_id,p_package_fingerprint,p_truth_fingerprint,p_publication_fingerprint,'PUBLISHED';
end; $$;
revoke all on function private.publish_personalized_game_truth_impl(uuid,text,uuid,uuid,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function private.publish_personalized_game_truth_impl(uuid,text,uuid,uuid,text,text,text,jsonb) to authenticated;
create or replace function public.publish_personalized_game_truth(game_id uuid, package_fingerprint text, source_scenario_version_id uuid, liar_player_id uuid, decisive_dimension text, truth_fingerprint text, publication_fingerprint text, truth_snapshot jsonb)
returns table(game_id uuid, package_fingerprint text, truth_fingerprint text, publication_fingerprint text, status text)
language sql security invoker as $$ select * from private.publish_personalized_game_truth_impl($1,$2,$3,$4,$5,$6,$7,$8); $$;
revoke all on function public.publish_personalized_game_truth(uuid,text,uuid,uuid,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.publish_personalized_game_truth(uuid,text,uuid,uuid,text,text,text,jsonb) to authenticated;
