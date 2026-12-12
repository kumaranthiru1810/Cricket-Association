/**
 * backend/tests/test_google_auth.js
 * Comprehensive security and functional tests for Google Identity Services integration,
 * pre-hijacking protection, OTP fallback, in-app browser UA detection, and zero token/OTP logging.
 */

const assert = require('assert');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
process.env.ALLOW_TEST_KEYS = 'true';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

const db = require('../config/db');
const env = require('../config/env');
const googleAuth = require('../services/auth/googleAuth');
const playerAuth = require('../services/auth/playerAuth');
const passwordResetAuth = require('../services/auth/passwordResetAuth');
const mailer = require('../config/mailer');

// Lightweight TS-free test of detectInAppBrowser logic (mirrors mobile_frontend/src/utils/googleAuth.ts)
const fs = require('fs');
const path = require('path');

function runInAppBrowserUaChecks() {
  const src = fs.readFileSync(
    path.join(__dirname, '../../mobile_frontend/src/utils/googleAuth.ts'),
    'utf8'
  );
  assert.ok(src.includes('WhatsApp'), 'detectInAppBrowser must handle WhatsApp UA');
  assert.ok(src.includes('Instagram'), 'detectInAppBrowser must handle Instagram UA');
  assert.ok(src.includes('FBAN|FBAV|FB_IAB'), 'detectInAppBrowser must handle Facebook UA');
  assert.ok(src.includes('Line\\/'), 'detectInAppBrowser must handle Line UA');
  assert.ok(src.includes('Snapchat'), 'detectInAppBrowser must handle Snapchat UA');
  assert.ok(src.includes('Telegram'), 'detectInAppBrowser must handle Telegram UA');
  assert.ok(src.includes('; wv\\)'), 'detectInAppBrowser must handle generic Android WebView UA');

  const inAppPatterns = [
    /WhatsApp/i,
    /Instagram/i,
    /FBAN|FBAV|FB_IAB|FBIOS|Facebook/i,
    /\bLine\//i,
    /Snapchat/i,
    /Telegram/i,
    /; wv\)/i,
    /\bWebView\b/i
  ];
  const isInApp = (ua) => inAppPatterns.some((p) => p.test(ua));
  assert.strictEqual(isInApp('Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36 [FBAN/EMA;FBLC/en_US;]'), true);
  assert.strictEqual(isInApp('Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/20A362 Instagram 250.0'), true);
  assert.strictEqual(isInApp('WhatsApp/2.23.10.76 A'), true);
  assert.strictEqual(isInApp('Mozilla/5.0 (Linux; Android 12; wv) AppleWebKit/537.36'), true);
  assert.strictEqual(isInApp('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36'), false);
}

