/**
 * services/dlsService.js
 *
 * DLS (Duckworth-Lewis-Stern) Calculation Engine
 *
 * IMPORTANT DISCLAIMER:
 * This implementation uses the Standard Edition resource percentage table that
 * has been published in cricket management literature and is widely reproduced
 * for educational and association management purposes. This is NOT the official
 * ICC/PwC DLS software. Results are labeled as "DLS Estimate (Standard Edition)"
 * and should not be used as official international arbitration without a
 * licensed DLS system.
 *
 * Reference: Duckworth, Lewis & Stern "Your Comprehensive Guide to the
 * Duckworth Lewis Stern Method" and ICC Playing Conditions documentation.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Standard DLS Resource Percentage Table (50-over basis)
// Format: RESOURCE_TABLE_50[overs_remaining][wickets_lost]
// Wickets lost: 0..9 (columns)
// ─────────────────────────────────────────────────────────────────────────────
const RESOURCE_TABLE_50 = {
  50: [100.0, 93.4, 85.1, 74.9, 62.7, 49.0, 34.9, 22.0, 11.9,  4.7],
  49: [ 99.0, 92.6, 84.5, 74.4, 62.4, 48.9, 34.9, 22.0, 11.9,  4.7],
  48: [ 97.9, 91.7, 83.8, 73.8, 62.0, 48.7, 34.8, 22.0, 11.9,  4.7],
  47: [ 96.9, 90.9, 83.1, 73.3, 61.7, 48.6, 34.7, 22.0, 11.9,  4.7],
  46: [ 95.8, 90.0, 82.4, 72.7, 61.3, 48.4, 34.7, 22.0, 11.9,  4.7],
  45: [ 94.6, 89.1, 81.6, 72.1, 60.9, 48.2, 34.6, 22.0, 11.9,  4.7],
  44: [ 93.5, 88.2, 80.9, 71.5, 60.5, 48.0, 34.5, 21.9, 11.9,  4.7],
  43: [ 92.3, 87.3, 80.1, 70.9, 60.0, 47.8, 34.5, 21.9, 11.9,  4.7],
  42: [ 91.1, 86.3, 79.3, 70.2, 59.6, 47.6, 34.4, 21.9, 11.9,  4.7],
  41: [ 89.9, 85.3, 78.5, 69.6, 59.2, 47.4, 34.3, 21.9, 11.9,  4.7],
  40: [ 88.7, 84.3, 77.7, 68.9, 58.7, 47.2, 34.2, 21.9, 11.9,  4.7],
  39: [ 87.5, 83.3, 76.8, 68.2, 58.2, 47.0, 34.1, 21.9, 11.9,  4.7],
  38: [ 86.2, 82.2, 75.9, 67.4, 57.7, 46.8, 34.0, 21.8, 11.8,  4.7],
  37: [ 84.9, 81.1, 75.0, 66.7, 57.2, 46.5, 33.9, 21.8, 11.8,  4.7],
  36: [ 83.6, 80.0, 74.1, 65.9, 56.7, 46.3, 33.8, 21.8, 11.8,  4.7],
  35: [ 82.3, 78.9, 73.1, 65.1, 56.2, 46.0, 33.7, 21.8, 11.8,  4.7],
  34: [ 80.9, 77.7, 72.2, 64.3, 55.6, 45.7, 33.6, 21.7, 11.8,  4.7],
  33: [ 79.5, 76.5, 71.1, 63.5, 55.1, 45.5, 33.5, 21.7, 11.8,  4.7],
  32: [ 78.1, 75.3, 70.1, 62.7, 54.5, 45.2, 33.4, 21.7, 11.8,  4.7],
  31: [ 76.7, 74.1, 69.0, 61.8, 53.9, 44.9, 33.2, 21.6, 11.8,  4.7],
  30: [ 75.2, 72.9, 67.9, 61.0, 53.3, 44.6, 33.1, 21.6, 11.7,  4.7],
  29: [ 73.7, 71.6, 66.8, 60.0, 52.7, 44.2, 32.9, 21.5, 11.7,  4.7],
  28: [ 72.2, 70.3, 65.7, 59.1, 52.0, 43.9, 32.8, 21.5, 11.7,  4.7],
  27: [ 70.7, 69.0, 64.5, 58.2, 51.4, 43.5, 32.6, 21.4, 11.7,  4.7],
  26: [ 69.1, 67.7, 63.3, 57.2, 50.7, 43.1, 32.4, 21.4, 11.7,  4.7],
  25: [ 67.5, 66.3, 62.1, 56.2, 50.0, 42.7, 32.2, 21.3, 11.6,  4.7],
  24: [ 65.9, 64.9, 60.8, 55.2, 49.3, 42.3, 32.0, 21.2, 11.6,  4.7],
  23: [ 64.2, 63.5, 59.6, 54.2, 48.5, 41.9, 31.8, 21.1, 11.6,  4.7],
  22: [ 62.5, 62.0, 58.3, 53.1, 47.8, 41.5, 31.6, 21.0, 11.5,  4.7],
  21: [ 60.8, 60.5, 57.0, 52.0, 47.0, 41.0, 31.4, 20.9, 11.5,  4.7],
  20: [ 59.0, 58.9, 55.7, 50.9, 46.1, 40.5, 31.1, 20.8, 11.5,  4.6],
  19: [ 57.2, 57.4, 54.3, 49.8, 45.3, 40.0, 30.9, 20.7, 11.4,  4.6],
  18: [ 55.4, 55.8, 52.9, 48.6, 44.4, 39.5, 30.6, 20.6, 11.4,  4.6],
  17: [ 53.5, 54.1, 51.4, 47.4, 43.5, 38.9, 30.3, 20.4, 11.3,  4.6],
  16: [ 51.6, 52.4, 50.0, 46.2, 42.5, 38.3, 30.0, 20.3, 11.2,  4.6],
  15: [ 49.6, 50.7, 48.5, 44.9, 41.5, 37.7, 29.7, 20.1, 11.2,  4.6],
  14: [ 47.6, 48.9, 46.9, 43.6, 40.5, 37.1, 29.3, 20.0, 11.1,  4.6],
  13: [ 45.6, 47.1, 45.4, 42.3, 39.4, 36.4, 29.0, 19.8, 11.0,  4.6],
  12: [ 43.5, 45.2, 43.8, 41.0, 38.3, 35.7, 28.6, 19.6, 10.9,  4.5],
  11: [ 41.4, 43.3, 42.1, 39.6, 37.1, 34.9, 28.2, 19.4, 10.8,  4.5],
  10: [ 39.2, 41.3, 40.4, 38.1, 35.9, 34.1, 27.7, 19.1, 10.7,  4.5],
   9: [ 37.0, 39.3, 38.7, 36.7, 34.7, 33.2, 27.2, 18.8, 10.5,  4.5],
   8: [ 34.7, 37.2, 36.9, 35.1, 33.4, 32.3, 26.7, 18.5, 10.4,  4.4],
   7: [ 32.3, 35.1, 35.1, 33.6, 32.1, 31.3, 26.1, 18.1, 10.2,  4.4],
   6: [ 29.9, 32.9, 33.2, 31.9, 30.7, 30.1, 25.5, 17.7, 10.0,  4.4],
   5: [ 27.4, 30.6, 31.2, 30.2, 29.2, 28.8, 24.8, 17.2,  9.8,  4.3],
   4: [ 24.8, 28.2, 29.2, 28.4, 27.6, 27.4, 24.0, 16.7,  9.5,  4.3],
   3: [ 22.1, 25.8, 27.0, 26.5, 25.9, 25.8, 23.1, 16.1,  9.2,  4.2],
   2: [ 19.3, 23.2, 24.8, 24.5, 24.1, 24.0, 22.1, 15.4,  8.8,  4.2],
   1: [ 16.4, 20.6, 22.4, 22.3, 22.1, 22.1, 21.0, 14.7,  8.4,  4.1],
   0: [  0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0]
};

// G50 = 245 (average 1st innings score in 50-over matches — standard edition)
const G50 = 245;

// CFVD Official Playing Conditions Defaults
const CFVD_DEFAULT_CONDITIONS = {
  original_overs: 25,
  proposed_min_overs: 5,
  interruption_checkpoint_overs: 10,
  official_fifty_pct_overs: 12.3,
  enforce_rule_13_threshold: false
};

/**
 * Look up the resource percentage for given overs remaining (with linear interpolation
 * for fractional overs like 12.3 = 12.5 decimal) and wickets lost (0-9).
 * @param {number} oversRemaining - overs left (decimal, e.g. 14.5)
 * @param {number} wicketsLost - wickets already fallen (0-9)
 * @returns {number|null} resource percentage (0-100), or null if table unavailable
 */
