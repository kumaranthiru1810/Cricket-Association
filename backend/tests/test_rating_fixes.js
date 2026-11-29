/**
 * tests/test_rating_fixes.js
 * Tests for Fixes 1 & 2:
 * 1. { notify: false } suppresses RATING_UPDATED notifications; data_quality_flag=true never emits notifications
 * 2. getPlayerForm excludes data_quality_flag=true rows; getPlayerMatchRatings includes data_quality_flag
 */

const assert = require('assert');
const db = require('../config/db');
const playerRatingService = require('../services/playerRatingService');

async function run() {
  console.log('\n=== POST-PHASE-3 FIXES TESTS ===\n');
  await db.initDb();

  const prefix = `TEST-FIX-${Date.now()}`;
  const matchClean = `${prefix}-M1`;
  const matchBad = `${prefix}-M2`;
  const pId = `${prefix}-P1`;

  try {
    await db.models.Match.insertMany([
      {
        id: matchClean,
        tournament_id: `${prefix}-T1`,
        tournament_name: 'Clean Cup',
        match_date: new Date(),
        match_type: 'T20',
        overs_per_side: 20,
        team_a_id: `${prefix}-TA`,
        team_b_id: `${prefix}-TB`,
        status: 'COMPLETED',
        winner_id: `${prefix}-TA`
      },
      {
        id: matchBad,
        tournament_id: `${prefix}-T1`,
        tournament_name: 'Clean Cup',
        match_date: new Date(),
        match_type: 'T20',
        overs_per_side: 20,
        team_a_id: `${prefix}-TA`,
        team_b_id: `${prefix}-TB`,
        status: 'COMPLETED',
        winner_id: `${prefix}-TA`
      }
    ]);

    await db.models.Innings.insertMany([
      { id: `${matchClean}-I1`, match_id: matchClean, innings_number: 1, batting_team_id: `${prefix}-TA`, bowling_team_id: `${prefix}-TB`, total_runs: 150 },
      { id: `${matchBad}-I1`, match_id: matchBad, innings_number: 1, batting_team_id: `${prefix}-TA`, bowling_team_id: `${prefix}-TB`, total_runs: 165 }
    ]);

    await db.models.InningsBatter.insertMany([
      { id: `${matchClean}-B1`, innings_id: `${matchClean}-I1`, match_id: matchClean, player_id: pId, player_name: 'Fix Test Player', runs: 45, balls: 30, fours: 6, sixes: 0, is_out: false },
      { id: `${matchBad}-B1`, innings_id: `${matchBad}-I1`, match_id: matchBad, player_id: pId, player_name: 'Fix Test Player', runs: 12153, balls: 76, fours: 0, sixes: 0, is_out: false }
    ]);

    // 1a. { notify: false } must NOT create Notification
    await playerRatingService.recalculateMatchRatings(matchClean, { notify: false });
    let notifs = await db.models.Notification.find({ reference_id: pId, type: 'RATING_UPDATED' }).lean();
    assert.strictEqual(notifs.length, 0, 'notify:false must not create RATING_UPDATED notifications');

    // 1b. notify:true on clean match creates Notification, but flagged match NEVER creates Notification
    await playerRatingService.recalculateMatchRatings(matchBad, { notify: true });
    notifs = await db.models.Notification.find({ reference_id: pId, type: 'RATING_UPDATED' }).lean();
    assert.strictEqual(notifs.length, 0, 'data_quality_flag=true row must never emit RATING_UPDATED notification');

    await playerRatingService.recalculateMatchRatings(matchClean, { notify: true });
    notifs = await db.models.Notification.find({ reference_id: pId, type: 'RATING_UPDATED' }).lean();
    assert.strictEqual(notifs.length, 1, 'notify:true on clean match must emit RATING_UPDATED notification');
    console.log('PASS 1: notify:false and data_quality_flag notification suppression');

    // 2. getPlayerForm excludes data_quality_flag=true, while getPlayerMatchRatings returns data_quality_flag
    const form = await playerRatingService.getPlayerForm(pId, 10);
    assert.strictEqual(form.matches.length, 1, 'getPlayerForm must exclude flagged row');
    assert.strictEqual(form.matches[0].match_id, matchClean);

    const list = await playerRatingService.getPlayerMatchRatings(pId, 10);
    assert.strictEqual(list.length, 2, 'getPlayerMatchRatings must include flagged row for UI warning');
    const flaggedRow = list.find(r => r.match_id === matchBad);
    assert.strictEqual(flaggedRow.data_quality_flag, true);
    assert.ok(Array.isArray(flaggedRow.data_quality_reasons) && flaggedRow.data_quality_reasons.length > 0);
    console.log('PASS 2: getPlayerForm excludes flagged rows & getPlayerMatchRatings exposes data_quality_flag');
  } finally {
    await Promise.all([
      db.models.Match.deleteMany({ id: new RegExp(`^${prefix}`) }),
      db.models.Innings.deleteMany({ id: new RegExp(`^${prefix}`) }),
      db.models.InningsBatter.deleteMany({ id: new RegExp(`^${prefix}`) }),
      db.models.PlayerMatchRating.deleteMany({ player_id: new RegExp(`^${prefix}`) }),
      db.models.Notification.deleteMany({ reference_id: pId })
    ]);
  }

  console.log('\nALL POST-PHASE-3 FIXES TESTS PASSED!\n');
  process.exit(0);
}

run().catch((err) => {
  console.error('Fixes test failed:', err);
  process.exit(1);
});

