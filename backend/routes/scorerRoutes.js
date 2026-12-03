/**
 * routes/scorerRoutes.js
 * Comprehensive Scorer Portal REST APIs
 * Fully connected to MongoDB
 */

const express = require('express');
const router = express.Router();
const db = require('../config/db');

const authService = require('../services/authService');
const scorerService = require('../services/scorerService');
const scoringEngine = require('../services/scoringEngine');
const matchService = require('../services/matchService');
const adminService = require('../services/adminService');
const { requireScorerAuth, verifyMatchPermission } = require('../middleware/authMiddleware');
const { sendListResponse } = require('../utils/responseHelper');
const { acquireMatchLock } = require('../middleware/concurrencyLock');
const { broadcastScoreUpdate } = require('../services/socketService');
const { invalidateCache } = require('../middleware/cacheMiddleware');

// Invalidate public portal-home cache on any match mutation
router.use('/matches/:matchId', (req, res, next) => {
  if (req.method !== 'GET') {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        invalidateCache('portal-home');
      }
    });
  }
  next();
});
const {
  validateBody,
  deliverySchema,
  penaltySchema,
  changeBatterSchema,
  changeBowlerSchema,
  superOverSchema,
  revisedOversSchema
} = require('../middleware/validationMiddleware');

// ==========================================
// 1. PUBLIC AUTH ROUTES
// ==========================================

const { registerRateLimiter, otpRateLimiter, otpRequestRateLimiter } = require('../middleware/securityMiddleware');
const { requireTurnstile } = require('../middleware/turnstileMiddleware');
const { otpVerifySchema } = require('../middleware/validationMiddleware');

// Scorer Registration (Requirement 1 & 12)
router.post('/register', registerRateLimiter, async (req, res) => {
  try {
    const result = await authService.registerScorer(req.body);
    res.status(201).json({ success: true, ...result });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message, error: err.message });
  }
});

// Scorer Login - Step 1: Request OTP or Direct Verify (Requirement 2 & 12)
router.post('/login', requireTurnstile, ...otpRequestRateLimiter, otpRateLimiter, async (req, res) => {
  try {
    const { email, otp, password } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Scorer email is required.' });
    }

    if (otp || password) {
      const result = await authService.verifyOtp(email, otp || password);
      return res.json({ success: true, ...result });
    }

    // Generate & send OTP (enforcing approved status)
    const result = await authService.requestOtp(email, 'SCORER');
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message, error: err.message });
  }
});

// Scorer Login - Request OTP explicitly
router.post('/request-otp', requireTurnstile, ...otpRequestRateLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    const result = await authService.requestOtp(email, 'SCORER');
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message, error: err.message });
  }
});

// Scorer Login - Step 2: Verify OTP (Requirement 3 & 12)
router.post('/verify-otp', otpRateLimiter, validateBody(otpVerifySchema), async (req, res) => {
  try {
    const { email, otp } = req.body;
    const result = await authService.verifyOtp(email, otp);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(err.status || 401).json({ success: false, message: err.message, error: err.message });
  }
});

// ==========================================
// 2. PROTECTED SCORER ROUTES
// Verified by requireScorerAuth (Role=SCORER/ADMIN, Status=ACTIVE/APPROVED)
// ==========================================
router.use(requireScorerAuth);

