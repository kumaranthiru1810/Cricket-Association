/**
 * scripts/analyze_rating_data_2b.js
 * Phase 2b: Strictly READ-ONLY analysis + in-memory dry-run of calculateMatchRating.
 * Does NOT modify formulas or write to MongoDB.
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

function mean(arr) {
  const vals = arr.filter(v => typeof v === 'number' && Number.isFinite(v));
  if (!vals.length) return null;
  return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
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

  const [matches, inningsList, batters, bowlers, dismissals, dotAgg, existingRatings, players] = await Promise.all([
    db.models.Match.find({}).lean(),
    db.models.Innings.find({}).lean(),
    db.models.InningsBatter.find({}).lean(),
    db.models.InningsBowler.find({}).lean(),
    db.models.Delivery.find({
      dismissal_type: { $in: ['CAUGHT', 'CAUGHT_AND_BOWLED', 'RUN_OUT', 'STUMPED'] }
    }).select('match_id fielder_id assist_fielder_id dismissal_type').lean(),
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
    ]),
    db.models.PlayerMatchRating.find({}).lean(),
    db.models.Player.find({}).select('id name role team_id').lean()
  ]);

  // ── 1. MATCH STATUSES & EXISTING 6 PMR ROWS ──
  console.log('\n=== 1. MATCH STATUS BREAKDOWN & EXISTING PlayerMatchRating ROWS ===');
  const statusCounts = {};
  for (const m of matches) {
    const key = `${m.status || 'UNKNOWN'}${m.is_abandoned ? ' (is_abandoned=true)' : ''}`;
    statusCounts[key] = (statusCounts[key] || 0) + 1;
  }
  console.log('Match counts by status:', statusCounts);

  const completedMatches = matches.filter(m =>
    String(m.status || '').toUpperCase() === 'COMPLETED' &&
    !m.is_abandoned &&
    !['ABANDONED', 'NO_RESULT', 'CANCELLED'].includes(String(m.winner_id || '').toUpperCase())
  );
  const pmrMatchIds = new Set(existingRatings.map(r => r.match_id));
  const completedWithPmr = completedMatches.filter(m => pmrMatchIds.has(m.id)).length;
  const completedWithoutPmr = completedMatches.length - completedWithPmr;
  console.log(`Eligible COMPLETED matches: ${completedMatches.length} | With PMR rows: ${completedWithPmr} | Without PMR rows: ${completedWithoutPmr}`);

  console.log('\nExisting 6 PlayerMatchRating rows:');
  console.table(existingRatings.map(r => ({
    match_id: r.match_id,
    player_id: r.player_id,
    player_name: r.player_name,
    created_at: r.created_at ? new Date(r.created_at).toISOString() : null,
    bat: r.component_availability?.batting,
    bowl: r.component_availability?.bowling,
    field: r.component_availability?.fielding,
    impact: r.component_availability?.impact,
    overall: r.overall_rating
  })));

  // ── 2. IN-MEMORY DRY-RUN FOR ALL ELIGIBLE COMPLETED MATCHES ──
  const playerDocMap = new Map();
  for (const pd of players) {
    if (pd.id) playerDocMap.set(pd.id, pd);
    if (pd.name) playerDocMap.set(pd.name, pd);
  }

  const inningsByMatch = new Map();
  const innToMatch = new Map();
  for (const inn of inningsList) {
    if (inn.id && inn.match_id) innToMatch.set(inn.id, inn.match_id);
    if (!inningsByMatch.has(inn.match_id)) inningsByMatch.set(inn.match_id, []);
    inningsByMatch.get(inn.match_id).push(inn);
  }

  const battersByMatch = new Map();
  for (const b of batters) {
    const mId = b.match_id || innToMatch.get(b.innings_id);
    if (!mId) continue;
    if (!battersByMatch.has(mId)) battersByMatch.set(mId, []);
    battersByMatch.get(mId).push(b);
  }

  const bowlersByMatch = new Map();
  for (const bw of bowlers) {
    const mId = bw.match_id || innToMatch.get(bw.innings_id);
    if (!mId) continue;
    if (!bowlersByMatch.has(mId)) bowlersByMatch.set(mId, []);
    bowlersByMatch.get(mId).push(bw);
  }

  const dismissalsByMatch = new Map();
  for (const d of dismissals) {
    if (!d.match_id) continue;
    if (!dismissalsByMatch.has(d.match_id)) dismissalsByMatch.set(d.match_id, []);
    dismissalsByMatch.get(d.match_id).push(d);
  }

  const dotByMatchPlayer = new Map();
  for (const d of dotAgg) {
    if (d._id?.match_id && d._id?.bowler_id) {
      dotByMatchPlayer.set(`${d._id.match_id}::${d._id.bowler_id}`, { totalLegal: d.totalLegal, dotBalls: d.dotBalls });
    }
  }

  const dryRunRows = [];
  for (const match of completedMatches) {
    const matchId = match.id;
    const mInnings = (inningsByMatch.get(matchId) || []).sort((a, b) => (a.innings_number || 0) - (b.innings_number || 0));
    const inningsMap = new Map(mInnings.map(i => [i.id, i]));
    const teamTotalRunsMap = new Map();
    for (const inn of mInnings) {
      if (inn?.batting_team_id) {
        teamTotalRunsMap.set(inn.batting_team_id, (teamTotalRunsMap.get(inn.batting_team_id) || 0) + Number(inn.total_runs || 0));
      }
    }

    const mBatters = battersByMatch.get(matchId) || [];
    const mBowlers = bowlersByMatch.get(matchId) || [];
    const mDismissals = dismissalsByMatch.get(matchId) || [];

    const fieldingMap = {};
    for (const del of mDismissals) {
      const fId = del.fielder_id || del.assist_fielder_id;
      if (!fId) continue;
      if (!fieldingMap[fId]) fieldingMap[fId] = { catches: 0, direct_hit_run_outs: 0, assisted_run_outs: 0, stumpings: 0 };
      if (del.dismissal_type === 'CAUGHT' || del.dismissal_type === 'CAUGHT_AND_BOWLED') fieldingMap[fId].catches++;
      else if (del.dismissal_type === 'RUN_OUT') {
        if (del.assist_fielder_id && del.assist_fielder_id === fId) fieldingMap[fId].assisted_run_outs++;
        else fieldingMap[fId].direct_hit_run_outs++;
      } else if (del.dismissal_type === 'STUMPED') fieldingMap[fId].stumpings++;
    }
    for (const b of mBatters) {
      const fId = b.fielder_id;
      if (!fId) continue;
      if (!fieldingMap[fId]) fieldingMap[fId] = { catches: 0, direct_hit_run_outs: 0, assisted_run_outs: 0, stumpings: 0 };
      if (b.dismissal_type === 'CAUGHT') fieldingMap[fId].catches = Math.max(fieldingMap[fId].catches, 1);
      else if (b.dismissal_type === 'STUMPED') fieldingMap[fId].stumpings = Math.max(fieldingMap[fId].stumpings, 1);
      else if (b.dismissal_type === 'RUN_OUT') fieldingMap[fId].direct_hit_run_outs = Math.max(fieldingMap[fId].direct_hit_run_outs, 1);
    }

    const playerTeamMap = new Map();
    const batByPlayer = new Map();
    const sortedBatters = [...mBatters].sort((a, b) => (inningsMap.get(a.innings_id)?.innings_number || 0) - (inningsMap.get(b.innings_id)?.innings_number || 0));
    for (const b of sortedBatters) {
      if (!b.player_id) continue;
      const inn = inningsMap.get(b.innings_id);
      if (inn?.batting_team_id) playerTeamMap.set(b.player_id, inn.batting_team_id);
      const battedInInnings = Number(b.balls || 0) > 0 || Number(b.runs || 0) > 0 || Boolean(b.is_out);
      const prev = batByPlayer.get(b.player_id);
      if (!prev) {
        batByPlayer.set(b.player_id, { ...b, innings_batted: battedInInnings ? 1 : 0 });
      } else {
        prev.runs = Number(prev.runs || 0) + Number(b.runs || 0);
        prev.balls = Number(prev.balls || 0) + Number(b.balls || 0);
        prev.fours = Number(prev.fours || 0) + Number(b.fours || 0);
        prev.sixes = Number(prev.sixes || 0) + Number(b.sixes || 0);
        if (battedInInnings) prev.innings_batted = Number(prev.innings_batted || 0) + 1;
        prev.is_out = Boolean(prev.is_out) || Boolean(b.is_out);
      }
    }

    const bowlByPlayer = new Map();
    for (const bw of mBowlers) {
      if (!bw.player_id) continue;
      const inn = inningsMap.get(bw.innings_id);
      if (inn?.bowling_team_id && !playerTeamMap.has(bw.player_id)) playerTeamMap.set(bw.player_id, inn.bowling_team_id);
      const bCount = oversToBalls(bw.overs, bw.balls);
      const prev = bowlByPlayer.get(bw.player_id);
      if (!prev) {
        bowlByPlayer.set(bw.player_id, { ...bw, balls: bCount });
      } else {
        prev.wickets = Number(prev.wickets || 0) + Number(bw.wickets || 0);
        prev.runs_conceded = Number(prev.runs_conceded || 0) + Number(bw.runs_conceded || 0);
        prev.maidens = Number(prev.maidens || 0) + Number(bw.maidens || 0);
        prev.balls = Number(prev.balls || 0) + bCount;
      }
    }

    for (const [pId, bw] of bowlByPlayer.entries()) {
      const dInfo = dotByMatchPlayer.get(`${matchId}::${pId}`);
      if (dInfo && dInfo.totalLegal > 0) {
        bw.dot_balls = dInfo.dotBalls;
        bw.has_delivery_dots = true;
      } else {
        bw.has_delivery_dots = false;
      }
    }

    const pIds = new Set([...batByPlayer.keys(), ...bowlByPlayer.keys(), ...Object.keys(fieldingMap)]);
    for (const pId of pIds) {
      const bStat = batByPlayer.get(pId) || null;
      const bwStat = bowlByPlayer.get(pId) || null;
      const fStat = fieldingMap[pId] || null;

      const didBat = Boolean(bStat && (Number(bStat.balls || 0) >= 6 || Number(bStat.runs || 0) >= 10 || bStat.is_out));
      const didBowl = Boolean(bwStat && (Number(bwStat.overs || 0) > 0 || Number(bwStat.balls || 0) > 0));
      const didField = Boolean(fStat && ((fStat.catches || 0) + (fStat.direct_hit_run_outs || 0) + (fStat.assisted_run_outs || 0) + (fStat.stumpings || 0)) > 0);
      if (!didBat && !didBowl && !didField) continue;

      const pDoc = playerDocMap.get(pId) || null;
      const role = pDoc?.role || (didBowl && !didBat ? 'BOWLER' : (didBat && didBowl ? 'ALL_ROUNDER' : 'BATSMAN'));
      const playerName = pDoc?.name || bStat?.player_name || bwStat?.player_name || pId;
      const isPOTM = match.player_of_the_match === pId || match.player_of_the_match === playerName;
      const matchTeamId = playerTeamMap.get(pId) || pDoc?.team_id || null;
      const winnerUpper = String(match.winner_id || '').toUpperCase();
      const isTieOrNR = !match.winner_id || ['TIE', 'MATCH_TIED', 'NO_RESULT', 'ABANDONED'].includes(winnerUpper);
      const isWinner = !isTieOrNR && Boolean(matchTeamId && matchTeamId === match.winner_id);

      const res = playerRatingService.calculateMatchRating({
        battingStats: didBat ? bStat : null,
        bowlingStats: didBowl ? bwStat : null,
        fieldingStats: didField ? fStat : null,
        matchContext: {
          team_total_runs: (matchTeamId && teamTotalRunsMap.get(matchTeamId)) || 0,
          overs_per_side: match.overs_per_side || null,
          team_won: isWinner,
          player_of_the_match: Boolean(isPOTM)
        },
        role,
        format: match.match_type || 'T20'
      });

      dryRunRows.push({
        match_id: matchId,
        player_id: pId,
        player_name: playerName,
        format: res.format,
        role: res.role,
        batting_rating: res.batting_rating,
        bowling_rating: res.bowling_rating,
        fielding_rating: res.fielding_rating,
        impact_rating: res.impact_rating,
        overall_rating: res.overall_rating,
        bStat,
        bwStat,
        fStat
      });
    }
  }

  console.log(`\n=== 2. DRY-RUN RATING DISTRIBUTIONS (total evaluated player-matches=${dryRunRows.length}) ===`);
  const formats = ['T20', 'ONE_DAY', 'MULTI_DAY', 'T10', 'CUSTOM'];
  for (const fmt of formats) {
    const rows = dryRunRows.filter(r => r.format === fmt);
    if (!rows.length) continue;
    console.log(`\nFormat: ${fmt} (n=${rows.length})`);
    console.table({
      batting: summarize(rows.map(r => r.batting_rating)),
      bowling: summarize(rows.map(r => r.bowling_rating)),
      overall: summarize(rows.map(r => r.overall_rating))
    });
  }

  // ── 3. FIXED BENCHMARK COMPARISON ──
  console.log('\n=== 3. FIXED BENCHMARK COMPARISON (ALL COMPLETED+ALL INNINGS DATA) ===');
  const matchToFormat = new Map(matches.map(m => [m.id, (m.match_type || 'T20').toUpperCase().replace(/[\s-]/g, '_')]));
  const dotByFormatAgg = new Map();
  for (const d of dotAgg) {
    const fmt = matchToFormat.get(d._id?.match_id) || 'T20';
    if (!dotByFormatAgg.has(fmt)) dotByFormatAgg.set(fmt, { dots: 0, legal: 0 });
    dotByFormatAgg.get(fmt).dots += d.dotBalls;
    dotByFormatAgg.get(fmt).legal += d.totalLegal;
  }

  // Group batters per innings to determine top-7 batters
  const battersPerInnings = new Map();
  for (const b of batters) {
    const key = b.innings_id || b.match_id;
    if (!battersPerInnings.has(key)) battersPerInnings.set(key, []);
    battersPerInnings.get(key).push(b);
  }
  const top7BatterIds = new Set();
  for (const [, list] of battersPerInnings.entries()) {
    list.sort((a, b) => (a.batting_order || 99) - (b.batting_order || 99));
    list.slice(0, 7).forEach(b => top7BatterIds.add(b.id || String(b._id)));
  }

  const fixedRows = [];
  for (const fmt of formats) {
    const fmtBatAll = batters.filter(b => {
      const mId = b.match_id || innToMatch.get(b.innings_id);
      const f = mId ? (matchToFormat.get(mId) || 'T20') : 'T20';
      return f === fmt && (Number(b.balls || 0) > 0 || Number(b.runs || 0) > 0 || Boolean(b.is_out));
    });
    const fmtBat10 = fmtBatAll.filter(b => Number(b.balls || 0) >= 10);
    const fmtBatTop7 = fmtBatAll.filter(b => top7BatterIds.has(b.id || String(b._id)));

    const fmtBowlAll = bowlers.filter(bw => {
      const mId = bw.match_id || innToMatch.get(bw.innings_id);
      const f = mId ? (matchToFormat.get(mId) || 'T20') : 'T20';
      return f === fmt && oversToBalls(bw.overs, bw.balls) > 0;
    });
    const fmtBowl2Ov = fmtBowlAll.filter(bw => oversToBalls(bw.overs, bw.balls) >= 12);
    if (!fmtBatAll.length && !fmtBowlAll.length) continue;

    const totalLegalBalls = fmtBowlAll.reduce((s, bw) => s + oversToBalls(bw.overs, bw.balls), 0);
    const totalWickets = fmtBowlAll.reduce((s, bw) => s + Number(bw.wickets || 0), 0);
    const totalRunsConceded = fmtBowlAll.reduce((s, bw) => s + Number(bw.runs_conceded || 0), 0);
    const totalBatRuns = fmtBatAll.reduce((s, b) => s + Number(b.runs || 0), 0);
    const totalBatBalls = fmtBatAll.reduce((s, b) => s + Number(b.balls || 0), 0);
    const dotTotals = dotByFormatAgg.get(fmt) || { dots: 0, legal: 0 };

    const bm = FORMAT_BENCHMARKS[fmt] || FORMAT_BENCHMARKS.T20;
    fixedRows.push({
      format: fmt,
      bat_all_n: fmtBatAll.length,
      med_runs_all: median(fmtBatAll.map(b => Number(b.runs || 0))),
      med_runs_10b: median(fmtBat10.map(b => Number(b.runs || 0))),
      med_runs_top7: median(fmtBatTop7.map(b => Number(b.runs || 0))),
      mean_runs: mean(fmtBatAll.map(b => Number(b.runs || 0))),
      par_runs: bm.parRuns,
      med_sr_all: median(fmtBatAll.filter(b => b.balls > 0).map(b => (b.runs / b.balls) * 100)),
      med_sr_10b: median(fmtBat10.map(b => (b.runs / b.balls) * 100)),
      mean_sr_agg: totalBatBalls > 0 ? Number(((totalBatRuns / totalBatBalls) * 100).toFixed(2)) : null,
      par_sr: bm.parSR,
      bowl_2ov_n: fmtBowl2Ov.length,
      med_econ_2ov: median(fmtBowl2Ov.map(bw => Number(bw.runs_conceded || 0) / (oversToBalls(bw.overs, bw.balls) / 6))),
      mean_econ_agg: totalLegalBalls > 0 ? Number(((totalRunsConceded / totalLegalBalls) * 6).toFixed(2)) : null,
      par_econ: bm.parEconomy,
      agg_bpw: totalWickets > 0 ? Number((totalLegalBalls / totalWickets).toFixed(2)) : null,
      par_bpw: bm.parBallsPerWicket,
      agg_dot_ratio: dotTotals.legal > 0 ? Number((dotTotals.dots / dotTotals.legal).toFixed(3)) : null
    });
  }
  console.table(fixedRows);

  // ── 4. OVERS_PER_SIDE & MATCH_TYPE DISTRIBUTION ──
  console.log('\n=== 4. MATCH_TYPE & OVERS_PER_SIDE DISTRIBUTION ===');
  const distMap = {};
  for (const m of matches) {
    const key = `${m.match_type || 'null'} | overs=${m.overs_per_side ?? 'null'}`;
    distMap[key] = (distMap[key] || 0) + 1;
  }
  console.log(distMap);

  // ── 5. PLAYERS WITH >=1, >=3, >=5, >=10 RATED MATCHES PER FORMAT ──
  console.log('\n=== 5. LEADERBOARD VIABILITY (PLAYERS BY MATCH COUNT PER FORMAT) ===');
  const viability = [];
  for (const fmt of formats) {
    const rows = dryRunRows.filter(r => r.format === fmt && r.overall_rating !== null);
    if (!rows.length) continue;
    const byPlayer = new Map();
    for (const r of rows) {
      byPlayer.set(r.player_id, (byPlayer.get(r.player_id) || 0) + 1);
    }
    const counts = [...byPlayer.values()];
    viability.push({
      format: fmt,
      unique_players: counts.length,
      gte_1: counts.filter(c => c >= 1).length,
      gte_3: counts.filter(c => c >= 3).length,
      gte_5: counts.filter(c => c >= 5).length,
      gte_10: counts.filter(c => c >= 10).length
    });
  }
  console.table(viability);

  // ── 6. 10 SAMPLED PLAYERS: RAW STATS VS DRY-RUN SCORES ──
  console.log('\n=== 6. 10 SAMPLED PLAYER-MATCHES (RAW STATS VS DRY-RUN SCORES) ===');
  const step = Math.max(1, Math.floor(dryRunRows.length / 10));
  const samples = [];
  for (let i = 0; i < dryRunRows.length && samples.length < 10; i += step) {
    const r = dryRunRows[i];
    samples.push({
      match: r.match_id,
      player: r.player_name,
      role: r.role,
      bat: r.bStat ? `${r.bStat.runs}(${r.bStat.balls})${r.bStat.is_out ? '' : '*'}` : 'DNB',
      bowl: r.bwStat ? `${r.bwStat.wickets}/${r.bwStat.runs_conceded} (${oversToBalls(r.bwStat.overs, r.bwStat.balls)}b)` : 'DNBowl',
      rBat: r.batting_rating,
      rBowl: r.bowling_rating,
      rField: r.fielding_rating,
      rImpact: r.impact_rating,
      overall: r.overall_rating
    });
  }
  console.table(samples);

  // ── 7. TEST / DUMMY DATA FLAGS ──
  console.log('\n=== 7. POTENTIAL TEST / DUMMY DATA FLAGS ===');
  const testMatches = matches.filter(m => /TEST|DUMMY|DEMO|SIM|SMOKE/i.test(String(m.id || '') + ' ' + String(m.tournament_name || '')));
  const unrealisticBowlers = bowlers.filter(bw => Number(bw.overs || 0) > 50 || Number(bw.wickets || 0) > 10 || oversToBalls(bw.overs, bw.balls) > 300);
  const nameCounts = {};
  for (const b of batters) {
    const n = String(b.player_name || '').trim();
    if (n) nameCounts[n] = (nameCounts[n] || 0) + 1;
  }
  const repeatedNames = Object.entries(nameCounts).filter(([, c]) => c >= 8).sort((a, b) => b[1] - a[1]);
  const scoreSigs = {};
  for (const b of batters) {
    if (Number(b.runs || 0) > 0) {
      const sig = `${b.runs}/${b.balls}/${b.fours}/${b.sixes}`;
      scoreSigs[sig] = (scoreSigs[sig] || 0) + 1;
    }
  }
  const identicalScores = Object.entries(scoreSigs).filter(([, c]) => c >= 4).sort((a, b) => b[1] - a[1]).slice(0, 10);

  console.log(`Matches with TEST/DUMMY/DEMO/SIM in id/tournament_name: ${testMatches.length}`, testMatches.slice(0, 10).map(m => m.id));
  console.log(`Bowlers with >50 overs or >10 wickets: ${unrealisticBowlers.length}`);
  console.log('Most repeated batter names (>=8 innings):', repeatedNames.slice(0, 10));
  console.log('Identical non-zero batting lines (>=4 times):', identicalScores);

  process.exit(0);
}

run().catch((err) => {
  console.error('Phase 2b analysis failed:', err);
  process.exit(1);
});

