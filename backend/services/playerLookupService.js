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
 * Helper to resolve existing team name for a list of player emails/IDs in batch.
 */
async function resolveExistingTeamsMap(emails = []) {
  const cleanEmails = [...new Set((emails || []).map((e) => String(e || '').trim().toLowerCase()).filter(Boolean))];
  if (cleanEmails.length === 0) return {};

  const playerDocs = await db.models.Player.find({ email: { $in: cleanEmails } })
    .select('email team_id club_choice')
    .lean();

  const teamIds = [...new Set((playerDocs || []).map((p) => p.team_id).filter(Boolean))];
  const teamMap = {};
  if (teamIds.length > 0) {
    const teams = await db.models.Team.find({ $or: [{ id: { $in: teamIds } }, { team_id: { $in: teamIds } }] })
      .select('id team_id name team_name')
      .lean();
    for (const t of teams || []) {
      const label = t.name || t.team_name || null;
      if (t.id && label) teamMap[t.id] = label;
      if (t.team_id && label) teamMap[t.team_id] = label;
    }
  }

  const result = {};
  for (const p of playerDocs || []) {
    const em = String(p.email || '').trim().toLowerCase();
    if (!em) continue;
    const tName = (p.team_id && teamMap[p.team_id]) || p.club_choice || null;
    if (tName) {
      result[em] = tName;
    }
  }
  return result;
}

/**
 * Autocomplete search for verified registered players.
 * Supports email prefix (default) or Name / Email / Association Player ID when options.allowNameAndId is true.
 */
async function searchVerifiedPlayers(rawQuery, limit = 5, options = {}) {
  const q = String(rawQuery || '').trim();
  const qLower = q.toLowerCase();
  const minLength = options.minLength || 3;
  if (qLower.length < minLength) {
    return [];
  }

  const allowNameAndId = Boolean(options.allowNameAndId);
  const maxLimit = allowNameAndId ? 20 : 5;
  const safeLimit = Math.min(maxLimit, Math.max(1, Number(limit) || (allowNameAndId ? 15 : 5)));
  const cacheKey = `${qLower}:${safeLimit}:${allowNameAndId ? 'full' : 'email'}`;
  const cached = getCachedSearch(cacheKey);
  if (cached) return cached;

  await db.initDb();
  const escaped = qLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const prefixRegex = new RegExp(`^${escaped}`, 'i');
  const containsRegex = new RegExp(escaped, 'i');

  const userMatchQuery = allowNameAndId
    ? {
        $or: [
          { email: containsRegex },
          { name: containsRegex },
          { associationPlayerId: prefixRegex }
        ]
      }
    : { email: prefixRegex };

  const userDocs = await db.models.User.find({
    role: 'PLAYER',
    status: { $nin: ['DELETED', 'PENDING', 'REJECTED', 'SUSPENDED'] },
    email_verified: { $ne: false },
    ...userMatchQuery
  })
    .select('id associationPlayerId name email photo image_path player_details.role player_details.photo player_details.team_name')
    .sort({ name: 1, email: 1 })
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
      associationPlayerId: u.associationPlayerId || null,
      email,
      name: u.name || '',
      role: u.player_details?.role || 'Batter',
      photo: u.photo || u.image_path || u.player_details?.photo || null,
      existingTeam: u.player_details?.team_name || null,
      verificationStatus: 'VERIFIED',
      verified: true
    });
  }

  if (results.length < safeLimit) {
    const playerMatchQuery = allowNameAndId
      ? {
          $or: [
            { email: containsRegex },
            { name: containsRegex },
            { associationPlayerId: prefixRegex }
          ]
        }
      : { email: prefixRegex };

    const playerDocs = await db.models.Player.find(playerMatchQuery)
      .select('id associationPlayerId name email role photo image_path club_choice')
      .sort({ name: 1, email: 1 })
      .limit(safeLimit)
      .lean();

    for (const p of playerDocs || []) {
      if (results.length >= safeLimit) break;
      const email = String(p.email || '').trim().toLowerCase();
      if (!email || seen.has(email)) continue;
      // Ensure not an unverified/ineligible User
      const uCheck = await db.models.User.findOne({ email }).select('id associationPlayerId role status email_verified photo image_path').lean();
      if (uCheck && (uCheck.role !== 'PLAYER' || uCheck.email_verified === false || ['DELETED', 'PENDING', 'REJECTED', 'SUSPENDED'].includes(uCheck.status))) {
        continue;
      }
      seen.add(email);
      results.push({
        id: uCheck?.id || p.id,
        associationPlayerId: uCheck?.associationPlayerId || p.associationPlayerId || null,
        email,
        name: p.name || '',
        role: p.role || 'Batter',
        photo: p.photo || p.image_path || uCheck?.photo || uCheck?.image_path || null,
        existingTeam: p.club_choice || null,
        verificationStatus: 'VERIFIED',
        verified: true
      });
    }
  }

  const existingTeamsMap = await resolveExistingTeamsMap(results.map((r) => r.email));
  for (const r of results) {
    if (existingTeamsMap[r.email]) {
      r.existingTeam = existingTeamsMap[r.email];
    }
  }

  setCachedSearch(cacheKey, results);
  return results;
}

