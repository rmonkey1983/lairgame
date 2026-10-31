-- Transaction-only test fixture; requires a TEST01 Player. Never bypasses readiness.
insert into public.game_scenario_truth (
  game_id, schema_version, source_type, source_scenario_version_id, liar_player_id,
  source_package_fingerprint, controlled_lie_ref, investigation_pair_ref, fragment_graph_ref,
  resilient_evidence_plan_ref, table_distribution_ref, release_plan_ref, decisive_dimension,
  truth_fingerprint, status, truth_snapshot
) values (
  'a0000000-0000-0000-0000-000000000050', 'game-scenario-truth-v1', 'PERSONALIZED_PACKAGE',
  'e0000000-0000-0000-0000-000000000015', (select id from public.players where game_id = 'a0000000-0000-0000-0000-000000000050' order by id limit 1),
  'gate-package', 'gate-lie', 'gate-pair', 'gate-graph', 'gate-plan', 'gate-tables', 'gate-release',
  'destination', 'gate-truth', 'DRAFT',
  '{"gameId":"a0000000-0000-0000-0000-000000000050","schemaVersion":"game-scenario-truth-v1","sourceType":"PERSONALIZED_PACKAGE","status":"LOCKED","truthFingerprint":"gate-truth","packageFingerprint":"gate-package","controlledLieRef":"gate-lie","decisiveDimension":"destination","investigationPairRef":"gate-pair","fragmentGraphRef":"gate-graph","resilientEvidencePlanRef":"gate-plan","tableDistributionRef":"gate-tables","releasePlanRef":"gate-release","controlledLie":{},"facts":[],"lies":[]}'::jsonb
);
insert into public.authoritative_game_packages (
  game_id, package_fingerprint, selected_candidate_ref, role_assignment_ref, investigation_pair_ref,
  fragment_graph_ref, resilient_evidence_plan_ref, table_distribution_ref, release_plan_ref,
  decisive_dimension, policy_versions, evidence_catalog_fingerprint, evidence_catalog, sequence
) values (
  'a0000000-0000-0000-0000-000000000050', 'gate-package', 'gate-lie', 'gate-roles', 'gate-pair',
  'gate-graph', 'gate-plan', 'gate-tables', 'gate-release', 'destination', '{}', 'gate-catalog',
  '{"gameId":"a0000000-0000-0000-0000-000000000050","catalogFingerprint":"gate-catalog","contentVersion":"v1","fragmentGraphFingerprint":"gate-graph","entries":[{"evidenceId":"gate-evidence","text":"A neutral local observation.","sourceFingerprint":"gate-source","contentFingerprint":"gate-content"}]}'::jsonb, 1
);
update public.game_scenario_truth
   set status = 'LOCKED', locked_at = now()
 where game_id = 'a0000000-0000-0000-0000-000000000050';
