-- The Liar is unveiled together: entering the reveal phase no longer hands the Liar's
-- identity to every phone. The Regia gives the go (room screen or Control Room), the
-- server records it, Realtime wakes the phones and only then the reveal RPCs answer.

alter table public.games add column if not exists liar_unveiled_at timestamptz;

-- Leaving the reveal (rollback, reset, next event) hides the Liar again.
create function private.clear_liar_unveil_outside_reveal()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.narrative_phase is distinct from 'reveal' then new.liar_unveiled_at := null; end if;
  return new;
end;
$$;
revoke all on function private.clear_liar_unveil_outside_reveal() from public, anon, authenticated;
create trigger games_clear_liar_unveil before update of narrative_phase on public.games
for each row execute function private.clear_liar_unveil_outside_reveal();

-- The go is a state change the phones must hear about.
create trigger games_broadcast_liar_unveil after update of liar_unveiled_at on public.games
for each row when (old.liar_unveiled_at is distinct from new.liar_unveiled_at)
execute function private.broadcast_game_state_changed();

-- Player-side gate: during a live reveal nothing about the outcome leaves the server before the go.
-- A completed game stays readable, as before.
create function private.assert_liar_unveiled(p_game_code text)
returns void language plpgsql stable security definer set search_path = '' as $$
declare v_game public.games%rowtype;
begin
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_game.narrative_phase = 'reveal' and v_game.lifecycle <> 'completed' and v_game.liar_unveiled_at is null then
    raise exception 'REVEAL_AWAITING_REGIA' using errcode = 'P0001';
  end if;
end;
$$;
revoke all on function private.assert_liar_unveiled(text) from public, anon, authenticated;
grant execute on function private.assert_liar_unveiled(text) to authenticated;

-- Staff command: idempotent, reveal phase only.
create function private.unveil_liar_impl(p_game_code text)
returns table(code text, liar_unveiled_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_game public.games%rowtype;
begin
  perform private.require_active_staff();
  select g.* into v_game from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, ''))) for update;
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_game.narrative_phase <> 'reveal' then raise exception 'REVEAL_PHASE_REQUIRED' using errcode = 'P0001'; end if;
  if v_game.liar_unveiled_at is null then
    update public.games g set liar_unveiled_at = now() where g.id = v_game.id returning g.* into v_game;
  end if;
  return query select v_game.code, v_game.liar_unveiled_at;
end;
$$;
revoke all on function private.unveil_liar_impl(text) from public, anon, authenticated;
grant execute on function private.unveil_liar_impl(text) to authenticated;

create function public.unveil_liar(game_code text)
returns table(code text, liar_unveiled_at timestamptz)
language sql security invoker set search_path = '' as $$
  select * from private.unveil_liar_impl($1);
$$;
revoke all on function public.unveil_liar(text) from public, anon;
grant execute on function public.unveil_liar(text) to authenticated;

-- Staff read: lets the Control Room and room screen show whether the go was given.
create function private.get_liar_unveil_impl(p_game_code text)
returns table(code text, liar_unveiled_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_active_staff();
  return query select g.code, g.liar_unveiled_at from public.games g where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, '')));
  if not found then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
end;
$$;
revoke all on function private.get_liar_unveil_impl(text) from public, anon, authenticated;
grant execute on function private.get_liar_unveil_impl(text) to authenticated;

