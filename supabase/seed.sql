-- Local development seed only. No players, auth users, staff, or gameplay data.

-- QA orchestration only: the local service-role client may inspect fixture state.
-- Player-facing clients remain governed by the existing deny-by-default grants/RLS.
grant select on public.games, public.players, public.game_tables,
  public.authoritative_game_packages, public.game_scenario_truth,
  public.player_evidence_deliveries, public.game_final_theory_v2_history,
  public.game_final_theories_v2
to service_role;
grant select, insert, update on public.staff_members, public.game_postgame_archives
to service_role;
grant insert on public.players
to service_role;

insert into public.events (id, name, status)
values (
  'e0000000-0000-0000-0000-000000000050',
  'Liar System Local Development',
  'scheduled'
);

insert into public.events (id, name, status)
values (
  'e0000000-0000-0000-0000-000000000051',
  'Liar System TEST02 Local Development',
  'scheduled'
);

insert into public.scenarios (id, slug, title)
values (
  'd0000000-0000-0000-0000-000000000016',
  'la-busta-nera',
  'La busta nera'
)
on conflict (slug) do nothing;

insert into public.scenario_versions (id, scenario_id, version_number, status, briefing_title, briefing_body, discovery_title, discovery_body, comparison_title, comparison_body, pressure_title, pressure_body, published_at)
values (
  'e0000000-0000-0000-0000-000000000016',
  'd0000000-0000-0000-0000-000000000016',
  1,
  'published',
  'La busta nera',
  'Una busta sigillata non doveva essere aperta prima del dolce. Ascoltate, parlate e confrontate ciò che sapete.',
  'Ascoltate il tavolo',
  'Chi ha ricevuto un indizio lo legge al tavolo. Poi chiudete il telefono e parlatene insieme.',
  'Confrontate i vostri tavoli',
  'Portate a voce ciò che sapete e cercate il dettaglio che manca.',
  'Mettete alla prova la teoria',
  'Fate una domanda precisa, ascoltate la risposta e aggiornate il dubbio.',
  now()
)
on conflict (id) do nothing;

insert into public.games (id, event_id, code, lifecycle, narrative_phase, scenario_version_id, reset_enabled)
values (
  'a0000000-0000-0000-0000-000000000050',
  'e0000000-0000-0000-0000-000000000050',
  'TEST01',
  'checkin_open',
  'lobby',
  'e0000000-0000-0000-0000-000000000015',
  true
);

insert into public.games (id, event_id, code, lifecycle, narrative_phase, scenario_version_id, reset_enabled)
values (
  'a0000000-0000-0000-0000-000000000051',
  'e0000000-0000-0000-0000-000000000051',
  'TEST02',
  'checkin_open',
  'lobby',
  'e0000000-0000-0000-0000-000000000016',
  true
);

insert into public.game_tables (id, game_id, table_number, label)
values
  ('b0000000-0000-0000-0000-000000000051', 'a0000000-0000-0000-0000-000000000050', 1, 'Local table 1'),
  ('b0000000-0000-0000-0000-000000000052', 'a0000000-0000-0000-0000-000000000050', 2, 'Local table 2'),
  ('b0000000-0000-0000-0000-000000000053', 'a0000000-0000-0000-0000-000000000050', 3, 'Local table 3'),
  ('b0000000-0000-0000-0000-000000000054', 'a0000000-0000-0000-0000-000000000050', 4, 'Local table 4'),
  ('b0000000-0000-0000-0000-000000000055', 'a0000000-0000-0000-0000-000000000050', 5, 'Local table 5');

insert into public.game_tables (id, game_id, table_number, label)
values
  ('b0000000-0000-0000-0000-000000000061', 'a0000000-0000-0000-0000-000000000051', 1, 'TEST02 table 1'),
  ('b0000000-0000-0000-0000-000000000062', 'a0000000-0000-0000-0000-000000000051', 2, 'TEST02 table 2');
