


/**
 * services/adminService.js
 * Comprehensive Administrative Service using pure MongoDB collections.
 * Handles Admin Overview, User Management, Officials, Venues, Tournaments,
 * Two-Person Admin Approval & Audit Logging.
 */

const crypto = require('crypto');
const db = require('../config/db');
const otpService = require('./otpService');
const { sendOtpEmail } = require('../config/mailer');
const contentModel = require('../models/contentModel');
const venueModel = require('../models/venueModel');
const {
  validateScheduleDateTime,
  calculateOfficialMatchTimings,
  parseTimeString,
  parseScheduleDate
} = require('../utils/dateTimeValidation');

/**
 * Creates an audit log entry in MongoDB
 */
async function addAuditLog({ action, initiated_by, target_user, ip_address = '127.0.0.1', result, details }) {
  await db.initDb();
  const logId = 'LOG-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now());
  const entry = await db.models.AuditLog.create({
    id: logId,
    admin_email: initiated_by || 'ADMIN',
    action,
    details: typeof details === 'object' ? JSON.stringify(details) : (details || result || 'Action executed'),
    ip_address,
    timestamp: new Date()
  });
  return entry.toObject();
}

/**
 * Get system overview metrics for Admin Dashboard
 */
async function getAdminOverview() {
  await db.initDb();
  const { User, TeamRegistration, Match, News, Team } = db.models;

  const [usersCount, teamsCount, pendingTeams, matchesCount, liveMatches, newsCount] = await Promise.all([
    User.countDocuments(),
    Team.countDocuments(),
    TeamRegistration.countDocuments({ status: 'PENDING' }),
    Match.countDocuments(),
    Match.countDocuments({ status: 'LIVE' }),
    News.countDocuments()
  ]);

  return {
    usersCount,
    teamsCount,
    pendingRegistrations: pendingTeams,
    matchesCount,
    liveMatches,
    newsCount,
    systemStatus: 'ONLINE - MongoDB Connected'
  };
}

/**
 * Automatically revert expired suspensions back to ACTIVE in MongoDB
 */
async function autoUnsuspendExpired() {
  const now = new Date();
  if (db.models.User) {
    await db.models.User.updateMany(
      { status: 'SUSPENDED', suspend_to: { $ne: null, $lt: now } },
      { $set: { status: 'ACTIVE', suspend_reason: null, suspend_from: null, suspend_to: null, updated_at: now } }
    );
  }
  if (db.models.Player) {
    await db.models.Player.updateMany(
      { status: 'SUSPENDED', suspend_to: { $ne: null, $lt: now } },
      { $set: { status: 'ACTIVE', suspend_reason: null, suspend_from: null, suspend_to: null, updated_at: now } }
    );
  }
}

/**
 * List all users with optional role, status, and teamId filtering
 */
async function getUsers(role = null, status = null, teamId = null) {
  await db.initDb();
  await autoUnsuspendExpired();

  const query = {};
  if (role && role !== 'ALL' && role !== 'undefined' && role !== 'null') {
    query.role = String(role).toUpperCase();
  }
  if (status && status !== 'ALL' && status !== 'undefined' && status !== 'null') {
    query.status = String(status).toUpperCase();
  }
  const users = await db.models.User.find(query).sort({ created_at: -1 }).lean();

  // Enrich PLAYER users with any missing fields from the Player collection and Team collection
  const playerEmails = users
    .filter(u => u.email)
    .map(u => String(u.email).trim().toLowerCase());
  const userIds = users.map(u => u.id).filter(Boolean);

  const [playerDocs, teamDocs, teamRegDocs, teamPlayerDocs] = await Promise.all([
    db.models.Player
      ? db.models.Player.find(
          teamId && teamId !== 'ALL' && teamId !== 'undefined' && teamId !== 'null'
            ? {}
            : { $or: [{ email: { $in: playerEmails } }, { id: { $in: userIds } }] }
        ).lean().catch(() => [])
      : Promise.resolve([]),
    db.models.Team
      ? db.models.Team.find({}).select('id team_id name short_name').lean().catch(() => [])
      : Promise.resolve([]),
    db.models.TeamRegistration
      ? db.models.TeamRegistration.find({}).select('id team_id team_name players').lean().catch(() => [])
      : Promise.resolve([]),
    db.models.TeamPlayer
      ? db.models.TeamPlayer.find({}).select('player_id team_id team_name email name').lean().catch(() => [])
      : Promise.resolve([])
  ]);

  const playerMapByEmail = new Map();
  const playerMapById = new Map();
  for (const p of playerDocs) {
    if (p.email) playerMapByEmail.set(String(p.email).trim().toLowerCase(), p);
    if (p.id) playerMapById.set(p.id, p);
  }

  const teamNameById = new Map();
  for (const t of teamDocs) {
    if (t.id) teamNameById.set(t.id, t.name);
    if (t.team_id) teamNameById.set(t.team_id, t.name);
  }
  for (const tr of teamRegDocs) {
    const trName = tr.team_name || tr.name;
    if (tr.id && trName) teamNameById.set(tr.id, trName);
    if (tr.team_id && trName) teamNameById.set(tr.team_id, trName);
  }

  const teamPlayerByPlayerId = new Map();
  const teamPlayerByEmail = new Map();
  for (const tp of teamPlayerDocs) {
    if (tp.player_id) teamPlayerByPlayerId.set(String(tp.player_id), tp);
    if (tp.email) teamPlayerByEmail.set(String(tp.email).trim().toLowerCase(), tp);
  }

  let enriched = users.map(u => {
    const uEmail = u.email ? String(u.email).trim().toLowerCase() : '';
    const pDoc = (uEmail ? playerMapByEmail.get(uEmail) : null) || playerMapById.get(u.id) || null;
    const tpDoc = teamPlayerByPlayerId.get(String(u.id)) || (uEmail ? teamPlayerByEmail.get(uEmail) : null) || null;
    const mergedPlayerDetails = String(u.role || '').toUpperCase() === 'PLAYER'
      ? { ...(pDoc || {}), ...(u.player_details || {}) }
      : u.player_details;
    const resolvedTeamId = tpDoc?.team_id || mergedPlayerDetails?.team_id || pDoc?.team_id || null;
    const resolvedTeamName =
      tpDoc?.team_name ||
      mergedPlayerDetails?.team_name ||
      (resolvedTeamId ? teamNameById.get(resolvedTeamId) : null) ||
      mergedPlayerDetails?.club_choice ||
      null;
    const resolvedMobile = u.mobile || pDoc?.phone || pDoc?.mobile || mergedPlayerDetails?.phone || mergedPlayerDetails?.mobile || null;

    return {
      ...u,
      username: u.username || u.email || u.id,
      plain_password: u.plain_password || (u.password_hash && !String(u.password_hash).startsWith('$2') ? u.password_hash : null),
      mobile: resolvedMobile,
      team_id: resolvedTeamId,
      team_name: resolvedTeamName,
      associationPlayerId: u.associationPlayerId || pDoc?.associationPlayerId || null,
      player_details: mergedPlayerDetails,
      photo: u.photo || u.image_path || mergedPlayerDetails?.photo || mergedPlayerDetails?.image_path || null,
      is_permanent_super_admin: Boolean(u.is_super_admin || u.role === 'SUPER_ADMIN'),
      admin_tier: (u.is_super_admin || u.role === 'SUPER_ADMIN') ? 'Permanent Super Administrator' : (u.role === 'ADMIN' ? 'Dynamic Administrator' : u.role)
    };
  });

  if (teamId && teamId !== 'ALL' && teamId !== 'undefined' && teamId !== 'null') {
    const targetTeamName = (teamNameById.get(teamId) || '').toLowerCase().trim();
    const matchingTeamIds = new Set([teamId]);
    if (targetTeamName) {
      for (const [tid, tname] of teamNameById.entries()) {
        if (String(tname || '').toLowerCase().trim() === targetTeamName) {
          matchingTeamIds.add(tid);
        }
      }
    }

    // Also include Player collection entries for this team if they don't have a User account
    const existingIds = new Set(enriched.map(u => String(u.id || '')));
    const existingEmails = new Set(enriched.map(u => String(u.email || '').toLowerCase().trim()).filter(Boolean));
    const wantPlayerRole = !role || role === 'ALL' || String(role).toUpperCase() === 'PLAYER';
    if (wantPlayerRole) {
      for (const p of playerDocs) {
        const pId = String(p.id || p._id || '');
        const pEmail = String(p.email || '').toLowerCase().trim();
        if ((pId && existingIds.has(pId)) || (pEmail && existingEmails.has(pEmail))) continue;
        const pTeamId = p.team_id || '';
        const pClub = String(p.club_choice || '').toLowerCase().trim();
        const pTeamName = (pTeamId ? String(teamNameById.get(pTeamId) || '').toLowerCase().trim() : '') || pClub;
        if (matchingTeamIds.has(pTeamId) || (targetTeamName && (pTeamName === targetTeamName || pClub === targetTeamName))) {
          enriched.push({
            id: pId,
            name: p.name,
            email: p.email || '',
            username: p.email || pId,
            role: 'PLAYER',
            status: p.status === 'ACTIVE' || !p.status ? 'ACTIVE' : String(p.status).toUpperCase(),
            mobile: p.phone || p.mobile || null,
            team_id: pTeamId || teamId,
            team_name: teamNameById.get(pTeamId) || p.club_choice || teamNameById.get(teamId) || null,
            associationPlayerId: p.associationPlayerId || null,
            player_details: p,
            photo: p.photo || p.image_path || null,
            created_at: p.created_at || p.createdAt || null
          });
        }
      }
    }

    enriched = enriched.filter(u => {
      if (matchingTeamIds.has(u.team_id)) return true;
      if (targetTeamName && String(u.team_name || '').toLowerCase().trim() === targetTeamName) return true;
      if (targetTeamName && String(u.player_details?.club_choice || '').toLowerCase().trim() === targetTeamName) return true;
      return false;
    });
  }

  return enriched;
}

/**
 * Update user status (ACTIVE, SUSPENDED, PENDING, INACTIVE)
 */
async function updateUserStatus(userId, status, adminEmail, options = {}) {
  await db.initDb();
  const existing = await db.models.User.findOne({ id: userId }).lean();
  if (!existing) throw new Error('User not found');

  const normStatus = String(status || '').toUpperCase();
  if ((existing.is_super_admin || existing.role === 'SUPER_ADMIN') && normStatus !== 'ACTIVE') {
    throw new Error('Forbidden: The permanent Super Administrator account cannot be suspended or deactivated.');
  }

  const updateFields = {
    status: normStatus,
    updated_at: new Date()
  };

  if (normStatus === 'SUSPENDED') {
    const { reason, suspendFrom, suspendTo } = options || {};
    updateFields.suspend_reason = reason ? String(reason).trim() : 'Suspended by Administrator';
    if (suspendFrom) {
      const fromStr = String(suspendFrom).trim();
      updateFields.suspend_from = /^\d{4}-\d{2}-\d{2}$/.test(fromStr) ? new Date(`${fromStr}T00:00:00.000Z`) : new Date(fromStr);
    } else {
      updateFields.suspend_from = new Date();
    }
    if (suspendTo) {
      const toStr = String(suspendTo).trim();
      updateFields.suspend_to = /^\d{4}-\d{2}-\d{2}$/.test(toStr) ? new Date(`${toStr}T23:59:59.999Z`) : new Date(toStr);
    } else {
      updateFields.suspend_to = null;
    }
  } else if (normStatus === 'ACTIVE') {
    updateFields.suspend_reason = null;
    updateFields.suspend_from = null;
    updateFields.suspend_to = null;
  }

  const updated = await db.models.User.findOneAndUpdate(
    { id: userId },
    { $set: updateFields },
    { returnDocument: 'after' }
  ).lean();

  if (!updated) throw new Error('User not found');

  // Sync status & suspension dates to Player collection as well
  if (db.models.Player) {
    const playerMatchOr = [{ id: userId }];
    if (existing.email) playerMatchOr.push({ email: String(existing.email).trim().toLowerCase() });
    await db.models.Player.updateMany(
      { $or: playerMatchOr },
      { $set: updateFields }
    ).catch(() => {});
  }

  if (normStatus === 'ACTIVE' && String(existing.role || '').toUpperCase() === 'PLAYER') {
    try {
      const adminAuth = require('./auth/adminAuth');
      await adminAuth.syncApprovedPlayerToTeam(updated);
    } catch (_e) {}
  }

  await addAuditLog({
    action: 'UPDATE_USER_STATUS',
    initiated_by: adminEmail,
    target_user: updated.email,
    result: `Status set to ${normStatus}`,
    details: normStatus === 'SUSPENDED'
      ? `Admin ${adminEmail} suspended ${updated.email} (${updateFields.suspend_reason || 'No reason'})`
      : `Admin ${adminEmail} updated user ${updated.email} to status ${normStatus}`
  });

  return updated;
}

/**
 * Get audit logs
 */