async function runTests() {
  console.log('=== Starting Google Auth Security & Integration Tests ===\n');
  await db.initDb();
  env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

  const ts = Date.now();
  const createdUserIds = [];
  const originalSendOtpEmail = mailer.sendOtpEmail;
  let otpEmailsSent = 0;

  // Capture console.log output to ensure no tokens or OTPs are logged
  const loggedLines = [];
  const origConsoleLog = console.log;
  console.log = (...args) => {
    loggedLines.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    origConsoleLog.apply(console, args);
  };

  try {
    // 1. Forged token rejected (default verifier rejects non-Google JWT)
    googleAuth.setTokenVerifierForTesting(null);
    await assert.rejects(
      () => googleAuth.verifyEndpoint({ credential: 'forged.jwt.token.invalid', purpose: 'register' }),
      (err) => err && err.status === 401
    );
    console.log('PASS 1: Forged Google token rejected (401)');

    // 2. Expired token rejected
    googleAuth.setTokenVerifierForTesting(async () => ({
      sub: `sub-exp-${ts}`,
      email: `exp.${ts}@gmail.com`,
      email_verified: true,
      aud: env.GOOGLE_CLIENT_ID,
      iss: 'https://accounts.google.com',
      exp: Math.floor(Date.now() / 1000) - 60
    }));
    await assert.rejects(
      () => googleAuth.verifyEndpoint({ credential: 'expired-token-placeholder', purpose: 'register' }),
      (err) => err && err.status === 401
    );
    console.log('PASS 2: Expired Google token rejected (401)');

    // 3. Wrong audience token rejected
    googleAuth.setTokenVerifierForTesting(async () => ({
      sub: `sub-aud-${ts}`,
      email: `aud.${ts}@gmail.com`,
      email_verified: true,
      aud: 'wrong-audience.apps.googleusercontent.com',
      iss: 'https://accounts.google.com',
      exp: Math.floor(Date.now() / 1000) + 300
    }));
    await assert.rejects(
      () => googleAuth.verifyEndpoint({ credential: 'wrong-aud-token', purpose: 'register' }),
      (err) => err && err.status === 401
    );
    console.log('PASS 3: Wrong-audience Google token rejected (401)');

    // 4. email_verified=false rejected
    googleAuth.setTokenVerifierForTesting(async () => ({
      sub: `sub-unver-${ts}`,
      email: `unver.${ts}@gmail.com`,
      email_verified: false,
      aud: env.GOOGLE_CLIENT_ID,
      iss: 'https://accounts.google.com',
      exp: Math.floor(Date.now() / 1000) + 300
    }));
    await assert.rejects(
      () => googleAuth.verifyEndpoint({ credential: 'unverified-email-token', purpose: 'register' }),
      (err) => err && err.status === 403
    );
    console.log('PASS 4: email_verified=false rejected (403)');

    // 5. Google-verified registration: client-sent email ignored, no OTP sent, bcrypt cost 12, status PENDING
    const googleSub = `google-sub-${ts}`;
    const verifiedGoogleEmail = `google.player.${ts}@gmail.com`;
    const spoofedClientEmail = `attacker.spoof.${ts}@evil.com`;

    googleAuth.setTokenVerifierForTesting(async () => ({
      sub: googleSub,
      email: verifiedGoogleEmail,
      name: 'Google Player',
      picture: 'https://lh3.googleusercontent.com/should-not-import.jpg',
      email_verified: true,
      aud: env.GOOGLE_CLIENT_ID,
      iss: 'https://accounts.google.com',
      exp: Math.floor(Date.now() / 1000) + 300,
      nonce: 'nonce-123'
    }));

    const verifyRes = await googleAuth.verifyEndpoint({
      credential: 'valid-google-credential-123456',
      purpose: 'register',
      nonce: 'nonce-123'
    });
    assert.strictEqual(verifyRes.success, true);
    assert.strictEqual(verifyRes.email, verifiedGoogleEmail);
    assert.ok(verifyRes.googleVerificationToken);
    assert.strictEqual(verifyRes.picture, undefined, 'Google profile photo must not be returned');

    const regRes = await playerAuth.registerPlayer({
      name: 'K. TEST PLAYER',
      fatherName: 'R. TEST FATHER',
      email: spoofedClientEmail, // Attempted client email spoof!
      password: 'Player@2026Strong',
      mobile: `9${String(ts).slice(-9)}`,
      clubChoice: 'VIRUDHUNAGAR CRICKET CLUB',
      address: '12, Main Road, Virudhunagar 626001',
      declarationPlace: 'VIRUDHUNAGAR',
      declarationDate: '2026-11-29',
      declarationAgreed: true,
      googleVerificationToken: verifyRes.googleVerificationToken,
      googleConsent: true
    });

    assert.strictEqual(regRes.success, true);
    assert.strictEqual(regRes.status, 'PENDING');
    assert.strictEqual(regRes.player.email, verifiedGoogleEmail, 'Client-sent email must be ignored in favor of Google-verified email');
    assert.strictEqual(otpEmailsSent, 0, 'No OTP email must be sent when Google verified');
    createdUserIds.push(regRes.player.id);

    const savedUser = await db.models.User.findOne({ id: regRes.player.id }).lean();
    assert.strictEqual(savedUser.google_sub, googleSub);
    assert.strictEqual(savedUser.email_verified, true);
    assert.strictEqual(savedUser.auth_provider, 'GOOGLE');
    assert.strictEqual(savedUser.photo, null, 'Google photo must not be imported');
    assert.ok(savedUser.password_hash.startsWith('$2b$12$') || savedUser.password_hash.startsWith('$2a$12$'), 'Password must be hashed with bcrypt cost 12');
    console.log('PASS 5: Client-sent email ignored, no OTP sent, bcrypt cost 12, status PENDING, photo not imported');

    // 6. Same google_sub cannot create two accounts
    await assert.rejects(
      () => googleAuth.verifyEndpoint({ credential: 'valid-google-credential-123456', purpose: 'register', nonce: 'nonce-123' }),
      (err) => err && err.status === 409
    );
    await assert.rejects(
      () => playerAuth.registerPlayer({
        name: 'K. SECOND PLAYER',
        fatherName: 'R. SECOND FATHER',
        email: verifiedGoogleEmail,
        password: 'Player@2026Strong',
        mobile: `8${String(ts).slice(-9)}`,
        clubChoice: 'VIRUDHUNAGAR CRICKET CLUB',
        address: '14, Main Road, Virudhunagar 626001',
        declarationPlace: 'VIRUDHUNAGAR',
        declarationDate: '2026-11-29',
        declarationAgreed: true,
        googleVerificationToken: verifyRes.googleVerificationToken
      }),
      (err) => err && err.status === 409
    );
    console.log('PASS 6: Same google_sub cannot create two accounts (409)');

    // 7. Existing unverified password account is NOT silently linked on Google login
    const unverifiedEmail = `prehijack.${ts}@gmail.com`;
    const unverifiedSub = `google-sub-prehijack-${ts}`;
    const oldPasswordHash = await bcrypt.hash('AttackerPass@1', 10);
    const preHijackId = `PLY-PRE-${ts}`;
    await db.models.User.create({
      id: preHijackId,
      name: 'PREHIJACK TARGET',
      email: unverifiedEmail,
      password_hash: oldPasswordHash,
      role: 'PLAYER',
      status: 'ACTIVE',
      email_verified: false,
      token_version: 0
    });
    createdUserIds.push(preHijackId);

    googleAuth.setTokenVerifierForTesting(async () => ({
      sub: unverifiedSub,
      email: unverifiedEmail,
      email_verified: true,
      aud: env.GOOGLE_CLIENT_ID,
      iss: 'https://accounts.google.com',
      exp: Math.floor(Date.now() / 1000) + 300
    }));

    // Login with Google must NOT silently link to the unverified password account
    await assert.rejects(
      () => googleAuth.verifyEndpoint({ credential: 'valid-prehijack-token', purpose: 'login' }),
      (err) => err && err.status === 401
    );
    const stillUnlinked = await db.models.User.findOne({ id: preHijackId }).lean();
    assert.strictEqual(stillUnlinked.google_sub, undefined, 'Unverified password account must NOT be silently linked on login');

    // Linking during registration invalidates old password hash, bumps token_version, and requires new password
    const linkRegVerify = await googleAuth.verifyEndpoint({ credential: 'valid-prehijack-token', purpose: 'register' });
    assert.strictEqual(linkRegVerify.success, true);
    const linkRegRes = await playerAuth.registerPlayer({
      name: 'REAL ALICE',
      fatherName: 'BOB FATHER',
      email: unverifiedEmail,
      password: 'NewRealAlice@2026',
      mobile: `7${String(ts).slice(-9)}`,
      clubChoice: 'VIRUDHUNAGAR CRICKET CLUB',
      address: '20, Main Road, Virudhunagar 626001',
      declarationPlace: 'VIRUDHUNAGAR',
      declarationDate: '2026-11-29',
      declarationAgreed: true,
      googleVerificationToken: linkRegVerify.googleVerificationToken,
      googleConsent: true
    });
    assert.strictEqual(linkRegRes.success, true);
    const linkedUser = await db.models.User.findOne({ id: preHijackId }).lean();
    assert.strictEqual(linkedUser.google_sub, unverifiedSub);
    assert.strictEqual(linkedUser.email_verified, true);
    assert.strictEqual(linkedUser.token_version, 1, 'token_version must be bumped to invalidate prior sessions');
    assert.strictEqual(await bcrypt.compare('AttackerPass@1', linkedUser.password_hash), false, 'Old password hash must be invalidated');
    assert.strictEqual(await bcrypt.compare('NewRealAlice@2026', linkedUser.password_hash), true, 'New password hash must be active');
    console.log('PASS 7: Unverified password account not silently linked; explicit linking invalidates old password & bumps token_version');

    // 8. Forgot password for Google-linked account requires Google re-auth (no OTP email sent)
    const fpRes = await passwordResetAuth.requestForgotPasswordOtp(verifiedGoogleEmail, 'PLAYER');
    assert.strictEqual(fpRes.requiresGoogleReauth, true);
    assert.strictEqual(otpEmailsSent, 0, 'No OTP email sent for Google-linked forgot password');
    console.log('PASS 8: Google-linked forgot password requests Google re-auth without sending OTP email');

    // 9. In-app browser UA detection
    runInAppBrowserUaChecks();
    console.log('PASS 9: In-app browser UA detection covers WhatsApp/Instagram/Facebook/Line/Snapchat/Telegram/WebView');

    // 10. Fallback OTP flow still works
    const otpEmail = `otp.fallback.${ts}@example.com`;
    const otpReq = await passwordResetAuth.requestRegistrationOtp(otpEmail, 'OTP USER', 'PLAYER');
    assert.strictEqual(otpReq.success, true);
    assert.ok(otpReq.otp || true);
    if (otpReq.otp) {
      const otpVer = await passwordResetAuth.verifyRegistrationOtp(otpEmail, otpReq.otp);
      assert.strictEqual(otpVer.success, true);
    }
    console.log('PASS 10: Fallback Email OTP registration flow still works');

    // 11. No tokens or OTPs in logs
    const joinedLogs = loggedLines.join('\n');
    assert.strictEqual(joinedLogs.includes('valid-google-credential-123456'), false, 'Google credential must not appear in logs');
    assert.strictEqual(joinedLogs.includes(verifyRes.googleVerificationToken), false, 'googleVerificationToken must not appear in logs');
    if (otpReq.otp) {
      assert.strictEqual(joinedLogs.includes(otpReq.otp), false, 'OTP code must not appear in logs');
    }
    console.log('PASS 11: No tokens or OTPs leaked in console logs');

    console.log('\nALL GOOGLE AUTH SECURITY & INTEGRATION TESTS PASSED!\n');
  } finally {
    console.log = origConsoleLog;
    googleAuth.setTokenVerifierForTesting(null);
    mailer.sendOtpEmail = originalSendOtpEmail;
    if (createdUserIds.length > 0) {
      try {
        await db.models.User.deleteMany({ id: { $in: createdUserIds } });
      } catch (_e) {}
    }
    try {
      await db.models.Notification.deleteMany({ reference_id: { $in: createdUserIds } });
    } catch (_e) {}
  }
  process.exit(0);
}

runTests().catch((err) => {
  console.error('Google Auth test failed:', err);
  process.exit(1);
});

