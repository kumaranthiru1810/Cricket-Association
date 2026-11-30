/**
 * routes/authRoutes.js
 * Comprehensive Authentication Endpoints for all 5 roles
 */

const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { verifyToken, requireAdminAuth } = require('../middleware/authMiddleware');
const { authRateLimiter, otpRateLimiter, otpRequestRateLimiter, registerRateLimiter } = require('../middleware/securityMiddleware');
const { requireTurnstile } = require('../middleware/turnstileMiddleware');
const {
  validateBody,
  loginSchema,
  adminLoginSchema,
  otpRequestSchema,
  otpVerifySchema,
  resetPasswordSchema,
  googleVerifySchema,
  googleResetPasswordSchema,
  scorerRegistrationSchema,
  playerRegistrationSchema,
  teamRegistrationSchema,
  umpireRegistrationSchema
} = require('../middleware/validationMiddleware');

// 1. Email OTP & Google Identity Verification for Registration (cryptographically verified via Google ID Token + nonce)
router.post('/google/verify', authRateLimiter, validateBody(googleVerifySchema), (req, res) => authController.verifyGoogleAuth(req, res));
router.post('/send-registration-otp', requireTurnstile, otpRequestRateLimiter, validateBody(otpRequestSchema), (req, res) => authController.requestRegistrationOtp(req, res));
router.post('/verify-registration-otp', otpRateLimiter, validateBody(otpVerifySchema), (req, res) => authController.verifyRegistrationOtp(req, res));
router.post('/check-registration-exists', requireTurnstile, authRateLimiter, (req, res) => authController.checkRegistrationExists(req, res));
router.post('/check-team-exists', requireTurnstile, authRateLimiter, (req, res) => authController.checkTeamExists(req, res));
router.post('/check-player-email', requireTurnstile, authRateLimiter, (req, res) => authController.checkPlayerEmail(req, res));
router.get('/search-registered-players', authRateLimiter, (req, res) => authController.searchRegisteredPlayers(req, res));
router.post('/lookup-session', authRateLimiter, (req, res) => {
  const playerLookupService = require('../services/playerLookupService');
  return res.status(200).json({ success: true, lookupToken: playerLookupService.issueLookupToken() });
});

// 1.1. Multi-Step Forgot Password Flow (4-Digit OTP & Bcrypt Password Reset)
router.post('/forgot-password/request-otp', requireTurnstile, otpRequestRateLimiter, validateBody(otpRequestSchema), (req, res) => authController.requestForgotPasswordOtp(req, res));
router.post('/forgot-password/verify-otp', otpRateLimiter, validateBody(otpVerifySchema), (req, res) => authController.verifyForgotPasswordOtp(req, res));
router.post('/forgot-password/reset-password', otpRateLimiter, validateBody(resetPasswordSchema), (req, res) => authController.resetPasswordWithOtp(req, res));
router.post('/forgot-password/google-reset', otpRateLimiter, validateBody(googleResetPasswordSchema), (req, res) => authController.resetPasswordWithGoogle(req, res));

// 2. Password-Based Login for All Roles & Cookie Session Management
router.post('/login', (req, res) => authController.login(req, res));
router.post('/admin/login', validateBody(adminLoginSchema), (req, res) => authController.adminLogin(req, res));
router.post('/super-admin/login', validateBody(adminLoginSchema), (req, res) => require('../controllers/adminDashboardController').superAdminLogin(req, res));
router.post('/logout', (req, res) => authController.logout(req, res));
router.get('/logout', (req, res) => authController.logout(req, res));
router.get('/me', verifyToken, (req, res) => authController.getMe(req, res));

