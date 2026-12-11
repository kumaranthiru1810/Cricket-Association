/**
 * teamRoutes.js
 *
 * Express routes for Team Registration, Login, Email Verification, and Profile.
 */

const express = require('express');
const router = express.Router();
const teamService = require('../services/teamService');
const scorerService = require('../services/scorerService');
const { requireTeamAuth, requireAdminAuth } = require('../middleware/authMiddleware');
const { uploadLogo, processImageUpload } = require('../middleware/uploadMiddleware');
const { sendListResponse } = require('../utils/responseHelper');

// ──────────────────────────────────────────────
// PUBLIC ROUTES (no auth required)
// ──────────────────────────────────────────────

/**
 * GET /api/team/districts
 * Fetch all available districts for the registration form
 */
router.get('/districts', async (req, res) => {
  try {
    const districts = await teamService.getDistricts();
    return sendListResponse(res, districts, { districts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/team/register
 * Register a new team account
 * Body: { teamName, districtId, captainName, phone, email, password }
 */
const { registerRateLimiter, authRateLimiter } = require('../middleware/securityMiddleware');

router.post('/register', registerRateLimiter, async (req, res) => {
  try {
    const { teamName, districtId, captainName, phone, email, password, players } = req.body;
    const result = await teamService.registerTeam({ teamName, districtId, captainName, phone, email, password, players });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * POST /api/team/verify-email
 * Verify email using the token received after registration
 * Body: { token }
 */
router.post('/verify-email', async (req, res) => {
  try {
    const { token } = req.body;
    const result = await teamService.verifyEmail(token);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

const authController = require('../controllers/authController');

/**
 * POST /api/team/login
 * Team login endpoint
 * Body: { email, password }
 */
router.post('/login', authRateLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;
    const result = await teamService.loginTeam({ email, password });
    if (result && result.token) {
      authController.setAuthCookies(res, result.token);
    }
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(401).json({ error: err.message });
  }
});

// ──────────────────────────────────────────────
// ──────────────────────────────────────────────
// DYNAMIC TEAM STATS CALCULATION HELPER
// ──────────────────────────────────────────────
async function calculateTeamStatistics(db, teamDoc, teamReg, reqUser, reqTeam) {
  const teamIds = new Set(
    [teamDoc?.id, teamDoc?.team_id, teamReg?.id, reqTeam?.id, reqUser?.teamId, reqUser?.team_id]
      .filter(Boolean)
      .map(id => String(id).trim())
  );
  const teamId = teamDoc?.id || teamDoc?.team_id || teamReg?.id || reqTeam?.id || reqUser?.teamId || reqUser?.team_id;
  const teamName = teamDoc?.name || teamDoc?.team_name || teamReg?.team_name || reqTeam?.name || '';
  const teamNameLower = teamName.toLowerCase().trim();

  const defaultZeroStats = {
    matches: 0,
    matchesPlayed: 0,
    won: 0,
    matchesWon: 0,
    lost: 0,
    matchesLost: 0,
    tied: 0,
    matchesTied: 0,
    winRate: 0,
    totalRunsScored: 0,
    totalWicketsTaken: 0,
    highestScore: 0,
    lowestScore: 0,
    points: 0,
    nrr: teamDoc?.stats?.nrr || 0.0
  };

  if (!teamId && !teamNameLower) {
    return defaultZeroStats;
  }

  // Fetch all matches from DB
  const allMatches = await db.models.Match.find({}).lean();
  if (!allMatches || allMatches.length === 0) {
    return defaultZeroStats;
  }

  // Filter matches involving this team
  const myMatches = allMatches.filter(m => {
    if (teamIds.has(String(m.team_a_id || '').trim()) || teamIds.has(String(m.team_b_id || '').trim())) return true;
    const tA = (m.team_a_name || '').toLowerCase();
    const tB = (m.team_b_name || '').toLowerCase();
    return teamNameLower && (tA.includes(teamNameLower) || tB.includes(teamNameLower));
  });

  const completedMatches = myMatches.filter(m => {
    const st = (m.status || '').toUpperCase();
    return st === 'COMPLETED' || st === 'FINISHED';
  });

  if (completedMatches.length === 0) {
    return defaultZeroStats;
  }

  const matchIds = completedMatches.map(m => m.id);
  const allInnings = await db.models.Innings.find({ match_id: { $in: matchIds } }).lean();

  const inningsByMatch = {};
  (allInnings || []).forEach(inn => {
    if (!inningsByMatch[inn.match_id]) inningsByMatch[inn.match_id] = [];
    inningsByMatch[inn.match_id].push(inn);
  });

  let matchesWon = 0;
  let matchesLost = 0;
  let matchesTied = 0;
  let totalRunsScored = 0;
  let totalWicketsTaken = 0;
  let highestScore = 0;
  let lowestScore = 0;

  for (const m of completedMatches) {
    const matchInns = inningsByMatch[m.id] || [];
    const isTeamA = (teamId && m.team_a_id === teamId) || (teamNameLower && (m.team_a_name || '').toLowerCase().includes(teamNameLower));
    const isTeamB = (teamId && m.team_b_id === teamId) || (teamNameLower && (m.team_b_name || '').toLowerCase().includes(teamNameLower));

    // Calculate runs and wickets from innings
    matchInns.forEach(inn => {
      const innBattingIsMe = (teamId && inn.batting_team_id === teamId) ||
        (isTeamA && inn.innings_number === 1 && m.toss_decision === 'BAT' && m.toss_winner_id === m.team_a_id) ||
        (isTeamA && inn.batting_team_id === m.team_a_id) ||
        (isTeamB && inn.batting_team_id === m.team_b_id);

      if (innBattingIsMe) {
        const runs = inn.total_runs || 0;
        totalRunsScored += runs;
        if (runs > highestScore) highestScore = runs;
        if (lowestScore === 0 || runs < lowestScore) lowestScore = runs;
      } else {
        totalWicketsTaken += (inn.wickets || 0);
      }
    });

    // Check match winner
    const resSummary = (m.result_summary || '').toLowerCase();
    const teamAName = (m.team_a_name || '').toLowerCase();
    const teamBName = (m.team_b_name || '').toLowerCase();

    let didWin = false;
    let didLose = false;
    let didTie = false;

    if (m.winner_id) {
      if (teamIds.has(String(m.winner_id).trim())) didWin = true;
      else didLose = true;
    } else if (resSummary.includes('tied') || resSummary.includes('match tied')) {
      didTie = true;
    } else if (teamNameLower && resSummary.includes(teamNameLower) && resSummary.includes('won')) {
      didWin = true;
    } else if (isTeamA && teamAName && resSummary.includes(teamAName) && resSummary.includes('won')) {
      didWin = true;
    } else if (isTeamB && teamBName && resSummary.includes(teamBName) && resSummary.includes('won')) {
      didWin = true;
    } else if (resSummary.includes('won')) {
      didLose = true;
    } else {
      // Compare innings runs
      const inn1 = matchInns.find(i => i.innings_number === 1);
      const inn2 = matchInns.find(i => i.innings_number === 2);
      if (inn1 && inn2) {
        if (inn1.total_runs === inn2.total_runs) {
          didTie = true;
        } else {
          const inn1IsMe = (teamId && inn1.batting_team_id === teamId) || (isTeamA && inn1.batting_team_id === m.team_a_id);
          const meRuns = inn1IsMe ? inn1.total_runs : inn2.total_runs;
          const oppRuns = inn1IsMe ? inn2.total_runs : inn1.total_runs;
          if (meRuns > oppRuns) didWin = true;
          else didLose = true;
        }
      }
    }

    if (didWin) matchesWon++;
    else if (didLose) matchesLost++;
    else if (didTie) matchesTied++;
  }

  const matchesPlayed = completedMatches.length;
  const winRate = matchesPlayed > 0 ? Number(((matchesWon / matchesPlayed) * 100).toFixed(1)) : 0;

  return {
    matches: matchesPlayed,
    matchesPlayed,
    won: matchesWon,
    matchesWon,
    lost: matchesLost,
    matchesLost,
    tied: matchesTied,
    matchesTied,
    winRate,
    totalRunsScored,
    totalWicketsTaken,
    highestScore,
    lowestScore,
    points: (matchesWon * 4) + (matchesTied * 2),
    nrr: teamDoc?.stats?.nrr || 0.0
  };
}

// PROTECTED TEAM ROUTES (JWT required)
// ──────────────────────────────────────────────

function getNextLogoChangeDate(lastUpdatedAt) {
  if (!lastUpdatedAt) return null;
  const d = new Date(lastUpdatedAt);
  if (Number.isNaN(d.getTime())) return null;
  const targetMonth = d.getMonth() + 1;
  const next = new Date(d);
  next.setMonth(targetMonth);
  if (next.getMonth() !== targetMonth % 12) {
    next.setDate(0);
  }
  next.setHours(0, 0, 0, 0);
  return next;
}

function canChangeTeamLogo(lastUpdatedAt, now = new Date()) {
  const nextAllowedAt = getNextLogoChangeDate(lastUpdatedAt);
  if (!nextAllowedAt) {
    return { allowed: true, nextAllowedAt: null };
  }
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return {
    allowed: today.getTime() >= nextAllowedAt.getTime(),
    nextAllowedAt
  };
}

function formatLogoDate(date) {
  if (!date) return '';
  return new Date(date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * GET /api/team/profile
 * Get the logged-in team's profile from MongoDB
 */
router.get('/profile', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const teamId = req.team?.id || req.user?.teamId || 'TM-01';
    let team = await db.models.Team.findOne({
      $or: [
        { id: teamId },
        { team_id: teamId },
        ...(req.user?.email ? [{ coach_email: req.user.email.toLowerCase() }] : []),
        ...(req.team?.name ? [{ name: { $regex: req.team.name, $options: 'i' } }] : [])
      ]
    }).lean();

    let teamReg = null;
    const coachEmail = (team?.coach_email || req.team?.coachEmail || req.user?.email || '').toLowerCase().trim();
    if (coachEmail) {
      teamReg = await db.models.TeamRegistration.findOne({ coach_email: coachEmail }).lean();
    }
    if (!teamReg && (team?.id || teamId)) {
      teamReg = await db.models.TeamRegistration.findOne({
        $or: [{ id: team?.id || teamId }, { team_name: team?.name }]
      }).lean();
    }

    const image = team?.photo || team?.logo || team?.image_path || teamReg?.photo || teamReg?.logo || teamReg?.image_path || req.user?.photo || null;
    const logoUpdatedAt = team?.logo_updated_at || teamReg?.logo_updated_at || null;
    const logoEligibility = canChangeTeamLogo(logoUpdatedAt);

    const profile = {
      id: team?.id || teamReg?.id || teamId,
      teamId: team?.id || teamReg?.id || teamId,
      name: team?.name || teamReg?.team_name || req.team?.name || 'Virudhunagar Spartans',
      teamName: team?.name || teamReg?.team_name || req.team?.name || 'Virudhunagar Spartans',
      shortName: team?.short_name || 'VND',
      city: team?.city || teamReg?.city || 'Virudhunagar',
      taluk: team?.taluk || teamReg?.taluk || 'Virudhunagar',
      coachName: team?.coach_name || teamReg?.coach_name || req.user?.name || 'Coach',
      coachPhone:
        team?.phone ||
        team?.coach_phone ||
        team?.coach_mobile ||
        team?.mobile ||
        teamReg?.coach_phone ||
        teamReg?.coach_mobile ||
        teamReg?.phone ||
        teamReg?.mobile ||
        req.user?.mobile ||
        req.user?.phone ||
        '',
      coachEmail: coachEmail,
      captain: team?.captain || teamReg?.captain || '',
      viceCaptain: team?.vice_captain || teamReg?.vice_captain || '',
      status: team?.status || teamReg?.status || 'APPROVED',
      homeGround: team?.home_ground || 'Kamarajar Stadium Sports Complex, Virudhunagar',
      certification: team?.certification || 'BCCI / TNCA Level 2 Certified',
      photo: image,
      logo: image,
      image_path: image,
      image: image,
      logoUpdatedAt,
      canChangeLogo: logoEligibility.allowed,
      nextLogoChangeAt: logoEligibility.nextAllowedAt,
      stats: await calculateTeamStatistics(db, team, teamReg, req.user, req.team)
    };
    res.json({ success: true, profile, team: profile });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/team/profile
 * Update allowed team profile fields including direct photo/logo in MongoDB
 */
router.put('/profile', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const teamId = req.team?.id || req.user?.teamId || 'TM-01';
    const coachEmail = (req.user?.email || req.team?.coachEmail || '').toLowerCase().trim();
    const { coachName, inchargeName, coachPhone, homeGround, captain, viceCaptain, certification, photo, logo, teamLogo, image_path, image } = req.body;
    const rawInchargeName = coachName !== undefined ? coachName : inchargeName;

    const img = photo !== undefined ? photo : (logo !== undefined ? logo : (teamLogo !== undefined ? teamLogo : (image_path !== undefined ? image_path : image)));

    const teamLookupQuery = {
      $or: [
        { id: teamId },
        { team_id: teamId },
        ...(coachEmail ? [{ coach_email: coachEmail }] : []),
        ...(req.team?.name ? [{ name: { $regex: new RegExp(`^${req.team.name}$`, 'i') } }] : [])
      ]
    };
    const existingTeam = await db.models.Team.findOne(teamLookupQuery).lean();
    const existingReg = await db.models.TeamRegistration.findOne({
      $or: [
        { id: teamId },
        ...(coachEmail ? [{ coach_email: coachEmail }] : []),
        ...(req.team?.name ? [{ team_name: { $regex: new RegExp(`^${req.team.name}$`, 'i') } }] : [])
      ]
    }).lean();

    const existingImg = existingTeam?.photo || existingTeam?.logo || existingTeam?.image_path || existingReg?.photo || existingReg?.logo || existingReg?.image_path || null;
    const existingLogoUpdatedAt = existingTeam?.logo_updated_at || existingReg?.logo_updated_at || null;

    const updates = {};
    if (rawInchargeName !== undefined && String(rawInchargeName).trim()) {
      updates.coach_name = String(rawInchargeName).trim();
    }
    if (coachPhone !== undefined) {
      updates.phone = coachPhone;
      updates.coach_phone = coachPhone;
    }
    if (homeGround !== undefined) updates.home_ground = homeGround;
    if (captain !== undefined) updates.captain = captain;
    if (viceCaptain !== undefined) updates.vice_captain = viceCaptain;
    if (certification !== undefined) updates.certification = certification;

    let logoUpdatedNow = null;
    if (img !== undefined) {
      const cleanImg = img ? String(img).trim() : null;
      const isDeletingLogo = cleanImg === null;
      const isLogoChanged = cleanImg !== (existingImg ? String(existingImg).trim() : null);

      if (isLogoChanged && !isDeletingLogo) {
        const eligibility = canChangeTeamLogo(existingLogoUpdatedAt);
        if (!eligibility.allowed) {
          return res.status(403).json({
            success: false,
            code: 'LOGO_MONTHLY_LIMIT',
            nextLogoChangeAt: eligibility.nextAllowedAt,
            error: `Team logo can only be changed once a month. Next change allowed on ${formatLogoDate(eligibility.nextAllowedAt)}. You can still delete your current logo.`
          });
        }
        logoUpdatedNow = new Date();
        updates.logo_updated_at = logoUpdatedNow;
      }

      updates.photo = cleanImg;
      updates.logo = cleanImg;
      updates.image_path = cleanImg;
    }

    let updated = await db.models.Team.findOneAndUpdate(
      {
        $or: [
          { id: teamId },
          { team_id: teamId },
          ...(coachEmail ? [{ coach_email: coachEmail }] : [])
        ]
      },
      { $set: updates },
      { new: true }
    ).lean();

    if (!updated && req.team?.name) {
      updated = await db.models.Team.findOneAndUpdate(
        { name: { $regex: new RegExp(`^${req.team.name}$`, 'i') } },
        { $set: updates },
        { new: true }
      ).lean();
    }

    // Also synchronize into TeamRegistration collection
    const regUpdates = {};
    if (updates.coach_name !== undefined) regUpdates.coach_name = updates.coach_name;
    if (coachPhone !== undefined) {
      regUpdates.phone = coachPhone;
      regUpdates.coach_phone = coachPhone;
      regUpdates.coach_mobile = coachPhone;
    }
    if (captain !== undefined) regUpdates.captain = captain;
    if (img !== undefined) {
      regUpdates.photo = updates.photo;
      regUpdates.logo = updates.logo;
      regUpdates.image_path = updates.image_path;
      if (logoUpdatedNow) {
        regUpdates.logo_updated_at = logoUpdatedNow;
      }
    }
    if (Object.keys(regUpdates).length > 0) {
      await db.models.TeamRegistration.updateMany(
        {
          $or: [
            { id: teamId },
            ...(coachEmail ? [{ coach_email: coachEmail }] : []),
            ...(req.team?.name ? [{ team_name: { $regex: new RegExp(`^${req.team.name}$`, 'i') } }] : [])
          ]
        },
        { $set: regUpdates }
      );
    }

    // Also synchronize into User collection for coach account
    if (coachEmail && (img !== undefined || updates.coach_name !== undefined || coachPhone !== undefined)) {
      const userSet = {};
      if (img !== undefined) {
        userSet.photo = updates.photo;
        userSet.image_path = updates.image_path;
      }
      if (coachPhone !== undefined) userSet.mobile = coachPhone || undefined;
      if (updates.coach_name !== undefined) userSet.name = updates.coach_name;
      if (Object.keys(userSet).length > 0) {
        await db.models.User.updateMany(
          { email: coachEmail },
          { $set: userSet }
        );
      }
    }

    const finalLogoUpdatedAt = logoUpdatedNow || updated?.logo_updated_at || existingLogoUpdatedAt || null;
    const finalEligibility = canChangeTeamLogo(finalLogoUpdatedAt);

    res.json({
      success: true,
      message: 'Team profile and logo updated successfully.',
      team: updated,
      profile: {
        ...(updated || {}),
        coachName: updated?.coach_name || updates.coach_name || existingTeam?.coach_name || existingReg?.coach_name || '',
        photo: updates.photo !== undefined ? updates.photo : existingImg,
        logo: updates.logo !== undefined ? updates.logo : existingImg,
        image_path: updates.image_path !== undefined ? updates.image_path : existingImg,
        logoUpdatedAt: finalLogoUpdatedAt,
        canChangeLogo: finalEligibility.allowed,
        nextLogoChangeAt: finalEligibility.nextAllowedAt
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/team/upload-photo
 * Direct upload/update for Team logo / crest photo
 */
router.post('/upload-photo', requireTeamAuth, uploadLogo, processImageUpload, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const photo = req.fileUrl || req.body?.photo || req.body?.logo || req.body?.image || req.body?.image_path || req.body?.teamLogo;
    const teamId = req.team?.id || req.user?.teamId || 'TM-01';
    const coachEmail = (req.user?.email || req.team?.coachEmail || '').toLowerCase().trim();
    const cleanImg = photo ? String(photo).trim() : null;

    const existingTeam = await db.models.Team.findOne({
      $or: [
        { id: teamId },
        { team_id: teamId },
        ...(coachEmail ? [{ coach_email: coachEmail }] : [])
      ]
    }).lean();
    const existingReg = await db.models.TeamRegistration.findOne({
      $or: [
        { id: teamId },
        ...(coachEmail ? [{ coach_email: coachEmail }] : [])
      ]
    }).lean();
    const existingImg = existingTeam?.photo || existingTeam?.logo || existingTeam?.image_path || existingReg?.photo || existingReg?.logo || existingReg?.image_path || null;
    const existingLogoUpdatedAt = existingTeam?.logo_updated_at || existingReg?.logo_updated_at || null;
    const isDeletingLogo = cleanImg === null;
    const isLogoChanged = cleanImg !== (existingImg ? String(existingImg).trim() : null);

    let logoUpdatedNow = null;
    if (isLogoChanged && !isDeletingLogo) {
      const eligibility = canChangeTeamLogo(existingLogoUpdatedAt);
      if (!eligibility.allowed) {
        return res.status(403).json({
          success: false,
          code: 'LOGO_MONTHLY_LIMIT',
          nextLogoChangeAt: eligibility.nextAllowedAt,
          error: `Team logo can only be changed once a month. Next change allowed on ${formatLogoDate(eligibility.nextAllowedAt)}. You can still delete your current logo.`
        });
      }
      logoUpdatedNow = new Date();
    }

    const updates = { photo: cleanImg, logo: cleanImg, image_path: cleanImg };
    if (logoUpdatedNow) {
      updates.logo_updated_at = logoUpdatedNow;
    }

    const updated = await db.models.Team.findOneAndUpdate(
      {
        $or: [
          { id: teamId },
          { team_id: teamId },
          ...(coachEmail ? [{ coach_email: coachEmail }] : [])
        ]
      },
      { $set: updates },
      { new: true }
    ).lean();

    await db.models.TeamRegistration.updateMany(
      {
        $or: [
          { id: teamId },
          ...(coachEmail ? [{ coach_email: coachEmail }] : [])
        ]
      },
      { $set: updates }
    );

    if (coachEmail) {
      await db.models.User.updateMany(
        { email: coachEmail },
        { $set: { photo: cleanImg, image_path: cleanImg } }
      );
    }

    const finalLogoUpdatedAt = logoUpdatedNow || updated?.logo_updated_at || existingLogoUpdatedAt || null;
    const finalEligibility = canChangeTeamLogo(finalLogoUpdatedAt);

    res.json({
      success: true,
      message: 'Team photo uploaded successfully!',
      photo: cleanImg,
      logo: cleanImg,
      logoUpdatedAt: finalLogoUpdatedAt,
      canChangeLogo: finalEligibility.allowed,
      nextLogoChangeAt: finalEligibility.nextAllowedAt,
      team: updated
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/team/squad
 * Full official roster from MongoDB
 */
router.get('/squad', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const teamId = req.team?.id || req.user?.teamId || 'TM-01';
    const teamDoc = await db.models.Team.findOne({ $or: [{ id: teamId }, { team_id: teamId }] }).lean();
    const teamName = teamDoc?.name || req.team?.name || '';
    const coachEmail = (req.team?.coachEmail || req.user?.coachEmail || req.user?.email || '').toLowerCase().trim();

    const teamReg = await db.models.TeamRegistration.findOne({
      $or: [
        { id: teamId },
        ...(teamDoc?.id ? [{ id: teamDoc.id }] : []),
        ...(coachEmail ? [{ coach_email: coachEmail }, { coachEmail: coachEmail }] : []),
        ...(teamName ? [{ team_name: new RegExp(`^${teamName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] : [])
      ]
    }).lean();

    const candidateTeamIds = [...new Set([teamId, teamDoc?.id, teamDoc?.team_id, teamReg?.id].filter(Boolean))];
    const directPlayers = await db.models.Player.find({
      $or: [
        { team_id: { $in: candidateTeamIds } },
        ...(teamName ? [{
          $and: [
            { $or: [{ team_id: null }, { team_id: '' }, { team_id: { $exists: false } }] },
            { club_choice: new RegExp(`^${teamName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
          ]
        }] : [])
      ],
      status: { $nin: ['DELETED', 'REJECTED'] }
    }).lean();

    // Merge TeamRegistration.players without duplicating players already in Player collection
    const mergedMap = new Map();
    const seenEmails = new Set();
    const seenIds = new Set();

    for (const p of directPlayers || []) {
      const pEmail = (p.email || '').toLowerCase().trim();
      const pId = p.id || (p._id ? String(p._id) : '');
      const key = pEmail || pId;
      if (!key || (pEmail && seenEmails.has(pEmail)) || (pId && seenIds.has(pId))) continue;
      if (pEmail) seenEmails.add(pEmail);
      if (pId) seenIds.add(pId);
      mergedMap.set(key, p);
    }

    if (teamReg && Array.isArray(teamReg.players) && teamReg.players.length > 0) {
      teamReg.players.forEach((rp, idx) => {
        const pEmail = (rp.email || '').toLowerCase().trim();
        const pId = rp.player_id || rp.id || (rp._id ? String(rp._id) : `PL-${teamReg.id}-${idx + 1}`);
        const key = pEmail || pId;
        if (!key || (pEmail && seenEmails.has(pEmail)) || (pId && seenIds.has(pId))) return;
        if (pEmail) seenEmails.add(pEmail);
        if (pId) seenIds.add(pId);
        mergedMap.set(key, {
          id: pId,
          associationPlayerId: rp.associationPlayerId || null,
          name: rp.name,
          email: rp.email,
          role: rp.role || 'All-Rounder',
          jersey_number: rp.jersey_number || rp.jerseyNumber || (idx + 1),
          batting_style: rp.batting_style || rp.battingStyle || 'Right Hand Bat',
          bowling_style: rp.bowling_style || rp.bowlingStyle || 'Right Arm Medium',
          mobile: rp.mobile || rp.phone || '',
          photo: rp.photo || rp.image_path || null,
          image_path: rp.image_path || rp.photo || null,
          status: rp.status || 'ACTIVE',
          stats: rp.stats || { runs: 0, balls: 0, wickets: 0 }
        });
      });
    }

    const players = Array.from(mergedMap.values());

    // Pre-fetch player and user photos, canonical IDs & associationPlayerIds
    const emailsToFetch = players
      .map(p => (p.email || '').toLowerCase().trim())
      .filter(Boolean);

    let photoMap = {};
    let idMap = {};
    let assocIdMap = {};
    let userDetailsMap = {};
    let directPlayerMap = {};
    if (emailsToFetch.length > 0) {
      try {
        const [directPList, uList] = await Promise.all([
          db.models.Player.find({ email: { $in: emailsToFetch } }, 'id associationPlayerId email photo image_path created_at createdAt').lean(),
          db.models.User.find({ email: { $in: emailsToFetch } }, 'id associationPlayerId email photo image_path aadhaar aadhaar_number created_at createdAt player_details').lean()
        ]);
        (uList || []).forEach(u => {
          const e = (u.email || '').toLowerCase();
          const img = u.photo || u.image_path || u.player_details?.photo || u.player_details?.image_path;
          if (e && img && !photoMap[e]) photoMap[e] = img;
          if (e && u.id) idMap[e] = u.id;
          if (e && u.associationPlayerId) assocIdMap[e] = u.associationPlayerId;
          if (e) userDetailsMap[e] = u;
        });
        (directPList || []).forEach(dp => {
          const e = (dp.email || '').toLowerCase();
          const img = dp.photo || dp.image_path;
          if (e && img) photoMap[e] = img;
          if (e && dp.id) idMap[e] = dp.id;
          if (e && dp.associationPlayerId && !assocIdMap[e]) assocIdMap[e] = dp.associationPlayerId;
          if (e) directPlayerMap[e] = dp;
        });
      } catch (_e) { }
    }

    const capName = String(teamDoc?.captain || teamReg?.captain || '').trim().toLowerCase();
    const vcName = String(teamDoc?.vice_captain || teamReg?.vice_captain || '').trim().toLowerCase();

    const squad = players.map((p, idx) => {
      const pEmail = (p.email || '').toLowerCase().trim();
      const u = userDetailsMap[pEmail] || null;
      const dp = directPlayerMap[pEmail] || null;
      const resolvedPhoto = p.photo || p.image_path || photoMap[pEmail] || null;
      const resolvedId = idMap[pEmail] || p.id || (p._id ? String(p._id) : `PL-${idx + 1}`);
      const resolvedAssocId = p.associationPlayerId || assocIdMap[pEmail] || null;
      const pNameLower = String(p.name || '').trim().toLowerCase();
      const createdAtVal = p.created_at || p.createdAt || dp?.created_at || dp?.createdAt || u?.created_at || u?.createdAt || null;
      return {
        id: resolvedId,
        playerId: resolvedId,
        associationPlayerId: resolvedAssocId,
        name: p.name,
        email: p.email,
        role: p.role,
        jerseyNumber: p.jersey_number || p.jerseyNumber || (idx + 1),
        battingStyle: (() => {
          const bh = String(u?.player_details?.batter_hand || p.batter_hand || p.batterHand || '').trim().toUpperCase();
          if (bh === 'LH' || bh === 'LHB' || bh.includes('LEFT')) return 'Left-Handed Batsman';
          if (bh === 'RH' || bh === 'RHB' || bh.includes('RIGHT')) return 'Right-Handed Batsman';
          return p.batting_style || p.battingStyle || '';
        })(),
        bowlingStyle: p.bowling_style || p.bowlingStyle || 'None',
        mobile: p.mobile || p.phone || '',
        aadhaar: u?.aadhaar || u?.aadhaar_number || u?.player_details?.aadhaar || '',
        player_details: u?.player_details || {},
        created_at: createdAtVal,
        photo: resolvedPhoto,
        image_path: resolvedPhoto,
        image: resolvedPhoto,
        isCaptain: Boolean(p.isCaptain || (capName && pNameLower === capName)),
        isViceCaptain: Boolean(p.isViceCaptain || (vcName && pNameLower === vcName)),
        status: p.status === 'ACTIVE' ? 'Verified' : (p.status || 'Verified'),
        stats: p.stats || { runs: 0, balls: 0, wickets: 0 }
      };
    });

    // Show newly added players first
    squad.sort((a, b) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      if (tb !== ta) return tb - ta;
      return 0;
    });

    return sendListResponse(res, squad, { squad });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/team/matches
 * Retrieve upcoming, live, and past matches with dynamic live scores from MongoDB
 */
router.get('/matches', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const teamId = req.team?.id || req.user?.teamId || 'TM-01';
    const coachEmailLower = (req.team?.coachEmail || req.user?.email || '').toLowerCase().trim();
    const reqTeamNameLower = (req.team?.name || '').toLowerCase().trim();

    const [allTeams, teamRegs, tournaments, matches] = await Promise.all([
      db.models.Team.find({}).lean(),
      db.models.TeamRegistration ? db.models.TeamRegistration.find({}).lean() : [],
      db.models.Tournament.find({}).lean(),
      db.models.Match.find({}).sort({ match_date: -1, created_at: -1 }).lean()
    ]);

    const teamMap = {};
    allTeams.forEach(t => { teamMap[t.id] = t; });
    (teamRegs || []).forEach(r => {
      if (!teamMap[r.id]) {
        teamMap[r.id] = { id: r.id, name: r.team_name, short_name: r.short_name || r.team_name, coach_email: r.coach_email };
      }
    });

    // Collect all alias IDs and names for the logged-in team across both Team and TeamRegistration
    const aliasTeamIds = new Set([teamId].filter(Boolean));
    const aliasTeamNames = new Set();
    if (reqTeamNameLower && reqTeamNameLower !== 'team') {
      aliasTeamNames.add(reqTeamNameLower);
    }

    const addAliasFromTeam = (id, name) => {
      if (id) aliasTeamIds.add(id);
      const n = (name || '').toLowerCase().trim();
      if (n && n !== 'team') aliasTeamNames.add(n);
    };

    allTeams.forEach(t => {
      const tName = (t.name || '').toLowerCase().trim();
      const tEmail = (t.coach_email || '').toLowerCase().trim();
      if (t.id === teamId || (coachEmailLower && tEmail === coachEmailLower) || (tName && aliasTeamNames.has(tName))) {
        addAliasFromTeam(t.id, t.name);
      }
    });

    (teamRegs || []).forEach(r => {
      const rName = (r.team_name || '').toLowerCase().trim();
      const rEmail = (r.coach_email || '').toLowerCase().trim();
      if (r.id === teamId || (coachEmailLower && rEmail === coachEmailLower) || (rName && aliasTeamNames.has(rName))) {
        addAliasFromTeam(r.id, r.team_name);
      }
    });

    // Second pass in case a registration matched by email and gave us the canonical name
    allTeams.forEach(t => {
      const tName = (t.name || '').toLowerCase().trim();
      if (tName && aliasTeamNames.has(tName)) {
        addAliasFromTeam(t.id, t.name);
      }
    });

    const teamNameLower = Array.from(aliasTeamNames)[0] || reqTeamNameLower;

    const tourMap = {};
    tournaments.forEach(t => { tourMap[t.id] = t; });

    // Filter matches involving this team (checking all alias IDs and names)
    const myMatches = matches.filter(m => {
      if (aliasTeamIds.has(m.team_a_id) || aliasTeamIds.has(m.team_b_id)) return true;
      const tA = (teamMap[m.team_a_id]?.name || m.team_a_name || '').toLowerCase().trim();
      const tB = (teamMap[m.team_b_id]?.name || m.team_b_name || '').toLowerCase().trim();
      if (aliasTeamNames.has(tA) || aliasTeamNames.has(tB)) return true;
      return Array.from(aliasTeamNames).some(n => n && ((tA && (tA.includes(n) || n.includes(tA))) || (tB && (tB.includes(n) || n.includes(tB)))));
    });

    const formattedMatches = await Promise.all(myMatches.map(async (m) => {
      const teamA = teamMap[m.team_a_id] || { id: m.team_a_id, name: m.team_a_name || 'Virudhunagar Spartans', short_name: m.team_a_short || 'VND' };
      const teamB = teamMap[m.team_b_id] || { id: m.team_b_id, name: m.team_b_name || 'Rajapalayam Royals', short_name: m.team_b_short || 'RPY' };
      const statusUpper = (m.status || 'SCHEDULED').toUpperCase();
      const isLive = statusUpper === 'LIVE' || statusUpper === 'INNINGS_BREAK';
      const isCompleted = statusUpper === 'COMPLETED' || statusUpper === 'FINISHED';

      // Dynamically get live score from Innings in MongoDB
      let scoreA = null;
      let scoreB = null;
      const inns = await db.models.Innings.find({ match_id: m.id }).sort({ innings_number: 1 }).lean();
      if (inns && inns.length > 0) {
        inns.forEach(inn => {
          const str = `${inn.total_runs}/${inn.wickets} (${inn.overs}.${inn.balls} ov)`;
          if (inn.batting_team_id === m.team_a_id) scoreA = str;
          else if (inn.batting_team_id === m.team_b_id) scoreB = str;
        });
      }

      const teamANameLower = (teamA.name || '').toLowerCase().trim();
      const isCurrentTeamA = aliasTeamIds.has(teamA.id) || aliasTeamIds.has(m.team_a_id) || aliasTeamNames.has(teamANameLower) || (teamNameLower && teamANameLower.includes(teamNameLower));
      const myAllocationStatus = isCurrentTeamA ? (m.team_a_allocation_status || 'PENDING') : (m.team_b_allocation_status || 'PENDING');
      const oppAllocationStatus = isCurrentTeamA ? (m.team_b_allocation_status || 'PENDING') : (m.team_a_allocation_status || 'PENDING');
      const bothAllocationsSubmitted = (m.team_a_allocation_status === 'SUBMITTED' && m.team_b_allocation_status === 'SUBMITTED');
      const scheduleConfirmationStatus = m.schedule_confirmation_status || 'PENDING';

      return {
        id: m.id,
        tournament: m.tournament_name || tourMap[m.tournament_id]?.name || 'Virudhunagar Premier League 2026',
        teamA: { id: teamA.id, name: teamA.name, shortName: teamA.short_name || teamA.name },
        teamB: { id: teamB.id, name: teamB.name, shortName: teamB.short_name || teamB.name },
        team_a_id: teamA.id,
        team_b_id: teamB.id,
        team_a_name: teamA.name,
        team_b_name: teamB.name,
        venue: m.venue || 'Kamarajar District Stadium',
        date: m.match_date || '',
        time: m.match_time || '',
        format: m.match_type || 'T20',
        overs: m.overs_per_side || 20,
        status: isLive ? statusUpper : (isCompleted ? 'COMPLETED' : (statusUpper === 'POSTPONED' ? 'POSTPONED' : (statusUpper === 'CANCELLED' ? 'CANCELLED' : 'SCHEDULED'))),
        scoreA,
        scoreB,
        currentBreak: m.current_break || null,
        statusComment: m.status_comment || null,
        result: m.result_summary || (isLive ? (statusUpper === 'INNINGS_BREAK' ? 'Innings Break' : (m.current_break ? `☕ ${m.current_break.title || 'Break'}` : 'Match in Progress')) : (isCompleted ? 'Match Completed' : (statusUpper === 'POSTPONED' ? `Postponed: ${m.postponement?.reason || 'Awaiting reschedule'}` : 'Scheduled Match'))),
        isLive,
        isCompleted,
        isPostponed: statusUpper === 'POSTPONED',
        postponement: m.postponement || null,
        postponementReason: m.postponement?.reason || null,
        originalDate: m.postponement?.original_date || m.match_date,
        originalTime: m.postponement?.original_time || m.match_time,
        rescheduledDate: m.postponement?.rescheduled_date || null,
        rescheduledTime: m.postponement?.rescheduled_time || null,
        postponementHistory: m.postponement_history || [],
        umpirePostponementRequest: m.umpire_postponement_request || null,
        isCurrentTeamA,
        myAllocationStatus,
        oppAllocationStatus,
        bothAllocationsSubmitted,
        scheduleConfirmationStatus,
        myPlayingXI: isCurrentTeamA ? (m.team_a_playing_xi || []) : (m.team_b_playing_xi || []),
        mySubstitutes: isCurrentTeamA ? (m.team_a_substitutes || []) : (m.team_b_substitutes || []),
        myLineup: isCurrentTeamA ? (m.team_a_lineup || []) : (m.team_b_lineup || []),
        myAllocationSubmittedAt: isCurrentTeamA ? m.team_a_allocation_submitted_at : m.team_b_allocation_submitted_at,
        team_a_allocation_status: m.team_a_allocation_status || 'PENDING',
        team_b_allocation_status: m.team_b_allocation_status || 'PENDING',
        team_a_playing_xi: m.team_a_playing_xi || [],
        team_b_playing_xi: m.team_b_playing_xi || [],
        team_a_substitutes: m.team_a_substitutes || [],
        team_b_substitutes: m.team_b_substitutes || []
      };
    }));

    return sendListResponse(res, formattedMatches, { matches: formattedMatches });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/team/matches/:id
 * Specific match details
 */

/**
 * POST /api/team/matches/:id/allocate
 * Submit Playing XI player allocation for a scheduled match.
 * Dispatches notification to Admin and to all selected players.
 */
router.post('/matches/:id/allocate', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const teamId = req.team?.id || req.user?.teamId || 'TM-01';
    const teamDoc = await db.models.Team.findOne({ id: teamId }).lean();
    const teamName = teamDoc?.name || req.team?.name || 'Your Team';

    const match = await db.models.Match.findOne({ id: req.params.id });
    if (!match) {
      return res.status(404).json({ success: false, message: 'Match not found' });
    }

    // Determine if caller is Team A or Team B
    const isTeamA = match.team_a_id === teamId || (match.team_a_name && match.team_a_name.toLowerCase() === teamName.toLowerCase());
    const isTeamB = match.team_b_id === teamId || (match.team_b_name && match.team_b_name.toLowerCase() === teamName.toLowerCase());

    if (!isTeamA && !isTeamB) {
      return res.status(403).json({ success: false, message: 'Your team is not a participant in this fixture.' });
    }

    const { playingXI, substitutes = [], lineup } = req.body;

    if (!Array.isArray(playingXI) || playingXI.length !== 11) {
      return res.status(400).json({
        success: false,
        message: `Exactly 11 players must be selected for the Playing XI. You selected ${Array.isArray(playingXI) ? playingXI.length : 0} players.`
      });
    }

    if (!Array.isArray(substitutes) || substitutes.length < 1 || substitutes.length > 5) {
      return res.status(400).json({
        success: false,
        message: `Between 1 and 5 substitute players must be selected. You selected ${Array.isArray(substitutes) ? substitutes.length : 0} substitute players.`
      });
    }

    const overlap = playingXI.filter(id => substitutes.includes(id));
    if (overlap.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'A player cannot be selected as both Playing XI and Substitute.'
      });
    }

    const oppTeamName = isTeamA ? (match.team_b_name || match.team_b_id) : (match.team_a_name || match.team_a_id);

    // Fetch player records to enrich lineup with names, roles, and jersey numbers
    const allIds = [...(playingXI || []), ...(substitutes || [])];
    const playerDocs = await db.models.Player.find({ id: { $in: allIds } }).lean();
    const playerLookup = {};
    (playerDocs || []).forEach(p => { playerLookup[p.id] = p; });

    const enrichedLineup = (lineup || []).map((item, idx) => {
      const p = playerLookup[item.playerId] || {};
      return {
        ...item,
        name: p.name || item.name || item.playerId,
        role: p.role || item.role || 'Player',
        jerseyNumber: p.jersey_number || item.jerseyNumber || '',
        battingOrder: item.battingOrder || idx + 1
      };
    });

    if (isTeamA) {
      match.team_a_playing_xi = playingXI;
      match.team_a_substitutes = substitutes;
      match.team_a_lineup = enrichedLineup;
      match.team_a_allocation_status = 'SUBMITTED';
      match.team_a_allocation_submitted_at = new Date();
    } else {
      match.team_b_playing_xi = playingXI;
      match.team_b_substitutes = substitutes;
      match.team_b_lineup = enrichedLineup;
      match.team_b_allocation_status = 'SUBMITTED';
      match.team_b_allocation_submitted_at = new Date();
    }

    // Check if both teams have submitted player allocations
    const bothAllocated = match.team_a_allocation_status === 'SUBMITTED' && match.team_b_allocation_status === 'SUBMITTED';

    match.updated_at = new Date();
    await match.save();

    // 1. Dispatch Notification to ADMIN
    try {
      await db.models.Notification.create({
        id: `NOTIF-ALLOC-ADMIN-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        type: 'MATCH_SCHEDULED',
        recipient_role: 'ADMIN',
        recipient_id: null,
        title: bothAllocated ? '📋 Both Squads Submitted - Ready For Admin Confirmation' : '📋 Squad Allocation Submitted',
        message: bothAllocated
          ? `Both "${match.team_a_name || match.team_a_id}" and "${match.team_b_name || match.team_b_id}" have submitted their Playing XI. Please click "Confirm Schedule" in Admin Match Schedules to release this fixture to Scorer.`
          : `Team "${teamName}" has submitted their match allocation: 11 Playing XI + ${substitutes.length} Substitutes for match vs ${oppTeamName} on ${match.match_date} at ${match.venue}.`,
        reference_id: match.id,
        team_id: teamId,
        team_name: teamName,
        status: 'UNREAD'
      });
    } catch (e) {
      console.warn('Failed to send admin allocation notification:', e.message);
    }

    // 2. Dispatch Notifications to 11 Playing XI + 2 Substitutes
    try {
      const allSelectedIds = [...playingXI, ...substitutes];
      const squadPlayers = await db.models.Player.find({
        $or: [
          { id: { $in: allSelectedIds } },
          { name: { $in: allSelectedIds } }
        ]
      }).lean();

      const playerMap = {};
      squadPlayers.forEach(p => {
        playerMap[p.id] = p;
        playerMap[p.name] = p;
      });

      // Playing XI notifications
      for (const sel of playingXI) {
        const pObj = playerMap[sel] || { id: sel, name: sel, email: null };
        await db.models.Notification.create({
          id: `NOTIF-ALLOC-PL-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          type: 'MATCH_SCHEDULED',
          recipient_role: 'PLAYER',
          recipient_id: pObj.id,
          recipient_email: pObj.email || null,
          team_id: teamId,
          team_name: teamName,
          title: '🏏 Selected in Playing XI',
          message: `Congratulations! You have been selected in the Playing XI for ${teamName} vs ${oppTeamName} on ${match.match_date} at ${match.match_time} (${match.venue}).`,
          reference_id: match.id,
          status: 'UNREAD'
        });
      }

      // Substitutes notifications
      for (const sub of substitutes) {
        const pObj = playerMap[sub] || { id: sub, name: sub, email: null };
        await db.models.Notification.create({
          id: `NOTIF-ALLOC-SUB-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          type: 'MATCH_SCHEDULED',
          recipient_role: 'PLAYER',
          recipient_id: pObj.id,
          recipient_email: pObj.email || null,
          team_id: teamId,
          team_name: teamName,
          title: '🔄 Selected as Substitute',
          message: `You have been selected as a Reserve / Substitute player for ${teamName} vs ${oppTeamName} on ${match.match_date} at ${match.match_time} (${match.venue}).`,
          reference_id: match.id,
          status: 'UNREAD'
        });
      }
    } catch (e) {
      console.warn('Failed to send player allocation notifications:', e.message);
    }

    res.json({
      success: true,
      message: 'Playing XI allocated successfully. Admin and selected players have been notified.',
      match: match.toObject()
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/matches/:id', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const match = await db.models.Match.findOne({ id: req.params.id }).lean();
    if (!match) return res.status(404).json({ success: false, message: 'Match not found' });
    res.json({ success: true, match });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/team/matches/:id/scorecard
 * Full detailed scorecard connected with scorer engine
 */
router.get('/matches/:id/scorecard', requireTeamAuth, async (req, res) => {
  try {
    const scorecard = await scorerService.getFullScorecard(req.params.id);
    res.json({ success: true, scorecard });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/team/statistics
 * Aggregated club statistics
 */
router.get('/statistics', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const teamId = req.team?.id || req.user?.teamId || req.user?.team_id;
    const coachEmail = (req.team?.coachEmail || req.user?.email || '').toLowerCase().trim();
    const teamNameQuery = req.team?.name || '';

    let team = null;
    if (teamId || coachEmail || teamNameQuery) {
      team = await db.models.Team.findOne({
        $or: [
          ...(teamId ? [{ id: teamId }, { team_id: teamId }] : []),
          ...(coachEmail ? [{ coach_email: coachEmail }] : []),
          ...(teamNameQuery ? [{ name: new RegExp('^' + teamNameQuery + '$', 'i') }] : [])
        ]
      }).lean();
    }

    let teamReg = null;
    if (coachEmail || teamId || teamNameQuery) {
      teamReg = await db.models.TeamRegistration.findOne({
        $or: [
          ...(teamId ? [{ id: teamId }] : []),
          ...(coachEmail ? [{ coach_email: coachEmail }] : []),
          ...(teamNameQuery ? [{ team_name: new RegExp('^' + teamNameQuery + '$', 'i') }] : [])
        ]
      }).lean();
    }

    const statistics = await calculateTeamStatistics(db, team, teamReg, req.user, req.team);
    res.json({
      success: true,
      statistics
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/team/players/statistics
 * Per-player batting and bowling figures
 */
router.get('/players/statistics', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const teamId = req.team?.id || req.user?.teamId || 'TM-01';
    const players = await db.models.Player.find({ team_id: teamId }).lean();
    const stats = players.map(p => ({
      playerId: p.id,
      name: p.name,
      role: p.role,
      batting: {
        runs: p.stats?.runs || 0,
        balls: p.stats?.balls || 0,
        fours: p.stats?.fours || 0,
        sixes: p.stats?.sixes || 0,
        highestScore: p.stats?.highest_score || 0
      },
      bowling: {
        wickets: p.stats?.wickets || 0,
        overs: p.stats?.overs || 0,
        runsConceded: p.stats?.runs_conceded || 0
      }
    }));
    return sendListResponse(res, stats, { statistics: stats });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ──────────────────────────────────────────────
// ADMIN-ONLY TEAM MANAGEMENT ROUTES
// ──────────────────────────────────────────────

/**
 * GET /api/team/admin/teams
 * Admin: list all teams and their registration status
 */
router.get('/admin/teams', requireAdminAuth, async (req, res) => {
  try {
    const teams = await teamService.getAllTeams();
    return sendListResponse(res, teams, { teams });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/team/admin/teams/:teamId/status
 * Admin: approve, reject, or disable a team account
 * Body: { status: 'APPROVED' | 'REJECTED' | 'DISABLED' }
 */
router.put('/admin/teams/:teamId/status', requireAdminAuth, async (req, res) => {
  try {
    const { teamId } = req.params;
    const { status } = req.body;
    const result = await teamService.updateTeamAccountStatus({ teamId, status });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * GET /api/team/notifications
 * Official match schedule notifications for this team
 */
router.get('/notifications', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const teamId = req.team?.id || req.user?.teamId || req.user?.team_id;
    const coachEmail = (req.team?.coachEmail || req.user?.email || '').toLowerCase().trim();
    const teamNameQuery = req.team?.name || '';

    let team = null;
    if (teamId || coachEmail || teamNameQuery) {
      team = await db.models.Team.findOne({
        $or: [
          ...(teamId ? [{ id: teamId }, { team_id: teamId }] : []),
          ...(coachEmail ? [{ coach_email: coachEmail }] : []),
          ...(teamNameQuery ? [{ name: new RegExp('^' + teamNameQuery + '$', 'i') }] : [])
        ]
      }).lean();
    }

    let teamReg = null;
    if (coachEmail || teamId || teamNameQuery) {
      teamReg = await db.models.TeamRegistration.findOne({
        $or: [
          ...(teamId ? [{ id: teamId }] : []),
          ...(coachEmail ? [{ coach_email: coachEmail }] : []),
          ...(teamNameQuery ? [{ team_name: new RegExp('^' + teamNameQuery + '$', 'i') }] : [])
        ]
      }).lean();
    }

    const targetTeamIds = [
      teamId,
      team?.id,
      team?.team_id,
      teamReg?.id
    ].filter(Boolean);

    const targetTeamNames = [
      teamNameQuery,
      team?.name,
      team?.team_name,
      teamReg?.team_name
    ].filter(Boolean);

    const query = {
      type: { $in: ['MATCH_SCHEDULED', 'MATCH_RESCHEDULED'] },
      recipient_role: 'TEAM',
      $or: [
        { recipient_id: { $in: targetTeamIds } },
        { team_id: { $in: targetTeamIds } },
        ...(targetTeamNames.length > 0 ? [{ team_name: { $in: targetTeamNames } }] : [])
      ]
    };

    const notifications = await db.models.Notification.find(query).sort({ created_at: -1 }).limit(40).lean();
    const mappedNotifs = notifications.map(n => ({
      id: n.id,
      _id: n._id,
      type: n.type || 'MATCH_SCHEDULED',
      title: n.title,
      message: n.message,
      reference_id: n.reference_id,
      link: n.link || null,
      status: n.status,
      isRead: n.status === 'READ',
      createdAt: n.created_at || new Date().toISOString()
    }));

    // Also include any scheduled/upcoming matches for this team that may not have a Notification doc yet
    const existingMatchRefs = new Set(mappedNotifs.map(n => n.reference_id).filter(Boolean));
    const teamMatches = await db.models.Match.find({
      status: { $in: ['SCHEDULED', 'LIVE', 'TOSS'] },
      $or: [
        { team_a_id: { $in: targetTeamIds } },
        { team_b_id: { $in: targetTeamIds } },
        ...(targetTeamNames.length > 0 ? [
          { team_a_name: { $in: targetTeamNames } },
          { team_b_name: { $in: targetTeamNames } }
        ] : [])
      ]
    }).sort({ created_at: -1 }).limit(20).lean();

    for (const m of teamMatches) {
      if (existingMatchRefs.has(m.id)) continue;
      const isTeamA = targetTeamIds.includes(m.team_a_id) || targetTeamNames.includes(m.team_a_name);
      const opponent = isTeamA ? (m.team_b_name || m.team_b_id) : (m.team_a_name || m.team_a_id);
      mappedNotifs.push({
        id: `SYNTH-NOTIF-${m.id}`,
        _id: `SYNTH-NOTIF-${m.id}`,
        type: 'MATCH_SCHEDULED',
        title: `🏏 Match Scheduled vs ${opponent}`,
        message: `Your match vs ${opponent} has been scheduled on ${m.match_date || 'TBD'} at ${m.match_time || 'TBD'} at ${m.venue || 'District Stadium'}.`,
        reference_id: m.id,
        link: m.venue_maps_url || null,
        status: 'UNREAD',
        isRead: false,
        createdAt: m.created_at || new Date().toISOString()
      });
    }

    return sendListResponse(res, mappedNotifs, {
      notifications: mappedNotifs
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/team/notifications/:id/read
 * Mark notification as read (Strictly protected with ownership check)
 */
router.put('/notifications/:id/read', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    const mongoose = require('mongoose');
    await db.initDb();
    const isMongoId = mongoose.Types.ObjectId.isValid(req.params.id);
    const query = isMongoId ? { $or: [{ id: req.params.id }, { _id: req.params.id }] } : { id: req.params.id };

    const notif = await db.models.Notification.findOne(query).lean();
    if (!notif) {
      return res.status(404).json({ success: false, error: 'Notification not found.' });
    }

    const teamId = req.team?.id || req.user?.teamId || req.user?.team_id;
    const coachEmail = (req.team?.coachEmail || req.user?.email || '').toLowerCase().trim();
    const isAdmin = req.user && req.user.role === 'ADMIN';

    if (!isAdmin) {
      const allowedIds = [teamId, req.user?.id].filter(Boolean);
      const isOwner = (notif.recipient_id && allowedIds.includes(notif.recipient_id)) ||
        (notif.team_id && allowedIds.includes(notif.team_id)) ||
        (notif.target_id && allowedIds.includes(notif.target_id)) ||
        (notif.recipient_email && notif.recipient_email.toLowerCase() === coachEmail);
      if (!isOwner) {
        return res.status(403).json({ success: false, error: 'Forbidden: Cannot modify notifications belonging to another team.' });
      }
    }

    await db.models.Notification.findOneAndUpdate(
      query,
      { $set: { status: 'READ' } }
    );
    res.json({ success: true, message: 'Notification marked as read.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * Helper to normalize role to Player schema enum
 */
const normalizeRole = (r) => {
  if (!r) return 'BATTER';
  const clean = String(r).toUpperCase().trim().replace(/[-\s]+/g, '_');
  if (clean.includes('BATT')) return 'BATTER';
  if (clean.includes('BOWL')) return 'BOWLER';
  if (clean.includes('ROUND') || clean.includes('ALL')) return 'ALL_ROUNDER';
  if (clean.includes('KEEP') || clean.includes('WICKET')) return 'WICKET_KEEPER';
  return 'BATTER';
};

const formatDisplayRole = (r) => {
  const norm = normalizeRole(r);
  if (norm === 'BATTER') return 'Batter';
  if (norm === 'BOWLER') return 'Bowler';
  if (norm === 'ALL_ROUNDER') return 'All-Rounder';
  if (norm === 'WICKET_KEEPER') return 'Wicket Keeper';
  return 'Batter';
};

/**
 * GET /api/team/search-players?q=...
 * Search verified registered players by Name, Email, or Association Player ID for Team Dashboard
 */
router.get('/search-players', requireTeamAuth, async (req, res) => {
  try {
    const playerLookupService = require('../services/playerLookupService');
    const q = String(req.query?.q || '');
    const players = await playerLookupService.searchVerifiedPlayers(q, 15, {
      allowNameAndId: true,
      minLength: 2
    });
    res.json({ success: true, players });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message || 'Search failed' });
  }
});

/**
 * GET /api/team/lookup-player?playerId=...&email=...&associationPlayerId=...
 * Fetch verified registered player profile by DB ID, Association ID, or Email
 */
router.get('/lookup-player', requireTeamAuth, async (req, res) => {
  try {
    const playerLookupService = require('../services/playerLookupService');
    const playerId = String(req.query?.playerId || '');
    const email = String(req.query?.email || '');
    const associationPlayerId = String(req.query?.associationPlayerId || '');
    const result = await playerLookupService.getVerifiedPlayerProfile({
      playerId,
      email,
      associationPlayerId
    });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message || 'Lookup failed' });
  }
});

/**
 * POST /api/team/players
 * Add a verified registered player to the team using their actual database ID / verified identity
 */
router.post('/players', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const { TeamRegistration, Player, Team } = db.models;
    const playerLookupService = require('../services/playerLookupService');

    const teamEmail = (req.team?.coachEmail || req.user?.coachEmail || req.user?.email || '').toLowerCase().trim();
    const teamId = req.team?.id || req.user?.teamId || 'TM-01';
    const teamDoc = await Team.findOne({ $or: [{ id: teamId }, { team_id: teamId }] }).lean();
    const teamName = teamDoc?.name || req.team?.name || '';

    const { playerId: reqPlayerId, associationPlayerId: reqAssocId, email, role, jerseyNumber, battingStyle, bowlingStyle, mobile, phone, aadhaar } = req.body;
    const cleanPhone = String(phone || mobile || '').replace(/\D/g, '').slice(-10);
    if (!reqPlayerId && !reqAssocId && cleanPhone.length !== 10 && (!email || !String(email).trim())) {
      return res.status(400).json({ success: false, error: 'Please enter a valid 10-digit player phone number.' });
    }

    const lookup = await playerLookupService.getVerifiedPlayerProfile({
      playerId: reqPlayerId,
      email,
      associationPlayerId: reqAssocId,
      phone: cleanPhone || undefined,
    });
    if (!lookup.found || !lookup.verified || !lookup.player) {
      const statusCode = lookup.code === 'NOT_FOUND' ? 404 : (lookup.code === 'NOT_VERIFIED' || lookup.code === 'NOT_APPROVED' || lookup.code === 'INELIGIBLE' ? 403 : 400);
      return res.status(statusCode).json({
        success: false,
        code: lookup.code || 'INELIGIBLE',
        error: lookup.message || 'This player is not registered'
      });
    }

    const verifiedPlayer = lookup.player;
    const cleanEmail = verifiedPlayer.email;
    const verifiedName = verifiedPlayer.name;
    const resolvedAssocId = verifiedPlayer.associationPlayerId || null;

    // Find TeamRegistration
    let teamReg = await TeamRegistration.findOne({
      $or: [
        ...(teamEmail ? [{ coach_email: teamEmail }, { coachEmail: teamEmail }] : []),
        ...(teamId ? [{ id: teamId }, { team_id: teamId }] : []),
        ...(teamName ? [{ team_name: new RegExp(`^${teamName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] : [])
      ]
    });

    const schemaRole = normalizeRole(role || verifiedPlayer.role);
    const displayRole = formatDisplayRole(role || verifiedPlayer.role);
    const resolvedTeamId = teamDoc?.id || teamReg?.id || teamId;

    // Check duplicate in TeamRegistration.players by player_id, id, associationPlayerId, or email
    if (teamReg && Array.isArray(teamReg.players)) {
      const existingRegPlayer = teamReg.players.find((p) => {
        const pEmail = p.email ? p.email.toLowerCase() : '';
        const pId = p.player_id || p.id || '';
        const pAssoc = p.associationPlayerId || '';
        return (
          (cleanEmail && pEmail === cleanEmail) ||
          (verifiedPlayer.id && pId && pId === verifiedPlayer.id) ||
          (resolvedAssocId && pAssoc && pAssoc === resolvedAssocId)
        );
      });
      if (existingRegPlayer) {
        return res.status(409).json({ success: false, error: 'This player is already added to your team.' });
      }
    }

    // Check duplicate in Player collection for this team
    const existingTeamPlayer = await Player.findOne({
      team_id: resolvedTeamId,
      $or: [
        { email: cleanEmail },
        { id: verifiedPlayer.id },
        ...(resolvedAssocId ? [{ associationPlayerId: resolvedAssocId }] : [])
      ]
    }).lean();
    if (existingTeamPlayer) {
      return res.status(409).json({ success: false, error: 'This player is already added to your team.' });
    }

    // 1. Save or update in Player collection (preserve actual player DB ID & associationPlayerId)
    let playerDoc = await Player.findOne({
      $or: [
        { email: cleanEmail },
        { id: verifiedPlayer.id },
        ...(resolvedAssocId ? [{ associationPlayerId: resolvedAssocId }] : [])
      ]
    });
    const finalPlayerId = playerDoc?.id || verifiedPlayer.id || ('PL-' + Date.now());
    if (!playerDoc) {
      playerDoc = await Player.create({
        id: finalPlayerId,
        ...(resolvedAssocId ? { associationPlayerId: resolvedAssocId } : {}),
        team_id: resolvedTeamId,
        club_choice: teamName || teamReg?.team_name || '',
        name: verifiedName,
        email: cleanEmail,
        mobile: mobile || verifiedPlayer.phone || '',
        phone: mobile || verifiedPlayer.phone || '',
        photo: verifiedPlayer.photo || null,
        image_path: verifiedPlayer.photo || null,
        role: schemaRole,
        jersey_number: jerseyNumber ? Number(jerseyNumber) : (teamReg?.players?.length ? teamReg.players.length + 1 : 1),
        batting_style: battingStyle || verifiedPlayer.batting_style || 'Right Hand Bat',
        bowling_style: bowlingStyle || verifiedPlayer.bowling_style || 'Right Arm Medium',
        status: 'ACTIVE',
        stats: { runs: 0, balls: 0, wickets: 0 }
      });
    } else {
      playerDoc.team_id = resolvedTeamId;
      playerDoc.club_choice = teamName || teamReg?.team_name || playerDoc.club_choice || '';
      playerDoc.name = verifiedName;
      playerDoc.role = schemaRole;
      if (!playerDoc.associationPlayerId && resolvedAssocId) {
        playerDoc.associationPlayerId = resolvedAssocId;
      }
      if (verifiedPlayer.photo && !playerDoc.photo) {
        playerDoc.photo = verifiedPlayer.photo;
        playerDoc.image_path = verifiedPlayer.photo;
      }
      if (jerseyNumber !== undefined) playerDoc.jersey_number = Number(jerseyNumber);
      if (battingStyle) playerDoc.batting_style = battingStyle;
      if (bowlingStyle !== undefined) playerDoc.bowling_style = bowlingStyle;
      await playerDoc.save();
    }

    // 2. Also save to TeamRegistration if exists
    const newRegPlayer = {
      id: finalPlayerId,
      player_id: finalPlayerId,
      ...(resolvedAssocId ? { associationPlayerId: resolvedAssocId } : {}),
      name: verifiedName,
      email: cleanEmail,
      role: displayRole,
      jerseyNumber: jerseyNumber ? Number(jerseyNumber) : (playerDoc.jersey_number || 1),
      jersey_number: jerseyNumber ? Number(jerseyNumber) : (playerDoc.jersey_number || 1),
      battingStyle: battingStyle || verifiedPlayer.batting_style || 'Right Hand Bat',
      batting_style: battingStyle || verifiedPlayer.batting_style || 'Right Hand Bat',
      bowlingStyle: bowlingStyle || verifiedPlayer.bowling_style || '',
      bowling_style: bowlingStyle || verifiedPlayer.bowling_style || '',
      mobile: mobile || verifiedPlayer.phone || '',
      aadhaar: aadhaar || '',
      photo: verifiedPlayer.photo || null,
      status: 'ACTIVE',
      joinedAt: new Date()
    };

    if (teamReg) {
      teamReg.players = teamReg.players || [];
      const idx = teamReg.players.findIndex(p => p.email && p.email.toLowerCase() === cleanEmail);
      if (idx !== -1) {
        teamReg.players[idx] = { ...teamReg.players[idx], ...newRegPlayer };
      } else {
        teamReg.players.push(newRegPlayer);
      }
      teamReg.squad_count = teamReg.players.length;
      await teamReg.save();
    }

    res.json({ success: true, player: newRegPlayer, message: 'Player added successfully.' });
  } catch (err) {
    console.error('POST /team/players error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/team/players/:playerId
 * Update an existing player's details in both collections
 */
router.put('/players/:playerId', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const mongoose = require('mongoose');
    const { TeamRegistration, Player, Team } = db.models;

    const teamEmail = (req.team?.coachEmail || req.user?.coachEmail || req.user?.email || '').toLowerCase().trim();
    const teamId = req.team?.id || req.user?.teamId || 'TM-01';
    const teamDoc = await Team.findOne({ $or: [{ id: teamId }, { team_id: teamId }] }).lean();
    const teamName = teamDoc?.name || req.team?.name || '';

    const { playerId } = req.params;
    if (req.body?.associationPlayerId !== undefined || req.body?.association_player_id !== undefined) {
      return res.status(403).json({ success: false, error: 'Association Player ID is permanent and cannot be modified.' });
    }
    const { name, role, jerseyNumber, battingStyle, bowlingStyle, mobile, aadhaar, email, photo, image, image_path } = req.body;
    const playerImg = photo !== undefined ? photo : (image !== undefined ? image : image_path);

    let updated = false;
    let savedPlayer = null;

    // 1. Try Player collection (strictly scoped to this team to prevent IDOR)
    const isObjectId = mongoose.isValidObjectId && mongoose.isValidObjectId(playerId);
    const teamScope = {
      $or: [
        { team_id: teamId },
        ...(teamName ? [{ club_choice: new RegExp(`^${teamName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] : [])
      ]
    };
    const playerQuery = {
      $and: [
        teamScope,
        {
          $or: [
            { id: playerId },
            ...(isObjectId ? [{ _id: playerId }] : []),
            ...(email ? [{ email: email.toLowerCase().trim() }] : [])
          ]
        }
      ]
    };

    const playerDoc = await Player.findOne(playerQuery);
    if (jerseyNumber !== undefined && jerseyNumber !== null && String(jerseyNumber).trim() !== '') {
      const targetJersey = Number(jerseyNumber);
      if (!Number.isInteger(targetJersey) || targetJersey < 1 || targetJersey > 999) {
        return res.status(400).json({ success: false, message: 'Jersey number must be between 1 and 999.' });
      }
      const checkTeamId = playerDoc?.team_id || teamId;
      if (checkTeamId) {
        const dupPlayer = await Player.findOne({
          team_id: checkTeamId,
          jersey_number: targetJersey,
          ...(playerDoc ? { id: { $ne: playerDoc.id } } : {})
        }).lean();
        if (dupPlayer) {
          return res.status(400).json({
            success: false,
            message: `Jersey #${targetJersey} is already assigned to ${dupPlayer.name || 'another player'} in this team.`
          });
        }
      }
    }
    if (playerDoc) {
      if (name && name.trim()) playerDoc.name = name.trim();
      if (email && email.trim()) playerDoc.email = email.trim().toLowerCase();
      if (role) playerDoc.role = normalizeRole(role);
      if (jerseyNumber !== undefined) playerDoc.jersey_number = Number(jerseyNumber);
      if (battingStyle) playerDoc.batting_style = battingStyle;
      if (bowlingStyle !== undefined) playerDoc.bowling_style = bowlingStyle;
      if (playerImg !== undefined) {
        playerDoc.photo = playerImg ? String(playerImg).trim() : null;
        playerDoc.image_path = playerImg ? String(playerImg).trim() : null;
      }
      await playerDoc.save();
      updated = true;
      savedPlayer = {
        id: playerDoc.id,
        name: playerDoc.name,
        email: playerDoc.email,
        role: formatDisplayRole(playerDoc.role),
        jerseyNumber: playerDoc.jersey_number,
        battingStyle: playerDoc.batting_style,
        bowlingStyle: playerDoc.bowling_style,
        mobile: mobile || '',
        photo: playerDoc.photo,
        image_path: playerDoc.image_path
      };
    }

    // 2. Try TeamRegistration.players
    let teamReg = await TeamRegistration.findOne({
      $or: [
        ...(teamEmail ? [{ coach_email: teamEmail }, { coachEmail: teamEmail }] : []),
        ...(teamId ? [{ id: teamId }, { team_id: teamId }] : []),
        ...(teamName ? [{ team_name: new RegExp(`^${teamName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] : [])
      ]
    });

    if (teamReg && Array.isArray(teamReg.players)) {
      const idx = teamReg.players.findIndex(p =>
        p.id === playerId ||
        String(p._id) === playerId ||
        (email && p.email && p.email.toLowerCase() === email.toLowerCase().trim())
      );

      if (idx !== -1) {
        const p = teamReg.players[idx];
        if (name && name.trim()) p.name = name.trim();
        if (email && email.trim()) p.email = email.trim().toLowerCase();
        if (role) {
          p.role = formatDisplayRole(role);
        }
        if (jerseyNumber !== undefined) {
          p.jerseyNumber = Number(jerseyNumber);
          p.jersey_number = Number(jerseyNumber);
        }
        if (battingStyle) {
          p.battingStyle = battingStyle;
          p.batting_style = battingStyle;
        }
        if (bowlingStyle !== undefined) {
          p.bowlingStyle = bowlingStyle;
          p.bowling_style = bowlingStyle;
        }
        if (mobile !== undefined) p.mobile = mobile;
        if (aadhaar !== undefined) p.aadhaar = aadhaar;
        if (playerImg !== undefined) {
          p.photo = playerImg ? String(playerImg).trim() : null;
          p.image_path = playerImg ? String(playerImg).trim() : null;
        }
        teamReg.players[idx] = p;
        await teamReg.save();
        updated = true;
        if (!savedPlayer) {
          savedPlayer = p;
        }
      }
    }

    if (updated) {
      return res.json({ success: true, player: savedPlayer, message: 'Player updated successfully.' });
    }

    return res.status(404).json({ success: false, error: 'Player not found in your team.' });
  } catch (err) {
    console.error('PUT /team/players/:id error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/team/players/:playerId
 * Remove a player from the team squad
 */
router.delete('/players/:playerId', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const mongoose = require('mongoose');
    const { TeamRegistration, Player, Team } = db.models;

    const teamEmail = (req.team?.coachEmail || req.user?.coachEmail || req.user?.email || '').toLowerCase().trim();
    const teamId = req.team?.id || req.user?.teamId || 'TM-01';
    const teamDoc = await Team.findOne({ $or: [{ id: teamId }, { team_id: teamId }] }).lean();
    const teamName = teamDoc?.name || req.team?.name || '';
    const { playerId } = req.params;

    let removed = false;

    // 1. Remove or deactivate in Player collection (strictly scoped to this team to prevent IDOR)
    const isObjectId = mongoose.isValidObjectId && mongoose.isValidObjectId(playerId);
    const teamScope = {
      $or: [
        { team_id: teamId },
        ...(teamName ? [{ club_choice: new RegExp(`^${teamName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] : [])
      ]
    };
    const playerQuery = {
      $and: [
        teamScope,
        {
          $or: [
            { id: playerId },
            ...(isObjectId ? [{ _id: playerId }] : [])
          ]
        }
      ]
    };
    const playerDoc = await Player.findOne(playerQuery);
    if (playerDoc) {
      await Player.deleteOne({ _id: playerDoc._id });
      removed = true;
    }

    // 2. Remove from TeamRegistration
    let teamReg = await TeamRegistration.findOne({
      $or: [
        ...(teamEmail ? [{ coach_email: teamEmail }, { coachEmail: teamEmail }] : []),
        ...(teamId ? [{ id: teamId }, { team_id: teamId }] : []),
        ...(teamName ? [{ team_name: new RegExp(`^${teamName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] : [])
      ]
    });

    if (teamReg && Array.isArray(teamReg.players)) {
      const initLen = teamReg.players.length;
      teamReg.players = teamReg.players.filter(p => p.id !== playerId && String(p._id) !== playerId);
      if (teamReg.players.length !== initLen) {
        teamReg.squad_count = teamReg.players.length;
        await teamReg.save();
        removed = true;
      }
    }

    if (removed) {
      return res.json({ success: true, message: 'Player removed successfully from squad.' });
    }

    return res.status(404).json({ success: false, error: 'Player not found in team squad.' });
  } catch (err) {
    console.error('DELETE /team/players/:id error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/team/register-player
 * Register a brand new player directly from the Team portal and add them to this team's squad
 */
router.post('/register-player', requireTeamAuth, async (req, res) => {
  try {
    const db = require('../config/db');
    await db.initDb();
    const { Team, TeamRegistration, Player } = db.models;
    const playerAuth = require('../services/auth/playerAuth');

    const teamEmail = (req.team?.coachEmail || req.user?.coachEmail || req.user?.email || '').toLowerCase().trim();
    const teamId = req.team?.id || req.user?.teamId || 'TM-01';
    const teamDoc = await Team.findOne({ $or: [{ id: teamId }, { team_id: teamId }] }).lean();
    const teamName = teamDoc?.name || req.team?.name || '';

    let teamReg = await TeamRegistration.findOne({
      $or: [
        ...(teamEmail ? [{ coach_email: teamEmail }, { coachEmail: teamEmail }] : []),
        ...(teamId ? [{ id: teamId }, { team_id: teamId }] : []),
        ...(teamName ? [{ team_name: new RegExp(`^${teamName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] : [])
      ]
    });

    const resolvedTeamId = teamDoc?.id || teamReg?.id || teamId;
    const resolvedTeamName = teamName || teamReg?.team_name || '';

    const regPayload = {
      ...(req.body || {}),
      teamId: resolvedTeamId,
      clubChoice: resolvedTeamName || req.body?.clubChoice
    };

    const regResult = await playerAuth.registerPlayer(regPayload, null, { autoApprove: true });
    const createdPlayer = regResult.player;

    const schemaRole = normalizeRole(createdPlayer.role);
    const displayRole = formatDisplayRole(createdPlayer.role);
    const nextJersey = (teamReg?.players?.length || 0) + 1;

    // 1. Create Player document for this team
    let playerDoc = await Player.findOne({
      $or: [{ id: createdPlayer.id }, { email: createdPlayer.email }]
    });
    if (!playerDoc) {
      playerDoc = await Player.create({
        id: createdPlayer.id,
        ...(createdPlayer.associationPlayerId ? { associationPlayerId: createdPlayer.associationPlayerId } : {}),
        team_id: resolvedTeamId,
        club_choice: resolvedTeamName,
        name: createdPlayer.name,
        email: createdPlayer.email,
        mobile: createdPlayer.mobile || '',
        phone: createdPlayer.mobile || '',
        photo: createdPlayer.photo || null,
        image_path: createdPlayer.photo || null,
        role: schemaRole,
        jersey_number: nextJersey,
        batting_style: createdPlayer.battingStyle || 'Right-Handed Batsman',
        bowling_style: createdPlayer.bowlingStyle || 'None',
        is_captain: Boolean(req.body?.isCaptain),
        is_wicket_keeper: Boolean(req.body?.isWicketKeeper),
        status: 'ACTIVE',
        stats: { runs: 0, balls: 0, wickets: 0 }
      });
    } else {
      playerDoc.team_id = resolvedTeamId;
      playerDoc.club_choice = resolvedTeamName;
      playerDoc.status = 'ACTIVE';
      await playerDoc.save();
    }

    // 2. Also add to TeamRegistration.players if present
    if (teamReg) {
      const existingInReg = (teamReg.players || []).some(
        (p) => (p.email && p.email.toLowerCase() === createdPlayer.email) || p.id === createdPlayer.id || p.player_id === createdPlayer.id
      );
      if (!existingInReg) {
        teamReg.players = teamReg.players || [];
        teamReg.players.push({
          id: createdPlayer.id,
          player_id: createdPlayer.id,
          ...(createdPlayer.associationPlayerId ? { associationPlayerId: createdPlayer.associationPlayerId } : {}),
          name: createdPlayer.name,
          email: createdPlayer.email,
          role: displayRole,
          jersey_number: nextJersey,
          batting_style: createdPlayer.battingStyle || 'Right-Handed Batsman',
          bowling_style: createdPlayer.bowlingStyle || 'None',
          is_captain: Boolean(req.body?.isCaptain),
          is_wicket_keeper: Boolean(req.body?.isWicketKeeper),
          mobile: createdPlayer.mobile || '',
          photo: createdPlayer.photo || null,
          image_path: createdPlayer.photo || null,
          status: 'ACTIVE',
          stats: { runs: 0, balls: 0, wickets: 0 }
        });
        teamReg.squad_count = teamReg.players.length;
        await teamReg.save();
      }
    }

    return res.status(201).json({
      success: true,
      message: `Player ${createdPlayer.name} registered and added to ${resolvedTeamName || 'your team'}!`,
      player: {
        ...createdPlayer,
        jerseyNumber: playerDoc.jersey_number || nextJersey
      }
    });
  } catch (err) {
    const status = err?.status || 500;
    return res.status(status).json({
      success: false,
      message: err?.message || 'Failed to register player for team.',
      error: err?.message || 'Failed to register player for team.'
    });
  }
});

const historyService = require('../services/historyService');

router.get('/:id/history', async (req, res) => {
  try {
    const result = await historyService.getTeamHistory(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message || 'Failed to load team history.' });
  }
});

module.exports = router;
