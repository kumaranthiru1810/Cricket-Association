/**
 * scripts/report_test_data.js
 * Phase 3k: READ-ONLY report of suspected test/dummy matches.
 * Does NOT delete or modify anything in MongoDB.
 */

const db = require('../config/db');
const { FORMAT_BENCHMARKS, DATA_QUALITY_LIMITS } = require('../config/ratingBenchmarks');
const { isTestMatch } = require('../utils/ratingHelpers');

function oversToBalls(oversVal, ballsVal) {
  const b = Number(ballsVal || 0);
  if (Number.isFinite(b) && b > 0) return b;
  const ov = Number(oversVal || 0);
  if (!Number.isFinite(ov) || ov <= 0) return 0;
  return Math.floor(ov) * 6 + Math.round((ov - Math.floor(ov)) * 10);
}

async function run() {
  await db.initDb();

  const [matches, inningsList, batters, bowlers, pmrRows] = await Promise.all([
    db.models.Match.find({}).select('id status match_type overs_per_side tournament_name').lean(),
    db.models.Innings.find({}).select('id match_id total_runs').lean(),
    db.models.InningsBatter.find({}).lean(),
    db.models.InningsBowler.find({}).lean(),
    db.models.PlayerMatchRating.find({}).select('match_id player_id').lean()
  ]);

  const matchMap = new Map(matches.map(m => [m.id, m]));
  const innToMatch = new Map(inningsList.map(i => [i.id, i.match_id]));
  const innTotalRuns = new Map(inningsList.map(i => [i.id, Number(i.total_runs || 0)]));

  const flagged = new Map();
  const addFlag = (matchId, status, reason) => {
    if (!flagged.has(matchId)) flagged.set(matchId, { match_id: matchId, status: status || 'MISSING_MATCH', reasons: new Set() });
    flagged.get(matchId).reasons.add(reason);
  };

  for (const m of matches) {
    if (isTestMatch(m)) {
      addFlag(m.id, m.status, 'TEST/DEMO keyword in match id or tournament name');
    }
  }

  for (const r of pmrRows) {
    const m = matchMap.get(r.match_id);
    if (!m) {
      addFlag(r.match_id, 'NOT_IN_MATCHES', 'Orphaned PlayerMatchRating row (no Match doc)');
    } else if (String(m.status || '').toUpperCase() !== 'COMPLETED') {
      addFlag(r.match_id, m.status, `Orphaned PlayerMatchRating row while Match status=${m.status}`);
    }
  }

  for (const b of batters) {
    const mId = b.match_id || innToMatch.get(b.innings_id);
    const m = matchMap.get(mId);
    if (!m) continue;
    const fmt = (m.match_type || 'T20').toUpperCase().replace(/[\s-]/g, '_');
    const bm = FORMAT_BENCHMARKS[fmt] || FORMAT_BENCHMARKS.T20;
    const oversLimit = Number(m.overs_per_side || bm.standardOvers || 20);
    const balls = Number(b.balls || 0);
    const runs = Number(b.runs || 0);
    const fours = Number(b.fours || 0);
    const sixes = Number(b.sixes || 0);
    const tRuns = innTotalRuns.get(b.innings_id) || 0;

    if (fmt !== 'MULTI_DAY' && balls > oversLimit * 6) addFlag(m.id, m.status, `Guard: batter balls ${balls} > ${oversLimit * 6}`);
    if (runs > DATA_QUALITY_LIMITS.MAX_RUNS_PER_BALL * balls + DATA_QUALITY_LIMITS.BATTER_EXTRA_RUNS_TOLERANCE) {
      addFlag(m.id, m.status, `Guard: batter ${b.player_name} ${runs}(${balls}) exceeds max runs/ball`);
    }
    if (tRuns > 0 && runs > tRuns) addFlag(m.id, m.status, `Guard: batter ${runs} > innings total ${tRuns}`);
    if (fours * 4 + sixes * 6 > runs) addFlag(m.id, m.status, `Guard: boundary runs > ${runs}`);
  }

  for (const bw of bowlers) {
    const mId = bw.match_id || innToMatch.get(bw.innings_id);
    const m = matchMap.get(mId);
    if (!m) continue;
    const fmt = (m.match_type || 'T20').toUpperCase().replace(/[\s-]/g, '_');
    const bm = FORMAT_BENCHMARKS[fmt] || FORMAT_BENCHMARKS.T20;
    const oversLimit = Number(m.overs_per_side || bm.standardOvers || 20);
    const legalBalls = oversToBalls(bw.overs, bw.balls);
    const rc = Number(bw.runs_conceded || 0);
    const wkts = Number(bw.wickets || 0);

    if (fmt !== 'MULTI_DAY' && legalBalls / 6 > oversLimit) {
      addFlag(m.id, m.status, `Guard: bowler ${bw.player_name} ${(legalBalls / 6).toFixed(1)} ov > ${oversLimit}`);
    }
    if (rc > DATA_QUALITY_LIMITS.MAX_RUNS_PER_BALL * legalBalls + DATA_QUALITY_LIMITS.BOWLER_EXTRA_RUNS_TOLERANCE) {
      addFlag(m.id, m.status, `Guard: bowler runs ${rc} exceeds max per ball`);
    }
    if (wkts > DATA_QUALITY_LIMITS.MAX_WICKETS_PER_MATCH) {
      addFlag(m.id, m.status, `Guard: bowler wickets ${wkts} > 10`);
    }
  }

  console.log('\n=== PHASE 3k: SUSPECTED TEST / DUMMY MATCHES (READ-ONLY) ===');
  console.table([...flagged.values()].map(f => ({
    match_id: f.match_id,
    status: f.status,
    why_flagged: [...f.reasons].join(' | ')
  })));
  process.exit(0);
}

run().catch((err) => {
  console.error('Report failed:', err);
  process.exit(1);
});

