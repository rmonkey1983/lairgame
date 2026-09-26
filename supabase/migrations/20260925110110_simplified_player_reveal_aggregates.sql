-- Simplified V1 reveal read model: aggregate-only vote/confidence data and
-- meaningful Table Theory changes. It is available only after reveal.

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
      'initialSuspect', grouped.initial_suspect,
      'finalSuspect', grouped.final_suspect,
      'initialConfidence', grouped.initial_confidence,
      'finalConfidence', grouped.final_confidence
    ) order by grouped.table_number, grouped.checkpoint)
      from (
        select gt.table_number, h.checkpoint, count(*)::integer as revisions,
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
        group by gt.table_number, h.checkpoint, initial.revision, final.revision, initial_player.nickname, final_player.nickname, initial.confidence, final.confidence
        having count(*) > 1 or initial.suspected_player_id is distinct from final.suspected_player_id or initial.confidence is distinct from final.confidence
      ) grouped), '[]'::jsonb);
end;
$$;
revoke all on function private.load_my_simplified_reveal_aggregates_impl(text) from public, anon, authenticated;
grant execute on function private.load_my_simplified_reveal_aggregates_impl(text) to authenticated;

create or replace function public.load_my_simplified_reveal_aggregates(game_code text)
returns table(status text, vote_distribution jsonb, confidence_distribution jsonb, theory_changes jsonb)
language sql security invoker as $$ select * from private.load_my_simplified_reveal_aggregates_impl($1); $$;
revoke all on function public.load_my_simplified_reveal_aggregates(text) from public, anon, authenticated;
grant execute on function public.load_my_simplified_reveal_aggregates(text) to authenticated;
