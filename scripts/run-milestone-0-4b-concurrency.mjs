import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const dbUrl = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:55422/postgres'
// This script writes fixtures into the database: refuse any non-local target.
let dbHost = ''
try { dbHost = new URL(dbUrl).hostname } catch { /* rejected below */ }
if (!['127.0.0.1', 'localhost'].includes(dbHost)) {
  process.stderr.write('run-milestone-0-4b-concurrency: refusing non-local database target\n')
  process.exit(1)
}
const roleGame = 'a0000000-0000-0000-0000-00000000b401'
const roleEvent = 'e0000000-0000-0000-0000-00000000b401'
const roleTable1 = 'b0000000-0000-0000-0000-00000000b401'
const roleTable2 = 'b0000000-0000-0000-0000-00000000b402'
const roleStaffAuth = '00000000-0000-0000-0000-00000000b401'
const roleStaff = '40000000-0000-0000-0000-00000000b401'
const rolePlayers = ['b411', 'b412', 'b413', 'b414'].map((suffix) => ({
  player: `20000000-0000-0000-0000-00000000${suffix}`,
  auth: `00000000-0000-0000-0000-00000000${suffix}`,
}))
const voteGame = 'a0000000-0000-0000-0000-00000000b402'
const voteEvent = 'e0000000-0000-0000-0000-00000000b402'
const voteTable = 'b0000000-0000-0000-0000-00000000b403'
const votePlayers = ['b421', 'b422', 'b423'].map((suffix) => ({
  player: `20000000-0000-0000-0000-00000000${suffix}`,
  auth: `00000000-0000-0000-0000-00000000${suffix}`,
}))

function claims(auth, anonymous) {
  return `select set_config('request.jwt.claim.sub','${auth}',true); select set_config('request.jwt.claims','{"sub":"${auth}","role":"authenticated","is_anonymous":${anonymous}}',true);`
}

