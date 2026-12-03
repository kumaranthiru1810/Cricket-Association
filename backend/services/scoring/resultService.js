/**
 * backend/services/scoring/resultService.js
 * Single source of truth for match result computation and Innings <-> Delivery totals integrity verification.
 */

const db = require('../../config/db');
const { getMaxWicketsForInnings, computeAutoBonusWinner } = require('./deliveryHelpers');

function normalizeTeamsMap(match, teams) {
  const map = {};
  if (match?.team_a_id && match?.team_a_name) {
    map[match.team_a_id] = { id: match.team_a_id, name: match.team_a_name };
  }
  if (match?.team_b_id && match?.team_b_name) {
    map[match.team_b_id] = { id: match.team_b_id, name: match.team_b_name };
  }
  if (Array.isArray(teams)) {
    for (const t of teams) {
      if (t && t.id) map[t.id] = t;
    }
  } else if (teams && typeof teams === 'object') {
    for (const [k, v] of Object.entries(teams)) {
      if (v && typeof v === 'object') {
        const id = v.id || k;
        map[id] = v;
      }
    }
  }
  return map;
}

/**
 * Single source of truth for computing official cricket match result.
 * @param {object} match
 * @param {object} innings1
 * @param {object} innings2
 * @param {object|Array} [teams]
 * @returns {{ winner_id: string, result_summary: string, margin_type: string, margin: number, super_over_needed: boolean }}
 */
function computeMatchResult(match = {}, innings1 = null, innings2 = null, teams = null) {
  if (!innings1 && !innings2) {
    return {
      winner_id: 'NO_RESULT',
      result_summary: 'No Result',
      margin_type: 'NO_RESULT',
      margin: 0,
      super_over_needed: false
    };
  }

  const teamMap = normalizeTeamsMap(match, teams);
  const team1Id = innings1?.batting_team_id || match?.team_a_id || null;
  const team2Id = innings2?.batting_team_id || innings1?.bowling_team_id || match?.team_b_id || null;
  const team1Name = (team1Id && teamMap[team1Id]?.name) || 'Team 1';
  const team2Name = (team2Id && teamMap[team2Id]?.name) || 'Team 2';

  const inn1Runs = Number(innings1?.total_runs || 0);
  const inn2Runs = Number(innings2?.total_runs || 0);
  const inn2Wickets = Number(innings2?.wickets || 0);
  const maxWickets2 = getMaxWicketsForInnings(innings2 || { batting_team_id: team2Id }, match);

  // Handle Abandoned / No Result matches
  if (match?.status === 'ABANDONED' || match?.winner_id === 'NO_RESULT') {
    return {
      winner_id: 'NO_RESULT',
      result_summary: match?.result_summary || 'Match Abandoned / No Result',
      margin_type: 'NO_RESULT',
      margin: 0,
      super_over_needed: false
    };
  }

  const isDlsApproved = Boolean(match?.dls?.is_active && match?.dls?.approval_status === 'APPROVED');
  const dlsSuffix = isDlsApproved ? ' (DLS method)' : '';

  // Use explicit DLS/revised target when set; otherwise standard target is inn1Runs + 1
  const explicitTarget = Number(innings2?.target || match?.revised_target || match?.target_runs || 0);
  const effectiveTarget = explicitTarget > 0 ? explicitTarget : (inn1Runs + 1);
  const parScore = (isDlsApproved && match?.dls?.live_par?.par_score !== undefined && !innings2?.is_completed)
    ? Number(match.dls.live_par.par_score)
    : (effectiveTarget - 1);

  // Chasing team achieved target
  if (innings2 && inn2Runs >= effectiveTarget) {
    const wicketsMargin = Math.max(0, maxWickets2 - inn2Wickets);
    return {
      winner_id: team2Id || 'NO_RESULT',
      result_summary: `${team2Name} won by ${wicketsMargin} wicket${wicketsMargin === 1 ? '' : 's'}${dlsSuffix}`,
      margin_type: isDlsApproved ? 'DLS_WICKETS' : 'WICKETS',
      margin: wicketsMargin,
      super_over_needed: false
    };
  }

  // Completed 2nd innings (overs finished, all out, or forced match end)
  const runsDiff = parScore - inn2Runs;
  if (runsDiff > 0) {
    return {
      winner_id: team1Id || 'NO_RESULT',
      result_summary: `${team1Name} won by ${runsDiff} run${runsDiff === 1 ? '' : 's'}${dlsSuffix}`,
      margin_type: isDlsApproved ? 'DLS_RUNS' : 'RUNS',
      margin: runsDiff,
      super_over_needed: false
    };
  }

  if (runsDiff === 0) {
    return {
      winner_id: 'TIE',
      result_summary: `Match Tied${dlsSuffix}`,
      margin_type: isDlsApproved ? 'DLS_TIE' : 'TIE',
      margin: 0,
      super_over_needed: !isDlsApproved
    };
  }

  // Fallback if inn2Runs > parScore
  const wicketsMargin = Math.max(0, maxWickets2 - inn2Wickets);
  return {
    winner_id: team2Id || 'NO_RESULT',
    result_summary: `${team2Name} won by ${wicketsMargin} wicket${wicketsMargin === 1 ? '' : 's'}${dlsSuffix}`,
    margin_type: isDlsApproved ? 'DLS_WICKETS' : 'WICKETS',
    margin: wicketsMargin,
    super_over_needed: false
  };
}

