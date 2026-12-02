/**
 * services/socketService.js
 * Socket.IO real-time scoring broadcaster
 */

const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { getCorsOptions } = require('../middleware/securityMiddleware');

let io = null;
const MAX_ROOMS_PER_SOCKET = 5;

function isValidMatchId(matchId) {
  return typeof matchId === 'string' && matchId.length > 0 && matchId.length <= 64 && /^[a-zA-Z0-9_-]+$/.test(matchId);
}

function initSocket(server) {
  io = new Server(server, {
    cors: getCorsOptions(),
    maxHttpBufferSize: 10 * 1024, // 10KB
    pingTimeout: 30000,
    pingInterval: 25000
  });

  io.use(async (socket, next) => {
    const rawToken =
      socket.handshake.auth?.token ||
      (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');
    if (rawToken) {
      try {
        const decoded = jwt.verify(rawToken, env.JWT_SECRET, { algorithms: ['HS256'] });
        if (decoded?.id && decoded.tv !== undefined) {
          const db = require('../config/db');
          if (db.models?.User) {
            const u = await db.models.User.findOne({ id: decoded.id }).select('token_version status').lean();
            if (u && (u.status === 'SUSPENDED' || u.status === 'DELETED' || Number(u.token_version || 0) !== Number(decoded.tv))) {
              return next(new Error('Unauthorized socket token'));
            }
          }
        }
        socket.user = decoded;
      } catch (_err) {
        return next(new Error('Unauthorized socket token'));
      }
    }
    return next();
  });

  io.on('connection', (socket) => {
    let eventCount = 0;
    const rateWindow = setInterval(() => { eventCount = 0; }, 10000);
    socket.on('disconnect', () => clearInterval(rateWindow));

    socket.on('join:match', (matchId) => {
      eventCount += 1;
      if (eventCount > 30 || !isValidMatchId(matchId)) return;
      const matchRooms = [...socket.rooms].filter(r => r.startsWith('match:'));
      if (matchRooms.length >= MAX_ROOMS_PER_SOCKET) return;
      socket.join(`match:${matchId}`);
    });

    socket.on('leave:match', (matchId) => {
      eventCount += 1;
      if (eventCount > 30 || !isValidMatchId(matchId)) return;
      socket.leave(`match:${matchId}`);
    });

    socket.on('join:live', () => {
      eventCount += 1;
      if (eventCount > 30) return;
      socket.join('live');
    });

    socket.on('leave:live', () => {
      eventCount += 1;
      if (eventCount > 30) return;
      socket.leave('live');
    });

    // Admin & Super Admin real-time rooms
    const isAdminUser = Boolean(
      socket.user &&
      (socket.user.is_super_admin ||
        socket.user.role === 'SUPER_ADMIN' ||
        socket.user.role === 'ADMIN')
    );

    if (isAdminUser) {
      socket.join('admin-inquiries');
    }

    if (socket.user && (socket.user.is_super_admin || socket.user.role === 'SUPER_ADMIN')) {
      socket.join('super-admin');
    }

    socket.on('join:super-admin', () => {
      eventCount += 1;
      if (eventCount > 30) return;
      if (socket.user && (socket.user.is_super_admin || socket.user.role === 'SUPER_ADMIN')) {
        socket.join('super-admin');
        socket.join('admin-inquiries');
      }
    });

    socket.on('join:admin', () => {
      eventCount += 1;
      if (eventCount > 30) return;
      if (isAdminUser) {
        socket.join('admin-inquiries');
      }
    });

    socket.on('inquiries:fetch', async () => {
      eventCount += 1;
      if (eventCount > 30 || !isAdminUser) return;
      try {
        const db = require('../config/db');
        await db.initDb();
        if (!db.models?.Inquiry) return;
        const inquiries = await db.models.Inquiry.find({})
          .sort({ createdAt: -1 })
          .lean();
        const unreadCount = inquiries.filter(item => item.status === 'UNREAD').length;
        socket.emit('inquiries:list', {
          success: true,
          inquiries,
          total: inquiries.length,
          unreadCount
        });
      } catch (_err) {
        // Non-blocking
      }
    });
  });

  return io;
}

async function broadcastScoreUpdate(matchId, payload) {
  if (!io || !isValidMatchId(matchId)) return;

  let enrichedPayload = payload || {};
  try {
    if (!enrichedPayload.currentBatters || enrichedPayload.scoreA === undefined || enrichedPayload.scoreB === undefined) {
      const scorerService = require('./scorerService');
      const crease = await scorerService.getLiveCreaseState(matchId);
      if (crease) {
        enrichedPayload = { ...crease, ...enrichedPayload };
      }
    }
  } catch (_e) {}

  // Emit delta + live crease to match:<id> and public 'live' room (deduplicated by Socket.IO)
  io.to(`match:${matchId}`).to('live').emit('score:update', enrichedPayload);
}

function broadcastSuperAdminNotification(notification) {
  if (!io || !notification) return;
  io.to('super-admin').emit('super-admin:notification', notification);
}

function broadcastInquiryEvent(eventName, payload) {
  if (!io || !eventName) return;
  io.to('admin-inquiries').to('super-admin').emit(eventName, payload);
}

module.exports = {
  initSocket,
  broadcastScoreUpdate,
  emitScoreUpdate: broadcastScoreUpdate,
  broadcastSuperAdminNotification,
  broadcastInquiryEvent,
  getIO: () => io
};
