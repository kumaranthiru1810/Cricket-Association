/**
 * backend/tests/test_match_result_and_integrity.js
 * Regression tests for single-source-of-truth result computation,
 * innings-vs-delivery totals integrity verification & repair, tie, and chase wickets margin.
 */

const path = require('path');
const assert = require('assert');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const db = require('../config/db');
const { computeMatchResult, verifyInningsTotals } = require('../services/scoring/resultService');

async function seedOverDeliveries(matchId, inningsId, inningsNumber, battingTeamId, bowlingTeamId, totalRunsTarget, wicketsCount, oversCount) {
  const deliveries = [];
  const totalBalls = oversCount * 6;
  const baseRunsPerBall = Math.floor(totalRunsTarget / totalBalls);
  let remainder = totalRunsTarget - (baseRunsPerBall * totalBalls);

  for (let idx = 0; idx < totalBalls; idx++) {
    const overNum = Math.floor(idx / 6) + 1;
    const ballNum = (idx % 6) + 1;
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder--;
    const runsBatter = baseRunsPerBall + extra;
    const isWicket = idx < wicketsCount;

    deliveries.push({
      id: `DEL-TEST-${matchId}-${inningsNumber}-${idx + 1}`,
      match_id: matchId,
      innings_id: inningsId,
      innings_number: inningsNumber,
      over_number: overNum,
      ball_number: ballNum,
      striker_id: `BAT-${battingTeamId}-1`,
      non_striker_id: `BAT-${battingTeamId}-2`,
      bowler_id: `BWL-${bowlingTeamId}-1`,
      runs_batter: runsBatter,
      runs_extras: 0,
      total_runs: runsBatter,
      extra_type: 'NONE',
      is_legal_delivery: true,
      wicket: isWicket,
      wicket_type: isWicket ? 'BOWLED' : 'NONE',
      dismissed_player_id: isWicket ? `BAT-${battingTeamId}-1` : null,
      timestamp: new Date(Date.now() + idx * 10)
    });
  }
  await db.models.Delivery.insertMany(deliveries);
}

