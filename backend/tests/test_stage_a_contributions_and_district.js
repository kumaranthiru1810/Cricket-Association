/**
 * tests/test_stage_a_contributions_and_district.js
 * Stage A Backend Tests:
 * 1. Contributions sum == overall_rating within 0.05 for 7 locked cases, all-rounder synergy, DNB (null), and clamped (10.0)
 * 2. getCareerRatings contributions + contributions_coverage
 * 3. GET /api/players/rating-benchmarks/district (auth required, <30 nulls, >=30 numbers, flagged excluded)
 */

const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { JWT_SECRET } = require('../config/env');
const playerRatingService = require('../services/playerRatingService');
const { app } = require('../server');

function sumContributions(c) {
  return Number((c.batting + c.bowling + c.impact + c.fielding_bonus + c.synergy + c.clamp_adjustment).toFixed(3));
}

function httpGet(server, path, token = null) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const req = http.request({
      hostname: '127.0.0.1',
      port: addr.port,
      path,
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    }, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch (e) { resolve({ status: res.statusCode, raw: data }); }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function run() {
  console.log('\n=== STAGE A: CONTRIBUTIONS & DISTRICT BENCHMARK TESTS ===\n');

  // 1. Contributions sum == overall_rating within 0.05 across all cases
  const unitCases = [
    { name: 'a) T20 45*(30)', input: { battingStats: { runs: 45, balls: 30, fours: 6, sixes: 0, is_out: false }, matchContext: { team_won: true }, role: 'BATSMAN', format: 'T20' } },
    { name: 'b) T20 0(1) NO 1/22 2c', input: { battingStats: { runs: 0, balls: 1, is_out: false }, bowlingStats: { overs: 4, balls_bowled: 24, wickets: 1, runs_conceded: 22 }, fieldingStats: { catches: 2 }, role: 'BOWLER', format: 'T20' } },
    { name: 'c) MD 120(210) 2w synergy', input: { battingStats: { runs: 120, balls: 210, is_out: true, innings_batted: 1 }, bowlingStats: { overs: 10, balls_bowled: 60, wickets: 2, runs_conceded: 30 }, role: 'ALL_ROUNDER', format: 'MULTI_DAY' } },
    { name: 'd) T10 20*(6) 1ov', input: { battingStats: { runs: 20, balls: 6, sixes: 3, is_out: false }, bowlingStats: { overs: 1, balls_bowled: 6, wickets: 0, runs_conceded: 20 }, role: 'BATSMAN', format: 'T10' } },
    { name: 'e) DNB+DNBowl non-WK (null)', input: { battingStats: null, bowlingStats: null, fieldingStats: { catches: 1 }, matchContext: { team_won: true }, role: 'BATSMAN', format: 'T20' } },
    { name: 'f) T20 20*(6) 1ov', input: { battingStats: { runs: 20, balls: 6, sixes: 3, is_out: false }, bowlingStats: { overs: 1, balls_bowled: 6, wickets: 0, runs_conceded: 20 }, role: 'BATSMAN', format: 'T20' } },
    { name: 'g) Bowler golden duck', input: { battingStats: { runs: 0, balls: 1, is_out: true }, bowlingStats: { overs: 4, balls_bowled: 24, wickets: 1, runs_conceded: 22 }, fieldingStats: { catches: 2 }, role: 'BOWLER', format: 'T20' } },
    { name: 'h) Clamped 10.0 case', input: { battingStats: { runs: 150, balls: 55, fours: 12, sixes: 12, is_out: false }, bowlingStats: { overs: 4, balls_bowled: 24, wickets: 5, runs_conceded: 10, maidens: 2 }, fieldingStats: { catches: 3 }, matchContext: { team_won: true, player_of_the_match: true, team_total_runs: 220 }, role: 'ALL_ROUNDER', format: 'T20' } }
  ];

  for (const tc of unitCases) {
    const res = playerRatingService.calculateMatchRating(tc.input);
    if (res.overall_rating === null) {
      assert.strictEqual(res.contributions, null, `${tc.name}: null overall must have null contributions`);
    } else {
      assert.ok(res.contributions, `${tc.name}: contributions must be present`);
      const total = sumContributions(res.contributions);
      assert.ok(Math.abs(total - res.overall_rating) <= 0.05, `${tc.name}: sum=${total} vs overall=${res.overall_rating}`);
      if (tc.name.includes('synergy')) {
        assert.strictEqual(res.contributions.synergy, 0.4, 'All-rounder synergy must be 0.4');
      }
      if (tc.name.includes('Clamped')) {
        assert.strictEqual(res.overall_rating, 10.0);
        assert.ok(res.contributions.clamp_adjustment < 0, 'Clamped case must record negative clamp_adjustment');
      }
    }
  }
  console.log('PASS 1: Contributions sum == overall_rating within 0.05 (locked, synergy, DNB, clamped)');

  // 2 & 3. DB tests: career contributions_coverage + district benchmark endpoint
  await db.initDb();
  const prefix = `TEST-STGA-${Date.now()}`;
  const pId = `${prefix}-P1`;
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  try {
    await db.models.User.create({
      id: pId,
      name: 'Stage A Player',
      email: `${pId}@test.local`,
      role: 'PLAYER',
      status: 'ACTIVE',
      token_version: 0
    });
    const token = jwt.sign({ id: pId, role: 'PLAYER', email: `${pId}@test.local`, tv: 0 }, JWT_SECRET, { expiresIn: '1h' });

    // Auth required
    const unauth = await httpGet(server, '/api/players/rating-benchmarks/district?format=T20');
    assert.strictEqual(unauth.status, 401, 'District endpoint must require authentication');

    // Below threshold (< 30 rows) for MULTI_DAY
    playerRatingService.invalidateCareerRatingsCache();
    const belowRes = await httpGet(server, '/api/players/rating-benchmarks/district?format=MULTI_DAY', token);
    assert.strictEqual(belowRes.status, 200);
    assert.strictEqual(belowRes.body.overall_avg, null, 'Below threshold must return overall_avg=null');
    assert.strictEqual(belowRes.body.components_median.batting, null);
    console.log('PASS 2: District endpoint requires auth & returns nulls below 30-sample threshold');

    // Insert 30 clean T10 rows (non-test prefix) + 5 flagged T10 rows + 3 DLS Test Cup rows
    const cleanDistPrefix = `DIST-STGA-${Date.now()}`;
    const docs = [];
    for (let i = 0; i < 30; i++) {
      docs.push({
        id: `PMR-${prefix}-T10-${i}`,
        player_id: i === 0 ? pId : `${cleanDistPrefix}-PL-${i}`,
        player_name: `Player ${i}`,
        match_id: `${cleanDistPrefix}-M-${i}`,
        tournament_name: 'District League',
        format: 'T10',
        batting_rating: 6.0,
        bowling_rating: 6.0,
        fielding_rating: 6.0,
        impact_rating: 5.0,
        overall_rating: 6.0,
        contributions: i === 0 ? { batting: 3.5, bowling: 1.5, impact: 1.0, fielding_bonus: 0, synergy: 0, clamp_adjustment: 0 } : null,
        verification_status: 'VERIFIED',
        data_quality_flag: false,
        match_date: new Date(Date.now() - i * 1000)
      });
    }
    for (let j = 0; j < 5; j++) {
      docs.push({
        id: `PMR-${prefix}-T10-FLAG-${j}`,
        player_id: `${cleanDistPrefix}-FLAG-${j}`,
        player_name: `Flagged ${j}`,
        match_id: `${cleanDistPrefix}-FM-${j}`,
        tournament_name: 'District League',
        format: 'T10',
        batting_rating: 10.0,
        bowling_rating: 10.0,
        fielding_rating: 10.0,
        impact_rating: 10.0,
        overall_rating: 10.0,
        verification_status: 'VERIFIED',
        data_quality_flag: true,
        match_date: new Date()
      });
    }
    for (let k = 0; k < 3; k++) {
      docs.push({
        id: `PMR-${prefix}-T10-TESTCUP-${k}`,
        player_id: `${cleanDistPrefix}-TC-${k}`,
        player_name: `TestCup ${k}`,
        match_id: `${cleanDistPrefix}-TCM-${k}`,
        tournament_name: 'DLS Test Cup',
        format: 'T10',
        batting_rating: 10.0,
        overall_rating: 10.0,
        verification_status: 'VERIFIED',
        data_quality_flag: false,
        match_date: new Date()
      });
    }
    // Also add 1 row without contributions for pId to test partial coverage (1 of 2 = 0.5)
    docs.push({
      id: `PMR-${prefix}-T10-NOCONTRIB`,
      player_id: pId,
      player_name: 'Player 0',
      match_id: `${cleanDistPrefix}-M-NOCONTRIB`,
      tournament_name: 'District League',
      format: 'T10',
      batting_rating: 7.0,
      overall_rating: 7.0,
      contributions: null,
      verification_status: 'VERIFIED',
      data_quality_flag: false,
      match_date: new Date()
    });
    await db.models.PlayerMatchRating.insertMany(docs);
    playerRatingService.invalidateCareerRatingsCache();

    // Career contributions coverage check + raw_overall + shrinkage_adjustment
    const career = await playerRatingService.getCareerRatings(pId);
    assert.strictEqual(career.contributions_coverage, 0.5, 'Coverage must be 0.5 (1 of 2 matches)');
    assert.strictEqual(career.contributions_count, 1);
    assert.strictEqual(career.contributions.batting, 3.5);
    assert.strictEqual(career.raw_overall, career.raw_overall_rating);
    assert.strictEqual(career.shrinkage_adjustment, Number((career.overall_rating - career.raw_overall).toFixed(1)));
    console.log('PASS 3: getCareerRatings returns contributions, contributions_coverage, raw_overall & shrinkage_adjustment');

    // n=1 (large shrinkage adjustment) vs n=10 (smaller shrinkage adjustment) + sum check
    const pN1 = `${prefix}-PN1`;
    const pN10 = `${prefix}-PN10`;
    const sampleRating = playerRatingService.calculateMatchRating({
      battingStats: { runs: 60, balls: 30, fours: 8, sixes: 2, is_out: false },
      matchContext: { team_won: true },
      role: 'BATSMAN',
      format: 'T20'
    });
    await db.models.PlayerMatchRating.create({
      id: `PMR-${prefix}-N1`,
      player_id: pN1,
      player_name: 'N1 Player',
      match_id: `${prefix}-MN1`,
      format: 'T20',
      overall_rating: sampleRating.overall_rating,
      contributions: sampleRating.contributions,
      verification_status: 'VERIFIED',
      data_quality_flag: false,
      match_date: new Date()
    });
    const n10Docs = [];
    for (let k = 0; k < 10; k++) {
      n10Docs.push({
        id: `PMR-${prefix}-N10-${k}`,
        player_id: pN10,
        player_name: 'N10 Player',
        match_id: `${prefix}-MN10-${k}`,
        format: 'T20',
        overall_rating: sampleRating.overall_rating,
        contributions: sampleRating.contributions,
        verification_status: 'VERIFIED',
        data_quality_flag: false,
        match_date: new Date(Date.now() - k * 1000)
      });
    }
    await db.models.PlayerMatchRating.insertMany(n10Docs);
    const cN1 = await playerRatingService.getCareerRatings(pN1);
    const cN10 = await playerRatingService.getCareerRatings(pN10);
    assert.ok(Math.abs(cN1.shrinkage_adjustment) > Math.abs(cN10.shrinkage_adjustment), 'n=1 must have larger |shrinkage_adjustment| than n=10');
    const cN1Sum = sumContributions(cN1.contributions);
    assert.ok(Math.abs(cN1Sum - cN1.raw_overall) <= 0.05, `contributions sum (${cN1Sum}) must equal raw_overall (${cN1.raw_overall}) within 0.05`);
    assert.ok(Math.abs((cN1.raw_overall + cN1.shrinkage_adjustment) - cN1.overall_rating) <= 0.05);
    console.log(`PASS 3B: n=1 adj=${cN1.shrinkage_adjustment}, n=10 adj=${cN10.shrinkage_adjustment}, sum check within 0.05`);

    // Above threshold (>= 30 rows) for T10, flagged 10.0 rows excluded
    const aboveRes = await httpGet(server, '/api/players/rating-benchmarks/district?format=T10', token);
    assert.strictEqual(aboveRes.status, 200);
    assert.ok(aboveRes.body.sample_count >= 31);
    assert.ok(aboveRes.body.overall_avg !== null && aboveRes.body.overall_avg < 7.0, 'Flagged 10.0 rows must be excluded from district average');
    assert.strictEqual(aboveRes.body.components_median.batting, 6.0);
    assert.strictEqual(aboveRes.body.components_median.impact, 5.0);
    console.log('PASS 4: District endpoint returns numeric medians/avg >=30 samples & excludes flagged rows');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await db.models.PlayerMatchRating.deleteMany({ id: new RegExp(`^PMR-${prefix}`) });
    await db.models.User.deleteMany({ id: pId });
    playerRatingService.invalidateCareerRatingsCache();
  }

  console.log('\nALL STAGE A TESTS PASSED!\n');
  process.exit(0);
}

run().catch((err) => {
  console.error('Stage A test failed:', err);
  process.exit(1);
});
