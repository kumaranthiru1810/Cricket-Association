/**
 * routes/playerRoutes.js
 * 
 * Complete Player Module REST API Endpoints:
 * - Registration & Admin Approval
 * - OTP Login & Verification
 * - Profile Management (Read & Update permitted fields)
 * - Team & Squad Roster
 * - Matches & Read-Only Scorecard
 * - Performance Statistics (Batting, Bowling, Fielding)
 * - Notifications
 * Strictly protected with requirePlayerAuth authorization middleware.
 */

const express = require('express');
const router = express.Router();
const authService = require('../services/authService');
const playerService = require('../services/playerService');
const playerRatingService = require('../services/playerRatingService');
const { requirePlayerAuth, requireAdminAuth } = require('../middleware/authMiddleware');
const { uploadSingle, processImageUpload } = require('../middleware/uploadMiddleware');
const { sendListResponse } = require('../utils/responseHelper');

// -------------------------------------------------------------
// 1. PUBLIC AUTHENTICATION & REGISTRATION ENDPOINTS
// -------------------------------------------------------------

/**
 * POST /api/player/register
 * Individual player registration -> Status = PENDING -> Awaiting Admin Approval
 */
const { registerRateLimiter, otpRateLimiter, otpRequestRateLimiter } = require('../middleware/securityMiddleware');
const { requireTurnstile } = require('../middleware/turnstileMiddleware');

router.post('/register', registerRateLimiter, async (req, res) => {
  try {
    const result = await authService.registerPlayer(req.body);
    res.status(201).json(result);
  } catch (err) {
    const status = err.status || 400;
    res.status(status).json({
      success: false,
      message: err.message || 'Player registration failed'
    });
  }
});

/**
 * POST /api/player/login
 * Step 1: Request OTP for registered player name / email
 * Strictly verifies player exists & admin approval status before generating & dispatching OTP
 */
router.post('/login', requireTurnstile, ...otpRequestRateLimiter, otpRateLimiter, async (req, res) => {
  try {
    const { name, email, playerName, nameOrEmail, emailOrPhone, input } = req.body;
    const identifier = playerName || nameOrEmail || emailOrPhone || input || email || name;
    const result = await authService.requestPlayerOtp(identifier);
    res.status(200).json(result);
  } catch (err) {
    const status = err.status || 400;
    res.status(status).json({
      success: false,
      message: err.message || 'Player login failed'
    });
  }
});

const authController = require('../controllers/authController');

/**
 * POST /api/player/verify-otp
 * Step 2: Verify OTP and return authenticated session token
 */
router.post('/verify-otp', otpRateLimiter, async (req, res) => {
  try {
    const { name, email, playerName, nameOrEmail, emailOrPhone, input, otp } = req.body;
    const identifier = playerName || nameOrEmail || emailOrPhone || input || email || name;
    const result = await authService.verifyPlayerOtp(identifier, otp);
    if (result && result.token) {
      authController.setAuthCookies(res, result.token);
    }
    res.status(200).json(result);
  } catch (err) {
    const status = err.status || 401;
    res.status(status).json({
      success: false,
      message: err.message || 'Player OTP verification failed'
    });
  }
});

// -------------------------------------------------------------
// 2. PROTECTED PLAYER ENDPOINTS (Require Active Player Authentication)
// -------------------------------------------------------------

/**
 * GET /api/player/profile
 * View own player profile from MongoDB
 */
router.get('/profile', requirePlayerAuth, async (req, res) => {
  try {
    const profile = await playerService.getProfile(req.user.id, req.user.email);
    res.status(200).json({ success: true, profile });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ success: false, message: err.message });
  }
});

/**
 * PUT /api/player/profile
 * Update allowed profile fields (batting style, bowling style, jersey number, mobile, taluk)
 * Modifying role, status, or credentials is strictly blocked.
 */

/**
 * POST /api/player/upload-photo
 * Upload or update player profile photo and image path
 */
