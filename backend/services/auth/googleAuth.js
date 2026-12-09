/**
 * services/auth/googleAuth.js
 * Secure Google Identity Services (ID Token) verification, registration proof issuance,
 * Google Sign-In (matched strictly by google_sub), and Google-backed password reset.
 */

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const env = require('../../config/env');
const db = require('../../config/db');
const userModel = require('../../models/userModel');

const ALLOWED_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const oauthClient = new OAuth2Client();

// Optional test hook for unit tests without external Google network calls
let customTokenVerifierForTesting = null;

function setTokenVerifierForTesting(fn) {
  customTokenVerifierForTesting = typeof fn === 'function' ? fn : null;
}

function getConfiguredAudiences() {
  return [
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_IOS_CLIENT_ID,
    env.GOOGLE_ANDROID_CLIENT_ID
  ].filter(Boolean);
}

function validatePasswordStrength(password) {
  const clean = String(password || '');
  if (clean.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Z]/.test(clean)) {
    return { valid: false, message: 'Password must contain at least 1 uppercase letter (A-Z).' };
  }
  if (!/[^A-Za-z0-9\s]/.test(clean)) {
    return { valid: false, message: 'Password must contain at least 1 special character.' };
  }
  return { valid: true };
}

class GoogleAuthService {
  /**
   * Cryptographically verify a Google ID token (credential).
   * Never trusts client-supplied email; validates aud, iss, exp, email_verified === true, and optional nonce.
   */
  async verifyGoogleIdToken(credential, options = {}) {
    if (!credential || typeof credential !== 'string' || !credential.trim()) {
      throw { status: 400, message: 'Google credential token is required.' };
    }

    const audiences = getConfiguredAudiences();
    if (audiences.length === 0) {
      throw { status: 503, message: 'Google Sign-In is not configured on the server.' };
    }

    let payload = null;
    try {
      if (customTokenVerifierForTesting) {
        payload = await customTokenVerifierForTesting(credential.trim(), audiences);
      } else {
        const ticket = await oauthClient.verifyIdToken({
          idToken: credential.trim(),
          audience: audiences
        });
        payload = ticket.getPayload();
      }
    } catch (err) {
      if (err && err.status) throw err;
      throw { status: 401, message: 'Google verification failed. Please try again or use Email OTP.' };
    }

    if (!payload || typeof payload !== 'object') {
      throw { status: 401, message: 'Invalid Google verification payload.' };
    }

    if (!audiences.includes(payload.aud)) {
      throw { status: 401, message: 'Google token audience mismatch.' };
    }

    if (!ALLOWED_ISSUERS.has(payload.iss)) {
      throw { status: 401, message: 'Google token issuer is invalid.' };
    }

    const expMs = Number(payload.exp || 0) * 1000;
    if (!expMs || expMs <= Date.now()) {
      throw { status: 401, message: 'Google verification token has expired. Please try again.' };
    }

    if (payload.email_verified !== true) {
      throw { status: 403, message: 'Your Google account email is not verified. Please verify it with Google or use Email OTP.' };
    }

    if (options.nonce && payload.nonce !== options.nonce) {
      throw { status: 401, message: 'Google verification nonce mismatch. Please try again.' };
    }

    const sub = payload.sub ? String(payload.sub).trim() : '';
    const email = payload.email ? String(payload.email).trim().toLowerCase() : '';
    if (!sub || !email) {
      throw { status: 401, message: 'Google account did not return a valid verified email.' };
    }

    // Take ONLY email and optionally name; NEVER import or store Google profile photo or Google tokens.
    const name = payload.name ? String(payload.name).trim() : '';
    return { sub, email, name, email_verified: true };
  }

  /**
   * POST /api/auth/google/verify
   * purpose: 'register' | 'login' | 'reset_password'
   */
  async verifyEndpoint({ credential, purpose = 'register', nonce } = {}) {
    const cleanPurpose = String(purpose || 'register').trim().toLowerCase();
    const verified = await this.verifyGoogleIdToken(credential, { nonce });

    await db.initDb();

    if (cleanPurpose === 'login') {
      // Strictly match by google_sub (NOT email) to prevent pre-hijacking
      const user = await db.models.User.findOne({ google_sub: verified.sub }).lean();
      if (!user) {
        // Generic message — do not reveal whether an email exists
        throw {
          status: 401,
          message: 'No Google-linked account was found. Please register first or sign in with your email and password.'
        };
      }

      const status = String(user.status || '').toUpperCase();
      if (status === 'PENDING') {
        if (String(user.role || '').toUpperCase() === 'PLAYER') {
          try {
            await db.models.User.updateOne({ _id: user._id }, { $set: { status: 'ACTIVE', approval_status: 'APPROVED' } });
            user.status = 'ACTIVE';
          } catch (_e) { }
        } else {
          throw {
            status: 403,
            pendingApproval: true,
            message: 'Your account registration is PENDING admin approval. Please wait for an administrator to activate your account.'
          };
        }
      }
      if (['REJECTED', 'SUSPENDED', 'DELETED', 'INACTIVE'].includes(status)) {
        throw {
          status: 403,
          message: `Your account is ${status.toLowerCase()}. Please contact the administrator.`
        };
      }

      const token = jwt.sign(
        {
          id: user.id || user.email,
          name: user.name,
          email: user.email,
          role: user.role,
          team_id: user.team_id,
          tv: user.token_version || 0
        },
        env.JWT_SECRET,
        { algorithm: 'HS256', expiresIn: '12h' }
      );

      return {
        success: true,
        message: `Welcome, ${user.name}! Signed in with Google.`,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          google_linked: true
        },
        token
      };
    }

