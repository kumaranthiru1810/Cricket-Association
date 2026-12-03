/**
 * backend/services/scoring/dlsWorkflowService.js
 *
 * Orchestrates the complete dynamic DLS workflow:
 * - Interruption recording (single & multiple)
 * - Versioned pending calculation & preview
 * - Assigned-scorer authorization & approval/rejection
 * - Live par score synchronization on deliveries
 * - Minimum overs condition & abandoned/no-result handling
 */

const db = require('../../config/db');
const dlsService = require('../dlsService');
const resultService = require('./resultService');
const socketService = require('../socketService');

const ALLOWED_REASONS = new Set([
  'Rain',
  'Bad Light',
  'Wet Ground',
  'Other Official Interruption'
]);

function assertScorerAuthorized(match, actor = {}) {
  if (!actor || (!actor.id && !actor.role)) {
    throw { status: 401, message: 'Authentication required for DLS operations.' };
  }
  const role = String(actor.role || '').toUpperCase();
  if (role === 'ADMIN' || role === 'SUPER_ADMIN') return;
  if (role !== 'SCORER' && role !== 'UMPIRE') {
    throw { status: 403, message: 'Forbidden: Only the assigned scorer or administrator can manage DLS.' };
  }
  const assignedId = match.assigned_scorer_id;
  if (assignedId && actor.id && assignedId !== actor.id) {
    throw { status: 403, message: `Forbidden: Match ${match.id} is assigned to scorer ${assignedId}, not ${actor.id}.` };
  }
}

function getDlsConfig(match) {
  const orig = Number(match?.dls_config?.original_overs || match?.overs_per_side || 25);
  return {
    original_overs: orig,
    proposed_min_overs: Number(match?.dls_config?.proposed_min_overs ?? 5),
    interruption_checkpoint_overs: Number(match?.dls_config?.interruption_checkpoint_overs ?? 10),
    official_fifty_pct_overs: Number(match?.dls_config?.official_fifty_pct_overs ?? 12.3),
    enforce_rule_13_threshold: Boolean(match?.dls_config?.enforce_rule_13_threshold)
  };
}

function formatInningsOvers(inn) {
  if (!inn) return '0.0';
  return `${Number(inn.overs || 0)}.${Number(inn.balls || 0)}`;
}

async function loadMatchAndInnings(matchId) {
  await db.initDb();
  const match = await db.models.Match.findOne({ id: matchId });
  if (!match) throw { status: 404, message: 'Match not found.' };
  const inningsList = await db.models.Innings.find({ match_id: matchId }).sort({ innings_number: 1 });
  const inn1 = inningsList.find((i) => i.innings_number === 1) || null;
  const inn2 = inningsList.find((i) => i.innings_number === 2) || null;
  return { match, inn1, inn2 };
}

function ensureDlsState(match) {
  if (!match.dls || typeof match.dls !== 'object') {
    match.dls = {
      is_active: false,
      approval_status: 'NONE',
      checkpoint_10_notified: false,
      version: 0,
      interruptions: [],
      pending_calculation: null,
      approved_calculation: null,
      calculation_history: [],
      live_par: null
    };
  }
  if (!Array.isArray(match.dls.interruptions)) match.dls.interruptions = [];
  if (!Array.isArray(match.dls.calculation_history)) match.dls.calculation_history = [];
  return match.dls;
}

/**
 * Record an interruption (Rain, Bad Light, Wet Ground, Other Official Interruption)
 * and compute a PENDING DLS calculation version for scorer preview & approval.
 */
