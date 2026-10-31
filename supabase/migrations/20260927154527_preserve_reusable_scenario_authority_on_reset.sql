-- A reset removes the player-bound session projections, but the locked
-- scenario truth row is also the reusable authority/template for the next
-- event. Keep that row and detach only its run-specific liar FK while players
-- are absent; role assignment rebinds it to the new run below.
alter table public.game_scenario_truth
  alter column liar_player_id drop not null;

alter table public.game_scenario_truth
  drop constraint if exists game_scenario_truth_liar_player_id_fkey;

alter table public.game_scenario_truth
  add constraint game_scenario_truth_liar_player_id_fkey
  foreign key (liar_player_id) references public.players(id) on delete set null;

create or replace function private.rebind_game_scenario_truth_to_roles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_truth public.game_scenario_truth%rowtype;
  v_bindings jsonb;
  v_liar uuid;
begin
  select t.* into v_truth
    from public.game_scenario_truth t
   where t.game_id = new.game_id
     and t.schema_version = 'game-scenario-truth-v2'
     and t.source_type = 'BBL_SCENARIO';
  if not found or jsonb_typeof(v_truth.truth_snapshot->'roleBindings') <> 'array' then
    return new;
  end if;

  select r.player_id into v_liar
    from public.game_role_assignments r
   where r.game_id = new.game_id and r.role = 'liar';
  if v_liar is null then return new; end if;

  select jsonb_agg(
    case upper(item.value->>'role')
      when 'LIAR' then jsonb_set(item.value, '{playerId}', to_jsonb(v_liar))
      when 'ACCOMPLICE' then jsonb_set(item.value, '{playerId}', to_jsonb((select r.player_id from public.game_role_assignments r where r.game_id = new.game_id and r.role = 'accomplice' limit 1)))
      when 'SCAPEGOAT' then jsonb_set(item.value, '{playerId}', to_jsonb((select r.player_id from public.game_role_assignments r where r.game_id = new.game_id and r.role = 'scapegoat' limit 1)))
      when 'INVESTIGATOR' then jsonb_set(item.value, '{playerId}', to_jsonb((select r.player_id from public.game_role_assignments r where r.game_id = new.game_id and r.role = 'investigator' order by r.player_id limit 1)))
      else item.value
    end order by item.ordinality
  ) into v_bindings
    from jsonb_array_elements(v_truth.truth_snapshot->'roleBindings') with ordinality item(value, ordinality);

  perform pg_catalog.set_config('app.allow_session_reset', 'on', true);
  update public.game_scenario_truth
     set liar_player_id = v_liar,
         truth_snapshot = jsonb_set(v_truth.truth_snapshot, '{roleBindings}', coalesce(v_bindings, '[]'::jsonb), true)
   where id = v_truth.id;
  return new;
end;
$$;

revoke all on function private.rebind_game_scenario_truth_to_roles() from public, anon, authenticated;
grant execute on function private.rebind_game_scenario_truth_to_roles() to authenticated;

drop trigger if exists game_scenario_truth_rebind_after_role_assignment on public.game_role_assignments;
create trigger game_scenario_truth_rebind_after_role_assignment
after insert on public.game_role_assignments
for each row execute function private.rebind_game_scenario_truth_to_roles();