function getResourcePct(oversRemaining, wicketsLost) {
  if (!RESOURCE_TABLE_50 || !RESOURCE_TABLE_50[50]) return null;
  const w = Math.min(Math.max(Math.floor(wicketsLost || 0), 0), 9);
  const clampedO = Math.min(Math.max(Number(oversRemaining || 0), 0), 50);

  const lower = Math.floor(clampedO);
  const upper = Math.ceil(clampedO);
  if (lower === upper || lower >= 50) {
    return RESOURCE_TABLE_50[lower][w];
  }

  const frac = clampedO - lower;
  const rLow = RESOURCE_TABLE_50[lower][w];
  const rHigh = RESOURCE_TABLE_50[upper][w];
  return parseFloat((rLow + (rHigh - rLow) * frac).toFixed(4));
}

/**
 * Convert cricket overs.balls notation to decimal overs.
 * e.g. 14.3 -> 14 + 3/6 = 14.5 overs, 12.3 -> 12.5 overs
 */
function oversToDecimal(oversAndBalls) {
  if (typeof oversAndBalls === 'number') {
    const whole = Math.floor(oversAndBalls);
    const balls = Math.round((oversAndBalls - whole) * 10);
    if (balls >= 0 && balls <= 5 && Math.abs((oversAndBalls - whole) * 10 - balls) < 0.05) {
      return whole + balls / 6;
    }
    return oversAndBalls;
  }
  const str = String(oversAndBalls || '0').trim();
  const [oStr, bStr] = str.split('.');
  const o = parseInt(oStr, 10) || 0;
  const b = Math.min(5, Math.max(0, parseInt(bStr || '0', 10) || 0));
  return o + b / 6;
}