async function psql(sql) {
  const result = await execFileAsync('psql', [dbUrl, '-X', '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql], { maxBuffer: 2 * 1024 * 1024 })
  return result.stdout.trim()
}

function concurrent(sqls) {
  return Promise.all(sqls.map((sql) => new Promise((resolve) => {
    const child = spawn('psql', [dbUrl, '-X', '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql], { stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => { stdout += chunk })
    child.stderr.on('data', (chunk) => { stderr += chunk })
    child.on('close', (code) => resolve({ code, stdout: stdout.trim(), stderr: stderr.trim() }))
  })))
}

function roleFixtureSql() {
  const players = rolePlayers.map((row, index) => `('${row.player}','${roleGame}','${row.auth}','${index < 2 ? roleTable1 : roleTable2}',${index % 2 + 1},'M04B Role ${index + 1}')`).join(',')
  const profiles = rolePlayers.map((row, index) => `('${roleGame}','${row.player}','${index === 0 ? 'high' : 'medium'}','high','${index === 0 ? 'expressive' : 'balanced'}')`).join(',')
  return `
insert into auth.users(id,aud,role,email,is_anonymous) values ('${roleStaffAuth}','authenticated','authenticated','m04b-role-staff@example.test',false) on conflict do nothing;
${rolePlayers.map((row, index) => `insert into auth.users(id,aud,role,email,is_anonymous) values ('${row.auth}','authenticated','authenticated','m04b-role-${index + 1}@example.test',true) on conflict do nothing;`).join('\n')}
insert into public.staff_members(id,auth_user_id,display_name,active) values ('${roleStaff}','${roleStaffAuth}','M04B Role Staff',true) on conflict do nothing;
insert into public.events(id,name,status) values ('${roleEvent}','M04B role event','scheduled') on conflict do nothing;
insert into public.games(id,event_id,code,lifecycle,narrative_phase,scenario_version_id) values ('${roleGame}','${roleEvent}','M04B-ROLE','live','lobby','e0000000-0000-0000-0000-000000000016') on conflict do nothing;
insert into public.game_tables(id,game_id,table_number,label) values ('${roleTable1}','${roleGame}',1,'M04B Role 1'),('${roleTable2}','${roleGame}',2,'M04B Role 2') on conflict do nothing;
insert into public.players(id,game_id,auth_user_id,table_id,seat_number,nickname) values ${players} on conflict do nothing;
insert into public.player_game_profiles(game_id,player_id,participation_level,exposure_level,social_style) values ${profiles} on conflict do nothing;
`
}

function voteFixtureSql() {
  const players = votePlayers.map((row, index) => `('${row.player}','${voteGame}','${row.auth}','${voteTable}',${index + 1},'M04B Vote ${index + 1}')`).join(',')
  return `
insert into auth.users(id,aud,role,email,is_anonymous) values ${votePlayers.map((row, index) => `('${row.auth}','authenticated','authenticated','m04b-vote-${index + 1}@example.test',true)`).join(',')} on conflict do nothing;
insert into auth.users(id,aud,role,email,is_anonymous) values ('${roleStaffAuth}','authenticated','authenticated','m04b-role-staff@example.test',false) on conflict do nothing;
insert into public.staff_members(id,auth_user_id,display_name,active) values ('${roleStaff}','${roleStaffAuth}','M04B Vote Staff',true) on conflict do nothing;
insert into public.events(id,name,status) values ('${voteEvent}','M04B vote event','scheduled') on conflict do nothing;
insert into public.games(id,event_id,code,lifecycle,narrative_phase,scenario_version_id) values ('${voteGame}','${voteEvent}','M04B-VOTE','live','final_vote','e0000000-0000-0000-0000-000000000016') on conflict do nothing;
insert into public.game_tables(id,game_id,table_number,label) values ('${voteTable}','${voteGame}',1,'M04B Vote') on conflict do nothing;
insert into public.players(id,game_id,auth_user_id,table_id,seat_number,nickname) values ${players} on conflict do nothing;
`
}

async function main() {
  await psql(`${roleFixtureSql()}${voteFixtureSql()}`)
  const result = { role: {}, evidence: {}, vote: {} }
  try {
    await psql(`set role authenticated; ${claims(roleStaffAuth, false)} select * from public.start_role_selection('M04B-ROLE','b0000000-0000-0000-0000-00000000b401'); reset role;`)
    const liarOffer = (await psql(`select o.id||'|'||p.auth_user_id from public.role_selection_offers o join public.players p on p.id=o.player_id where o.game_id='${roleGame}' and o.status='PENDING';`)).split('|')
    const liarRace = await concurrent([
      `begin; set role authenticated; ${claims(liarOffer[1], true)} select pg_sleep(0.2); select * from public.respond_to_my_role_offer('M04B-ROLE','${liarOffer[0]}','ACCEPT','b0000000-0000-0000-0000-00000000b411'); commit;`,
      `begin; set role authenticated; ${claims(liarOffer[1], true)} select pg_sleep(0.2); select * from public.respond_to_my_role_offer('M04B-ROLE','${liarOffer[0]}','ACCEPT','b0000000-0000-0000-0000-00000000b412'); commit;`,
    ])
    const accompliceOffer = (await psql(`select o.id||'|'||p.auth_user_id from public.role_selection_offers o join public.players p on p.id=o.player_id where o.game_id='${roleGame}' and o.status='PENDING';`)).split('|')
    const acceptRejectRace = await concurrent([
      `begin; set role authenticated; ${claims(accompliceOffer[1], true)} select pg_sleep(0.2); select * from public.respond_to_my_role_offer('M04B-ROLE','${accompliceOffer[0]}','ACCEPT','b0000000-0000-0000-0000-00000000b413'); commit;`,
      `begin; set role authenticated; ${claims(accompliceOffer[1], true)} select pg_sleep(0.2); select * from public.respond_to_my_role_offer('M04B-ROLE','${accompliceOffer[0]}','DECLINE','b0000000-0000-0000-0000-00000000b414'); commit;`,
    ])
    const roleState = await psql(`select (select count(*) from public.game_role_assignments where game_id='${roleGame}' and role='liar')||'|'||(select count(*) from public.game_role_assignments where game_id='${roleGame}' and role='accomplice')||'|'||(select count(*) from public.game_role_assignments where game_id='${roleGame}' and role='scapegoat')||'|'||(select count(*) from public.role_selection_sessions where game_id='${roleGame}' and status='COMPLETED')||'|'||(select coalesce(json_agg(json_build_object('role',role,'player_id',player_id))::text,'[]') from public.game_role_assignments where game_id='${roleGame}');`)
    const scapegoatRead = await psql(`set role authenticated; ${claims(rolePlayers[3].auth, true)} select coalesce((select offer_id::text from public.get_my_role_offer('M04B-ROLE') limit 1),'NONE');`)
    await psql(`delete from public.role_selection_offers where game_id='${roleGame}'; delete from public.role_selection_staff_commands where game_id='${roleGame}'; delete from public.role_selection_sessions where game_id='${roleGame}'; delete from public.game_role_assignments where game_id='${roleGame}'; update public.games set lifecycle='live',narrative_phase='lobby' where id='${roleGame}';`)
    await psql(`set role authenticated; ${claims(roleStaffAuth, false)} select * from public.start_role_selection('M04B-ROLE','b0000000-0000-0000-0000-00000000b415'); reset role;`)
    const expiryOffer = (await psql(`select o.id||'|'||p.auth_user_id from public.role_selection_offers o join public.players p on p.id=o.player_id where o.game_id='${roleGame}' and o.status='PENDING';`)).split('|')
    await psql(`update public.role_selection_offers set offered_at=clock_timestamp()-interval '31 seconds',expires_at=clock_timestamp()-interval '1 second' where id='${expiryOffer[0]}';`)
    const expiryRace = await concurrent([
      `begin; set role authenticated; ${claims(expiryOffer[1], true)} select * from public.respond_to_my_role_offer('M04B-ROLE','${expiryOffer[0]}','ACCEPT','b0000000-0000-0000-0000-00000000b416'); commit;`,
      `begin; set role authenticated; ${claims(expiryOffer[1], true)} select * from public.respond_to_my_role_offer('M04B-ROLE','${expiryOffer[0]}','ACCEPT','b0000000-0000-0000-0000-00000000b417'); commit;`,
    ])
    result.role = { liarRace, acceptRejectRace, roleState, scapegoatRead, expiryRace, pass: roleState.startsWith('1|1|1|1|') && scapegoatRead.includes('NONE') }

    await psql(`update public.games set lifecycle='live',narrative_phase='discovery' where code='TEST02'; delete from public.bbl_scenario_evidence_release_commands where game_id=(select id from public.games where code='TEST02'); delete from public.player_evidence_deliveries where game_id=(select id from public.games where code='TEST02');`)
    const evidenceRace = await concurrent([
      `begin; set role authenticated; ${claims('00000000-0000-0000-0000-000000008390', false)} select pg_sleep(0.2); select * from public.release_bbl_scenario_evidence('TEST02','b0000000-0000-0000-0000-00000000b421'); commit;`,
      `begin; set role authenticated; ${claims('00000000-0000-0000-0000-000000008390', false)} select pg_sleep(0.2); select * from public.release_bbl_scenario_evidence('TEST02','b0000000-0000-0000-0000-00000000b422'); commit;`,
    ])
    const evidenceDiscovery = await psql(`select count(*)||'|'||count(distinct evidence_id)||'|'||count(distinct player_id)||'|'||count(*)-count(distinct game_id||':'||player_id||':'||evidence_id) from public.player_evidence_deliveries where game_id=(select id from public.games where code='TEST02');`)
    await psql(`update public.games set narrative_phase='pressure' where code='TEST02';`)
    const evidencePressure = await concurrent([
      `begin; set role authenticated; ${claims('00000000-0000-0000-0000-000000008390', false)} select * from public.release_bbl_scenario_evidence('TEST02','b0000000-0000-0000-0000-00000000b423'); commit;`,
      `begin; set role authenticated; ${claims('00000000-0000-0000-0000-000000008390', false)} select * from public.release_bbl_scenario_evidence('TEST02','b0000000-0000-0000-0000-00000000b424'); commit;`,
    ])
    const evidenceSequences = await psql(`select count(*)||'|'||count(distinct player_id||':'||delivered_sequence)||'|'||count(*)-count(distinct game_id||':'||player_id||':'||evidence_id) from public.player_evidence_deliveries where game_id=(select id from public.games where code='TEST02');`)
    const sameDelivery = await concurrent([
      `begin; set local role authenticated; ${claims('00000000-0000-0000-0000-000000008390', false)} select * from public.save_player_evidence_delivery('a0000000-0000-0000-0000-000000000051','20000000-0000-0000-0000-000000008391','m04b-same','fp-a'); commit;`,
      `begin; set local role authenticated; ${claims('00000000-0000-0000-0000-000000008390', false)} select * from public.save_player_evidence_delivery('a0000000-0000-0000-0000-000000000051','20000000-0000-0000-0000-000000008391','m04b-same','fp-a'); commit;`,
    ])
    const differentDelivery = await concurrent([
      `begin; set local role authenticated; ${claims('00000000-0000-0000-0000-000000008390', false)} select * from public.save_player_evidence_delivery('a0000000-0000-0000-0000-000000000051','20000000-0000-0000-0000-000000008391','m04b-different-a','fp-a'); commit;`,
      `begin; set local role authenticated; ${claims('00000000-0000-0000-0000-000000008390', false)} select * from public.save_player_evidence_delivery('a0000000-0000-0000-0000-000000000051','20000000-0000-0000-0000-000000008391','m04b-different-b','fp-b'); commit;`,
    ])
    const [discoveryTotal,,, discoveryDuplicates] = evidenceDiscovery.split('|')
    const [sequenceTotal,, sequenceDuplicates] = evidenceSequences.split('|')
    result.evidence = { evidenceRace, evidenceDiscovery, evidencePressure, evidenceSequences, sameDelivery, differentDelivery, pass: Number(discoveryTotal) > 0 && discoveryDuplicates === '0' && Number(sequenceTotal) > 0 && sequenceDuplicates === '0' }

    const voteRace = await concurrent([
      `begin; set role authenticated; ${claims(votePlayers[0].auth, true)} select pg_sleep(0.2); select * from public.submit_final_vote('M04B-VOTE','${votePlayers[1].player}','HIGH'); commit;`,
      `begin; set role authenticated; ${claims(votePlayers[0].auth, true)} select pg_sleep(0.2); select * from public.submit_final_vote('M04B-VOTE','${votePlayers[2].player}','LOW'); commit;`,
    ])
    const voteState = await psql(`select count(*)||'|'||count(distinct voter_player_id)||'|'||count(target_player_id) from public.game_final_votes where session_id='${voteGame}';`)
    const retry = await psql(`begin; set local role authenticated; ${claims(votePlayers[0].auth, true)} select * from public.submit_final_vote('M04B-VOTE','${votePlayers[1].player}','HIGH'); select * from public.submit_final_vote('M04B-VOTE','${votePlayers[1].player}','HIGH'); commit;`)
    await psql(`insert into public.game_final_votes(session_id,voter_player_id,target_player_id,confidence) values ('${voteGame}','${votePlayers[1].player}','${votePlayers[0].player}','HIGH'),('${voteGame}','${votePlayers[2].player}','${votePlayers[0].player}','HIGH') on conflict do nothing; update public.games set final_vote_locked_at=clock_timestamp() where id='${voteGame}';`)
    const lockedRace = await concurrent([
      `begin; set role authenticated; ${claims(votePlayers[0].auth, true)} select * from public.submit_final_vote('M04B-VOTE','${votePlayers[1].player}','HIGH'); commit;`,
      `begin; set role authenticated; ${claims(votePlayers[0].auth, true)} select * from public.submit_final_vote('M04B-VOTE','${votePlayers[2].player}','HIGH'); commit;`,
    ])
    const finalVoteState = await psql(`select count(*)||'|'||(select final_vote_locked_at is not null from public.games where id='${voteGame}') from public.game_final_votes where session_id='${voteGame}' and voter_player_id='${votePlayers[0].player}';`)
    result.vote = { voteRace, voteState, retry, lockedRace, finalVoteState, pass: voteState === '1|1|1' && finalVoteState === '1|true' && lockedRace.every((row) => row.code !== 0 && row.stderr.includes('FINAL_VOTE_LOCKED')) }
  } finally {
    await psql(`delete from public.bbl_scenario_evidence_release_commands where game_id=(select id from public.games where code='TEST02'); delete from public.player_evidence_deliveries where game_id=(select id from public.games where code='TEST02'); update public.games set lifecycle='checkin_open',narrative_phase='lobby',final_vote_locked_at=null where code='TEST02'; delete from public.player_game_profiles where game_id in ('${roleGame}','${voteGame}'); delete from public.game_final_votes where session_id='${voteGame}'; delete from public.role_selection_offers where game_id='${roleGame}'; delete from public.role_selection_staff_commands where game_id='${roleGame}'; delete from public.role_selection_sessions where game_id='${roleGame}'; delete from public.game_role_assignments where game_id='${roleGame}'; delete from public.players where game_id in ('${roleGame}','${voteGame}'); delete from public.game_tables where game_id in ('${roleGame}','${voteGame}'); delete from public.games where id in ('${roleGame}','${voteGame}'); delete from public.events where id in ('${roleEvent}','${voteEvent}'); delete from public.staff_members where id='${roleStaff}'; delete from auth.users where id::text in ('${roleStaffAuth}',${rolePlayers.map((row) => `'${row.auth}'`).join(',')},${votePlayers.map((row) => `'${row.auth}'`).join(',')});`)
  }
  console.log(JSON.stringify(result))
}

main().catch((error) => { console.error(error.message); process.exit(1) })