    if (cleanPurpose === 'reset_password') {
      const user = await db.models.User.findOne({ google_sub: verified.sub }).lean();
      if (!user) {
        throw {
          status: 401,
          message: 'Google verification could not be matched to a linked account. Try Email OTP reset instead.'
        };
      }
      const status = String(user.status || '').toUpperCase();
      if (['REJECTED', 'SUSPENDED', 'DELETED'].includes(status)) {
        throw { status: 403, message: `This account has been ${status.toLowerCase()} by the administrator.` };
      }

      const googleResetToken = jwt.sign(
        {
          purpose: 'GOOGLE_PWD_RESET',
          sub: verified.sub,
          email: user.email,
          userId: user.id
        },
        env.JWT_SECRET,
        { algorithm: 'HS256', expiresIn: '10m' }
      );

      return {
        success: true,
        verified: true,
        email: user.email,
        googleResetToken
      };
    }

    // Default: purpose === 'register'
    const existingBySub = await db.models.User.findOne({ google_sub: verified.sub }).lean();
    if (existingBySub) {
      throw {
        status: 409,
        message: 'Unable to register with this Google account. If you already have an account, please sign in.'
      };
    }

    const existingByEmail = await userModel.findByEmail(verified.email);
    if (existingByEmail) {
      // If already verified or already linked, do not allow duplicate registration
      if (existingByEmail.google_sub || existingByEmail.email_verified !== false) {
        throw {
          status: 409,
          message: 'Unable to complete registration with this email. Please sign in or reset your password.'
        };
      }
      // If unverified account without google_sub exists, allow linking ONLY upon completing registration with a new password
      // (registerPlayer will invalidate its old password_hash and bump token_version).
    }

    const googleVerificationToken = jwt.sign(
      {
        purpose: 'GOOGLE_REG',
        sub: verified.sub,
        email: verified.email,
        email_verified: true
      },
      env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '15m' }
    );

    return {
      success: true,
      verified: true,
      email: verified.email,
      name: verified.name,
      googleVerificationToken,
      message: `✓ Google verified ${verified.email}! Please create your password below to complete registration.`
    };
  }

  /**
   * Verify the short-lived registration proof token issued by verifyEndpoint({ purpose: 'register' }).
   */
  verifyRegistrationProofToken(token) {
    if (!token || typeof token !== 'string') {
      throw { status: 400, message: 'Google verification token is missing.' };
    }
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
      if (!decoded || decoded.purpose !== 'GOOGLE_REG' || !decoded.sub || !decoded.email || decoded.email_verified !== true) {
        throw new Error('Invalid proof claims');
      }
      return {
        sub: String(decoded.sub).trim(),
        email: String(decoded.email).trim().toLowerCase(),
        email_verified: true
      };
    } catch (_err) {
      throw { status: 401, message: 'Google verification session expired or invalid. Please verify with Google again.' };
    }
  }

  /**
   * Reset password for a Google-linked account after fresh Google re-authentication.
   */
  async resetPasswordWithGoogle({ credential, googleResetToken, newPassword, confirmPassword } = {}) {
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      throw { status: 400, message: 'New password and confirm password do not match.' };
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      throw { status: 400, message: strength.message };
    }

    let sub = null;
    if (credential) {
      const verified = await this.verifyGoogleIdToken(credential);
      sub = verified.sub;
    } else if (googleResetToken) {
      try {
        const decoded = jwt.verify(googleResetToken, env.JWT_SECRET, { algorithms: ['HS256'] });
        if (!decoded || decoded.purpose !== 'GOOGLE_PWD_RESET' || !decoded.sub) {
          throw new Error('Invalid token');
        }
        sub = String(decoded.sub).trim();
      } catch (_e) {
        throw { status: 401, message: 'Google re-authentication expired. Please verify with Google again.' };
      }
    } else {
      throw { status: 400, message: 'Fresh Google verification is required to reset password.' };
    }

    await db.initDb();
    const user = await db.models.User.findOne({ google_sub: sub }).lean();
    if (!user) {
      throw { status: 401, message: 'Unable to reset password for this Google account.' };
    }

    const cleanNewPass = String(newPassword).trim();
    const isOfficialPlainRole = ['SCORER', 'UMPIRE'].includes(String(user.role || '').toUpperCase());
    const passwordHash = isOfficialPlainRole ? cleanNewPass : await bcrypt.hash(cleanNewPass, 12);
    await db.models.User.updateOne(
      { _id: user._id },
      {
        $set: {
          password_hash: passwordHash,
          ...(isOfficialPlainRole ? { plain_password: cleanNewPass } : {}),
          otp_hash: null,
          otp_expires_at: null,
          otp_attempts: 0,
          token_version: Number(user.token_version || 0) + 1
        }
      }
    );

    return {
      success: true,
      message: '✓ Password reset successfully! You can now log in with your new password.',
      email: user.email
    };
  }
}

module.exports = new GoogleAuthService();
module.exports.setTokenVerifierForTesting = setTokenVerifierForTesting;
module.exports.validatePasswordStrength = validatePasswordStrength;