router.post('/upload-photo', requirePlayerAuth, uploadSingle, async (req, res) => {
  try {
    const rawInput = req.file?.buffer || req.body?.photo || req.body?.image || req.body?.image_path || req.body?.imagePath;
    if (!rawInput) {
      return res.status(400).json({ success: false, message: 'No photo uploaded.' });
    }

    const passportPhotoService = require('../services/passportPhotoService');
    const photoConfig = require('../config/photoVerification');
    const db = require('../config/db');
    await db.initDb();

    // Enforce max 5 photo re-upload attempts per day
    const todayKey = new Date().toISOString().slice(0, 10);
    const existingUser = await db.models.User.findOne({ $or: [{ id: req.user.id }, { email: req.user.email }] })
      .select('photo_reupload_attempts_today photo_reupload_date')
      .lean();
    const attemptsToday = existingUser?.photo_reupload_date === todayKey ? Number(existingUser.photo_reupload_attempts_today || 0) : 0;
    if (attemptsToday >= photoConfig.MAX_REUPLOAD_ATTEMPTS_PER_DAY) {
      return res.status(429).json({
        success: false,
        message: `Maximum ${photoConfig.MAX_REUPLOAD_ATTEMPTS_PER_DAY} photo upload attempts per day reached. Please try again tomorrow.`
      });
    }

    let clientFaceAnalysis = req.body?.clientFaceAnalysis || null;
    if (typeof clientFaceAnalysis === 'string') {
      try { clientFaceAnalysis = JSON.parse(clientFaceAnalysis); } catch (_e) { clientFaceAnalysis = null; }
    }

    const verified = await passportPhotoService.verifyAndProcessPassportPhoto({
      input: rawInput,
      email: req.user.email,
      userId: req.user.id,
      clientFaceAnalysis
    });

    await Promise.all([
      db.models.User.updateOne(
        { $or: [{ id: req.user.id }, { email: req.user.email }] },
        {
          $set: {
            photo: verified.url,
            image_path: verified.url,
            photo_phash: verified.phash,
            photo_verification_status: verified.verificationStatus,
            photo_verification_reason: verified.verificationReason,
            photo_status: verified.photoStatus || 'NEEDS_REVIEW',
            photo_checks: verified.photoChecks,
            photo_reupload_attempts_today: attemptsToday + 1,
            photo_reupload_date: todayKey,
            'player_details.photo': verified.url,
            'player_details.image_path': verified.url,
            'player_details.photo_phash': verified.phash,
            'player_details.photo_verification_status': verified.verificationStatus,
            'player_details.photo_verification_reason': verified.verificationReason,
            'player_details.photo_metadata': verified.metadata
          }
        }
      ),
      db.models.Player.updateMany(
        { $or: [{ id: req.user.id }, { email: req.user.email }] },
        {
          $set: {
            photo: verified.url,
            image_path: verified.url,
            photo_phash: verified.phash,
            photo_verification_status: verified.verificationStatus,
            photo_verification_reason: verified.verificationReason,
            photo_status: verified.photoStatus || 'NEEDS_REVIEW',
            photo_checks: verified.photoChecks,
            photo_reupload_attempts_today: attemptsToday + 1,
            photo_reupload_date: todayKey
          }
        }
      )
    ]);

    const updated = await playerService.getProfile(req.user.id, req.user.email).catch(() => ({
      photo: verified.url,
      image_path: verified.url
    }));

    res.status(200).json({
      success: true,
      message: verified.verificationStatus === 'VERIFIED'
        ? 'Passport photo verified and uploaded successfully!'
        : 'Passport photo uploaded and queued for Admin review.',
      photo: verified.url,
      image_path: verified.url,
      photoVerification: {
        status: verified.verificationStatus,
        reason: verified.verificationReason,
        metadata: verified.metadata
      },
      profile: updated
    });
  } catch (err) {
    const status = err.status || 400;
    res.status(status).json({
      success: false,
      message: err.message || 'Photo upload failed'
    });
  }
});

