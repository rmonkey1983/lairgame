create or replace function private.game_scenario_truth_immutable()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('app.allow_session_reset', true) = 'on' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' or old.status = 'LOCKED' then
    raise exception 'LOCKED_GAME_TRUTH_IMMUTABLE' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
