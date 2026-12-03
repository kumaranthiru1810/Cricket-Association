/**
 * backend/tests/test_dynamic_dls_workflow.js
 * Comprehensive automated test suite for CFVD Complete Dynamic DLS Workflow (20 Scenarios)
 */

const assert = require('assert');
const db = require('../config/db');
const dlsService = require('../services/dlsService');
const dlsWorkflowService = require('../services/scoring/dlsWorkflowService');
const resultService = require('../services/scoring/resultService');
const scoringEngine = require('../services/scoringEngine');
const socketService = require('../services/socketService');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  PASS: ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`  FAIL: ${name}\n    Error: ${err.message || err}`);
    failed += 1;
  }
}

async function runTests() {
  console.log('\n==================================================');
  console.log('CFVD COMPLETE DYNAMIC DLS WORKFLOW TEST SUITE');
  console.log('==================================================\n');

  await db.initDb();

  const TEST_MATCH_ID = 'M-DLS-TEST-25';
  const TEST_INN1_ID = `INN-${TEST_MATCH_ID}-1`;
  const TEST_INN2_ID = `INN-${TEST_MATCH_ID}-2`;

  // Clean previous test match state
  await db.models.Match.deleteMany({ id: TEST_MATCH_ID });
  await db.models.Innings.deleteMany({ match_id: TEST_MATCH_ID });
  await db.models.Delivery.deleteMany({ match_id: TEST_MATCH_ID });
  await db.models.InningsBatter.deleteMany({ innings_id: { $in: [TEST_INN1_ID, TEST_INN2_ID] } });
  await db.models.InningsBowler.deleteMany({ innings_id: { $in: [TEST_INN1_ID, TEST_INN2_ID] } });

  // Setup 25-over match: Team A 160/7 in 25 overs, Team B chasing 161
  await db.models.Match.create({
    id: TEST_MATCH_ID,
    tournament_id: 'T-2026-CFVD-LEAGUE',
    tournament_name: 'CFVD District League 2026',
    team_a_id: 'TM-DLS-A',
    team_b_id: 'TM-DLS-B',
    team_a_name: 'Virudhunagar XI',
    team_b_name: 'Sivakasi Strikers',
    overs_per_side: 25,
    status: 'LIVE',
    current_innings_number: 2,
    assigned_scorer_id: 'SCR-101',
    target_runs: 161,
    score_a: '160/7 (25.0 Ov)',
    score_b: '0/0 (0.0 Ov)',
    dls_config: {
      original_overs: 25,
      proposed_min_overs: 5,
      interruption_checkpoint_overs: 10,
      official_fifty_pct_overs: 12.3,
      enforce_rule_13_threshold: false
    }
  });

  await db.models.Innings.create({
    id: TEST_INN1_ID,
    match_id: TEST_MATCH_ID,
    innings_number: 1,
    batting_team_id: 'TM-DLS-A',
    bowling_team_id: 'TM-DLS-B',
    total_runs: 160,
    wickets: 7,
    overs: 25,
    balls: 0,
    status: 'COMPLETED',
    is_completed: true
  });

  await db.models.Innings.create({
    id: TEST_INN2_ID,
    match_id: TEST_MATCH_ID,
    innings_number: 2,
    batting_team_id: 'TM-DLS-B',
    bowling_team_id: 'TM-DLS-A',
    total_runs: 48,
    wickets: 1,
    overs: 6,
    balls: 0,
    target: 161,
    status: 'LIVE',
    is_completed: false,
    current_striker_id: 'PL-B1',
    current_non_striker_id: 'PL-B2',
    current_bowler_id: 'PL-A1'
  });

  const authorizedScorer = { id: 'SCR-101', name: 'K. Murugan', role: 'SCORER' };
  const unauthorizedScorer = { id: 'SCR-999', name: 'Other Scorer', role: 'SCORER' };
  const playerActor = { id: 'PL-101', name: 'Player', role: 'PLAYER' };

  // Track Socket.IO events
  const emittedEvents = [];
  const origEmit = socketService.emitScoreUpdate;
  socketService.emitScoreUpdate = (mid, payload) => {
    emittedEvents.push({ mid, payload });
    if (typeof origEmit === 'function') {
      try { origEmit.call(socketService, mid, payload); } catch (_e) {}
    }
  };

  // 1-3. Normal 25-over match, 160/7, Team B chases 161
  await test('1-3. Normal 25-over match (160/7 -> Target 161) keeps DLS inactive', async () => {
    const state = await dlsWorkflowService.getDlsState(TEST_MATCH_ID);
    assert.strictEqual(state.success, true);
    assert.strictEqual(state.data.telemetry.dlsActive, false);
    assert.strictEqual(state.data.telemetry.originalTarget, 161);
    assert.strictEqual(state.data.telemetry.activeTarget, 161);
    assert.strictEqual(state.data.telemetry.runsRequired, 113);
    assert.strictEqual(state.data.telemetry.oversRemaining, '19.0');
  });

  // 4. Rain before 5 overs (minimum overs check)
  await test('4. Rain before 5 overs flags minimum-overs condition when revisedOvers < 5', async () => {
    const check = dlsService.checkMinimumOversCondition({
      oversPlayed: '3.2',
      revisedOvers: 4,
      dlsConfig: { original_overs: 25, proposed_min_overs: 5, official_fifty_pct_overs: 12.3 }
    });
    assert.strictEqual(check.min_overs_satisfied, false);
    assert(check.message.includes('Minimum overs condition not satisfied'));
  });

  // 5 & 12. Rain after 5 overs (6.0 overs, 48/1) -> reduced to 20 overs
  await test('5 & 12. Rain after 6 overs reduces overs to 20 and computes verified pending DLS target', async () => {
    const res = await dlsWorkflowService.recordInterruptionAndCalculate(TEST_MATCH_ID, {
      reason: 'Rain',
      revisedOvers: 20,
      interruptionTime: '14:30',
      expectedRestartTime: '15:00'
    }, authorizedScorer);

    assert.strictEqual(res.success, true);
    assert.strictEqual(res.data.dls.approval_status, 'PENDING_APPROVAL');
    assert.strictEqual(res.data.dls.version, 1);
    assert.strictEqual(res.data.dls.interruptions.length, 1);
    assert(res.data.dls.pending_calculation.revisedTarget < 161, 'Revised target must drop when overs reduced from 25 to 20');
    // Unapproved calculation must NOT overwrite official target
    assert.strictEqual(res.data.telemetry.activeTarget, 161);
    assert.strictEqual(res.data.telemetry.dlsActive, false);
  });

  // 20b. Public viewer endpoint must NOT expose unapproved pending calculation
  await test('20b. Public viewer endpoint hides unapproved pending DLS calculation', async () => {
    const pub = await dlsWorkflowService.getDlsState(TEST_MATCH_ID, { publicOnly: true });
    assert.strictEqual(pub.data.dls.pending_calculation, null);
    assert.strictEqual(pub.data.telemetry.activeTarget, 161);
  });

  // 15. Unauthorized approval must be rejected with 403
  await test('15. Unauthorized scorer / player cannot approve DLS (403 Forbidden)', async () => {
    await assert.rejects(
      () => dlsWorkflowService.approveDLS(TEST_MATCH_ID, { version: 1 }, unauthorizedScorer),
      (err) => err.status === 403
    );
    await assert.rejects(
      () => dlsWorkflowService.approveDLS(TEST_MATCH_ID, { version: 1 }, playerActor),
      (err) => err.status === 403
    );
  });

  // 14. Scorer rejection preserves original target
  await test('14. Scorer rejection clears pending calculation and preserves official target', async () => {
    const rej = await dlsWorkflowService.rejectDLS(TEST_MATCH_ID, { notes: 'Re-checking restart time' }, authorizedScorer);
    assert.strictEqual(rej.data.dls.approval_status, 'REJECTED');
    assert.strictEqual(rej.data.dls.pending_calculation, null);
    assert.strictEqual(rej.data.telemetry.activeTarget, 161);
  });

  // 13 & 19. Recalculate and Approve DLS -> updates Match, Innings, and emits Socket.IO
  let v1Target = null;
  await test('13 & 19. Assigned scorer approves DLS -> updates official target & emits Socket.IO', async () => {
    const recalc = await dlsWorkflowService.recalculateDLS(TEST_MATCH_ID, {}, authorizedScorer);
    const pendingV = recalc.data.dls.pending_calculation.version;
    v1Target = recalc.data.dls.pending_calculation.revisedTarget;

    const app = await dlsWorkflowService.approveDLS(TEST_MATCH_ID, {
      version: pendingV,
      notes: 'Approved by assigned scorer after rain delay 1'
    }, authorizedScorer);

    assert.strictEqual(app.data.dls.approval_status, 'APPROVED');
    assert.strictEqual(app.data.dls.is_active, true);
    assert.strictEqual(app.data.telemetry.activeTarget, v1Target);

    const updatedMatch = await db.models.Match.findOne({ id: TEST_MATCH_ID }).lean();
    const updatedInn2 = await db.models.Innings.findOne({ id: TEST_INN2_ID }).lean();
    assert.strictEqual(updatedMatch.revised_target, v1Target);
    assert.strictEqual(updatedInn2.target, v1Target);
    assert(emittedEvents.some((e) => e.payload.action === 'DLS_APPROVED' && e.payload.revisedTarget === v1Target));
  });

  // 20a. Outdated calculation version prevention (409 Conflict)
  await test('20a. Outdated calculation version is rejected with 409 Conflict', async () => {
    await assert.rejects(
      () => dlsWorkflowService.recordInterruptionAndCalculate(TEST_MATCH_ID, {
        reason: 'Rain',
        revisedOvers: 18,
        expectedVersion: 1
      }, authorizedScorer),
      (err) => err.status === 409
    );
  });

  // 6 & 11. Advance to 10.0 overs -> 10-over checkpoint alert & dynamic par score update on delivery
  await test('6 & 11. 10-over checkpoint notification & dynamic par score update via deliveryService', async () => {
    await db.models.Innings.updateOne(
      { id: TEST_INN2_ID },
      { $set: { overs: 9, balls: 5, total_runs: 72, wickets: 2 } }
    );

    const delRes = await scoringEngine.recordDelivery(TEST_MATCH_ID, {
      runsBatter: 1,
      runsExtras: 0,
      extraType: 'NONE',
      isWicket: false,
      clientDeliveryId: `dls-test-10ov-${Date.now()}`
    });

    assert.strictEqual(delRes.success, true);
    assert.strictEqual(delRes.checkpoint10Alert, true, '10-over checkpoint alert must trigger at 10.0 overs');
    assert(delRes.dlsLive && delRes.dlsLive.livePar, 'Live DLS telemetry must be returned on 2nd innings delivery');
    assert(typeof delRes.dlsLive.livePar.par_score === 'number');
  });

  // 7. Rule 13 12.3-over official 50% threshold check
  await test('7. Official CFVD 12.3-over Rule 13 threshold is evaluated independently from 5-over rule', async () => {
    const before123 = dlsService.checkMinimumOversCondition({
      oversPlayed: '10.0',
      revisedOvers: 20,
      dlsConfig: { original_overs: 25, proposed_min_overs: 5, official_fifty_pct_overs: 12.3, enforce_rule_13_threshold: true }
    });
    assert.strictEqual(before123.official_threshold_satisfied, false);
    assert.strictEqual(before123.proposed_min_satisfied, true);

    const after123 = dlsService.checkMinimumOversCondition({
      oversPlayed: '12.3',
      revisedOvers: 20,
      dlsConfig: { original_overs: 25, proposed_min_overs: 5, official_fifty_pct_overs: 12.3, enforce_rule_13_threshold: true }
    });
    assert.strictEqual(after123.official_threshold_satisfied, true);
  });

  // 8 & 9 & 10. Multiple interruptions + wickets lost impact
  await test('8, 9 & 10. Second interruption at 12.0 overs preserves 1st interruption and adjusts for wickets', async () => {
    await db.models.Innings.updateOne(
      { id: TEST_INN2_ID },
      { $set: { overs: 12, balls: 0, total_runs: 90, wickets: 3 } }
    );

    const res2 = await dlsWorkflowService.recordInterruptionAndCalculate(TEST_MATCH_ID, {
      reason: 'Wet Ground',
      revisedOvers: 16,
      interruptionTime: '15:40',
      expectedRestartTime: '16:00'
    }, authorizedScorer);

    assert.strictEqual(res2.data.dls.interruptions.length, 2);
    const v2Target = res2.data.dls.pending_calculation.revisedTarget;
    assert(v2Target < v1Target, `2nd interruption revised target (${v2Target}) must be lower than 1st (${v1Target})`);

    // Higher wickets lost at same overs leaves fewer remaining resources -> lower par score
    const fewerWickets = dlsService.calculateDynamicDLS({
      team1Score: 160, team1OversAllocated: 25, team2OversAllocated: 25,
      team2CurrentScore: 90, team2OversPlayed: '12.0', team2WicketsLost: 1,
      interruptions: res2.data.dls.interruptions
    });
    const moreWickets = dlsService.calculateDynamicDLS({
      team1Score: 160, team1OversAllocated: 25, team2OversAllocated: 25,
      team2CurrentScore: 90, team2OversPlayed: '12.0', team2WicketsLost: 6,
      interruptions: res2.data.dls.interruptions
    });
    assert(moreWickets.team2ResourcesRemaining < fewerWickets.team2ResourcesRemaining);

    await dlsWorkflowService.approveDLS(TEST_MATCH_ID, {
      version: res2.data.dls.pending_calculation.version,
      notes: 'Approved 2nd interruption'
    }, authorizedScorer);
  });

  // 17. Minimum overs not satisfied -> blocks automatic DLS winner
  await test('17. Minimum overs not satisfied blocks automatic DLS winner declaration', async () => {
    await db.models.Match.updateOne({ id: TEST_MATCH_ID }, { $set: { 'dls_config.enforce_rule_13_threshold': true } });
    await assert.rejects(
      () => dlsWorkflowService.concludeDlsMatch(TEST_MATCH_ID, { action: 'COMPLETE_DLS' }, authorizedScorer),
      (err) => err.status === 400 && err.message.includes('Minimum overs condition not satisfied')
    );
    await db.models.Match.updateOne({ id: TEST_MATCH_ID }, { $set: { 'dls_config.enforce_rule_13_threshold': false } });
  });

  // 16. Abandoned / No Result handling
  await test('16. Abandoned & No-Result match handling produces NO_RESULT cleanly', async () => {
    const ab = await dlsWorkflowService.concludeDlsMatch(TEST_MATCH_ID, {
      action: 'ABANDON',
      notes: 'Abandoned due to heavy rain'
    }, authorizedScorer);
    assert.strictEqual(ab.data.status, 'ABANDONED');
    assert.strictEqual(ab.data.winnerId, 'NO_RESULT');
    assert(ab.data.resultSummary.includes('Abandoned'));
  });

  // 18. Normal match result regression testing (without DLS)
  await test('18. Normal match result regression (no DLS) works identically', async () => {
    const normalRes = resultService.computeMatchResult(
      { team_a_id: 'TA', team_b_id: 'TB', team_a_name: 'Alpha', team_b_name: 'Beta' },
      { batting_team_id: 'TA', bowling_team_id: 'TB', total_runs: 160, wickets: 7 },
      { batting_team_id: 'TB', bowling_team_id: 'TA', total_runs: 161, wickets: 4, target: 161 }
    );
    assert.strictEqual(normalRes.winner_id, 'TB');
    assert.strictEqual(normalRes.result_summary, 'Beta won by 6 wickets');
    assert.strictEqual(normalRes.margin_type, 'WICKETS');
  });

  // Cleanup test match
  await db.models.Match.deleteMany({ id: TEST_MATCH_ID });
  await db.models.Innings.deleteMany({ match_id: TEST_MATCH_ID });
  await db.models.Delivery.deleteMany({ match_id: TEST_MATCH_ID });
  await db.models.InningsBatter.deleteMany({ innings_id: { $in: [TEST_INN1_ID, TEST_INN2_ID] } });
  await db.models.InningsBowler.deleteMany({ innings_id: { $in: [TEST_INN1_ID, TEST_INN2_ID] } });

  socketService.emitScoreUpdate = origEmit;

  console.log('\n--------------------------------------------------');
  console.log(`TOTAL: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('--------------------------------------------------\n');
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('Fatal DLS test error:', err);
  process.exit(1);
});