async function getAuditLogs(limit = 100) {
  await db.initDb();
  return db.models.AuditLog.find({}).sort({ timestamp: -1 }).limit(limit).lean();
}

/**
 * Get officials (Scorers, Umpires, Match Referees)
 */
async function getOfficials() {
  await db.initDb();
  const LEGACY_DUMMY_IDS = new Set(['OFF-01', 'OFF-02', 'UMP-101', 'UMP-102']);
  const APPROVED_STATUSES = ['APPROVED', 'ACTIVE'];

  const [officials, users, dbScorers] = await Promise.all([
    db.models.Official.find({
      id: { $nin: Array.from(LEGACY_DUMMY_IDS) },
      status: { $in: APPROVED_STATUSES }
    }).sort({ name: 1 }).lean(),
    db.models.User.find({
      $or: [
        { role: { $in: ['UMPIRE', 'SCORER'] } },
        { role: { $regex: /^(scorer|umpire)$/i } },
        { id: { $regex: /^(SCR|UMP)/i } }
      ],
      status: { $in: APPROVED_STATUSES }
    }).sort({ name: 1 }).lean(),
    db.models.Scorer
      ? db.models.Scorer.find({ status: { $in: APPROVED_STATUSES } }).sort({ full_name: 1 }).lean()
      : []
  ]);

  const list = [];
  const seenIds = new Set();
  const seenEmails = new Set();

  const pushOfficial = (entry) => {
    const id = String(entry.id || '').trim();
    const emailKey = String(entry.email || '').trim().toLowerCase();
    if (!id || LEGACY_DUMMY_IDS.has(id)) return;
    if (seenIds.has(id) || (emailKey && seenEmails.has(emailKey))) return;
    seenIds.add(id);
    if (emailKey) seenEmails.add(emailKey);
    list.push(entry);
  };

  (officials || []).forEach(o => {
    pushOfficial({
      ...o,
      id: o.id || (o._id ? String(o._id) : ''),
      status: o.status || 'ACTIVE'
    });
  });

  (users || []).forEach(u => {
    const uid = u.id || (u._id ? String(u._id) : '');
    let effectiveRole = (u.role || '').toUpperCase();
    if (effectiveRole !== 'SCORER' && effectiveRole !== 'UMPIRE') {
      if (uid.toUpperCase().startsWith('SCR')) effectiveRole = 'SCORER';
      else if (uid.toUpperCase().startsWith('UMP')) effectiveRole = 'UMPIRE';
    }
    if (effectiveRole === 'SCORER' || effectiveRole === 'UMPIRE') {
      pushOfficial({
        id: uid,
        name: u.name,
        role: effectiveRole,
        email: u.email,
        phone: u.mobile || u.phone || '—',
        status: u.status || 'ACTIVE',
        plain_password: u.plain_password || (u.password_hash && !String(u.password_hash).startsWith('$2') ? u.password_hash : null)
      });
    }
  });

  (dbScorers || []).forEach(sc => {
    const sid = sc.id || (sc._id ? String(sc._id) : '');
    pushOfficial({
      id: sid,
      name: sc.full_name || sc.name || 'Official Scorer',
      role: 'SCORER',
      email: sc.email,
      phone: sc.mobile || sc.phone || '—',
      status: sc.status || 'APPROVED',
      plain_password: sc.plain_password || (sc.password_hash && !String(sc.password_hash).startsWith('$2') ? sc.password_hash : null)
    });
  });

  return list;
}

async function saveOfficial({ id, name, role, email, phone, status = 'ACTIVE' }, adminEmail) {
  await db.initDb();
  const offId = id || `OFF-${Date.now()}`;
  const official = await db.models.Official.findOneAndUpdate(
    { id: offId },
    { $set: { id: offId, name, role, email, phone, status } },
    { upsert: true, returnDocument: 'after' }
  ).lean();

  await addAuditLog({
    action: 'SAVE_OFFICIAL',
    initiated_by: adminEmail,
    target_user: email,
    result: `Official ${name} (${role}) saved`,
    details: `Official recorded in database with ID ${offId}`
  });

  return official;
}

/**
 * Get Venues & Grounds
 */
async function getVenues() {
  await db.initDb();
  const [venues, groundSettings] = await Promise.all([
    venueModel.getAll(),
    db.models.MasterSetting
      ? db.models.MasterSetting.find({
          category: { $in: ['ground', 'district_venue'] },
          is_active: true
        })
          .sort({ sort_order: 1, name: 1 })
          .lean()
      : []
  ]);

  const seen = new Set();
  const merged = [];

  // Prioritize MasterSetting grounds/venues configured in Admin Settings
  (groundSettings || []).forEach(g => {
    const cleanName = String(g.name || '').trim();
    if (!cleanName) return;
    const key = cleanName.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    merged.push({
      id: g.id,
      name: cleanName,
      code: g.code || '',
      location: g.description || 'Virudhunagar',
      description: g.description || '',
      source: 'settings'
    });
  });

  (venues || []).forEach(v => {
    const cleanName = String(v.name || '').trim();
    if (!cleanName) return;
    const key = cleanName.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    merged.push(v);
  });

  return merged;
}

/**
 * Add or update Venue
 */
async function saveVenue({ id, name, location, capacity, floodlights, description }, adminEmail) {
  await db.initDb();
  const venue = await venueModel.save({ id, name, location, capacity, floodlights, description });

  await addAuditLog({
    action: 'SAVE_VENUE',
    initiated_by: adminEmail,
    target_user: name,
    result: `Venue ${name} saved`,
    details: `Venue saved at ${location || 'Virudhunagar'}`
  });

  return venue;
}

/**
 * Create or update Tournament
 */
async function saveTournament(tournamentData, adminEmail) {
  await db.initDb();
  const tourId = tournamentData.id || `T-${Date.now()}`;
  const cleanName = (tournamentData.name || '').trim();
  if (cleanName) {
    const escaped = cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const duplicate = await db.models.Tournament.findOne({
      name: { $regex: new RegExp(`^${escaped}$`, 'i') },
      id: { $ne: tourId }
    }).lean();
    if (duplicate) {
      throw new Error(`A tournament with name '${cleanName}' already exists. Only one tournament per name is allowed.`);
    }
  }
  const tournament = await db.models.Tournament.findOneAndUpdate(
    { id: tourId },
    { $set: { id: tourId, ...tournamentData, ...(cleanName ? { name: cleanName } : {}) } },
    { upsert: true, returnDocument: 'after' }
  ).lean();

  await addAuditLog({
    action: 'SAVE_TOURNAMENT',
    initiated_by: adminEmail,
    target_user: tournament.name,
    result: `Tournament ${tournament.name} saved`,
    details: `Tournament schedule and category configured.`
  });

  return tournament;
}

/**
 * Schedule a new match fixture
 */

/**
 * Dispatch targeted notifications strictly to Team A, Team B, and all players belonging to them
 */
async function dispatchMatchScheduleNotifications(db, match, { isRescheduled = false, originalDate = '', originalTime = '' } = {}) {
  if (!db || !db.models || !db.models.Notification) return;

  const teamAId = match.team_a_id;
  const teamBId = match.team_b_id;
  const teamAName = match.team_a_name || teamAId;
  const teamBName = match.team_b_name || teamBId;
  const date = match.match_date;
  const time = match.match_time;
  const venue = match.venue || 'Kamarajar District Stadium';
  const mapLink = match.venue_maps_url || (venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue)}` : '');

  const getPlayersForTeam = async (teamId) => {
    if (!teamId) return [];
    const seen = new Set();
    const result = [];

    // 1. From db.models.Player
    const players = await db.models.Player.find({
      $or: [{ team_id: teamId }, { teamId: teamId }]
    }).lean();
    for (const p of players) {
      const key = p.id || p.email;
      if (key && !seen.has(key)) {
        seen.add(key);
        result.push({ id: p.id, email: p.email ? p.email.toLowerCase() : null, name: p.name });
      }
    }

    // 2. From db.models.User (role: PLAYER)
    const users = await db.models.User.find({
      role: 'PLAYER',
      $or: [{ 'player_details.team_id': teamId }, { team_id: teamId }]
    }).lean();
    for (const u of users) {
      const key = u.id || u.email;
      if (key && !seen.has(key)) {
        seen.add(key);
        result.push({ id: u.id, email: u.email ? u.email.toLowerCase() : null, name: u.name });
      }
    }

    // 3. From db.models.TeamRegistration.players
    const reg = await db.models.TeamRegistration.findOne({ id: teamId }).lean();
    if (reg && Array.isArray(reg.players)) {
      for (let i = 0; i < reg.players.length; i++) {
        const rp = reg.players[i];
        const key = rp.email || `${teamId}-reg-${i}`;
        if (key && !seen.has(key)) {
          seen.add(key);
          result.push({ id: rp.id || `${teamId}-p-${i + 1}`, email: rp.email ? rp.email.toLowerCase() : null, name: rp.name });
        }
      }
    }

    return result;
  };

  const [playersA, playersB] = await Promise.all([
    getPlayersForTeam(teamAId),
    getPlayersForTeam(teamBId)
  ]);

  const timestamp = Date.now();
  const notifDocs = [];
  const type = isRescheduled ? 'MATCH_RESCHEDULED' : 'MATCH_SCHEDULED';

  const notesText = (match.notes || match.match_notes || '').trim();
  const notesSuffix = notesText ? `\n\n📝 Match Notes:\n${notesText}` : '';

  // 1. Notification for Team A
  notifDocs.push({
    id: `NOTIF-M-${match.id}-TEAM-A-${timestamp}`,
    type,
    recipient_role: 'TEAM',
    recipient_id: teamAId,
    team_id: teamAId,
    team_name: teamAName,
    title: isRescheduled ? `📅 Fixture Rescheduled vs ${teamBName}` : `🏏 Match Scheduled vs ${teamBName}`,
    message: (isRescheduled
      ? `Your match vs ${teamBName} has been rescheduled to ${date} at ${time} at ${venue}.`
      : `Your match vs ${teamBName} has been scheduled on ${date} at ${time} at ${venue}.`) + notesSuffix,
    reference_id: match.id,
    link: mapLink,
    status: 'UNREAD'
  });

  // 2. Notification for Players of Team A
  for (let i = 0; i < playersA.length; i++) {
    const p = playersA[i];
    notifDocs.push({
      id: `NOTIF-M-${match.id}-PA-${i}-${timestamp}`,
      type,
      recipient_role: 'PLAYER',
      recipient_id: p.id,
      recipient_email: p.email,
      team_id: teamAId,
      team_name: teamAName,
      title: isRescheduled ? `📅 Match Rescheduled vs ${teamBName}` : `🏏 Match Scheduled vs ${teamBName}`,
      message: (isRescheduled
        ? `Your team ${teamAName} match vs ${teamBName} has been rescheduled to ${date} at ${time} at ${venue}.`
        : `Your team ${teamAName} is scheduled to play against ${teamBName} on ${date} at ${time} at ${venue}.`) + notesSuffix,
      reference_id: match.id,
      link: mapLink,
      status: 'UNREAD'
    });
  }

  // Broadcast notification for any logged-in players of Team A
  notifDocs.push({
    id: `NOTIF-M-${match.id}-TEAM-A-PLAYERS-${timestamp}`,
    type,
    recipient_role: 'PLAYER',
    recipient_id: `TEAM-${teamAId}-PLAYERS`,
    team_id: teamAId,
    team_name: teamAName,
    title: isRescheduled ? `📅 Match Rescheduled vs ${teamBName}` : `🏏 Match Scheduled vs ${teamBName}`,
    message: (isRescheduled
      ? `Your team ${teamAName} match vs ${teamBName} has been rescheduled to ${date} at ${time} at ${venue}.`
      : `Your team ${teamAName} is scheduled to play against ${teamBName} on ${date} at ${time} at ${venue}.`) + notesSuffix,
    reference_id: match.id,
    link: mapLink,
    status: 'UNREAD'
  });

  // 3. Notification for Team B
  notifDocs.push({
    id: `NOTIF-M-${match.id}-TEAM-B-${timestamp}`,
    type,
    recipient_role: 'TEAM',
    recipient_id: teamBId,
    team_id: teamBId,
    team_name: teamBName,
    title: isRescheduled ? `📅 Fixture Rescheduled vs ${teamAName}` : `🏏 Match Scheduled vs ${teamAName}`,
    message: (isRescheduled
      ? `Your match vs ${teamAName} has been rescheduled to ${date} at ${time} at ${venue}.`
      : `Your match vs ${teamAName} has been scheduled on ${date} at ${time} at ${venue}.`) + notesSuffix,
    reference_id: match.id,
    link: mapLink,
    status: 'UNREAD'
  });

  // 4. Notification for Players of Team B
  for (let i = 0; i < playersB.length; i++) {
    const p = playersB[i];
    notifDocs.push({
      id: `NOTIF-M-${match.id}-PB-${i}-${timestamp}`,
      type,
      recipient_role: 'PLAYER',
      recipient_id: p.id,
      recipient_email: p.email,
      team_id: teamBId,
      team_name: teamBName,
      title: isRescheduled ? `📅 Match Rescheduled vs ${teamAName}` : `🏏 Match Scheduled vs ${teamAName}`,
      message: (isRescheduled
        ? `Your team ${teamBName} match vs ${teamAName} has been rescheduled to ${date} at ${time} at ${venue}.`
        : `Your team ${teamBName} is scheduled to play against ${teamAName} on ${date} at ${time} at ${venue}.`) + notesSuffix,
      reference_id: match.id,
      link: mapLink,
      status: 'UNREAD'
    });
  }

  // Broadcast notification for any logged-in players of Team B
  notifDocs.push({
    id: `NOTIF-M-${match.id}-TEAM-B-PLAYERS-${timestamp}`,
    type,
    recipient_role: 'PLAYER',
    recipient_id: `TEAM-${teamBId}-PLAYERS`,
    team_id: teamBId,
    team_name: teamBName,
    title: isRescheduled ? `📅 Match Rescheduled vs ${teamAName}` : `🏏 Match Scheduled vs ${teamAName}`,
    message: (isRescheduled
      ? `Your team ${teamBName} match vs ${teamAName} has been rescheduled to ${date} at ${time} at ${venue}.`
      : `Your team ${teamBName} is scheduled to play against ${teamAName} on ${date} at ${time} at ${venue}.`) + notesSuffix,
    reference_id: match.id,
    link: mapLink,
    status: 'UNREAD'
  });

  if (notifDocs.length > 0) {
    await db.models.Notification.insertMany(notifDocs);
  }
}

/**
 * Prevent double-booking the same ground on the same date and time.
 */
async function checkVenueScheduleConflict({ venue, matchDate, matchTime, excludeMatchId = null }) {
  const cleanVenue = (venue && String(venue).trim()) || '';
  if (!cleanVenue || !matchDate || !matchTime) return;

  const parsedDate = parseScheduleDate(String(matchDate));
  const targetDate = parsedDate ? parsedDate.cleanDate : String(matchDate).split('T')[0].trim();
  const targetTimeRaw = String(matchTime).trim();
  const parsedTargetTime = parseTimeString(targetTimeRaw);

  const escapedVenue = cleanVenue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const query = {
    status: { $nin: ['CANCELLED', 'POSTPONED', 'ABANDONED'] },
    venue: { $regex: new RegExp(`^${escapedVenue}$`, 'i') }
  };
  if (excludeMatchId) {
    query.id = { $ne: excludeMatchId };
  }

  const candidates = await db.models.Match.find(query)
    .select('id venue match_date match_time team_a_name team_b_name')
    .lean();

  const venueConflict = (candidates || []).find((m) => {
    const mDateParsed = parseScheduleDate(String(m.match_date || ''));
    const mDate = mDateParsed ? mDateParsed.cleanDate : String(m.match_date || '').split('T')[0].trim();
    if (!mDate || mDate !== targetDate) return false;

    const mTimeRaw = String(m.match_time || '').trim();
    const mParsedTime = parseTimeString(mTimeRaw);
    if (parsedTargetTime && mParsedTime) {
      return parsedTargetTime.totalMinutes === mParsedTime.totalMinutes;
    }
    return mTimeRaw.toLowerCase() === targetTimeRaw.toLowerCase();
  });

  if (venueConflict) {
    const displayTime = parsedTargetTime ? parsedTargetTime.formatted12 : targetTimeRaw;
    throw new Error(`Venue '${cleanVenue}' is already booked on ${targetDate} at ${displayTime} for fixture #${venueConflict.id} (${venueConflict.team_a_name || 'Team A'} vs ${venueConflict.team_b_name || 'Team B'}). Cannot schedule another match at the same ground, date, and time.`);
  }
}

