import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { RegiaShell } from "../../components/common/ExperienceShell";
import {
  getAllowedLifecycleTransitions,
  getAllowedNarrativePhaseTransitions,
} from "../../domain/game/game.state-machine";
import type {
  GameLifecycle,
  NarrativePhase,
} from "../../domain/game/game.types";
import {
  isStaleLifecycleError,
  transitionGameLifecycle,
} from "../../domain/session/staff.game.command";
import {
  isStaleNarrativePhaseError,
  transitionGameNarrativePhase,
} from "../../domain/session/staff.game.phase.command";
import { advanceRoleSelection, getRoleSelectionStatus, startRoleSelection, type RoleSelectionStatus } from "../../domain/session/staff.game.role-selection";
import { resetGameForTesting } from "../../domain/session/staff.game.reset.command";
import { completeGameAndReset } from "../../domain/session/staff.game.complete.command";
import { getStaffGameAuthorityStatus } from "../../domain/session/staff.game.authority";
import {
  getStaffGameOverview,
  getStaffGameRoster,
  getStaffGameClues,
  getStaffGameComparisons,
  getStaffGamePressureRoutes,
  getStaffFinalVoteProgress,
  getStaffFinalScoringProgress,
  getStaffTableScoringResults,
  getLiarUnveil,
  unveilLiar,
  publishStaffTableScoring,
  getStaffTableTheories,
  getStaffPlayerFeedback,
  getStaffGameRoles,
  getStaffPlayerProfiles,
  type StaffGameOverview,
  type StaffGameRosterPlayer,
  type StaffGameRole,
  type StaffGameClue,
  type StaffGameComparison,
  type StaffGamePressureRoute,
  type StaffFinalVoteProgress,
  type StaffFinalScoringProgress,
  type StaffTableScoringResult,
  type StaffTableTheory,
  type StaffPlayerFeedback,
} from "../../domain/session/staff.game.read";
import { prepareGameScenario } from "../../domain/session/staff.game.scenario";
import { subscribeToStaffGameState } from "../../domain/session/staff.game.realtime";
import { BrainRegiaPanel } from "../../components/admin/BrainRegiaPanel";
import { createBrainPersistence } from "../../infrastructure/brain/brain.persistence";
import { buildStaffBrainContext } from "../../infrastructure/brain/staff.brain.context";
import { useLiveBrain } from "../../infrastructure/brain/useLiveBrain";
import { loadStaffBrainPlayerSignals } from "../../infrastructure/brain/brain.player-signals.persistence";
import { createConfiguredProductionBrainAIProvider } from "../../infrastructure/brain/brain.ai.provider";
import { staffSupabaseClient } from "../../lib/supabase/staff-client";
import { getStaffMissionOutcomes, setStaffMissionOutcome, type MissionOutcome, type StaffGameMission } from "../../domain/session/staff.game.missions";
import { listPlayerExclusions, setPlayerExclusion } from "../../domain/session/staff.player-recovery";
import { BblScenarioRuntimePersistenceError, releaseBblScenarioEvidence } from "../../infrastructure/brain/bbl-scenario-runtime.persistence";
import { RegiaDashboardGrid } from "../../components/admin/RegiaDashboardGrid";
import { PlayerRecoveryPanel } from "../../components/admin/PlayerRecoveryPanel";
import { StageAudioControl } from "../../components/admin/StageAudioControl";
import { attemptsLabel, evidenceReleasedNotice } from "../../components/admin/regia-copy";
import { coalesceWakeups } from "../../lib/realtime/coalesce";

const lifecycleLabels: Record<GameLifecycle, string> = {
  draft: "Bozza",
  ready: "Rendi pronta",
  checkin_open: "Apri check-in",
  live: "Avvia partita",
  paused: "Metti in pausa",
  completed: "Completa partita",
  aborted: "Interrompi partita",
};
const narrativePhaseLabels: Record<NarrativePhase, string> = {
  lobby: "Lobby",
  role_reveal: "Scoperta ruoli",
  briefing: "Briefing",
  discovery: "Scoperta",
  comparison: "Confronto",
  pressure: "Pressione",
  deliberation: "Deliberazione",
  final_vote: "Voto finale",
  reveal: "Rivelazione",
};
const narrativePhaseActionLabels: Record<NarrativePhase, string> = {
  lobby: "Vai a scoperta ruoli",
  role_reveal: "Vai al briefing",
  briefing: "Vai a scoperta",
  discovery: "Vai al confronto",
  comparison: "Vai alla pressione",
  pressure: "Vai alla deliberazione",
  deliberation: "Vai al voto finale",
  final_vote: "Vai alla rivelazione",
  reveal: "",
};
const roleLabels: Record<StaffGameRole["role"], string> = {
  liar: "Bugiardo",
  accomplice: "Complice",
  scapegoat: "Capro espiatorio",
  investigator: "Investigatore",
};
const seatsPerTable = 6;
function lifecycleActionLabel(from: GameLifecycle, target: GameLifecycle) {
  return target === "live" && from === "paused"
    ? "Riprendi partita"
    : lifecycleLabels[target];
}

