/**
 * tests/test_rating_formula_v2.js
 * Phase 3 V2 Verification:
 * - Asserts RATING_FORMULA_VERSION === 2
 * - Runs all 7 worked cases (a-g) + guard cases and prints Before (V1) vs After (V2)
 * - Runs a DRY-RUN (NO DB WRITES) recalculation over the 6 completed matches with the 3i guard on
 *   and prints player ratings Before (V1 dry-run) vs After (V2 + guard)
 */

const assert = require('assert');
const db = require('../config/db');
const playerRatingService = require('../services/playerRatingService');
const { RATING_FORMULA_VERSION } = require('../config/ratingBenchmarks');

assert.strictEqual(RATING_FORMULA_VERSION, 2, 'RATING_FORMULA_VERSION must be 2');

function oversToBalls(oversVal, ballsVal) {
  const b = Number(ballsVal || 0);
  if (Number.isFinite(b) && b > 0) return b;
  const ov = Number(oversVal || 0);
  if (!Number.isFinite(ov) || ov <= 0) return 0;
  return Math.floor(ov) * 6 + Math.round((ov - Math.floor(ov)) * 10);
}

async function run() {
  console.log('\n=== PHASE 3: V2 FORMULA TESTS (BEFORE V1 VS AFTER V2) ===\n');

  const cases = [
    {
      name: '(a) T20 45*(30) 6x4 won',
      v1: { bat: 8.0, bowl: null, field: null, impact: 7.3, overall: 7.9, role: 'BATSMAN' },
      input: {
        battingStats: { runs: 45, balls: 30, fours: 6, sixes: 0, is_out: false },
        matchContext: { team_won: true },
        role: 'BATSMAN',
        format: 'T20'
      }
    },
    {
      name: '(b) T20 0(1) NO, 4ov 1/22, 2c',
      v1: { bat: null, bowl: 6.0, field: 8.6, impact: 5.0, overall: 6.4, role: 'BOWLER' },
      input: {
        battingStats: { runs: 0, balls: 1, fours: 0, sixes: 0, is_out: false },
        bowlingStats: { overs: 4, balls_bowled: 24, wickets: 1, runs_conceded: 22, maidens: 0 },
        fieldingStats: { catches: 2, direct_hit_run_outs: 0, assisted_run_outs: 0, stumpings: 0 },
        matchContext: { team_won: false },
        role: 'BOWLER',
        format: 'T20'
      }
    },
    {
      name: '(c) MULTI_DAY 120(210), 2w 3.0econ',
      v1: { bat: 7.7, bowl: 6.7, field: null, impact: 7.8, overall: 7.7, role: 'ALL_ROUNDER' },
      input: {
        battingStats: { runs: 120, balls: 210, fours: 0, sixes: 0, is_out: true, innings_batted: 1 },
        bowlingStats: { overs: 10, balls_bowled: 60, wickets: 2, runs_conceded: 30, maidens: 0 },
        matchContext: { team_won: false },
        role: 'ALL_ROUNDER',
        format: 'MULTI_DAY'
      }
    },
    {
      name: '(d) T10 20*(6,3x6), 1ov 0/20',
      v1: { bat: 8.2, bowl: 3.2, field: null, impact: 5.8, overall: 5.7, role: 'ALL_ROUNDER' },
      input: {
        battingStats: { runs: 20, balls: 6, fours: 0, sixes: 3, is_out: false },
        bowlingStats: { overs: 1, balls_bowled: 6, wickets: 0, runs_conceded: 20, maidens: 0 },
        matchContext: { team_won: false },
        role: 'BATSMAN',
        format: 'T10'
      }
    },
    {
      name: '(e) Batsman DNB, 1c, won',
      v1: { bat: null, bowl: null, field: 6.8, impact: 6.5, overall: 6.8, role: 'BATSMAN' },
      input: {
        battingStats: null,
        bowlingStats: null,
        fieldingStats: { catches: 1, direct_hit_run_outs: 0, assisted_run_outs: 0, stumpings: 0 },
        matchContext: { team_won: true },
        role: 'BATSMAN',
        format: 'T20'
      }
    },
    {
      name: '(f) T20 20*(6,3x6), 1ov 0/20',
      v1: { bat: 7.5, bowl: 3.1, field: null, impact: 5.8, overall: 5.4, role: 'ALL_ROUNDER' },
      input: {
        battingStats: { runs: 20, balls: 6, fours: 0, sixes: 3, is_out: false },
        bowlingStats: { overs: 1, balls_bowled: 6, wickets: 0, runs_conceded: 20, maidens: 0 },
        matchContext: { team_won: false },
        role: 'BATSMAN',
        format: 'T20'
      }
    },
    {
      name: '(g-duck) Bowler 1/22, 2c, 0(1) OUT',
      v1: { bat: 1.8, bowl: 6.0, field: 8.6, impact: 5.0, overall: 4.6, role: 'ALL_ROUNDER' },
      input: {
        battingStats: { runs: 0, balls: 1, fours: 0, sixes: 0, is_out: true },
        bowlingStats: { overs: 4, balls_bowled: 24, wickets: 1, runs_conceded: 22, maidens: 0 },
        fieldingStats: { catches: 2, direct_hit_run_outs: 0, assisted_run_outs: 0, stumpings: 0 },
        matchContext: { team_won: false },
        role: 'BOWLER',
        format: 'T20'
      }
    },
    {
      name: '(g-no) Bowler 1/22, 2c, 0*(1) NO',
      v1: { bat: null, bowl: 6.0, field: 8.6, impact: 5.0, overall: 6.4, role: 'BOWLER' },
      input: {
        battingStats: { runs: 0, balls: 1, fours: 0, sixes: 0, is_out: false },
        bowlingStats: { overs: 4, balls_bowled: 24, wickets: 1, runs_conceded: 22, maidens: 0 },
        fieldingStats: { catches: 2, direct_hit_run_outs: 0, assisted_run_outs: 0, stumpings: 0 },
        matchContext: { team_won: false },
        role: 'BOWLER',
        format: 'T20'
      }
    }
  ];

  const comparison = [];
  for (const c of cases) {
    const v2 = playerRatingService.calculateMatchRating(c.input);
    comparison.push({
      case: c.name,
      v1_bat: c.v1.bat,
      v2_bat: v2.batting_rating,
      v1_bowl: c.v1.bowl,
      v2_bowl: v2.bowling_rating,
      v1_imp: c.v1.impact,
      v2_imp: v2.impact_rating,
      v1_ov: c.v1.overall,
      v2_ov: v2.overall_rating
    });
  }
  console.table(comparison);

  // Key V2 invariants assertions:
  const dV2 = playerRatingService.calculateMatchRating(cases[3].input);
  const eV2 = playerRatingService.calculateMatchRating(cases[4].input);
  const fV2 = playerRatingService.calculateMatchRating(cases[5].input);
  const gDuckV2 = playerRatingService.calculateMatchRating(cases[6].input);
  const gNoV2 = playerRatingService.calculateMatchRating(cases[7].input);
  assert.strictEqual(eV2.overall_rating, null, '3b: DNB+DNBowl non-WK must yield overall_rating=null');
  assert.ok(Math.abs(gNoV2.overall_rating - gDuckV2.overall_rating) <= 0.5, '3a: Golden duck swing must be <= 0.5');
  assert.ok(fV2.overall_rating >= 6.5, '3a: 1-over part-timer must not crash T20 batsman rating');
  assert.ok(dV2.overall_rating >= 6.0, '3a: 1-over part-timer must not crash T10 batsman rating');

  // 3b exception: WICKETKEEPER with fielding gets overall_rating
  const wkDnb = playerRatingService.calculateMatchRating({
    battingStats: null,
    bowlingStats: null,
    fieldingStats: { catches: 2, direct_hit_run_outs: 0, assisted_run_outs: 0, stumpings: 1 },
    matchContext: { team_won: true },
    role: 'WICKETKEEPER',
    format: 'T20'
  });
  assert.ok(wkDnb.overall_rating !== null && wkDnb.fielding_rating === 10.0, '3b/3f: WICKETKEEPER with fielding gets overall_rating');

  // DRY-RUN over the 6 completed matches (NO DB WRITES)
  await db.initDb();
  const completedMatches = await db.models.Match.find({
    status: 'COMPLETED',
    is_abandoned: { $ne: true },
    winner_id: { $nin: ['ABANDONED', 'NO_RESULT', 'CANCELLED'] }
  }).lean();
  const matchIds = completedMatches.map(m => m.id);
  const [inningsList, batters, bowlers, dismissals, dotAgg, players] = await Promise.all([
    db.models.Innings.find({ match_id: { $in: matchIds } }).lean(),
    db.models.InningsBatter.find({}).lean(),
    db.models.InningsBowler.find({}).lean(),
    db.models.Delivery.find({ match_id: { $in: matchIds }, dismissal_type: { $in: ['CAUGHT', 'CAUGHT_AND_BOWLED', 'RUN_OUT', 'STUMPED'] } }).lean(),
    db.models.Delivery.aggregate([
      { $match: { match_id: { $in: matchIds }, is_legal_delivery: true } },
      {
        $group: {
          _id: { match_id: '$match_id', bowler_id: '$bowler_id' },
          totalLegal: { $sum: 1 },
          dotBalls: {
            $sum: {
              $cond: [
                {
                  $eq: [
                    {
                      $add: [
                        {
                          $cond: [
                            { $in: [{ $toUpper: { $ifNull: ['$extra_type', 'NONE'] } }, ['BYE', 'BYES', 'B', 'LEG_BYE', 'LEGBYE', 'LEG_BYES', 'LB']] },
                            { $ifNull: ['$runs_batter', 0] },
                            { $ifNull: ['$runs_batter', { $ifNull: ['$total_runs', 0] }] }
                          ]
                        },
                        {
                          $cond: [
                            { $in: [{ $toUpper: { $ifNull: ['$extra_type', 'NONE'] } }, ['WIDE', 'WIDES', 'WD', 'NO_BALL', 'NOBALL', 'NB']] },
                            { $ifNull: ['$runs_extras', { $ifNull: ['$extras', 0] }] },
                            0
                          ]
                        }
                      ]
                    },
                    0
                  ]
                },
                1,
                0
              ]
            }
          }
        }
      }
    ]),
    db.models.Player.find({}).select('id name role team_id').lean()
  ]);

  const playerDocMap = new Map();
  for (const pd of players) {
    if (pd.id) playerDocMap.set(pd.id, pd);
    if (pd.name) playerDocMap.set(pd.name, pd);
  }
  const innToMatch = new Map(inningsList.map(i => [i.id, i.match_id]));
  const dotMap = new Map(dotAgg.map(d => [`${d._id.match_id}::${d._id.bowler_id}`, d]));

  const dryRunSummary = [];
  for (const m of completedMatches) {
    const mInns = inningsList.filter(i => i.match_id === m.id);
    const innMap = new Map(mInns.map(i => [i.id, i]));
    const teamRuns = new Map();
    for (const inn of mInns) {
      if (inn.batting_team_id) teamRuns.set(inn.batting_team_id, (teamRuns.get(inn.batting_team_id) || 0) + Number(inn.total_runs || 0));
    }
    const mBat = batters.filter(b => (b.match_id || innToMatch.get(b.innings_id)) === m.id);
    const mBowl = bowlers.filter(bw => (bw.match_id || innToMatch.get(bw.innings_id)) === m.id);
    const mDis = dismissals.filter(d => d.match_id === m.id);

    const fieldingMap = {};
    for (const del of mDis) {
      const fId = del.fielder_id || del.assist_fielder_id;
      if (!fId) continue;
      if (!fieldingMap[fId]) fieldingMap[fId] = { catches: 0, direct_hit_run_outs: 0, assisted_run_outs: 0, stumpings: 0 };
      if (del.dismissal_type === 'CAUGHT' || del.dismissal_type === 'CAUGHT_AND_BOWLED') fieldingMap[fId].catches++;
      else if (del.dismissal_type === 'RUN_OUT') {
        if (del.assist_fielder_id && del.assist_fielder_id === fId) fieldingMap[fId].assisted_run_outs++;
        else fieldingMap[fId].direct_hit_run_outs++;
      } else if (del.dismissal_type === 'STUMPED') fieldingMap[fId].stumpings++;
    }

    const playerTeamMap = new Map();
    const batByP = new Map();
    for (const b of mBat) {
      if (!b.player_id) continue;
      const inn = innMap.get(b.innings_id);
      if (inn?.batting_team_id) playerTeamMap.set(b.player_id, inn.batting_team_id);
      const prev = batByP.get(b.player_id);
      if (!prev) batByP.set(b.player_id, { ...b, innings_batted: 1 });
      else {
        prev.runs = Number(prev.runs || 0) + Number(b.runs || 0);
        prev.balls = Number(prev.balls || 0) + Number(b.balls || 0);
        prev.fours = Number(prev.fours || 0) + Number(b.fours || 0);
        prev.sixes = Number(prev.sixes || 0) + Number(b.sixes || 0);
        prev.innings_batted += 1;
        prev.is_out = Boolean(prev.is_out) || Boolean(b.is_out);
      }
    }

    const bowlByP = new Map();
    for (const bw of mBowl) {
      if (!bw.player_id) continue;
      const inn = innMap.get(bw.innings_id);
      if (inn?.bowling_team_id && !playerTeamMap.has(bw.player_id)) playerTeamMap.set(bw.player_id, inn.bowling_team_id);
      const bCount = oversToBalls(bw.overs, bw.balls);
      const prev = bowlByP.get(bw.player_id);
      if (!prev) bowlByP.set(bw.player_id, { ...bw, balls: bCount });
      else {
        prev.wickets = Number(prev.wickets || 0) + Number(bw.wickets || 0);
        prev.runs_conceded = Number(prev.runs_conceded || 0) + Number(bw.runs_conceded || 0);
        prev.maidens = Number(prev.maidens || 0) + Number(bw.maidens || 0);
        prev.balls = Number(prev.balls || 0) + bCount;
      }
    }

    for (const [pId, bw] of bowlByP.entries()) {
      const d = dotMap.get(`${m.id}::${pId}`);
      if (d && d.totalLegal > 0) { bw.dot_balls = d.dotBalls; bw.has_delivery_dots = true; }
      else bw.has_delivery_dots = false;
    }

    const pIds = new Set([...batByP.keys(), ...bowlByP.keys(), ...Object.keys(fieldingMap)]);
    for (const pId of pIds) {
      const bStat = batByP.get(pId) || null;
      const bwStat = bowlByP.get(pId) || null;
      const fStat = fieldingMap[pId] || null;
      const didBat = Boolean(bStat && (Number(bStat.balls || 0) >= 6 || Number(bStat.runs || 0) >= 10 || bStat.is_out));
      const didBowl = Boolean(bwStat && (Number(bwStat.overs || 0) > 0 || Number(bwStat.balls || 0) > 0));
      const didField = Boolean(fStat && ((fStat.catches || 0) + (fStat.direct_hit_run_outs || 0) + (fStat.assisted_run_outs || 0) + (fStat.stumpings || 0)) > 0);
      if (!didBat && !didBowl && !didField) continue;

      const pDoc = playerDocMap.get(pId) || null;
      const role = pDoc?.role || (didBowl && !didBat ? 'BOWLER' : (didBat && didBowl ? 'ALL_ROUNDER' : 'BATSMAN'));
      const playerName = pDoc?.name || bStat?.player_name || bwStat?.player_name || pId;
      const matchTeamId = playerTeamMap.get(pId) || pDoc?.team_id || null;
      const isWinner = Boolean(matchTeamId && matchTeamId === m.winner_id);
      const isPOTM = m.player_of_the_match === pId || m.player_of_the_match === playerName;

      const res = playerRatingService.calculateMatchRating({
        battingStats: didBat ? bStat : null,
        bowlingStats: didBowl ? bwStat : null,
        fieldingStats: didField ? fStat : null,
        matchContext: {
          match_id: m.id,
          player_id: pId,
          team_total_runs: (matchTeamId && teamRuns.get(matchTeamId)) || 0,
          overs_per_side: m.overs_per_side || null,
          team_won: isWinner,
          player_of_the_match: Boolean(isPOTM)
        },
        role,
        format: m.match_type || 'T20'
      });

      dryRunSummary.push({
        match: m.id,
        player: playerName,
        role: res.role,
        bat: res.batting_rating,
        bowl: res.bowling_rating,
        field: res.fielding_rating,
        imp: res.impact_rating,
        v2_overall: res.overall_rating,
        dq_flag: res.data_quality_flag
      });
    }
  }

  console.log('\n=== DRY-RUN OVER 6 COMPLETED MATCHES (V2 + DATA QUALITY GUARD ON, NO DB WRITES) ===');
  console.table(dryRunSummary);
  console.log(`Total evaluated=${dryRunSummary.length}, flagged=${dryRunSummary.filter(r => r.dq_flag).length}, null_overall=${dryRunSummary.filter(r => r.v2_overall === null).length}`);

  process.exit(0);
}

run().catch((err) => {
  console.error('V2 test failed:', err);
  process.exit(1);
});