async function scheduleMatch(fixtureData, adminEmail) {
  await db.initDb();

  const tournament_id = fixtureData.tournament_id || fixtureData.tournamentId;
  const tournament_name = fixtureData.tournament_name || fixtureData.tournamentName;
  const team_a_id = fixtureData.team_a_id || fixtureData.teamAId;
  const team_b_id = fixtureData.team_b_id || fixtureData.teamBId;
  const team_a_name = fixtureData.team_a_name || fixtureData.teamAName;
  const team_b_name = fixtureData.team_b_name || fixtureData.teamBName;
  const venue = fixtureData.venue || fixtureData.venueName;
  const venue_maps_url = fixtureData.venue_maps_url || fixtureData.venueMapsUrl;
  const rawDate = fixtureData.match_date !== undefined ? fixtureData.match_date : (fixtureData.date !== undefined ? fixtureData.date : (fixtureData.scheduled_date !== undefined ? fixtureData.scheduled_date : fixtureData.scheduledDate));
  const rawTime = fixtureData.match_time !== undefined ? fixtureData.match_time : (fixtureData.time !== undefined ? fixtureData.time : (fixtureData.scheduled_time !== undefined ? fixtureData.scheduled_time : fixtureData.scheduledTime));
  const match_type = fixtureData.match_type || fixtureData.matchType;
  const overs = fixtureData.overs;
  const overs_per_side = fixtureData.overs_per_side || fixtureData.overs;
  const assigned_scorer_id = fixtureData.assigned_scorer_id || fixtureData.assignedScorerId;
  const umpire1_id = fixtureData.umpire1_id || fixtureData.umpire1Id;
  const umpire2_id = fixtureData.umpire2_id || fixtureData.umpire2Id;
  const umpire1_name = fixtureData.umpire1_name || fixtureData.umpire1Name;
  const umpire2_name = fixtureData.umpire2_name || fixtureData.umpire2Name;
  const stage = (fixtureData.stage || 'LEAGUE').toUpperCase();
  const group_id = fixtureData.group_id || fixtureData.groupId || null;
  const group_name = fixtureData.group_name || fixtureData.groupName || null;
  const group_key = fixtureData.group_key || fixtureData.groupKey || group_id || null;

  if (!team_a_id || !team_b_id) {
    throw new Error('Both Team A and Team B are required to schedule a match.');
  }

  if (team_a_id === team_b_id) {
    throw new Error('Team A and Team B cannot be the same team.');
  }

  // Strict date & time validation (Asia/Kolkata timezone)
  const dtValidation = validateScheduleDateTime(rawDate, rawTime);
  if (!dtValidation.isValid) {
    throw new Error(dtValidation.error);
  }

  const cleanDate = dtValidation.cleanDate;
  const cleanTime = dtValidation.parsedTime.formatted12;
  const cleanVenue = (venue && String(venue).trim()) || 'Kamarajar District Stadium';

  // Prevent scheduling two matches at the same ground, date, and time
  await checkVenueScheduleConflict({
    venue: cleanVenue,
    matchDate: cleanDate,
    matchTime: cleanTime
  });

  // Prevent duplicate umpire assignment in the same fixture
  if (umpire1_id && umpire2_id && umpire1_id === umpire2_id) {
    throw new Error('Cannot assign the same official as both Umpire 1 and Umpire 2 for the same fixture.');
  }

  let resolvedUmpire1Name = umpire1_name || null;
  let resolvedUmpire2Name = umpire2_name || null;

  if (umpire1_id && !resolvedUmpire1Name) {
    const uDoc = await db.models.User.findOne({ id: umpire1_id }).lean();
    if (uDoc) resolvedUmpire1Name = uDoc.name;
  }
  if (umpire2_id && !resolvedUmpire2Name) {
    const uDoc = await db.models.User.findOne({ id: umpire2_id }).lean();
    if (uDoc) resolvedUmpire2Name = uDoc.name;
  }

  // Prevent assigning an already committed umpire to an overlapping fixture
  if (umpire1_id) {
    const conflict = await db.models.Match.findOne({
      match_date: cleanDate,
      match_time: cleanTime,
      status: { $in: ['SCHEDULED', 'LIVE', 'TOSS', 'INNINGS_BREAK'] },
      $or: [{ umpire1_id }, { umpire2_id: umpire1_id }]
    }).lean();
    if (conflict) {
      throw new Error(`Umpire '${resolvedUmpire1Name || umpire1_id}' is already assigned to Match ${conflict.id} on ${cleanDate} at ${cleanTime}.`);
    }
  }

  if (umpire2_id) {
    const conflict = await db.models.Match.findOne({
      match_date: cleanDate,
      match_time: cleanTime,
      status: { $in: ['SCHEDULED', 'LIVE', 'TOSS', 'INNINGS_BREAK'] },
      $or: [{ umpire1_id: umpire2_id }, { umpire2_id }]
    }).lean();
    if (conflict) {
      throw new Error(`Umpire '${resolvedUmpire2Name || umpire2_id}' is already assigned to Match ${conflict.id} on ${cleanDate} at ${cleanTime}.`);
    }
  }

  let finalTourName = tournament_name;
  let tour = null;
  if (tournament_id || finalTourName) {
    tour = await db.models.Tournament.findOne({
      $or: [
        ...(tournament_id ? [{ id: tournament_id }] : []),
        ...(finalTourName ? [{ name: finalTourName }] : [])
      ]
    }).lean();
    if (tour && !finalTourName) finalTourName = tour.name;
  }

  // Enforce stage progression & group membership when scheduling for a group-based League tournament
  if (tour && Array.isArray(tour.groups) && tour.groups.length > 0) {
    const tournamentService = require('./tournamentService');
    const prog = await tournamentService.getGroupPointsTables(tour.id);
    if (stage === 'SUPER_LEAGUE') {
      if (!prog.league_completed) {
        throw new Error('Cannot schedule Super League match before all League group matches are completed.');
      }
      const slGroups = Array.isArray(tour.super_league_groups) ? tour.super_league_groups : [];
      if (slGroups.length === 0) {
        throw new Error('Please create Super League groups in Tournament Edit (Step 3) before scheduling Super League matches.');
      }
      if (group_id) {
        const targetGrp = slGroups.find(g => g.id === group_id || g.name === group_name);
        if (!targetGrp) {
          throw new Error(`Selected Super League group '${group_name || group_id}' not found in tournament.`);
        }
        const grpTeamSet = new Set(targetGrp.teams || []);
        if (!grpTeamSet.has(team_a_id) || !grpTeamSet.has(team_b_id)) {
          throw new Error(`Both teams must belong to Super League group '${targetGrp.name}'.`);
        }
      }
    } else if (stage === 'SEMI_FINAL') {
      const slGroups = Array.isArray(tour.super_league_groups) ? tour.super_league_groups : [];
      if (slGroups.length > 0 && !prog.super_league_completed) {
        throw new Error('Cannot schedule Semi Final match before all Super League matches are completed.');
      }
    } else if (stage === 'FINAL') {
      const slGroups = Array.isArray(tour.super_league_groups) ? tour.super_league_groups : [];
      if (slGroups.length > 0 && !prog.semi_final_completed) {
        throw new Error('Cannot schedule Final match before all Semi Final matches are completed.');
      }
    } else if (stage === 'LEAGUE' && group_id) {
      const targetGrp = tour.groups.find(g => g.id === group_id || g.name === group_name);
      if (targetGrp) {
        const grpTeamSet = new Set(targetGrp.teams || []);
        if (!grpTeamSet.has(team_a_id) || !grpTeamSet.has(team_b_id)) {
          throw new Error(`Both teams must belong to League group '${targetGrp.name}'.`);
        }
      }
    }
  }

  // Resolve dynamic team names if not provided
  let resolvedTeamAName = (team_a_name && String(team_a_name).trim()) || null;
  let resolvedTeamBName = (team_b_name && String(team_b_name).trim()) || null;

  if (!resolvedTeamAName || resolvedTeamAName.startsWith('TEAM-CFVD-') || resolvedTeamAName.startsWith('TEAM-VRD-') || resolvedTeamAName.startsWith('TM-')) {
    const regA = await db.models.TeamRegistration.findOne({ id: team_a_id }).lean();
    if (regA && regA.team_name) resolvedTeamAName = regA.team_name;
    else {
      const tmA = await db.models.Team.findOne({ $or: [{ id: team_a_id }, { team_id: team_a_id }] }).lean();
      if (tmA && tmA.name) resolvedTeamAName = tmA.name;
    }
  }

  if (!resolvedTeamBName || resolvedTeamBName.startsWith('TEAM-CFVD-') || resolvedTeamBName.startsWith('TEAM-VRD-') || resolvedTeamBName.startsWith('TM-')) {
    const regB = await db.models.TeamRegistration.findOne({ id: team_b_id }).lean();
    if (regB && regB.team_name) resolvedTeamBName = regB.team_name;
    else {
      const tmB = await db.models.Team.findOne({ $or: [{ id: team_b_id }, { team_id: team_b_id }] }).lean();
      if (tmB && tmB.name) resolvedTeamBName = tmB.name;
    }
  }

  let resolvedScorerName = fixtureData.assigned_scorer_name || fixtureData.scorer_name || null;
  if (!resolvedScorerName && assigned_scorer_id) {
    const scDoc = await db.models.User.findOne({ $or: [{ id: assigned_scorer_id }, { email: assigned_scorer_id }, { name: assigned_scorer_id }] }).lean();
    if (scDoc) resolvedScorerName = scDoc.name;
  }
  if (!resolvedScorerName) {
    resolvedScorerName = assigned_scorer_id || 'Official Scorer';
  }

  const officialTimings = calculateOfficialMatchTimings(cleanTime);
  const toss_time_window = fixtureData.toss_time_window || officialTimings.tossWindow;
  const first_ball_time = fixtureData.first_ball_time || officialTimings.firstBallTime;
  const scorer_reporting_time = fixtureData.scorer_reporting_time || officialTimings.reportingTime;

  const matchNotes = (fixtureData.notes || fixtureData.match_notes || '').trim();
  const matchId = fixtureData.id || `M-${Date.now()}`;
  const match = await db.models.Match.create({
    id: matchId,
    tournament_id: tournament_id || 'T-2026-VPL',
    tournament_name: finalTourName || 'Virudhunagar Premier League 2026',
    team_a_id,
    team_b_id,
    team_a_name: resolvedTeamAName || team_a_name || team_a_id,
    team_b_name: resolvedTeamBName || team_b_name || team_b_id,
    venue: cleanVenue,
    venue_maps_url: venue_maps_url || (venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue + (venue.toLowerCase().includes('virudhunagar') ? '' : ', Virudhunagar'))}` : 'https://www.google.com/maps/search/?api=1&query=Kamarajar+District+Stadium+Virudhunagar'),
    match_date: cleanDate,
    match_time: cleanTime,
    match_type: match_type || 'T20',
    overs_per_side: Number(overs_per_side || overs || tour?.overs_per_match || 20),
    stage: stage || 'LEAGUE',
    group_id: group_id || null,
    group_name: group_name || null,
    group_key: group_key || null,
    status: 'SCHEDULED',
    assigned_scorer_id: assigned_scorer_id || 'SCR-101',
    assigned_scorer_name: resolvedScorerName,
    scorer_name: resolvedScorerName,
    toss_time_window,
    first_ball_time,
    scorer_reporting_time,
    schedule_confirmation_status: 'CONFIRMED',
    umpire1_id: umpire1_id || null,
    umpire2_id: umpire2_id || null,
    umpire1_name: resolvedUmpire1Name || (umpire1_id ? 'Official Umpire 1' : null),
    umpire2_name: resolvedUmpire2Name || (umpire2_id ? 'Official Umpire 2' : null),
    notes: matchNotes,
    match_notes: matchNotes
  });

  await addAuditLog({
    action: 'SCHEDULE_MATCH',
    initiated_by: adminEmail,
    target_user: matchId,
    result: `Match ${matchId} scheduled between ${team_a_id} and ${team_b_id}`,
    details: `Match fixture created for ${cleanDate}`
  });

  // Dispatch targeted Notifications strictly to Team A, Team B, and their squad players
  if (fixtureData.notify_teams_and_coaches !== false && fixtureData.notify_teams !== false) {
    try {
      await dispatchMatchScheduleNotifications(db, match, { isRescheduled: false });
    } catch (notifErr) {
      console.warn('Failed to dispatch match schedule notification:', notifErr.message);
    }
  }

  return match.toObject();
}

/**
 * Update or reschedule an existing match fixture
 */
async function updateMatch(matchId, fixtureData, adminEmail) {
  await db.initDb();

  const match = await db.models.Match.findOne({ id: matchId });
  if (!match) throw new Error(`Match with ID '${matchId}' not found.`);

  if (match.status === 'COMPLETED') {
    throw new Error('Cannot modify a completed match. Completed match records are archived.');
  }

  const isLive = match.status === 'LIVE' || match.status === 'INNINGS_BREAK';
  if (isLive) {
    if ((fixtureData.team_a_id && fixtureData.team_a_id !== match.team_a_id) ||
      (fixtureData.team_b_id && fixtureData.team_b_id !== match.team_b_id)) {
      throw new Error('Cannot change participating teams for an active live match.');
    }
  }

  const newTeamA = fixtureData.team_a_id || match.team_a_id;
  const newTeamB = fixtureData.team_b_id || match.team_b_id;
  if (newTeamA === newTeamB) {
    throw new Error('Team A and Team B cannot be the same team.');
  }

  let finalTourName = fixtureData.tournament_name || match.tournament_name;
  if (fixtureData.tournament_id && !fixtureData.tournament_name) {
    const tour = await db.models.Tournament.findOne({ id: fixtureData.tournament_id }).lean();
    if (tour) finalTourName = tour.name;
  }

  if (fixtureData.tournament_id) match.tournament_id = fixtureData.tournament_id;
  if (finalTourName) match.tournament_name = finalTourName;
  if (!isLive && fixtureData.team_a_id) match.team_a_id = fixtureData.team_a_id;
  if (!isLive && fixtureData.team_b_id) match.team_b_id = fixtureData.team_b_id;
  if (fixtureData.team_a_name) match.team_a_name = fixtureData.team_a_name;
  if (fixtureData.team_b_name) match.team_b_name = fixtureData.team_b_name;
  if (fixtureData.venue) {
    match.venue = fixtureData.venue;
    if (!fixtureData.venue_maps_url && !fixtureData.venueMapsUrl) {
      match.venue_maps_url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fixtureData.venue + (fixtureData.venue.toLowerCase().includes('virudhunagar') ? '' : ', Virudhunagar'))}`;
    }
  }
  if (fixtureData.venue_maps_url !== undefined) match.venue_maps_url = fixtureData.venue_maps_url;
  if (fixtureData.venueMapsUrl !== undefined) match.venue_maps_url = fixtureData.venueMapsUrl;

  // Validate and update match date / time if provided
  const rawUpdateDate = fixtureData.match_date !== undefined ? fixtureData.match_date : (fixtureData.date !== undefined ? fixtureData.date : (fixtureData.scheduled_date !== undefined ? fixtureData.scheduled_date : fixtureData.scheduledDate));
  const rawUpdateTime = fixtureData.match_time !== undefined ? fixtureData.match_time : (fixtureData.time !== undefined ? fixtureData.time : (fixtureData.scheduled_time !== undefined ? fixtureData.scheduled_time : fixtureData.scheduledTime));

  if (rawUpdateDate !== undefined || rawUpdateTime !== undefined) {
    const targetDate = rawUpdateDate !== undefined ? rawUpdateDate : match.match_date;
    const targetTime = rawUpdateTime !== undefined ? rawUpdateTime : match.match_time;
    const dtValidation = validateScheduleDateTime(targetDate, targetTime);
    if (!dtValidation.isValid) {
      throw new Error(dtValidation.error);
    }
    match.match_date = dtValidation.cleanDate;
    match.match_time = dtValidation.parsedTime.formatted12;
    const officialTimings = calculateOfficialMatchTimings(match.match_time);
    match.toss_time_window = fixtureData.toss_time_window || officialTimings.tossWindow;
    match.first_ball_time = fixtureData.first_ball_time || officialTimings.firstBallTime;
    match.scorer_reporting_time = fixtureData.scorer_reporting_time || officialTimings.reportingTime;
  } else if (fixtureData.toss_time_window || fixtureData.first_ball_time) {
    if (fixtureData.toss_time_window) match.toss_time_window = fixtureData.toss_time_window;
    if (fixtureData.first_ball_time) match.first_ball_time = fixtureData.first_ball_time;
  }

  if (fixtureData.match_type) match.match_type = fixtureData.match_type;
  if (fixtureData.overs_per_side || fixtureData.overs) match.overs_per_side = Number(fixtureData.overs_per_side || fixtureData.overs);
  if (fixtureData.assigned_scorer_id) {
    match.assigned_scorer_id = fixtureData.assigned_scorer_id;
    if (fixtureData.assigned_scorer_name) match.assigned_scorer_name = fixtureData.assigned_scorer_name;
    if (fixtureData.scorer_name) match.scorer_name = fixtureData.scorer_name;
  }
  if (fixtureData.stage) match.stage = String(fixtureData.stage).toUpperCase();
  if (fixtureData.group_id !== undefined) match.group_id = fixtureData.group_id || null;
  if (fixtureData.group_name !== undefined) match.group_name = fixtureData.group_name || null;
  if (fixtureData.group_key !== undefined) match.group_key = fixtureData.group_key || null;
  if (fixtureData.umpire1_id !== undefined) {
    match.umpire1_id = fixtureData.umpire1_id;
    if (fixtureData.umpire1_name) match.umpire1_name = fixtureData.umpire1_name;
  }
  if (fixtureData.umpire2_id !== undefined) {
    match.umpire2_id = fixtureData.umpire2_id;
    if (fixtureData.umpire2_name) match.umpire2_name = fixtureData.umpire2_name;
  }
  if (fixtureData.notes !== undefined || fixtureData.match_notes !== undefined) {
    match.notes = fixtureData.notes !== undefined ? fixtureData.notes : fixtureData.match_notes;
    match.match_notes = match.notes;
  }
  if (fixtureData.status && !isLive) match.status = fixtureData.status;

  if (!['CANCELLED', 'POSTPONED', 'ABANDONED'].includes(String(match.status || '').toUpperCase())) {
    await checkVenueScheduleConflict({
      venue: match.venue,
      matchDate: match.match_date,
      matchTime: match.match_time,
      excludeMatchId: matchId
    });
  }

  match.updated_at = new Date();
  await match.save();

  await addAuditLog({
    action: 'UPDATE_MATCH',
    initiated_by: adminEmail,
    target_user: matchId,
    result: `Match ${matchId} updated/rescheduled`,
    details: `Updated details for ${match.match_date} at ${match.venue}`
  });

  if (fixtureData.notify_teams_and_coaches === true || fixtureData.notify_teams === true) {
    try {
      await dispatchMatchScheduleNotifications(db, match, { isRescheduled: true });
    } catch (notifErr) {
      console.warn('Failed to dispatch match reschedule notification:', notifErr.message);
    }
  }

  return match.toObject();
}

