/**
 * backend/tests/test_registered_player_lookup.js
 * Tests Registered Player Search, Authorized Profile Retrieval (Masked Aadhaar),
 * Verification Checks, Duplicate/Unauthorized Guards, and Team Squad DB Integrity.
 */
process.env.NODE_ENV = 'test';
const assert = require('assert');
const http = require('http');
const db = require('../config/db');
const { app } = require('../server');
const playerLookupService = require('../services/playerLookupService');
const teamAuth = require('../services/auth/teamAuth');

function requestJson(server, method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const opts = {
      hostname: '127.0.0.1',
      port: addr.port,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };
    const req = http.request(opts, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data || '{}') });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

(async () => {
  await db.initDb();
  const suffix = Date.now();
  const prefix = `testlookup${suffix}`;
  const createdUserIds = [];
  const createdTeamIds = [];
  let server;

  try {
    // Seed 6 verified players + 1 unverified player
    for (let i = 1; i <= 6; i++) {
      const id = `PLY-TEST-${suffix}-${i}`;
      createdUserIds.push(id);
      await db.models.User.create({
        id,
        name: `TEST PLAYER ${i}`,
        email: `${prefix}.${i}@gmail.com`,
        mobile: `987654321${i}`,
        aadhaar: `54329876123${i}`,
        role: 'PLAYER',
        status: 'ACTIVE',
        email_verified: true,
        player_details: { role: 'Batsman', phone: `987654321${i}`, aadhaar: `54329876123${i}` }
      });
    }

    const unverifiedId = `PLY-TEST-UNVER-${suffix}`;
    createdUserIds.push(unverifiedId);
    await db.models.User.create({
      id: unverifiedId,
      name: 'UNVERIFIED PLAYER',
      email: `${prefix}.unverified@gmail.com`,
      mobile: '9876500000',
      aadhaar: '543298769999',
      role: 'PLAYER',
      status: 'ACTIVE',
      email_verified: false,
      player_details: { role: 'Bowler' }
    });

    playerLookupService.clearSearchCache();
    server = app.listen(0);

    // 1. Min 3 chars check
    const shortRes = await requestJson(server, 'GET', '/api/players/search?email=te');
    assert.strictEqual(shortRes.status, 200);
    assert.strictEqual(shortRes.body.players.length, 0);
    console.log('PASS 1: <3 chars returns empty []');

    // 2. Autocomplete prefix search (max 5, excludes unverified, no aadhaar/phone exposed)
    const searchRes = await requestJson(server, 'GET', `/api/players/search?email=${encodeURIComponent(prefix)}`);
    assert.strictEqual(searchRes.status, 200);
    assert.strictEqual(searchRes.body.players.length, 5, 'Should cap at max 5 suggestions');
    for (const p of searchRes.body.players) {
      assert.strictEqual(p.verified, true);
      assert.ok(!p.email.includes('unverified'), 'Must exclude unverified player');
      assert.strictEqual(p.aadhaar, undefined, 'Must NOT expose aadhaar in search');
      assert.strictEqual(p.phone, undefined, 'Must NOT expose phone in search');
    }
    console.log('PASS 2: Prefix search returns max 5 verified minimal rows (no PII leak)');

    // 3. Unauthorized profile access -> 401
    const unauthRes = await requestJson(
      server,
      'GET',
      `/api/players/profile-by-email?email=${encodeURIComponent(`${prefix}.1@gmail.com`)}`
    );
    assert.strictEqual(unauthRes.status, 401);
    console.log('PASS 3: Unauthorized profile-by-email returns 401');

    // 4. Authorized profile retrieval (masked Aadhaar, never raw)
    const lookupToken = playerLookupService.issueLookupToken();
    const authRes = await requestJson(
      server,
      'GET',
      `/api/players/profile-by-email?email=${encodeURIComponent(`${prefix}.1@gmail.com`)}`,
      { 'x-lookup-token': lookupToken }
    );
    assert.strictEqual(authRes.status, 200);
    assert.strictEqual(authRes.body.player.id, `PLY-TEST-${suffix}-1`);
    assert.strictEqual(authRes.body.player.name, 'TEST PLAYER 1');
    assert.strictEqual(authRes.body.player.phone, '9876543211');
    assert.strictEqual(authRes.body.player.aadhaar_masked, 'XXXX XXXX 1231');
    assert.strictEqual(authRes.body.player.aadhaar, undefined, 'Raw aadhaar must not be returned');
    console.log('PASS 4: Authorized profile-by-email returns masked Aadhaar only');

    // 5. Unregistered email -> 404
    const notFoundRes = await requestJson(
      server,
      'GET',
      `/api/players/profile-by-email?email=${encodeURIComponent(`missing.${suffix}@gmail.com`)}`,
      { 'x-lookup-token': lookupToken }
    );
    assert.strictEqual(notFoundRes.status, 404);
    assert.ok(notFoundRes.body.message.includes('Player account not found'));
    console.log('PASS 5: Unregistered email returns 404 with prompt to register');

    // 6. Unverified email -> 403
    const unverifiedRes = await requestJson(
      server,
      'GET',
      `/api/players/profile-by-email?email=${encodeURIComponent(`${prefix}.unverified@gmail.com`)}`,
      { 'x-lookup-token': lookupToken }
    );
    assert.strictEqual(unverifiedRes.status, 403);
    assert.ok(unverifiedRes.body.message.includes('not verified'));
    console.log('PASS 6: Unverified email returns 403');

    // 7. Invalid email -> 400
    const invalidRes = await requestJson(
      server,
      'GET',
      '/api/players/profile-by-email?email=not-an-email',
      { 'x-lookup-token': lookupToken }
    );
    assert.strictEqual(invalidRes.status, 400);
    console.log('PASS 7: Invalid email returns 400');

    // 8. Team registration DB integrity (rejects unregistered, unverified, duplicate; stores canonical player_id & DB name)
    let caughtUnreg = false;
    try {
      await teamAuth.registerTeam({
        teamName: `TEST_TEAM_${suffix}`,
        coachName: 'COACH TEST',
        coachEmail: `coach.${suffix}@gmail.com`,
        players: [{ name: 'FAKE', email: `fake.${suffix}@gmail.com`, role: 'Batsman' }]
      });
    } catch (e) {
      caughtUnreg = e.status === 400;
    }
    assert.ok(caughtUnreg, 'registerTeam must reject unregistered player');

    let caughtUnver = false;
    try {
      await teamAuth.registerTeam({
        teamName: `TEST_TEAM_${suffix}`,
        coachName: 'COACH TEST',
        coachEmail: `coach.${suffix}@gmail.com`,
        players: [{ name: 'UNVER', email: `${prefix}.unverified@gmail.com`, role: 'Batsman' }]
      });
    } catch (e) {
      caughtUnver = e.status === 403;
    }
    assert.ok(caughtUnver, 'registerTeam must reject unverified player');

    let caughtDup = false;
    try {
      await teamAuth.registerTeam({
        teamName: `TEST_TEAM_${suffix}`,
        coachName: 'COACH TEST',
        coachEmail: `coach.${suffix}@gmail.com`,
        players: [
          { name: 'P1', email: `${prefix}.1@gmail.com`, role: 'Batsman' },
          { name: 'P1 DUP', email: `${prefix}.1@gmail.com`, role: 'Bowler' }
        ]
      });
    } catch (e) {
      caughtDup = e.status === 400;
    }
    assert.ok(caughtDup, 'registerTeam must reject duplicate squad player');

    const regRes = await teamAuth.registerTeam({
      teamName: `TEST_TEAM_${suffix}`,
      coachName: 'COACH TEST',
      coachEmail: `coach.${suffix}@gmail.com`,
      coachPhone: '9876500001',
      coachAadhaar: '543298760001',
      players: [
        { name: 'TAMPERED NAME', email: `${prefix}.1@gmail.com`, phone: '1111111111', role: 'Captain' },
        { name: 'TAMPERED 2', email: `${prefix}.2@gmail.com`, role: 'Bowler' }
      ]
    });
    assert.strictEqual(regRes.success, true);
    createdTeamIds.push(regRes.team.id);
    assert.strictEqual(regRes.team.players[0].player_id, `PLY-TEST-${suffix}-1`);
    assert.strictEqual(regRes.team.players[0].name, 'TEST PLAYER 1', 'Backend must store DB name, not tampered frontend name');
    assert.strictEqual(regRes.team.players[0].phone, '9876543211', 'Backend must store DB phone');
    console.log('PASS 8: Team registration validates & stores canonical player_id + DB identity');

    console.log('\nALL REGISTERED PLAYER LOOKUP & AUTO-FILL TESTS PASSED!');
  } catch (err) {
    console.error('TEST FAILED:', err);
    process.exitCode = 1;
  } finally {
    if (server) server.close();
    if (createdUserIds.length) {
      await db.models.User.deleteMany({ id: { $in: createdUserIds } });
    }
    await db.models.User.deleteMany({ email: `coach.${suffix}@gmail.com` });
    if (createdTeamIds.length) {
      await db.models.TeamRegistration.deleteMany({ id: { $in: createdTeamIds } });
    }
    await db.mongoose?.disconnect?.().catch(() => {});
    process.exit(process.exitCode || 0);
  }
})();
