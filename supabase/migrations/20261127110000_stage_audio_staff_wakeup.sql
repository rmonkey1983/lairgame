-- A room-screen volume change must not wake every guest phone: only staff screens
-- (Regia and room screen) listen to staff_progress_changed.
create or replace function private.set_stage_audio_impl(p_game_code text, p_volume numeric, p_muted boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_game_id uuid;
begin
  perform private.require_active_staff();
  if p_volume is null or p_volume < 0 or p_volume > 1 or p_muted is null then raise exception 'INVALID_STAGE_AUDIO' using errcode = 'P0001'; end if;
  update public.games g set stage_audio_volume = p_volume, stage_audio_muted = p_muted, updated_at = now()
   where upper(btrim(g.code)) = upper(btrim(coalesce(p_game_code, ''))) returning g.id into v_game_id;
  if v_game_id is null then raise exception 'GAME_NOT_FOUND' using errcode = 'P0001'; end if;
  perform realtime.send(jsonb_build_object('kind', 'staff_progress_changed'), 'staff_progress_changed', 'game:' || v_game_id::text, true);
end;
$$;
