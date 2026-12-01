import { execFileSync, spawn } from 'node:child_process';

const dbUrl = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
// This script writes fixtures and disables triggers: refuse any non-local database.
let dbHost = '';
try { dbHost = new URL(dbUrl).hostname; } catch { /* rejected below */ }
if (!['127.0.0.1', 'localhost'].includes(dbHost)) {
  process.stderr.write('run-v052b-concurrency: refusing non-local database target\n');
  process.exit(1);
}
const gameId = 'f5200000-0000-0000-0000-000000000001';
const eventId = 'f5200000-0000-0000-0000-000000000002';
const playerId = 'f5200000-0000-0000-0000-000000000003';
const staffAuthId = 'f5200000-0000-0000-0000-000000000004';
const staffId = 'f5200000-0000-0000-0000-000000000005';
const scenarioId = 'd0000000-0000-0000-0000-000000000015';
const scenarioVersionId = 'e0000000-0000-0000-0000-000000000015';
const packageFingerprint = 'pkg-v052b-concurrency-x';
const truthFingerprint = 'truth-v052b-concurrency-x';
const publicationFingerprint = 'pub-v052b-concurrency-x';
const claims = `{"sub":"${staffAuthId}","role":"authenticated","is_anonymous":false}`;

function psql(sql, options = {}) {
  return execFileSync('psql', [dbUrl, '-X', '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  }).trim();
}

const setup = `
insert into auth.users(id,aud,role,email,is_anonymous) values ('${staffAuthId}','authenticated','authenticated','v052b-concurrency@example.test',false) on conflict (id) do nothing;
insert into public.events(id,name) values ('${eventId}','v052b concurrency') on conflict (id) do nothing;
insert into public.games(id,event_id,code,lifecycle,narrative_phase,scenario_version_id) values ('${gameId}','${eventId}','V052B-CONCURRENCY','draft','lobby','${scenarioVersionId}') on conflict (id) do update set lifecycle='draft',scenario_version_id='${scenarioVersionId}';
insert into public.players(id,game_id,auth_user_id,nickname) values ('${playerId}','${gameId}','${staffAuthId}','Concurrency Liar') on conflict (id) do nothing;
insert into public.staff_members(id,auth_user_id,display_name,active) values ('${staffId}','${staffAuthId}','Concurrency Staff',true) on conflict (id) do update set active=true;
set session_replication_role = replica;
delete from public.game_scenario_truth where game_id='${gameId}';
delete from public.authoritative_game_packages where game_id='${gameId}';
set session_replication_role = origin;
insert into public.authoritative_game_packages(game_id,package_fingerprint,selected_candidate_ref,role_assignment_ref,investigation_pair_ref,fragment_graph_ref,resilient_evidence_plan_ref,table_distribution_ref,release_plan_ref,decisive_dimension,policy_versions,evidence_catalog_fingerprint,evidence_catalog,sequence)
values ('${gameId}','${packageFingerprint}','candidate-x','roles-x','pair-x','graph-x','resilience-x','distribution-x','release-x','timeline', '{}'::jsonb, 'catalog-v052b-concurrency-x', '{"entries":[]}'::jsonb, 1);
`;
psql(setup);

function request(truth = truthFingerprint, publication = publicationFingerprint) {
  const sql = `begin; select set_config('request.jwt.claims','${claims}',true); create temp table _v052b_result as select status from public.publish_personalized_game_truth('${gameId}','${packageFingerprint}','${scenarioVersionId}','${playerId}','timeline','${truth}','${publication}','{"source":"structured"}'::jsonb); commit; select 'RESULT|'||status from _v052b_result;`;
  return new Promise((resolve) => {
    const child = spawn('psql', [dbUrl, '-X', '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('close', (code) => resolve({ code, stdout: stdout.trim(), stderr: stderr.trim() }));
  });
}

const same = await Promise.all([request(), request()]);
const sameRow = psql(`select count(*)||'|'||max(status)||'|'||max(truth_fingerprint)||'|'||max(source_package_fingerprint) from public.game_scenario_truth where game_id='${gameId}'`);
if (same.some((result) => result.code !== 0) || same.some((result) => !result.stdout.includes('RESULT|')) || sameRow !== `1|LOCKED|${truthFingerprint}|${packageFingerprint}`) {
  throw new Error(`same-package race failed: ${JSON.stringify({ same, sameRow })}`);
}

// v0.51 enforces one persisted package per Game, so a second package cannot coexist.
// Exercise the publication boundary with a conflicting concurrent truth payload.
const conflict = await Promise.all([request(truthFingerprint, publicationFingerprint), request('truth-v052b-conflict-y', 'pub-v052b-conflict-y')]);
const conflictRow = psql(`select count(*)||'|'||max(status)||'|'||max(truth_fingerprint)||'|'||max(source_package_fingerprint) from public.game_scenario_truth where game_id='${gameId}'`);
const conflictFailedClosed = conflict.filter((result) => result.code !== 0).some((result) => result.stderr.includes('CONFLICTING_GAME_TRUTH'));
if (!conflictFailedClosed || conflictRow !== `1|LOCKED|${truthFingerprint}|${packageFingerprint}`) {
  throw new Error(`conflicting race failed: ${JSON.stringify({ conflict, conflictRow })}`);
}

const unrelated = psql(`select count(*) from pg_locks where locktype='advisory' and granted`);
psql(`set session_replication_role = replica; delete from public.game_scenario_truth where game_id='${gameId}'; delete from public.authoritative_game_packages where game_id='${gameId}'; delete from public.players where id='${playerId}'; delete from public.staff_members where id='${staffId}'; delete from public.games where id='${gameId}'; delete from public.events where id='${eventId}'; delete from auth.users where id='${staffAuthId}'; set session_replication_role = origin;`);
console.log(JSON.stringify({ samePackage: same, sameRow, conflictingBoundary: conflict, conflictRow, unrelatedAdvisoryLocksAfterCompletion: unrelated }));
