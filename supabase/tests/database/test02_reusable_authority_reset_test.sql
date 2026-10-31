begin;
select plan(44);

select ok(exists(select 1 from public.games where code = 'TEST02'), 'TEST02 fixture exists');
select ok(exists(select 1 from public.authoritative_game_packages p join public.games g on g.id = p.game_id where g.code = 'TEST02'), 'TEST02 package authority exists before reset');
select ok(exists(select 1 from public.game_scenario_truth t join public.games g on g.id = t.game_id where g.code = 'TEST02'), 'TEST02 truth authority exists before reset');

insert into auth.users(id, aud, role, email, is_anonymous) values
  ('00000000-0000-0000-0000-000000000921', 'authenticated', 'authenticated', 'reset02-staff@example.test', false),
  ('00000000-0000-0000-0000-000000000922', 'authenticated', 'authenticated', 'reset02-p1@example.test', true),
  ('00000000-0000-0000-0000-000000000923', 'authenticated', 'authenticated', 'reset02-p2@example.test', true),
  ('00000000-0000-0000-0000-000000000924', 'authenticated', 'authenticated', 'reset02-p3@example.test', true),
  ('00000000-0000-0000-0000-000000000925', 'authenticated', 'authenticated', 'reset02-p4@example.test', true),
  ('00000000-0000-0000-0000-000000000926', 'authenticated', 'authenticated', 'reset02-p5@example.test', true);
insert into public.staff_members(id, auth_user_id, display_name, active)
values ('40000000-0000-0000-0000-000000000921', '00000000-0000-0000-0000-000000000921', 'Reset 02 Staff', true);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000921', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000921","role":"authenticated","is_anonymous":false}', true);
select lives_ok($$select * from public.reset_game_for_testing('TEST02', '90000000-0000-0000-0000-000000000921')$$, 'TEST02 reset succeeds');
reset role;

select is((select lifecycle from public.games where code = 'TEST02'), 'checkin_open', 'reset returns TEST02 to checkin_open');
select is((select narrative_phase from public.games where code = 'TEST02'), 'lobby', 'reset returns TEST02 to lobby');
select is((select count(*) from public.players p join public.games g on g.id = p.game_id where g.code = 'TEST02'), 0::bigint, 'reset removes TEST02 players');
select is((select count(*) from public.authoritative_game_packages p join public.games g on g.id = p.game_id where g.code = 'TEST02'), 1::bigint, 'reset preserves TEST02 package');
select is((select count(*) from public.game_scenario_truth t join public.games g on g.id = t.game_id where g.code = 'TEST02'), 1::bigint, 'reset preserves TEST02 truth template');
select is((select liar_player_id from public.game_scenario_truth t join public.games g on g.id = t.game_id where g.code = 'TEST02'), null::uuid, 'reset detaches old liar from reusable truth');

insert into public.players(id, game_id, auth_user_id, table_id, seat_number, nickname) values
  ('20000000-0000-0000-0000-000000000921', (select id from public.games where code = 'TEST02'), '00000000-0000-0000-0000-000000000922', (select id from public.game_tables where game_id = (select id from public.games where code = 'TEST02') order by table_number limit 1), 1, 'New 02 One'),
  ('20000000-0000-0000-0000-000000000922', (select id from public.games where code = 'TEST02'), '00000000-0000-0000-0000-000000000923', (select id from public.game_tables where game_id = (select id from public.games where code = 'TEST02') order by table_number limit 1), 2, 'New 02 Two'),
  ('20000000-0000-0000-0000-000000000923', (select id from public.games where code = 'TEST02'), '00000000-0000-0000-0000-000000000924', (select id from public.game_tables where game_id = (select id from public.games where code = 'TEST02') order by table_number offset 1 limit 1), 1, 'New 02 Three'),
  ('20000000-0000-0000-0000-000000000924', (select id from public.games where code = 'TEST02'), '00000000-0000-0000-0000-000000000925', (select id from public.game_tables where game_id = (select id from public.games where code = 'TEST02') order by table_number offset 1 limit 1), 2, 'New 02 Four'),
  ('20000000-0000-0000-0000-000000000925', (select id from public.games where code = 'TEST02'), '00000000-0000-0000-0000-000000000926', (select id from public.game_tables where game_id = (select id from public.games where code = 'TEST02') order by table_number offset 1 limit 1), 3, 'New 02 Five');

