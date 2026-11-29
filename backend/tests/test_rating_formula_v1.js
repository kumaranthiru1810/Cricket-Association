/**
 * tests/test_rating_formula_v1.js
 * Phase 0 Lock-in Unit Tests for RATING_FORMULA_VERSION = 1.
 * Locks in current outputs for cases (a) through (g).
 */

const assert = require('assert');
const playerRatingService = require('../services/playerRatingService');
const { RATING_FORMULA_VERSION } = require('../config/ratingBenchmarks');

assert.strictEqual(RATING_FORMULA_VERSION, 1, 'RATING_FORMULA_VERSION must be 1 in Phase 0');

console.log('\n=== PHASE 0: RATING FORMULA V1 LOCK-IN TESTS ===\n');

// (a) T20: 45 (30 balls), 6x4, not out, team won, no bowl
const caseA = playerRatingService.calculateMatchRating({
  battingStats: { runs: 45, balls: 30, fours: 6, sixes: 0, is_out: false },
  matchContext: { team_won: true },
  role: 'BATSMAN',
  format: 'T20'
});
console.log('(a) T20 45*(30) 6x4 won:', caseA);
assert.strictEqual(caseA.batting_rating, 8.0);
assert.strictEqual(caseA.impact_rating, 7.3);
assert.strictEqual(caseA.overall_rating, 7.9);

// (b) T20: 0 (1 ball, not out), 4 overs 1/22, 2 catches, Bowler role
const caseB = playerRatingService.calculateMatchRating({
  battingStats: { runs: 0, balls: 1, fours: 0, sixes: 0, is_out: false },
  bowlingStats: { overs: 4, balls_bowled: 24, wickets: 1, runs_conceded: 22, maidens: 0 },
  fieldingStats: { catches: 2, direct_hit_run_outs: 0, assisted_run_outs: 0, stumpings: 0 },
  matchContext: { team_won: false },
  role: 'BOWLER',
  format: 'T20'
});
console.log('(b) T20 0(1) NO, 4ov 1/22, 2c:', caseB);
assert.strictEqual(caseB.batting_rating, null);
assert.strictEqual(caseB.bowling_rating, 6.0);
assert.strictEqual(caseB.fielding_rating, 8.6);
assert.strictEqual(caseB.impact_rating, 5.0);
assert.strictEqual(caseB.overall_rating, 6.4);

// (c) Multi-day: 120 (210 balls), 2 wkts 3.0 econ (10 overs 2/30), All-rounder
const caseC = playerRatingService.calculateMatchRating({
  battingStats: { runs: 120, balls: 210, fours: 0, sixes: 0, is_out: true, innings_batted: 1 },
  bowlingStats: { overs: 10, balls_bowled: 60, wickets: 2, runs_conceded: 30, maidens: 0 },
  matchContext: { team_won: false },
  role: 'ALL_ROUNDER',
  format: 'MULTI_DAY'
});
console.log('(c) MULTI_DAY 120(210), 2w 3.0econ:', caseC);
assert.strictEqual(caseC.batting_rating, 7.7);
assert.strictEqual(caseC.bowling_rating, 6.7);
assert.strictEqual(caseC.impact_rating, 7.8);
assert.strictEqual(caseC.overall_rating, 7.7);

// (d) T10: 20 (6 balls, 3 sixes, not out), 1 over 0/20, Batsman
const caseD = playerRatingService.calculateMatchRating({
  battingStats: { runs: 20, balls: 6, fours: 0, sixes: 3, is_out: false },
  bowlingStats: { overs: 1, balls_bowled: 6, wickets: 0, runs_conceded: 20, maidens: 0 },
  matchContext: { team_won: false },
  role: 'BATSMAN',
  format: 'T10'
});
console.log('(d) T10 20*(6, 3x6), 1ov 0/20:', caseD);
assert.strictEqual(caseD.batting_rating, 8.2);
assert.strictEqual(caseD.bowling_rating, 3.2);
assert.strictEqual(caseD.impact_rating, 5.8);
assert.strictEqual(caseD.role, 'ALL_ROUNDER');
assert.strictEqual(caseD.overall_rating, 5.7);