async function recordInterruptionAndCalculate(matchId, payload = {}, actor = {}) {
  const { match, inn1, inn2 } = await loadMatchAndInnings(matchId);
  assertScorerAuthorized(match, actor);

  const dlsState = ensureDlsState(match);
  const currentVersion = Number(dlsState.version || 0);
  if (payload.expectedVersion !== undefined && Number(payload.expectedVersion) < currentVersion) {
    throw {
      status: 409,
      message: `Outdated DLS calculation version (expected ${payload.expectedVersion}, current is ${currentVersion}).`
    };
  }

  const reason = ALLOWED_REASONS.has(payload.reason) ? payload.reason : 'Rain';
  const cfg = getDlsConfig(match);
  const targetInningsNum = Number(payload.inningsNumber || (inn2 ? 2 : 1));
  const activeInn = targetInningsNum === 1 ? inn1 : (inn2 || inn1);

  const currentScore = payload.currentScore !== undefined
    ? Number(payload.currentScore)
    : Number(activeInn?.total_runs || 0);
  const currentWickets = payload.currentWickets !== undefined
    ? Number(payload.currentWickets)
    : Number(activeInn?.wickets || 0);
  const oversPlayed = payload.oversPlayed !== undefined
    ? String(payload.oversPlayed)
    : formatInningsOvers(activeInn);

  const prevAllocated = targetInningsNum === 1
    ? Number(match.overs_per_side || cfg.original_overs)
    : Number(
        dlsState.interruptions.filter((it) => Number(it.innings_number) === 2).slice(-1)[0]?.revised_overs ||
        inn2?.revised_overs ||
        match.revised_overs ||
        cfg.original_overs
      );

  const revisedOvers = Number(payload.revisedOvers);
  if (!Number.isFinite(revisedOvers) || revisedOvers <= 0 || revisedOvers > cfg.original_overs) {
    throw {
      status: 400,
      message: `revisedOvers must be a positive number <= ${cfg.original_overs}.`
    };
  }
  if (revisedOvers < dlsService.oversToDecimal(oversPlayed)) {
    throw {
      status: 400,
      message: `revisedOvers (${revisedOvers}) cannot be less than overs already bowled (${oversPlayed}).`
    };
  }

  const nextSeq = dlsState.interruptions.length + 1;
  const newInterruption = {
    id: `INT-${matchId}-${nextSeq}-${Date.now()}`,
    seq: nextSeq,
    innings_number: targetInningsNum,
    reason,
    score_at_interruption: currentScore,
    wickets_at_interruption: currentWickets,
    overs_played_at_interruption: oversPlayed,
    overs_before: prevAllocated,
    revised_overs: revisedOvers,
    interruption_time: payload.interruptionTime || new Date().toISOString(),
    expected_restart_time: payload.expectedRestartTime || '',
    recorded_by: actor.id || 'SCORER',
    recorded_at: new Date().toISOString()
  };

  const updatedInterruptions = [...dlsState.interruptions, newInterruption];

  const team1Score = Number(inn1?.total_runs || payload.team1Score || 0);
  const calc = dlsService.calculateDynamicDLS({
    team1Score,
    team1OversAllocated: Number(match.overs_per_side || cfg.original_overs),
    team1Wickets: Number(inn1?.wickets || 0),
    team2OversAllocated: Number(match.overs_per_side || cfg.original_overs),
    team2CurrentScore: targetInningsNum === 2 ? currentScore : 0,
    team2OversPlayed: targetInningsNum === 2 ? oversPlayed : 0,
    team2WicketsLost: targetInningsNum === 2 ? currentWickets : 0,
    interruptions: updatedInterruptions,
    dlsConfig: cfg
  });

  if (calc.status === 'CALCULATION_UNAVAILABLE') {
    throw { status: 503, message: calc.error || 'DLS calculation unavailable.' };
  }

  const lastBreakdown = calc.resourceBreakdown.slice(-1)[0];
  if (lastBreakdown) {
    newInterruption.resources_before = lastBreakdown.resources_before;
    newInterruption.resources_after = lastBreakdown.resources_after;
    newInterruption.resources_lost = lastBreakdown.resources_lost;
  }

  const nextVersion = currentVersion + 1;
  const pendingCalc = {
    version: nextVersion,
    calculated_at: new Date().toISOString(),
    calculated_by: actor.id || 'SCORER',
    interruptions_count: updatedInterruptions.length,
    ...calc
  };

  dlsState.interruptions = updatedInterruptions;
  dlsState.version = nextVersion;
  dlsState.approval_status = 'PENDING_APPROVAL';
  dlsState.pending_calculation = pendingCalc;
  dlsState.calculation_history.push({
    version: nextVersion,
    action: 'CALCULATED',
    actor_id: actor.id || 'SCORER',
    reason,
    revised_target: calc.revisedTarget,
    par_score: calc.parScore,
    revised_overs: calc.revisedOvers,
    team2_resources_available: calc.team2ResourcesAvailable,
    interruptions_count: updatedInterruptions.length,
    timestamp: new Date().toISOString()
  });

  match.markModified('dls');
  await match.save();

  return {
    success: true,
    message: 'Interruption recorded and DLS calculation prepared for scorer preview & approval.',
    data: buildDlsResponse(match, inn1, inn2)
  };
}

