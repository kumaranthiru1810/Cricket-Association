/**
 * tests/test_rating_phase1.js
 * Phase 1 Bug-Fix Verification:
 * 1. Multi-innings is_out OR-aggregation (no finishBonus if out in innings 1, not-out in innings 2)
 * 2. NaN / non-finite overs_per_side & stats guards
 * 3. getPlayerForm always includes batting_trend & bowling_trend
 * 4. getCareerRatings applies 1.25x recency weighting to components.* and formats.*
 */

const assert = require('assert');
const db = require('../config/db');
const playerRatingService = require('../services/playerRatingService');
const { RATING_FORMULA_VERSION } = require('../config/ratingBenchmarks');

async function run() {
  console.log('\n=== PHASE 1: BUG FIX VERIFICATION TESTS ===\n');

  // 1. NaN / invalid overs_per_side & non-finite stats guard
  const nanRes = playerRatingService.calculateMatchRating({
    battingStats: { runs: 30, balls: 20, fours: 'abc', sixes: 1, is_out: false },
    bowlingStats: { overs: 2, balls_bowled: 12, wickets: 1, runs_conceded: 14, maidens: undefined },
    matchContext: { overs_per_side: 'INVALID', team_total_runs: 'NaN' },
    role: 'ALL_ROUNDER',
    format: 'T20'
  });
  assert.ok(Number.isFinite(nanRes.batting_rating), 'batting_rating must not be NaN');
  assert.ok(Number.isFinite(nanRes.bowling_rating), 'bowling_rating must not be NaN');
  assert.ok(Number.isFinite(nanRes.impact_rating), 'impact_rating must not be NaN');
  assert.ok(Number.isFinite(nanRes.overall_rating), 'overall_rating must not be NaN');
  console.log('PASS 1: NaN / non-finite overs_per_side & stats guarded');

  await db.initDb();
  const prefix = `TEST-P1-${Date.now()}`;
  const matchId = `${prefix}-M1`;
  const pId = `${prefix}-P1`;

  try {
    // 2. Multi-innings is_out tracking across innings
    await db.models.Match.create({
      id: matchId,
      tournament_id: `${prefix}-T1`,
      tournament_name: 'Phase 1 Test Cup',
      match_date: new Date(),
      match_type: 'MULTI_DAY',
      overs_per_side: 90,
      team_a_id: `${prefix}-TA`,
      team_b_id: `${prefix}-TB`,
      status: 'COMPLETED',
      winner_id: `${prefix}-TA`
    });
    await db.models.Innings.insertMany([
      { id: `${matchId}-I1`, match_id: matchId, innings_number: 1, batting_team_id: `${prefix}-TA`, bowling_team_id: `${prefix}-TB`, total_runs: 250 },
      { id: `${matchId}-I2`, match_id: matchId, innings_number: 2, batting_team_id: `${prefix}-TA`, bowling_team_id: `${prefix}-TB`, total_runs: 150 }
    ]);
    await db.models.InningsBatter.insertMany([
      { id: `${matchId}-B1`, innings_id: `${matchId}-I1`, match_id: matchId, player_id: pId, player_name: 'Multi Inn Player', runs: 40, balls: 80, fours: 4, sixes: 0, is_out: true },
      { id: `${matchId}-B2`, innings_id: `${matchId}-I2`, match_id: matchId, player_id: pId, player_name: 'Multi Inn Player', runs: 30, balls: 60, fours: 2, sixes: 0, is_out: false }
    ]);

    const recalc = await playerRatingService.recalculateMatchRatings(matchId);
    assert.strictEqual(recalc.success, true);
    const saved = await db.models.PlayerMatchRating.findOne({ match_id: matchId, player_id: pId }).lean();
    assert.strictEqual(saved.match_stats.is_out, true, 'is_out must remain true if dismissed in 1st innings even if not out in 2nd');
    assert.strictEqual(saved.rating_formula_version, RATING_FORMULA_VERSION, 'rating_formula_version must match RATING_FORMULA_VERSION');
    console.log('PASS 2: Multi-innings is_out preserved & rating_formula_version=1 persisted');

    // 3. getCareerRatings 1.25x recency weighting on components.* and formats.*
    // Create 6 matches for a second player: recent 5 have bat=8.0, oldest (6th) has bat=2.0
    const pRecId = `${prefix}-P2`;
    const now = Date.now();
    const docs = [];
    for (let i = 0; i < 6; i++) {
      const rating = i < 5 ? 8.0 : 2.0;
      docs.push({
        id: `PMR-${prefix}-R${i}`,
        player_id: pRecId,
        player_name: 'Recency Player',
        match_id: `${prefix}-RM-${i}`,
        match_date: new Date(now - i * 86400000),
        format: 'T20',
        role: 'BATSMAN',
        batting_rating: rating,
        bowling_rating: rating,
        fielding_rating: rating,
        impact_rating: rating,
        overall_rating: rating,
        component_availability: { batting: true, bowling: true, fielding: true, impact: true },
        verification_status: 'VERIFIED'
      });
    }
    await db.models.PlayerMatchRating.insertMany(docs);
    playerRatingService.invalidateCareerRatingsCache(pRecId);
    const career = await playerRatingService.getCareerRatings(pRecId);
    // Weighted avg = (5*1.25*8.0 + 1*1.0*2.0) / (5*1.25 + 1.0) = 52 / 7.25 = 7.172 -> 7.2 (unweighted would be 42/6 = 7.0)
    assert.strictEqual(career.raw_overall_rating, 7.2);
    assert.strictEqual(career.components.batting, 7.2, 'components.batting must use 1.25x recency');
    assert.strictEqual(career.components.bowling, 7.2, 'components.bowling must use 1.25x recency');
    assert.strictEqual(career.formats.T20.rating, 7.2, 'formats.T20.rating must use 1.25x recency');
    console.log('PASS 3: getCareerRatings applies 1.25x recency to components.* and formats.*');

    // 4. getPlayerForm always includes batting_trend and bowling_trend
    const form = await playerRatingService.getPlayerForm(pRecId, 6);
    assert.ok('batting_trend' in form, 'form must include batting_trend');
    assert.ok('bowling_trend' in form, 'form must include bowling_trend');
    assert.strictEqual(form.batting_trend, 'IMPROVING');
    assert.strictEqual(form.bowling_trend, 'IMPROVING');
    console.log('PASS 4: getPlayerForm includes batting_trend and bowling_trend');
  } finally {
    await Promise.all([
      db.models.Match.deleteMany({ id: new RegExp(`^${prefix}`) }),
      db.models.Innings.deleteMany({ id: new RegExp(`^${prefix}`) }),
      db.models.InningsBatter.deleteMany({ id: new RegExp(`^${prefix}`) }),
      db.models.PlayerMatchRating.deleteMany({ player_id: new RegExp(`^${prefix}`) })
    ]);
  }

  console.log('\nALL PHASE 1 TESTS PASSED!\n');
  process.exit(0);
}

run().catch((err) => {
  console.error('Phase 1 test failed:', err);
  process.exit(1);
});

