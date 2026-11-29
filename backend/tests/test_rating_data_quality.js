/**
 * tests/test_rating_data_quality.js
 * Phase 3i: Data-Quality Guard Unit Tests.
 */

const assert = require('assert');
const playerRatingService = require('../services/playerRatingService');

console.log('\n=== PHASE 3i: DATA-QUALITY GUARD TESTS ===\n');

// 1. 12153(76) batter -> flagged, batting_rating = null
const badBat = playerRatingService.calculateMatchRating({
  battingStats: { runs: 12153, balls: 76, fours: 0, sixes: 0, is_out: false },
  matchContext: { match_id: 'M002', player_id: 'BALA', overs_per_side: 20 },
  role: 'BATSMAN',
  format: 'T20'
});
assert.strictEqual(badBat.data_quality_flag, true);
assert.strictEqual(badBat.batting_rating, null);
assert.ok(badBat.data_quality_reasons.some(r => r.startsWith('BAT_RUNS_EXCEED_MAX_PER_BALL')));
console.log('PASS 1: 12153(76) batter flagged & batting_rating=null');

// 2. 1291 runs in 76 overs (456 balls) in T20 -> flagged, bowling_rating = null
const badBowl = playerRatingService.calculateMatchRating({
  bowlingStats: { overs: 76, balls_bowled: 456, wickets: 0, runs_conceded: 1291, maidens: 0 },
  matchContext: { match_id: 'M002', player_id: 'KARTHIK', overs_per_side: 20 },
  role: 'BOWLER',
  format: 'T20'
});
assert.strictEqual(badBowl.data_quality_flag, true);
assert.strictEqual(badBowl.bowling_rating, null);
assert.ok(badBowl.data_quality_reasons.some(r => r.startsWith('BOWL_OVERS_EXCEED_LIMIT')));
console.log('PASS 2: 1291 runs in 76 overs bowler flagged & bowling_rating=null');

// 3. Normal case unchanged
const normal = playerRatingService.calculateMatchRating({
  battingStats: { runs: 45, balls: 30, fours: 6, sixes: 0, is_out: false },
  matchContext: { overs_per_side: 20, team_total_runs: 160, team_won: true },
  role: 'BATSMAN',
  format: 'T20'
});
assert.strictEqual(normal.data_quality_flag, false);
assert.deepStrictEqual(normal.data_quality_reasons, []);
assert.strictEqual(normal.batting_rating, 8.4);
console.log('PASS 3: Normal case passes guard unchanged');

console.log('\nALL DATA-QUALITY GUARD TESTS PASSED!\n');

