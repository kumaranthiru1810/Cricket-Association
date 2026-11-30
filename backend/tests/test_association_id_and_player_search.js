/**
 * backend/tests/test_association_id_and_player_search.js
 * Comprehensive tests for Feature 1 (Player Search & Selection) & Feature 2 (Year-Based Association Player ID).
 */

const path = require('path');
const assert = require('assert');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const db = require('../config/db');
const associationIdService = require('../services/associationIdService');
const playerLookupService = require('../services/playerLookupService');
const playerService = require('../services/playerService');
const { migrateAssociationPlayerIds } = require('../scripts/migrate_association_player_ids');

async function run() {
  await db.initDb();
  const { User, Player, Team, TeamRegistration, AssociationPlayerCounter } = db.models;

  const ts = Date.now();
  const testYearFuture = 2099; // Isolated future year for deterministic reset/concurrency tests
  const testEmails = [
    `arun_test_a_${ts}@example.com`,
    `arun_test_b_${ts}@example.com`,
    `unverified_test_${ts}@example.com`,
    `rejected_test_${ts}@example.com`
  ];
  const testIds = [
    `PLY-TEST-A-${ts}`,
    `PLY-TEST-B-${ts}`,
    `PLY-TEST-UNV-${ts}`,
    `PLY-TEST-REJ-${ts}`
  ];
  const testTeamId = `TM-TEST-${ts}`;

  try {
    console.log('1. Testing Asia/Kolkata timezone year calculation & formatting...');
    // 2026-12-31T18:35:00Z == 2027-01-01 00:05:00 Asia/Kolkata
    const istNewYearInstant = new Date('2026-12-31T18:35:00.000Z');
    assert.strictEqual(associationIdService.getKolkataYear(istNewYearInstant), 2027, 'IST midnight rollover must be 2027');
    assert.strictEqual(associationIdService.formatAssociationPlayerId(2026, 1), '26CAVD001');
    assert.strictEqual(associationIdService.formatAssociationPlayerId(2027, 1), '27CAVD001');
    assert.strictEqual(associationIdService.formatAssociationPlayerId(2026, 1000), '26CAVD1000');

    console.log('2. Testing sequential ID generation & new-year reset...');
    await AssociationPlayerCounter.deleteMany({ year: { $in: [testYearFuture, testYearFuture + 1] } });
    const id1 = await associationIdService.generateNextAssociationPlayerId(new Date(`${testYearFuture}-06-15T10:00:00Z`));
    const id2 = await associationIdService.generateNextAssociationPlayerId(new Date(`${testYearFuture}-06-16T10:00:00Z`));
    const idNextYear = await associationIdService.generateNextAssociationPlayerId(new Date(`${testYearFuture + 1}-01-02T10:00:00Z`));
    assert.strictEqual(id1, '99CAVD001');
    assert.strictEqual(id2, '99CAVD002');
    assert.strictEqual(idNextYear, '00CAVD001');

    console.log('3. Testing concurrent ID generation (10 simultaneous calls)...');
    const concurrentIds = await Promise.all(
      Array.from({ length: 10 }, () =>
        associationIdService.generateNextAssociationPlayerId(new Date(`${testYearFuture}-08-01T10:00:00Z`))
      )
    );
    const uniqueSet = new Set(concurrentIds);
    assert.strictEqual(uniqueSet.size, 10, 'All 10 concurrent IDs must be unique');

    console.log('4. Creating duplicate-named verified players (ARUN) + unverified + rejected players...');
    const assocA = await associationIdService.generateNextAssociationPlayerId(new Date(`${testYearFuture}-09-01T10:00:00Z`));
    const assocB = await associationIdService.generateNextAssociationPlayerId(new Date(`${testYearFuture}-09-01T10:00:00Z`));
    const assocRej = await associationIdService.generateNextAssociationPlayerId(new Date(`${testYearFuture}-09-01T10:00:00Z`));

    await User.create([
      {
        id: testIds[0],
        associationPlayerId: assocA,
        name: 'ARUN',
        email: testEmails[0],
        mobile: '9876500001',
        role: 'PLAYER',
        status: 'ACTIVE',
        email_verified: true,
        player_details: { role: 'Batsman', batting_style: 'Right-Handed Batsman', team_name: 'Test Lions' }
      },
      {
        id: testIds[1],
        associationPlayerId: assocB,
        name: 'ARUN',
        email: testEmails[1],
        mobile: '9876500002',
        role: 'PLAYER',
        status: 'ACTIVE',
        email_verified: true,
        player_details: { role: 'Bowler', batting_style: 'Left-Handed Batsman', bowling_style: 'Left-Arm Fast' }
      },
      {
        id: testIds[2],
        name: 'UNVERIFIED PLAYER',
        email: testEmails[2],
        mobile: '9876500003',
        role: 'PLAYER',
        status: 'PENDING',
        email_verified: false
      },
      {
        id: testIds[3],
        associationPlayerId: assocRej,
        name: 'REJECTED PLAYER',
        email: testEmails[3],
        mobile: '9876500004',
        role: 'PLAYER',
        status: 'REJECTED',
        email_verified: true
      }
    ]);

    console.log('5. Testing ID is never reused after rejection/deletion...');
    const assocAfterRej = await associationIdService.generateNextAssociationPlayerId(new Date(`${testYearFuture}-09-01T10:00:00Z`));
    assert.notStrictEqual(assocAfterRej, assocRej, 'ID must never be reused');

    console.log('6. Testing search by Full Name (identical names), Email, and Association ID...');
    playerLookupService.clearSearchCache();
    const byName = await playerLookupService.searchVerifiedPlayers('ARUN', 15, { allowNameAndId: true, minLength: 2 });
    const matchedTestAruns = byName.filter((p) => p.email === testEmails[0] || p.email === testEmails[1]);
    assert.strictEqual(matchedTestAruns.length, 2, 'Search by identical Full Name must return BOTH ARUN accounts');
    assert.ok(matchedTestAruns.every((p) => p.associationPlayerId && p.verificationStatus === 'VERIFIED'));

    const byEmail = await playerLookupService.searchVerifiedPlayers(testEmails[1], 15, { allowNameAndId: true, minLength: 2 });
    assert.strictEqual(byEmail.length, 1);
    assert.strictEqual(byEmail[0].associationPlayerId, assocB);

    const byAssocId = await playerLookupService.searchVerifiedPlayers(assocA, 15, { allowNameAndId: true, minLength: 2 });
    assert.strictEqual(byAssocId.length, 1);
    assert.strictEqual(byAssocId[0].email, testEmails[0]);

    console.log('7. Testing unverified and rejected players are excluded from search & rejected on lookup...');
    const unvSearch = await playerLookupService.searchVerifiedPlayers(testEmails[2], 15, { allowNameAndId: true, minLength: 2 });
    assert.strictEqual(unvSearch.length, 0);
    const rejLookup = await playerLookupService.getVerifiedPlayerProfile({ email: testEmails[3] });
    assert.strictEqual(rejLookup.verified, false);
    assert.strictEqual(rejLookup.code, 'INELIGIBLE');

    console.log('8. Testing lookup by playerId & associationPlayerId...');
    const byIdLookup = await playerLookupService.getVerifiedPlayerProfile({ playerId: testIds[1] });
    assert.strictEqual(byIdLookup.verified, true);
    assert.strictEqual(byIdLookup.player.email, testEmails[1]);
    assert.strictEqual(byIdLookup.player.associationPlayerId, assocB);

    console.log('9. Testing permanent ID protection against profile modification...');
    let modifyBlocked = false;
    try {
      await playerService.updateProfile(testIds[0], testEmails[0], { associationPlayerId: '26CAVD999' });
    } catch (err) {
      modifyBlocked = err.status === 403;
    }
    assert.strictEqual(modifyBlocked, true, 'Modifying associationPlayerId must throw 403');

    // Verify Mongoose immutable protection on existing associationPlayerId
    await User.updateOne({ id: testIds[0] }, { $set: { associationPlayerId: '26CAVD999' } });
    const reloaded = await User.findOne({ id: testIds[0] }).lean();
    assert.strictEqual(reloaded.associationPlayerId, assocA, 'associationPlayerId must remain permanent');

    console.log('10. Testing migration idempotency...');
    await migrateAssociationPlayerIds({ closeOnFinish: false });
    const migSummary = await migrateAssociationPlayerIds({ closeOnFinish: false });
    assert.strictEqual(migSummary.migratedUsers, 0);
    assert.strictEqual(migSummary.migratedPlayers, 0);

    console.log('\n✅ ALL ASSOCIATION ID & PLAYER SEARCH TESTS PASSED!');
  } finally {
    await User.deleteMany({ email: { $in: testEmails } });
    await Player.deleteMany({ email: { $in: testEmails } });
    await Team.deleteMany({ id: testTeamId });
    await TeamRegistration.deleteMany({ id: testTeamId });
    await AssociationPlayerCounter.deleteMany({ year: { $in: [testYearFuture, testYearFuture + 1] } });
    await db.mongoose?.disconnect?.().catch(() => {});
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Test failed:', err);
    process.exit(1);
  });

