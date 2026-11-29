/**
 * backend/services/playerLookupService.js
 * Secure Registered Player Search & Profile Auto-Fill Service
 * - Minimum-field prefix autocomplete (max 5 results, 30s TTL cache)
 * - Authorized profile retrieval with masked Aadhaar (never exposes raw Aadhaar)
 */

const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { JWT_SECRET } = require('../config/env');

const SEARCH_CACHE_TTL_MS = 30 * 1000;
const SEARCH_CACHE_MAX_ENTRIES = 200;
const searchCache = new Map();

function maskAadhaar(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 4) return null;
  return `XXXX XXXX ${digits.slice(-4)}`;
}

function getCachedSearch(key) {
  const entry = searchCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > SEARCH_CACHE_TTL_MS) {
    searchCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCachedSearch(key, data) {
  if (searchCache.size >= SEARCH_CACHE_MAX_ENTRIES) {
    const firstKey = searchCache.keys().next().value;
    if (firstKey) searchCache.delete(firstKey);
  }
  searchCache.set(key, { ts: Date.now(), data });
}

function clearSearchCache() {
  searchCache.clear();
}

function issueLookupToken() {
  return jwt.sign({ scope: 'player_lookup' }, JWT_SECRET, { expiresIn: '30m' });
}

function requirePlayerLookupAuth(req, res, next) {
  const lookupHeader = req.headers['x-lookup-token'];
  if (lookupHeader && typeof lookupHeader === 'string') {
    try {
      const decoded = jwt.verify(lookupHeader.trim(), JWT_SECRET);
      if (decoded && decoded.scope === 'player_lookup') {
        req.lookupAuthorized = true;
        return next();
      }
    } catch (_e) {}
  }

  let token = null;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.cookies && req.cookies.cfvd_auth_token) {
    token = req.cookies.cfvd_auth_token;
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded && decoded.id) {
        req.user = decoded;
        req.lookupAuthorized = true;
        return next();
      }
    } catch (_e) {}
  }

  return res.status(401).json({
    success: false,
    message: 'Authorization required to retrieve player profile details.'
  });
}

/**
 * Autocomplete search for verified registered players by email prefix (min 3 chars, max 5 results).
 * Returns only minimum autocomplete fields (no phone, no Aadhaar).
 */
async function searchVerifiedPlayers(rawQuery, limit = 5) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (q.length < 3) {
    return [];
  }

  const safeLimit = Math.min(5, Math.max(1, Number(limit) || 5));
  const cacheKey = `${q}:${safeLimit}`;
  const cached = getCachedSearch(cacheKey);
  if (cached) return cached;

  await db.initDb();
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const prefixRegex = new RegExp(`^${escaped}`, 'i');

  const userDocs = await db.models.User.find({
    role: 'PLAYER',
    status: { $nin: ['DELETED', 'PENDING', 'REJECTED', 'SUSPENDED'] },
    email_verified: { $ne: false },
    email: prefixRegex
  })
    .select('id name email player_details.role')
    .sort({ email: 1 })
    .limit(safeLimit)
    .lean();

  const seen = new Set();
  const results = [];
  for (const u of userDocs || []) {
    const email = String(u.email || '').trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    results.push({
      id: u.id,
      email,
      name: u.name || '',
      role: u.player_details?.role || 'Batter',
      verified: true
    });
  }

  if (results.length < safeLimit) {
    const playerDocs = await db.models.Player.find({
      email: prefixRegex
    })
      .select('id name email role')
      .sort({ email: 1 })
      .limit(safeLimit)
      .lean();

    for (const p of playerDocs || []) {
      if (results.length >= safeLimit) break;
      const email = String(p.email || '').trim().toLowerCase();
      if (!email || seen.has(email)) continue;
      // Ensure not an unverified/ineligible User
      const uCheck = await db.models.User.findOne({ email }).select('role status email_verified').lean();
      if (uCheck && (uCheck.role !== 'PLAYER' || uCheck.email_verified === false || ['DELETED', 'PENDING', 'REJECTED', 'SUSPENDED'].includes(uCheck.status))) {
        continue;
      }
      seen.add(email);
      results.push({
        id: p.id,
        email,
        name: p.name || '',
        role: p.role || 'Batter',
        verified: true
      });
    }
  }

  setCachedSearch(cacheKey, results);
  return results;
}

/**
 * Retrieve permitted profile details for an already-registered and verified player by email.
 * Never returns raw Aadhaar — only masked last-4 digits.
 */
async function getVerifiedPlayerProfileByEmail(rawEmail) {
  const cleanEmail = String(rawEmail || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      found: false,
      verified: false,
      code: 'INVALID_EMAIL',
      message: 'Please enter a valid player email address.'
    };
  }

  await db.initDb();

  const userDoc = await db.models.User.findOne({
    email: cleanEmail,
    status: { $ne: 'DELETED' }
  })
    .select('id name email mobile aadhaar role status email_verified player_details')
    .lean();

  if (userDoc) {
    if (String(userDoc.role || '').toUpperCase() !== 'PLAYER') {
      return {
        found: false,
        verified: false,
        code: 'NOT_PLAYER',
        message: 'Player account not found. Please ask the player to register first.'
      };
    }
    if (userDoc.email_verified === false || userDoc.status === 'PENDING') {
      return {
        found: true,
        verified: false,
        code: 'NOT_VERIFIED',
        message: 'This email address is not verified. Please complete email verification first.'
      };
    }
    if (userDoc.status === 'REJECTED' || userDoc.status === 'SUSPENDED') {
      return {
        found: true,
        verified: false,
        code: 'INELIGIBLE',
        message: `This player account is ${userDoc.status.toLowerCase()} and cannot be added to a squad.`
      };
    }

    const rawPhone = userDoc.mobile || userDoc.player_details?.phone || userDoc.player_details?.mobile || '';
    const rawAadhaar = userDoc.aadhaar || userDoc.player_details?.aadhaar || userDoc.player_details?.aadhaar_number || '';

    return {
      found: true,
      verified: true,
      code: 'OK',
      player: {
        id: userDoc.id,
        name: userDoc.name || '',
        email: cleanEmail,
        phone: String(rawPhone || '').replace(/\D/g, ''),
        aadhaar_masked: maskAadhaar(rawAadhaar),
        aadhaar_verified: String(rawAadhaar || '').replace(/\D/g, '').length === 12,
        role: userDoc.player_details?.role || 'Batter',
        verified: true
      }
    };
  }

  const playerDoc = await db.models.Player.findOne({ email: cleanEmail })
    .select('id name email phone mobile aadhaar role')
    .lean();

  if (playerDoc) {
    const rawPhone = playerDoc.phone || playerDoc.mobile || '';
    const rawAadhaar = playerDoc.aadhaar || '';
    return {
      found: true,
      verified: true,
      code: 'OK',
      player: {
        id: playerDoc.id,
        name: playerDoc.name || '',
        email: cleanEmail,
        phone: String(rawPhone || '').replace(/\D/g, ''),
        aadhaar_masked: maskAadhaar(rawAadhaar),
        aadhaar_verified: String(rawAadhaar || '').replace(/\D/g, '').length === 12,
        role: playerDoc.role || 'Batter',
        verified: true
      }
    };
  }

  return {
    found: false,
    verified: false,
    code: 'NOT_FOUND',
    message: 'Player account not found. Please ask the player to register first.'
  };
}

module.exports = {
  maskAadhaar,
  issueLookupToken,
  requirePlayerLookupAuth,
  searchVerifiedPlayers,
  getVerifiedPlayerProfileByEmail,
  clearSearchCache
};