/**
 * Retrieve permitted profile details for an already-registered and verified player by email.
 * Never returns raw Aadhaar — only masked last-4 digits.
 */
async function getVerifiedPlayerProfile({ playerId, email, associationPlayerId, phone, mobile } = {}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanId = String(playerId || '').trim();
  const cleanAssocId = String(associationPlayerId || '').trim().toUpperCase();
  const cleanPhone = String(phone || mobile || '').replace(/\D/g, '').slice(-10);

  if (!cleanId && !cleanAssocId && cleanPhone.length !== 10 && (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail))) {
    return {
      found: false,
      verified: false,
      code: 'INVALID_INPUT',
      message: 'Please enter a valid 10-digit player phone number.'
    };
  }

  await db.initDb();

  const orConditions = [];
  if (cleanId) orConditions.push({ id: cleanId });
  if (cleanAssocId) orConditions.push({ associationPlayerId: cleanAssocId });
  if (cleanEmail) orConditions.push({ email: cleanEmail });
  if (cleanPhone.length === 10) {
    orConditions.push(
      { mobile: { $regex: `${cleanPhone}$` } },
      { phone: { $regex: `${cleanPhone}$` } },
      { 'player_details.phone': { $regex: `${cleanPhone}$` } },
      { 'player_details.mobile': { $regex: `${cleanPhone}$` } }
    );
  }

  const userDoc = await db.models.User.findOne({
    $or: orConditions,
    role: 'PLAYER',
    status: { $ne: 'DELETED' }
  })
    .select('id associationPlayerId name email mobile aadhaar role status email_verified photo image_path player_details')
    .lean();

  if (userDoc) {
    if (userDoc.email_verified === false || !['APPROVED', 'ACTIVE'].includes(String(userDoc.status || '').toUpperCase())) {
      return {
        found: true,
        verified: false,
        code: 'NOT_APPROVED',
        message: 'This player is not registered'
      };
    }

    const resolvedEmail = String(userDoc.email || cleanEmail).trim().toLowerCase();
    const teamsMap = await resolveExistingTeamsMap([resolvedEmail]);
    const rawPhone = userDoc.mobile || userDoc.player_details?.phone || userDoc.player_details?.mobile || '';
    const rawAadhaar = userDoc.aadhaar || userDoc.player_details?.aadhaar || userDoc.player_details?.aadhaar_number || '';

    return {
      found: true,
      verified: true,
      code: 'OK',
      player: {
        id: userDoc.id,
        associationPlayerId: userDoc.associationPlayerId || null,
        name: userDoc.name || '',
        email: resolvedEmail,
        phone: String(rawPhone || '').replace(/\D/g, ''),
        aadhaar_masked: maskAadhaar(rawAadhaar),
        aadhaar_verified: String(rawAadhaar || '').replace(/\D/g, '').length === 12,
        role: userDoc.player_details?.role || 'Batter',
        photo: userDoc.photo || userDoc.image_path || userDoc.player_details?.photo || null,
        batting_style: userDoc.player_details?.batting_style || 'Right-Handed Batsman',
        bowling_style: userDoc.player_details?.bowling_style || '',
        bowling_arm: userDoc.player_details?.bowling_arm || '',
        bowling_category: userDoc.player_details?.bowling_category || '',
        bowling_action: userDoc.player_details?.bowling_action || '',
        existingTeam: teamsMap[resolvedEmail] || userDoc.player_details?.team_name || null,
        verificationStatus: 'VERIFIED',
        verified: true
      }
    };
  }

  // Reject if this phone/email belongs to a non-PLAYER account (e.g. Scorer, Umpire, Team, Admin)
  const nonPlayerUser = await db.models.User.findOne({
    $or: orConditions,
    role: { $ne: 'PLAYER' },
    status: { $ne: 'DELETED' }
  }).select('id role').lean();

  if (nonPlayerUser) {
    return {
      found: false,
      verified: false,
      code: 'NOT_PLAYER',
      message: 'This player is not registered'
    };
  }

  const playerOrConditions = [];
  if (cleanId) playerOrConditions.push({ id: cleanId });
  if (cleanAssocId) playerOrConditions.push({ associationPlayerId: cleanAssocId });
  if (cleanEmail) playerOrConditions.push({ email: cleanEmail });
  if (cleanPhone.length === 10) {
    playerOrConditions.push(
      { phone: { $regex: `${cleanPhone}$` } },
      { mobile: { $regex: `${cleanPhone}$` } }
    );
  }

  const playerDoc = await db.models.Player.findOne({ $or: playerOrConditions })
    .select('id associationPlayerId name email phone mobile aadhaar role status photo image_path batting_style bowling_style club_choice')
    .lean();

  if (playerDoc) {
    if (playerDoc.status && !['APPROVED', 'ACTIVE'].includes(String(playerDoc.status).toUpperCase())) {
      return {
        found: true,
        verified: false,
        code: 'NOT_APPROVED',
        message: 'This player is not registered'
      };
    }
    const resolvedEmail = String(playerDoc.email || cleanEmail).trim().toLowerCase();
    if (resolvedEmail) {
      const linkedUser = await db.models.User.findOne({ email: resolvedEmail, status: { $ne: 'DELETED' } }).select('role status').lean();
      if (linkedUser && String(linkedUser.role || '').toUpperCase() !== 'PLAYER') {
        return {
          found: false,
          verified: false,
          code: 'NOT_PLAYER',
          message: 'This player is not registered'
        };
      }
    }
    const teamsMap = await resolveExistingTeamsMap([resolvedEmail]);
    const rawPhone = playerDoc.phone || playerDoc.mobile || '';
    const rawAadhaar = playerDoc.aadhaar || '';
    return {
      found: true,
      verified: true,
      code: 'OK',
      player: {
        id: playerDoc.id,
        associationPlayerId: playerDoc.associationPlayerId || null,
        name: playerDoc.name || '',
        email: resolvedEmail,
        phone: String(rawPhone || '').replace(/\D/g, ''),
        aadhaar_masked: maskAadhaar(rawAadhaar),
        aadhaar_verified: String(rawAadhaar || '').replace(/\D/g, '').length === 12,
        role: playerDoc.role || 'Batter',
        photo: playerDoc.photo || playerDoc.image_path || null,
        batting_style: playerDoc.batting_style || 'Right-Handed Batsman',
        bowling_style: playerDoc.bowling_style || '',
        bowling_arm: '',
        bowling_category: '',
        bowling_action: '',
        existingTeam: teamsMap[resolvedEmail] || playerDoc.club_choice || null,
        verificationStatus: 'VERIFIED',
        verified: true
      }
    };
  }

  return {
    found: false,
    verified: false,
    code: 'NOT_FOUND',
    message: 'This player is not registered'
  };
}

async function getVerifiedPlayerProfileByEmail(rawEmail) {
  return getVerifiedPlayerProfile({ email: rawEmail });
}

module.exports = {
  maskAadhaar,
  issueLookupToken,
  requirePlayerLookupAuth,
  searchVerifiedPlayers,
  getVerifiedPlayerProfile,
  getVerifiedPlayerProfileByEmail,
  clearSearchCache
};

