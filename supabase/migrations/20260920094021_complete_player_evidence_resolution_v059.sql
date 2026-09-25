-- v0.59: resolve only canonical content already delivered to the authenticated Player.
-- The private implementation is the authorization boundary; the public wrapper
-- exposes no table access and accepts no player id.
create or replace function private.resolve_my_player_safe_evidence_content_impl(
  p_game_id uuid, p_evidence_id text
) returns table(
  game_id uuid, player_id uuid, evidence_id text, text text,
  content_version text, fingerprint text
)
language plpgsql security definer set search_path = '' as $$
declare
  v_player_id uuid;
  v_delivery public.player_evidence_deliveries%rowtype;
  v_content public.game_evidence_content%rowtype;
begin
  if auth.uid() is null
     or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true
  then
    raise exception 'PLAYER_AUTH_REQUIRED' using errcode = 'P0001';
  end if;

  if p_game_id is null or nullif(btrim(coalesce(p_evidence_id, '')), '') is null then
    raise exception 'INVALID_EVIDENCE_REQUEST' using errcode = 'P0001';
  end if;

  select p.id into v_player_id
    from public.players p
   where p.game_id = p_game_id
     and p.auth_user_id = auth.uid();

  if v_player_id is null then
    raise exception 'PLAYER_GAME_ACCESS_DENIED' using errcode = 'P0001';
  end if;

  select d.* into v_delivery
    from public.player_evidence_deliveries d
   where d.game_id = p_game_id
     and d.player_id = v_player_id
     and d.evidence_id = btrim(p_evidence_id);

  if v_delivery.id is null then
    raise exception 'PLAYER_EVIDENCE_NOT_DELIVERED' using errcode = 'P0001';
  end if;

  select c.* into v_content
    from public.game_evidence_content c
   where c.game_id = v_delivery.game_id
     and c.evidence_id = v_delivery.evidence_id
   order by c.created_at desc, c.content_version desc
   limit 1;

  if v_content.game_id is null then
    raise exception 'CONTENT_UNAVAILABLE' using errcode = 'P0001';
  end if;

  return query select
    v_content.game_id,
    v_player_id,
    v_content.evidence_id,
    v_content.text,
    v_content.content_version,
    'player-evidence-content:' || md5(format('%s|%s|%s|%s|%s', v_content.game_id, v_player_id, v_content.evidence_id, v_content.content_version, v_content.text));
end; $$;
revoke all on function private.resolve_my_player_safe_evidence_content_impl(uuid, text) from public, anon, authenticated;
grant execute on function private.resolve_my_player_safe_evidence_content_impl(uuid, text) to authenticated;

create or replace function public.resolve_my_player_safe_evidence_content(game_id uuid, evidence_id text)
returns table(game_id uuid, player_id uuid, evidence_id text, text text, content_version text, fingerprint text)
language sql security invoker as $$
  select * from private.resolve_my_player_safe_evidence_content_impl($1, $2);
$$;
revoke all on function public.resolve_my_player_safe_evidence_content(uuid, text) from public, anon, authenticated;
grant execute on function public.resolve_my_player_safe_evidence_content(uuid, text) to authenticated;