router.put('/profile', requirePlayerAuth, async (req, res) => {
  try {
    const updated = await playerService.updateProfile(req.user.id, req.user.email, req.body);
    res.status(200).json({
      success: true,
      message: 'Profile updated successfully!',
      profile: updated
    });
  } catch (err) {
    const status = err.status || 400;
    res.status(status).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/player/team
 * Retrieve player's registered team details and full 15-player squad roster
 */
router.get('/team', requirePlayerAuth, async (req, res) => {
  try {
    const teamData = await playerService.getTeam(req.user.id, req.user.email);
    res.status(200).json({ success: true, ...teamData });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/player/matches
 * Retrieve upcoming, live, and recent matches for the player's team
 */
router.get('/matches', requirePlayerAuth, async (req, res) => {
  try {
    const matches = await playerService.getMatches(req.user.id, req.user.email);
    res.status(200).json({ success: true, matches });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/player/matches/:id
 * Retrieve specific match information
 */
router.get('/matches/:id', requirePlayerAuth, async (req, res) => {
  try {
    const match = await playerService.getMatchById(req.params.id);
    res.status(200).json({ success: true, match });
  } catch (err) {
    const status = err.status || 404;
    res.status(status).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/player/matches/:id/scorecard
 * Read-only scorecard connected to scorer match records in MongoDB
 */
router.get('/matches/:id/scorecard', requirePlayerAuth, async (req, res) => {
  try {
    const scorecard = await playerService.getScorecard(req.params.id);
    res.status(200).json({ success: true, scorecard });
  } catch (err) {
    const status = err.status || 404;
    res.status(status).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/player/statistics
 * Real batting, bowling, and fielding statistics computed from MongoDB matches
 */
router.get('/statistics', requirePlayerAuth, async (req, res) => {
  try {
    const statistics = await playerService.getStatistics(req.user.id, req.user.email);
    res.status(200).json({ success: true, statistics });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/player/notifications
 * Official association and match notifications for the player
 */
router.get('/notifications', requirePlayerAuth, async (req, res) => {
  try {
    const notifications = await playerService.getNotifications(req.user.id, req.user.email);
    return sendListResponse(res, notifications, { notifications });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ success: false, message: err.message });
  }
});

// -------------------------------------------------------------
// 3. PLAYER PERFORMANCE & CAREER RATING SYSTEM ENDPOINTS
// -------------------------------------------------------------

/**
 * GET /api/players/leaderboards/ratings or /api/player/leaderboards/ratings
 * Public leaderboard of top rated players across format / category
 */
router.get('/leaderboards/ratings', async (req, res) => {
  try {
    const { category = 'overall', format = 'ALL', limit = 10 } = req.query;
    const leaders = await playerRatingService.getRatingsLeaderboard({ category, format, limit });
    return sendListResponse(res, leaders, { category, format, leaders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/players/matches/:matchId/recalculate-ratings
 * Idempotently trigger rating computation for all players in a match
 */
router.post('/matches/:matchId/recalculate-ratings', requireAdminAuth, async (req, res) => {
  try {
    const result = await playerRatingService.recalculateMatchRatings(req.params.matchId, { notify: false });
    res.status(result.success ? 200 : 400).json(result);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * Authenticated Player's Own Rating Endpoints
 */
router.get('/ratings', requirePlayerAuth, async (req, res) => {
  try {
    const ratings = await playerRatingService.getPlayerMatchRatings(req.user.id);
    return sendListResponse(res, ratings, { ratings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/career-ratings', requirePlayerAuth, async (req, res) => {
  try {
    const career = await playerRatingService.getCareerRatings(req.user.id, {
      format: req.query.format,
      tournamentId: req.query.tournamentId
    });
    res.set('Cache-Control', 'private, max-age=60');
    res.status(200).json({ success: true, career });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/form', requirePlayerAuth, async (req, res) => {
  try {
    const matchLimit = req.query.matches ? parseInt(req.query.matches, 10) : 5;
    const form = await playerRatingService.getPlayerForm(req.user.id, matchLimit);
    res.status(200).json({ success: true, form });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/players/rating-benchmarks/district?format=T20|ONE_DAY|MULTI_DAY|T10|CUSTOM|ALL
 * Read-only district benchmark averages/medians (returns null metrics if sample_count < 30).
 */
router.get('/rating-benchmarks/district', requirePlayerAuth, async (req, res) => {
  try {
    const benchmark = await playerRatingService.getDistrictBenchmarks(req.query.format || 'ALL');
    res.set('Cache-Control', 'private, max-age=300');
    res.status(200).json({ success: true, ...benchmark });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

const historyService = require('../services/historyService');
const playerLookupService = require('../services/playerLookupService');
const { authRateLimiter } = require('../middleware/securityMiddleware');

/**
 * GET /api/players/search?email=athi
 * Fast prefix autocomplete for verified registered players (min 3 chars, max 5 results)
 */
router.get('/search', authRateLimiter, async (req, res) => {
  try {
    const q = String(req.query.email || req.query.q || '').trim();
    if (q.length < 3) {
      return res.status(200).json({ success: true, players: [] });
    }
    const players = await playerLookupService.searchVerifiedPlayers(q, 5, {
      allowNameAndId: true,
      minLength: 3
    });
    return res.status(200).json({ success: true, players });
  } catch (err) {
    return res.status(500).json({ success: false, players: [], message: err.message || 'Player search failed.' });
  }
});

/**
 * GET /api/players/profile-by-email?email=athi@gmail.com
 * Authorized retrieval of verified player profile with masked Aadhaar
 */
router.get('/profile-by-email', authRateLimiter, playerLookupService.requirePlayerLookupAuth, async (req, res) => {
  try {
    const result = await playerLookupService.getVerifiedPlayerProfileByEmail(req.query.email);
    if (!result.found) {
      return res.status(result.code === 'INVALID_EMAIL' ? 400 : 404).json({
        success: false,
        code: result.code,
        message: result.message
      });
    }
    if (!result.verified) {
      return res.status(403).json({
        success: false,
        code: result.code,
        message: result.message
      });
    }
    return res.status(200).json({
      success: true,
      player: result.player
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Failed to retrieve player profile.' });
  }
});

router.get('/compare', async (req, res) => {
  try {
    const { player1, player2 } = req.query;
    if (!player1 || !player2) {
      return res.status(400).json({ success: false, message: 'Both player1 and player2 query params are required.' });
    }
    const result = await historyService.comparePlayers(String(player1), String(player2));
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ success: false, message: err.message || 'Player comparison failed.' });
  }
});

router.get('/:id/history', async (req, res) => {
  try {
    const result = await historyService.getPlayerHistory(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message || 'Failed to load player history.' });
  }
});

/**
 * Public / Generic Player Rating Endpoints by Player ID
 */
router.get('/:id/ratings', async (req, res) => {
  try {
    const ratings = await playerRatingService.getPlayerMatchRatings(req.params.id);
    return sendListResponse(res, ratings, { playerId: req.params.id, ratings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:id/career-ratings', async (req, res) => {
  try {
    const career = await playerRatingService.getCareerRatings(req.params.id, {
      format: req.query.format,
      tournamentId: req.query.tournamentId
    });
    res.set('Cache-Control', 'public, max-age=60');
    res.status(200).json({ success: true, playerId: req.params.id, career });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:id/form', async (req, res) => {
  try {
    const matchLimit = req.query.matches ? parseInt(req.query.matches, 10) : 5;
    const form = await playerRatingService.getPlayerForm(req.params.id, matchLimit);
    res.status(200).json({ success: true, playerId: req.params.id, form });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