create function public.get_liar_unveil(game_code text)
returns table(code text, liar_unveiled_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select * from private.get_liar_unveil_impl($1);
$$;
revoke all on function public.get_liar_unveil(text) from public, anon;
grant execute on function public.get_liar_unveil(text) to authenticated;

-- Gate every Player reveal read. Signatures and return shapes are unchanged.
create or replace function public.load_my_final_reveal(game_code text)
returns table(status text, liar_player_id uuid, liar_display_name text, accomplice_player_id uuid, accomplice_display_name text, scapegoat_player_id uuid, scapegoat_display_name text, controlled_lie_dimension text, truthful_value text, altered_value text, vote_target_player_id uuid, vote_target_display_name text, vote_is_correct boolean, source_kind text, correct_what_label text, correct_why_label text, scapegoat_is_innocent boolean, reveal_narrative text, scapegoat_explanation text, theory_submitted boolean, theory_who_player_id uuid, theory_who_display_name text, theory_what_choice_id text, theory_what_label text, theory_why_choice_id text, theory_why_label text, theory_who_correct boolean, theory_what_correct boolean, theory_why_correct boolean, theory_dimensions_correct integer)
language plpgsql security invoker set search_path = '' as $$
begin
  perform private.assert_liar_unveiled($1);
  return query select * from private.load_my_final_reveal_impl($1);
end;
$$;

create or replace function public.load_my_final_reveal_v2_compat(game_code text)
returns table(status text, liar_player_id uuid, liar_display_name text, accomplice_player_id uuid, accomplice_display_name text, scapegoat_player_id uuid, scapegoat_display_name text, controlled_lie_dimension text, truthful_value text, altered_value text, vote_target_player_id uuid, vote_target_display_name text, vote_is_correct boolean, source_kind text, correct_what_label text, correct_why_label text, scapegoat_is_innocent boolean, reveal_narrative text, scapegoat_explanation text, theory_submitted boolean, theory_who_player_id uuid, theory_who_display_name text, theory_what_choice_id text, theory_what_label text, theory_why_choice_id text, theory_why_label text, theory_who_correct boolean, theory_what_correct boolean, theory_why_correct boolean, theory_dimensions_correct integer)
language plpgsql security invoker set search_path = '' as $$
begin
  perform private.assert_liar_unveiled($1);
  return query select * from private.load_my_final_reveal_v2_compat_impl($1);
end;
$$;

create or replace function public.load_my_simplified_reveal_aggregates(game_code text)
returns table(status text, vote_distribution jsonb, confidence_distribution jsonb, theory_changes jsonb)
language plpgsql security invoker set search_path = '' as $$
begin
  perform private.assert_liar_unveiled($1);
  return query select * from private.load_my_simplified_reveal_aggregates_impl($1);
end;
$$;

create or replace function public.load_my_simplified_reveal_key_evidence(game_code text)
returns table(status text, key_evidence jsonb)
language plpgsql security invoker set search_path = '' as $$
begin
  perform private.assert_liar_unveiled($1);
  return query select * from private.load_my_simplified_reveal_key_evidence_impl($1);
end;
$$;

-- One Player reveal read for both scenario kinds: the BBL (V2) projection first, the
-- personalized (V1) one when the game has no V2 authority. Replaces the client-side
-- try-V1-then-V2 sequence that produced a failed request on every refresh.
create function public.load_my_reveal(game_code text)
returns table(status text, liar_player_id uuid, liar_display_name text, accomplice_player_id uuid, accomplice_display_name text, scapegoat_player_id uuid, scapegoat_display_name text, controlled_lie_dimension text, truthful_value text, altered_value text, vote_target_player_id uuid, vote_target_display_name text, vote_is_correct boolean, source_kind text, correct_what_label text, correct_why_label text, scapegoat_is_innocent boolean, reveal_narrative text, scapegoat_explanation text, theory_submitted boolean, theory_who_player_id uuid, theory_who_display_name text, theory_what_choice_id text, theory_what_label text, theory_why_choice_id text, theory_why_label text, theory_who_correct boolean, theory_what_correct boolean, theory_why_correct boolean, theory_dimensions_correct integer)
language plpgsql security invoker set search_path = '' as $$
begin
  begin
    perform private.assert_liar_unveiled($1);
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'REVEAL_AWAITING_REGIA' then raise; end if;
    -- Waiting for the go is a normal state, not an error: the phone shows the waiting screen.
    status := 'AWAITING_REGIA';
    return next;
    return;
  end;
  begin
    return query select * from private.load_my_final_reveal_v2_compat_impl($1);
    return;
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'REVEAL_NOT_READY' then raise; end if;
  end;
  return query select * from private.load_my_final_reveal_impl($1);
end;
$$;
revoke all on function public.load_my_reveal(text) from public, anon;
grant execute on function public.load_my_reveal(text) to authenticated;
