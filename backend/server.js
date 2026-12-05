/**
 * server.js
 * 
 * Express and Socket.IO Backend Server for Cricket Association Scorer & Management System.
 * Fully powered by pure MongoDB database with full Multi-Role & Portal APIs.
 */

const env = require('./config/env');

const http = require('http');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const compression = require('compression');
const morgan = require('morgan');

const db = require('./config/db');
const logger = require('./config/logger');
const { initSocket } = require('./services/socketService');
const { cacheResponse } = require('./middleware/cacheMiddleware');
const { notFoundHandler } = require('./middleware/notFoundMiddleware');

const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const teamRoutes = require('./routes/teamRoutes');
const playerRoutes = require('./routes/playerRoutes');
const scorerRoutes = require('./routes/scorerRoutes');
const matchRoutes = require('./routes/matchRoutes');
const newsRoutes = require('./routes/newsRoutes');
const portalRoutes = require('./routes/portalRoutes');
const umpireRoutes = require('./routes/umpireRoutes');
const tournamentRoutes = require('./routes/tournamentRoutes');
const cricketLawsRoutes = require('./routes/cricketLawsRoutes');

const helmet = require('helmet');
const {
  sanitizeInput,
  generalRateLimiter,
  authRateLimiter,
  getCorsOptions
} = require('./middleware/securityMiddleware');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;

// Enable reverse proxy support for Render, AWS, and Cloudflare (ensures correct client IP for rate limiting)
app.set('trust proxy', 1);

// Security 1: Hide express fingerprinting
app.disable('x-powered-by');

// Security 2: Security Headers (CSP, HSTS, X-Content-Type-Options, Frameguard, Referrer-Policy)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://accounts.google.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'", 'ws:', 'wss:', 'https://accounts.google.com', ...(env.ALLOWED_ORIGINS || [])],
      frameSrc: ["'self'", 'https://accounts.google.com'],
      frameAncestors: ["'none'"]
    }
  },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  hsts: env.isProduction ? { maxAge: 31536000, includeSubDomains: true } : false,
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

// Initialize Socket.IO on HTTP server for real-time live scoring
initSocket(server);

// Graceful shutdown request drain flag
let isShuttingDown = false;
app.use((req, res, next) => {
  if (isShuttingDown) {
    res.setHeader('Connection', 'close');
    return res.status(503).json({ success: false, message: 'Server is currently shutting down.' });
  }
  next();
});

// Performance 1: Compression (gzip/brotli), placed before routes, skipping Socket.IO
app.use(compression({
  filter: (req, res) => {
    if (req.headers['x-no-compression'] || (req.baseUrl || req.path || '').startsWith('/socket.io')) {
      return false;
    }
    return compression.filter(req, res);
  }
}));

// Security 3: Strict CORS lockdown
app.use(cors(getCorsOptions()));
app.options('*', cors(getCorsOptions()));

// Security 4: Payload size limiting (1MB standard limit; file uploads handled via multer)
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ limit: '1mb', extended: true }));
app.use(cookieParser());

// Static file serving for uploaded photos (blocks unapproved PENDING_REVIEW/REJECTED player photos)
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads');
app.use('/uploads/players', async (req, res, next) => {
  try {
    // Allow authenticated Administrators / Super Admins to view pending/rejected player photos for verification
    let reqToken = null;
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      reqToken = authHeader.substring(7).trim();
    } else if (req.cookies && (req.cookies.auth_token || req.cookies.token)) {
      reqToken = req.cookies.auth_token || req.cookies.token;
    }
    if (reqToken) {
      try {
        const jwt = require('jsonwebtoken');
        const env = require('./config/env');
        if (env.isDevelopment && (reqToken.startsWith('dev_admin') || reqToken === 'dev_admin_cfvd_token_2026')) {
          return next();
        }
        const decoded = jwt.verify(reqToken, env.JWT_SECRET, { algorithms: ['HS256'] });
        const role = String(decoded?.role || '').toUpperCase();
        if (role === 'ADMIN' || role === 'SUPER_ADMIN' || decoded?.is_super_admin) {
          return next();
        }
      } catch (_jwtErr) {}
    }

    const filename = path.basename(req.path || '');
    if (filename && db.models?.User) {
      const escaped = filename.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const u = await db.models.User.findOne({
        $or: [{ photo: new RegExp(escaped + '$') }, { image_path: new RegExp(escaped + '$') }]
      }).select('photo_verification_status photo_status').lean();
      if (u && ['PENDING_REVIEW', 'REJECTED'].includes(String(u.photo_verification_status || '').toUpperCase())) {
        return res.status(403).json({ success: false, message: 'Photo is not publicly accessible until verified.' });
      }
    }
  } catch (_e) {}
  return next();
});
app.use('/uploads', express.static(UPLOAD_DIR, {
  maxAge: 300 * 1000, // 5 minutes
  etag: true,
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'private, max-age=300, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
  }
}));