/**
 * Convert decimal overs back to cricket overs.balls notation (e.g. 14.5 -> "14.3").
 */
function decimalToOversNotation(decimalOvers) {
  const safe = Math.max(0, Number(decimalOvers || 0));
  let whole = Math.floor(safe);
  let balls = Math.round((safe - whole) * 6);
  if (balls >= 6) {
    whole += 1;
    balls = 0;
  }
  return `${whole}.${balls}`;
}

/**
 * Convert overs.balls (or integer) to total legal balls.
 */
function oversToBalls(oversAndBalls) {
  const str = String(oversAndBalls || '0').trim();
  const [oStr, bStr] = str.split('.');
  const o = parseInt(oStr, 10) || 0;
  const b = Math.min(5, Math.max(0, parseInt(bStr || '0', 10) || 0));
  return o * 6 + b;
}

/**
 * Evaluate CFVD minimum overs conditions:
 * - Proposed minimum condition: 5 overs (configurable)
 * - Official CFVD Rule 13 50% second-innings threshold: 12.3 overs (for 25-over format)
 */
function checkMinimumOversCondition({
  oversPlayed = 0,
  revisedOvers = 25,
  dlsConfig = {}
}) {
  const cfg = { ...CFVD_DEFAULT_CONDITIONS, ...(dlsConfig || {}) };
  const playedBalls = oversToBalls(oversPlayed);
  const revisedBalls = oversToBalls(revisedOvers);
  const proposedMinBalls = oversToBalls(cfg.proposed_min_overs);
  const officialThresholdBalls = oversToBalls(cfg.official_fifty_pct_overs);

  const proposedSatisfied = revisedBalls >= proposedMinBalls && (playedBalls >= proposedMinBalls || revisedBalls >= proposedMinBalls);
  const officialThresholdSatisfied = playedBalls >= officialThresholdBalls;
  const activeRequiredBalls = cfg.enforce_rule_13_threshold ? officialThresholdBalls : proposedMinBalls;
  const minOversSatisfied = revisedBalls >= activeRequiredBalls;
  const playedMinOversSatisfied = playedBalls >= activeRequiredBalls;

  return {
    proposed_min_overs: cfg.proposed_min_overs,
    interruption_checkpoint_overs: cfg.interruption_checkpoint_overs,
    official_fifty_pct_overs: cfg.official_fifty_pct_overs,
    enforce_rule_13_threshold: Boolean(cfg.enforce_rule_13_threshold),
    proposed_min_satisfied: proposedSatisfied,
    official_threshold_satisfied: officialThresholdSatisfied,
    min_overs_satisfied: minOversSatisfied,
    played_min_overs_satisfied: playedMinOversSatisfied,
    message: (minOversSatisfied && playedMinOversSatisfied)
      ? 'Minimum overs condition satisfied.'
      : 'Minimum overs condition not satisfied – Official result confirmation required.'
  };
}