/**
 * Recalculate pending DLS from current match state + recorded interruptions.
 */
async function recalculateDLS(matchId, payload = {}, actor = {}) {
  const { match, inn1, inn2 } = await loadMatchAndInnings(matchId);
  assertScorerAuthorized(match, actor);

  const dlsState = ensureDlsState(match);
  const currentVersion = Number(dlsState.version || 0);
  if (payload.expectedVersion !== undefined && Number(payload.expectedVersion) < currentVersion) {
    throw { status: 409, message: 'Outdated DLS version. Cannot overwrite newer calculation.' };
  }

  const cfg = getDlsConfig(match);
  const calc = dlsService.calculateDynamicDLS({
    team1Score: Number(inn1?.total_runs || 0),
    team1OversAllocated: Number(match.overs_per_side || cfg.original_overs),
    team1Wickets: Number(inn1?.wickets || 0),
    team2OversAllocated: Number(match.overs_per_side || cfg.original_overs),
    team2CurrentScore: Number(inn2?.total_runs || 0),
    team2OversPlayed: formatInningsOvers(inn2),
    team2WicketsLost: Number(inn2?.wickets || 0),
    interruptions: dlsState.interruptions,
    dlsConfig: cfg
  });

  if (calc.status === 'CALCULATION_UNAVAILABLE') {
    throw { status: 503, message: calc.error || 'DLS calculation unavailable.' };
  }

  const nextVersion = currentVersion + 1;
  dlsState.version = nextVersion;
  dlsState.approval_status = 'PENDING_APPROVAL';
  dlsState.pending_calculation = {
    version: nextVersion,
    calculated_at: new Date().toISOString(),
    calculated_by: actor.id || 'SCORER',
    interruptions_count: dlsState.interruptions.length,
    ...calc
  };
  dlsState.calculation_history.push({
    version: nextVersion,
    action: 'RECALCULATED',
    actor_id: actor.id || 'SCORER',
    revised_target: calc.revisedTarget,
    par_score: calc.parScore,
    revised_overs: calc.revisedOvers,
    team2_resources_available: calc.team2ResourcesAvailable,
    interruptions_count: dlsState.interruptions.length,
    timestamp: new Date().toISOString()
  });

  match.markModified('dls');
  await match.save();

  return {
    success: true,
    message: 'DLS recalculated and ready for scorer approval.',
    data: buildDlsResponse(match, inn1, inn2)
  };
}

/**
 * Approve pending DLS calculation. Only authorized assigned scorer (or Admin) can approve.
 * Updates official match.revised_target, match.revised_overs, innings2.target, innings2.revised_overs,
 * and broadcasts live update via Socket.IO.
 */
