/**
 * scripts/analyze_rating_data.js
 * Phase 2: Read-Only Data Analysis over existing PlayerMatchRating + Innings + Delivery data.
 * Does NOT modify any data or formulas.
 */

const db = require('../config/db');
const { FORMAT_BENCHMARKS } = require('../config/ratingBenchmarks');
const playerRatingService = require('../services/playerRatingService');

function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function summarize(arr) {
  const vals = arr.filter(v => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!vals.length) {
    return { n: 0, mean: null, median: null, p10: null, p90: null, pctGte9: null, pct10: null, pctLte2: null };
  }
  const n = vals.length;
  const mean = vals.reduce((a, b) => a + b, 0) / n;
  const pct = (c) => Number(((c / n) * 100).toFixed(1));
  return {
    n,
    mean: Number(mean.toFixed(2)),
    median: Number(quantile(vals, 0.5).toFixed(2)),
    p10: Number(quantile(vals, 0.1).toFixed(2)),
    p90: Number(quantile(vals, 0.9).toFixed(2)),
    pctGte9: pct(vals.filter(v => v >= 9.0).length),
    pct10: pct(vals.filter(v => v === 10.0).length),
    pctLte2: pct(vals.filter(v => v <= 2.0).length)
  };
}

function median(arr) {
  const vals = arr.filter(v => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!vals.length) return null;
  return Number(quantile(vals, 0.5).toFixed(2));
}