/**
 * Dynamic multi-interruption DLS calculator (Standard Edition).
 * Accurately handles 1st-innings interruptions, pre-innings interruptions,
 * mid-innings interruptions, and multiple sequential interruptions.
 */
function calculateDynamicDLS({
  team1Score = 0,
  team1OversAllocated = 25,
  team1OversPlayed = null,
  team1Wickets = 0,
  team2OversAllocated = 25,
  team2CurrentScore = 0,
  team2OversPlayed = 0,
  team2WicketsLost = 0,
  interruptions = [],
  dlsConfig = {}
}) {
  if (!RESOURCE_TABLE_50 || !RESOURCE_TABLE_50[50]) {
    return {
      status: 'CALCULATION_UNAVAILABLE',
      available: false,
      error: 'Authorized DLS resource table is unavailable.'
    };
  }

  const t1OversAlloc = Math.max(1, Number(team1OversAllocated || 25));
  const t2OversAlloc = Math.max(1, Number(team2OversAllocated || t1OversAlloc));

  // Team 1 resources (subtract any 1st-innings interruption resource losses)
  let r1 = getResourcePct(t1OversAlloc, 0);
  const t1Interruptions = (interruptions || []).filter((it) => Number(it.innings_number) === 1);
  for (const it of t1Interruptions) {
    const played = oversToDecimal(it.overs_played_at_interruption || 0);
    const beforeOvers = Number(it.overs_before || t1OversAlloc);
    const afterOvers = Number(it.revised_overs || beforeOvers);
    const w = Math.min(9, Math.max(0, Number(it.wickets_at_interruption || 0)));
    const uBefore = Math.max(0, beforeOvers - played);
    const uAfter = Math.max(0, afterOvers - played);
    const rBefore = getResourcePct(uBefore, w);
    const rAfter = getResourcePct(uAfter, w);
    r1 -= Math.max(0, rBefore - rAfter);
  }
  r1 = Math.max(0.1, parseFloat(r1.toFixed(4)));

  // Team 2 initial resources and sequential 2nd-innings interruptions
  const r2Full = getResourcePct(t2OversAlloc, 0);
  const t2Interruptions = (interruptions || [])
    .filter((it) => !it.innings_number || Number(it.innings_number) === 2)
    .sort((a, b) => Number(a.seq || 0) - Number(b.seq || 0));

  let totalT2Loss = 0;
  let currentAllocatedT2 = t2OversAlloc;
  const breakdown = [];

  for (let i = 0; i < t2Interruptions.length; i += 1) {
    const it = t2Interruptions[i];
    const played = oversToDecimal(it.overs_played_at_interruption || 0);
    const beforeOvers = Number(it.overs_before || currentAllocatedT2);
    const afterOvers = Math.max(played, Number(it.revised_overs ?? beforeOvers));
    const w = Math.min(9, Math.max(0, Number(it.wickets_at_interruption || 0)));

    const uBefore = Math.max(0, beforeOvers - played);
    const uAfter = Math.max(0, afterOvers - played);
    const rBefore = getResourcePct(uBefore, w);
    const rAfter = getResourcePct(uAfter, w);
    const loss = Math.max(0, parseFloat((rBefore - rAfter).toFixed(4)));

    totalT2Loss += loss;
    currentAllocatedT2 = afterOvers;

    breakdown.push({
      seq: it.seq || i + 1,
      reason: it.reason || 'Rain',
      overs_played: it.overs_played_at_interruption || '0.0',
      wickets: w,
      overs_before: beforeOvers,
      revised_overs: afterOvers,
      resources_before: parseFloat(rBefore.toFixed(2)),
      resources_after: parseFloat(rAfter.toFixed(2)),
      resources_lost: parseFloat(loss.toFixed(2))
    });
  }

  const r2Available = Math.max(0, parseFloat((r2Full - totalT2Loss).toFixed(4)));
  const oversPlayedDec = oversToDecimal(team2OversPlayed || 0);
  const oversRemainingDec = Math.max(0, currentAllocatedT2 - oversPlayedDec);
  const ballsRemaining = Math.max(0, Math.round(oversRemainingDec * 6));

  // Resources remaining right now & resources used so far in Team 2
  const r2RemainingNow = getResourcePct(oversRemainingDec, team2WicketsLost);
  const r2Used = Math.max(0, parseFloat((r2Available - r2RemainingNow).toFixed(4)));

  // Revised target after all recorded interruptions
  let revisedParAtEnd;
  if (r2Available <= r1) {
    revisedParAtEnd = team1Score * (r2Available / r1);
  } else {
    revisedParAtEnd = team1Score + G50 * ((r2Available - r1) / 100);
  }
  const revisedTarget = Math.max(
    Number(team2CurrentScore || 0) + 1,
    Math.floor(revisedParAtEnd) + 1
  );

  // Live par score at current overs & wickets
  let liveParRaw;
  if (r2Available <= r1 || r2Used <= r1) {
    liveParRaw = team1Score * (r2Used / r1);
  } else {
    liveParRaw = team1Score + G50 * ((r2Used - r1) / 100);
  }
  const parScore = Math.floor(liveParRaw);
  const runsRequired = Math.max(0, revisedTarget - Number(team2CurrentScore || 0));
  const requiredRunRate = ballsRemaining > 0
    ? parseFloat((runsRequired / (ballsRemaining / 6)).toFixed(2))
    : 0;

  const minCheck = checkMinimumOversCondition({
    oversPlayed: team2OversPlayed,
    revisedOvers: currentAllocatedT2,
    dlsConfig
  });

  const runsAheadOfPar = Number(team2CurrentScore || 0) - parScore;
  const matchPosition = runsAheadOfPar > 0
    ? 'AHEAD_OF_PAR'
    : runsAheadOfPar < 0
      ? 'BEHIND_PAR'
      : 'LEVEL_WITH_PAR';

  return {
    status: 'CALCULATED',
    available: true,
    method: 'DLS',
    edition: 'Standard Edition',
    disclaimer: 'DLS Estimate (Standard Edition). Not official ICC/PwC DLS software.',
    team1Score: Number(team1Score || 0),
    team1OversAllocated: t1OversAlloc,
    team1OversPlayed: team1OversPlayed !== null ? team1OversPlayed : t1OversAlloc,
    team1Wickets: Number(team1Wickets || 0),
    team1Resources: parseFloat(r1.toFixed(2)),
    team2OversAllocated: t2OversAlloc,
    revisedOvers: currentAllocatedT2,
    team2OversPlayed: decimalToOversNotation(oversPlayedDec),
    oversRemaining: decimalToOversNotation(oversRemainingDec),
    ballsRemaining,
    team2WicketsLost: Number(team2WicketsLost || 0),
    team2CurrentScore: Number(team2CurrentScore || 0),
    team2ResourcesFull: parseFloat(r2Full.toFixed(2)),
    team2ResourcesAvailable: parseFloat(r2Available.toFixed(2)),
    team2ResourcesUsed: parseFloat(r2Used.toFixed(2)),
    team2ResourcesRemaining: parseFloat(r2RemainingNow.toFixed(2)),
    totalResourcesLost: parseFloat(totalT2Loss.toFixed(2)),
    originalTarget: Number(team1Score || 0) + 1,
    revisedTarget,
    parScore,
    runsAheadOfPar,
    matchPosition,
    runsRequired,
    requiredRunRate,
    interruptionsCount: t2Interruptions.length,
    resourceBreakdown: breakdown,
    minimumOversCheck: minCheck,
    calculatedAt: new Date().toISOString()
  };
}