export default function AdminGamePage() {
  const { gameCode } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const routePage = pathname.split('/').filter(Boolean).at(-1) === gameCode ? 'dashboard' : (pathname.split('/').filter(Boolean).at(-1) ?? 'dashboard');
  const pageAliases: Record<string, string> = { 'liar-brain': 'brain', experience: 'dashboard', events: 'dashboard', roles: 'players' };
  const page = pageAliases[routePage] ?? routePage;
  const pageMeta: Record<string, { title: string; subtitle: string }> = {
    dashboard: { title: 'Conduzione', subtitle: 'Un passo alla volta' },
    tables: { title: 'Tavoli', subtitle: 'Chi è seduto e di chi sospetta' },
    players: { title: 'Giocatori', subtitle: 'Presenze, ruoli e recuperi' },
    brain: { title: 'Liar Brain', subtitle: 'Segnali e proposte durante il gioco' },
    advanced: { title: 'Dopo serata', subtitle: 'Missioni e opinioni dei giocatori' },
    danger: { title: 'Zona critica', subtitle: 'Chiudi, interrompi o azzera la serata' },
  };
  const [overview, setOverview] = useState<StaffGameOverview | null>(null);
  const [roster, setRoster] = useState<StaffGameRosterPlayer[] | null>(null);
  const [roles, setRoles] = useState<StaffGameRole[] | null>(null);
  const [clues, setClues] = useState<StaffGameClue[] | null>(null);
  const [comparisons, setComparisons] = useState<StaffGameComparison[] | null>(null);
  const [pressureRoutes, setPressureRoutes] = useState<StaffGamePressureRoute[] | null>(null);
  const [finalVoteProgress, setFinalVoteProgress] = useState<StaffFinalVoteProgress | null>(null);
  const [finalScoringProgress, setFinalScoringProgress] = useState<StaffFinalScoringProgress | null>(null);
  const [tableScoringResults, setTableScoringResults] = useState<StaffTableScoringResult[] | null>(null);
  const [liarUnveiledAt, setLiarUnveiledAt] = useState<string | null>(null);
  const [unveilPending, setUnveilPending] = useState(false);
  const [scoringPublishPending, setScoringPublishPending] = useState(false);
  const [tableTheories, setTableTheories] = useState<StaffTableTheory[] | null>(null);
  const [playerFeedback, setPlayerFeedback] = useState<StaffPlayerFeedback[] | null>(null);
  const [missions, setMissions] = useState<StaffGameMission[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [commandPending, setCommandPending] = useState(false);
  const [phaseCommandPending, setPhaseCommandPending] = useState(false);
  const [roleCommandPending, setRoleCommandPending] = useState(false);
  const [roleSelection, setRoleSelection] = useState<RoleSelectionStatus | null>(null);
  const [scenarioPending, setScenarioPending] = useState(false);
  const [resetPending, setResetPending] = useState(false);
  const [resetConfirmationOpen, setResetConfirmationOpen] = useState(false);
  const [evidenceReleasePending, setEvidenceReleasePending] = useState(false);
  const [authorityReady, setAuthorityReady] = useState<boolean | null>(null);
  const [excludedPlayerIds, setExcludedPlayerIds] = useState<string[]>([]);
  const [exclusionPending, setExclusionPending] = useState<string | null>(null);
  const overviewPhaseRef = useRef<NarrativePhase | null>(null);
  const loadOverview = useCallback(async () => {
    if (!gameCode) return null;
    const r = await getStaffGameOverview(gameCode);
    if (r.ok) {
      setOverview(r.value);
      overviewPhaseRef.current = r.value.narrative_phase as NarrativePhase;
      setError(null);
    } else setError(r.error.userMessage);
    return r;
  }, [gameCode]);
  const loadAuthorityStatus = useCallback(async () => {
    if (!gameCode) return null;
    const r = await getStaffGameAuthorityStatus(gameCode);
    if (r.ok) setAuthorityReady(r.value.ready);
    else setAuthorityReady(null);
    return r;
  }, [gameCode]);
  const loadRoster = useCallback(async () => {
    if (!gameCode) return null;
    const r = await getStaffGameRoster(gameCode);
    if (r.ok) setRoster(r.value);
    else setError(r.error.userMessage);
    return r;
  }, [gameCode]);
  const loadRoles = useCallback(async () => {
    if (!gameCode) return null;
    const r = await getStaffGameRoles(gameCode);
    if (r.ok) setRoles(r.value);
    else setError(r.error.userMessage);
    return r;
  }, [gameCode]);
  const loadRoleSelection = useCallback(async () => {
    if (!gameCode) return null;
    const result = await getRoleSelectionStatus(gameCode);
    if (result.ok) setRoleSelection(result.value);
    return result;
  }, [gameCode]);
  const loadExclusions = useCallback(async () => {
    if (!gameCode) return null;
    const result = await listPlayerExclusions(gameCode);
    if (result.ok) setExcludedPlayerIds(result.value);
    return result;
  }, [gameCode]);
  const loadClues = useCallback(async () => {
    if (!gameCode) return null;
    const r = await getStaffGameClues(gameCode);
    if (r.ok) setClues(r.value);
    else setError(r.error.userMessage);
    return r;
  }, [gameCode]);
  const loadComparisons = useCallback(async () => {
    if (!gameCode) return null;
    const r = await getStaffGameComparisons(gameCode);
    if (r.ok) setComparisons(r.value);
    else setError(r.error.userMessage);
    return r;
  }, [gameCode]);
  const loadPressureRoutes = useCallback(async () => {
    if (!gameCode) return null;
    const r = await getStaffGamePressureRoutes(gameCode);
    if (r.ok) setPressureRoutes(r.value);
    else setError(r.error.userMessage);
    return r;
  }, [gameCode]);
  const loadFinalVoteProgress = useCallback(async () => {
    if (!gameCode) return null;
    const r = await getStaffFinalVoteProgress(gameCode);
    if (r.ok) setFinalVoteProgress(r.value);
    else setError(r.error.userMessage);
    return r;
  }, [gameCode]);
  const loadFinalScoringProgress = useCallback(async () => {
    if (!gameCode) return null;
    const r = await getStaffFinalScoringProgress(gameCode);
    if (r.ok) setFinalScoringProgress(r.value);
    else setError(r.error.userMessage);
    return r;
  }, [gameCode]);
  const loadTableScoringResults = useCallback(async () => {
    if (!gameCode) return null;
    const r = await getStaffTableScoringResults(gameCode);
    if (r.ok) setTableScoringResults(r.value);
    else if (overviewPhaseRef.current === 'reveal') setError(r.error.userMessage);
    return r;
  }, [gameCode]);
  const loadLiarUnveil = useCallback(async () => {
    if (!gameCode || overviewPhaseRef.current !== 'reveal') { setLiarUnveiledAt(null); return null; }
    const r = await getLiarUnveil(gameCode);
    if (r.ok) setLiarUnveiledAt(r.value.unveiledAt);
    return r;
  }, [gameCode]);
  async function handleUnveilLiar() {
    if (!gameCode || unveilPending) return;
    setUnveilPending(true); setError(null);
    const r = await unveilLiar(gameCode);
    if (r.ok) { setLiarUnveiledAt(r.value.unveiledAt); setNotice('Via dato: i telefoni possono svelare il Bugiardo.'); }
    else setError(r.error.userMessage);
    setUnveilPending(false);
  }
  async function handlePublishScoring() {
    if (!gameCode || scoringPublishPending) return;
    setScoringPublishPending(true); setError(null);
    const r = await publishStaffTableScoring(gameCode);
    if (r.ok) { setTableScoringResults(r.value); setNotice('Classifica pubblicata.'); }
    else setError(r.error.userMessage);
    setScoringPublishPending(false);
  }
  const loadMissions = useCallback(async () => {
    if (!gameCode) return null;
    const r = await getStaffMissionOutcomes(gameCode);
    if (r.ok) setMissions(r.value);
    else setError(r.error.userMessage);
    return r;
  }, [gameCode]);
  const loadTableTheories = useCallback(async () => {
    if (!gameCode) return null;
    const r = await getStaffTableTheories(gameCode);
    if (r.ok) setTableTheories(r.value);
    else setError(r.error.userMessage);
    return r;
  }, [gameCode]);
  const loadPlayerFeedback = useCallback(async () => {
    if (!gameCode) return null;
    const r = await getStaffPlayerFeedback(gameCode);
    if (r.ok) setPlayerFeedback(r.value);
    else setError(r.error.userMessage);
    return r;
  }, [gameCode]);
  useEffect(() => {
    if (!gameCode) return;
    let active = true;
    let unsubscribe: () => void = () => undefined;
    void getStaffGameOverview(gameCode).then((r) => {
      if (!active) return;
      if (!r.ok) {
        setError(r.error.userMessage);
        return;
      }
      setOverview(r.value);
      overviewPhaseRef.current = r.value.narrative_phase as NarrativePhase;
      void loadAuthorityStatus();
      setError(null);
      void Promise.all([loadRoster(), loadRoles(), loadRoleSelection(), loadExclusions(), loadClues(), loadComparisons(), loadPressureRoutes(), loadMissions(), loadFinalVoteProgress(), loadFinalScoringProgress(), loadTableScoringResults(), loadTableTheories(), loadPlayerFeedback(), loadLiarUnveil()]);
      // A burst of broadcasts (votes, theories, joins) becomes one reload of the Control Room.
      const wake = coalesceWakeups(() => {
        void Promise.all([loadOverview(), loadAuthorityStatus(), loadRoster(), loadRoles(), loadRoleSelection(), loadExclusions(), loadClues(), loadComparisons(), loadPressureRoutes(), loadMissions(), loadFinalVoteProgress(), loadFinalScoringProgress(), loadTableScoringResults(), loadTableTheories(), loadPlayerFeedback(), loadLiarUnveil()]);
      }, 750);
      const stop = subscribeToStaffGameState(r.value.id, wake);
      unsubscribe = () => { wake.cancel(); stop(); };
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [gameCode, loadOverview, loadAuthorityStatus, loadRoster, loadRoles, loadRoleSelection, loadExclusions, loadClues, loadComparisons, loadPressureRoutes, loadMissions, loadFinalVoteProgress, loadFinalScoringProgress, loadTableScoringResults, loadTableTheories, loadPlayerFeedback, loadLiarUnveil]);
  useEffect(() => {
    if (!gameCode || !roleSelection || !['SELECTING_LIAR', 'SELECTING_ACCOMPLICE'].includes(roleSelection.status)) return;
    const poll = window.setInterval(() => { void advanceRoleSelection(gameCode, crypto.randomUUID()).then(() => Promise.all([loadRoleSelection(), loadRoles()])); }, 2000);
    return () => window.clearInterval(poll);
  }, [gameCode, loadRoleSelection, loadRoles, roleSelection]);
  async function handleTransition(target: GameLifecycle) {
    if (!overview || !gameCode || commandPending) return;
    if (target === "completed" && !window.confirm("Vuoi chiudere questa serata?\n\nI dati finali verranno salvati e il game sarà preparato per una nuova serata.\n\nI partecipanti attuali verranno rimossi.")) return;
    if (target === "aborted" && !window.confirm(`Confermi: ${lifecycleLabels[target]}?`))
      return;
    setCommandPending(true);
    setError(null);
    if (target === "completed") {
      const completion = await completeGameAndReset(gameCode, crypto.randomUUID());
      if (!completion.ok) {
        setError(completion.error.userMessage);
        setCommandPending(false);
        return;
      }
      await Promise.all([loadOverview(), loadRoster(), loadRoles(), loadClues(), loadComparisons(), loadPressureRoutes(), loadFinalVoteProgress(), loadFinalScoringProgress(), loadTableScoringResults(), loadRoleSelection(), loadExclusions(), loadTableTheories(), loadPlayerFeedback(), loadMissions()]);
      await loadAuthorityStatus();
      setNotice(`Partita completata. Il game è pronto per una nuova serata.${completion.value.avatars_cleaned === false ? ' Alcune foto non sono state eliminate.' : ''}`);
      setCommandPending(false);
      return;
    }
    const r = await transitionGameLifecycle({
      gameCode,
      expectedLifecycle: overview.lifecycle as GameLifecycle,
      targetLifecycle: target,
      commandId: crypto.randomUUID(),
    });
    if (!r.ok) {
      if (isStaleLifecycleError(r.error)) {
        const fresh = await loadOverview();
        if (fresh?.ok) setNotice(r.error.userMessage);
      } else setError(r.error.userMessage);
      setCommandPending(false);
      return;
    }
    await Promise.all([loadOverview(), loadFinalVoteProgress(), loadFinalScoringProgress()]);
    await loadAuthorityStatus();
    setNotice("Stato partita aggiornato.");
    setCommandPending(false);
  }
  async function handlePhase(target: NarrativePhase) {
    if (!overview || !gameCode || phaseCommandPending) return;
    setPhaseCommandPending(true);
    setError(null);
    const r = await transitionGameNarrativePhase({
      gameCode,
      expectedPhase: overview.narrative_phase as NarrativePhase,
      targetPhase: target,
      commandId: crypto.randomUUID(),
    });
    if (!r.ok) {
      if (isStaleNarrativePhaseError(r.error)) {
        const fresh = await loadOverview();
        if (fresh?.ok) setNotice(r.error.userMessage);
      } else setError(r.error.userMessage);
      setPhaseCommandPending(false);
      return;
    }
    await Promise.all([loadOverview(), loadFinalVoteProgress(), loadFinalScoringProgress()]);
    setNotice("Fase narrativa aggiornata.");
    setPhaseCommandPending(false);
  }
  async function handleAssignRoles() {
    if (!gameCode || roleCommandPending) return;
    setRoleCommandPending(true);
    setError(null);
    const r = await startRoleSelection(gameCode, crypto.randomUUID());
    await Promise.all([loadOverview(), loadRoles(), loadRoleSelection()]);
    if (r.ok) setNotice("Selezione consensuale avviata.");
    else setError(r.error.userMessage);
    setRoleCommandPending(false);
  }
  async function handlePrepareScenario() {
    if (!overview || !roster || scenarioPending) return;
    setScenarioPending(true);
    setError(null);
    const r = await prepareGameScenario(overview, roster);
    await loadAuthorityStatus();
    if (r.ok) setNotice("Scenario pronto. Puoi avviare la partita.");
    else setError(r.error.userMessage);
    setScenarioPending(false);
  }
  async function handleResetGame() {
    if (!gameCode || resetPending || !overview?.reset_enabled) return;
    setResetConfirmationOpen(false);
    setResetPending(true);
    setError(null);
    const r = await resetGameForTesting(gameCode);
    if (r.ok) {
      await Promise.all([loadOverview(), loadRoster(), loadRoles(), loadClues(), loadComparisons(), loadPressureRoutes(), loadFinalVoteProgress(), loadFinalScoringProgress(), loadTableScoringResults(), loadRoleSelection(), loadExclusions(), loadTableTheories(), loadPlayerFeedback(), loadMissions()]);
      await loadAuthorityStatus();
      setNotice(`Partita resettata. Il game è pronto per una nuova serata.${r.value.avatars_cleaned === false ? ' Alcune foto non sono state eliminate.' : ''}`);
      navigate(`/admin/games/${gameCode}`);
    } else setError(r.error.userMessage);
    setResetPending(false);
  }
  async function handleReleaseBblEvidence() {
    if (!gameCode || evidenceReleasePending || overview?.lifecycle !== 'live' || !['discovery', 'comparison', 'pressure', 'deliberation'].includes(overview.narrative_phase)) return;
    setEvidenceReleasePending(true);
    setError(null);
    try {
      const release = await releaseBblScenarioEvidence(gameCode);
      await Promise.all([loadOverview(), loadRoster(), loadClues()]);
      setNotice(evidenceReleasedNotice(release.deliveredCount, overview?.player_count));
    } catch (cause) {
      setError(cause instanceof BblScenarioRuntimePersistenceError && cause.code === 'RELEASE_FAILED' ? 'Impossibile rilasciare i frammenti in questa fase.' : 'Impossibile rilasciare i frammenti.');
    } finally {
      setEvidenceReleasePending(false);
    }
  }
  async function handleExclusion(playerId: string, excluded: boolean) {
    if (!gameCode || exclusionPending) return;
    if (excluded && !window.confirm("Il Player è assente? La serata potrà proseguire senza le sue conferme e i suoi voti.")) return;
    setExclusionPending(playerId);
    setError(null);
    const r = await setPlayerExclusion(gameCode, playerId, excluded);
    if (!r.ok) setError(r.error.userMessage);
    await Promise.all([loadExclusions(), loadFinalVoteProgress(), loadFinalScoringProgress()]);
    setExclusionPending(null);
  }
  async function handleMissionOutcome(missionId: string, outcome: MissionOutcome) {
    if (!gameCode) return;
    setError(null);
    const r = await setStaffMissionOutcome(gameCode, missionId, outcome);
    if (r.ok) { await loadMissions(); setNotice("Esito missione registrato."); }
    else setError(r.error.userMessage);
  }
  const allowed = overview
    ? getAllowedLifecycleTransitions(overview.lifecycle as GameLifecycle).filter((target) => target !== "completed" || overview.narrative_phase === "reveal")
    : [];
  const narrativeAllowed = overview
    ? getAllowedNarrativePhaseTransitions(
        overview.narrative_phase as NarrativePhase,
      )
    : [];
  const nextPhase = narrativeAllowed[0];
  const rolesAssigned = Boolean(
    overview &&
    (overview.player_count === 0 ||
      (roles &&
        roster &&
        overview.player_count >= 3 &&
        roles.length === overview.player_count &&
        roles.length === roster.length)),
  );
  const acknowledgedCount = roles?.filter((role) => role.role_acknowledged).length ?? 0;
  const acknowledgementsComplete = Boolean(rolesAssigned && roles && roles.every((role) => role.role_acknowledged || excludedPlayerIds.includes(role.player_id)));
  const canAssign =
    overview?.lifecycle === "live" &&
    overview.narrative_phase === "lobby" &&
    !rolesAssigned && (!roleSelection || roleSelection.status === 'BLOCKED' || roleSelection.status === 'CANCELLED');
  const staffClient = staffSupabaseClient;
  const brainPersistence = useMemo(() => staffClient ? createBrainPersistence(staffClient) : null, [staffClient]);
  const brainConfig = useMemo(() => overview && roster && brainPersistence && staffClient ? {
    client: staffClient,
    persistence: brainPersistence,
    sessionId: overview.id,
    loadContext: async () => {
      const profiles = await getStaffPlayerProfiles(overview.code);
      return buildStaffBrainContext(overview, roster, profiles.ok ? profiles.value : []);
    },
    loadPlayerSignals: () => loadStaffBrainPlayerSignals(staffClient, overview.code),
    aiEnabled: import.meta.env.VITE_BRAIN_AI_ENABLED === "true",
    aiProvider: createConfiguredProductionBrainAIProvider(undefined, async () => (await staffClient.auth.getSession()).data.session?.access_token),
  } : null, [brainPersistence, overview, roster, staffClient]);
  const brain = useLiveBrain(brainConfig);
  const [brainActionPending, setBrainActionPending] = useState<string | undefined>();
  const approveBrainProposal = useCallback(async (proposalId: string) => {
    if (!brainPersistence || !overview || brainActionPending) return;
    setBrainActionPending(proposalId);
    try { await brainPersistence.approveRegiaProposal(overview.id, proposalId); await brain.refresh(); } catch (cause) { setError(cause instanceof Error ? 'Impossibile approvare la proposta.' : 'Impossibile approvare la proposta.') } finally { setBrainActionPending(undefined) }
  }, [brain, brainActionPending, brainPersistence, overview]);
  const rejectBrainProposal = useCallback(async (proposalId: string) => {
    if (!brainPersistence || !overview || brainActionPending) return;
    setBrainActionPending(proposalId);
    try { await brainPersistence.rejectRegiaProposal(overview.id, proposalId); await brain.refresh(); } catch (cause) { setError(cause instanceof Error ? 'Impossibile rifiutare la proposta.' : 'Impossibile rifiutare la proposta.') } finally { setBrainActionPending(undefined) }
  }, [brain, brainActionPending, brainPersistence, overview]);
  const executeBrainProposal = useCallback(async (proposalId: string) => {
    if (!brainPersistence || !overview || brainActionPending) return;
    setBrainActionPending(proposalId);
    try { await brainPersistence.executeApprovedProposal(overview.id, proposalId); await brain.refresh(); } catch (cause) { setError(cause instanceof Error && cause.message.includes('PHASE_CHANGED') ? 'La proposta non è più valida per la fase corrente.' : 'Impossibile eseguire la missione.') } finally { setBrainActionPending(undefined) }
  }, [brain, brainActionPending, brainPersistence, overview]);
  return (
    <RegiaShell gameCode={gameCode} withSidebar>
      <div className="admin-game-content">
        <div className="regia-page-context">
          <Link className="text-sm text-primary underline-offset-4" to="/admin/games">Torna alle partite</Link>
          <span className="sr-only">{gameCode}</span>
        </div>
        <div className="mt-8" aria-live="polite">
          {!overview && !error && (
            <p role="status" className="text-muted">
              Caricamento partita…
            </p>
          )}
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="text-success">
              {notice}
            </p>
          )}
          {commandPending && (
            <p role="status" className="mt-4 text-sm text-muted">
              Aggiornamento stato partita in corso…
            </p>
          )}
          {phaseCommandPending && (
            <p role="status" className="mt-4 text-sm text-muted">
              Aggiornamento fase narrativa in corso…
            </p>
          )}
          {overview && (
            <>
              <div className="regia-page-heading">
                <div><p className="regia-kicker">Regia</p><h1>{pageMeta[page]?.title ?? 'Regia'}</h1><p className="mt-2 text-sm text-muted">{pageMeta[page]?.subtitle}</p></div>
                <div className="regia-event-context"><p className="admin-event-title text-xl font-semibold text-text">{overview.event_name}</p>{overview.scenario_title && <p className="admin-scenario-line mt-2 text-sm text-muted">Scenario: <span className="font-semibold text-text">{overview.scenario_title}</span>, Versione {overview.scenario_version_number}</p>}</div>
              </div>
              {page === 'dashboard' && <>
              <RegiaDashboardGrid
                overview={overview}
                roster={roster}
                roles={roles}
                phaseLabels={narrativePhaseLabels}
                allowed={allowed.filter((target) => target !== "completed" && target !== "aborted")}
                nextPhase={nextPhase}
                phaseActionLabels={narrativePhaseActionLabels}
                canAssign={canAssign}
                rolesAssigned={rolesAssigned}
                acknowledgementsComplete={acknowledgementsComplete}
                acknowledgedCount={acknowledgedCount}
                commandPending={commandPending}
                phaseCommandPending={phaseCommandPending}
                roleCommandPending={roleCommandPending}
                authorityReady={authorityReady}
                onTransition={(target) => void handleTransition(target)}
                onPhase={(target) => void handlePhase(target)}
                onAssignRoles={() => void handleAssignRoles()}
                lifecycleActionLabel={lifecycleActionLabel}
                brain={brain}
                finalVoteProgress={finalVoteProgress}
                finalScoringProgress={finalScoringProgress}
                rankingPublished={Boolean(tableScoringResults?.length)}
                scenarioPending={scenarioPending}
                onPrepareScenario={() => void handlePrepareScenario()}
                actions={<>
                  {['discovery', 'comparison', 'pressure', 'deliberation'].includes(overview.narrative_phase) && overview.lifecycle === 'live' && <button className="action action-secondary" type="button" disabled={evidenceReleasePending} onClick={() => void handleReleaseBblEvidence()}>{evidenceReleasePending ? 'Rilascio…' : 'Rilascia frammenti disponibili'}</button>}
                  {overview.narrative_phase === 'lobby' && roleSelection && <p className="regia-action-note" role="status">{roleSelection.status === 'COMPLETED' ? 'Selezione ruoli completata.' : roleSelection.status === 'BLOCKED' ? 'Nessun candidato disponibile: parla con i Player e riavvia la selezione.' : `Selezione in corso: ${roleSelection.selection_role === 'liar' ? 'Bugiardo' : 'Complice'}, ${attemptsLabel(roleSelection.attempt_count)}.`}{roleSelection.incomplete_profiles > 0 ? ` ${roleSelection.incomplete_profiles} profili incompleti.` : ''}</p>}
                </>}
              >
              {overview.narrative_phase === 'reveal' && <section className="regia-command-panel mt-6" aria-labelledby="liar-unveil-title"><header className="regia-command-panel-header"><h2 id="liar-unveil-title">Via alla rivelazione</h2><span>{liarUnveiledAt ? 'DATO' : 'IN ATTESA'}</span></header>{liarUnveiledAt ? <div className="regia-published-state" role="status"><span className="regia-published-state-mark" aria-hidden="true">✓</span><div><strong>Via dato</strong><p>I telefoni possono svelare il Bugiardo.</p></div></div> : <><p className="regia-phase-note">I telefoni mostrano il Bugiardo solo dopo il tuo via. Lo dai anche premendo «Svela il Bugiardo» sullo schermo sala.</p><button className="action" type="button" disabled={unveilPending} onClick={() => void handleUnveilLiar()}>{unveilPending ? 'Invio…' : 'Dai il via ai telefoni'}</button></>}</section>}
              {overview.narrative_phase === 'reveal' && <section id="regia-scoring-results" className="regia-command-panel mt-6" aria-labelledby="scoring-publication-title"><header className="regia-command-panel-header"><h2 id="scoring-publication-title">Classifica</h2><span>{finalScoringProgress ? `${finalScoringProgress.submitted}/${finalScoringProgress.eligible}` : '—'}</span></header><p className="regia-phase-note">Pubblicala dopo aver svelato il Bugiardo. Appare sui telefoni e sullo schermo sala.</p>{tableScoringResults?.length ? <div className="regia-published-state" role="status"><span className="regia-published-state-mark" aria-hidden="true">✓</span><div><strong>Classifica pubblicata</strong><p>Visibile su telefoni e schermo sala.</p></div></div> : <><button className="action" type="button" disabled={scoringPublishPending || !finalScoringProgress || finalScoringProgress.submitted < finalScoringProgress.eligible} onClick={() => void handlePublishScoring()}>{scoringPublishPending ? 'Pubblicazione…' : 'Pubblica classifica'}</button><p className="regia-action-note">{!finalScoringProgress ? 'Verifico le risposte.' : finalScoringProgress.submitted < finalScoringProgress.eligible ? `Mancano ${finalScoringProgress.eligible - finalScoringProgress.submitted} voti.` : 'Puoi pubblicare.'}</p></>}{tableScoringResults?.filter((result) => result.score !== null).map((result) => <p key={result.table_number} className="mt-3 text-text">Tavolo {result.table_number}: {result.score ?? '—'} punti, posizione {result.rank ?? '—'}</p>)}</section>}
              {overview.narrative_phase === "briefing" && overview.briefing_title && (
                <section className="admin-narrative-card mt-6 border border-border p-4" aria-labelledby="staff-briefing-title">
                  <p className="text-sm text-muted">Briefing</p>
                  <h2 id="staff-briefing-title" className="mt-2 text-2xl font-semibold text-primary">{overview.briefing_title}</h2>
                  <p className="mt-4 whitespace-pre-wrap leading-7">{overview.briefing_body}</p>
                </section>
              )}
              {overview.narrative_phase === "discovery" && overview.discovery_title && (
                <section className="admin-narrative-card mt-6 border border-border p-4" aria-labelledby="staff-discovery-title">
                  <p className="text-sm text-muted">Scoperta</p>
                  <h2 id="staff-discovery-title" className="mt-2 text-2xl font-semibold text-primary">{overview.discovery_title}</h2>
                  <p className="mt-4 whitespace-pre-wrap leading-7">{overview.discovery_body}</p>
                </section>
              )}
              {overview.narrative_phase === "discovery" && (
                <section className="admin-narrative-card mt-6 border border-border p-4" aria-labelledby="staff-clues-title">
                  <h2 id="staff-clues-title" className="text-sm text-muted">Frammenti dei tavoli</h2>
                  {!clues?.length && <p className="mt-3 regia-action-note" role="status">In questo scenario gli indizi arrivano ai singoli giocatori: premi «Rilascia frammenti disponibili».</p>}
                  <div className="mt-4 grid gap-4">
                    {Array.from({ length: overview.table_count }, (_, index) => {
                      const clue = clues?.find((item) => item.table_number === index + 1);
                      return <article key={index + 1} className="border-t border-border pt-3 first:border-t-0 first:pt-0"><h3 className="font-semibold">Tavolo {index + 1}</h3>{clue ? <><p className="mt-1 font-semibold text-primary">{clue.title}</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6">{clue.body}</p></> : <p className="mt-1 text-sm text-muted">Nessun frammento disponibile.</p>}</article>;
                    })}
                  </div>
                </section>
              )}
              {overview.narrative_phase === "comparison" && overview.comparison_title && (
                <section className="admin-narrative-card mt-6 border border-border p-4" aria-labelledby="staff-comparison-title">
                  <p className="text-sm text-muted">Confronto</p>
                  <h2 id="staff-comparison-title" className="mt-2 text-2xl font-semibold text-primary">{overview.comparison_title}</h2>
                  <p className="mt-4 whitespace-pre-wrap leading-7">{overview.comparison_body}</p>
                  <div className="mt-6 grid gap-4">
                    {(comparisons ?? []).map((route) => <article key={route.source_table_number} className="border-t border-border pt-3 first:border-t-0 first:pt-0"><h3 className="font-semibold">Tavolo {route.source_table_number} → Tavolo {route.target_table_number}</h3><p className="mt-1 text-sm leading-6">{route.instruction}</p></article>)}
                  </div>
                </section>
              )}
              {overview.narrative_phase === "pressure" && overview.pressure_title && (
                <section className="admin-narrative-card mt-6 border border-border p-4" aria-labelledby="staff-pressure-title">
                  <p className="text-sm text-muted">Pressione</p>
                  <h2 id="staff-pressure-title" className="mt-2 text-2xl font-semibold text-primary">{overview.pressure_title}</h2>
                  <p className="mt-4 whitespace-pre-wrap leading-7">{overview.pressure_body}</p>
                  <div className="mt-6 grid gap-4">
                    {(pressureRoutes ?? []).map((route) => <article key={route.source_table_number} className="border-t border-border pt-3 first:border-t-0 first:pt-0"><h3 className="font-semibold">Tavolo {route.source_table_number} → Tavolo {route.target_table_number}</h3><p className="mt-1 font-semibold text-primary">{route.title}</p><p className="mt-1 text-sm leading-6">{route.instruction}</p></article>)}
                  </div>
                </section>
              )}
              </RegiaDashboardGrid>
              <StageAudioControl gameCode={gameCode!} />
              </>}
              {page === 'players' && <><section className="regia-command-panel" aria-labelledby="players-page-title"><header className="regia-command-panel-header"><h2 id="players-page-title">Roster giocatori</h2><span>{roster?.length ?? overview.player_count} PRESENTI</span></header>{roster?.length ? <div className="regia-player-table"><div className="regia-player-table-header" aria-hidden="true"><span>Nome</span><span>Tavolo</span><span>Stato</span></div><ul className="regia-player-list">{roster.map((player) => { const role = roles?.find((item) => item.player_id === player.player_id); return <li key={player.player_id}><span className="regia-player-name"><strong>{player.nickname}</strong><small>Tavolo {player.table_number}, posto {player.seat_number}</small></span><em className={role?.role_acknowledged ? 'is-confirmed' : ''}>{excludedPlayerIds.includes(player.player_id) ? 'Assente' : role ? (role.role_acknowledged ? 'Confermato' : 'In attesa') : 'Connesso'}</em>{overview.lifecycle === 'live' && <button className="action action-secondary" type="button" disabled={exclusionPending !== null} onClick={() => void handleExclusion(player.player_id, !excludedPlayerIds.includes(player.player_id))}>{excludedPlayerIds.includes(player.player_id) ? 'Riammetti' : 'Segna assente'}<span className="sr-only"> {player.nickname}</span></button>}</li> })}</ul></div> : <p className="regia-empty-state">Nessun Player connesso.</p>}</section><PlayerRecoveryPanel gameCode={gameCode!} roster={roster} /></>}
              {page === 'tables' && <details open id="regia-tables" className="admin-disclosure admin-panel admin-roster" aria-labelledby="roster-title">
                <summary><span><strong id="roster-title">Dettaglio tavoli</strong><small>{roster?.length ?? overview.player_count} / {overview.table_count * seatsPerTable} posti occupati</small></span><b>Mostra</b></summary>
                {roster ? (
                  <>
                    <div className="roster-table-grid mt-5">
                      {Array.from({ length: overview.table_count }, (_, ti) => (
                        <section key={ti + 1}>
                          <h3 className="font-semibold">Tavolo {ti + 1}</h3>
                          <ol className="mt-2 grid gap-2">
                            {Array.from({ length: seatsPerTable }, (_, si) => {
                              const player = roster.find(
                                (p) =>
                                  p.table_number === ti + 1 &&
                                  p.seat_number === si + 1,
                              );
                              return (
                                <li
                                  key={si + 1}
                                  className="seat-row flex items-center justify-between border border-border px-3 py-2 text-sm"
                                >
                                  <span>Posto {si + 1}</span>
                                  <span
                                    className={
                                      player
                                        ? "font-semibold text-text"
                                        : "text-muted"
                                    }
                                  >
                                    {player?.nickname ?? "Posto vuoto"}
                                  </span>
                                </li>
                              );
                            })}
                          </ol>
                        </section>
                      ))}
                    </div>
                  </>
                ) : (
                  <p role="status" className="mt-4 text-sm text-muted">
                    Caricamento partecipanti…
                  </p>
                )}
              </details>}
              {page === 'tables' && <section className="mt-8 border-t border-border pt-6" aria-labelledby="table-theory-title"><p className="text-sm text-muted">Teorie del tavolo</p><h2 id="table-theory-title" className="mt-2 text-2xl font-semibold text-primary">Sospetti e cambi di teoria</h2>{tableTheories?.length ? <ul className="mt-4 grid gap-3">{tableTheories.map((theory) => <li key={theory.id} className="border border-border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><strong>Tavolo {theory.table_number}, {theory.checkpoint === 'CHECKPOINT_1' ? 'Teoria 1' : 'Teoria 2'}</strong><span className="text-sm text-muted">v{theory.revision}, {({ LOW: 'poco sicuri', MEDIUM: 'abbastanza sicuri', HIGH: 'molto sicuri' } as Record<string, string>)[theory.confidence] ?? theory.confidence}</span></div><p className="mt-2">{theory.suspected_player_name}</p>{theory.central_lie_label && <p className="mt-1 text-sm">Menzogna: {theory.central_lie_label}</p>}{Array.isArray(theory.evidence_ids) && theory.evidence_ids.length > 0 && <p className="mt-1 text-sm">Prove citate: {theory.evidence_ids.join(', ')}</p>}<p className="mt-1 text-sm text-muted">{theory.reason}</p></li>)}</ul> : <p className="mt-4 text-sm text-muted">Nessuna teoria registrata.</p>}</section>}
              {page === 'players' && rolesAssigned && (
                <details id="regia-roles" className="admin-disclosure admin-panel admin-roles" aria-labelledby="assigned-roles-title">
                  <summary><span><strong id="assigned-roles-title">Ruoli assegnati</strong><small>Segreto: apri solo se nessuno vede lo schermo</small></span><b>Mostra</b></summary>
                  <ul className="mt-4 grid gap-2">
                    {roles?.map((p) => (
                      <li
                        key={p.player_id}
                        className="role-row flex items-center justify-between border border-border px-3 py-2 text-sm"
                      >
                        <span className="font-semibold">{p.nickname}</span>
                        <span className="text-right">{roleLabels[p.role]}, Tavolo {p.table_number}, posto {p.seat_number}<br /><span className={p.role_acknowledged ? "text-success" : "text-muted"}>{p.role_acknowledged ? "Confermato" : "In attesa"}</span></span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {page === 'danger' && (overview.reset_enabled || allowed.includes("aborted") || allowed.includes("completed")) && (
                <details open id="regia-danger" className="admin-disclosure admin-danger" aria-labelledby="danger-zone-title">
                  <summary><span><strong id="danger-zone-title">Operazioni irreversibili</strong><small>Archiviazione, interruzione e reset</small></span><b>Mostra</b></summary>
                  <p className="regia-danger-intro">Queste azioni chiudono o cancellano la serata in corso.</p>
                  {allowed.includes('completed') && <button className="action action-secondary mt-4 admin-danger-action" type="button" disabled={commandPending} onClick={() => void handleTransition("completed")}>{commandPending ? "Operazione…" : "Completa e archivia partita"}</button>}
                  {allowed.includes("aborted") && <button className="action action-secondary mt-4 admin-danger-action" type="button" disabled={commandPending} onClick={() => void handleTransition("aborted")}>
                    {commandPending ? "Operazione…" : "Interrompi partita"}
                  </button>}
                  {overview.reset_enabled && <button className="action action-secondary mt-4 admin-danger-action" type="button" disabled={resetPending} onClick={() => setResetConfirmationOpen(true)}>
                    {resetPending ? "Reset in corso…" : "Reset partita"}
                  </button>}
                </details>
              )}
              {page === 'advanced' && missions && missions.length > 0 && <section className="mt-10 border-t border-border pt-6" aria-labelledby="mission-outcomes-title">
                <p className="text-sm text-muted">Missioni</p>
                <h2 id="mission-outcomes-title" className="mt-2 text-2xl font-semibold text-primary">Esiti operativi</h2>
                <ul className="mt-4 grid gap-3">{missions.map((mission) => <li key={mission.mission_id} className="border border-border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><strong>{mission.mission_type}</strong><span className="text-sm text-muted">{mission.status}</span></div><p className="mt-1 text-sm text-muted">{roster?.find((player) => player.player_id === mission.player_id)?.nickname ?? 'Player'}{mission.target_display_name ? `, obiettivo ${mission.target_display_name}` : ''}, fase {mission.phase}</p><p className="mt-2 text-sm">{mission.acknowledged_at ? 'Missione riconosciuta dal Player.' : 'In attesa di riconoscimento.'}</p>{mission.status === 'ACTIVE' && <div className="mt-3 flex flex-wrap gap-2"><button className="action" type="button" onClick={() => void handleMissionOutcome(mission.mission_id, 'COMPLETED')}>Completa</button><button className="action action-secondary" type="button" onClick={() => void handleMissionOutcome(mission.mission_id, 'FAILED')}>Fallita</button><button className="action action-secondary" type="button" onClick={() => void handleMissionOutcome(mission.mission_id, 'EXPIRED')}>Scaduta</button></div>}</li>)}</ul>
              </section>}
              {page === 'advanced' && <section className="mt-10 border-t border-border pt-6" aria-labelledby="player-feedback-title"><p className="text-sm text-muted">Feedback privato</p><h2 id="player-feedback-title" className="mt-2 text-2xl font-semibold text-primary">Come ha vissuto la serata il tavolo</h2>{playerFeedback?.length ? <ul className="mt-4 grid gap-3">{playerFeedback.map((feedback) => <li key={feedback.player_id} className="border border-border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><strong>{feedback.nickname}</strong><span className="text-sm text-muted">NPS {feedback.recommend_score}</span></div><p className="mt-2 text-sm">Divertimento {feedback.fun}/5, coinvolgimento {feedback.involvement}/5, agio {feedback.comfort}/5</p>{feedback.memorable_moment && <p className="mt-2 text-sm text-muted">“{feedback.memorable_moment}”</p>}</li>)}</ul> : <p className="mt-4 text-sm text-muted">Nessun feedback ricevuto.</p>}</section>}
              {page === 'brain' && brainConfig && <section id="regia-brain-details" className="admin-disclosure-body brain-page-panel">
                <BrainRegiaPanel {...brain} onApprove={approveBrainProposal} onReject={rejectBrainProposal} onExecute={executeBrainProposal} pendingProposalId={brainActionPending} />
              </section>}
            </>
          )}
          {resetConfirmationOpen && overview?.reset_enabled && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="reset-confirmation-title">
              <div className="w-full max-w-lg border border-border bg-surface p-6 shadow-2xl">
                <p className="regia-kicker">Reset partita</p>
                <h2 id="reset-confirmation-title" className="mt-2 text-2xl font-semibold text-primary">Vuoi resettare questa partita?</h2>
                <p className="mt-4 leading-7 text-muted">I partecipanti e lo stato della serata corrente verranno rimossi.<br />Il game tornerà pronto per una nuova serata.</p>
                <div className="mt-6 flex flex-wrap justify-end gap-3">
                  <button className="action action-secondary" type="button" onClick={() => setResetConfirmationOpen(false)}>ANNULLA</button>
                  <button className="action" type="button" disabled={resetPending} onClick={() => void handleResetGame()}>RESETTA E PREPARA NUOVA SERATA</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </RegiaShell>
  );
}