// Security 5: Global Rate Limiting
app.use('/api', generalRateLimiter);

// Observability: Structured HTTP logging via Morgan
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(':method :url :status :res[content-length] - :response-time ms', {
    skip: (req) => req.originalUrl === '/api/health'
  }));
}

// Security 6: Deep Input Sanitization (strip NoSQL injection operators & prototype pollution)
app.use(sanitizeInput);

// Initialize MongoDB connection & default seeding once at startup
db.initDb().catch(err => {
  console.warn('MongoDB initialization warning:', err.message);
});

// Root endpoint & Health Check with MongoDB ping check
app.get('/', (req, res) => {
  res.json({
    status: 'ONLINE',
    service: 'Cricket Association Management & Scoring API',
    version: '1.0.0',
    health: '/api/health'
  });
});

app.get('/api/health', async (req, res) => {
  try {
    const isDbAlive = await db.ping();
    if (!isDbAlive) {
      return res.status(503).json({
        status: 'UNAVAILABLE',
        database: 'DISCONNECTED',
        service: 'Cricket Association Management & Scoring API',
        timestamp: new Date().toISOString()
      });
    }
    return res.status(200).json({
      status: 'OK',
      database: 'CONNECTED',
      service: 'Cricket Association Management & Scoring API',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return res.status(503).json({
      status: 'ERROR',
      message: err.message,
      timestamp: new Date().toISOString()
    });
  }
});

app.get('/api/ready', async (req, res) => {
  try {
    const isDbAlive = await db.ping();
    if (!isDbAlive) {
      return res.status(503).json({
        ready: false,
        database: 'DISCONNECTED',
        timestamp: new Date().toISOString()
      });
    }
    return res.status(200).json({
      ready: true,
      database: 'CONNECTED',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return res.status(503).json({
      ready: false,
      message: err.message,
      timestamp: new Date().toISOString()
    });
  }
});

const authController = require('./controllers/authController');

// Security 7: Strict Rate Limiting on Authentication Endpoints (Brute-force protection)
app.post('/api/admin/login', authRateLimiter, (req, res) => authController.adminLogin(req, res));
app.post('/api/super-admin/login', authRateLimiter, (req, res) => require('./controllers/adminDashboardController').superAdminLogin(req, res));
app.use('/api/auth/login', authRateLimiter);
app.use('/api/auth/send-otp', authRateLimiter);
app.use('/api/auth/verify-otp', authRateLimiter);

// Authentication APIs (Password Auth & Registration Email OTP)
app.use('/api/auth', authRoutes);

// Admin Management APIs
app.use('/api/admin', adminRoutes);

// Team Registration, Login & Management APIs
app.use('/api/team', teamRoutes);

// Player Registration, Login & Profile APIs
app.use('/api/player', playerRoutes);
app.use('/api/players', playerRoutes);

// Scorer & Live Scoring APIs
app.use('/api/scorer', scorerRoutes);

// Umpire Management & Supervision APIs
app.use('/api/umpire', umpireRoutes);

// Match & Tournament APIs
app.use('/api/matches', matchRoutes);
app.use('/api/tournaments', tournamentRoutes);

// News & Announcements APIs
app.use('/api/news', newsRoutes);

// Portal Public APIs
app.use('/api/portal', portalRoutes);

// Cricket Laws (MCC 2017 Code – Fourth Edition 2026) APIs
app.use('/api/cricket-laws', cricketLawsRoutes);

const { invalidateCache } = require('./middleware/cacheMiddleware');

// Public & Resilient Master Settings Dynamic Options API
const { requireAdminAuth } = require('./middleware/authMiddleware');
const masterSettingController = require('./controllers/masterSettingController');
app.get('/api/master-settings', cacheResponse(30, 'master-settings'), (req, res) => masterSettingController.getSettings(req, res));
app.post('/api/master-settings', requireAdminAuth, (req, res) => {
  invalidateCache('master-settings');
  masterSettingController.createSetting(req, res);
});
app.put('/api/master-settings/:id', requireAdminAuth, (req, res) => {
  invalidateCache('master-settings');
  masterSettingController.updateSetting(req, res);
});
app.delete('/api/master-settings/:id', requireAdminAuth, (req, res) => {
  invalidateCache('master-settings');
  masterSettingController.deleteSetting(req, res);
});

// 404 Catch-All for unmatched routes/endpoints
app.use(notFoundHandler);

// Security 8: Global Error Handler - Consistent response format { success: false, message, code }
app.use((err, req, res, next) => {
  const isProd = process.env.NODE_ENV === 'production';
  const status = err.status || err.statusCode || 500;
  const code = err.code || (status === 400 ? 'BAD_REQUEST' : (status === 401 ? 'UNAUTHORIZED' : (status === 403 ? 'FORBIDDEN' : (status === 404 ? 'NOT_FOUND' : (status === 409 ? 'CONFLICT' : 'INTERNAL_SERVER_ERROR')))));
  const message = isProd && status === 500
    ? 'An unexpected error occurred. Please contact support.'
    : (err.message || 'Internal Server Error');

  res.status(status).json({
    success: false,
    message,
    code,
    ...(!isProd && { stack: err.stack })
  });
});

function handleGracefulShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`Received ${signal}. Gracefully stopping server and closing connections...`);

  server.close(async () => {
    console.log('HTTP and Socket server closed.');
    try {
      await db.close();
      console.log('Database connections closed cleanly.');
    } catch (_) { }
    process.exit(0);
  });

  setTimeout(() => {
    console.error('Graceful shutdown timeout exceeded. Exiting forcefully.');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => handleGracefulShutdown('SIGTERM'));
process.on('SIGINT', () => handleGracefulShutdown('SIGINT'));

if (require.main === module) {
  server.on('error', (err) => {
    console.error('Server error:', err);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`🏏 Cricket Express & Socket.IO Server running on http://localhost:${PORT}`);
    if (process.env.NODE_ENV !== 'test') {
      const STARTUP_RECONCILE_MS = 60 * 1000;
      setTimeout(() => {
        try {
          require('./services/playerRatingService').reconcileCompletedMatchRatings().catch((err) => {
            console.warn('[StartupRatingReconcile]', err?.message || err);
          });
        } catch (_e) {}
      }, STARTUP_RECONCILE_MS).unref();

      const NIGHTLY_MS = 24 * 60 * 60 * 1000;
      setInterval(() => {
        try {
          require('./services/playerRatingService').reconcileCompletedMatchRatings().catch((err) => {
            console.warn('[NightlyRatingReconcile]', err?.message || err);
          });
          require('./services/passportPhotoService').cleanupExpiredRejectedPhotos().catch((err) => {
            console.warn('[NightlyPhotoCleanup]', err?.message || err);
          });
          require('./services/scoring/resultService').runNightlyInningsIntegrityCheck().catch((err) => {
            console.warn('[NightlyInningsIntegrity]', err?.message || err);
          });
        } catch (_e) {}
      }, NIGHTLY_MS).unref();
    }
  });
}

module.exports = { app, server };