// (e) Batsman DNB, 1 catch, team won
const caseE = playerRatingService.calculateMatchRating({
  battingStats: null,
  bowlingStats: null,
  fieldingStats: { catches: 1, direct_hit_run_outs: 0, assisted_run_outs: 0, stumpings: 0 },
  matchContext: { team_won: true },
  role: 'BATSMAN',
  format: 'T20'
});
console.log('(e) Batsman DNB, 1c, won:', caseE);
assert.strictEqual(caseE.batting_rating, null);
assert.strictEqual(caseE.bowling_rating, null);
assert.strictEqual(caseE.fielding_rating, 6.8);
assert.strictEqual(caseE.impact_rating, 6.5);
assert.strictEqual(caseE.overall_rating, 6.8);

// (f) T20 batsman 20 off 6 balls 3 sixes (not out) + 1 over 0/20
const caseF = playerRatingService.calculateMatchRating({
  battingStats: { runs: 20, balls: 6, fours: 0, sixes: 3, is_out: false },
  bowlingStats: { overs: 1, balls_bowled: 6, wickets: 0, runs_conceded: 20, maidens: 0 },
  matchContext: { team_won: false },
  role: 'BATSMAN',
  format: 'T20'
});
console.log('(f) T20 20*(6, 3x6), 1ov 0/20:', caseF);
assert.strictEqual(caseF.batting_rating, 7.5);
assert.strictEqual(caseF.bowling_rating, 3.1);
assert.strictEqual(caseF.impact_rating, 5.8);
assert.strictEqual(caseF.role, 'ALL_ROUNDER');
assert.strictEqual(caseF.overall_rating, 5.4);

// (g) Bowler 1/22 in 4 overs, 2 catches: golden duck (out, 1 ball) vs not-out (0 runs, 1 ball)
const caseGDuck = playerRatingService.calculateMatchRating({
  battingStats: { runs: 0, balls: 1, fours: 0, sixes: 0, is_out: true },
  bowlingStats: { overs: 4, balls_bowled: 24, wickets: 1, runs_conceded: 22, maidens: 0 },
  fieldingStats: { catches: 2, direct_hit_run_outs: 0, assisted_run_outs: 0, stumpings: 0 },
  matchContext: { team_won: false },
  role: 'BOWLER',
  format: 'T20'
});
console.log('(g-duck) T20 Bowler 1/22, 2c, golden duck:', caseGDuck);
assert.strictEqual(caseGDuck.batting_rating, 1.8);
assert.strictEqual(caseGDuck.bowling_rating, 6.0);
assert.strictEqual(caseGDuck.fielding_rating, 8.6);
assert.strictEqual(caseGDuck.impact_rating, 5.0);
assert.strictEqual(caseGDuck.role, 'ALL_ROUNDER');
assert.strictEqual(caseGDuck.overall_rating, 4.6);

const caseGNotOut = playerRatingService.calculateMatchRating({
  battingStats: { runs: 0, balls: 1, fours: 0, sixes: 0, is_out: false },
  bowlingStats: { overs: 4, balls_bowled: 24, wickets: 1, runs_conceded: 22, maidens: 0 },
  fieldingStats: { catches: 2, direct_hit_run_outs: 0, assisted_run_outs: 0, stumpings: 0 },
  matchContext: { team_won: false },
  role: 'BOWLER',
  format: 'T20'
});
console.log('(g-notout) T20 Bowler 1/22, 2c, 0*(1):', caseGNotOut);
assert.strictEqual(caseGNotOut.overall_rating, 6.4);

console.log('\nALL PHASE 0 V1 LOCK-IN TESTS PASSED!\n');
