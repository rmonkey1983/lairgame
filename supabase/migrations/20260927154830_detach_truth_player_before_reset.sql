-- Detach the run-specific liar before deleting Players. The truth row itself
-- remains the reusable locked scenario authority/template.
create or replace function private.delete_game_session_runtime(p_game_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.set_config('app.allow_session_reset', 'on', true);
  update public.game_scenario_truth
     set liar_player_id = null
   where game_id = p_game_id and liar_player_id is not null;

  delete from public.brain_missions where session_id = p_game_id;
  delete from public.brain_proposal_executions where session_id = p_game_id;
  delete from public.brain_regia_proposals where session_id = p_game_id;
  delete from public.brain_events where session_id = p_game_id;
  delete from public.brain_trust_state where session_id = p_game_id;
  delete from public.brain_suspicion_state where session_id = p_game_id;
  delete from public.brain_snapshots where session_id = p_game_id;
  delete from public.brain_decision_history where session_id = p_game_id;
  delete from public.game_final_votes where session_id = p_game_id;
  delete from public.game_final_theories_v2 where game_id = p_game_id;
  delete from public.game_final_theory_v2_history where game_id = p_game_id;
  delete from public.game_table_theory_history where game_id = p_game_id;
  delete from public.player_game_feedback where game_id = p_game_id;
  delete from public.player_game_profiles where game_id = p_game_id;
  delete from public.player_game_avatars where game_id = p_game_id;
  delete from public.player_evidence_deliveries where game_id = p_game_id;
  delete from public.game_role_acknowledgements where game_id = p_game_id;
  delete from public.game_role_assignments where game_id = p_game_id;
  delete from public.players where game_id = p_game_id;
end;
$$;

revoke all on function private.delete_game_session_runtime(uuid) from public, anon, authenticated;
grant execute on function private.delete_game_session_runtime(uuid) to authenticated;