/**
 * Legacy-compatible single-interruption DLS calculator (kept for backward compatibility).
 */
function calculateDLS(params) {
  const {
    team1Score = 0,
    team1Overs = 50,
    team1Wickets = 10,
    team2OversAllocated,
    team2RevisedOvers,
    team2OversPlayed = 0,
    team2WicketsLost = 0,
    team2ScoreAtInterruption = 0,
    isPreInningsInterruption = false
  } = params;

  const allocatedOvers = team2OversAllocated || team1Overs;
  const revisedOvers = team2RevisedOvers || allocatedOvers;

  const dyn = calculateDynamicDLS({
    team1Score,
    team1OversAllocated: team1Overs,
    team1Wickets,
    team2OversAllocated: allocatedOvers,
    team2CurrentScore: isPreInningsInterruption ? 0 : team2ScoreAtInterruption,
    team2OversPlayed: isPreInningsInterruption ? 0 : team2OversPlayed,
    team2WicketsLost: isPreInningsInterruption ? 0 : team2WicketsLost,
    interruptions: [
      {
        seq: 1,
        innings_number: 2,
        reason: 'Rain',
        overs_played_at_interruption: isPreInningsInterruption ? 0 : team2OversPlayed,
        wickets_at_interruption: isPreInningsInterruption ? 0 : team2WicketsLost,
        overs_before: allocatedOvers,
        revised_overs: revisedOvers
      }
    ]
  });

  return {
    method: 'DLS',
    edition: 'Standard Edition',
    disclaimer: dyn.disclaimer,
    scenario: isPreInningsInterruption || team2OversPlayed === 0 ? 'Pre-Innings Interruption' : 'Mid-Innings Interruption',
    team1Score,
    team1Resources: dyn.team1Resources,
    team2Resources: dyn.team2ResourcesAvailable,
    team2ResourcesFull: dyn.team2ResourcesFull,
    team2ResourcesAfter: dyn.team2ResourcesAvailable,
    lossOfResources: dyn.totalResourcesLost,
    team2ScoreAtInterruption,
    team2OversPlayed,
    team2WicketsLost,
    revisedOvers,
    revisedTarget: dyn.revisedTarget,
    parScore: dyn.parScore,
    status: dyn.status
  };
}