async function run() {
  await db.initDb();
  const { Team, Match, Innings, Delivery, AuditLog } = db.models;

  const ts = Date.now();
  const lionsId = `TM-LIONS-TEST-${ts}`;
  const tigersId = `TM-TIGERS-TEST-${ts}`;
  const matchId = `MAT-RESULT-TEST-${ts}`;

  try {
    await Team.create([
      { id: lionsId, name: 'Lions', short_name: 'LIO', status: 'ACTIVE' },
      { id: tigersId, name: 'Tigers', short_name: 'TIG', status: 'ACTIVE' }
    ]);

    const xiLions = Array.from({ length: 11 }, (_, i) => `P-L-${ts}-${i + 1}`);
    const xiTigers = Array.from({ length: 11 }, (_, i) => `P-T-${ts}-${i + 1}`);

    await Match.create({
      id: matchId,
      team_a_id: lionsId,
      team_b_id: tigersId,
      team_a_name: 'Lions',
      team_b_name: 'Tigers',
      team_a_playing_xi: xiLions,
      team_b_playing_xi: xiTigers,
      overs_per_side: 10,
      status: 'COMPLETED',
      current_innings_number: 2,
      target_runs: 92
    });

    const inn1Id = `INN-${matchId}-1`;
    const inn2Id = `INN-${matchId}-2`;

    await Innings.create([
      {
        id: inn1Id,
        match_id: matchId,
        innings_number: 1,
        batting_team_id: lionsId,
        bowling_team_id: tigersId,
        total_runs: 91,
        wickets: 3,
        overs: 10,
        balls: 0,
        is_completed: true
      },
      {
        id: inn2Id,
        match_id: matchId,
        innings_number: 2,
        batting_team_id: tigersId,
        bowling_team_id: lionsId,
        total_runs: 82,
        wickets: 2,
        overs: 10,
        balls: 0,
        target: 92,
        is_completed: true
      }
    ]);

    await seedOverDeliveries(matchId, inn1Id, 1, lionsId, tigersId, 91, 3, 10);
    await seedOverDeliveries(matchId, inn2Id, 2, tigersId, lionsId, 82, 2, 10);

    console.log('1. Testing exact replay (Lions 91/3 vs Tigers 82/2 in 10 overs)...');
    const integrity1 = await verifyInningsTotals(matchId, { repair: true, logAudit: false });
    assert.strictEqual(integrity1.ok, true, 'Innings totals must equal delivery sums');

    const [matchDoc, inn1Doc, inn2Doc, teamDocs] = await Promise.all([
      Match.findOne({ id: matchId }).lean(),
      Innings.findOne({ id: inn1Id }).lean(),
      Innings.findOne({ id: inn2Id }).lean(),
      Team.find({ id: { $in: [lionsId, tigersId] } }).lean()
    ]);

    const res1 = computeMatchResult(matchDoc, inn1Doc, inn2Doc, teamDocs);
    assert.strictEqual(res1.winner_id, lionsId);
    assert.strictEqual(res1.result_summary, 'Lions won by 9 runs');
    assert.strictEqual(res1.margin_type, 'RUNS');
    assert.strictEqual(res1.margin, 9);
    assert.strictEqual(res1.super_over_needed, false);

    console.log('2. Testing Tie result...');
    const resTie = computeMatchResult(
      matchDoc,
      { batting_team_id: lionsId, total_runs: 91, wickets: 3 },
      { batting_team_id: tigersId, total_runs: 91, wickets: 4, target: 92 },
      teamDocs
    );
    assert.strictEqual(resTie.winner_id, 'TIE');
    assert.strictEqual(resTie.result_summary, 'Match Tied');
    assert.strictEqual(resTie.super_over_needed, true);

    console.log('3. Testing Chase success with squad-size wickets margin (8-player squad => max 7 wickets)...');
    const smallSquadMatch = {
      ...matchDoc,
      team_b_playing_xi: xiTigers.slice(0, 8) // 8 players => max 7 wickets
    };
    const resChase = computeMatchResult(
      smallSquadMatch,
      { batting_team_id: lionsId, total_runs: 91, wickets: 3 },
      { batting_team_id: tigersId, total_runs: 92, wickets: 2, target: 92 },
      teamDocs
    );
    assert.strictEqual(resChase.winner_id, tigersId);
    assert.strictEqual(resChase.margin_type, 'WICKETS');
    assert.strictEqual(resChase.margin, 5, '8-player squad losing 2 wickets must win by 7 - 2 = 5 wickets');
    assert.strictEqual(resChase.result_summary, 'Tigers won by 5 wickets');

    console.log('4. Testing total_runs desync detection, repair & result recomputation...');
    // Corrupt Innings 2 total_runs to 85 (which caused "Lions won by 6 runs" bug)
    await Innings.updateOne({ id: inn2Id }, { $set: { total_runs: 85 } });
    await Match.updateOne({ id: matchId }, { $set: { result_summary: 'Lions won by 6 runs', winner_id: lionsId } });

    const integrityRepair = await verifyInningsTotals(matchId, { repair: true, logAudit: true });
    assert.strictEqual(integrityRepair.ok, false, 'Must detect total_runs desync');
    assert.strictEqual(integrityRepair.repaired, true, 'Must repair desynced innings');
    assert.strictEqual(integrityRepair.mismatches.length, 1);

    const repairedInn2 = await Innings.findOne({ id: inn2Id }).lean();
    const repairedMatch = await Match.findOne({ id: matchId }).lean();
    assert.strictEqual(repairedInn2.total_runs, 82, 'Innings 2 total_runs must be repaired to 82');
    assert.strictEqual(repairedMatch.result_summary, 'Lions won by 9 runs', 'Match result_summary must be recomputed to 9 runs');
    assert.strictEqual(repairedMatch.winner_id, lionsId);

    console.log('\n✅ ALL MATCH RESULT & INTEGRITY REGRESSION TESTS PASSED!');
  } finally {
    await Delivery.deleteMany({ match_id: matchId });
    await Innings.deleteMany({ match_id: matchId });
    await Match.deleteMany({ id: matchId });
    await Team.deleteMany({ id: { $in: [lionsId, tigersId] } });
    await AuditLog.deleteMany({ entity_id: matchId });
    await db.mongoose?.disconnect?.().catch(() => {});
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Test failed:', err);
    process.exit(1);
  });

