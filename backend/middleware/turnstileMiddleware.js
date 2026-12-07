/**
 * backend/middleware/turnstileMiddleware.js
 * Cloudflare Turnstile verification middleware for OTP, password reset,
 * registration, and contact endpoints.
 */

const net = require('net');
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

function getTurnstileSecret() {
  const raw = process.env.TURNSTILE_SECRET || '';
  return raw.replace(/^"|"$/g, '').trim();
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  let candidate = '';
  if (typeof forwarded === 'string' && forwarded.trim()) {
    candidate = forwarded.split(',')[0].trim();
  } else {
    candidate = String(req.ip || req.connection?.remoteAddress || '').trim();
  }
  if (!candidate) return undefined;
  if (candidate.startsWith('::ffff:')) {
    candidate = candidate.slice(7);
  }
  // Strip IPv4 port if present (e.g., 1.2.3.4:5678)
  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(candidate)) {
    candidate = candidate.split(':')[0];
  }
  return net.isIP(candidate) ? candidate : undefined;
}

function isProdMode() {
  const nodeEnv = (process.env.NODE_ENV || 'production').trim();
  return nodeEnv !== 'development' && nodeEnv !== 'test';
}

/**
 * Verifies a Cloudflare Turnstile token against siteverify API.
 */
async function verifyTurnstileToken(token, remoteIp) {
  const secret = getTurnstileSecret();
  if (!secret) {
    if (isProdMode()) {
      return {
        success: false,
        unavailable: true,
        error: 'Security verification service is not configured on the server.'
      };
    }
    return { success: true, skipped: true };
  }

  if (!token || typeof token !== 'string' || !token.trim()) {
    return { success: false, error: 'Security verification (Turnstile) token is required.' };
  }

  const params = new URLSearchParams();
  params.append('secret', secret);
  params.append('response', token.trim());
  if (remoteIp) {
    params.append('remoteip', remoteIp);
  }

  const response = await fetch(TURNSTILE_VERIFY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data || data.success !== true) {
    const codes = data?.['error-codes'] || [];
    console.warn('[Turnstile] siteverify failed:', { status: response.status, codes });
    return {
      success: false,
      error: 'Security verification failed. Please complete the challenge and try again.',
      codes
    };
  }

  return { success: true };
}

/**
 * Express middleware that requires a valid Cloudflare Turnstile token when
 * TURNSTILE_SECRET is configured.
 */
async function requireTurnstile(req, res, next) {
  try {
    const secret = getTurnstileSecret();
    if (!secret) {
      if (isProdMode()) {
        return res.status(503).json({
          success: false,
          error: 'Security verification service is not configured.'
        });
      }
      return next();
    }

    const token =
      req.body?.turnstileToken ||
      req.body?.['cf-turnstile-response'] ||
      req.headers['x-turnstile-token'];

    const result = await verifyTurnstileToken(token, getClientIp(req));
    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error || 'Security verification required.'
      });
    }

    return next();
  } catch (err) {
    console.warn('[Turnstile] Verification error:', err.message);
    return res.status(502).json({
      success: false,
      error: 'Unable to verify security check. Please try again.'
    });
  }
}

module.exports = {
  requireTurnstile,
  verifyTurnstileToken,
  getTurnstileSecret
};