/**
 * Postpone a match fixture with a mandatory reason
 */
async function postponeMatch(matchId, optionsOrReason, adminEmail = 'system-admin') {
  await db.initDb();

  const options = (typeof optionsOrReason === 'object' && optionsOrReason !== null) ? optionsOrReason : { reason: optionsOrReason };
  const reason = options.reason;

  if (!reason || !String(reason).trim()) {
    throw new Error('A mandatory reason is required to postpone a match fixture.');
  }

  const cleanReason = String(reason).trim();
  const match = await db.models.Match.findOne({ id: matchId });
  if (!match) throw new Error(`Match with ID '${matchId}' not found.`);

  if (match.status === 'COMPLETED') {
    throw new Error('Cannot postpone a match that has already been completed.');
  }
  if (match.status === 'CANCELLED') {
    throw new Error('Cannot postpone a match that has been cancelled.');
  }

  const origDate = (match.postponement && match.postponement.original_date) || match.match_date;
  const origTime = (match.postponement && match.postponement.original_time) || match.match_time;

  const actorRole = options.actorRole || 'ADMIN';
  const actorName = options.actorName || (actorRole === 'SCORER' ? 'Official District Scorer' : 'Administrator');
  const rescheduledDate = options.rescheduledDate || null;
  const rescheduledTime = options.rescheduledTime || null;

  // Determine match situation at postponement (runs, wickets, overs, batting team)
  const inns = await db.models.Innings.find({ match_id: matchId }).sort({ innings_number: 1 }).lean();
  let hasPlayStarted = false;
  let scoreSummary = '';
  let runs = 0;
  let wickets = 0;
  let oversStr = '0.0';
  let battingTeam = '';
  let innNumber = 1;

  if (inns && inns.length > 0) {
    const lastInn = inns[inns.length - 1];
    const totalBalls = (lastInn.overs || 0) * 6 + (lastInn.balls || 0);
    if (totalBalls > 0 || (lastInn.total_runs || 0) > 0 || (lastInn.wickets || 0) > 0 || match.status === 'LIVE' || match.status === 'INNINGS_BREAK') {
      hasPlayStarted = true;
      runs = lastInn.total_runs || 0;
      wickets = lastInn.wickets || 0;
      oversStr = `${lastInn.overs || 0}.${lastInn.balls || 0}`;
      innNumber = lastInn.innings_number || 1;
      battingTeam = (lastInn.batting_team_id === match.team_a_id)
        ? (match.team_a_name || match.team_a_id)
        : (match.team_b_name || match.team_b_id);
      const maxOv = match.overs_per_side || 20;
      scoreSummary = `${battingTeam}: ${runs}/${wickets} (${oversStr}/${maxOv} Ov) - Innings ${innNumber}`;
    }
  }

  // Allow explicit options from caller or fallback to database inspection
  if (options.runsAtPostpone !== undefined && (options.runsAtPostpone > 0 || options.oversAtPostpone !== '0.0' || options.wicketsAtPostpone > 0)) {
    hasPlayStarted = true;
    runs = options.runsAtPostpone;
    wickets = options.wicketsAtPostpone || 0;
    oversStr = options.oversAtPostpone || oversStr;
    battingTeam = options.battingTeamAtPostpone || battingTeam;
    innNumber = options.inningsAtPostpone || innNumber;
    scoreSummary = options.postponedScoreDisplay || `${battingTeam}: ${runs}/${wickets} (${oversStr}/${match.overs_per_side || 20} Ov) - Innings ${innNumber}`;
  }

  const finalStage = options.postponedStage || (hasPlayStarted ? 'IN_PLAY' : 'BEFORE_START');
  const finalScoreDisplay = hasPlayStarted
    ? (options.postponedScoreDisplay || scoreSummary)
    : 'Postponed before match start (0 overs bowled / Toss pending)';

  match.status = 'POSTPONED';
  match.status_comment = `Postponed: ${cleanReason} (${finalScoreDisplay})`;
  match.result_summary = `Postponed: ${cleanReason} (${finalScoreDisplay})`;

  match.postponement = {
    is_postponed: true,
    reason: cleanReason,
    postponed_at: new Date(),
    postponed_by: {
      user_id: adminEmail,
      role: actorRole,
      name: actorName
    },
    original_date: origDate,
    original_time: origTime,
    rescheduled_date: rescheduledDate,
    rescheduled_time: rescheduledTime,
    rescheduled_at: (rescheduledDate || rescheduledTime) ? new Date() : null,
    rescheduled_by: (rescheduledDate || rescheduledTime) ? {
      user_id: adminEmail,
      role: actorRole,
      name: actorName
    } : {
      user_id: null,
      role: null,
      name: ''
    },
    postponed_stage: finalStage,
    postponed_score_display: finalScoreDisplay,
    score_at_postponement: finalScoreDisplay,
    runs,
    wickets,
    overs: oversStr,
    batting_team: battingTeam,
    innings_number: innNumber
  };

  // If there was an umpire postponement request pending, mark it approved
  if (match.umpire_postponement_request && match.umpire_postponement_request.status === 'PENDING') {
    match.umpire_postponement_request.status = 'APPROVED';
    match.umpire_postponement_request.reviewed_by = adminEmail;
    match.umpire_postponement_request.reviewed_at = new Date();
    match.umpire_postponement_request.review_notes = cleanReason;
  }

  if (!match.postponement_history) match.postponement_history = [];
  match.postponement_history.push({
    action: 'POSTPONED',
    reason: cleanReason,
    from_date: match.match_date,
    from_time: match.match_time,
    to_date: rescheduledDate || '',
    to_time: rescheduledTime || '',
    actor_id: adminEmail,
    actor_name: actorName,
    actor_role: actorRole,
    timestamp: new Date(),
    notes: options.notes ? `${cleanReason} • ${options.notes}` : cleanReason
  });

  match.updated_at = new Date();
  await match.save();

  await addAuditLog({
    action: 'POSTPONE_MATCH',
    initiated_by: adminEmail,
    target_user: matchId,
    result: `Match ${matchId} postponed`,
    details: cleanReason
  });

  // Dispatch Notifications to Team A, Team B, Scorer, and Umpires
  if (db.models.Notification) {
    const notifPayloads = [
      {
        recipient_role: 'TEAM',
        recipient_id: match.team_a_id,
        title: '⚠️ Fixture Postponed',
        message: `Your scheduled match vs ${match.team_b_name || match.team_b_id} on ${origDate} at ${origTime} has been postponed. Reason: "${cleanReason}".`
      },
      {
        recipient_role: 'TEAM',
        recipient_id: match.team_b_id,
        title: '⚠️ Fixture Postponed',
        message: `Your scheduled match vs ${match.team_a_name || match.team_a_id} on ${origDate} at ${origTime} has been postponed. Reason: "${cleanReason}".`
      },
      {
        recipient_role: 'SCORER',
        recipient_id: match.assigned_scorer_id,
        title: '⏸️ Official Match Postponed',
        message: `Match fixture #${match.id} (${match.team_a_name} vs ${match.team_b_name}) on ${origDate} has been postponed. Reason: "${cleanReason}".`
      }
    ];

    if (match.umpire1_id) {
      notifPayloads.push({
        recipient_role: 'UMPIRE',
        recipient_id: match.umpire1_id,
        title: '⏸️ Assigned Match Postponed',
        message: `Assigned match #${match.id} (${match.team_a_name} vs ${match.team_b_name}) has been postponed by Admin. Reason: "${cleanReason}".`
      });
    }

    for (const np of notifPayloads) {
      try {
        await db.models.Notification.create({
          id: `NOTIF-POSTPONE-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          type: 'MATCH_POSTPONED',
          recipient_role: np.recipient_role,
          recipient_id: np.recipient_id,
          title: np.title,
          message: np.message,
          reference_id: match.id,
          status: 'UNREAD'
        });
      } catch (_e) {
        // Notification failure shouldn't abort postponement
      }
    }
  }

  return match.toObject();
}

/**
 * Reschedule a postponed match with a new valid date and time
 */
async function rescheduleMatch(matchId, { newDate, newTime, reason }, adminEmail = 'system-admin') {
  await db.initDb();

  const dtValidation = validateScheduleDateTime(newDate, newTime);
  if (!dtValidation.isValid) {
    throw new Error(dtValidation.error || 'Please provide a valid future match date and time in Asia/Kolkata timezone.');
  }

  const cleanDate = dtValidation.cleanDate;
  const cleanTime = (dtValidation.parsedTime && dtValidation.parsedTime.formatted12) || String(newTime).trim();
  const cleanReason = reason ? String(reason).trim() : 'Fixture rescheduled by administrator';

  const match = await db.models.Match.findOne({ id: matchId });
  if (!match) throw new Error(`Match with ID '${matchId}' not found.`);

  if (match.status === 'COMPLETED') {
    throw new Error('Cannot reschedule a completed match.');
  }

  // Check venue availability conflict
  await checkVenueScheduleConflict({
    venue: match.venue,
    matchDate: cleanDate,
    matchTime: cleanTime,
    excludeMatchId: matchId
  });

  const prevDate = match.match_date;
  const prevTime = match.match_time;

  match.match_date = cleanDate;
  match.match_time = cleanTime;
  const officialTimings = calculateOfficialMatchTimings(cleanTime);
  match.toss_time_window = officialTimings.tossWindow;
  match.first_ball_time = officialTimings.firstBallTime;
  match.scorer_reporting_time = officialTimings.reportingTime;
  match.status = 'SCHEDULED';
  match.status_comment = `Rescheduled to ${cleanDate} ${cleanTime}. ${cleanReason}`;
  match.result_summary = null;

  if (!match.postponement) {
    match.postponement = {
      is_postponed: false,
      reason: cleanReason,
      original_date: prevDate,
      original_time: prevTime
    };
  } else {
    match.postponement.is_postponed = false;
  }

  match.postponement.rescheduled_date = cleanDate;
  match.postponement.rescheduled_time = cleanTime;
  match.postponement.rescheduled_at = new Date();
  match.postponement.rescheduled_by = {
    user_id: adminEmail,
    role: 'ADMIN',
    name: 'Administrator'
  };

  if (!match.postponement_history) match.postponement_history = [];
  match.postponement_history.push({
    action: 'RESCHEDULED',
    reason: cleanReason,
    from_date: prevDate,
    from_time: prevTime,
    to_date: cleanDate,
    to_time: cleanTime,
    actor_id: adminEmail,
    actor_name: 'Administrator',
    actor_role: 'ADMIN',
    timestamp: new Date(),
    notes: cleanReason
  });

  match.updated_at = new Date();
  await match.save();

  await addAuditLog({
    action: 'RESCHEDULE_MATCH',
    initiated_by: adminEmail,
    target_user: matchId,
    result: `Match ${matchId} rescheduled`,
    details: `Rescheduled from ${prevDate} ${prevTime} to ${cleanDate} ${cleanTime}. Reason: ${cleanReason}`
  });

  // Dispatch Notifications to Team A, Team B, Scorer, and Umpires
  if (db.models.Notification) {
    const notifs = [
      {
        recipient_role: 'TEAM',
        recipient_id: match.team_a_id,
        title: '📅 Match Rescheduled',
        message: `Your fixture vs ${match.team_b_name || match.team_b_id} has been rescheduled to ${cleanDate} at ${cleanTime} at ${match.venue}.`
      },
      {
        recipient_role: 'TEAM',
        recipient_id: match.team_b_id,
        title: '📅 Match Rescheduled',
        message: `Your fixture vs ${match.team_a_name || match.team_a_id} has been rescheduled to ${cleanDate} at ${cleanTime} at ${match.venue}.`
      },
      {
        recipient_role: 'SCORER',
        recipient_id: match.assigned_scorer_id,
        title: '📅 Fixture Rescheduled',
        message: `Match #${match.id} (${match.team_a_name} vs ${match.team_b_name}) has been rescheduled to ${cleanDate} at ${cleanTime}.`
      }
    ];

    for (const n of notifs) {
      try {
        await db.models.Notification.create({
          id: `NOTIF-RESCHED-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          type: 'MATCH_RESCHEDULED',
          recipient_role: n.recipient_role,
          recipient_id: n.recipient_id,
          title: n.title,
          message: n.message,
          reference_id: match.id,
          status: 'UNREAD'
        });
      } catch (_e) { }
    }
  }
  // Dispatch targeted Notifications strictly to Team A, Team B, and their squad players
  try {
    await dispatchMatchScheduleNotifications(db, match, {
      isRescheduled: true,
      originalDate: prevDate,
      originalTime: prevTime
    });
  } catch (notifErr) {
    console.warn('Failed to dispatch match reschedule notification:', notifErr.message);
  }

  return match.toObject();
}

/**
 * Review an umpire postponement request (Approve or Reject)
 */
async function reviewUmpirePostponement(matchId, { decision, reviewNotes }, adminEmail = 'system-admin') {
  await db.initDb();

  const match = await db.models.Match.findOne({ id: matchId });
  if (!match) throw new Error(`Match with ID '${matchId}' not found.`);

  if (!match.umpire_postponement_request || !match.umpire_postponement_request.requested) {
    throw new Error(`Match #${matchId} does not have an active umpire postponement request.`);
  }

  const decUpper = String(decision).toUpperCase();
  if (decUpper === 'APPROVE') {
    const umpireReason = match.umpire_postponement_request.reason || 'Umpire postponement request approved';
    const postResult = await postponeMatch(matchId, { reason: umpireReason }, adminEmail);

    // Notify umpire
    if (db.models.Notification && match.umpire_postponement_request.umpire_id) {
      await db.models.Notification.create({
        id: `NOTIF-UMP-APP-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: 'POSTPONEMENT_REQUEST_APPROVED',
        recipient_role: 'UMPIRE',
        recipient_id: match.umpire_postponement_request.umpire_id,
        title: '✓ Postponement Request Approved',
        message: `Your request to postpone Match #${match.id} (${match.team_a_name} vs ${match.team_b_name}) was approved by Admin.`,
        reference_id: match.id,
        status: 'UNREAD'
      });
    }

    return postResult;
  } else if (decUpper === 'REJECT') {
    const notes = reviewNotes ? String(reviewNotes).trim() : 'Postponement request declined by administrator.';
    match.umpire_postponement_request.status = 'REJECTED';
    match.umpire_postponement_request.reviewed_by = adminEmail;
    match.umpire_postponement_request.reviewed_at = new Date();
    match.umpire_postponement_request.review_notes = notes;

    if (!match.postponement_history) match.postponement_history = [];
    match.postponement_history.push({
      action: 'REQUEST_REJECTED',
      reason: notes,
      from_date: match.match_date,
      from_time: match.match_time,
      to_date: '',
      to_time: '',
      actor_id: adminEmail,
      actor_name: 'Administrator',
      actor_role: 'ADMIN',
      timestamp: new Date(),
      notes
    });

    match.updated_at = new Date();
    await match.save();

    await addAuditLog({
      action: 'REJECT_POSTPONEMENT_REQUEST',
      initiated_by: adminEmail,
      target_user: matchId,
      result: `Umpire postponement request rejected for Match ${matchId}`,
      details: notes
    });

    // Notify umpire
    if (db.models.Notification && match.umpire_postponement_request.umpire_id) {
      await db.models.Notification.create({
        id: `NOTIF-UMP-REJ-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: 'POSTPONEMENT_REQUEST_REJECTED',
        recipient_role: 'UMPIRE',
        recipient_id: match.umpire_postponement_request.umpire_id,
        title: '✗ Postponement Request Rejected',
        message: `Your request to postpone Match #${match.id} (${match.team_a_name} vs ${match.team_b_name}) was reviewed and rejected. Note: "${notes}". Match remains scheduled.`,
        reference_id: match.id,
        status: 'UNREAD'
      });
    }

    return match.toObject();
  } else {
    throw new Error(`Invalid decision '${decision}'. Expected 'APPROVE' or 'REJECT'.`);
  }
}

/**
 * Get all matches with pending umpire postponement requests
 */
async function getPostponementRequests() {
  await db.initDb();
  const requests = await db.models.Match.find({
    'umpire_postponement_request.status': 'PENDING'
  }).sort({ 'umpire_postponement_request.requested_at': -1 }).lean();

  return requests;
}

/**
 * Cancel a match fixture
 */
/**
 * Confirm a match schedule once BOTH teams have submitted their player allocations.
 */
async function confirmMatchSchedule(matchId, adminEmail = 'system-admin') {
  await db.initDb();

  const match = await db.models.Match.findOne({ id: matchId });
  if (!match) throw new Error(`Match with ID '${matchId}' not found.`);

  if (match.status === 'COMPLETED' || match.status === 'CANCELLED') {
    throw new Error(`Cannot confirm schedule for match with status ${match.status}.`);
  }

  const teamAAllocated = match.team_a_allocation_status === 'SUBMITTED';
  const teamBAllocated = match.team_b_allocation_status === 'SUBMITTED';

  if (!teamAAllocated || !teamBAllocated) {
    const pendingTeams = [];
    if (!teamAAllocated) pendingTeams.push(match.team_a_name || match.team_a_id);
    if (!teamBAllocated) pendingTeams.push(match.team_b_name || match.team_b_id);
    throw new Error(`Cannot confirm match schedule. Player allocation is pending from: ${pendingTeams.join(', ')}.`);
  }

  match.schedule_confirmation_status = 'CONFIRMED';
  match.schedule_confirmed_at = new Date();
  match.schedule_confirmed_by = adminEmail;
  match.updated_at = new Date();
  await match.save();

  await addAuditLog({
    action: 'CONFIRM_MATCH_SCHEDULE',
    initiated_by: adminEmail,
    target_user: matchId,
    result: `Schedule confirmed for match ${matchId}`,
    details: 'Both teams submitted Playing XI squad allocations. Match schedule officially confirmed.'
  });

  // Notify Team A, Team B, and all selected players
  try {
    const notifs = [
      {
        id: `NOTIF-CONFIRM-${Date.now()}-A`,
        type: 'MATCH_SCHEDULED',
        recipient_role: 'TEAM',
        recipient_id: match.team_a_id,
        team_id: match.team_a_id,
        team_name: match.team_a_name,
        title: '✅ Match Schedule Confirmed',
        message: `Match schedule vs ${match.team_b_name || match.team_b_id} on ${match.match_date} at ${match.match_time} (${match.venue}) has been officially confirmed by Admin.`,
        reference_id: match.id,
        status: 'UNREAD'
      },
      {
        id: `NOTIF-CONFIRM-${Date.now()}-B`,
        type: 'MATCH_SCHEDULED',
        recipient_role: 'TEAM',
        recipient_id: match.team_b_id,
        team_id: match.team_b_id,
        team_name: match.team_b_name,
        title: '✅ Match Schedule Confirmed',
        message: `Match schedule vs ${match.team_a_name || match.team_a_id} on ${match.match_date} at ${match.match_time} (${match.venue}) has been officially confirmed by Admin.`,
        reference_id: match.id,
        status: 'UNREAD'
      }
    ];

    const selectedPlayerIdsA = Array.isArray(match.team_a_playing_xi) ? match.team_a_playing_xi : [];
    for (const pid of selectedPlayerIdsA) {
      notifs.push({
        id: `NOTIF-CONFIRM-${Date.now()}-PLA-${Math.random().toString(36).substring(2, 7)}`,
        type: 'MATCH_SCHEDULED',
        recipient_role: 'PLAYER',
        recipient_id: pid,
        team_id: match.team_a_id,
        team_name: match.team_a_name,
        title: '✅ Match Schedule Confirmed',
        message: `Official match fixture vs ${match.team_b_name || match.team_b_id} on ${match.match_date} at ${match.match_time} (${match.venue}) is confirmed!`,
        reference_id: match.id,
        status: 'UNREAD'
      });
    }

    const selectedPlayerIdsB = Array.isArray(match.team_b_playing_xi) ? match.team_b_playing_xi : [];
    for (const pid of selectedPlayerIdsB) {
      notifs.push({
        id: `NOTIF-CONFIRM-${Date.now()}-PLB-${Math.random().toString(36).substring(2, 7)}`,
        type: 'MATCH_SCHEDULED',
        recipient_role: 'PLAYER',
        recipient_id: pid,
        team_id: match.team_b_id,
        team_name: match.team_b_name,
        title: '✅ Match Schedule Confirmed',
        message: `Official match fixture vs ${match.team_a_name || match.team_a_id} on ${match.match_date} at ${match.match_time} (${match.venue}) is confirmed!`,
        reference_id: match.id,
        status: 'UNREAD'
      });
    }

    if (match.assigned_scorer_id) {
      notifs.push({
        id: `NOTIF-CONFIRM-${Date.now()}-SCORER`,
        type: 'MATCH_SCHEDULED',
        recipient_role: 'SCORER',
        recipient_id: match.assigned_scorer_id,
        title: '📋 Match Schedule Confirmed - Ready For Scoring',
        message: `Admin has officially confirmed the fixture "${match.team_a_name || match.team_a_id}" vs "${match.team_b_name || match.team_b_id}" on ${match.match_date} at ${match.match_time} (${match.venue}). Match is now ready for scoring!`,
        reference_id: match.id,
        status: 'UNREAD'
      });
    }

    for (const n of notifs) {
      await db.models.Notification.create(n);
    }
  } catch (notifErr) {
    console.warn('Failed to dispatch schedule confirmation notification:', notifErr.message);
  }

  return match.toObject();
}


async function cancelMatch(matchId, reason, adminEmail) {
  await db.initDb();

  const match = await db.models.Match.findOne({ id: matchId });
  if (!match) throw new Error(`Match with ID '${matchId}' not found.`);

  if (match.status === 'COMPLETED') {
    throw new Error('Cannot cancel a completed match.');
  }

  match.status = 'CANCELLED';
  match.result_summary = reason ? `Cancelled: ${reason}` : 'Match cancelled by administrator';
  match.updated_at = new Date();
  await match.save();

  await addAuditLog({
    action: 'CANCEL_MATCH',
    initiated_by: adminEmail,
    target_user: matchId,
    result: `Match ${matchId} cancelled`,
    details: match.result_summary
  });

  return match.toObject();
}

/**
 * Admin direct match result / abandon entry (especially for past scheduled matches)
 */
async function submitMatchResult(matchId, payload = {}, adminEmail) {
  await db.initDb();

  const match = await db.models.Match.findOne({ id: matchId });
  if (!match) throw new Error(`Match with ID '${matchId}' not found.`);

  const outcome = String(payload.outcome || '').toUpperCase();
  if (!['WIN', 'TIE', 'ABANDONED', 'NO_RESULT'].includes(outcome)) {
    throw new Error('Valid outcome (WIN, TIE, ABANDONED, NO_RESULT) is required.');
  }

  if (outcome === 'ABANDONED') {
    const reason = String(payload.reason || '').trim();
    if (!reason) {
      throw new Error('Abandoned reason is required.');
    }
    match.status = 'ABANDONED';
    match.winner_id = 'ABANDONED';
    match.result_summary = `Abandoned: ${reason}`;
    match.status_comment = reason;
  } else if (outcome === 'NO_RESULT') {
    const reason = String(payload.reason || '').trim();
    match.status = 'ABANDONED';
    match.winner_id = 'NO_RESULT';
    match.result_summary = reason ? `No Result: ${reason}` : 'Match ended in No Result';
    if (reason) match.status_comment = reason;
  } else if (outcome === 'TIE') {
    const summary = String(payload.result_summary || '').trim();
    match.status = 'COMPLETED';
    match.winner_id = 'TIE';
    match.result_summary = summary || 'Match Tied';
  } else {
    const winnerId = String(payload.winner_id || '').trim();
    if (!winnerId || (winnerId !== match.team_a_id && winnerId !== match.team_b_id)) {
      throw new Error('Please select the winning team (Team A or Team B).');
    }
    const winnerName = winnerId === match.team_a_id
      ? (match.team_a_name || match.team_a_id)
      : (match.team_b_name || match.team_b_id);
    const summary = String(payload.result_summary || '').trim();
    match.status = 'COMPLETED';
    match.winner_id = winnerId;
    match.result_summary = summary || `${winnerName} won the match`;
  }

  match.updated_at = new Date();
  await match.save();

  await addAuditLog({
    action: 'ADMIN_SUBMIT_MATCH_RESULT',
    initiated_by: adminEmail,
    target_user: matchId,
    result: `Match ${matchId} marked ${match.status}`,
    details: match.result_summary
  });

  return match.toObject();
}

/**
 * Delete a match fixture
 */
async function deleteMatch(matchId, adminEmail) {
  await db.initDb();

  const match = await db.models.Match.findOne({ id: matchId });
  if (!match) throw new Error(`Match with ID '${matchId}' not found.`);

  if (match.status === 'LIVE' || match.status === 'INNINGS_BREAK') {
    throw new Error('Cannot delete an ongoing live match. Please abandon or complete it first.');
  }

  await db.models.Match.deleteOne({ id: matchId });
  await db.models.Innings.deleteMany({ match_id: matchId, total_runs: 0, overs: 0 });

  await addAuditLog({
    action: 'DELETE_MATCH',
    initiated_by: adminEmail,
    target_user: matchId,
    result: `Match ${matchId} permanently removed`,
    details: `Deleted by administrator ${adminEmail}`
  });

  return { success: true, message: `Match ${matchId} permanently deleted.` };
}

/**
 * Two-Person Admin Approval - Initiate
 */
let pendingAdminRequests = [];

async function initiateAddAdminRequest({ initiatorEmail, name, email, phone, username, ip_address }) {
  await db.initDb();
  const existing = await db.models.User.findOne({ email: email.toLowerCase() });
  if (existing && existing.role === 'ADMIN') {
    throw new Error('An administrator with this email already exists.');
  }

  const requestId = 'REQ-' + Date.now();
  const currentAdminOtp = otpService.generateOtpCode();
  const targetAdminOtp = otpService.generateOtpCode();

  const reqObj = {
    requestId,
    initiatorEmail,
    name,
    email: email.toLowerCase(),
    phone,
    username,
    ip_address,
    currentAdminOtpHash: otpService.hashOtp(currentAdminOtp),
    targetAdminOtpHash: otpService.hashOtp(targetAdminOtp),
    currentAdminVerified: false,
    targetAdminVerified: false,
    status: 'PENDING',
    expiresAt: Date.now() + 15 * 60 * 1000
  };

  pendingAdminRequests.push(reqObj);

  // Send OTP to Current Admin
  await sendOtpEmail({
    toEmail: initiatorEmail,
    userName: 'Current Administrator',
    otp: currentAdminOtp
  });

  return {
    requestId,
    message: `Verification OTP sent to current admin ${initiatorEmail}`,
    devOtp: currentAdminOtp
  };
}

async function verifyAddCurrentAdminOtp({ requestId, otp, currentAdminEmail }) {
  const reqObj = pendingAdminRequests.find(r => r.requestId === requestId);
  if (!reqObj) throw new Error('Request not found or expired.');

  if (!otpService.verifyOtpCode(otp, reqObj.currentAdminOtpHash)) {
    throw new Error('Invalid OTP for current admin.');
  }

  reqObj.currentAdminVerified = true;

  // Now send OTP to new candidate admin
  const targetOtp = otpService.generateOtpCode();
  reqObj.targetAdminOtpHash = otpService.hashOtp(targetOtp);

  await sendOtpEmail({
    toEmail: reqObj.email,
    userName: reqObj.name,
    otp: targetOtp
  });

  return {
    success: true,
    message: `Current admin verified. Verification OTP dispatched to candidate ${reqObj.email}`,
    ...(require('../config/env').isDevelopment ? { devOtp: targetOtp } : {})
  };
}

async function verifyAddTargetAdminOtp({ requestId, otp, newAdminEmail }) {
  const reqObj = pendingAdminRequests.find(r => r.requestId === requestId);
  if (!reqObj) throw new Error('Request not found or expired.');

  if (!reqObj.currentAdminVerified) {
    throw new Error('Current admin must verify first.');
  }

  if (!otpService.verifyOtpCode(otp, reqObj.targetAdminOtpHash)) {
    throw new Error('Invalid OTP for new admin.');
  }

  reqObj.targetAdminVerified = true;
  reqObj.status = 'COMPLETED';

  // Create new Admin in MongoDB
  const newAdmin = await db.models.User.findOneAndUpdate(
    { email: reqObj.email },
    {
      $set: {
        id: `ADM-${Date.now()}`,
        name: reqObj.name,
        email: reqObj.email,
        mobile: reqObj.phone,
        role: 'ADMIN',
        status: 'ACTIVE'
      }
    },
    { upsert: true, returnDocument: 'after' }
  ).lean();

  await addAuditLog({
    action: 'ADD_ADMIN_COMPLETED',
    initiated_by: reqObj.initiatorEmail,
    target_user: reqObj.email,
    result: `New Administrator ${reqObj.name} successfully activated`,
    details: 'Completed two-person approval process'
  });

  return {
    success: true,
    message: `Administrator ${reqObj.name} successfully onboarded!`,
    admin: newAdmin
  };
}

async function getMatches() {
  await db.initDb();
  const [matches, teams, registrations, officials, users, tournaments] = await Promise.all([
    db.models.Match.find({}).sort({ match_date: -1 }).lean(),
    db.models.Team.find({}).lean(),
    db.models.TeamRegistration.find({}).lean(),
    db.models.Official.find({}).lean(),
    db.models.User.find({ role: { $in: ['UMPIRE', 'SCORER'] } }).lean(),
    db.models.Tournament.find({}).lean()
  ]);

  const teamMap = {};
  (registrations || []).forEach(r => {
    const tObj = { id: r.id, team_id: r.id, name: r.team_name, short_name: (r.team_name || '').slice(0, 4).toUpperCase() };
    teamMap[r.id] = tObj;
    if (r.team_name) teamMap[r.team_name] = tObj;
  });
  (teams || []).forEach(t => {
    teamMap[t.id] = t;
    if (t.team_id) teamMap[t.team_id] = t;
    if (t.name) teamMap[t.name] = t;
    if (t.team_name) teamMap[t.team_name] = t;
  });

  const officialMap = {};
  (officials || []).forEach(o => { officialMap[o.id] = o; officialMap[o.email] = o; });
  (users || []).forEach(u => { officialMap[u.id] = u; officialMap[u.email] = u; });

  const tournamentMap = {};
  (tournaments || []).forEach(t => { tournamentMap[t.id] = t; });

  const allPlayerIds = new Set();
  matches.forEach(m => {
    (m.team_a_playing_xi || []).forEach(id => allPlayerIds.add(id));
    (m.team_b_playing_xi || []).forEach(id => allPlayerIds.add(id));
    (m.team_a_substitutes || []).forEach(id => allPlayerIds.add(id));
    (m.team_b_substitutes || []).forEach(id => allPlayerIds.add(id));
  });
  const players = allPlayerIds.size > 0
    ? await db.models.Player.find({ id: { $in: Array.from(allPlayerIds) } }).lean()
    : [];
  const playerMap = {};
  players.forEach(p => { playerMap[p.id] = p; });

  return matches.map(m => {
    let teamAName = m.team_a_name;
    if (!teamAName || teamAName.startsWith('TEAM-CFVD-') || teamAName.startsWith('TEAM-VRD-') || teamAName.startsWith('TM-')) {
      teamAName = teamMap[m.team_a_name]?.name || teamMap[m.team_a_name]?.team_name || teamMap[m.team_a_id]?.name || teamMap[m.team_a_id]?.team_name || m.team_a_name || m.team_a_id;
    }

    let teamBName = m.team_b_name;
    if (!teamBName || teamBName.startsWith('TEAM-CFVD-') || teamBName.startsWith('TEAM-VRD-') || teamBName.startsWith('TM-')) {
      teamBName = teamMap[m.team_b_name]?.name || teamMap[m.team_b_name]?.team_name || teamMap[m.team_b_id]?.name || teamMap[m.team_b_id]?.team_name || m.team_b_name || m.team_b_id;
    }

    const scorer = officialMap[m.assigned_scorer_id] || { name: m.assigned_scorer_id || 'Unassigned' };
    const tour = tournamentMap[m.tournament_id] || (tournaments || []).find(t => t.name && m.tournament_name && t.name.toLowerCase() === m.tournament_name.toLowerCase());
    let resolvedGroupName = m.group_name || null;
    if (!resolvedGroupName && tour) {
      const stageUpper = String(m.stage || 'LEAGUE').toUpperCase();
      const pool = stageUpper === 'SUPER_LEAGUE' ? (tour.super_league_groups || []) : (tour.groups || []);
      if (m.group_id || m.group_key) {
        const gMatch = pool.find(g => g.id === m.group_id || g.id === m.group_key || g.key === m.group_key);
        resolvedGroupName = gMatch?.name || String(m.group_id || m.group_key).replace(/_/g, ' ');
      } else if (stageUpper === 'LEAGUE' || stageUpper === 'SUPER_LEAGUE') {
        const gMatch = pool.find(g => {
          const ts = new Set((g.teams || []).map(String));
          return ts.has(String(m.team_a_id)) && ts.has(String(m.team_b_id));
        });
        if (gMatch) resolvedGroupName = gMatch.name;
      }
    }
    const u1 = m.umpire1_name || officialMap[m.umpire1_id]?.name || officialMap[m.umpire1_id]?.full_name || '';
    const u2 = m.umpire2_name || officialMap[m.umpire2_id]?.name || officialMap[m.umpire2_id]?.full_name || '';

    const enrichSquad = (xiIds = [], subsIds = [], lineupArr = []) => {
      const lineupByPid = {};
      (lineupArr || []).forEach(l => { if (l && l.playerId) lineupByPid[l.playerId] = l; });

      const xiList = (xiIds || []).map((pid, idx) => {
        const p = playerMap[pid] || {};
        const extra = lineupByPid[pid] || {};
        return {
          id: pid,
          name: p.name || extra.name || pid,
          role: p.role || extra.role || 'Player',
          jersey_number: p.jersey_number || extra.jerseyNumber || '',
          batting_order: extra.battingOrder || idx + 1,
          is_captain: !!extra.isCaptain,
          is_wicket_keeper: !!(extra.isKeeper || extra.isWicketKeeper || (p.role || '').toLowerCase().includes('keep'))
        };
      });

      const subsList = (subsIds || []).map(pid => {
        const p = playerMap[pid] || {};
        return {
          id: pid,
          name: p.name || pid,
          role: p.role || 'Substitute',
          jersey_number: p.jersey_number || ''
        };
      });

      return { playingXI: xiList, substitutes: subsList };
    };

    const squadA = enrichSquad(m.team_a_playing_xi, m.team_a_substitutes, m.team_a_lineup);
    const squadB = enrichSquad(m.team_b_playing_xi, m.team_b_substitutes, m.team_b_lineup);

    return {
      ...m,
      team_a_name: teamAName,
      team_a_short: (teamAName || '').slice(0, 4).toUpperCase(),
      team_b_name: teamBName,
      team_b_short: (teamBName || '').slice(0, 4).toUpperCase(),
      scorer_name: scorer.name || scorer.full_name || m.assigned_scorer_id || 'Unassigned',
      umpire1_name: u1,
      umpire2_name: u2,
      team_a_squad_details: squadA,
      team_b_squad_details: squadB,
      venue_maps_url: m.venue_maps_url || (m.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.venue)}` : ''),
      tournament_display_name: m.tournament_name || tour?.name || 'District Championship',
      group_name: resolvedGroupName
    };
  });
}

async function getTournaments() {
  await db.initDb();
  const all = await db.models.Tournament.find({}).sort({ start_date: -1 }).lean();
  const seenNames = new Set();
  return (all || []).filter(t => {
    const key = (t.name || '').trim().toLowerCase();
    if (!key) return true;
    if (seenNames.has(key)) return false;
    seenNames.add(key);
    return true;
  });
}

async function getTeams() {
  await db.initDb();
  const [teams, regs, coachUsers] = await Promise.all([
    db.models.Team.find({}).sort({ name: 1 }).lean(),
    db.models.TeamRegistration.find({}).sort({ created_at: -1 }).lean(),
    db.models.User
      ? db.models.User.find({ role: { $in: ['COACH', 'TEAM'] } }).select('email mobile phone').lean().catch(() => [])
      : Promise.resolve([])
  ]);

  const userPhoneByEmail = {};
  (coachUsers || []).forEach(u => {
    const em = String(u.email || '').trim().toLowerCase();
    const ph = u.mobile || u.phone || '';
    if (em && ph) userPhoneByEmail[em] = ph;
  });

  const list = [];
  const seenNames = new Set();

  (regs || []).forEach(r => {
    const name = r.team_name || r.name;
    if (name && !seenNames.has(name.toLowerCase())) {
      seenNames.add(name.toLowerCase());
      const em = String(r.coach_email || '').trim().toLowerCase();
      const cPhone = r.coach_phone || r.coach_mobile || r.phone || r.mobile || userPhoneByEmail[em] || '';
      list.push({
        id: r.id,
        team_id: r.id,
        name: name,
        team_name: name,
        taluk: r.taluk || r.city || 'Virudhunagar',
        coach_name: r.coach_name || 'Coach',
        coach_email: r.coach_email || '',
        coach_phone: cPhone,
        coachPhone: cPhone,
        phone: cPhone,
        status: r.status || 'ACTIVE',
        created_at: r.created_at || r.createdAt || null
      });
    }
  });

  (teams || []).forEach(t => {
    const name = t.name || t.team_name;
    if (name && !seenNames.has(name.toLowerCase())) {
      seenNames.add(name.toLowerCase());
      const em = String(t.coach_email || '').trim().toLowerCase();
      const cPhone = t.phone || t.coach_phone || t.coach_mobile || t.mobile || userPhoneByEmail[em] || '';
      list.push({
        ...t,
        coach_phone: cPhone,
        coachPhone: cPhone,
        phone: cPhone
      });
    }
  });

  return list;
}

async function saveTeam(teamData, adminEmail) {
  await db.initDb();
  const teamName = String(teamData.name || teamData.teamName || teamData.team_name || '').trim();
  if (!teamName) {
    throw new Error('Team name is required.');
  }

  const cleanCoachEmail = teamData.coachEmail
    ? String(teamData.coachEmail).trim().toLowerCase()
    : (teamData.coach_email ? String(teamData.coach_email).trim().toLowerCase() : '');
  const cleanCoachName = String(teamData.coachName || teamData.coach_name || '').trim();
  const cleanCoachPhone = String(teamData.coachPhone || teamData.coachMobile || teamData.coach_phone || teamData.phone || '').replace(/\D/g, '');
  const cleanCoachAadhaar = String(teamData.coachAadhaar || teamData.coach_aadhaar || '').replace(/\D/g, '');
  const city = teamData.city || teamData.taluk || 'Virudhunagar';
  const taluk = teamData.taluk || teamData.city || 'Virudhunagar';

  const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!teamData.id) {
    const existingReg = await db.models.TeamRegistration.findOne({
      team_name: new RegExp('^' + escapeRegex(teamName) + '$', 'i'),
      status: { $ne: 'REJECTED' }
    }).lean();
    if (existingReg) {
      throw new Error(`Team name "${teamName}" is already registered.`);
    }
    if (cleanCoachEmail) {
      const existingCoachReg = await db.models.TeamRegistration.findOne({
        coach_email: cleanCoachEmail,
        status: { $ne: 'REJECTED' }
      }).lean();
      if (existingCoachReg) {
        throw new Error(`Coach email "${cleanCoachEmail}" is already registered for team "${existingCoachReg.team_name}".`);
      }
    }
  }

  let passwordHash = null;
  const rawPassword = teamData.password ? String(teamData.password).trim() : '';
  if (rawPassword) {
    try {
      const bcrypt = require('bcryptjs');
      passwordHash = await bcrypt.hash(rawPassword, 10);
    } catch (_e) {}
  }

  // Validate squad players BEFORE creating TeamRegistration (must be registered & verified)
  const canonicalPlayers = [];
  if (Array.isArray(teamData.players) && teamData.players.length > 0) {
    const playerLookupService = require('./playerLookupService');
    const seenEmails = new Set();
    const seenIds = new Set();
    for (let idx = 0; idx < teamData.players.length; idx++) {
      const p = teamData.players[idx];
      const pEmail = String(p.email || '').trim().toLowerCase();
      if (!pEmail || !pEmail.includes('@')) {
        throw new Error(`Valid Email ID for Player #${idx + 1} is required.`);
      }
      if (cleanCoachEmail && pEmail === cleanCoachEmail) {
        throw new Error(`Coach email cannot be identical to Player #${idx + 1} email.`);
      }
      if (seenEmails.has(pEmail)) {
        throw new Error(`This player (${pEmail}) has already been added to your squad.`);
      }
      seenEmails.add(pEmail);

      const lookup = await playerLookupService.getVerifiedPlayerProfileByEmail(pEmail);
      if (!lookup.found || !lookup.verified) {
        throw new Error(`Player #${idx + 1} (${pEmail}): ${lookup.message}`);
      }
      const canon = lookup.player;
      if (canon.id && seenIds.has(canon.id)) {
        throw new Error(`Duplicate player ID (${canon.id}) in squad.`);
      }
      if (canon.id) seenIds.add(canon.id);

      canonicalPlayers.push({
        player_id: canon.id,
        jersey_number: p.jerseyNumber || idx + 1,
        name: canon.name || String(p.name || '').trim(),
        email: canon.email,
        phone: canon.phone || null,
        mobile: canon.phone || null,
        role: String(p.role || canon.role || 'Batter').trim(),
        status: 'APPROVED'
      });
    }
  }

  const regId = teamData.id || `TEAM-CFVD-${Math.floor(100000 + Math.random() * 900000)}`;
  const regPayload = {
    id: regId,
    team_name: teamName,
    coach_name: cleanCoachName || 'Team Coach',
    coach_email: cleanCoachEmail || '',
    coach_phone: cleanCoachPhone || null,
    coach_aadhaar: cleanCoachAadhaar || null,
    city,
    taluk,
    phone: cleanCoachPhone || '',
    status: 'ACTIVE',
    approved_by: adminEmail,
    approved_at: new Date(),
    players: canonicalPlayers,
    ...(passwordHash ? { password_hash: passwordHash } : {}),
    ...(rawPassword ? { plain_password: rawPassword } : {})
  };

  const teamReg = await db.models.TeamRegistration.findOneAndUpdate(
    { id: regId },
    { $set: regPayload },
    { upsert: true, returnDocument: 'after' }
  ).lean();

  if (cleanCoachEmail) {
    const existingCoach = await db.models.User.findOne({ email: cleanCoachEmail }).lean();
    if (!existingCoach) {
      await db.models.User.create({
        id: `COACH-${Date.now()}`,
        name: cleanCoachName || 'Team Coach',
        email: cleanCoachEmail,
        mobile: cleanCoachPhone || null,
        aadhaar: cleanCoachAadhaar || null,
        role: 'COACH',
        team_name: teamName,
        team_id: regId,
        status: 'ACTIVE',
        approval_status: 'APPROVED',
        ...(passwordHash ? { password_hash: passwordHash } : {})
      });
    } else {
      await db.models.User.updateOne(
        { email: cleanCoachEmail },
        {
          $set: {
            status: 'ACTIVE',
            approval_status: 'APPROVED',
            team_name: teamName,
            team_id: regId,
            ...(cleanCoachPhone ? { mobile: cleanCoachPhone } : {}),
            ...(cleanCoachAadhaar ? { aadhaar: cleanCoachAadhaar } : {}),
            ...(passwordHash ? { password_hash: passwordHash } : {})
          }
        }
      );
    }
  }

  await addAuditLog({
    action: 'SAVE_TEAM',
    initiated_by: adminEmail,
    target_user: teamName,
    result: `Team ${teamName} saved in teamregistrations (ACTIVE)`,
    details: `Admin created/updated team registration ${regId} with ACTIVE status`
  });

  return teamReg;
}

async function deleteOfficial(id, adminEmail) {
  await db.initDb();
  await db.models.Official.deleteOne({ id });
  await addAuditLog({
    action: 'DELETE_OFFICIAL',
    initiated_by: adminEmail,
    target_user: id,
    result: `Official ${id} deleted`,
    details: 'Official deleted from system'
  });
  return { success: true, message: 'Official deleted successfully' };
}

async function deleteVenue(id, adminEmail) {
  await db.initDb();
  const deleted = await venueModel.delete(id);
  await addAuditLog({
    action: 'DELETE_VENUE',
    initiated_by: adminEmail,
    target_user: id,
    result: `Venue ${id} deleted`,
    details: 'Venue deleted from system'
  });
  return { success: true, message: 'Venue deleted successfully', data: deleted };
}

// -------------------------------------------------------------
// Content & News Administration
// -------------------------------------------------------------
async function getContentList(filters = {}) {
  return contentModel.getAll(filters);
}

async function getContentStats() {
  return contentModel.getStats();
}

async function createContent(contentData, adminEmail) {
  const article = await contentModel.create({
    ...contentData,
    created_by: adminEmail || 'system-admin'
  });
  await addAuditLog({
    action: 'CREATE_CONTENT',
    initiated_by: adminEmail || 'system-admin',
    target_user: article.id,
    result: `Notice/Article "${article.title}" published`,
    details: { title: article.title, category: article.category }
  });
  return article;
}

async function updateContent(id, contentData, adminEmail) {
  const updated = await contentModel.update(id, contentData);
  if (!updated) throw new Error('Article not found.');
  await addAuditLog({
    action: 'UPDATE_CONTENT',
    initiated_by: adminEmail || 'system-admin',
    target_user: id,
    result: `Notice/Article "${id}" updated`,
    details: contentData
  });
  return updated;
}

async function deleteContent(id, adminEmail) {
  const success = await contentModel.delete(id);
  if (!success) throw new Error('Article not found.');
  await addAuditLog({
    action: 'DELETE_CONTENT',
    initiated_by: adminEmail || 'system-admin',
    target_user: id,
    result: `Notice/Article "${id}" deleted`,
    details: 'Deleted by administrator'
  });
  return { success: true, message: 'Article deleted successfully' };
}

/**
 * Dual-Admin Authorization (Super-Admin Approval Protocol)
 * Sensitive actions (creating a new administrator, promoting to admin, data reset)
 * require simultaneous OTPs from two authorized Super Admins.
 */
let dualAdminSessions = [];

async function requestDualAdminOtp({ initiatorEmail, action, targetData }) {
  await db.initDb();
  const env = require('../config/env');

  const activeAdmins = await db.models.User.find({
    role: { $in: ['ADMIN', 'SUPER_ADMIN'] },
    status: 'ACTIVE'
  }).select('email').lean();

  const superAdminPool = activeAdmins.map(a => a.email.toLowerCase()).filter(Boolean);
  if (env.ADMIN_INITIAL_EMAIL && !superAdminPool.includes(env.ADMIN_INITIAL_EMAIL.toLowerCase())) {
    superAdminPool.push(env.ADMIN_INITIAL_EMAIL.toLowerCase());
  }

  let admin1Email = initiatorEmail && superAdminPool.includes(initiatorEmail.toLowerCase())
    ? initiatorEmail.toLowerCase()
    : (superAdminPool[0] || env.ADMIN_INITIAL_EMAIL);
  let admin2Email = superAdminPool.find(e => e !== admin1Email) || admin1Email;

  if (!admin1Email) {
    throw new Error('No active administrator email configured for dual-admin verification.');
  }

  const authSessionId = 'DUAL-' + Date.now() + '-' + crypto.randomInt(1000, 10000);
  const admin1Otp = otpService.generateOtpCode();
  const admin2Otp = otpService.generateOtpCode();

  const session = {
    authSessionId,
    initiatorEmail: initiatorEmail || admin1Email,
    action: action || 'CREATE_ADMIN',
    targetData: targetData || {},
    admin1: {
      email: admin1Email,
      otpHash: otpService.hashOtp(admin1Otp)
    },
    admin2: {
      email: admin2Email,
      otpHash: otpService.hashOtp(admin2Otp)
    },
    expiresAt: Date.now() + 10 * 60 * 1000 // 10 minutes
  };

  dualAdminSessions.push(session);

  // Clean old expired sessions
  dualAdminSessions = dualAdminSessions.filter(s => s.expiresAt > Date.now());

  // Try sending emails
  try {
    await sendOtpEmail({
      toEmail: admin1Email,
      userName: 'Super Administrator',
      otp: admin1Otp
    });
  } catch (_e) { }

  try {
    await sendOtpEmail({
      toEmail: admin2Email,
      userName: 'Authorizing Super Admin',
      otp: admin2Otp
    });
  } catch (_e) { }

  return {
    success: true,
    authSessionId,
    validitySeconds: 600,
    admin1Email,
    admin2Email,
    ...(env.isDevelopment ? { demoOtps: { admin1: admin1Otp, admin2: admin2Otp } } : {}),
    message: `Dual-Admin security OTPs dispatched. Valid for 10 minutes.`
  };
}

async function verifyAndExecuteDualAdmin({ authSessionId, admin1Otp, admin2Otp, initiatorEmail }) {
  await db.initDb();

  const sessionIndex = dualAdminSessions.findIndex(s => s.authSessionId === authSessionId);
  if (sessionIndex === -1) {
    throw new Error('Dual-Admin authorization session not found or expired. Please request new OTPs.');
  }

  const session = dualAdminSessions[sessionIndex];
  if (Date.now() > session.expiresAt) {
    dualAdminSessions.splice(sessionIndex, 1);
    throw new Error('Dual-Admin authorization session has expired (10-minute limit exceeded). Please request fresh OTPs.');
  }

  const cleanOtp1 = String(admin1Otp || '').trim();
  const cleanOtp2 = String(admin2Otp || '').trim();

  const isMatch1 = otpService.verifyOtpCode(cleanOtp1, session.admin1.otpHash);
  if (!isMatch1) {
    throw new Error(`Invalid or incorrect OTP for Super Admin 1.`);
  }

  const isMatch2 = otpService.verifyOtpCode(cleanOtp2, session.admin2.otpHash);
  if (!isMatch2) {
    throw new Error(`Invalid or incorrect OTP for Super Admin 2.`);
  }

  // Dual OTPs successfully verified!
  const target = session.targetData || {};

  if (session.action === 'CREATE_ADMIN') {
    const cleanEmail = (target.email || '').trim().toLowerCase();
    const cleanName = (target.name || '').trim();
    if (!cleanEmail || !cleanName) {
      throw new Error('Administrator Name and Email are required.');
    }

    const crypto = require('crypto');
    const bcrypt = require('bcryptjs');
    const rawPass = target.password || crypto.randomBytes(12).toString('hex');
    const passwordHash = await bcrypt.hash(rawPass, 12);

    const adminId = `ADM-${Math.floor(1000 + Math.random() * 9000)}`;

    const newAdmin = await db.models.User.findOneAndUpdate(
      { email: cleanEmail },
      {
        $set: {
          id: adminId,
          name: cleanName,
          email: cleanEmail,
          mobile: target.mobile ? String(target.mobile).trim() : null,
          role: 'ADMIN',
          status: 'ACTIVE',
          ...(passwordHash && { password_hash: passwordHash }),
          updated_at: new Date()
        }
      },
      { upsert: true, returnDocument: 'after' }
    ).lean();

    await addAuditLog({
      action: 'DUAL_ADMIN_CREATE_ADMIN_SUCCESS',
      initiated_by: initiatorEmail || session.initiatorEmail,
      target_user: cleanEmail,
      result: `New Administrator ${cleanName} successfully created and activated.`,
      details: `Approved by Super Admins ${session.admin1.email} & ${session.admin2.email}`
    });

    dualAdminSessions.splice(sessionIndex, 1);

    return {
      success: true,
      message: `🎉 Administrator "${cleanName}" (${cleanEmail}) has been successfully authorized and activated with Dual-Admin Approval!`,
      admin: newAdmin
    };
  } else if (session.action === 'PROMOTE_ADMIN') {
    const userId = target.userId || target.id;
    const cleanEmail = (target.email || '').trim().toLowerCase();

    const query = userId ? { id: userId } : { email: cleanEmail };
    const promotedUser = await db.models.User.findOneAndUpdate(
      query,
      {
        $set: {
          role: 'ADMIN',
          status: 'ACTIVE',
          updated_at: new Date()
        }
      },
      { returnDocument: 'after' }
    ).lean();

    if (!promotedUser) {
      throw new Error('Target user to promote could not be found.');
    }

    await addAuditLog({
      action: 'DUAL_ADMIN_PROMOTE_ADMIN_SUCCESS',
      initiated_by: initiatorEmail || session.initiatorEmail,
      target_user: promotedUser.email,
      result: `User ${promotedUser.name} (${promotedUser.email}) promoted to Administrator.`,
      details: `Approved by Super Admins ${session.admin1.email} & ${session.admin2.email}`
    });

    dualAdminSessions.splice(sessionIndex, 1);

    return {
      success: true,
      message: `🎉 User "${promotedUser.name}" has been successfully promoted to Administrator with Dual-Admin Approval!`,
      user: promotedUser
    };
  }

  dualAdminSessions.splice(sessionIndex, 1);
  return { success: true, message: 'Dual-Admin action verified successfully.' };
}

module.exports = {
  getAdminOverview,
  getUsers,
  updateUserStatus,
  getAuditLogs,
  addAuditLog,
  getOfficials,
  saveOfficial,
  deleteOfficial,
  getVenues,
  saveVenue,
  deleteVenue,
  getMatches,
  getTeams,
  saveTeam,
  saveTournament,
  getTournaments,
  scheduleMatch,
  updateMatch,
  postponeMatch,
  rescheduleMatch,
  reviewUmpirePostponement,
  getPostponementRequests,
  confirmMatchSchedule,
  cancelMatch,
  submitMatchResult,
  deleteMatch,
  initiateAddAdminRequest,
  verifyAddCurrentAdminOtp,
  verifyAddTargetAdminOtp,
  requestDualAdminOtp,
  verifyAndExecuteDualAdmin,
  getAdmins: async () => getUsers('ADMIN'),
  getContentList,
  getContentStats,
  createContent,
  updateContent,
  deleteContent
};