async function approveDLS(matchId, payload = {}, actor = {}) {
  const { match, inn1, inn2 } = await loadMatchAndInnings(matchId);
  assertScorerAuthorized(match, actor);

  const dlsState = ensureDlsState(match);
  const pending = dlsState.pending_calculation;
  if (!pending) {
    throw { status: 400, message: 'No pending DLS calculation available to approve.' };
  }
  if (payload.version !== undefined && Number(payload.version) !== Number(pending.version)) {
    throw {
      status: 409,
      message: `Outdated calculation version ${payload.version}. Latest pending version is ${pending.version}.`
    };
  }

  const approvedAt = new Date().toISOString();
  const approvedRecord = {
    version: pending.version,
    approved_by: actor.id || 'SCORER',
    approved_by_name: actor.name || match.assigned_scorer_name || 'Official Scorer',
    approved_at: approvedAt,
    approval_notes: String(payload.notes || '').trim(),
    interruptions_count: pending.interruptions_count,
    revised_target: pending.revisedTarget,
    revised_overs: pending.revisedOvers,
    par_score: pending.parScore,
    team1_resources: pending.team1Resources,
    team2_resources_available: pending.team2ResourcesAvailable,
    total_resources_lost: pending.totalResourcesLost,
    minimumOversCheck: pending.minimumOversCheck
  };

  dlsState.is_active = true;
  dlsState.approval_status = 'APPROVED';
  dlsState.approved_calculation = approvedRecord;
  dlsState.pending_calculation = null;
  dlsState.live_par = {
    par_score: pending.parScore,
    runs_ahead_of_par: pending.runsAheadOfPar,
    match_position: pending.matchPosition,
    runs_required: pending.runsRequired,
    overs_remaining: pending.oversRemaining,
    balls_remaining: pending.ballsRemaining,
    required_run_rate: pending.requiredRunRate,
    team2_resources_used: pending.team2ResourcesUsed,
    team2_resources_remaining: pending.team2ResourcesRemaining,
    updated_at: approvedAt
  };
  dlsState.calculation_history.push({
    version: approvedRecord.version,
    action: 'APPROVED',
    actor_id: approvedRecord.approved_by,
    notes: approvedRecord.approval_notes,
    revised_target: approvedRecord.revised_target,
    par_score: approvedRecord.par_score,
    revised_overs: approvedRecord.revised_overs,
    timestamp: approvedAt
  });

  match.revised_target = approvedRecord.revised_target;
  match.target_runs = approvedRecord.revised_target;
  match.revised_overs = approvedRecord.revised_overs;
  match.revised_comments = approvedRecord.approval_notes || `DLS v${approvedRecord.version} approved`;
  match.markModified('dls');
  await match.save();

  if (inn2) {
    inn2.target = approvedRecord.revised_target;
    inn2.revised_overs = approvedRecord.revised_overs;
    await inn2.save();
  }

  try {
    socketService.emitScoreUpdate(matchId, {
      action: 'DLS_APPROVED',
      revisedTarget: approvedRecord.revised_target,
      revisedOvers: approvedRecord.revised_overs,
      dlsLive: dlsState.live_par,
      approvalStatus: 'APPROVED',
      version: approvedRecord.version
    });
  } catch (_e) {}

  return {
    success: true,
    message: `DLS v${approvedRecord.version} approved. Official revised target is ${approvedRecord.revised_target} in ${approvedRecord.revised_overs} overs.`,
    data: buildDlsResponse(match, inn1, inn2)
  };
}

/**
 * Reject a pending DLS calculation without changing the official target.
 */
async function rejectDLS(matchId, payload = {}, actor = {}) {
  const { match, inn1, inn2 } = await loadMatchAndInnings(matchId);
  assertScorerAuthorized(match, actor);

  const dlsState = ensureDlsState(match);
  const pending = dlsState.pending_calculation;
  if (!pending) {
    throw { status: 400, message: 'No pending DLS calculation to reject.' };
  }

  dlsState.approval_status = dlsState.approved_calculation ? 'APPROVED' : 'REJECTED';
  dlsState.calculation_history.push({
    version: pending.version,
    action: 'REJECTED',
    actor_id: actor.id || 'SCORER',
    notes: String(payload.notes || 'Rejected by scorer').trim(),
    revised_target: pending.revisedTarget,
    timestamp: new Date().toISOString()
  });
  dlsState.pending_calculation = null;

  match.markModified('dls');
  await match.save();

  try {
    socketService.emitScoreUpdate(matchId, {
      action: 'DLS_REJECTED',
      approvalStatus: dlsState.approval_status,
      version: pending.version
    });
  } catch (_e) {}

  return {
    success: true,
    message: 'Pending DLS calculation rejected. Official target unchanged.',
    data: buildDlsResponse(match, inn1, inn2)
  };
}

/**
 * Refresh live DLS par score and 10-over checkpoint after a delivery or innings update.
 * Does NOT activate DLS unnecessarily during normal uninterrupted play.
 */
