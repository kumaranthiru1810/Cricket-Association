/**
 * middleware/securityMiddleware.js
 * Comprehensive Security Suite:
 * 1. Input Sanitization & NoSQL Injection Protection
 * 2. Rate Limiting (General & Auth/Brute-force)
 * 3. CORS Whitelisting
 * 4. File Upload Validation (MIME & Extension)
 * 5. Webhook Signature Verification (HMAC-SHA256)
 * 6. IDOR / Row-Level Security Checkers
 */

const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = rateLimit;
const crypto = require('crypto');
const env = require('../config/env');

/**
 * 1. NoSQL Injection & Prototype Pollution Sanitizer
 * Recursively strips keys starting with '$' or containing '.' from req.body, req.query, req.params
 */
function sanitizeInput(req, res, next) {
  function clean(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) {
      return obj.map(clean);
    }
    const sanitized = {};
    for (const [key, value] of Object.entries(obj)) {
      // Reject dangerous keys that could perform NoSQL operator injection or prototype pollution
      if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor') {
        continue;
      }
      sanitized[key] = clean(value);
    }
    return sanitized;
  }

  if (req.body) req.body = clean(req.body);
  if (req.query) req.query = clean(req.query);
  if (req.params) req.params = clean(req.params);

  next();
}

/**
 * 2. Rate Limiters
 */
// General API Rate Limiter
const generalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'production' ? 1000 : 5000, // Sensible limit per client IP
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Only skip OPTIONS preflights, static media uploads and basic health checks
    if (req.method === 'OPTIONS') return true;
    const url = req.originalUrl || req.url || '';
    return (
      url === '/' ||
      url === '/api/health' ||
      url.startsWith('/uploads')
    );
  },
  message: {
    success: false,
    message: 'Too many requests from this IP address. Please try again after 15 minutes.'
  }
});

// Strict Auth / Sensitive Endpoint Rate Limiter (Brute-force protection)
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: !env.isDevelopment ? 25 : 500,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method === 'OPTIONS',
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again after 15 minutes.'
  }
});

function extractAccountIdentifier(req) {
  return String(
    req.body?.email ||
    req.body?.coachEmail ||
    req.body?.playerName ||
    req.body?.nameOrEmail ||
    req.body?.emailOrPhone ||
    req.body?.input ||
    req.body?.name ||
    ''
  ).trim().toLowerCase();
}

// Strict OTP Request & Verification Rate Limiter (max 5 per 15 min per IP+account)
const otpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: !env.isDevelopment ? 5 : 500,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method === 'OPTIONS',
  keyGenerator: (req) => {
    const account = extractAccountIdentifier(req);
    return `${ipKeyGenerator(req.ip)}:${account}`;
  },
  message: {
    success: false,
    message: 'Too many OTP attempts. Please try again after 15 minutes.'
  }
});

// Per-IP OTP Request Limiter (max 10 OTP requests / 15 min per IP)
const otpIpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: (!env.isDevelopment || process.env.ENFORCE_OTP_LIMITS === 'true') ? 10 : 500,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method === 'OPTIONS',
  keyGenerator: (req) => ipKeyGenerator(req.ip),
  message: {
    success: false,
    error: 'Too many OTP requests from this network. Please try again after 15 minutes.',
    message: 'Too many OTP requests from this network. Please try again after 15 minutes.'
  }
});

// Per-Email OTP Request Limiter (max 3 OTP requests / 15 min per email)
const otpEmailRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: (!env.isDevelopment || process.env.ENFORCE_OTP_LIMITS === 'true') ? 3 : 500,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method === 'OPTIONS',
  keyGenerator: (req) => {
    const account = extractAccountIdentifier(req);
    return account ? `email:${account}` : `ip:${ipKeyGenerator(req.ip)}`;
  },
  message: {
    success: false,
    error: 'Too many OTP requests for this email. Please try again after 15 minutes.',
    message: 'Too many OTP requests for this email. Please try again after 15 minutes.'
  }
});

// 60-second per-email resend cooldown
const otpCooldownMap = new Map();
const OTP_COOLDOWN_MS = 60 * 1000;

function otpResendCooldown(req, res, next) {
  if (req.method === 'OPTIONS') return next();
  if (env.isDevelopment && process.env.ENFORCE_OTP_LIMITS !== 'true') {
    return next();
  }
  const email = extractAccountIdentifier(req);
  if (!email) return next();

  const now = Date.now();
  const lastSentAt = otpCooldownMap.get(email);
  if (lastSentAt && now - lastSentAt < OTP_COOLDOWN_MS) {
    const retryAfter = Math.ceil((OTP_COOLDOWN_MS - (now - lastSentAt)) / 1000);
    return res.status(429).json({
      success: false,
      retryAfter,
      error: `Please wait ${retryAfter}s before requesting another OTP.`,
      message: `Please wait ${retryAfter}s before requesting another OTP.`
    });
  }

  otpCooldownMap.set(email, now);
  // Prevent unbounded memory growth
  if (otpCooldownMap.size > 5000) {
    const cutoff = now - OTP_COOLDOWN_MS;
    for (const [k, ts] of otpCooldownMap.entries()) {
      if (ts < cutoff) otpCooldownMap.delete(k);
    }
  }
  return next();
}

