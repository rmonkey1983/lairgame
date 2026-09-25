-- v0.56 private Player delivery wake-up. Persistence remains authoritative.
create or replace function private.broadcast_player_evidence_delivery()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('gameId', new.game_id, 'playerId', new.player_id, 'deliveryId', new.id, 'evidenceId', new.evidence_id, 'deliveredSequence', new.delivered_sequence, 'deliveredAt', new.delivered_at), 'player_evidence_delivery', 'player:' || new.player_id::text, true);
  return new;
end; $$;
revoke all on function private.broadcast_player_evidence_delivery() from public, anon, authenticated;
create trigger player_evidence_delivery_broadcast after insert on public.player_evidence_deliveries for each row execute function private.broadcast_player_evidence_delivery();
create or replace function private.can_receive_player_evidence_topic()
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_player_id uuid; v_topic text := realtime.topic();
begin
  if v_topic !~ '^player:[0-9a-fA-F-]{36}$' or auth.uid() is null then return false; end if;
  v_player_id := substring(v_topic from 8)::uuid;
  return exists (select 1 from public.players p where p.id = v_player_id and p.auth_user_id = auth.uid() and p.game_id is not null);
end; $$;
revoke all on function private.can_receive_player_evidence_topic() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.can_receive_player_evidence_topic() to authenticated;
create policy "authenticated players receive own evidence delivery broadcasts" on realtime.messages for select to authenticated using (extension = 'broadcast' and private.can_receive_player_evidence_topic());