function computeLiveChaseTelemetry(match, inn1, inn2) {
  const cfg = getDlsConfig(match);
  const dlsState = match?.dls || {};
  const origOvers = Number(match?.overs_per_side || cfg.original_overs);
  const team1Score = Number(inn1?.total_runs || 0);
  const originalTarget = team1Score > 0 ? team1Score + 1 : Number(match?.target_runs || 0);

  if (!inn2) {
    return {
      dlsActive: Boolean(dlsState.is_active),
      approvalStatus: dlsState.approval_status || 'NONE',
      originalTarget,
      revisedTarget: match?.revised_target || null,
      checkpoint10Reached: false,
      checkpoint10Notified: Boolean(dlsState.checkpoint_10_notified),
      livePar: null
    };
  }

  const oversPlayedStr = formatInningsOvers(inn2);
  const oversPlayedDec = dlsService.oversToDecimal(oversPlayedStr);
  const checkpoint10Reached = oversPlayedDec >= Number(cfg.interruption_checkpoint_overs || 10);

  const isDlsApproved = Boolean(dlsState.is_active && dlsState.approval_status === 'APPROVED');
  const effectiveOvers = Number(inn2.revised_overs || match?.revised_overs || origOvers);
  const effectiveTarget = isDlsApproved
    ? Number(match?.revised_target || inn2.target || originalTarget)
    : Number(inn2.target || originalTarget);

  const oversRemainingDec = Math.max(0, effectiveOvers - oversPlayedDec);
  const ballsRemaining = Math.max(0, Math.round(oversRemainingDec * 6));
  const runsRequired = Math.max(0, effectiveTarget - Number(inn2.total_runs || 0));
  const requiredRunRate = ballsRemaining > 0
    ? parseFloat((runsRequired / (ballsRemaining / 6)).toFixed(2))
    : 0;

  let livePar = null;
  if (isDlsApproved || (dlsState.interruptions && dlsState.interruptions.length > 0)) {
    const dyn = dlsService.calculateDynamicDLS({
      team1Score,
      team1OversAllocated: origOvers,
      team1Wickets: Number(inn1?.wickets || 0),
      team2OversAllocated: origOvers,
      team2CurrentScore: Number(inn2.total_runs || 0),
      team2OversPlayed: oversPlayedStr,
      team2WicketsLost: Number(inn2.wickets || 0),
      interruptions: dlsState.interruptions || [],
      dlsConfig: cfg
    });
    livePar = {
      par_score: dyn.parScore,
      runs_ahead_of_par: dyn.runsAheadOfPar,
      match_position: dyn.matchPosition,
      runs_required: runsRequired,
      overs_remaining: dlsService.decimalToOversNotation(oversRemainingDec),
      balls_remaining: ballsRemaining,
      required_run_rate: requiredRunRate,
      team1_resources: dyn.team1Resources,
      team2_resources_used: dyn.team2ResourcesUsed,
      team2_resources_remaining: dyn.team2ResourcesRemaining,
      minimum_overs_check: dyn.minimumOversCheck,
      updated_at: new Date().toISOString()
    };
  }

  return {
    dlsActive: isDlsApproved,
    approvalStatus: dlsState.approval_status || 'NONE',
    originalTarget,
    revisedTarget: isDlsApproved ? effectiveTarget : null,
    activeTarget: effectiveTarget,
    runsRequired,
    oversRemaining: dlsService.decimalToOversNotation(oversRemainingDec),
    ballsRemaining,
    requiredRunRate,
    checkpoint10Reached,
    checkpoint10Notified: Boolean(dlsState.checkpoint_10_notified),
    livePar
  };
}

/**
 * Conclude an interrupted/abandoned match using official DLS & CFVD playing conditions.
 */