async function run() {
  await db.initDb();

  const [ratings, inningsBatters, inningsBowlers, inningsList, matchesList, dotAgg] = await Promise.all([
    db.models.PlayerMatchRating.find({}).lean(),
    db.models.InningsBatter.find({}).lean(),
    db.models.InningsBowler.find({}).lean(),
    db.models.Innings.find({}).select('id match_id').lean(),
    db.models.Match.find({}).select('id match_type status').lean(),
    db.models.Delivery.aggregate([
      { $match: { is_legal_delivery: true } },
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
    ])
  ]);

  console.log(`\nTotal PlayerMatchRating rows: ${ratings.length}`);
  console.log(`Total InningsBatter rows: ${inningsBatters.length}, InningsBowler rows: ${inningsBowlers.length}\n`);

  const formats = ['T20', 'ONE_DAY', 'MULTI_DAY', 'T10', 'CUSTOM'];

  console.log('--- 1. RATING DISTRIBUTIONS PER FORMAT ---');
  for (const fmt of formats) {
    const rows = ratings.filter(r => (r.format || 'T20').toUpperCase() === fmt);
    if (!rows.length) continue;
    const ov = summarize(rows.map(r => r.overall_rating));
    const bat = summarize(rows.map(r => r.batting_rating));
    const bowl = summarize(rows.map(r => r.bowling_rating));
    console.log(`\nFormat: ${fmt} (rows=${rows.length})`);
    console.table({ overall: ov, batting: bat, bowling: bowl });
  }

  console.log('\n--- 2. ACTUAL LOCAL MEDIANS (INNINGS + DELIVERY DATA) VS HARDCODED BENCHMARKS ---');
  const innToMatch = new Map(inningsList.map(i => [i.id, i.match_id]));
  const matchToFormat = new Map(matchesList.map(m => [m.id, (m.match_type || 'T20').toUpperCase().replace(/[\s-]/g, '_')]));

  const dotMap = new Map();
  const dotByFormat = new Map();
  for (const d of dotAgg) {
    if (d._id?.match_id && d._id?.bowler_id && d.totalLegal > 0) {
      const ratio = d.dotBalls / d.totalLegal;
      dotMap.set(`${d._id.match_id}::${d._id.bowler_id}`, ratio);
      const fmt = matchToFormat.get(d._id.match_id) || 'T20';
      if (!dotByFormat.has(fmt)) dotByFormat.set(fmt, []);
      dotByFormat.get(fmt).push(ratio);
    }
  }

  const benchRows = [];
  for (const fmt of formats) {
    const fmtBat = inningsBatters.filter(b => {
      const mId = b.match_id || innToMatch.get(b.innings_id);
      const f = mId ? (matchToFormat.get(mId) || 'T20') : 'T20';
      return f === fmt && (Number(b.balls || 0) > 0 || Number(b.runs || 0) > 0 || Boolean(b.is_out));
    });
    const fmtBowl = inningsBowlers.filter(bw => {
      const mId = bw.match_id || innToMatch.get(bw.innings_id);
      const f = mId ? (matchToFormat.get(mId) || 'T20') : 'T20';
      return f === fmt && (Number(bw.balls || 0) > 0 || Number(bw.overs || 0) > 0);
    });
    const fmtDots = dotByFormat.get(fmt) || [];
    if (!fmtBat.length && !fmtBowl.length && !fmtDots.length) continue;

    const runsList = fmtBat.map(b => Number(b.runs || 0));
    const srList = fmtBat
      .filter(b => Number(b.balls || 0) > 0)
      .map(b => (Number(b.runs || 0) / Number(b.balls)) * 100);

    const econList = fmtBowl.map(bw => {
      const balls = Number(bw.balls || 0) || Math.round(Number(bw.overs || 0) * 6);
      const overs = balls / 6;
      return overs > 0 ? Number(bw.runs_conceded || 0) / overs : null;
    });

    const bpwList = fmtBowl
      .filter(bw => Number(bw.wickets || 0) > 0)
      .map(bw => {
        const balls = Number(bw.balls || 0) || Math.round(Number(bw.overs || 0) * 6);
        return balls / Number(bw.wickets);
      });

    const bm = FORMAT_BENCHMARKS[fmt] || FORMAT_BENCHMARKS.T20;
    benchRows.push({
      format: fmt,
      bat_n: fmtBat.length,
      med_runs: median(runsList),
      par_runs: bm.parRuns,
      med_sr: median(srList),
      par_sr: bm.parSR,
      bowl_n: fmtBowl.length,
      med_econ: median(econList),
      par_econ: bm.parEconomy,
      med_bpw: median(bpwList),
      par_bpw: bm.parBallsPerWicket,
      dot_n: fmtDots.length,
      med_dot_ratio: median(fmtDots)
    });
  }
  console.table(benchRows);

  // 3. Impact (+Field) only matches
  const impactOnlyCount = ratings.filter(
    r => !r.component_availability?.batting && !r.component_availability?.bowling && r.overall_rating !== null
  ).length;

  // 4. Role switched to ALL_ROUNDER because of <2 overs bowled or <15 balls faced
  const allRounderSmallWorkloadCount = ratings.filter(r => {
    if (r.role !== 'ALL_ROUNDER') return false;
    if (!r.component_availability?.batting || !r.component_availability?.bowling) return false;
    const ballsFaced = Number(r.match_stats?.balls || 0);
    const ballsBowled = Number(r.match_stats?.balls_bowled || 0) || Math.round(Number(r.match_stats?.overs || 0) * 6);
    return ballsBowled < 12 || ballsFaced < 15;
  }).length;

  // 5. Bowlers dismissed within 2 balls: average rating drop vs not-out (counterfactual with same match stats)
  const bowlerQuickOutRows = ratings.filter(r => {
    const isBowlerOrAll = r.role === 'BOWLER' || r.role === 'ALL_ROUNDER';
    return isBowlerOrAll &&
      r.component_availability?.bowling &&
      r.component_availability?.batting &&
      r.match_stats?.is_out === true &&
      Number(r.match_stats?.balls || 0) <= 2;
  });

  let totalDrop = 0;
  let dropCount = 0;
  for (const r of bowlerQuickOutRows) {
    const s = r.match_stats || {};
    const asNotOut = playerRatingService.calculateMatchRating({
      battingStats: {
        runs: Number(s.runs || 0),
        balls: Number(s.balls || 0),
        fours: Number(s.fours || 0),
        sixes: Number(s.sixes || 0),
        is_out: false
      },
      bowlingStats: {
        overs: Number(s.overs || 0),
        balls_bowled: Number(s.balls_bowled || 0),
        wickets: Number(s.wickets || 0),
        runs_conceded: Number(s.runs_conceded || 0),
        maidens: Number(s.maidens || 0)
      },
      fieldingStats: {
        catches: Number(s.catches || 0),
        direct_hit_run_outs: Number(s.run_outs || 0),
        assisted_run_outs: 0,
        stumpings: Number(s.stumpings || 0)
      },
      role: 'BOWLER',
      format: r.format || 'T20'
    });
    if (typeof asNotOut.overall_rating === 'number' && typeof r.overall_rating === 'number') {
      totalDrop += (asNotOut.overall_rating - r.overall_rating);
      dropCount++;
    }
  }

  console.log('\n--- 3-5. ANOMALY COUNTS ---');
  console.log(`Matches with overall computed from Impact (+Field) only (DNB + DNBowl): ${impactOnlyCount}`);
  console.log(`Matches with role=ALL_ROUNDER where ballsBowled < 12 (<2 ov) OR ballsFaced < 15: ${allRounderSmallWorkloadCount}`);
  console.log(
    `Bowlers dismissed within <=2 balls: count=${bowlerQuickOutRows.length}, ` +
    `avg rating drop vs not-out=${dropCount > 0 ? (totalDrop / dropCount).toFixed(2) : 'N/A (0 samples)'}`
  );

  process.exit(0);
}

run().catch((err) => {
  console.error('Analysis error:', err);
  process.exit(1);
});