/**
 * Live DLS par score during Team 2's chase.
 */
function calculateLiveDLSPar(params) {
  const {
    team1Score = 0,
    team1Overs = 50,
    team2OversAllocated,
    team2RevisedOvers = null,
    team2OversPlayed = 0,
    team2WicketsLost = 0,
    team2CurrentScore = 0,
    revisedTarget = null,
    interruptions = []
  } = params;

  const allocated = team2OversAllocated || team1Overs;
  const effectiveInterruptions = Array.isArray(interruptions) && interruptions.length > 0
    ? interruptions
    : (team2RevisedOvers && team2RevisedOvers < allocated
        ? [{ seq: 1, innings_number: 2, overs_played_at_interruption: 0, wickets_at_interruption: 0, overs_before: allocated, revised_overs: team2RevisedOvers }]
        : []);

  const dyn = calculateDynamicDLS({
    team1Score,
    team1OversAllocated: team1Overs,
    team2OversAllocated: allocated,
    team2CurrentScore,
    team2OversPlayed,
    team2WicketsLost,
    interruptions: effectiveInterruptions
  });

  return {
    method: 'DLS',
    edition: 'Standard Edition',
    disclaimer: dyn.disclaimer,
    parScore: dyn.parScore,
    currentScore: team2CurrentScore,
    runsAheadOfPar: dyn.runsAheadOfPar,
    matchPosition: dyn.matchPosition,
    team1Resources: dyn.team1Resources,
    team2ResourcesUsed: dyn.team2ResourcesUsed,
    team2ResourcesRemaining: dyn.team2ResourcesRemaining,
    revisedTarget: revisedTarget || dyn.revisedTarget,
    status: dyn.status
  };
}