async function concludeDlsMatch(matchId, payload = {}, actor = {}) {
  const { match, inn1, inn2 } = await loadMatchAndInnings(matchId);
  assertScorerAuthorized(match, actor);

  const action = String(payload.action || 'COMPLETE_DLS').toUpperCase();
  const cfg = getDlsConfig(match);
  const dlsState = ensureDlsState(match);

  if (action === 'ABANDON' || action === 'NO_RESULT') {
    match.status = action === 'ABANDON' ? 'ABANDONED' : 'COMPLETED';
    match.winner_id = 'NO_RESULT';
    match.result_summary = action === 'ABANDON'
      ? (payload.notes || 'Match Abandoned due to weather / ground conditions')
      : (payload.notes || 'No Result — Minimum overs condition not satisfied');
    match.markModified('dls');
    await match.save();
    try {
      socketService.emitScoreUpdate(matchId, {
        action: 'MATCH_CONCLUDED',
        status: match.status,
        winnerId: match.winner_id,
        resultSummary: match.result_summary
      });
    } catch (_e) {}
    return {
      success: true,
      message: match.result_summary,
      data: buildDlsResponse(match, inn1, inn2)
    };
  }

  // COMPLETE_DLS: Check minimum overs condition first
  const oversPlayed2 = formatInningsOvers(inn2);
  const revisedOvers2 = Number(inn2?.revised_overs || match.revised_overs || cfg.original_overs);
  const minCheck = dlsService.checkMinimumOversCondition({
    oversPlayed: oversPlayed2,
    revisedOvers: revisedOvers2,
    dlsConfig: cfg
  });

  if (!minCheck.min_overs_satisfied || !minCheck.played_min_overs_satisfied) {
    throw {
      status: 400,
      message: minCheck.message
    };
  }

  if (dlsState.approval_status !== 'APPROVED') {
    throw {
      status: 400,
      message: 'Unapproved DLS calculation cannot be used for official match result. Please approve DLS first.'
    };
  }

  const telemetry = computeLiveChaseTelemetry(match, inn1, inn2);
  if (telemetry.livePar) {
    dlsState.live_par = telemetry.livePar;
    match.markModified('dls');
  }

  const computed = resultService.computeMatchResult(match, inn1, inn2);
  match.status = 'COMPLETED';
  match.winner_id = computed.winner_id;
  match.result_summary = computed.result_summary;
  await match.save();

  if (inn2) {
    inn2.is_completed = true;
    inn2.status = 'COMPLETED';
    await inn2.save();
  }

  try {
    socketService.emitScoreUpdate(matchId, {
      action: 'MATCH_CONCLUDED_DLS',
      status: 'COMPLETED',
      winnerId: match.winner_id,
      resultSummary: match.result_summary,
      dlsLive: dlsState.live_par
    });
  } catch (_e) {}

  return {
    success: true,
    message: match.result_summary,
    data: buildDlsResponse(match, inn1, inn2)
  };
}

function buildDlsResponse(match, inn1, inn2, { publicOnly = false } = {}) {
  const dlsState = match?.dls || {};
  const cfg = getDlsConfig(match);
  const telemetry = computeLiveChaseTelemetry(match, inn1, inn2);

  return {
    matchId: match.id,
    status: match.status,
    winnerId: match.winner_id || null,
    resultSummary: match.result_summary || null,
    playingConditions: cfg,
    teamA: {
      id: match.team_a_id,
      name: match.team_a_name || 'Team A',
      score: Number(inn1?.total_runs || 0),
      wickets: Number(inn1?.wickets || 0),
      overs: formatInningsOvers(inn1)
    },
    teamB: {
      id: match.team_b_id,
      name: match.team_b_name || 'Team B',
      score: Number(inn2?.total_runs || 0),
      wickets: Number(inn2?.wickets || 0),
      overs: formatInningsOvers(inn2)
    },
    telemetry,
    dls: {
      is_active: Boolean(dlsState.is_active),
      approval_status: dlsState.approval_status || 'NONE',
      version: Number(dlsState.version || 0),
      interruptions: dlsState.interruptions || [],
      pending_calculation: publicOnly ? null : (dlsState.pending_calculation || null),
      approved_calculation: dlsState.approved_calculation || null,
      calculation_history: publicOnly ? [] : (dlsState.calculation_history || []),
      live_par: telemetry.livePar || dlsState.live_par || null
    }
  };
}

async function getDlsState(matchId, options = {}) {
  const { match, inn1, inn2 } = await loadMatchAndInnings(matchId);
  return {
    success: true,
    data: buildDlsResponse(match, inn1, inn2, options)
  };
}

module.exports = {
  recordInterruptionAndCalculate,
  recalculateDLS,
  approveDLS,
  rejectDLS,
  concludeDlsMatch,
  getDlsState,
  computeLiveChaseTelemetry,
  getDlsConfig,
  assertScorerAuthorized
};