function resetOtpCooldown() {
  otpCooldownMap.clear();
}

const otpRequestRateLimiter = [otpResendCooldown, otpIpRateLimiter, otpEmailRateLimiter];

// Registration Rate Limiter (max 10 per 15 min per IP)
const registerRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: !env.isDevelopment ? 10 : 500,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method === 'OPTIONS',
  message: {
    success: false,
    message: 'Too many registration attempts. Please try again after 15 minutes.'
  }
});

/**
 * 3. CORS Whitelist Policy
 */
const DEV_ALLOWED_ORIGINS = [
  'http://localhost:8081',
  'http://localhost:3000',
  'http://127.0.0.1:8081',
  'http://127.0.0.1:3000'
];

function getCorsOptions() {
  const configured = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim()).filter(Boolean)
    : [];
  const allowed = env.isDevelopment
    ? [...DEV_ALLOWED_ORIGINS, ...configured]
    : configured;

  return {
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);
      if (allowed.includes(origin)) {
        return callback(null, true);
      }

      if (env.isDevelopment) {
        try {
          const parsed = new URL(origin);
          const hostname = parsed.hostname;
          if (
            hostname === 'localhost' ||
            hostname === '127.0.0.1' ||
            /^192\.168\.\d+\.\d+$/.test(hostname) ||
            /^10\.\d+\.\d+\.\d+$/.test(hostname) ||
            /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(hostname)
          ) {
            return callback(null, true);
          }
        } catch (_e) {
          return callback(null, false);
        }
      }

      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'X-Webhook-Signature',
      'x-lookup-token',
      'Accept',
      'Origin',
      ...(require('../config/env').isDevelopment ? ['x-user-role', 'x-user-email', 'x-user-id', 'scorer-id', 'role'] : [])
    ]
  };
}

/**
 * 4. File Upload Validator
 * Validates allowed MIME types, extensions and file size limit
 */
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf'
]);

const ALLOWED_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'pdf'
]);

function validateFileUpload({ maxSizeBytes = 5 * 1024 * 1024 } = {}) {
  return (req, res, next) => {
    if (!req.file && !req.files) return next();

    const files = req.files ? (Array.isArray(req.files) ? req.files : Object.values(req.files).flat()) : [req.file];

    for (const f of files) {
      if (!f) continue;

      if (f.size > maxSizeBytes) {
        return res.status(400).json({
          success: false,
          message: `File size exceeds maximum permitted limit (${Math.round(maxSizeBytes / (1024 * 1024))}MB).`
        });
      }

      if (f.mimetype && !ALLOWED_MIME_TYPES.has(f.mimetype.toLowerCase())) {
        return res.status(400).json({
          success: false,
          message: `Invalid file type '${f.mimetype}'. Only JPEG, PNG, WEBP, and PDF files are allowed.`
        });
      }

      const ext = (f.originalname || '').split('.').pop().toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        return res.status(400).json({
          success: false,
          message: `File extension '.${ext}' is prohibited.`
        });
      }
    }

    next();
  };
}

/**
 * 5. Webhook Signature Verifier (HMAC-SHA256)
 */
function verifyWebhookSignature(secretEnvVar = 'WEBHOOK_SECRET') {
  return (req, res, next) => {
    const signature = req.headers['x-webhook-signature'] || req.headers['x-signature'];
    const secret = process.env[secretEnvVar] || env.WEBHOOK_SECRET;

    if (!secret) {
      return res.status(503).json({
        success: false,
        message: 'Webhook signature verification is not configured.'
      });
    }

    if (!signature) {
      return res.status(401).json({
        success: false,
        message: 'Missing webhook signature header (x-webhook-signature).'
      });
    }

    const payload = JSON.stringify(req.body);
    const expectedSignature = crypto.createHmac('sha256', secret).update(payload).digest('hex');

    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid webhook signature.'
      });
    }

    next();
  };
}

/**
 * 6. IDOR Guard: Verify that requesting user owns the resource or is ADMIN
 */
function requireOwnershipOrAdmin(getOwnerId) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    if (req.user.role === 'ADMIN') {
      return next();
    }
    const ownerId = typeof getOwnerId === 'function' ? getOwnerId(req) : req.params[getOwnerId];
    if (req.user.id !== ownerId) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to access or modify this resource.'
      });
    }
    next();
  };
}

module.exports = {
  sanitizeInput,
  generalRateLimiter,
  authRateLimiter,
  otpRateLimiter,
  otpRequestRateLimiter,
  otpIpRateLimiter,
  otpEmailRateLimiter,
  otpResendCooldown,
  resetOtpCooldown,
  registerRateLimiter,
  getCorsOptions,
  validateFileUpload,
  verifyWebhookSignature,
  requireOwnershipOrAdmin
};