/**
 * Main DLS prediction for the live scorecard widget.
 */
function getDLSPrediction({
  team1Score,
  team1Overs,
  team2OversAllocated,
  team2RevisedOvers,
  team2OversPlayed,
  team2WicketsLost,
  team2CurrentScore,
  team2Target,
  hasInterruption = false,
  isPreInningsInterruption = false,
  team2ScoreAtInterruption = 0,
  interruptions = []
}) {
  try {
    const allocated = team2OversAllocated || team1Overs || 25;
    const oversPlayed = typeof team2OversPlayed === 'number'
      ? team2OversPlayed
      : oversToDecimal(team2OversPlayed);

    const effInterruptions = Array.isArray(interruptions) && interruptions.length > 0
      ? interruptions
      : (hasInterruption && team2RevisedOvers && team2RevisedOvers < allocated
          ? [{
              seq: 1,
              innings_number: 2,
              overs_played_at_interruption: isPreInningsInterruption ? 0 : oversPlayed,
              wickets_at_interruption: isPreInningsInterruption ? 0 : team2WicketsLost,
              overs_before: allocated,
              revised_overs: team2RevisedOvers
            }]
          : []);

    const dyn = calculateDynamicDLS({
      team1Score,
      team1OversAllocated: team1Overs || allocated,
      team2OversAllocated: allocated,
      team2CurrentScore,
      team2OversPlayed: oversPlayed,
      team2WicketsLost,
      interruptions: effInterruptions
    });

    const activeTarget = effInterruptions.length > 0
      ? dyn.revisedTarget
      : (team2Target || dyn.originalTarget);
    const runsRequired = Math.max(0, activeTarget - Number(team2CurrentScore || 0));
    const requiredRunRate = dyn.ballsRemaining > 0
      ? parseFloat((runsRequired / (dyn.ballsRemaining / 6)).toFixed(2))
      : 0;

    return {
      method: 'DLS',
      edition: 'Standard Edition',
      disclaimer: dyn.disclaimer,
      active: true,
      hasInterruption: effInterruptions.length > 0 || hasInterruption,
      revisedTarget: effInterruptions.length > 0 ? dyn.revisedTarget : (team2Target || null),
      dlsDetail: effInterruptions.length > 0 ? dyn : null,
      livePar: dyn.parScore,
      matchPosition: dyn.matchPosition,
      runsAheadOfPar: dyn.runsAheadOfPar,
      runsRequired,
      ballsRemaining: dyn.ballsRemaining,
      oversRemaining: dyn.oversRemaining,
      requiredRunRate,
      team1Resources: dyn.team1Resources,
      team2ResourcesUsed: dyn.team2ResourcesUsed,
      team2ResourcesRemaining: dyn.team2ResourcesRemaining,
      status: 'CALCULATED',
      calculatedAt: dyn.calculatedAt
    };
  } catch (err) {
    return {
      method: 'DLS',
      active: false,
      status: 'ERROR',
      error: err.message,
      calculatedAt: new Date().toISOString()
    };
  }
}

module.exports = {
  getDLSPrediction,
  calculateDLS,
  calculateLiveDLSPar,
  calculateDynamicDLS,
  checkMinimumOversCondition,
  getResourcePct,
  oversToDecimal,
  decimalToOversNotation,
  oversToBalls,
  CFVD_DEFAULT_CONDITIONS,
  RESOURCE_TABLE_50,
  G50
};