/**
 * Verify that Innings totals match the sum of Delivery records for a match.
 * Repairs desynced Innings totals from Delivery records and recomputes Match result if needed.
 * Logs mismatches to AuditLog so admins can inspect them.
 */
async function verifyInningsTotals(matchId, { repair = true, logAudit = true } = {}) {
  await db.initDb();
  const match = await db.models.Match.findOne({ id: matchId });
  if (!match) {
    return { matchId, ok: true, mismatches: [], repaired: false };
  }

  const inningsList = await db.models.Innings.find({ match_id: matchId }).sort({ innings_number: 1 });
  const mismatches = [];
  let repaired = false;

  for (const inn of inningsList) {
    const deliveries = await db.models.Delivery.find({ innings_id: inn.id }).lean();
    let sumRuns = 0;
    let sumWickets = 0;
    let legalBalls = 0;
    let wides = 0;
    let noBalls = 0;
    let byes = 0;
    let legByes = 0;

    for (const d of deliveries) {
      const rb = Number(d.runs_batter || 0);
      const re = Number(d.runs_extras || 0);
      const tr = d.total_runs !== undefined && d.total_runs !== null ? Number(d.total_runs) : (rb + re);
      sumRuns += tr;
      if (d.wicket || d.is_wicket) sumWickets += 1;
      const ex = String(d.extra_type || 'NONE').toUpperCase();
      const isLegal = d.is_legal_delivery !== undefined
        ? Boolean(d.is_legal_delivery)
        : (ex !== 'WIDE' && ex !== 'NO_BALL');
      if (isLegal) legalBalls += 1;
      if (ex === 'WIDE') wides += re;
      else if (ex === 'NO_BALL') noBalls += re;
      else if (ex === 'BYE') byes += re;
      else if (ex === 'LEG_BYE') legByes += re;
    }

    const calcOvers = Math.floor(legalBalls / 6);
    const calcBalls = legalBalls % 6;
    const storedLegalBalls = (Number(inn.overs || 0) * 6) + Number(inn.balls || 0);
    const storedRuns = Number(inn.total_runs || 0);
    const storedWickets = Number(inn.wickets || 0);

    if (storedRuns !== sumRuns || storedWickets !== sumWickets || storedLegalBalls !== legalBalls) {
      const mismatch = {
        matchId,
        inningsId: inn.id,
        inningsNumber: inn.innings_number,
        stored: { total_runs: storedRuns, wickets: storedWickets, legal_balls: storedLegalBalls, overs: inn.overs, balls: inn.balls },
        computed: { total_runs: sumRuns, wickets: sumWickets, legal_balls: legalBalls, overs: calcOvers, balls: calcBalls }
      };
      mismatches.push(mismatch);
      console.error('❌ [INNINGS TOTALS MISMATCH]', JSON.stringify(mismatch));

      if (repair) {
        inn.total_runs = sumRuns;
        inn.wickets = sumWickets;
        inn.overs = calcOvers;
        inn.balls = calcBalls;
        inn.extras = {
          wides,
          no_balls: noBalls,
          byes,
          leg_byes: legByes,
          total: wides + noBalls + byes + legByes
        };
        await inn.save();
        repaired = true;
      }

      if (logAudit && db.models.AuditLog) {
        try {
          await db.models.AuditLog.create({
            id: `AUD-INT-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
            action: 'INNINGS_TOTALS_MISMATCH',
            entity_type: 'MATCH',
            entity_id: matchId,
            actor_id: 'SYSTEM_INTEGRITY',
            actor_role: 'SYSTEM',
            details: JSON.stringify(mismatch),
            created_at: new Date()
          });
        } catch (_e) {}
      }
    }
  }

  if (repaired && inningsList.length >= 1) {
    const freshInnings = await db.models.Innings.find({ match_id: matchId }).sort({ innings_number: 1 }).lean();
    const inn1 = freshInnings.find((i) => i.innings_number === 1) || freshInnings[0];
    const inn2 = freshInnings.find((i) => i.innings_number === 2) || null;
    const teamIds = [match.team_a_id, match.team_b_id, inn1?.batting_team_id, inn2?.batting_team_id].filter(Boolean);
    const teamDocs = await db.models.Team.find({ id: { $in: teamIds } }, 'id name').lean();

    const updateFields = {};
    if (inn1) {
      const s1 = `${inn1.total_runs}/${inn1.wickets} (${inn1.overs}.${inn1.balls} Ov)`;
      if (inn1.batting_team_id === match.team_a_id) updateFields.score_a = s1;
      else updateFields.score_b = s1;
    }
    if (inn2) {
      const s2 = `${inn2.total_runs}/${inn2.wickets} (${inn2.overs}.${inn2.balls} Ov)`;
      if (inn2.batting_team_id === match.team_a_id) updateFields.score_a = s2;
      else updateFields.score_b = s2;
    }

    if (match.status === 'COMPLETED' && inn1 && inn2) {
      const res = computeMatchResult(match, inn1, inn2, teamDocs);
      updateFields.winner_id = res.winner_id;
      updateFields.result_summary = res.result_summary;
      updateFields.bonus_point_winner = (res.winner_id && res.winner_id !== 'TIE' && res.winner_id !== 'NO_RESULT')
        ? computeAutoBonusWinner(match, inn1, inn2, res.winner_id)
        : false;
    }
    if (Object.keys(updateFields).length > 0) {
      await db.models.Match.updateOne({ id: matchId }, { $set: updateFields });
    }
  }

  return {
    matchId,
    ok: mismatches.length === 0,
    mismatches,
    repaired
  };
}

/**
 * Nightly job helper: verify recent/completed matches and return summary of any mismatches found.
 */
async function runNightlyInningsIntegrityCheck({ limit = 100 } = {}) {
  await db.initDb();
  const matches = await db.models.Match.find({ status: { $in: ['COMPLETED', 'LIVE', 'INNINGS_BREAK'] } })
    .sort({ updated_at: -1, created_at: -1 })
    .limit(limit)
    .select('id')
    .lean();

  const allMismatches = [];
  for (const m of matches) {
    const res = await verifyInningsTotals(m.id, { repair: true, logAudit: true });
    if (!res.ok) {
      allMismatches.push(...res.mismatches);
    }
  }
  return {
    checkedMatches: matches.length,
    mismatchesFound: allMismatches.length,
    mismatches: allMismatches
  };
}

module.exports = {
  computeMatchResult,
  verifyInningsTotals,
  runNightlyInningsIntegrityCheck
};