insert into public.player_game_profiles(game_id, player_id, participation_level, exposure_level, social_style) values
  ((select id from public.games where code = 'TEST02'), '20000000-0000-0000-0000-000000000921', 'high', 'high', 'expressive'),
  ((select id from public.games where code = 'TEST02'), '20000000-0000-0000-0000-000000000922', 'medium', 'medium', 'balanced'),
  ((select id from public.games where code = 'TEST02'), '20000000-0000-0000-0000-000000000923', 'low', 'low', 'observer'),
  ((select id from public.games where code = 'TEST02'), '20000000-0000-0000-0000-000000000924', 'low', 'low', 'observer'),
  ((select id from public.games where code = 'TEST02'), '20000000-0000-0000-0000-000000000925', 'low', 'low', 'observer');

set local role authenticated;
select lives_ok($$select * from public.transition_game_lifecycle('TEST02', 'checkin_open', 'live', '90000000-0000-0000-0000-000000000922')$$, 'new TEST02 run starts without provisioning');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000921', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000921","role":"authenticated","is_anonymous":false}', true);
select lives_ok($$select * from public.start_role_selection('TEST02', '90000000-0000-0000-0000-000000000923')$$, 'new TEST02 run starts consensual role selection');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000922', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000922","role":"authenticated","is_anonymous":true}', true);
select lives_ok($$select * from public.respond_to_my_role_offer('TEST02', (select offer_id from public.get_my_role_offer('TEST02')), 'ACCEPT', '90000000-0000-0000-0000-000000000924')$$, 'new TEST02 liar accepts');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000923', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000923","role":"authenticated","is_anonymous":true}', true);
select lives_ok($$select * from public.respond_to_my_role_offer('TEST02', (select offer_id from public.get_my_role_offer('TEST02')), 'ACCEPT', '90000000-0000-0000-0000-000000000925')$$, 'new TEST02 accomplice accepts');
reset role;
select is((select count(*) from public.players p join public.games g on g.id = p.game_id where g.code = 'TEST02'), 5::bigint, 'new TEST02 players enter');
select is((select count(*) from public.game_role_assignments r join public.games g on g.id = r.game_id where g.code = 'TEST02'), 5::bigint, 'new TEST02 roles are assigned');
select ok((select liar_player_id is not null from public.game_scenario_truth t join public.games g on g.id = t.game_id where g.code = 'TEST02'), 'truth rebinds to the new run');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000921', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000921","role":"authenticated","is_anonymous":false}', true);
select lives_ok($$select * from public.transition_game_narrative_phase('TEST02', 'lobby', 'role_reveal', '90000000-0000-0000-0000-000000000924')$$, 'new TEST02 run enters role reveal');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000922', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000922","role":"authenticated","is_anonymous":true}', true);
select lives_ok($$select * from public.acknowledge_my_role('TEST02')$$, 'player one acknowledges role');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000923', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000923","role":"authenticated","is_anonymous":true}', true);
select lives_ok($$select * from public.acknowledge_my_role('TEST02')$$, 'player two acknowledges role');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000924', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000924","role":"authenticated","is_anonymous":true}', true);
select lives_ok($$select * from public.acknowledge_my_role('TEST02')$$, 'player three acknowledges role');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000925', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000925","role":"authenticated","is_anonymous":true}', true);
select lives_ok($$select * from public.acknowledge_my_role('TEST02')$$, 'player four acknowledges role');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000926', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000926","role":"authenticated","is_anonymous":true}', true);
select lives_ok($$select * from public.acknowledge_my_role('TEST02')$$, 'player five acknowledges role');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000921', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000921","role":"authenticated","is_anonymous":false}', true);
select lives_ok($$select * from public.transition_game_narrative_phase('TEST02', 'role_reveal', 'briefing', '90000000-0000-0000-0000-000000000925')$$, 'new TEST02 run enters briefing');
select lives_ok($$select * from public.transition_game_narrative_phase('TEST02', 'briefing', 'discovery', '90000000-0000-0000-0000-000000000926')$$, 'new TEST02 run enters discovery');
select lives_ok($$select * from public.release_bbl_scenario_evidence('TEST02', '90000000-0000-0000-0000-000000000927')$$, 'evidence release succeeds after reset and rebind');
select lives_ok($$select * from public.release_bbl_scenario_evidence('TEST02', '90000000-0000-0000-0000-000000000927')$$, 'same release retry remains idempotent');
reset role;
select is((select liar_player_id from public.game_scenario_truth t join public.games g on g.id = t.game_id where g.code = 'TEST02'), (select r.player_id from public.game_role_assignments r join public.games g on g.id = r.game_id where g.code = 'TEST02' and r.role = 'liar'), 'truth liar remains bound to current role');
select ok((select (truth_snapshot->'payload'->'reconstruction'->'who'->>'playerId')::uuid = liar_player_id from public.game_scenario_truth t join public.games g on g.id = t.game_id where g.code = 'TEST02'), 'truth reconstruction points to current liar');
select is((select count(*) from public.player_evidence_deliveries d join public.games g on g.id = d.game_id where g.code = 'TEST02'), 4::bigint, 'each discovery evidence is delivered once to a player');
select is((select package_fingerprint from public.authoritative_game_packages p join public.games g on g.id = p.game_id where g.code = 'TEST02'), (select source_package_fingerprint from public.game_scenario_truth t join public.games g on g.id = t.game_id where g.code = 'TEST02'), 'package authority remains unchanged');
select ok(not exists (select 1 from public.game_scenario_truth t, jsonb_array_elements(t.truth_snapshot->'roleBindings') item where t.game_id = (select id from public.games where code = 'TEST02') and item->>'playerId' in ('045094d8-02af-4153-b032-91a64eda1a63')), 'old run player IDs are not rebound into current truth');
select is((select array_agg(distinct e->'sourceLineage'->>'sourceInformationUnitId' order by e->'sourceLineage'->>'sourceInformationUnitId') from public.player_evidence_deliveries d join public.players p on p.id = d.player_id join public.game_tables t on t.id = p.table_id join public.games g on g.id = p.game_id join public.authoritative_game_packages pkg on pkg.game_id = g.id, jsonb_array_elements(pkg.evidence_catalog->'entries') e where g.code = 'TEST02' and t.table_number = 1 and e->>'semanticEvidenceId' = d.evidence_id), array['s02-a-davide-repair','s02-a-window']::text[], 'table one receives E1 and E3 only');
select is((select array_agg(distinct e->'sourceLineage'->>'sourceInformationUnitId' order by e->'sourceLineage'->>'sourceInformationUnitId') from public.player_evidence_deliveries d join public.players p on p.id = d.player_id join public.game_tables t on t.id = p.table_id join public.games g on g.id = p.game_id join public.authoritative_game_packages pkg on pkg.game_id = g.id, jsonb_array_elements(pkg.evidence_catalog->'entries') e where g.code = 'TEST02' and t.table_number = 2 and e->>'semanticEvidenceId' = d.evidence_id), array['s02-a-davide-repair','s02-a-luca-absence']::text[], 'table two receives E2 and E4 only');
select is((select count(distinct e->'sourceLineage'->>'sourceInformationUnitId') from public.player_evidence_deliveries d join public.games g on g.id = d.game_id join public.authoritative_game_packages pkg on pkg.game_id = g.id, jsonb_array_elements(pkg.evidence_catalog->'entries') e where g.code = 'TEST02' and e->>'semanticEvidenceId' = d.evidence_id and e->'sourceLineage'->>'sourceInformationUnitId' not in ('s02-a-window','s02-a-davide-repair','s02-a-luca-absence')), 0::bigint, 'no later-phase evidence is released');
select is((select count(*) from public.player_evidence_deliveries d join public.games g on g.id = d.game_id where g.code = 'TEST02'), 4::bigint, 'discovery pool has four player-level deliveries');
select is((select count(*) from public.player_evidence_deliveries d join public.players p on p.id = d.player_id join public.game_tables t on t.id = p.table_id join public.games g on g.id = p.game_id join public.authoritative_game_packages pkg on pkg.game_id = g.id, jsonb_array_elements(pkg.evidence_catalog->'entries') e where g.code = 'TEST02' and t.table_number = 1 and e->>'semanticEvidenceId' = d.evidence_id and e->'sourceLineage'->>'sourceInformationUnitId' = 's02-a-window'), 1::bigint, 'E1 is delivered once');
select is((select count(*) from public.player_evidence_deliveries d join public.players p on p.id = d.player_id join public.game_tables t on t.id = p.table_id join public.games g on g.id = p.game_id join public.authoritative_game_packages pkg on pkg.game_id = g.id, jsonb_array_elements(pkg.evidence_catalog->'entries') e where g.code = 'TEST02' and t.table_number = 1 and e->>'semanticEvidenceId' = d.evidence_id and e->'sourceLineage'->>'sourceInformationUnitId' = 's02-a-davide-repair'), 1::bigint, 'E3 is delivered once');
select is((select count(*) from public.player_evidence_deliveries d join public.players p on p.id = d.player_id join public.game_tables t on t.id = p.table_id join public.games g on g.id = p.game_id join public.authoritative_game_packages pkg on pkg.game_id = g.id, jsonb_array_elements(pkg.evidence_catalog->'entries') e where g.code = 'TEST02' and t.table_number = 2 and e->>'semanticEvidenceId' = d.evidence_id and e->'sourceLineage'->>'sourceInformationUnitId' = 's02-a-luca-absence'), 1::bigint, 'E2 is delivered once');
select is((select count(*) from public.player_evidence_deliveries d join public.players p on p.id = d.player_id join public.game_tables t on t.id = p.table_id join public.games g on g.id = p.game_id join public.authoritative_game_packages pkg on pkg.game_id = g.id, jsonb_array_elements(pkg.evidence_catalog->'entries') e where g.code = 'TEST02' and t.table_number = 2 and e->>'semanticEvidenceId' = d.evidence_id and e->'sourceLineage'->>'sourceInformationUnitId' = 's02-a-davide-repair'), 1::bigint, 'E4 is delivered once');
select is((select count(*) from (select distinct d.evidence_id, d.player_id from public.player_evidence_deliveries d join public.players p on p.id = d.player_id join public.game_tables t on t.id = p.table_id join public.games g on g.id = p.game_id where g.code = 'TEST02' and t.table_number = 1) assignments), 2::bigint, 'table one evidence reaches two distinct players');
select is((select count(*) from (select distinct d.evidence_id, d.player_id from public.player_evidence_deliveries d join public.players p on p.id = d.player_id join public.game_tables t on t.id = p.table_id join public.games g on g.id = p.game_id where g.code = 'TEST02' and t.table_number = 2) assignments), 2::bigint, 'table two evidence reaches two distinct players');
select is((select count(*) from public.player_evidence_deliveries d join public.players p on p.id = d.player_id join public.game_tables t on t.id = p.table_id join public.games g on g.id = p.game_id where g.code = 'TEST02' and t.table_number = 2 and p.seat_number = 3), 0::bigint, 'extra table player receives no canonical duplicate');
select is((select count(*) from (select distinct d.evidence_id from public.player_evidence_deliveries d join public.players p on p.id = d.player_id join public.game_tables t on t.id = p.table_id join public.games g on g.id = p.game_id where g.code = 'TEST02' and t.table_number = 1) one join (select distinct d.evidence_id from public.player_evidence_deliveries d join public.players p on p.id = d.player_id join public.game_tables t on t.id = p.table_id join public.games g on g.id = p.game_id where g.code = 'TEST02' and t.table_number = 2) two on two.evidence_id = one.evidence_id), 0::bigint, 'different tables remain complementary');

select * from finish();
rollback;
