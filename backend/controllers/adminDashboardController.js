/**
 * controllers/adminDashboardController.js
 * Comprehensive Controller for Cricket Association Professional Admin Panel.
 * Handles authentication, statistics, user/player/team management, approvals,
 * matches, tournaments, live scoring, notifications, content, and settings.
 */

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const db = require('../config/db');
const adminService = require('../services/adminService');
const { validateScheduleDateTime } = require('../utils/dateTimeValidation');
const { sendListResponse } = require('../utils/responseHelper');

const { JWT_SECRET } = require('../config/env');

function buildIdFilter(id) {
  const conditions = [{ id }];
  if (mongoose.Types.ObjectId.isValid(id)) {
    conditions.push({ _id: id });
  }
  return conditions.length === 1 ? conditions[0] : { $or: conditions };
}

function normalizePlayerRoleEnum(rawRole, isWicketKeeper = false) {
  if (isWicketKeeper) return 'WICKET_KEEPER';
  const upper = String(rawRole || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (upper.includes('KEEPER') || upper === 'WK') return 'WICKET_KEEPER';
  if (upper.includes('ALL') && upper.includes('ROUND')) return 'ALL_ROUNDER';
  if (upper.includes('BOWL')) return 'BOWLER';
  if (upper.includes('BAT')) return 'BATTER';
  return 'BATTER';
}

function deriveBattingStyle(pd = {}) {
  if (pd.batting_style) return pd.batting_style;
  if (!pd.batter_hand) return undefined;
  return String(pd.batter_hand).toUpperCase() === 'LH' ? 'Left Hand Bat' : 'Right Hand Bat';
}

function deriveBowlingStyle(pd = {}) {
  if (pd.bowling_style) return pd.bowling_style;
  if (!pd.bowler_hand && !pd.bowler_type) return undefined;
  if (!pd.bowler_hand && String(pd.bowler_type || '').toUpperCase() === 'NONE') return 'None';
  const arm = String(pd.bowler_hand || 'RH').toUpperCase() === 'LH' ? 'Left Arm' : 'Right Arm';
  const typeMap = {
    MEDIUM: 'Medium',
    FAST: 'Fast',
    OFF_SPIN: 'Off Break',
    LEG_SPINNER: 'Leg Spin',
    ORTHODOX: 'Orthodox',
    CHINAMAN: 'Chinaman'
  };
  const bt = typeMap[String(pd.bowler_type || '').toUpperCase()] || String(pd.bowler_type || '').replace(/_/g, ' ').trim();
  return bt ? `${arm} ${bt}` : arm;
}

class AdminDashboardController {
  /**
   * POST /api/admin/login
   * Public standalone admin authentication endpoint.
   */
  async login(req, res) {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: 'Both Administrator Email and Password are required.'
        });
      }

      const cleanEmail = email.trim().toLowerCase();
      const cleanPass = password.trim();

      // Check users table in database
      const [users] = await db.query('SELECT * FROM users WHERE LOWER(email) = ?', [cleanEmail]);
      let adminUser = users && users.length > 0 ? users[0] : null;

      const env = require('../config/env');
      let isAuthenticated = false;

      if (env.isDevelopment && env.DEV_ADMIN_BYPASS && cleanEmail === env.DEV_ADMIN_EMAIL && env.DEV_ADMIN_OTP && cleanPass === env.DEV_ADMIN_OTP) {
        isAuthenticated = true;
        if (!adminUser) {
          adminUser = {
            id: 'ADM-DEV',
            name: 'Development Administrator',
            email: env.DEV_ADMIN_EMAIL,
            role: 'ADMIN',
            status: 'ACTIVE'
          };
        }
      } else if (adminUser && (adminUser.role === 'ADMIN' || adminUser.role === 'SUPER_ADMIN')) {
        if (adminUser.password_hash) {
          if (adminUser.password_hash.startsWith('$2')) {
            try {
              isAuthenticated = await bcrypt.compare(cleanPass, adminUser.password_hash);
            } catch (e) {
              isAuthenticated = false;
            }
          } else {
            isAuthenticated = adminUser.password_hash === cleanPass;
          }
        }
      }

      if (!isAuthenticated || !adminUser || (adminUser.role !== 'ADMIN' && adminUser.role !== 'SUPER_ADMIN')) {
        return res.status(401).json({
          success: false,
          message: 'Invalid administrative credentials or unauthorized account.'
        });
      }

      const token = jwt.sign(
        {
          id: adminUser.id,
          name: adminUser.name,
          email: adminUser.email,
          role: 'ADMIN',
          tv: adminUser.token_version || 0,
          association: 'Cricket Federation of Virudhunagar District'
        },
        JWT_SECRET,
        { expiresIn: '12h' }
      );

      // Record audit log
      try {
        await db.query(
          `INSERT INTO audit_logs (id, action, initiated_by, details, timestamp, ip_address)
           VALUES (?, ?, ?, ?, NOW(), ?)`,
          [
            'LOG-' + Date.now(),
            'ADMIN_LOGIN',
            adminUser.email,
            'Administrator logged into management console',
            req.ip || '127.0.0.1'
          ]
        );
      } catch (e) { }

      return res.status(200).json({
        success: true,
        message: 'Administrator authenticated successfully.',
        token,
        user: {
          id: adminUser.id,
          name: adminUser.name,
          email: adminUser.email,
          role: 'ADMIN',
          status: adminUser.status || 'ACTIVE'
        }
      });
    } catch (err) {
      console.error('Admin Login Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Internal server error during authentication.'
      });
    }
  }

  /**
   * POST /api/auth/super-admin/login
   * Dedicated Super Administrator authentication endpoint.
   */
  async superAdminLogin(req, res) {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: 'Both Super Administrator Email and Master Password are required.'
        });
      }

      const cleanEmail = email.trim().toLowerCase();
      const cleanPass = password.trim();

      const [users] = await db.query('SELECT * FROM users WHERE LOWER(email) = ?', [cleanEmail]);
      let adminUser = users && users.length > 0 ? users[0] : null;

      const env = require('../config/env');
      let isAuthenticated = false;

      if (env.isDevelopment && env.DEV_ADMIN_BYPASS && cleanEmail === env.DEV_ADMIN_EMAIL && env.DEV_ADMIN_OTP && cleanPass === env.DEV_ADMIN_OTP) {
        isAuthenticated = true;
        if (!adminUser) {
          adminUser = {
            id: 'ADM-DEV',
            name: 'Development Super Administrator',
            email: env.DEV_ADMIN_EMAIL,
            role: 'ADMIN',
            is_super_admin: true,
            admin_level: 'Permanent Super Administrator',
            status: 'ACTIVE'
          };
        }
      } else if (adminUser && (adminUser.role === 'ADMIN' || adminUser.role === 'SUPER_ADMIN')) {
        if (!adminUser.is_super_admin && adminUser.role !== 'SUPER_ADMIN') {
          return res.status(403).json({
            success: false,
            message: 'Access denied. This login portal is restricted to Super Administrators only.'
          });
        }
        if (adminUser.password_hash) {
          if (adminUser.password_hash.startsWith('$2')) {
            try {
              isAuthenticated = await bcrypt.compare(cleanPass, adminUser.password_hash);
            } catch (_e) {
              isAuthenticated = false;
            }
          } else {
            isAuthenticated = adminUser.password_hash === cleanPass;
          }
        }
      }

      if (!isAuthenticated || !adminUser) {
        return res.status(401).json({
          success: false,
          message: 'Invalid Super Administrator credentials or unauthorized account.'
        });
      }

      const token = jwt.sign(
        {
          id: adminUser.id,
          name: adminUser.name,
          email: adminUser.email,
          role: 'ADMIN',
          is_super_admin: true,
          tv: adminUser.token_version || 0,
          association: 'Cricket Federation of Virudhunagar District'
        },
        JWT_SECRET,
        { expiresIn: '12h' }
      );

      try {
        await db.query(
          `INSERT INTO audit_logs (id, action, initiated_by, details, timestamp, ip_address)
           VALUES (?, ?, ?, ?, NOW(), ?)`,
          [
            'LOG-' + Date.now(),
            'SUPER_ADMIN_LOGIN',
            adminUser.email,
            'Super Administrator logged into dedicated portal',
            req.ip || '127.0.0.1'
          ]
        );
      } catch (_e) {}

      return res.status(200).json({
        success: true,
        message: 'Super Administrator authenticated successfully.',
        token,
        user: {
          id: adminUser.id,
          name: adminUser.name,
          email: adminUser.email,
          role: 'ADMIN',
          is_super_admin: true,
          admin_level: adminUser.admin_level || 'Permanent Super Administrator',
          status: adminUser.status || 'ACTIVE'
        }
      });
    } catch (err) {
      console.error('Super Admin Login Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Internal server error during authentication.'
      });
    }
  }

  /**
   * GET /api/admin/me
   */
  async getMe(req, res) {
    try {
      const admin = req.adminUser || req.user;
      return res.status(200).json({
        success: true,
        user: admin
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/dashboard-stats
   * Returns real database statistics and dashboard feeds.
   */
  async getDashboardStats(req, res) {
    try {
      // 1. Users count
      const [users] = await db.query('SELECT * FROM users');
      const totalUsers = (users || []).length;

      // 2. Players count
      const [players] = await db.query('SELECT * FROM players');
      const [teamPlayers] = await db.query('SELECT * FROM team_players');
      const totalPlayers = (players || []).length + (teamPlayers || []).length;
      const approvedPlayers = await db.models.User.countDocuments({
        role: 'PLAYER',
        status: { $in: ['ACTIVE', 'APPROVED'] }
      });

      // 3. Teams count
      const [teams] = await db.query('SELECT * FROM teams');
      const totalTeams = (teams || []).length;

      // 4. Tournaments count
      const [tournaments] = await db.query('SELECT * FROM tournaments');
      const activeTournaments = (tournaments || []).filter(t => (t.status || '').toUpperCase() === 'ACTIVE').length || tournaments.length;

      // 5. Matches count
      const [matches] = await db.query('SELECT * FROM matches');
      const upcomingMatches = (matches || []).filter(m => (m.status || '').toUpperCase() === 'SCHEDULED').length;
      const liveMatches = (matches || []).filter(m => (m.status || '').toUpperCase() === 'LIVE').length;

      // 6. Pending Approvals count (Scorers + Teams + Umpires + Players)
      const pendingList = [];

      try {
        const pScorers = await db.models.User.find({ role: 'SCORER', status: 'PENDING' }).sort({ created_at: -1 }).lean();
        (pScorers || []).forEach(s => {
          pendingList.push({
            id: s.id,
            name: s.name,
            type: 'Official Scorer',
            email: s.email,
            association: s.scorer_details?.taluk ? `${s.scorer_details.taluk} Scorer` : 'District Certified Scorer',
            date: s.created_at,
            status: 'PENDING'
          });
        });
      } catch (e) { }

      try {
        const teamRegistrationModel = require('../models/teamRegistrationModel');
        const pTeams = await teamRegistrationModel.getAll('PENDING');
        (pTeams || []).forEach(t => {
          pendingList.push({
            id: t.id,
            name: t.team_name,
            type: 'Team / Club',
            email: t.coach_email || 'N/A',
            association: `${t.taluk || t.city || 'District'} Club (${(t.players || []).length} Players)`,
            date: t.created_at,
            status: 'PENDING'
          });
        });
      } catch (e) { }

      try {
        const pUmpires = await db.models.User.find({ role: 'UMPIRE', status: 'PENDING' }).sort({ created_at: -1 }).lean();
        (pUmpires || []).forEach(u => {
          pendingList.push({
            id: u.id,
            name: u.name,
            type: 'Official Umpire',
            email: u.email,
            association: `${u.umpire_details?.district || 'District'} Umpire Panel`,
            date: u.created_at,
            status: 'PENDING'
          });
        });
      } catch (e) { }

      try {
        const pPlayers = await db.models.User.find({ role: 'PLAYER', status: 'PENDING' }).sort({ created_at: -1 }).lean();
        (pPlayers || []).forEach(p => {
          pendingList.push({
            id: p.id,
            name: p.name,
            type: 'Player',
            email: p.email,
            association: `Player (${p.player_details?.taluk || 'Virudhunagar'})`,
            date: p.created_at,
            status: 'PENDING'
          });
        });
      } catch (e) { }

      const pendingApprovals = pendingList.length;

      // Section A: Recent Registrations
      const recentUsers = (users || []).slice(0, 6).map(u => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        status: u.status,
        date: u.created_at || new Date().toISOString()
      }));

      // Section C: Upcoming and Live Matches
      const teamMap = {};
      (teams || []).forEach(t => { teamMap[t.id] = t.name || t.team_name || t.short_name; });
      const upcomingList = (matches || []).map(m => ({
        id: m.id,
        tournament: m.tournament_id === 'TOUR-2026' ? 'VPL 2026' : (m.tournament_id || 'District League'),
        teamA: teamMap[m.team_a_id] || m.team_a_id || 'Team A',
        teamB: teamMap[m.team_b_id] || m.team_b_id || 'Team B',
        venue: m.venue_name || m.venue || 'District Ground',
        date: m.match_date || m.scheduled_date || 'TBD',
        time: m.match_time || m.scheduled_time || '10:00 AM',
        status: m.status,
        schedule_confirmation_status: m.schedule_confirmation_status || 'PENDING',
        team_a_allocation_status: m.team_a_allocation_status || 'PENDING',
        team_b_allocation_status: m.team_b_allocation_status || 'PENDING',
        result: m.result_text || (m.status === 'LIVE' ? 'In Progress' : 'Scheduled')
      }));

      // Section D: Recent Activities from audit logs
      const [logs] = await db.query('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 6');
      const recentActivities = (logs || []).map(l => ({
        id: l.id,
        action: l.action,
        user: l.initiated_by,
        details: l.details,
        time: l.timestamp
      }));

      return res.status(200).json({
        success: true,
        stats: {
          totalUsers,
          totalPlayers,
          approvedPlayers,
          totalTeams,
          activeTournaments,
          upcomingMatches,
          liveMatches,
          pendingApprovals
        },
        recentRegistrations: recentUsers,
        pendingApprovals: pendingList,
        upcomingMatches: upcomingList,
        recentActivities
      });
    } catch (err) {
      console.error('Dashboard Stats Error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/users
   */
  async getUsers(req, res) {
    try {
      const { search, role, status } = req.query;
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
      const skip = (page - 1) * limit;

      const filter = {};
      if (search) {
        const safeRegex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [{ name: safeRegex }, { email: safeRegex }, { mobile: safeRegex }];
      }
      if (role && role !== 'ALL') {
        filter.role = role.toUpperCase();
      }
      if (status && status !== 'ALL') {
        filter.status = status.toUpperCase();
      }

      const [total, users] = await Promise.all([
        db.models.User.countDocuments(filter),
        db.models.User.find(filter)
          .select('id name email mobile aadhaar role status is_super_admin admin_level created_at updated_at')
          .sort({ created_at: -1 })
          .skip(skip)
          .limit(limit)
          .lean()
      ]);

      return sendListResponse(res, users, {
        data: users,
        users,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * PATCH /api/admin/users/:id/status
   */
  async updateUserStatus(req, res) {
    try {
      const { id } = req.params;
      const { status } = req.body;
      if (!status) return res.status(400).json({ success: false, message: 'Status is required.' });

      await db.query('UPDATE users SET status = ?, updated_at = NOW() WHERE id = ?', [status.toUpperCase(), id]);
      return res.status(200).json({ success: true, message: `User status updated to ${status}.` });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * PUT /api/admin/users/:id
   */
  async updateUser(req, res) {
    try {
      const { id } = req.params;
      await db.initDb();
      const {
        name,
        email,
        username,
        password,
        photo,
        mobile,
        aadhaar,
        role,
        status,
        player_details,
        scorer_details,
        umpire_details
      } = req.body || {};

      if (password !== undefined && String(password).trim().length > 0 && String(password).trim().length < 6) {
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
      }

      const cleanEmail = email ? String(email).trim().toLowerCase() : undefined;
      const cleanMobile = mobile !== undefined ? String(mobile).replace(/\D/g, '') : undefined;
      const cleanAadhaar = aadhaar !== undefined ? String(aadhaar).replace(/\D/g, '') : undefined;

      const cleanPlainPassword = (password !== undefined && String(password).trim().length >= 6) ? String(password).trim() : null;
      const passwordHashUpdate = cleanPlainPassword;

      const userFilter = buildIdFilter(id);
      const existingUser = await db.models.User.findOne(userFilter).lean();
      if (!existingUser) {
        return res.status(404).json({ success: false, message: 'User not found.' });
      }

      const updateFields = {
        ...(name !== undefined && { name: String(name).trim() }),
        ...(cleanEmail !== undefined && { email: cleanEmail }),
        ...(username !== undefined && { username: String(username).trim() }),
        ...(cleanPlainPassword && { password_hash: passwordHashUpdate, plain_password: cleanPlainPassword }),
        ...(photo !== undefined && { photo: photo || null, image_path: photo || null }),
        ...(cleanMobile !== undefined && { mobile: cleanMobile }),
        ...(cleanAadhaar !== undefined && { aadhaar: cleanAadhaar }),
        ...(role !== undefined && { role: String(role).toUpperCase() }),
        ...(status !== undefined && { status: String(status).toUpperCase() }),
        updated_at: new Date()
      };

      const hasExistingPlayerDetails =
        existingUser.player_details &&
        typeof existingUser.player_details === 'object' &&
        !Array.isArray(existingUser.player_details);

      const enrichedPlayerDetails = player_details && typeof player_details === 'object'
        ? { ...player_details }
        : null;

      if (enrichedPlayerDetails) {
        const derivedBat = deriveBattingStyle(enrichedPlayerDetails);
        const derivedBowl = deriveBowlingStyle(enrichedPlayerDetails);
        if (derivedBat && !enrichedPlayerDetails.batting_style) enrichedPlayerDetails.batting_style = derivedBat;
        if (derivedBowl && !enrichedPlayerDetails.bowling_style) enrichedPlayerDetails.bowling_style = derivedBowl;
        if (cleanMobile !== undefined) {
          enrichedPlayerDetails.phone = cleanMobile;
          enrichedPlayerDetails.mobile = cleanMobile;
        }
        if (cleanAadhaar !== undefined) {
          enrichedPlayerDetails.aadhaar = cleanAadhaar;
          enrichedPlayerDetails.aadhaar_number = cleanAadhaar;
        }
      }

      if (!hasExistingPlayerDetails && (enrichedPlayerDetails || photo !== undefined)) {
        updateFields.player_details = {
          ...(enrichedPlayerDetails || {}),
          ...(photo !== undefined ? { photo: photo || null, image_path: photo || null } : {})
        };
      } else {
        if (photo !== undefined) {
          updateFields['player_details.photo'] = photo || null;
          updateFields['player_details.image_path'] = photo || null;
        }
        if (enrichedPlayerDetails) {
          for (const [k, v] of Object.entries(enrichedPlayerDetails)) {
            if (v !== undefined) {
              updateFields[`player_details.${k}`] = v;
            }
          }
        }
      }

      if (scorer_details && typeof scorer_details === 'object') {
        const hasExistingScorerDetails =
          existingUser.scorer_details && typeof existingUser.scorer_details === 'object';
        if (!hasExistingScorerDetails) {
          updateFields.scorer_details = { ...scorer_details };
        } else {
          for (const [k, v] of Object.entries(scorer_details)) {
            if (v !== undefined) updateFields[`scorer_details.${k}`] = v;
          }
        }
      }

      if (umpire_details && typeof umpire_details === 'object') {
        const hasExistingUmpireDetails =
          existingUser.umpire_details && typeof existingUser.umpire_details === 'object';
        if (!hasExistingUmpireDetails) {
          updateFields.umpire_details = { ...umpire_details };
        } else {
          for (const [k, v] of Object.entries(umpire_details)) {
            if (v !== undefined) updateFields[`umpire_details.${k}`] = v;
          }
        }
      }

      const updated = await db.models.User.findOneAndUpdate(
        { _id: existingUser._id },
        { $set: updateFields },
        { returnDocument: 'after' }
      ).lean();

      if (!updated) {
        return res.status(404).json({ success: false, message: 'User not found.' });
      }

      if (String(updated.role || '').toUpperCase() === 'PLAYER') {
        const playerMatchOr = [
          { id: updated.id },
          ...(cleanEmail ? [{ email: cleanEmail }] : []),
          ...(existingUser.email && existingUser.email !== cleanEmail ? [{ email: existingUser.email }] : [])
        ];
        const mergedPd = updated.player_details || enrichedPlayerDetails || {};
        const syncedBatting = deriveBattingStyle(mergedPd);
        const syncedBowling = deriveBowlingStyle(mergedPd);
        const syncedRoleEnum = mergedPd.role || mergedPd.playing_role
          ? normalizePlayerRoleEnum(mergedPd.role || mergedPd.playing_role, Boolean(mergedPd.is_wicket_keeper))
          : undefined;

        await Promise.all([
          db.models.Player.updateMany(
            { $or: playerMatchOr },
            {
              $set: {
                ...(name !== undefined && { name: String(name).trim() }),
                ...(cleanEmail !== undefined && { email: cleanEmail }),
                ...(cleanMobile !== undefined && { phone: cleanMobile, mobile: cleanMobile }),
                ...(cleanAadhaar !== undefined && { aadhaar: cleanAadhaar }),
                ...(photo !== undefined && { photo: photo || null, image_path: photo || null }),
                ...(status !== undefined && { status: String(status).toUpperCase() }),
                ...(syncedRoleEnum && { role: syncedRoleEnum }),
                ...(mergedPd.is_wicket_keeper !== undefined && { is_wicket_keeper: Boolean(mergedPd.is_wicket_keeper) }),
                ...(syncedBatting && { batting_style: syncedBatting }),
                ...(syncedBowling && { bowling_style: syncedBowling }),
                updated_at: new Date()
              }
            }
          ).catch(() => {}),
          db.models.TeamPlayer.updateMany(
            {
              $or: [
                { player_id: updated.id },
                ...(cleanEmail ? [{ player_email: cleanEmail }] : []),
                ...(existingUser.email && existingUser.email !== cleanEmail ? [{ player_email: existingUser.email }] : [])
              ]
            },
            {
              $set: {
                ...(name !== undefined && { player_name: String(name).trim() }),
                ...(cleanEmail !== undefined && { player_email: cleanEmail }),
                ...(photo !== undefined && { photo: photo || null, image_path: photo || null }),
                ...(syncedRoleEnum && { player_role: syncedRoleEnum }),
                updated_at: new Date()
              }
            }
          ).catch(() => {})
        ]);
      }

      return res.status(200).json({ success: true, message: 'User updated successfully.', user: updated });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * DELETE /api/admin/users/:id
   */
  async deleteUser(req, res) {
    try {
      const { id } = req.params;
      await db.initDb();
      const existing = await db.models.User.findOne({ id }).lean();
      if (!existing) {
        return res.status(404).json({ success: false, message: 'User not found.' });
      }
      if (existing.is_super_admin || existing.role === 'SUPER_ADMIN' || String(id).startsWith('ADM-')) {
        return res.status(403).json({ success: false, message: 'Cannot delete primary administrator accounts.' });
      }
      await db.models.User.deleteOne({ id });
      const emailFilter = existing.email ? [{ email: existing.email }] : [];
      await Promise.all([
        db.models.Player.deleteMany({ $or: [{ id }, ...emailFilter] }).catch(() => {}),
        db.models.Scorer.deleteMany({ $or: [{ id }, ...emailFilter] }).catch(() => {})
      ]);
      return res.status(200).json({ success: true, message: 'User permanently deleted. They must register again to access the portal.' });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/players
   */
  async getPlayers(req, res) {
    try {
      const { search, team, role, status } = req.query;
      const [players] = await db.query('SELECT * FROM players ORDER BY name ASC');
      const [teamPlayers] = await db.query('SELECT * FROM team_players ORDER BY player_name ASC');
      const [teams] = await db.query('SELECT id, name, team_name FROM teams');

      const teamMap = {};
      (teams || []).forEach(t => { teamMap[t.id] = t.name || t.team_name; });

      // Combine direct players and team squad players
      const allPlayers = [];
      (players || []).forEach(p => {
        allPlayers.push({
          id: p.id,
          associationPlayerId: p.associationPlayerId || null,
          name: p.name,
          teamId: p.team_id,
          teamName: teamMap[p.team_id] || 'District Pool',
          district: 'Virudhunagar',
          role: p.role || 'BATTER',
          jersey: p.jersey_number || '-',
          battingStyle: p.batting_style || 'RIGHT_HAND',
          bowlingStyle: p.bowling_style || 'NONE',
          photo: p.photo || p.image_path || null,
          image: p.photo || p.image_path || null,
          image_path: p.image_path || p.photo || null,
          status: p.status || 'ACTIVE'
        });
      });

      (teamPlayers || []).forEach(tp => {
        allPlayers.push({
          id: tp.id,
          name: tp.player_name,
          email: tp.player_email,
          teamId: tp.team_id,
          teamName: teamMap[tp.team_id] || 'Registered Club',
          district: 'Virudhunagar',
          role: tp.player_role || 'ALL_ROUNDER',
          jersey: '-',
          battingStyle: 'RIGHT_HAND',
          bowlingStyle: 'RIGHT_ARM_MEDIUM',
          photo: tp.photo || tp.image_path || null,
          image: tp.photo || tp.image_path || null,
          image_path: tp.image_path || tp.photo || null,
          status: 'ACTIVE'
        });
      });

      let filtered = allPlayers;
      if (search) {
        const q = search.toLowerCase();
        filtered = filtered.filter(p =>
          p.name.toLowerCase().includes(q) ||
          p.teamName.toLowerCase().includes(q) ||
          (p.associationPlayerId && p.associationPlayerId.toLowerCase().includes(q))
        );
      }

      if (team && team !== 'ALL') {
        filtered = filtered.filter(p => p.teamId === team || p.teamName.toLowerCase().includes(team.toLowerCase()));
      }

      if (role && role !== 'ALL') {
        filtered = filtered.filter(p => (p.role || '').toUpperCase() === role.toUpperCase());
      }

      if (status && status !== 'ALL') {
        filtered = filtered.filter(p => (p.status || '').toUpperCase() === status.toUpperCase());
      }

      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
      const skip = (page - 1) * limit;
      const paginated = filtered.slice(skip, skip + limit);

      return sendListResponse(res, paginated, {
        data: paginated,
        players: paginated,
        total: filtered.length,
        page,
        limit,
        totalPages: Math.ceil(filtered.length / limit)
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/admin/players
   */
  async createPlayer(req, res) {
    try {
      await db.initDb();
      const { name, teamId, role, jerseyNumber, battingStyle, bowlingStyle } = req.body;
      if (!name) return res.status(400).json({ success: false, message: 'Player name is required.' });

      const newId = 'P-' + Date.now();
      const player = await db.models.Player.create({
        id: newId,
        team_id: teamId || 'POOL',
        name: String(name).trim(),
        jersey_number: jerseyNumber ? Number(jerseyNumber) : 0,
        role: normalizePlayerRoleEnum(role),
        batting_style: battingStyle || 'Right Hand Bat',
        bowling_style: bowlingStyle || 'None',
        status: 'ACTIVE',
        created_at: new Date(),
        updated_at: new Date()
      });

      return res.status(201).json({ success: true, message: 'Player added successfully.', player });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * PUT /api/admin/players/:id
   */
  async updatePlayer(req, res) {
    try {
      const { id } = req.params;
      if (req.body.associationPlayerId !== undefined || req.body.association_player_id !== undefined) {
        return res.status(403).json({ success: false, message: 'Association Player ID is permanent and cannot be modified.' });
      }
      await db.initDb();
      const { name, teamId, role, jerseyNumber, battingStyle, bowlingStyle, status } = req.body;
      const filter = buildIdFilter(id);

      const playerUpdate = {
        ...(name !== undefined && { name: String(name).trim() }),
        ...(teamId !== undefined && { team_id: teamId }),
        ...(role !== undefined && { role: normalizePlayerRoleEnum(role) }),
        ...(jerseyNumber !== undefined && { jersey_number: jerseyNumber ? Number(jerseyNumber) : 0 }),
        ...(battingStyle !== undefined && { batting_style: battingStyle }),
        ...(bowlingStyle !== undefined && { bowling_style: bowlingStyle }),
        ...(status !== undefined && { status: String(status).toUpperCase() }),
        updated_at: new Date()
      };

      const updatedPlayer = await db.models.Player.findOneAndUpdate(
        filter,
        { $set: playerUpdate },
        { returnDocument: 'after' }
      ).lean();

      if (updatedPlayer) {
        const userMatch = [{ id: updatedPlayer.id }, ...(updatedPlayer.email ? [{ email: updatedPlayer.email }] : [])];
        await db.models.User.updateMany(
          { $or: userMatch },
          {
            $set: {
              ...(name !== undefined && { name: String(name).trim() }),
              ...(status !== undefined && { status: String(status).toUpperCase() }),
              ...(teamId !== undefined && { 'player_details.team_id': teamId }),
              ...(role !== undefined && { 'player_details.role': role, 'player_details.playing_role': role }),
              ...(battingStyle !== undefined && { 'player_details.batting_style': battingStyle }),
              ...(bowlingStyle !== undefined && { 'player_details.bowling_style': bowlingStyle }),
              updated_at: new Date()
            }
          }
        ).catch(() => {});
        return res.status(200).json({ success: true, message: 'Player updated successfully.', player: updatedPlayer });
      }

      const teamPlayerUpdate = {
        ...(name !== undefined && { player_name: String(name).trim() }),
        ...(teamId !== undefined && { team_id: teamId }),
        ...(role !== undefined && { player_role: normalizePlayerRoleEnum(role) }),
        updated_at: new Date()
      };

      const updatedTeamPlayer = await db.models.TeamPlayer.findOneAndUpdate(
        filter,
        { $set: teamPlayerUpdate },
        { returnDocument: 'after' }
      ).lean();

      if (updatedTeamPlayer) {
        return res.status(200).json({ success: true, message: 'Player updated successfully.', player: updatedTeamPlayer });
      }

      return res.status(404).json({ success: false, message: 'Player not found.' });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/teams
   */
  async getTeams(req, res) {
    try {
      const { search, status } = req.query;
      const [teams, playerCountsResult, teamPlayerCountsResult] = await Promise.all([
        db.models.Team.find({}).select('id team_id name team_name short_name city taluk coach_name coach_email phone coach_phone coach_mobile mobile logo photo image_path status stats created_at createdAt').sort({ created_at: 1, name: 1 }).lean(),
        db.models.Player.aggregate([{ $group: { _id: '$team_id', count: { $sum: 1 } } }]),
        db.models.TeamPlayer.aggregate([{ $group: { _id: '$team_id', count: { $sum: 1 } } }])
      ]);

      const playerCounts = {};
      (teamPlayerCountsResult || []).forEach(r => { if (r._id) playerCounts[r._id] = (playerCounts[r._id] || 0) + r.count; });
      (playerCountsResult || []).forEach(r => { if (r._id) playerCounts[r._id] = (playerCounts[r._id] || 0) + r.count; });

      let list = (teams || []).map(t => {
        const cPhone = t.phone || t.coach_phone || t.coach_mobile || t.mobile || '';
        return {
          id: t.id,
          teamId: t.team_id || t.id,
          name: t.name || t.team_name,
          shortName: t.short_name || 'CC',
          city: t.city || 'Virudhunagar',
          coachName: t.coach_name || 'Staff Coach',
          coachEmail: t.coach_email || 'contact@cfvd.org',
          coachPhone: cPhone,
          phone: cPhone,
          logo: t.logo || t.photo || t.image_path || null,
          photo: t.photo || t.logo || t.image_path || null,
          image_path: t.image_path || t.photo || t.logo || null,
          status: (t.status || 'ACTIVE').toUpperCase(),
          created_at: t.created_at || t.createdAt || null,
          playerCount: playerCounts[t.id] || (playerCounts[t.team_id] || 15)
        };
      });

      if (search) {
        const q = search.toLowerCase();
        list = list.filter(t => t.name.toLowerCase().includes(q) || t.city.toLowerCase().includes(q));
      }

      if (status && status !== 'ALL') {
        list = list.filter(t => t.status === status.toUpperCase());
      }

      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
      const skip = (page - 1) * limit;
      const paginated = list.slice(skip, skip + limit);

      return sendListResponse(res, paginated, {
        data: paginated,
        teams: paginated,
        total: list.length,
        page,
        limit,
        totalPages: Math.ceil(list.length / limit)
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/teams/:id
   */
  async getTeamById(req, res) {
    try {
      const { id } = req.params;
      const [teams] = await db.query('SELECT * FROM teams WHERE id = ? OR team_id = ?', [id, id]);
      if (!teams || teams.length === 0) {
        return res.status(404).json({ success: false, message: 'Team not found.' });
      }

      const team = teams[0];
      const [tPlayers] = await db.query('SELECT * FROM team_players WHERE team_id = ?', [team.id]);
      const [dPlayers] = await db.query('SELECT * FROM players WHERE team_id = ?', [team.id]);

      const squadEmails = (tPlayers || [])
        .map(p => String(p.player_email || '').trim().toLowerCase())
        .filter(Boolean);
      const idByEmail = {};
      if (squadEmails.length > 0 && db.models) {
        try {
          const [uRows, pRows] = await Promise.all([
            db.models.User ? db.models.User.find({ email: { $in: squadEmails } }, 'id email').lean() : [],
            db.models.Player ? db.models.Player.find({ email: { $in: squadEmails } }, 'id email').lean() : []
          ]);
          (uRows || []).forEach(u => { if (u.email && u.id) idByEmail[u.email.toLowerCase()] = u.id; });
          (pRows || []).forEach(pl => { if (pl.email && pl.id) idByEmail[pl.email.toLowerCase()] = pl.id; });
        } catch (_e) {}
      }

      const squad = [...(tPlayers || []).map(p => {
        const em = String(p.player_email || '').trim().toLowerCase();
        const resolvedId = idByEmail[em] || p.id;
        return {
          id: resolvedId,
          playerId: resolvedId,
          name: p.player_name,
          email: p.player_email,
          role: p.player_role
        };
      }), ...(dPlayers || []).map(p => ({
        id: p.id,
        playerId: p.id,
        name: p.name,
        email: p.email || 'N/A',
        role: p.role,
        jersey: p.jersey_number
      }))];

      return res.status(200).json({
        success: true,
        team: {
          id: team.id,
          teamId: team.team_id || team.id,
          name: team.name || team.team_name,
          shortName: team.short_name,
          city: team.city,
          coachName: team.coach_name,
          coachEmail: team.coach_email,
          status: team.status,
          logo: team.logo || team.photo || team.image_path || null,
          photo: team.photo || team.logo || team.image_path || null,
          image_path: team.image_path || team.photo || team.logo || null,
          squad
        }
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * PATCH /api/admin/teams/:id/status
   */
  async updateTeamStatus(req, res) {
    try {
      const { id } = req.params;
      const { status } = req.body;
      await db.query('UPDATE teams SET status = ?, updated_at = NOW() WHERE id = ? OR team_id = ?', [status.toUpperCase(), id, id]);
      return res.status(200).json({ success: true, message: `Team status updated to ${status}.` });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/tournaments
   */
  async getTournaments(req, res) {
    try {
      const [rows] = await db.query('SELECT * FROM tournaments ORDER BY start_date DESC');
      return sendListResponse(res, rows || [], { tournaments: rows || [], data: rows || [] });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/admin/tournaments
   */
  async createTournament(req, res) {
    try {
      const { name, shortName, season, format, overs, startDate, endDate } = req.body;
      if (!name) return res.status(400).json({ success: false, message: 'Tournament name is required.' });

      const newId = 'TOUR-' + Date.now();
      await db.query(
        `INSERT INTO tournaments (id, name, short_name, season, format, overs, start_date, end_date, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', NOW(), NOW())`,
        [newId, name, shortName || '', season || '2026', format || 'T20', overs || 20, startDate || null, endDate || null]
      );

      return res.status(201).json({ success: true, message: 'Tournament created successfully.' });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * PUT /api/admin/tournaments/:id
   */
  async updateTournament(req, res) {
    try {
      const { id } = req.params;
      const { name, shortName, season, format, overs, startDate, endDate, status } = req.body;
      await db.query(
        `UPDATE tournaments SET name = ?, short_name = ?, season = ?, format = ?, overs = ?, start_date = ?, end_date = ?, status = ?, updated_at = NOW()
         WHERE id = ?`,
        [name, shortName, season, format, overs, startDate, endDate, status || 'ACTIVE', id]
      );
      return res.status(200).json({ success: true, message: 'Tournament updated successfully.' });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/matches
   */
  async getMatches(req, res) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
      const skip = (page - 1) * limit;

      const filter = {};
      if (req.query.status && req.query.status !== 'ALL') {
        filter.status = req.query.status.toUpperCase();
      }
      if (req.query.tournament_id) {
        filter.tournament_id = req.query.tournament_id;
      }

      const [total, matches, teams] = await Promise.all([
        db.models.Match.countDocuments(filter),
        db.models.Match.find(filter)
          .sort({ match_date: -1, match_time: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        db.models.Team.find({}).select('id name team_name short_name').lean()
      ]);

      const teamMap = {};
      (teams || []).forEach(t => { teamMap[t.id] = t.name || t.team_name; });

      const formatted = (matches || []).map(m => {
        const teamAName = teamMap[m.team_a_id] || m.team_a_name || m.team_a_id || 'Team A';
        const teamBName = teamMap[m.team_b_id] || m.team_b_name || m.team_b_id || 'Team B';
        const venue = m.venue || m.venue_name || 'Kamarajar District Stadium';
        const matchDate = m.match_date || m.scheduled_date || '2026-10-08';
        const matchTime = m.match_time || m.scheduled_time || '02:30 PM';
        const tournamentName = m.tournament_name || (m.tournament_id === 'TOUR-2026' ? 'VPL 2026' : 'Virudhunagar Premier League 2026');
        const overs = m.overs_per_side || m.overs || 20;

        return {
          id: m.id,
          tournamentId: m.tournament_id,
          tournament_id: m.tournament_id,
          tournamentName,
          tournament_name: tournamentName,
          teamAId: m.team_a_id,
          team_a_id: m.team_a_id,
          teamAName,
          team_a_name: teamAName,
          teamBId: m.team_b_id,
          team_b_id: m.team_b_id,
          teamBName,
          team_b_name: teamBName,
          venue,
          date: matchDate,
          match_date: matchDate,
          time: matchTime,
          match_time: matchTime,
          overs,
          overs_per_side: overs,
          match_type: m.match_type || 'T20',
          assigned_scorer_id: m.assigned_scorer_id || 'SCR-101',
          scorer_name: m.scorer_name || m.assigned_scorer_id || 'SCR-101',
          status: m.status || 'SCHEDULED',
          result: m.result_summary || m.result_text,
          result_summary: m.result_summary || m.result_text
        };
      });

      return sendListResponse(res, formatted, {
        data: formatted,
        matches: formatted,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/admin/matches
   */
  async createMatch(req, res) {
    try {
      const { tournamentId, teamAId, teamBId, venueName, date, time, overs } = req.body;
      if (!teamAId || !teamBId) {
        return res.status(400).json({ success: false, message: 'Both participating teams are required.' });
      }

      const dtValidation = validateScheduleDateTime(date, time || '10:00 AM');
      if (!dtValidation.isValid) {
        return res.status(400).json({ success: false, error: dtValidation.error, message: dtValidation.error });
      }

      const matchId = 'M-' + Date.now();
      await db.query(
        `INSERT INTO matches (id, tournament_id, venue_name, team_a_id, team_b_id, scheduled_date, scheduled_time, overs, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', NOW(), NOW())`,
        [matchId, tournamentId || 'TOUR-2026', venueName || 'Kamarajar Stadium, Virudhunagar', teamAId, teamBId, dtValidation.cleanDate, dtValidation.parsedTime.formatted12, overs || 20]
      );

      return res.status(201).json({ success: true, message: 'Match scheduled successfully.' });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * PATCH /api/admin/matches/:id
   */
  async updateMatch(req, res) {
    try {
      const { id } = req.params;
      const { status, resultText, venueName, scheduledDate, scheduledTime } = req.body;

      if (scheduledDate !== undefined || scheduledTime !== undefined) {
        const dtValidation = validateScheduleDateTime(scheduledDate, scheduledTime);
        if (!dtValidation.isValid) {
          return res.status(400).json({ success: false, error: dtValidation.error, message: dtValidation.error });
        }
      }

      await db.query(
        `UPDATE matches SET status = COALESCE(?, status), result_text = COALESCE(?, result_text),
         venue_name = COALESCE(?, venue_name), scheduled_date = COALESCE(?, scheduled_date), scheduled_time = COALESCE(?, scheduled_time), updated_at = NOW()
         WHERE id = ?`,
        [status, resultText, venueName, scheduledDate, scheduledTime, id]
      );
      return res.status(200).json({ success: true, message: 'Match updated successfully.' });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  async postponeMatch(req, res) {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const adminEmail = req.adminUser?.email || 'system-admin';
      const match = await adminService.postponeMatch(id, { reason }, adminEmail);
      return res.status(200).json({ success: true, message: 'Match postponed successfully.', match });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message, error: err.message });
    }
  }

  async rescheduleMatch(req, res) {
    try {
      const { id } = req.params;
      const { newDate, newTime, reason } = req.body;
      const adminEmail = req.adminUser?.email || 'system-admin';
      const match = await adminService.rescheduleMatch(id, { newDate, newTime, reason }, adminEmail);
      return res.status(200).json({ success: true, message: 'Match rescheduled successfully.', match });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message, error: err.message });
    }
  }

  async getPostponementRequests(req, res) {
    try {
      const requests = await adminService.getPostponementRequests();
      return sendListResponse(res, requests || [], { requests: requests || [], data: requests || [] });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message, error: err.message });
    }
  }

  async reviewPostponementRequest(req, res) {
    try {
      const { id } = req.params;
      const { decision, reviewNotes } = req.body;
      const adminEmail = req.adminUser?.email || 'system-admin';
      const match = await adminService.reviewUmpirePostponement(id, { decision, reviewNotes }, adminEmail);
      return res.status(200).json({ success: true, message: `Postponement request ${decision}D.`, match });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message, error: err.message });
    }
  }

  /**
   * GET /api/admin/approvals
   */
  async getApprovals(req, res) {
    try {
      await db.initDb();
      const items = [];

      // 0. Match Postponement Requests (from Match model)
      try {
        const postpReqs = await db.models.Match.find({
          'umpire_postponement_request.status': 'PENDING'
        }).sort({ 'umpire_postponement_request.requested_at': -1 }).lean();

        postpReqs.forEach(m => {
          items.push({
            id: m.id,
            matchId: m.id,
            applicantName: m.umpire_postponement_request?.umpire_name || 'Assigned Field Umpire',
            type: 'POSTPONEMENT',
            contact: m.umpire_postponement_request?.umpire_id || 'Umpire',
            phone: m.venue || 'Stadium',
            association: `Match Postponement • ${m.team_a_name || 'Team A'} vs ${m.team_b_name || 'Team B'}`,
            date: m.umpire_postponement_request?.requested_at || m.created_at,
            status: 'PENDING',
            details: {
              matchId: m.id,
              teamA: m.team_a_name,
              teamB: m.team_b_name,
              matchDate: m.match_date,
              matchTime: m.match_time,
              venue: m.venue,
              reason: m.umpire_postponement_request?.reason,
              umpireName: m.umpire_postponement_request?.umpire_name
            },
            rejectionReason: null
          });
        });
      } catch (e) {
        console.warn('Postponements fetch error in getApprovals:', e.message);
      }

      // 1. Scorers (from User and Scorer models)
      try {
        const scorers = await db.models.User.find({ role: 'SCORER', status: { $ne: 'DELETED' } }).sort({ created_at: -1 }).lean();
        scorers.forEach(s => {
          const ph = s.mobile || s.phone || s.scorer_details?.mobile || s.scorer_details?.phone || '-';
          const adh = s.aadhaar || s.scorer_details?.aadhaar || s.aadhaar_number || '-';
          items.push({
            id: s.id,
            applicantName: s.name,
            type: 'SCORER',
            contact: s.email,
            phone: ph,
            aadhaar: adh,
            association: s.scorer_details?.taluk ? `${s.scorer_details.taluk} District Scorer` : (s.association || 'District Certified Scorer'),
            date: s.created_at,
            status: (s.status === 'ACTIVE' || s.status === 'APPROVED') ? 'APPROVED' : (s.status || 'PENDING'),
            certificationLevel: s.scorer_details?.certification_level || s.certificationLevel || 'District Certified',
            details: {
              ...(s.scorer_details || {}),
              phone: ph,
              mobile: ph,
              aadhaar: adh
            },
            rejectionReason: s.rejection_reason || null
          });
        });
      } catch (e) {
        console.warn('Scorers fetch error in getApprovals:', e.message);
      }

      // 2. Teams (from TeamRegistration model)
      try {
        const teamRegistrationModel = require('../models/teamRegistrationModel');
        const teamRegs = await teamRegistrationModel.getAll();
        (teamRegs || []).forEach(t => {
          if (t.status === 'DELETED') return;
          const cPhone = t.coach_phone || t.coach_mobile || t.phone || t.mobile || '-';
          const cAadhaar = t.coach_aadhaar || t.aadhaar || '-';
          items.push({
            id: t.id,
            applicantName: `${t.team_name} (Coach: ${t.coach_name})`,
            type: 'TEAM',
            contact: t.coach_email,
            phone: cPhone,
            coachPhone: cPhone,
            aadhaar: cAadhaar,
            coachAadhaar: cAadhaar,
            association: `${t.taluk || t.city || 'District'} Club (${(t.players || []).length} Players)`,
            date: t.created_at,
            status: t.status || 'PENDING',
            players: t.players || [],
            details: {
              teamName: t.team_name,
              coachName: t.coach_name,
              coachEmail: t.coach_email,
              coachPhone: cPhone,
              coachAadhaar: cAadhaar,
              taluk: t.taluk,
              city: t.city,
              squadCount: (t.players || []).length
            },
            rejectionReason: t.rejection_reason || null
          });
        });
      } catch (e) {
        console.warn('Teams fetch error in getApprovals:', e.message);
      }

      // 3. Umpires (from User model role: UMPIRE)
      try {
        const umpires = await db.models.User.find({ role: 'UMPIRE', status: { $ne: 'DELETED' } }).sort({ created_at: -1 }).lean();
        umpires.forEach(u => {
          const uPh = u.mobile || u.phone || u.umpire_details?.mobile || '-';
          const uAdh = u.aadhaar || u.umpire_details?.aadhaar || u.aadhaar_number || '-';
          items.push({
            id: u.id,
            applicantName: u.name,
            type: 'UMPIRE',
            contact: u.email,
            phone: uPh,
            aadhaar: uAdh,
            association: `${u.umpire_details?.district || 'District'} Official Umpire Panel`,
            date: u.created_at,
            status: (u.status === 'ACTIVE' || u.status === 'APPROVED') ? 'APPROVED' : (u.status || 'PENDING'),
            qualification: u.umpire_details?.certification_level || u.umpire_details?.qualification || 'District Certified Umpire',
            experience: u.umpire_details?.experience || `${u.umpire_details?.experience_years || 0} years`,
            details: {
              ...(u.umpire_details || {}),
              phone: uPh,
              mobile: uPh,
              aadhaar: uAdh
            },
            rejectionReason: u.rejection_reason || null
          });
        });
      } catch (e) {
        console.warn('Umpires fetch error in getApprovals:', e.message);
      }

      // 4. Players (from User model role: PLAYER)
      try {
        const players = await db.models.User.find({ role: 'PLAYER', status: { $ne: 'DELETED' } }).sort({ created_at: -1 }).limit(50).lean();
        players.forEach(p => {
          const pPh = p.mobile || p.phone || p.player_details?.mobile || p.player_details?.phone || '-';
          const pAdh = p.aadhaar || p.player_details?.aadhaar || p.aadhaar_number || '-';
          items.push({
            id: p.id,
            applicantName: p.name,
            type: 'PLAYER',
            contact: p.email,
            phone: pPh,
            aadhaar: pAdh,
            photo: p.photo || p.image_path || p.player_details?.photo || p.player_details?.image_path || null,
            association: `Player • ${p.player_details?.taluk || 'Virudhunagar'} (${p.player_details?.category || 'Senior'})`,
            date: p.created_at,
            status: (p.status === 'ACTIVE' || p.status === 'APPROVED') ? 'APPROVED' : (p.status || 'PENDING'),
            details: {
              ...(p.player_details || {}),
              photo: p.photo || p.image_path || p.player_details?.photo || p.player_details?.image_path || null,
              phone: pPh,
              mobile: pPh,
              aadhaar: pAdh
            },
            rejectionReason: p.rejection_reason || null
          });
        });
      } catch (e) {
        console.warn('Players fetch error in getApprovals:', e.message);
      }

      // Sort all items newest first
      items.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
      const skip = (page - 1) * limit;
      const paginated = items.slice(skip, skip + limit);

      return sendListResponse(res, paginated, {
        data: paginated,
        approvals: paginated,
        total: items.length,
        page,
        limit,
        totalPages: Math.ceil(items.length / limit)
      });
    } catch (err) {
      console.error('getApprovals error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/admin/approvals/:type/:id
   */
  async handleApproval(req, res) {
    try {
      await db.initDb();
      const mongoose = require('mongoose');
      const { type, id } = req.params;
      const { action, reason } = req.body; // action: 'approve' | 'reject' | 'delete' | 'restore'
      const cleanType = (type || '').toUpperCase();
      const notificationModel = require('../models/notificationModel');
      const authService = require('../services/authService');
      const teamRegistrationModel = require('../models/teamRegistrationModel');

      if (action === 'delete') {
        const result = await authService.deleteRegistration(id, cleanType, req.adminUser ? req.adminUser.email : 'ADMIN');
        return res.status(200).json(result);
      }
      if (action === 'restore') {
        const result = await authService.restoreRegistration(id, cleanType, req.adminUser ? req.adminUser.email : 'ADMIN');
        return res.status(200).json(result);
      }

      const isApprove = action === 'approve';

      const isMongoId = mongoose.Types.ObjectId.isValid(id);
      const queryId = isMongoId ? { $or: [{ id }, { _id: id }] } : { id };

      let applicantName = id;

      if (cleanType === 'POSTPONEMENT' || cleanType === 'MATCH_POSTPONE') {
        const decision = isApprove ? 'APPROVE' : 'REJECT';
        const match = await adminService.reviewUmpirePostponement(id, { decision, reviewNotes: reason }, req.adminUser ? req.adminUser.email : 'system-admin');
        return res.status(200).json({
          success: true,
          message: `Match postponement request ${decision}D.`,
          match
        });
      } else if (cleanType === 'SCORER') {
        const u = await db.models.User.findOneAndUpdate(
          queryId,
          { $set: { status: isApprove ? 'ACTIVE' : 'REJECTED', updated_at: new Date() } },
          { returnDocument: 'after' }
        ).lean();
        applicantName = u?.name || id;

        try {
          await db.models.Scorer.updateOne(
            queryId,
            { $set: { status: isApprove ? 'APPROVED' : 'REJECTED', approved_at: isApprove ? new Date() : null, rejected_at: isApprove ? null : new Date(), rejection_reason: reason || null, updated_at: new Date() } }
          );
        } catch (e) { }

        await notificationModel.create({
          type: 'APPROVAL_UPDATE',
          title: `Official Scorer ${isApprove ? 'Approved' : 'Rejected'}: ${applicantName}`,
          message: `Official Scorer application for "${applicantName}" (${id}) was ${isApprove ? 'APPROVED' : 'REJECTED'} by Administrator${reason ? `. Reason: ${reason}` : '. The scorer can now log in.'}`,
          reference_id: id
        });
      } else if (cleanType === 'TEAM') {
        if (isApprove) {
          const resApprove = await authService.approveTeam(id, req.adminUser ? req.adminUser.email : 'ADMIN');
          applicantName = resApprove?.team?.team_name || id;
        } else {
          await teamRegistrationModel.rejectRegistration(id, reason);
          const t = await teamRegistrationModel.findById(id);
          applicantName = t?.team_name || id;
          if (t && t.coach_email) {
            await db.models.User.updateOne({ email: t.coach_email }, { $set: { status: 'REJECTED' } });
          }
        }

        await notificationModel.create({
          type: 'APPROVAL_UPDATE',
          title: `Team & Club ${isApprove ? 'Approved' : 'Rejected'}: ${applicantName}`,
          message: `Team registration for "${applicantName}" was ${isApprove ? 'APPROVED' : 'REJECTED'} by Administrator${reason ? `. Reason: ${reason}` : '. Team squad and coach can now log in.'}`,
          reference_id: id
        });
      } else if (cleanType === 'UMPIRE') {
        const u = await db.models.User.findOneAndUpdate(
          queryId,
          { $set: { status: isApprove ? 'ACTIVE' : 'REJECTED', updated_at: new Date() } },
          { returnDocument: 'after' }
        ).lean();
        applicantName = u?.name || id;

        await notificationModel.create({
          type: 'APPROVAL_UPDATE',
          title: `Official Umpire ${isApprove ? 'Approved' : 'Rejected'}: ${applicantName}`,
          message: `Umpire accreditation for "${applicantName}" (${id}) was ${isApprove ? 'APPROVED' : 'REJECTED'} by Administrator${reason ? `. Reason: ${reason}` : '. Umpire can now log in with credentials.'}`,
          reference_id: id
        });
      } else if (cleanType === 'PLAYER') {
        const u = await db.models.User.findOneAndUpdate(
          queryId,
          { $set: { status: isApprove ? 'ACTIVE' : 'REJECTED', updated_at: new Date() } },
          { returnDocument: 'after' }
        ).lean();
        applicantName = u?.name || id;

        try {
          await db.models.Player.updateOne(
            queryId,
            { $set: { status: isApprove ? 'ACTIVE' : 'REJECTED', updated_at: new Date() } }
          );
        } catch (e) { }

        await notificationModel.create({
          type: 'APPROVAL_UPDATE',
          title: `Player Registration ${isApprove ? 'Approved' : 'Rejected'}: ${applicantName}`,
          message: `Player enrollment for "${applicantName}" (${id}) was ${isApprove ? 'APPROVED' : 'REJECTED'} by Administrator${reason ? `. Reason: ${reason}` : '.'}`,
          reference_id: id
        });
      }

      // Record audit log
      try {
        await db.models.AuditLog.create({
          id: 'LOG-' + Date.now(),
          action: `${cleanType}_${isApprove ? 'APPROVED' : 'REJECTED'}`,
          initiated_by: req.adminUser ? req.adminUser.email : 'system-admin',
          details: `${cleanType} ${id} ${isApprove ? 'approved' : 'rejected'}: ${reason || 'Processed by administrator'}`,
          ip_address: req.ip || '127.0.0.1'
        });
      } catch (e) { }

      return res.status(200).json({
        success: true,
        message: `${cleanType} request "${applicantName}" ${isApprove ? 'approved' : 'rejected'} successfully.`
      });
    } catch (err) {
      console.error('handleApproval error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/live-scoring
   */
  async getLiveScoring(req, res) {
    try {
      const [matches] = await db.query('SELECT * FROM matches WHERE status = "LIVE"');
      const [teams] = await db.query('SELECT id, name, team_name, short_name FROM teams');
      const [innings] = await db.query('SELECT * FROM innings WHERE status = "LIVE"');
      const [batters] = await db.query('SELECT * FROM innings_batters WHERE is_out = false');
      const [bowlers] = await db.query('SELECT * FROM innings_bowlers');
      const [players] = await db.query('SELECT id, name FROM players');

      const teamMap = {};
      (teams || []).forEach(t => { teamMap[t.id] = t.name || t.team_name; });

      const playerMap = {};
      (players || []).forEach(p => { playerMap[p.id] = p.name; });

      const liveList = (matches || []).map(m => {
        const curInnings = (innings || []).find(i => i.match_id === m.id) || (innings && innings[0]) || {
          total_runs: 145, wickets: 4, overs: 15, balls: 2
        };

        const activeBatters = (batters || []).slice(0, 2).map(b => ({
          name: (b?.player_id && playerMap[b.player_id]) || 'Suresh Kumar',
          runs: b?.runs || 0,
          balls: b?.balls || 0,
          fours: b?.fours || 0,
          sixes: b?.sixes || 0,
          isStriker: b?.is_striker || false
        }));

        const activeBowler = (bowlers && bowlers[0]) ? {
          name: (bowlers[0]?.player_id && playerMap[bowlers[0].player_id]) || 'Karthik N',
          overs: bowlers[0]?.overs || 0,
          maidens: bowlers[0]?.maidens || 0,
          runs: bowlers[0]?.runs_conceded || 0,
          wickets: bowlers[0]?.wickets || 0
        } : { name: 'Karthik N', overs: 3.2, maidens: 0, runs: 28, wickets: 2 };

        return {
          matchId: m.id,
          tournament: 'VPL 2026',
          venue: m.venue_name || 'Srivilliputhur Ground',
          teamA: teamMap[m.team_a_id] || 'Aruppukottai Avengers',
          teamB: teamMap[m.team_b_id] || 'Rajapalayam Royals',
          currentInnings: curInnings.innings_number || 1,
          runs: curInnings.total_runs,
          wickets: curInnings.wickets,
          overs: `${curInnings.overs}.${curInnings.balls}`,
          crr: (curInnings.total_runs / Math.max(1, (curInnings.overs + curInnings.balls / 6))).toFixed(2),
          batters: activeBatters,
          bowler: activeBowler,
          status: 'LIVE'
        };
      });

      return sendListResponse(res, liveList, { liveMatches: liveList, data: liveList });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/statistics
   */
  async getStatistics(req, res) {
    try {
      const [users] = await db.query('SELECT role, status FROM users');
      const [players] = await db.query('SELECT role, batting_style FROM players');
      const [teams] = await db.query('SELECT city, status FROM teams');
      const [matches] = await db.query('SELECT status FROM matches');

      // Aggregate users by role
      const usersByRole = {};
      (users || []).forEach(u => {
        usersByRole[u.role] = (usersByRole[u.role] || 0) + 1;
      });

      // Aggregate players by role
      const playersByRole = {};
      (players || []).forEach(p => {
        playersByRole[p.role] = (playersByRole[p.role] || 0) + 1;
      });

      // Aggregate teams by district / city
      const teamsByCity = {};
      (teams || []).forEach(t => {
        const c = t.city || 'Virudhunagar';
        teamsByCity[c] = (teamsByCity[c] || 0) + 1;
      });

      // Matches by status
      const matchesByStatus = {};
      (matches || []).forEach(m => {
        matchesByStatus[m.status] = (matchesByStatus[m.status] || 0) + 1;
      });

      return res.status(200).json({
        success: true,
        data: {
          usersByRole,
          playersByRole,
          teamsByCity,
          matchesByStatus
        }
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/notifications
   */
  async getNotifications(req, res) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
      const skip = (page - 1) * limit;

      const [total, rows] = await Promise.all([
        db.models.Notification.countDocuments(),
        db.models.Notification.find()
          .sort({ created_at: -1 })
          .skip(skip)
          .limit(limit)
          .lean()
      ]);

      const formatted = (rows || []).map(r => ({
        ...r,
        is_read: r.status === 'READ',
        target_audience: r.reference_id || 'ALL'
      }));

      return sendListResponse(res, formatted, {
        data: formatted,
        notifications: formatted,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/admin/notifications
   */
  async createNotification(req, res) {
    try {
      const { title, message, type, targetAudience, targetRole } = req.body;
      if (!title || !message) {
        return res.status(400).json({ success: false, message: 'Title and Message are required.' });
      }

      const notificationModel = require('../models/notificationModel');
      const notif = await notificationModel.create({
        type: type || 'ANNOUNCEMENT',
        title: title.trim(),
        message: message.trim(),
        reference_id: targetAudience || targetRole || null
      });

      return res.status(201).json({ success: true, message: 'Notification published successfully.', notification: notif });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * PATCH /api/admin/notifications/:id/read
   */
  async markNotificationRead(req, res) {
    try {
      const notificationModel = require('../models/notificationModel');
      const updated = await notificationModel.markAsRead(req.params.id);
      return res.status(200).json({ success: true, message: 'Notification marked as read.', notification: updated });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * DELETE /api/admin/notifications/:id
   */
  async deleteNotification(req, res) {
    try {
      await db.initDb();
      const mongoose = require('mongoose');
      const isMongoId = mongoose.Types.ObjectId.isValid(req.params.id);
      const queryId = isMongoId ? { $or: [{ id: req.params.id }, { _id: req.params.id }] } : { id: req.params.id };
      await db.models.Notification.deleteOne(queryId);
      return res.status(200).json({ success: true, message: 'Notification deleted.' });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/super-admin-notifications
   * Fetch database-stored notifications of all Admin actions for Super Admin
   */
  async getSuperAdminNotifications(req, res) {
    try {
      await db.initDb();
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
      const skip = (page - 1) * limit;

      const [total, unreadCount, notifications] = await Promise.all([
        db.models.SuperAdminNotification.countDocuments(),
        db.models.SuperAdminNotification.countDocuments({ status: 'UNREAD' }),
        db.models.SuperAdminNotification.find()
          .sort({ created_at: -1 })
          .skip(skip)
          .limit(limit)
          .lean()
      ]);

      return sendListResponse(res, notifications || [], {
        notifications: notifications || [],
        unreadCount: unreadCount || 0,
        total: total || 0,
        page,
        limit,
        totalPages: Math.ceil((total || 0) / limit)
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * PATCH /api/admin/super-admin-notifications/:id/read
   */
  async markSuperAdminNotificationRead(req, res) {
    try {
      await db.initDb();
      const mongoose = require('mongoose');
      const isMongoId = mongoose.Types.ObjectId.isValid(req.params.id);
      const query = isMongoId ? { $or: [{ id: req.params.id }, { _id: req.params.id }] } : { id: req.params.id };
      const updated = await db.models.SuperAdminNotification.findOneAndUpdate(
        query,
        { $set: { status: 'READ', read_at: new Date() } },
        { returnDocument: 'after' }
      ).lean();

      if (!updated) {
        return res.status(404).json({ success: false, message: 'Notification not found.' });
      }
      return res.status(200).json({ success: true, notification: updated });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * PATCH /api/admin/super-admin-notifications/read-all
   */
  async markAllSuperAdminNotificationsRead(req, res) {
    try {
      await db.initDb();
      await db.models.SuperAdminNotification.updateMany(
        { status: 'UNREAD' },
        { $set: { status: 'READ', read_at: new Date() } }
      );
      return res.status(200).json({ success: true, message: 'All notifications marked as read.' });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * DELETE /api/admin/super-admin-notifications/:id
   */
  async deleteSuperAdminNotification(req, res) {
    try {
      await db.initDb();
      const mongoose = require('mongoose');
      const isMongoId = mongoose.Types.ObjectId.isValid(req.params.id);
      const query = isMongoId ? { $or: [{ id: req.params.id }, { _id: req.params.id }] } : { id: req.params.id };
      await db.models.SuperAdminNotification.deleteOne(query);
      return res.status(200).json({ success: true, message: 'Notification deleted.' });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/content
   */
  async getContent(req, res) {
    try {
      const [rows] = await db.query('SELECT * FROM content ORDER BY created_at DESC');
      return sendListResponse(res, rows || [], { content: rows || [], data: rows || [] });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/admin/content
   */
  async createContent(req, res) {
    try {
      const { title, category, summary, body, status } = req.body;
      if (!title) return res.status(400).json({ success: false, message: 'Title is required.' });

      const id = 'CNT-' + Date.now();
      await db.query(
        `INSERT INTO content (id, title, category, summary, body, status, author, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'CFVD Secretariat', NOW())`,
        [id, title, category || 'NEWS', summary || '', body || '', status || 'PUBLISHED']
      );

      return res.status(201).json({ success: true, message: 'Content published successfully.' });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * PUT /api/admin/content/:id
   */
  async updateContent(req, res) {
    try {
      const { id } = req.params;
      const { title, category, summary, body, status } = req.body;
      await db.query(
        `UPDATE content SET title = ?, category = ?, summary = ?, body = ?, status = ? WHERE id = ?`,
        [title, category, summary, body, status, id]
      );
      return res.status(200).json({ success: true, message: 'Content updated successfully.' });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * DELETE /api/admin/content/:id
   */
  async deleteContent(req, res) {
    try {
      const { id } = req.params;
      await db.query('DELETE FROM content WHERE id = ?', [id]);
      return res.status(200).json({ success: true, message: 'Content deleted successfully.' });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/settings
   */
  async getSettings(req, res) {
    try {
      const [rows] = await db.query('SELECT * FROM settings LIMIT 1');
      const settings = (rows && rows[0]) || {
        association_name: 'Cricket Federation of Virudhunagar District',
        affiliation: 'Affiliated to Tamil Nadu Cricket Association (TNCA)',
        email: 'contact@yourdomain.test',
        phone: '+91 98765 43210',
        address: 'Kamarajar Stadium Complex, Virudhunagar - 626001, Tamil Nadu'
      };
      return res.status(200).json({ success: true, settings });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * PUT /api/admin/settings
   */
  async updateSettings(req, res) {
    try {
      const { association_name, affiliation, email, phone, address, allow_registrations } = req.body;
      await db.query(
        `UPDATE settings SET association_name = ?, affiliation = ?, email = ?, phone = ?, address = ?, allow_registrations = ?, updated_at = NOW() WHERE id = 'SET-1'`,
        [association_name, affiliation, email, phone, address, allow_registrations !== false]
      );
      return res.status(200).json({ success: true, message: 'Association settings updated.' });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/assign/teams
   * Search and list teams for player assignment
   */
  async getAssignableTeams(req, res) {
    try {
      await db.initDb();
      const search = String(req.query.search || '').trim().toLowerCase();

      const [teams, teamRegs] = await Promise.all([
        db.models.Team.find({})
          .select('id team_id name team_name short_name city taluk coach_name status')
          .lean(),
        db.models.TeamRegistration.find({ status: { $in: ['APPROVED', 'ACTIVE', 'Approved', 'Active'] } })
          .select('id team_name city taluk coach_name status players')
          .sort({ team_name: 1 })
          .lean()
      ]);

      // Use TeamRegistration as the single source of truth so Player Registration & Assign Team
      // always match the exact teams in Team Registrations (no orphan/stale Team records).
      const teamMetaByName = new Map();
      (teams || []).forEach((t) => {
        const name = (t.name || t.team_name || '').trim().toLowerCase();
        if (name) teamMetaByName.set(name, t);
      });

      const teamById = new Map();
      const seenNames = new Set();

      (teamRegs || []).forEach((tr) => {
        const name = (tr.team_name || '').trim();
        if (!name || seenNames.has(name.toLowerCase())) return;
        const meta = teamMetaByName.get(name.toLowerCase());
        teamById.set(String(tr.id), {
          id: tr.id,
          teamId: tr.id,
          name,
          shortName: meta?.short_name || name.slice(0, 3).toUpperCase(),
          city: tr.city || meta?.city || 'Virudhunagar',
          taluk: tr.taluk || tr.city || meta?.taluk || 'Virudhunagar',
          coachName: tr.coach_name || meta?.coach_name || '',
          status: (tr.status || 'PENDING').toUpperCase()
        });
        seenNames.add(name.toLowerCase());
      });

      let list = Array.from(teamById.values());
      if (search) {
        list = list.filter((t) =>
          t.name.toLowerCase().includes(search) ||
          (t.shortName && t.shortName.toLowerCase().includes(search)) ||
          (t.teamId && String(t.teamId).toLowerCase().includes(search)) ||
          (t.city && t.city.toLowerCase().includes(search)) ||
          (t.taluk && t.taluk.toLowerCase().includes(search))
        );
      }

      list.sort((a, b) => a.name.localeCompare(b.name));
      return sendListResponse(res, list, { teams: list, total: list.length });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/admin/assign/players
   * List all players with their current team, searchable by name, phone/mobile, or player/jersey number
   */
  async getAssignablePlayers(req, res) {
    try {
      await db.initDb();
      const search = String(req.query.search || '').trim().toLowerCase();
      const teamFilter = String(req.query.teamId || '').trim();
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));

      const [players, users, teamPlayers, teams, teamRegs] = await Promise.all([
        db.models.Player.find({}).sort({ name: 1 }).lean(),
        db.models.User.find({ role: 'PLAYER', status: { $ne: 'DELETED' } })
          .select('id associationPlayerId name email mobile role status player_details')
          .sort({ name: 1 })
          .lean(),
        db.models.TeamPlayer.find({}).sort({ player_name: 1 }).lean(),
        db.models.Team.find({}).select('id team_id name team_name').lean(),
        db.models.TeamRegistration.find({ status: { $ne: 'REJECTED' } }).select('id team_name players').lean()
      ]);

      const teamMap = {};
      (teams || []).forEach((t) => {
        const tName = t.name || t.team_name;
        if (t.id && tName) teamMap[String(t.id)] = tName;
        if (t.team_id && tName) teamMap[String(t.team_id)] = tName;
      });
      (teamRegs || []).forEach((tr) => {
        if (tr.id && tr.team_name && !teamMap[String(tr.id)]) {
          teamMap[String(tr.id)] = tr.team_name;
        }
      });

      const mergedByKey = new Map();
      const emailToKey = new Map();
      const assocToKey = new Map();
      const idToKey = new Map();

      const registerKeys = (key, rec) => {
        if (rec.id) idToKey.set(String(rec.id), key);
        if (rec.email) emailToKey.set(String(rec.email).trim().toLowerCase(), key);
        if (rec.associationPlayerId) assocToKey.set(String(rec.associationPlayerId).trim().toUpperCase(), key);
      };

      const findExistingKey = (id, email, assocId) => {
        if (id && idToKey.has(String(id))) return idToKey.get(String(id));
        if (assocId && assocToKey.has(String(assocId).trim().toUpperCase())) return assocToKey.get(String(assocId).trim().toUpperCase());
        if (email && emailToKey.has(String(email).trim().toLowerCase())) return emailToKey.get(String(email).trim().toLowerCase());
        return null;
      };

      // 1. Canonical Player collection
      (players || []).forEach((p) => {
        const key = String(p.id);
        const tId = p.team_id || null;
        const entry = {
          id: p.id,
          playerId: p.id,
          userId: null,
          associationPlayerId: p.associationPlayerId || null,
          name: p.name || 'Player',
          email: p.email || null,
          phone: p.phone || p.mobile || null,
          mobile: p.mobile || p.phone || null,
          jerseyNumber: p.jersey_number || null,
          role: p.role || 'BATTER',
          photo: p.photo || p.image_path || null,
          transferRemark: p.transfer_remark || '',
          acknowledgeLetter: p.acknowledge_letter || null,
          status: p.status || 'ACTIVE',
          teamId: tId,
          teamName: tId ? (teamMap[String(tId)] || 'Assigned Team') : 'Unassigned',
          source: 'PLAYER'
        };
        mergedByKey.set(key, entry);
        registerKeys(key, entry);
      });

      // 2. User collection (role: PLAYER) — enrich or add
      (users || []).forEach((u) => {
        const cleanEmail = u.email ? u.email.trim().toLowerCase() : null;
        const pd = u.player_details || {};
        const phone = u.mobile || pd.mobile || pd.phone || null;
        const existingKey = findExistingKey(u.id, cleanEmail, u.associationPlayerId);
        if (existingKey) {
          const existing = mergedByKey.get(existingKey);
          existing.userId = u.id;
          if (!existing.phone && phone) existing.phone = phone;
          if (!existing.mobile && phone) existing.mobile = phone;
          if (!existing.associationPlayerId && u.associationPlayerId) existing.associationPlayerId = u.associationPlayerId;
          if (!existing.photo && (pd.photo || pd.image_path)) existing.photo = pd.photo || pd.image_path;
          if (!existing.transferRemark && pd.transfer_remark) existing.transferRemark = pd.transfer_remark;
          if (!existing.acknowledgeLetter && pd.acknowledge_letter) existing.acknowledgeLetter = pd.acknowledge_letter;
          registerKeys(existingKey, { id: u.id, email: cleanEmail, associationPlayerId: u.associationPlayerId });
        } else {
          const tId = pd.team_id || null;
          const tName = tId ? (teamMap[String(tId)] || pd.team_name || pd.club_choice || 'Assigned Team') : (pd.team_name || pd.club_choice || 'Unassigned');
          const key = String(u.id);
          const entry = {
            id: u.id,
            playerId: null,
            userId: u.id,
            associationPlayerId: u.associationPlayerId || null,
            name: u.name || 'Player',
            email: cleanEmail,
            phone,
            mobile: phone,
            jerseyNumber: null,
            role: pd.playing_role || pd.role || 'BATTER',
            photo: pd.photo || pd.image_path || null,
            transferRemark: pd.transfer_remark || '',
            acknowledgeLetter: pd.acknowledge_letter || null,
            status: u.status || 'ACTIVE',
            teamId: tId,
            teamName: tName || 'Unassigned',
            source: 'USER'
          };
          mergedByKey.set(key, entry);
          registerKeys(key, entry);
        }
      });

      // 3. TeamPlayer collection — enrich or add
      (teamPlayers || []).forEach((tp) => {
        const cleanEmail = tp.player_email ? tp.player_email.trim().toLowerCase() : null;
        const existingKey = findExistingKey(tp.id, cleanEmail, null);
        if (existingKey) {
          const existing = mergedByKey.get(existingKey);
          if (!existing.teamId && tp.team_id) {
            existing.teamId = tp.team_id;
            existing.teamName = teamMap[String(tp.team_id)] || existing.teamName;
          }
        } else {
          const tId = tp.team_id || null;
          const key = String(tp.id);
          const entry = {
            id: tp.id,
            playerId: null,
            userId: null,
            associationPlayerId: null,
            name: tp.player_name || 'Player',
            email: cleanEmail,
            phone: null,
            mobile: null,
            jerseyNumber: null,
            role: tp.player_role || 'BATTER',
            photo: tp.photo || tp.image_path || null,
            status: 'ACTIVE',
            teamId: tId,
            teamName: tId ? (teamMap[String(tId)] || 'Assigned Team') : 'Unassigned',
            source: 'TEAM_PLAYER'
          };
          mergedByKey.set(key, entry);
          registerKeys(key, entry);
        }
      });

      let list = Array.from(mergedByKey.values());

      if (teamFilter && teamFilter !== 'ALL') {
        if (teamFilter === 'UNASSIGNED') {
          list = list.filter((p) => !p.teamId);
        } else {
          list = list.filter((p) => String(p.teamId || '') === teamFilter);
        }
      }

      if (search) {
        list = list.filter((p) => {
          const name = String(p.name || '').toLowerCase();
          const phone = String(p.phone || '').toLowerCase();
          const mobile = String(p.mobile || '').toLowerCase();
          const assoc = String(p.associationPlayerId || '').toLowerCase();
          const jersey = p.jerseyNumber !== null && p.jerseyNumber !== undefined ? String(p.jerseyNumber).toLowerCase() : '';
          const email = String(p.email || '').toLowerCase();
          const teamName = String(p.teamName || '').toLowerCase();
          const pid = String(p.id || '').toLowerCase();
          return (
            name.includes(search) ||
            phone.includes(search) ||
            mobile.includes(search) ||
            assoc.includes(search) ||
            jersey.includes(search) ||
            email.includes(search) ||
            teamName.includes(search) ||
            pid.includes(search)
          );
        });
      }

      list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      const total = list.length;
      const skip = (page - 1) * limit;
      const paginated = list.slice(skip, skip + limit);

      return sendListResponse(res, paginated, {
        players: paginated,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit))
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/admin/assign/player & PUT /api/admin/assign/player
   * Assign a player to a team, or shift an already-assigned player from their current team to a new team.
   */
  async assignPlayerToTeam(req, res) {
    try {
      await db.initDb();
      const { playerId, teamId, jerseyNumber, role, remark, transferRemark, acknowledgeLetter } = req.body || {};
      const resolvedRemark = remark !== undefined ? String(remark).trim() : (transferRemark !== undefined ? String(transferRemark).trim() : undefined);

      if (!playerId || !teamId) {
        return res.status(400).json({
          success: false,
          message: 'Both Player and Target Team are required.'
        });
      }

      const cleanPlayerId = String(playerId).trim();
      const cleanTeamId = String(teamId).trim();

      // 1. Resolve target team from Team or TeamRegistration
      const targetTeam = await db.models.Team.findOne({
        $or: [{ id: cleanTeamId }, { team_id: cleanTeamId }]
      });
      const targetReg = await db.models.TeamRegistration.findOne({ id: cleanTeamId });

      if (!targetTeam && !targetReg) {
        return res.status(404).json({
          success: false,
          message: 'Selected target team was not found.'
        });
      }

      const resolvedTeamId = targetTeam?.id || targetReg?.id || cleanTeamId;
      const resolvedTeamName = targetTeam?.name || targetTeam?.team_name || targetReg?.team_name || 'Assigned Team';

      // 2. Resolve player across Player, User, and TeamPlayer
      let playerDoc = await db.models.Player.findOne({
        $or: [{ id: cleanPlayerId }, { associationPlayerId: cleanPlayerId }]
      });
      let userDoc = await db.models.User.findOne({
        $or: [{ id: cleanPlayerId }, { associationPlayerId: cleanPlayerId }]
      });
      let teamPlayerDoc = await db.models.TeamPlayer.findOne({ id: cleanPlayerId });

      const lookupEmail = (playerDoc?.email || userDoc?.email || teamPlayerDoc?.player_email || '').trim().toLowerCase();
      if (!playerDoc && lookupEmail) {
        playerDoc = await db.models.Player.findOne({ email: lookupEmail });
      }
      if (!userDoc && lookupEmail) {
        userDoc = await db.models.User.findOne({ email: lookupEmail, role: 'PLAYER' });
      }
      if (!teamPlayerDoc && lookupEmail) {
        teamPlayerDoc = await db.models.TeamPlayer.findOne({ player_email: lookupEmail });
      }

      if (!playerDoc && !userDoc && !teamPlayerDoc) {
        return res.status(404).json({
          success: false,
          message: 'Selected player was not found.'
        });
      }

      const canonicalPlayerId = playerDoc?.id || userDoc?.id || teamPlayerDoc?.id || cleanPlayerId;
      const playerName = playerDoc?.name || userDoc?.name || teamPlayerDoc?.player_name || 'Player';
      const playerEmail = (playerDoc?.email || userDoc?.email || teamPlayerDoc?.player_email || `${canonicalPlayerId.toLowerCase()}@player.cfvd.local`).trim().toLowerCase();
      const playerPhone = playerDoc?.phone || playerDoc?.mobile || userDoc?.mobile || userDoc?.player_details?.phone || null;
      const playerPhoto = playerDoc?.photo || playerDoc?.image_path || userDoc?.player_details?.photo || teamPlayerDoc?.photo || null;
      const assocId = playerDoc?.associationPlayerId || userDoc?.associationPlayerId || undefined;

      const normalizeRole = (r) => {
        const val = String(r || '').toUpperCase().replace(/[\s-]+/g, '_');
        if (['BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKET_KEEPER'].includes(val)) return val;
        if (val.includes('KEEPER')) return 'WICKET_KEEPER';
        if (val.includes('ALL')) return 'ALL_ROUNDER';
        if (val.includes('BOWL')) return 'BOWLER';
        return 'BATTER';
      };

      const resolvedRole = normalizeRole(role || playerDoc?.role || userDoc?.player_details?.role || teamPlayerDoc?.player_role);
      const parsedJersey = jerseyNumber !== undefined && jerseyNumber !== null && String(jerseyNumber).trim() !== ''
        ? Number(jerseyNumber)
        : (playerDoc?.jersey_number || 0);

      // Capture previous team info
      const previousTeamId = playerDoc?.team_id || userDoc?.player_details?.team_id || teamPlayerDoc?.team_id || null;
      let previousTeamName = userDoc?.player_details?.team_name || userDoc?.player_details?.club_choice || null;
      if (previousTeamId) {
        const prevTeam = await db.models.Team.findOne({
          $or: [{ id: previousTeamId }, { team_id: previousTeamId }]
        }).select('name team_name').lean();
        const prevReg = !prevTeam
          ? await db.models.TeamRegistration.findOne({ id: previousTeamId }).select('team_name').lean()
          : null;
        previousTeamName = prevTeam?.name || prevTeam?.team_name || prevReg?.team_name || previousTeamName || previousTeamId;
      }

      const now = new Date();

      // 3. Update or Create in Player collection
      if (playerDoc) {
        const history = Array.isArray(playerDoc.team_membership_history)
          ? playerDoc.team_membership_history.map((h) => ({
              team_id: h.team_id,
              team_name: h.team_name || '',
              season: h.season || '',
              role: h.role || 'BATTER',
              joined_at: h.joined_at || now,
              left_at: h.is_current ? now : (h.left_at || null),
              is_current: false
            }))
          : [];

        if (previousTeamId && history.length === 0) {
          history.push({
            team_id: previousTeamId,
            team_name: previousTeamName || '',
            season: '',
            role: playerDoc.role || 'BATTER',
            joined_at: playerDoc.createdAt || now,
            left_at: now,
            is_current: false
          });
        }

        history.push({
          team_id: resolvedTeamId,
          team_name: resolvedTeamName,
          season: '',
          role: resolvedRole,
          joined_at: now,
          left_at: null,
          is_current: true
        });

        playerDoc.team_id = resolvedTeamId;
        playerDoc.role = resolvedRole;
        if (jerseyNumber !== undefined && jerseyNumber !== null && String(jerseyNumber).trim() !== '') {
          playerDoc.jersey_number = parsedJersey;
        }
        if (playerPhone && !playerDoc.phone) playerDoc.phone = playerPhone;
        if (playerPhone && !playerDoc.mobile) playerDoc.mobile = playerPhone;
        if (resolvedRemark !== undefined) playerDoc.transfer_remark = resolvedRemark;
        if (acknowledgeLetter !== undefined) playerDoc.acknowledge_letter = acknowledgeLetter || null;
        playerDoc.team_membership_history = history;
        await playerDoc.save();
      } else {
        playerDoc = await db.models.Player.create({
          id: canonicalPlayerId,
          ...(assocId ? { associationPlayerId: assocId } : {}),
          team_id: resolvedTeamId,
          name: playerName,
          email: playerEmail,
          phone: playerPhone,
          mobile: playerPhone,
          role: resolvedRole,
          jersey_number: parsedJersey,
          photo: playerPhoto,
          image_path: playerPhoto,
          ...(resolvedRemark !== undefined ? { transfer_remark: resolvedRemark } : {}),
          ...(acknowledgeLetter !== undefined ? { acknowledge_letter: acknowledgeLetter || null } : {}),
          status: 'ACTIVE',
          team_membership_history: [
            ...(previousTeamId
              ? [{
                  team_id: previousTeamId,
                  team_name: previousTeamName || '',
                  role: resolvedRole,
                  joined_at: now,
                  left_at: now,
                  is_current: false
                }]
              : []),
            {
              team_id: resolvedTeamId,
              team_name: resolvedTeamName,
              role: resolvedRole,
              joined_at: now,
              left_at: null,
              is_current: true
            }
          ]
        });
      }

      // 4. Sync User collection if player has a User account
      if (userDoc) {
        userDoc.player_details = userDoc.player_details || {};
        userDoc.player_details.team_id = resolvedTeamId;
        userDoc.player_details.team_name = resolvedTeamName;
        userDoc.player_details.club_choice = resolvedTeamName;
        if (resolvedRemark !== undefined) userDoc.player_details.transfer_remark = resolvedRemark;
        if (acknowledgeLetter !== undefined) userDoc.player_details.acknowledge_letter = acknowledgeLetter || null;
        userDoc.markModified('player_details');
        await userDoc.save();
      }

      // 5. Sync TeamPlayer collection if records exist
      if (db.models.TeamPlayer) {
        const tpFilter = lookupEmail
          ? { $or: [{ id: canonicalPlayerId }, { player_email: lookupEmail }] }
          : { id: canonicalPlayerId };
        await db.models.TeamPlayer.updateMany(tpFilter, { $set: { team_id: resolvedTeamId } });
      }

      // 6. Shift player across TeamRegistration squads (remove from old team, add to target team)
      const allRegsWithPlayer = await db.models.TeamRegistration.find({
        $or: [
          { 'players.player_id': canonicalPlayerId },
          { 'players.id': canonicalPlayerId },
          ...(lookupEmail ? [{ 'players.email': lookupEmail }] : [])
        ]
      });

      for (const oldReg of allRegsWithPlayer) {
        if (String(oldReg.id) === String(resolvedTeamId)) continue;
        const filteredPlayers = (oldReg.players || []).filter((p) => {
          const pEmail = p.email ? String(p.email).trim().toLowerCase() : '';
          const pId = String(p.player_id || p.id || '');
          const matchesId = pId === canonicalPlayerId;
          const matchesEmail = lookupEmail && pEmail === lookupEmail;
          return !matchesId && !matchesEmail;
        });
        await db.models.TeamRegistration.updateOne(
          { _id: oldReg._id },
          { $set: { players: filteredPlayers, squad_count: filteredPlayers.length } },
          { runValidators: false }
        );
      }

      if (targetReg) {
        const currentPlayers = Array.isArray(targetReg.players) ? [...targetReg.players] : [];
        const existingIdx = currentPlayers.findIndex((p) => {
          const pEmail = p.email ? String(p.email).trim().toLowerCase() : '';
          const pId = String(p.player_id || p.id || '');
          return pId === canonicalPlayerId || (lookupEmail && pEmail === lookupEmail);
        });

        const regEntry = {
          player_id: canonicalPlayerId,
          jersey_number: parsedJersey,
          name: playerName,
          email: playerEmail,
          phone: playerPhone,
          mobile: playerPhone,
          role: resolvedRole,
          photo: playerPhoto,
          image_path: playerPhoto,
          status: 'ACTIVE'
        };

        if (existingIdx !== -1) {
          const existingPlain = currentPlayers[existingIdx]?.toObject
            ? currentPlayers[existingIdx].toObject()
            : currentPlayers[existingIdx];
          currentPlayers[existingIdx] = { ...existingPlain, ...regEntry };
        } else {
          currentPlayers.push(regEntry);
        }
        await db.models.TeamRegistration.updateOne(
          { _id: targetReg._id },
          { $set: { players: currentPlayers, squad_count: currentPlayers.length } },
          { runValidators: false }
        );
      }

      // 7. Record SuperAdminNotification for audit trail
      if (db.models.SuperAdminNotification) {
        try {
          const actorEmail = req.adminUser?.email || 'admin';
          const isShift = Boolean(previousTeamId && String(previousTeamId) !== String(resolvedTeamId));
          await db.models.SuperAdminNotification.create({
            id: `SAN-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
            action: isShift ? 'PLAYER_SHIFTED' : 'PLAYER_ASSIGNED',
            entity_type: 'PLAYER',
            entity_id: canonicalPlayerId,
            entity_name: playerName,
            actor_email: actorEmail,
            actor_role: req.adminUser?.is_super_admin ? 'SUPER_ADMIN' : 'ADMIN',
            message: isShift
              ? `${playerName} shifted from ${previousTeamName || previousTeamId} to ${resolvedTeamName}`
              : `${playerName} assigned to ${resolvedTeamName}`,
            details: {
              playerId: canonicalPlayerId,
              previousTeamId,
              previousTeamName,
              teamId: resolvedTeamId,
              teamName: resolvedTeamName
            }
          });
        } catch (_notifErr) {
          // Non-fatal notification error
        }
      }

      const isShift = Boolean(previousTeamId && String(previousTeamId) !== String(resolvedTeamId));
      return res.status(200).json({
        success: true,
        message: isShift
          ? `${playerName} shifted from ${previousTeamName || 'previous team'} to ${resolvedTeamName}.`
          : `${playerName} assigned to ${resolvedTeamName}.`,
        assignment: {
          playerId: canonicalPlayerId,
          playerName,
          previousTeamId,
          previousTeamName,
          teamId: resolvedTeamId,
          teamName: resolvedTeamName,
          role: resolvedRole,
          jerseyNumber: parsedJersey
        }
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }
}

module.exports = new AdminDashboardController();