// Scorer Profile
router.get(['/profile', '/me'], async (req, res) => {
  try {
    const profile = await authService.getProfile(req.user.id);
    res.json({ success: true, data: profile });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Scorer Dashboard Stats (Requirement 4 & 12)
router.get('/dashboard', async (req, res) => {
  try {
    const stats = await scorerService.getDashboardStats(req.user.id, req.user.email);
    res.json({ success: true, data: stats });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Assigned Matches List (Requirement 4 & 12)
router.get('/matches', async (req, res) => {
  try {
    const { filter } = req.query;
    const stats = await scorerService.getDashboardStats(req.user.id, req.user.email);
    let list = stats.matches || [];
    if (filter) {
      list = list.filter(m => m.status.toLowerCase() === filter.toLowerCase());
    }
    return sendListResponse(res, list);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Match Details / Live State alias
router.get('/matches/:matchId', async (req, res) => {
  try {
    const liveState = await scorerService.getLiveMatchState(req.params.matchId);
    res.json({ success: true, data: liveState });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Scorer Match Timing & Protocol Acknowledgement
router.post('/matches/:matchId/acknowledge-protocol', verifyMatchPermission, async (req, res) => {
  try {
    await db.initDb();
    const match = await db.models.Match.findOne({ id: req.params.matchId });
    if (!match) {
      return res.status(404).json({ success: false, message: 'Match not found' });
    }
    match.scorer_acknowledged = true;
    match.scorer_acknowledged_at = new Date();
    match.scorer_acknowledged_by = req.user?.id || req.user?.email || req.body?.scorer_id || 'OFFICIAL_SCORER';
    await match.save();
    res.json({ success: true, message: 'Official match protocol and timings acknowledged successfully.', match: match.toObject() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Match Setup before match starts
router.get('/matches/:matchId/setup', verifyMatchPermission, async (req, res) => {
  try {
    const setup = await matchService.getMatchSetup(req.params.matchId, req.user);
    res.json({ success: true, data: setup });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Persist Rule 5 Delay Timer & Penalty state across logout/refresh
router.post('/matches/:matchId/delay-timer', verifyMatchPermission, async (req, res) => {
  try {
    const result = await matchService.saveDelayTimer(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Start Match (Toss, Playing XI)
router.post('/matches/:matchId/start', verifyMatchPermission, async (req, res) => {
  try {
    const result = await matchService.startMatch(req.params.matchId, req.body, req.user);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Live Scoring Screen State (Requirement 5)
router.get('/matches/:matchId/live', async (req, res) => {
  try {
    const liveState = await scorerService.getLiveMatchState(req.params.matchId);
    res.json({ success: true, data: liveState });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Record Delivery (Ball-by-Ball) (Requirement 5, 8 & 12)
// Supports both /deliveries and /ball
const handleRecordDelivery = async (req, res) => {
  try {
    const result = await scoringEngine.recordDelivery(req.params.matchId, req.body, req.user.id);
    if (result && result._timings) {
      const t = result._timings;
      const headerVal = Object.entries(t)
        .map(([k, v]) => `${k};dur=${Number(v).toFixed(2)}`)
        .join(', ');
      res.setHeader('Server-Timing', headerVal);
      if (process.env.NODE_ENV === 'development') {
        console.log(`[PERF recordDelivery ${req.params.matchId}] ${headerVal}`);
      }
      delete result._timings;
    }
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message, error: err.message });
  }
};

router.post('/matches/:matchId/deliveries', acquireMatchLock, verifyMatchPermission, validateBody(deliverySchema), handleRecordDelivery);
router.post('/matches/:matchId/ball', acquireMatchLock, verifyMatchPermission, validateBody(deliverySchema), handleRecordDelivery);

// Full Scorecard (Requirement 6 & 12)
router.get('/matches/:matchId/scorecard', async (req, res) => {
  try {
    const scorecard = await scorerService.getFullScorecard(req.params.matchId);
    res.json({ success: true, data: scorecard });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// AI Fielding Commentary Integration (Requirement 9)
router.post('/matches/:matchId/fielding-commentary', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scorerService.generateFieldingCommentary(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Update Match State (Requirement 7 & 12)
router.put('/matches/:matchId/status', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.updateMatchStatus(req.params.matchId, req.body.status);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// End Over
router.post('/matches/:matchId/end-over', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.endOver(req.params.matchId, req.body.nextBowlerId);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// End Innings
router.post('/matches/:matchId/end-innings', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.endInnings(req.params.matchId);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Start Next / 2nd Innings
router.post('/matches/:matchId/start-next-innings', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.startNextInnings(req.params.matchId);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Undo Last Delivery
router.post('/matches/:matchId/undo', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.undoLastDelivery(req.params.matchId);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Edit Delivery (Retroactive ball correction)
const handleEditDelivery = async (req, res) => {
  try {
    const result = await scoringEngine.editDelivery(
      req.params.matchId,
      req.params.deliveryId,
      req.body,
      req.user?.id
    );
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message, message: err.message });
  }
};

router.patch('/matches/:matchId/deliveries/:deliveryId', verifyMatchPermission, validateBody(deliverySchema), handleEditDelivery);
router.put('/matches/:matchId/deliveries/:deliveryId', verifyMatchPermission, validateBody(deliverySchema), handleEditDelivery);
router.post('/matches/:matchId/deliveries/:deliveryId/edit', verifyMatchPermission, validateBody(deliverySchema), handleEditDelivery);
router.delete('/matches/:matchId/deliveries/:deliveryId', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.deleteDelivery(req.params.matchId, req.params.deliveryId);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Swap Strike
router.post('/matches/:matchId/swap-strike', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.swapStrike(req.params.matchId);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Player of the Match (POTM) Candidates & Selection
router.get('/matches/:matchId/potm-candidates', verifyMatchPermission, async (req, res) => {
  try {
    const scorerService = require('../services/scorerService');
    const result = await scorerService.getPotmCandidates(req.params.matchId);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

router.post('/matches/:matchId/potm', verifyMatchPermission, async (req, res) => {
  try {
    const scorerService = require('../services/scorerService');
    const playerId = req.body?.playerId || req.body?.potm_player_id;
    const result = await scorerService.setMatchPotm(req.params.matchId, playerId);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Change / Substitute Active Batter
router.post('/matches/:matchId/change-batter', verifyMatchPermission, validateBody(changeBatterSchema), async (req, res) => {
  try {
    const result = await scoringEngine.changeBatter(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Change / Substitute Active Bowler
router.post('/matches/:matchId/change-bowler', verifyMatchPermission, validateBody(changeBowlerSchema), async (req, res) => {
  try {
    const result = await scoringEngine.changeBowler(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Conclude / End Match
router.post('/matches/:matchId/end', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.endMatch(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message, code: err.code });
  }
});

// Correct / Reverse Completed Match Result
router.post('/matches/:matchId/correct-result', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.correctMatchResult(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message, code: err.code });
  }
});

// Revised Overs & Revised Target
router.post('/matches/:matchId/revised-overs', verifyMatchPermission, validateBody(revisedOversSchema), async (req, res) => {
  try {
    const result = await scoringEngine.setRevisedOvers(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Dynamic DLS Workflow Endpoints (Interruption, Preview, Approve, Reject, Abandon)
// ─────────────────────────────────────────────────────────────────────────────
const dlsWorkflowService = require('../services/scoring/dlsWorkflowService');

router.get('/matches/:matchId/dls', verifyMatchPermission, async (req, res) => {
  try {
    const result = await dlsWorkflowService.getDlsState(req.params.matchId);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

router.post('/matches/:matchId/dls/interrupt', verifyMatchPermission, async (req, res) => {
  try {
    const actor = req.scorerUser || req.adminUser || req.user || {};
    const result = await dlsWorkflowService.recordInterruptionAndCalculate(req.params.matchId, req.body, actor);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

router.post('/matches/:matchId/dls/recalculate', verifyMatchPermission, async (req, res) => {
  try {
    const actor = req.scorerUser || req.adminUser || req.user || {};
    const result = await dlsWorkflowService.recalculateDLS(req.params.matchId, req.body, actor);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

router.post('/matches/:matchId/dls/approve', verifyMatchPermission, async (req, res) => {
  try {
    const actor = req.scorerUser || req.adminUser || req.user || {};
    const result = await dlsWorkflowService.approveDLS(req.params.matchId, req.body, actor);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

router.post('/matches/:matchId/dls/reject', verifyMatchPermission, async (req, res) => {
  try {
    const actor = req.scorerUser || req.adminUser || req.user || {};
    const result = await dlsWorkflowService.rejectDLS(req.params.matchId, req.body, actor);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

router.post('/matches/:matchId/dls/abandon', verifyMatchPermission, async (req, res) => {
  try {
    const actor = req.scorerUser || req.adminUser || req.user || {};
    const result = await dlsWorkflowService.concludeDlsMatch(req.params.matchId, req.body, actor);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Postpone Match (Official Scorer Action Inside Match Console)
router.post('/matches/:matchId/postpone', verifyMatchPermission, async (req, res) => {
  try {
    const { reason, notes, rescheduledDate, rescheduledTime } = req.body;
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ success: false, error: 'A mandatory reason is required to postpone this match fixture.' });
    }

    const scorerUser = req.scorerUser || { email: 'scorer@cfvd.org', name: 'Official District Scorer', role: 'SCORER' };
    const scorerEmail = scorerUser.email || 'scorer@cfvd.org';
    const scorerName = scorerUser.name || 'Official District Scorer';

    const match = await adminService.postponeMatch(
      req.params.matchId,
      {
        reason: String(reason).trim(),
        notes: notes ? String(notes).trim() : '',
        rescheduledDate: rescheduledDate || null,
        rescheduledTime: rescheduledTime || null,
        actorRole: 'SCORER',
        actorName: scorerName,
        postponedStage: req.body.postponedStage,
        postponedScoreDisplay: req.body.postponedScoreDisplay,
        runsAtPostpone: req.body.runsAtPostpone,
        wicketsAtPostpone: req.body.wicketsAtPostpone,
        oversAtPostpone: req.body.oversAtPostpone,
        battingTeamAtPostpone: req.body.battingTeamAtPostpone,
        inningsAtPostpone: req.body.inningsAtPostpone
      },
      scorerEmail
    );

    // Broadcast real-time Socket.IO update so live spectators immediately see POSTPONED state
    broadcastScoreUpdate(req.params.matchId, {
      matchId: req.params.matchId,
      type: 'MATCH_POSTPONED',
      status: 'POSTPONED',
      reason: String(reason).trim(),
      updatedAt: new Date().toISOString()
    });

    res.json({
      success: true,
      message: 'Match fixture has been officially postponed.',
      match
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Playing XI Edit
router.post('/matches/:matchId/playing-xi', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.editPlayingXI(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Start Super Over
router.post('/matches/:matchId/super-over', verifyMatchPermission, validateBody(superOverSchema), async (req, res) => {
  try {
    const result = await scoringEngine.startSuperOver(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Slide Menu: Breaks (Add / Update)
router.post('/matches/:matchId/breaks', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.addBreak(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Resume play / End active break
router.post('/matches/:matchId/end-break', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.endBreak(req.params.matchId);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Slide Menu: Sessions (Add / End Session)
router.post('/matches/:matchId/sessions', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.addSession(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Slide Menu: End Day
router.post('/matches/:matchId/end-day', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.addEndDay(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Slide Menu: Declare Innings
router.post('/matches/:matchId/declare-innings', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.declareInnings(req.params.matchId);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Slide Menu: Match Start & End Time
router.post('/matches/:matchId/match-times', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.updateMatchTimes(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Slide Menu: Penalty Points (Batting or Bowling 5 points)
router.post('/matches/:matchId/penalty', verifyMatchPermission, validateBody(penaltySchema), async (req, res) => {
  try {
    const result = await scoringEngine.addPenalty(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Slide Menu: Other Wicket (Absent Hurt, Timed Out, Mankading, Retired Out, Retired Hurt)
router.post('/matches/:matchId/other-wicket', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.recordOtherWicket(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Slide Menu: Change Ball
router.post('/matches/:matchId/change-ball', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.recordBallChange(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Slide Menu: Umpire Assessment
router.post('/matches/:matchId/umpire-assessment', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.saveUmpireAssessment(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Officials List (Umpires & Scorers for Match & Assessment)
router.get('/officials', async (req, res) => {
  try {
    const adminService = require('../services/adminService');
    const officials = await adminService.getOfficials();
    return sendListResponse(res, officials, { officials });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Change Ground / Venue from Scorer Match Setup
router.put('/matches/:matchId/venue', verifyMatchPermission, async (req, res) => {
  try {
    const result = await matchService.updateMatchVenue(req.params.matchId, req.body || {}, req.user || null);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Slide Menu: Change Team (Before first ball)
router.post('/matches/:matchId/change-team', verifyMatchPermission, async (req, res) => {
  try {
    const result = await scoringEngine.changeTeamBeforeStart(req.params.matchId, req.body);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Umpire Decision Support & Decision Audit History
router.get('/matches/:matchId/umpire-decisions', async (req, res) => {
  try {
    await db.initDb();
    const decisions = await db.models.UmpireDecision.find({ match_id: req.params.matchId })
      .sort({ timestamp: -1 })
      .limit(50)
      .lean();
    const innings = await db.models.Innings.findOne({ match_id: req.params.matchId, is_completed: false })
      .sort({ innings_number: -1 })
      .lean();
    return sendListResponse(res, decisions || [], {
      decisions: decisions || [],
      suspendedBowlers: innings?.suspended_bowler_ids || []
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

router.post('/matches/:matchId/umpire-decisions', verifyMatchPermission, async (req, res) => {
  try {
    await db.initDb();
    const { ruleName, lawReference, description, runsAwarded, bowlerId, bowlerName, warningLevel, targetTeamName } = req.body;
    const matchId = req.params.matchId;

    let innings = await db.models.Innings.findOne({ match_id: matchId, is_completed: false })
      .sort({ innings_number: -1 });
    if (!innings) {
      innings = await db.models.Innings.findOne({ match_id: matchId }).sort({ innings_number: -1 });
    }

    const decId = `DEC-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const decisionRecord = await db.models.UmpireDecision.create({
      id: decId,
      match_id: matchId,
      umpire_id: req.user?.id || 'UMP-OFFICIAL',
      umpire_name: req.user?.name || 'Match Umpire',
      decision_type: ruleName || 'RULE_DECISION',
      description: description || `${ruleName} (${lawReference}): ${warningLevel || 'Applied'}`,
      inning: innings?.innings_number || 1,
      over: innings?.overs || 0,
      ball: innings?.balls || 0,
      timestamp: new Date()
    });

    // If bowler suspension applied:
    if (warningLevel === 'SUSPENSION' && bowlerId && innings) {
      if (!innings.suspended_bowler_ids) innings.suspended_bowler_ids = [];
      if (!innings.suspended_bowler_ids.includes(bowlerId)) {
        innings.suspended_bowler_ids.push(bowlerId);
        await innings.save();
      }
    }

    // If penalty runs were awarded:
    if (runsAwarded && runsAwarded > 0 && innings) {
      innings.total_runs += Number(runsAwarded);
      if (!innings.extras) innings.extras = { wides: 0, no_balls: 0, byes: 0, leg_byes: 0, total: 0 };
      innings.extras.total = (innings.extras.total || 0) + Number(runsAwarded);
      innings.extras.penalty = (innings.extras.penalty || 0) + Number(runsAwarded);
      await innings.save();
    }

    // Audit log
    await db.models.AuditLog.create({
      id: `AUD-${Date.now()}`,
      user_id: req.user?.id || 'SCR-101',
      action: 'UMPIRE_DECISION_APPLIED',
      entity: 'Match',
      entity_id: matchId,
      details: { decisionId: decId, ruleName, lawReference, runsAwarded, warningLevel, bowlerName, targetTeamName },
      timestamp: new Date()
    });

    res.json({ success: true, decision: decisionRecord, message: 'Umpire decision recorded and applied.' });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Accredited officials and venues directory for scorers and match operations
router.get('/officials', async (req, res) => {
  try {
    const adminService = require('../services/adminService');
    const officials = await adminService.getOfficials();
    return sendListResponse(res, officials, { officials });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/venues', async (req, res) => {
  try {
    const adminService = require('../services/adminService');
    const venues = await adminService.getVenues();
    return sendListResponse(res, venues, { venues });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
