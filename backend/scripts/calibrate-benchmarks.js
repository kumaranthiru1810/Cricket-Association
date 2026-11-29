/**
 * scripts/calibrate-benchmarks.js
 * Phase 3h: Read-only Calibration Helper.
 * Computes medians over local completed-match data passing the 3i data-quality guard
 * and prints suggested FORMAT_BENCHMARKS values without auto-applying them.
 */

const db = require('../config/db');
const { FORMAT_BENCHMARKS, DATA_QUALITY_LIMITS } = require('../config/ratingBenchmarks');

function median(arr) {
  const vals = arr.filter(v => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!vals.length) return null;
  const mid = Math.floor(vals.length / 2);
  return vals.length % 2 !== 0 ? vals[mid] : Number(((vals[mid - 1] + vals[mid]) / 2).toFixed(2));
}

function oversToBalls(oversVal, ballsVal) {
  const b = Number(ballsVal || 0);
  if (Number.isFinite(b) && b > 0) return b;
  const ov = Number(oversVal || 0);
  if (!Number.isFinite(ov) || ov <= 0) return 0;
  const whole = Math.floor(ov);
  const rem = Math.round((ov - whole) * 10);
  return whole * 6 + rem;
}

async function run() {
  await db.initDb();

  const [matches, inningsList, batters, bowlers, dotAgg] = await Promise.all([
    db.models.Match.find({ status: 'COMPLETED', is_abandoned: { $ne: true } }).lean(),
    db.models.Innings.find({}).select('id match_id total_runs').lean(),
    db.models.InningsBatter.find({}).lean(),
    db.models.InningsBowler.find({}).lean(),
    db.models.Delivery.aggregate([
      { $match: { is_legal_delivery: true } },
      {
        $group: {
          _id: '$match_id',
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
    ])
  ]);

  const matchMap = new Map(matches.map(m => [m.id, m]));
  const innToMatch = new Map(inningsList.map(i => [i.id, i.match_id]));
  const innTotalRuns = new Map(inningsList.map(i => [i.id, Number(i.total_runs || 0)]));
  const dotByMatch = new Map(dotAgg.map(d => [d._id, { totalLegal: d.totalLegal, dotBalls: d.dotBalls }]));

  const formats = ['T20', 'ONE_DAY', 'MULTI_DAY', 'T10', 'CUSTOM'];
  const report = [];

  for (const fmt of formats) {
    const bm = FORMAT_BENCHMARKS[fmt] || FORMAT_BENCHMARKS.T20;

    // Filter batters passing 3i data-quality guard
    const validBat = batters.filter(b => {
      const mId = b.match_id || innToMatch.get(b.innings_id);
      const m = matchMap.get(mId);
      if (!m) return false;
      const mFmt = (m.match_type || 'T20').toUpperCase().replace(/[\s-]/g, '_');
      if (mFmt !== fmt) return false;
      const balls = Number(b.balls || 0);
      const runs = Number(b.runs || 0);
      const fours = Number(b.fours || 0);
      const sixes = Number(b.sixes || 0);
      if (!(balls > 0 || runs > 0 || b.is_out)) return false;
      const oversLimit = Number(m.overs_per_side || bm.standardOvers || 20);
      if (fmt !== 'MULTI_DAY' && balls > oversLimit * 6) return false;
      if (runs > DATA_QUALITY_LIMITS.MAX_RUNS_PER_BALL * balls + DATA_QUALITY_LIMITS.BATTER_EXTRA_RUNS_TOLERANCE) return false;
      const tRuns = innTotalRuns.get(b.innings_id) || 0;
      if (tRuns > 0 && runs > tRuns) return false;
      if (fours * 4 + sixes * 6 > runs) return false;
      return true;
    });

    const validBat10 = validBat.filter(b => Number(b.balls || 0) >= 10);

    // Filter bowlers passing 3i data-quality guard
    const validBowl = bowlers.filter(bw => {
      const mId = bw.match_id || innToMatch.get(bw.innings_id);
      const m = matchMap.get(mId);
      if (!m) return false;
      const mFmt = (m.match_type || 'T20').toUpperCase().replace(/[\s-]/g, '_');
      if (mFmt !== fmt) return false;
      const legalBalls = oversToBalls(bw.overs, bw.balls);
      if (legalBalls <= 0) return false;
      const oversLimit = Number(m.overs_per_side || bm.standardOvers || 20);
      if (fmt !== 'MULTI_DAY' && legalBalls / 6 > oversLimit) return false;
      const rc = Number(bw.runs_conceded || 0);
      const wkts = Number(bw.wickets || 0);
      if (rc > DATA_QUALITY_LIMITS.MAX_RUNS_PER_BALL * legalBalls + DATA_QUALITY_LIMITS.BOWLER_EXTRA_RUNS_TOLERANCE) return false;
      if (wkts > DATA_QUALITY_LIMITS.MAX_WICKETS_PER_MATCH) return false;
      return true;
    });

    const validBowl2Ov = validBowl.filter(bw => oversToBalls(bw.overs, bw.balls) >= 12);
    if (!validBat.length && !validBowl.length) continue;

    const totalLegalBalls = validBowl.reduce((s, bw) => s + oversToBalls(bw.overs, bw.balls), 0);
    const totalWickets = validBowl.reduce((s, bw) => s + Number(bw.wickets || 0), 0);

    let totalDotLegal = 0;
    let totalDots = 0;
    for (const m of matches) {
      if ((m.match_type || 'T20').toUpperCase().replace(/[\s-]/g, '_') === fmt) {
        const d = dotByMatch.get(m.id);
        if (d) {
          totalDotLegal += d.totalLegal;
          totalDots += d.dotBalls;
        }
      }
    }

    report.push({
      format: fmt,
      bat_all_n: validBat.length,
      med_runs_all: median(validBat.map(b => Number(b.runs || 0))),
      med_runs_10b: median(validBat10.map(b => Number(b.runs || 0))),
      med_sr_all: median(validBat.filter(b => b.balls > 0).map(b => Number(((b.runs / b.balls) * 100).toFixed(2)))),
      med_sr_10b: median(validBat10.map(b => Number(((b.runs / b.balls) * 100).toFixed(2)))),
      bowl_2ov_n: validBowl2Ov.length,
      med_econ_2ov: median(validBowl2Ov.map(bw => Number((Number(bw.runs_conceded || 0) / (oversToBalls(bw.overs, bw.balls) / 6)).toFixed(2)))),
      agg_bpw: totalWickets > 0 ? Number((totalLegalBalls / totalWickets).toFixed(2)) : null,
      agg_dot_ratio: totalDotLegal > 0 ? Number((totalDots / totalDotLegal).toFixed(3)) : null
    });
  }

  console.log('\n=== CALIBRATION HELPER (GUARDED COMPLETED MATCHES, NO AUTO-APPLY) ===');
  console.table(report);
  process.exit(0);
}

run().catch((err) => {
  console.error('Calibration helper failed:', err);
  process.exit(1);
});