// 3. Legacy / OTP Login Compatibility
router.post('/request-otp', requireTurnstile, otpRequestRateLimiter, validateBody(otpRequestSchema), (req, res) => authController.requestOtp(req, res));
router.post('/verify-otp', otpRateLimiter, validateBody(otpVerifySchema), (req, res) => authController.verifyOtp(req, res));
router.post('/team/request-otp', requireTurnstile, otpRequestRateLimiter, (req, res) => authController.requestTeamOtp(req, res));
router.post('/team/verify-otp', otpRateLimiter, (req, res) => authController.verifyTeamOtp(req, res));
router.post('/player/request-otp', requireTurnstile, otpRequestRateLimiter, (req, res) => authController.requestPlayerOtp(req, res));
router.post('/player/verify-otp', otpRateLimiter, (req, res) => authController.verifyPlayerOtp(req, res));
router.post('/player/find-team', requireTurnstile, authRateLimiter, (req, res) => authController.findPlayerTeam(req, res));

// 4. Registration Endpoints by Role (With Password)
router.post('/register', registerRateLimiter, requireTurnstile, (req, res) => authController.register(req, res));
router.post('/register-player', registerRateLimiter, requireTurnstile, validateBody(playerRegistrationSchema), (req, res) => authController.registerPlayer(req, res));
router.post('/register-team', registerRateLimiter, requireTurnstile, validateBody(teamRegistrationSchema), (req, res) => authController.registerTeam(req, res));
router.post('/register-scorer', registerRateLimiter, requireTurnstile, validateBody(scorerRegistrationSchema), (req, res) => authController.registerScorer(req, res));
router.post('/register-umpire', registerRateLimiter, requireTurnstile, validateBody(umpireRegistrationSchema), (req, res) => authController.registerUmpire(req, res));
router.post('/register-content', registerRateLimiter, requireTurnstile, (req, res) => authController.registerContentStaff(req, res));

// 5. Admin & Management (Strictly Protected with requireAdminAuth)
router.get('/teams', (req, res) => authController.getTeams(req, res));
router.get('/admin/all-registrations', requireAdminAuth, (req, res) => authController.getAllRegistrations(req, res));
router.post('/admin/teams/:id/approve', requireAdminAuth, (req, res) => authController.approveTeam(req, res));
router.post('/admin/teams/:id/reject', requireAdminAuth, (req, res) => authController.rejectTeam(req, res));
router.post('/admin/approve-registration', requireAdminAuth, (req, res) => {
  const { id, type } = req.body;
  if (type === 'SCORER') {
    return authController.updateScorerStatus({ params: { id }, body: { id, status: 'APPROVED' } }, res);
  }
  if (type === 'UMPIRE') {
    return authController.updateUmpireStatus({ params: { id }, body: { id, status: 'APPROVED' } }, res);
  }
  if (type === 'PLAYER' || type === 'CONTENT' || type === 'CONTENT_CREATOR') {
    return authController.approveRegistration(req, res);
  }
  return authController.approveTeam({ params: { id }, body: { id } }, res);
});
router.post('/admin/reject-registration', requireAdminAuth, (req, res) => {
  const { id, type, reason } = req.body;
  if (type === 'SCORER') {
    return authController.updateScorerStatus({ params: { id }, body: { id, status: 'REJECTED', reason } }, res);
  }
  if (type === 'UMPIRE') {
    return authController.updateUmpireStatus({ params: { id }, body: { id, status: 'REJECTED', reason } }, res);
  }
  if (type === 'PLAYER' || type === 'CONTENT' || type === 'CONTENT_CREATOR') {
    return authController.rejectRegistration(req, res);
  }
  return authController.rejectTeam({ params: { id }, body: { id, reason } }, res);
});
router.post('/admin/delete-registration', requireAdminAuth, (req, res) => authController.deleteRegistration(req, res));
router.post('/admin/restore-registration', requireAdminAuth, (req, res) => authController.restoreRegistration(req, res));
router.post('/admin/scorer-status', requireAdminAuth, (req, res) => authController.updateScorerStatus(req, res));
router.post('/admin/umpire-status', requireAdminAuth, (req, res) => authController.updateUmpireStatus(req, res));
router.get('/admin/notifications', requireAdminAuth, (req, res) => authController.getAdminNotifications(req, res));
router.patch('/admin/scorers/:id/status', requireAdminAuth, (req, res) => authController.updateScorerStatus(req, res));
router.patch('/admin/umpires/:id/status', requireAdminAuth, (req, res) => authController.updateUmpireStatus(req, res));

module.exports = router;