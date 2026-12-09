/**
 * src/services/api.ts
 * Frontend REST API & Socket.IO Client for Cricket Scorer & Association Management System
 * Connected to pure MongoDB backend.
 */

import { io, Socket } from 'socket.io-client';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Determine backend host
export const getBackendHost = () => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const host = window.location.hostname || 'localhost';
    return host;
  }
  // On mobile devices (Expo Go / dev client), dynamically get Metro host IP
  try {
    const hostUri =
      Constants?.expoConfig?.hostUri ||
      (Constants as any)?.manifest2?.extra?.expoGo?.debuggerHost ||
      (Constants as any)?.manifest?.debuggerHost ||
      (Constants as any)?.linkingUri?.replace(/^https?:\/\/|^exp:\/\//, '');
    if (hostUri) {
      const ip = hostUri.split(':')[0];
      if (ip && ip !== 'localhost' && ip !== '127.0.0.1') {
        return ip;
      }
    }
  } catch (_e) {}
  // Fallback to local network IP of the host machine
  return '10.34.20.112';
};

// Base API URL resolved dynamically from EXPO_PUBLIC_API_URL or current origin

const getBaseUrl = () => {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  if (typeof window !== 'undefined' && (window as any).__API_URL__) {
    return (window as any).__API_URL__;
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    // In production web served by Nginx or port 80/443, use relative '/api'
    if (
      process.env.NODE_ENV === 'production' ||
      window.location.port === '80' ||
      window.location.port === '' ||
      window.location.port === '443'
    ) {
      return '/api';
    }
    const host = window.location.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1' && !host.startsWith('192.168.') && !host.startsWith('10.')) {
      return '/api';
    }
    if (host) {
      return `http://${host}:5000/api`;
    }
  }
  return `http://${getBackendHost()}:5000/api`;
};

const getSocketUrl = () => {
  if (process.env.EXPO_PUBLIC_SOCKET_URL) {
    return process.env.EXPO_PUBLIC_SOCKET_URL;
  }
  if (typeof window !== 'undefined' && (window as any).__SOCKET_URL__) {
    return (window as any).__SOCKET_URL__;
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (
      process.env.NODE_ENV === 'production' ||
      window.location.port === '80' ||
      window.location.port === '' ||
      window.location.port === '443'
    ) {
      return window.location.origin;
    }
    const host = window.location.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1' && !host.startsWith('192.168.') && !host.startsWith('10.')) {
      return window.location.origin;
    }
    if (host) {
      return `http://${host}:5000`;
    }
  }
  return `http://${getBackendHost()}:5000`;
};

export const API_URL = getBaseUrl();
export const SOCKET_URL = getSocketUrl();

// ─── REQUEST CACHING & DE-DUPLICATION (IN-MEMORY & SESSION STORAGE) ──────────
const apiCache = new Map<string, { data: any; expiresAt: number }>();
const inFlightRequests = new Map<string, Promise<any>>();

// Cache TTL in ms: static/reference data only (never cache live scores)
const CACHE_CONFIG: Record<string, number> = {
  '/master-settings': 120000,
  '/admin/master-settings': 60000,
  '/tournaments': 60000,
  '/cricket-laws': 300000,
};

export const clearApiCache = (pattern?: string) => {
  if (!pattern) {
    apiCache.clear();
    return;
  }
  for (const key of apiCache.keys()) {
    if (key.includes(pattern)) {
      apiCache.delete(key);
    }
  }
};

/**
 * Resolves a full, displayable image URI from any database photo, logo, or image path.
 * Handles full URLs (http/https), Base64 data URIs, and backend-relative static file paths.
 */
export const resolveImageUrl = (pathOrUrl?: string | null): string | null => {
  if (!pathOrUrl || typeof pathOrUrl !== 'string') return null;
  const trimmed = pathOrUrl.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const root = SOCKET_URL || getSocketUrl();
  return `${root}${cleanPath}`;
};

let token: string | null = null;
let currentUser: any = null;

export const getAuthToken = (): string | null => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const isSpecialAdminRoute =
      window.location.pathname.includes('/admin') ||
      window.location.search.includes('admin') ||
      window.location.hash.includes('admin');
    if (isSpecialAdminRoute) {
      const adminTok =
        localStorage.getItem('cfvd_admin_token') ||
        sessionStorage.getItem('cfvd_admin_token');
      if (adminTok) return adminTok;
    }
    return (
      localStorage.getItem('auth_token') ||
      localStorage.getItem('team_token') ||
      localStorage.getItem('cfvd_admin_token') ||
      sessionStorage.getItem('cfvd_admin_token') ||
      null
    );
  }
  if (token) return token;
  return null;
};

export const getCurrentUser = (): any => {
  if (currentUser) return currentUser;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const u =
        localStorage.getItem('auth_user') ||
        localStorage.getItem('cfvd_admin_user') ||
        sessionStorage.getItem('cfvd_admin_user') ||
        localStorage.getItem('team_session');
      if (u) {
        currentUser = JSON.parse(u);
        return currentUser;
      }
    } catch (e) {
      return null;
    }
  }
  return null;
};

// Initialize from storage on load
token = getAuthToken();
currentUser = getCurrentUser();

let currentSocket: Socket | null = null;

export const logoutAndClearAllSessions = async () => {
  try {
    await request('/auth/logout', { method: 'POST' });
  } catch (_e) {}
  setAuthToken(null);
  setCurrentUser(null);
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('team_token');
      localStorage.removeItem('cfvd_admin_token');
      sessionStorage.removeItem('cfvd_admin_token');
      localStorage.removeItem('auth_user');
      localStorage.removeItem('cfvd_admin_user');
      sessionStorage.removeItem('cfvd_admin_user');
      localStorage.removeItem('team_session');
      localStorage.removeItem('cfvd_last_scorer_screen');
      localStorage.removeItem('cfvd_last_scorer_match_id');
      localStorage.removeItem('cfvd_last_scorecard_match_id');
      localStorage.removeItem('cfvd_player_active_tab');
      localStorage.removeItem('cfvd_team_active_tab');
      localStorage.setItem('cfvd_last_app_screen', 'Home');
    } catch (_e) {}
  }
};

export const setAuthToken = (newToken: string | null, role?: string) => {
  token = newToken;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (newToken) {
      localStorage.setItem('auth_token', newToken);

      const activeRole = (role || currentUser?.role || '').toUpperCase();
      if (activeRole === 'ADMIN') {
        localStorage.setItem('cfvd_admin_token', newToken);
        localStorage.removeItem('team_token');
      } else if (activeRole === 'COACH' || activeRole === 'TEAM') {
        localStorage.setItem('team_token', newToken);
        localStorage.removeItem('cfvd_admin_token');
      } else {
        // PLAYER or other roles: token is created and stored strictly as player auth_token.
        // Never create or retain admin or team tokens.
        localStorage.removeItem('team_token');
        localStorage.removeItem('cfvd_admin_token');
        try {
          sessionStorage.removeItem('cfvd_admin_token');
        } catch (_e) {}
      }
    } else {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('team_token');
      localStorage.removeItem('cfvd_admin_token');
      try {
        sessionStorage.removeItem('cfvd_admin_token');
      } catch (_e) {}
    }
  }
};

export const setCurrentUser = (user: any) => {
  currentUser = user;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (user) {
      localStorage.setItem('auth_user', JSON.stringify(user));
      const activeRole = (user.role || '').toUpperCase();
      if (activeRole === 'ADMIN') {
        localStorage.setItem('cfvd_admin_user', JSON.stringify(user));
      } else {
        localStorage.removeItem('cfvd_admin_user');
        try {
          sessionStorage.removeItem('cfvd_admin_user');
        } catch (_e) {}
      }

      // ONLY set team_session for coach/team, NEVER for player!
      if ((activeRole === 'COACH' || activeRole === 'TEAM') && user.teamId) {
        localStorage.setItem(
          'team_session',
          JSON.stringify({
            teamId: user.teamId,
            teamName: user.teamName,
            coach: { name: user.name, email: user.email },
            status: 'Approved',
            loginTime: new Date().toISOString()
          })
        );
      } else {
        localStorage.removeItem('team_session');
      }
    } else {
      localStorage.removeItem('auth_user');
      localStorage.removeItem('cfvd_admin_user');
      try {
        sessionStorage.removeItem('cfvd_admin_user');
      } catch (_e) {}
      localStorage.removeItem('team_session');
    }
  }
};

async function request(endpoint: string, options: RequestInit = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const isGet = method === 'GET';

  // 1. Invalidate caches on mutation
  if (!isGet) {
    if (endpoint.includes('tournament')) clearApiCache('/tournaments');
    if (endpoint.includes('master-settings')) clearApiCache('master-settings');
    if (endpoint.includes('portal')) clearApiCache('/portal');
  }

  // 2. Cache check for configured read-only endpoints
  let matchedTtl = 0;
  if (isGet) {
    for (const [prefix, ttl] of Object.entries(CACHE_CONFIG)) {
      if (endpoint.startsWith(prefix)) {
        matchedTtl = ttl;
        break;
      }
    }
  }

  const cacheKey = `${endpoint}`;
  if (isGet && matchedTtl > 0) {
    const cached = apiCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
    // Request de-duplication: return existing in-flight request if present
    if (inFlightRequests.has(cacheKey)) {
      return inFlightRequests.get(cacheKey);
    }
  }

  const url = `${API_URL}${endpoint}`;
  let activeToken = getAuthToken();
  if (endpoint.startsWith('/admin') && Platform.OS === 'web' && typeof window !== 'undefined') {
    const adminTok =
      localStorage.getItem('cfvd_admin_token') ||
      sessionStorage.getItem('cfvd_admin_token');
    if (adminTok) activeToken = adminTok;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {})
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  const executeFetch = async () => {
    try {
      const res = await fetch(url, {
        credentials: 'include',
        signal: options.signal || controller.signal,
        ...options,
        headers: { ...headers, ...(options.headers as any) }
      });
      clearTimeout(timeoutId);

      const text = await res.text();
      let data: any = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch (_e) {
        if (!res.ok) {
          throw new Error(
            res.status === 404
              ? 'Requested service is currently unavailable. Please try again.'
              : 'Server is currently unavailable. Please try again later.'
          );
        }
        throw new Error('Unexpected response format from server');
      }

      if (!res.ok) {
        const firstArrayErr = Array.isArray(data.errors) && data.errors.length > 0 ? String(data.errors[0]) : '';
        const rawError = String(data.message || data.error || firstArrayErr || '');
        const isRawApiError =
          !rawError ||
          /Cannot (GET|POST|PUT|PATCH|DELETE)|404 Not Found/i.test(rawError);
        const friendlyMessage = isRawApiError
          ? (res.status === 404
              ? 'Requested service is currently unavailable. Please try again.'
              : res.status >= 500
                ? 'Server error occurred. Please try again later.'
                : 'Request could not be completed. Please try again.')
          : rawError;
        const err: any = new Error(friendlyMessage);
        err.status = res.status;
        err.data = data;
        throw err;
      }

      // Populate memory cache if endpoint matches
      if (isGet && matchedTtl > 0) {
        apiCache.set(cacheKey, { data, expiresAt: Date.now() + matchedTtl });
      }

      return data;
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (
        endpoint.startsWith('/auth/me') &&
        (err?.status === 401 || err?.message?.includes('401') || err?.message?.includes('Authentication token required'))
      ) {
        // Normal guest session validation, suppress warning
      } else {
        console.warn(`API Error on ${endpoint}:`, err?.message || err);
      }
      if (err.name === 'AbortError' || err.message?.includes('aborted')) {
        const timeoutErr = new Error(
          `Connection timed out. Please check your internet connection or server status.`
        );
        (timeoutErr as any).isNetworkError = true;
        throw timeoutErr;
      }
      if (
        err.message === 'Failed to fetch' ||
        err.message === 'Network request failed' ||
        err.message?.includes('ERR_CONNECTION_REFUSED') ||
        err.message?.includes('ECONNREFUSED')
      ) {
        const friendly = new Error(
          `Cannot connect to server. Please check your network connection and try again.`
        );
        (friendly as any).isNetworkError = true;
        throw friendly;
      }
      throw err;
    } finally {
      if (isGet && inFlightRequests.has(cacheKey)) {
        inFlightRequests.delete(cacheKey);
      }
    }
  };

  if (isGet && matchedTtl > 0) {
    const promise = executeFetch();
    inFlightRequests.set(cacheKey, promise);
    return promise;
  }

  return executeFetch();
}

// ==========================================
// OFFLINE QUEUE MANAGER (MCC / Rural Ground Resilience)
// ==========================================
const OFFLINE_QUEUE_KEY = 'cfvd_offline_delivery_queue';
let memoryOfflineQueue: Array<{ id: string; matchId: string; delivery: any; timestamp: number }> = [];

export const OfflineQueue = {
  getQueue: (): Array<{ id: string; matchId: string; delivery: any; timestamp: number }> => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
        return raw ? JSON.parse(raw) : [];
      }
    } catch (_e) {}
    return memoryOfflineQueue;
  },
  enqueue: (matchId: string, delivery: any) => {
    try {
      const q = OfflineQueue.getQueue();
      const item = {
        id: `offline_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        matchId,
        delivery,
        timestamp: Date.now()
      };
      q.push(item);
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q));
      } else {
        memoryOfflineQueue = q;
      }
      return item;
    } catch (_e) {
      return null;
    }
  },
  clear: () => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(OFFLINE_QUEUE_KEY);
      }
      memoryOfflineQueue = [];
    } catch (_e) {}
  },
  remove: (id: string) => {
    try {
      const q = OfflineQueue.getQueue().filter(item => item.id !== id);
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q));
      } else {
        memoryOfflineQueue = q;
      }
    } catch (_e) {}
  },
  sync: async (): Promise<{ synced: number; remaining: number }> => {
    const q = OfflineQueue.getQueue();
    if (q.length === 0) return { synced: 0, remaining: 0 };
    let synced = 0;
    for (const item of q) {
      try {
        const res = await request(`/scorer/matches/${item.matchId}/deliveries`, {
          method: 'POST',
          body: JSON.stringify(item.delivery)
        });
        if (res && (res.success || res.status === 'success' || res.data)) {
          synced++;
          OfflineQueue.remove(item.id);
        }
      } catch (_e) {
        break; // Stop syncing to preserve order if still failing
      }
    }
    return { synced, remaining: OfflineQueue.getQueue().length };
  }
};

// Auto-sync whenever online connectivity resumes
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('online', () => {
    OfflineQueue.sync().catch(() => {});
  });
}

export const ScorerApi = {
  // --- REAL AUTHENTICATION & PASSWORD APIs ---
  getMe: async () => {
    const activeToken = getAuthToken();
    if (!activeToken) {
      return { success: false, message: 'No active session' };
    }
    return request('/auth/me');
  },

  logout: async () => {
    await logoutAndClearAllSessions();
    return { success: true };
  },

  checkAuthSession: async () => {
    const activeToken = getAuthToken();
    if (!activeToken) {
      return null;
    }
    try {
      const res = await request('/auth/me');
      if (res && res.success && res.user) {
        setCurrentUser(res.user);
        return res.user;
      }
    } catch (_e) {
      // Token expired or unauthenticated
    }
    return currentUser;
  },

  checkRegistrationExists: async (params: { role?: string; email?: string; name?: string; teamName?: string; mobile?: string; turnstileToken?: string }) => {
    return request('/auth/check-registration-exists', {
      method: 'POST',
      body: JSON.stringify(params)
    });
  },

  checkTeamExists: async (teamName?: string, coachEmail?: string) => {
    return request('/auth/check-team-exists', {
      method: 'POST',
      body: JSON.stringify({ role: 'TEAM', teamName, coachEmail, email: coachEmail })
    });
  },

  sendRegistrationOtp: async (
    email: string,
    name?: string,
    role?: string,
    teamName?: string,
    turnstileToken?: string
  ) => {
    return request('/auth/send-registration-otp', {
      method: 'POST',
      body: JSON.stringify({ email, name, role, teamName, turnstileToken })
    });
  },

  verifyRegistrationOtp: async (email: string, otp: string) => {
    return request('/auth/verify-registration-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp })
    });
  },

  verifyGoogleAuth: async (payload: {
    credential: string;
    purpose?: 'register' | 'login' | 'reset_password';
    nonce?: string;
    turnstileToken?: string;
    rememberDevice?: boolean;
  }) => {
    const res = await request('/auth/google/verify', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (res.token && payload.purpose === 'login') {
      const role = res.user?.role || 'PLAYER';
      setAuthToken(res.token, role);
      if (res.user) setCurrentUser(res.user);
    }
    return res;
  },

  resetPasswordWithGoogle: async (payload: {
    credential?: string;
    googleResetToken?: string;
    newPassword: string;
    confirmPassword?: string;
    turnstileToken?: string;
  }) => {
    return request('/auth/forgot-password/google-reset', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  loginWithPassword: async (
    email: string,
    password: string,
    role?: string,
    teamName?: string,
    rememberDevice?: boolean
  ) => {
    const res = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, role, teamName, rememberDevice })
    });
    if (res.token) {
      const resolvedRole = (role && role.toUpperCase() !== 'ADMIN')
        ? role.toUpperCase()
        : (res.user?.role || role);
      setAuthToken(res.token, resolvedRole);
      if (res.user) {
        setCurrentUser({
          ...res.user,
          role: resolvedRole,
          portalRole: resolvedRole
        });
      }
    }
    return res;
  },

  // Forgot Password Flow (Step 1: Request 4-digit OTP)
  requestForgotPasswordOtp: async (email: string, role?: string, turnstileToken?: string) => {
    return request('/auth/forgot-password/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email, role, turnstileToken })
    });
  },

  // Forgot Password Flow (Step 2: Verify 4-digit OTP)
  verifyForgotPasswordOtp: async (email: string, otp: string) => {
    return request('/auth/forgot-password/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp })
    });
  },

  // Forgot Password Flow (Step 3: Reset & Encrypt Password)
  resetPassword: async (email: string, otp: string, newPassword: string, confirmPassword?: string) => {
    return request('/auth/forgot-password/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, otp, newPassword, confirmPassword })
    });
  },


  // Find Player's Team by Email & Send to Player's Email
  findPlayerTeam: async (email: string) => {
    return request('/auth/player/find-team', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  },

  checkPlayerEmail: async (email: string) => {
    return request('/auth/check-player-email', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  },

  searchRegisteredPlayers: async (query: string) => {
    return request(`/auth/search-registered-players?q=${encodeURIComponent(query)}`);
  },

  getLookupSession: async () => {
    return request('/auth/lookup-session', {
      method: 'POST',
      body: JSON.stringify({})
    });
  },

  requestOtp: async (email: string, role?: string, turnstileToken?: string) => {
    return request('/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email, role: role || 'SCORER', turnstileToken })
    });
  },

  verifyOtp: async (email: string, otp: string, role?: string, rememberDevice?: boolean) => {
    const res = await request('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp, role: role || 'SCORER', rememberDevice })
    });
    if (res.token) {
      const resolvedRole = (role && role.toUpperCase() !== 'ADMIN')
        ? role.toUpperCase()
        : (res.user?.role || role);
      setAuthToken(res.token, resolvedRole);
      if (res.user) {
        setCurrentUser({
          ...res.user,
          role: resolvedRole,
          portalRole: resolvedRole
        });
      }
    }
    return res;
  },

  requestRegistrationOtp: async (email: string, name?: string, role?: string) => {
    return ScorerApi.sendRegistrationOtp(email, name, role);
  },

  login: async (email: string, passwordOrOtp: string, role?: string) => {
    return ScorerApi.loginWithPassword(email, passwordOrOtp, role);
  },

  // Team / Coach
  requestTeamOtp: async (coachName: string, coachEmail: string) => {
    return request('/auth/send-registration-otp', {
      method: 'POST',
      body: JSON.stringify({ name: coachName, email: coachEmail, role: 'COACH' })
    });
  },

  verifyTeamOtp: async (coachEmail: string, otp: string) => {
    return ScorerApi.loginWithPassword(coachEmail, otp, 'COACH');
  },

  // Player
  requestPlayerOtp: async (nameOrEmail: string) => {
    return request('/auth/send-registration-otp', {
      method: 'POST',
      body: JSON.stringify({ email: nameOrEmail, role: 'PLAYER' })
    });
  },

  verifyPlayerOtp: async (nameOrEmail: string, otp: string) => {
    return ScorerApi.loginWithPassword(nameOrEmail, otp, 'PLAYER');
  },

  register: async (payload: any) => {
    const res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (res.token) {
      setAuthToken(res.token, res.user?.role || payload?.role);
      if (res.user) setCurrentUser(res.user);
    }
    return res;
  },

  // Player Registration (PDF Module 2)
  registerPlayer: async (payload: {
    name: string;
    email: string;
    password?: string;
    mobile?: string;
    phone?: string;
    aadhaar?: string;
    aadhaarNumber?: string;
    role?: string;
    category?: string;
    taluk?: string;
    battingStyle?: string;
    bowlingStyle?: string;
    bowlingArm?: string;
    bowlingCategory?: string;
    bowlingAction?: string;
    clubChoice?: string;
    fatherName?: string;
    dateOfBirth?: string;
    age?: string;
    placeOfBirth?: string;
    address?: string;
    occupationType?: string;
    workingInstitution?: string;
    studyingInstitution?: string;
    studyLevel?: string;
    branchYearSec?: string;
    classSection?: string;
    batterHand?: string;
    batterPosition?: string;
    bowlerHand?: string;
    bowlerType?: string;
    isWicketKeeper?: boolean;
    declarationPlace?: string;
    declarationDate?: string;
    declarationAgreed?: boolean;
    photo?: string;
    clientFaceAnalysis?: any;
    otp?: string;
    googleVerificationToken?: string;
    googleConsent?: boolean;
    guardianConsent?: boolean;
    turnstileToken?: string;
  }) => {
    const res = await request('/auth/register-player', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (res.token) {
      setAuthToken(res.token, 'PLAYER');
      if (res.user) setCurrentUser(res.user);
    }
    return res;
  },

  // Scorer Registration (PDF Module 5 & 10)
  registerScorer: async (payload: {
    name: string;
    email: string;
    password?: string;
    mobile?: string;
    phone?: string;
    aadhaar?: string;
    aadhaarNumber?: string;
    taluk?: string;
    certificationLevel?: string;
    pin?: string;
    otp?: string;
  }) => {
    const res = await request('/auth/register-scorer', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (res.token) {
      setAuthToken(res.token, 'SCORER');
      if (res.user) setCurrentUser(res.user);
    }
    return res;
  },

  // Umpire Registration
  registerUmpire: async (payload: {
    name: string;
    email: string;
    password?: string;
    mobile?: string;
    phone?: string;
    aadhaar?: string;
    aadhaarNumber?: string;
    dateOfBirth?: string;
    gender?: string;
    experience?: string;
    experienceYears?: number;
    qualification?: string;
    certificationNumber?: string;
    previousOrganization?: string;
    specialization?: string;
    address?: string;
    district?: string;
    state?: string;
    taluk?: string;
    certificationLevel?: string;
    profilePhoto?: string;
    additionalInfo?: string;
    pin?: string;
    otp?: string;
  }) => {
    const res = await request('/auth/register-umpire', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (res.token) {
      setAuthToken(res.token, 'UMPIRE');
      if (res.user) setCurrentUser(res.user);
    }
    return res;
  },

  // Content Staff Registration (PDF Module 7 & 10)
  registerContentStaff: async (payload: {
    name: string;
    email: string;
    password?: string;
    mobile?: string;
    specialization?: string;
    credentials?: string;
    otp?: string;
  }) => {
    const res = await request('/auth/register-content', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (res.token) {
      setAuthToken(res.token, 'CONTENT');
      if (res.user) setCurrentUser(res.user);
    }
    return res;
  },

  // Team Registration with 15 Squad Players (PDF Module 3)
  registerTeam: async (payload: {
    teamName: string;
    coachName?: string;
    coachEmail?: string;
    coachPhone?: string;
    coachMobile?: string;
    phone?: string;
    mobile?: string;
    coachAadhaar?: string;
    aadhaar?: string;
    password?: string;
    taluk?: string;
    city?: string;
    players?: Array<{ name: string; email: string; role?: string; jerseyNumber?: number; phone?: string; aadhaar?: string }>;
    otp?: string;
  }) => {
    const res = await request('/auth/register-team', {

      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (res.token) {
      setAuthToken(res.token, 'TEAM');
      if (res.user) setCurrentUser(res.user);
    }
    return res;
  },

  getTeams: async (status?: string) => {
    const query = status ? `?status=${status}` : '';
    return request(`/auth/teams${query}`);
  },

  getAllRegistrations: async (filter?: { status?: string; role?: string }) => {
    let q: string[] = [];
    if (filter?.status) q.push(`status=${encodeURIComponent(filter.status)}`);
    if (filter?.role) q.push(`role=${encodeURIComponent(filter.role)}`);
    const qs = q.length ? `?${q.join('&')}` : '';
    return request(`/auth/admin/all-registrations${qs}`);
  },

  approveRegistration: async (id: string, type: string = 'TEAM') => {
    return request('/auth/admin/approve-registration', {
      method: 'POST',
      body: JSON.stringify({ id, type })
    });
  },

  rejectRegistration: async (id: string, type: string = 'TEAM', reason?: string) => {
    return request('/auth/admin/reject-registration', {
      method: 'POST',
      body: JSON.stringify({ id, type, reason })
    });
  },

  deleteRegistration: async (id: string, type: string = 'TEAM') => {
    return request('/auth/admin/delete-registration', {
      method: 'POST',
      body: JSON.stringify({ id, type })
    });
  },

  restoreRegistration: async (id: string, type: string = 'TEAM') => {
    return request('/auth/admin/restore-registration', {
      method: 'POST',
      body: JSON.stringify({ id, type })
    });
  },

  updateScorerStatus: async (idOrEmail: string, status: string, reason?: string) => {
    return request('/auth/admin/scorer-status', {
      method: 'POST',
      body: JSON.stringify({ id: idOrEmail, email: idOrEmail, status, reason })
    });
  },

  updateUmpireStatus: async (idOrEmail: string, status: string, reason?: string) => {
    return request('/auth/admin/umpire-status', {
      method: 'POST',
      body: JSON.stringify({ id: idOrEmail, email: idOrEmail, status, reason })
    });
  },

  approveTeam: async (teamId: string) => {
    return request(`/auth/admin/teams/${teamId}/approve`, {
      method: 'POST'
    });
  },

  rejectTeam: async (teamId: string, reason?: string) => {
    return request(`/auth/admin/teams/${teamId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  },

  getAdminNotifications: async (status?: string) => {
    const query = status ? `?status=${status}` : '';
    return request(`/auth/admin/notifications${query}`);
  },

  getProfile: async () => {
    const activeToken = getAuthToken();
    if (!activeToken) {
      return { success: false, message: 'No active session' };
    }
    return request('/auth/me');
  },

  // --- DYNAMIC PUBLIC PORTAL APIs (MongoDB) ---
  getPortalHome: async () => {
    return request('/portal/home');
  },

  getPortalStats: async () => {
    return request('/portal/stats');
  },

  getPortalEvents: async () => {
    return request('/portal/events');
  },

  getTournamentRoadmap: async (tournamentId?: string) => {
    const q = tournamentId ? `?tournamentId=${encodeURIComponent(tournamentId)}` : '';
    return request(`/portal/tournament-roadmap${q}`);
  },

  searchPortal: async (query: string) => {
    return request(`/portal/search?q=${encodeURIComponent(query)}`);
  },

  getPortalTeamDetails: async (teamId: string) => {
    return request(`/portal/teams/${encodeURIComponent(teamId)}`);
  },

  getPortalPlayerDetails: async (playerId: string) => {
    return request(`/portal/players/${encodeURIComponent(playerId)}`);
  },

  getTeamHistory: async (teamId: string) => {
    return request(`/team/${encodeURIComponent(teamId)}/history`);
  },

  getPlayerHistory: async (playerId: string) => {
    return request(`/player/${encodeURIComponent(playerId)}/history`);
  },

  comparePlayers: async (player1: string, player2: string) => {
    return request(`/player/compare?player1=${encodeURIComponent(player1)}&player2=${encodeURIComponent(player2)}`);
  },

  getTournamentBracket: async (tournamentId: string) => {
    return request(`/tournaments/${encodeURIComponent(tournamentId)}/bracket`);
  },

  getTournamentStandings: async (tournamentId: string) => {
    return request(`/tournaments/${encodeURIComponent(tournamentId)}/standings`);
  },

  submitContact: async (data: { name: string; email: string; subject?: string; message: string; turnstileToken?: string }) => {
    return request('/portal/contact', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  submitInquiry: async (data: { fullName: string; topic: string; message: string }) => {
    return request('/portal/inquiries', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  // --- NEWS & CONTENT APIs ---
  getNews: async (category?: string, search?: string) => {
    let q = [];
    if (category) q.push(`category=${encodeURIComponent(category)}`);
    if (search) q.push(`search=${encodeURIComponent(search)}`);
    const query = q.length ? `?${q.join('&')}` : '';
    return request(`/news${query}`);
  },

  getNewsById: async (id: string) => {
    return request(`/news/${id}`);
  },

  createNews: async (payload: any) => {
    return request('/news', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  deleteNews: async (id: string) => {
    return request(`/news/${id}`, {
      method: 'DELETE'
    });
  },

  // --- ADMIN & ASSOCIATION MANAGEMENT APIs ---
  getAdminOverview: async () => {
    return request('/admin/overview');
  },

  getAdminUsers: async (role?: string) => {
    const q = role ? `?role=${role}` : '';
    return request(`/admin/users${q}`);
  },

  updateUserStatus: async (userId: string, status: string) => {
    return request(`/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },

  getOfficials: async () => {
    try {
      const res = await request('/admin/officials');
      if (res && Array.isArray(res.officials) && res.officials.length > 0) return res;
    } catch (_e) {}
    try {
      const scorerRes = await request('/scorer/officials');
      if (scorerRes && Array.isArray(scorerRes.officials) && scorerRes.officials.length > 0) return scorerRes;
    } catch (_e) {}
    return { officials: [] };
  },

  saveOfficial: async (data: any) => {
    return request('/admin/officials', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  getVenues: async () => {
    try {
      const res = await request('/admin/venues');
      if (res && Array.isArray(res.venues) && res.venues.length > 0) return res;
    } catch (_e) {}
    try {
      const scorerRes = await request('/scorer/venues');
      if (scorerRes && Array.isArray(scorerRes.venues) && scorerRes.venues.length > 0) return scorerRes;
    } catch (_e) {}
    return { venues: [] };
  },

  saveVenue: async (data: any) => {
    return request('/admin/venues', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  scheduleMatch: async (data: any) => {
    return request('/admin/matches/schedule', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  updateMatch: async (matchId: string, data: any) => {
    return request(`/admin/matches/${matchId}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },
  submitAdminMatchResult: async (
    matchId: string,
    payload: {
      outcome: 'WIN' | 'TIE' | 'ABANDONED' | 'NO_RESULT';
      winner_id?: string;
      result_summary?: string;
      reason?: string;
    }
  ) => {
    return request(`/admin/matches/${matchId}/result`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  confirmMatchSchedule: async (matchId: string) => {
    return request(`/admin/matches/${matchId}/confirm-schedule`, {
      method: 'POST'
    });
  },

  getReports: async (period: 'day' | 'month' | 'year', date: string) => {
    const q = new URLSearchParams({ period, date }).toString();
    return request(`/admin/reports?${q}`);
  },

  cancelMatch: async (matchId: string, reason?: string) => {
    return request(`/admin/matches/${matchId}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({ reason })
    });
  },

  postponeMatch: async (
    matchId: string,
    payloadOrReason: string | {
      reason: string;
      notes?: string;
      rescheduledDate?: string;
      rescheduledTime?: string;
      postponedStage?: string;
      postponedScoreDisplay?: string;
      runsAtPostpone?: number;
      wicketsAtPostpone?: number;
      oversAtPostpone?: string;
      battingTeamAtPostpone?: string;
      inningsAtPostpone?: number;
      [key: string]: any;
    }
  ) => {
    const payload = typeof payloadOrReason === 'string' ? { reason: payloadOrReason } : payloadOrReason;
    return request(`/scorer/matches/${matchId}/postpone`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  rescheduleMatch: async (matchId: string, newDate: string, newTime: string, reason?: string) => {
    return request(`/admin/matches/${matchId}/reschedule`, {
      method: 'POST',
      body: JSON.stringify({ newDate, newTime, reason })
    });
  },

  getPostponementRequests: async () => {
    return request('/admin/matches/postponement-requests');
  },

  reviewPostponementRequest: async (matchId: string, decision: 'APPROVE' | 'REJECT', reviewNotes?: string) => {
    return request(`/admin/matches/${matchId}/postponement-requests/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, reviewNotes })
    });
  },

  deleteMatch: async (matchId: string) => {
    return request(`/admin/matches/${matchId}`, {
      method: 'DELETE'
    });
  },

  getTournaments: async (params?: { status?: string; search?: string }) => {
    const q = new URLSearchParams(params as any).toString();
    return request(`/tournaments${q ? '?' + q : ''}`);
  },

  getTournamentById: async (id: string) => {
    return request(`/tournaments/${id}`);
  },

  createTournament: async (data: any) => {
    return request('/tournaments', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  updateTournament: async (id: string, data: any) => {
    return request(`/tournaments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  deleteTournament: async (id: string) => {
    return request(`/tournaments/${id}`, {
      method: 'DELETE'
    });
  },

  addTournamentTeams: async (id: string, teams: string[]) => {
    return request(`/tournaments/${id}/teams`, {
      method: 'POST',
      body: JSON.stringify({ teams })
    });
  },

  removeTournamentTeam: async (id: string, teamId: string) => {
    return request(`/tournaments/${id}/teams/${teamId}`, {
      method: 'DELETE'
    });
  },

  generateTournamentMatches: async (id: string, options?: any) => {
    return request(`/tournaments/${id}/generate-matches`, {
      method: 'POST',
      body: JSON.stringify(options || {})
    });
  },

  previewTournamentMatches: async (id: string, options?: any) => {
    return request(`/tournaments/${id}/preview-matches`, {
      method: 'POST',
      body: JSON.stringify(options || {})
    });
  },

  getGroupPointsTable: async (id: string) => {
    return request(`/tournaments/${id}/group-points-table`);
  },

  resolveTournamentTie: async (id: string, orderedTeamIds: string[]) => {
    return request(`/tournaments/${id}/resolve-tie`, {
      method: 'POST',
      body: JSON.stringify({ orderedTeamIds })
    });
  },

  updateTournamentGroups: async (id: string, payload: any) => {
    return request(`/tournaments/${id}/groups`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  getTournamentSchedule: async (id: string) => {
    return request(`/tournaments/${id}/schedule`);
  },

  getTournamentPointsTable: async (id: string) => {
    return request(`/tournaments/${id}/points-table`);
  },

  getTournamentStatistics: async (id: string) => {
    return request(`/tournaments/${id}/statistics`);
  },

  updateTournamentStatus: async (id: string, status: string) => {
    return request(`/tournaments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },

  registerTeamForTournament: async (tournamentId: string, payloadOrNotes?: string | { notes?: string }) => {
    const notes = typeof payloadOrNotes === 'string' ? payloadOrNotes : payloadOrNotes?.notes;
    return request(`/tournaments/${tournamentId}/register`, {
      method: 'POST',
      body: JSON.stringify({ notes })
    });
  },

  getMyTournamentRegistrations: async () => {
    return request('/tournaments/my-registrations');
  },

  getAllTournamentRegistrations: async (params?: { tournamentId?: string; status?: string; search?: string }) => {
    const q = new URLSearchParams(params as any).toString();
    return request(`/tournaments/registrations/all${q ? '?' + q : ''}`);
  },

  approveTournamentRegistration: async (regId: string) => {
    return request(`/tournaments/registrations/${regId}/approve`, {
      method: 'PATCH'
    });
  },

  rejectTournamentRegistration: async (regId: string, reason?: string) => {
    return request(`/tournaments/registrations/${regId}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ reason })
    });
  },

  getTournamentApprovedTeams: async (tournamentId: string) => {
    return request(`/tournaments/${tournamentId}/approved-teams`);
  },

  getPublicMatches: async () => {
    return request('/matches');
  },

  getPublicScorecard: async (matchId: string) => {
    return request(`/matches/${matchId}/scorecard`);
  },

  getAuditLogs: async () => {
    return request('/admin/audit-logs');
  },

  adminLogin: async (email: string, password?: string) => {
    const res = await request('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    if (res.token) {
      setAuthToken(res.token, 'ADMIN');
      if (res.user) setCurrentUser(res.user);
    }
    return res;
  },

  getAdminTeams: async () => {
    return request('/admin/teams');
  },

  saveAdminTeam: async (data: any) => {
    return request('/admin/teams', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  getAdminMatches: async () => {
    return request('/admin/matches');
  },

  deleteOfficial: async (id: string) => {
    return request(`/admin/officials/${id}`, {
      method: 'DELETE'
    });
  },

  deleteVenue: async (id: string) => {
    return request(`/admin/venues/${id}`, {
      method: 'DELETE'
    });
  },

  // --- DASHBOARD & MATCH MANAGEMENT ---
  getDashboard: async () => {
    return request('/scorer/dashboard');
  },

  getMatches: async (filter?: string) => {
    const query = filter ? `?filter=${filter}` : '';
    return request(`/scorer/matches${query}`);
  },

  getMatchSetup: async (matchId: string) => {
    return request(`/scorer/matches/${matchId}/setup`);
  },

  updateMatchVenue: async (matchId: string, venue: string) => {
    return request(`/scorer/matches/${matchId}/venue`, {
      method: 'PUT',
      body: JSON.stringify({ venue })
    });
  },

  saveDelayTimer: async (matchId: string, payload: any) => {
    return request(`/scorer/matches/${matchId}/delay-timer`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  getRule15Config: async () => {
    return request('/portal/rule-15');
  },

  getPrivacyPolicy: async () => {
    return request(`/portal/privacy-policy?_t=${Date.now()}`, { cache: 'no-store' });
  },

  getTermsOfUse: async () => {
    return request(`/portal/terms-of-use?_t=${Date.now()}`, { cache: 'no-store' });
  },

  getInfrastructure: async () => {
    return request(`/portal/infrastructure?_t=${Date.now()}`, { cache: 'no-store' });
  },

  getCfvdPages: async () => {
    return request(`/portal/cfvd-pages?_t=${Date.now()}`, { cache: 'no-store' });
  },

  startMatch: async (matchId: string, setup: any) => {
    return request(`/scorer/matches/${matchId}/start`, {
      method: 'POST',
      body: JSON.stringify(setup)
    });
  },

  acknowledgeProtocol: async (matchId: string, data?: any) => {
    return request(`/scorer/matches/${matchId}/acknowledge-protocol`, {
      method: 'POST',
      body: JSON.stringify(data || {})
    });
  },

  // --- LIVE SCORING ENGINE ---
  getLiveState: async (matchId: string) => {
    try {
      const res = await request(`/scorer/matches/${matchId}/live`);
      if (res && res.data) return res;
    } catch (_e) {}
    return request(`/matches/${matchId}/live`);
  },

  recordDelivery: async (matchId: string, delivery: any) => {
    const isOnline = typeof window !== 'undefined' && typeof window.navigator !== 'undefined' ? window.navigator.onLine : true;
    if (!isOnline) {
      OfflineQueue.enqueue(matchId, delivery);
      return {
        success: true,
        offlineQueued: true,
        message: 'Network offline. Delivery saved to local queue and will sync automatically.',
        queueCount: OfflineQueue.getQueue().length
      };
    }
    try {
      return await request(`/scorer/matches/${matchId}/deliveries`, {
        method: 'POST',
        body: JSON.stringify(delivery)
      });
    } catch (err: any) {
      if (
        (typeof window !== 'undefined' && !window.navigator?.onLine) ||
        err?.message?.includes('Network') ||
        err?.message?.includes('Failed to fetch') ||
        err?.message?.includes('Network request failed')
      ) {
        OfflineQueue.enqueue(matchId, delivery);
        return {
          success: true,
          offlineQueued: true,
          message: 'Connection dropped. Delivery queued offline.',
          queueCount: OfflineQueue.getQueue().length
        };
      }
      throw err;
    }
  },

  syncOfflineDeliveries: async () => {
    return await OfflineQueue.sync();
  },

  getOfflineQueueCount: () => {
    return OfflineQueue.getQueue().length;
  },

  undoDelivery: async (matchId: string) => {
    return request(`/scorer/matches/${matchId}/undo`, {
      method: 'POST'
    });
  },

  swapStrike: async (matchId: string) => {
    return request(`/scorer/matches/${matchId}/swap-strike`, {
      method: 'POST'
    });
  },

  changeBatter: async (matchId: string, payload: { target: 'striker' | 'nonStriker'; newBatterId?: string; newBatterName?: string; reason?: string; situation?: string }) => {
    return request(`/scorer/matches/${matchId}/change-batter`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  changeBowler: async (matchId: string, payload: { newBowlerId?: string; newBowlerName?: string; reason?: string; situation?: string; suspendCurrentBowler?: boolean }) => {
    return request(`/scorer/matches/${matchId}/change-bowler`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  endOver: async (matchId: string, nextBowlerId?: string) => {
    return request(`/scorer/matches/${matchId}/end-over`, {
      method: 'POST',
      body: JSON.stringify({ nextBowlerId })
    });
  },

  getPotmCandidates: async (matchId: string) => {
    return request(`/scorer/matches/${matchId}/potm-candidates`);
  },

  setPotm: async (matchId: string, playerId: string) => {
    return request(`/scorer/matches/${matchId}/potm`, {
      method: 'POST',
      body: JSON.stringify({ playerId })
    });
  },

  endInnings: async (matchId: string) => {
    return request(`/scorer/matches/${matchId}/end-innings`, {
      method: 'POST'
    });
  },

  startNextInnings: async (matchId: string) => {
    try {
      const res = await request(`/scorer/matches/${matchId}/start-next-innings`, { method: 'POST' });
      if (res && res.success) return res;
    } catch (_e) {}
    return request(`/scorer/matches/${matchId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'LIVE' })
    });
  },

  editDelivery: async (matchId: string, deliveryId: string, delivery: any) => {
    return request(`/scorer/matches/${matchId}/deliveries/${deliveryId}`, {
      method: 'PATCH',
      body: JSON.stringify(delivery)
    });
  },

  deleteDelivery: async (matchId: string, deliveryId: string) => {
    return request(`/scorer/matches/${matchId}/deliveries/${deliveryId}`, {
      method: 'DELETE'
    });
  },

  endMatch: async (matchId: string, payload?: any) => {
    return request(`/scorer/matches/${matchId}/end`, {
      method: 'POST',
      body: JSON.stringify(payload || {})
    });
  },

  correctMatchResult: async (matchId: string, payload?: any) => {
    return request(`/scorer/matches/${matchId}/correct-result`, {
      method: 'POST',
      body: JSON.stringify(payload || {})
    });
  },

  setRevisedOvers: async (matchId: string, payload: { totalOvers?: number; revisedTarget?: number; comments?: string }) => {
    return request(`/scorer/matches/${matchId}/revised-overs`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  getDlsState: async (matchId: string) => {
    return request(`/scorer/matches/${matchId}/dls`);
  },

  recordDlsInterruption: async (
    matchId: string,
    payload: {
      reason: 'Rain' | 'Bad Light' | 'Wet Ground' | 'Other Official Interruption';
      revisedOvers: number;
      interruptionTime?: string;
      expectedRestartTime?: string;
      inningsNumber?: number;
      expectedVersion?: number;
    }
  ) => {
    return request(`/scorer/matches/${matchId}/dls/interrupt`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  recalculateDls: async (matchId: string, payload?: { expectedVersion?: number }) => {
    return request(`/scorer/matches/${matchId}/dls/recalculate`, {
      method: 'POST',
      body: JSON.stringify(payload || {})
    });
  },

  approveDls: async (matchId: string, payload: { version?: number; notes?: string }) => {
    return request(`/scorer/matches/${matchId}/dls/approve`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  rejectDls: async (matchId: string, payload?: { notes?: string }) => {
    return request(`/scorer/matches/${matchId}/dls/reject`, {
      method: 'POST',
      body: JSON.stringify(payload || {})
    });
  },

  concludeDlsMatch: async (matchId: string, payload: { action: 'ABANDON' | 'NO_RESULT' | 'COMPLETE_DLS'; notes?: string }) => {
    return request(`/scorer/matches/${matchId}/dls/abandon`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  resumeMatch: async (matchId: string) => {
    return request(`/scorer/matches/${matchId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'LIVE' })
    });
  },


  editPlayingXI: async (matchId: string, payload: { teamId: string; playingXI: string[] }) => {
    return request(`/scorer/matches/${matchId}/playing-xi`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  startSuperOver: async (matchId: string, payload?: { battingTeamId?: string; bowlingTeamId?: string }) => {
    return request(`/scorer/matches/${matchId}/super-over`, {
      method: 'POST',
      body: JSON.stringify(payload || {})
    });
  },

  addBreak: async (matchId: string, payload: any) => {
    return request(`/scorer/matches/${matchId}/breaks`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  endBreak: async (matchId: string) => {
    return request(`/scorer/matches/${matchId}/end-break`, {
      method: 'POST'
    });
  },

  addSession: async (matchId: string, payload: any) => {
    return request(`/scorer/matches/${matchId}/sessions`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  addEndDay: async (matchId: string, payload: any) => {
    return request(`/scorer/matches/${matchId}/end-day`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  declareInnings: async (matchId: string) => {
    return request(`/scorer/matches/${matchId}/declare-innings`, {
      method: 'POST'
    });
  },

  updateMatchTimes: async (matchId: string, payload: { date?: string; startTime?: string; endTime?: string }) => {
    return request(`/scorer/matches/${matchId}/match-times`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  addPenalty: async (matchId: string, payload: { points: number; type: string; reason: string; targetTeamName?: string; targetTeamId?: string }) => {
    return request(`/scorer/matches/${matchId}/penalty`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  recordOtherWicket: async (matchId: string, payload: { playerId: string; wicketType: string; comments?: string; replacementBatterId?: string }) => {
    return request(`/scorer/matches/${matchId}/other-wicket`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  recordBallChange: async (matchId: string, payload: { ballType: string; over?: string; time?: string; comments?: string }) => {
    return request(`/scorer/matches/${matchId}/change-ball`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  saveUmpireAssessment: async (matchId: string, payload: any) => {
    return request(`/scorer/matches/${matchId}/umpire-assessment`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  changeTeamBeforeStart: async (matchId: string, payload: { battingTeamId: string; strikerId: string; nonStrikerId: string; bowlerId: string }) => {
    return request(`/scorer/matches/${matchId}/change-team`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  updateMatchStatus: async (matchId: string, status: string) => {
    return request(`/scorer/matches/${matchId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status })
    });
  },

  getUmpireDecisions: async (matchId: string) => {
    return request(`/scorer/matches/${matchId}/umpire-decisions`);
  },

  recordUmpireDecision: async (matchId: string, payload: any) => {
    return request(`/scorer/matches/${matchId}/umpire-decisions`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // --- AI FIELDING COMMENTARY ---
  getFieldingCommentary: async (matchId: string, data: { fieldingPosition: string; fielderId?: string; fielderName?: string }) => {
    return request(`/scorer/matches/${matchId}/fielding-commentary`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  // --- SCORECARD & PUBLIC LIVE ---
  getScorecard: async (matchId: string) => {
    return request(`/matches/${matchId}/scorecard`);
  },

  getPortalLive: async () => {
    return request('/portal/live');
  },

  // --- REAL-TIME SOCKET.IO CONNECTION ---
  connectSocket: (matchId: string, onUpdate: (data: any) => void, onStatusChange?: (connected: boolean) => void) => {
    if (currentSocket) {
      currentSocket.disconnect();
    }

    try {
      currentSocket = io(SOCKET_URL, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10000
      });

      currentSocket.on('connect', () => {
        onStatusChange?.(true);
        currentSocket?.emit('join:match', matchId);
      });

      currentSocket.on('disconnect', () => {
        onStatusChange?.(false);
      });

      currentSocket.on('score:update', (payload) => {
        if (!payload.matchId || payload.matchId === matchId) {
          onUpdate(payload);
        }
      });

      return currentSocket;
    } catch (_e) {
      console.warn('Socket.IO connection could not be established; falling back to REST.');
      onStatusChange?.(false);
      return null;
    }
  },

  connectLiveSocket: (onUpdate: (data: any) => void, onStatusChange?: (connected: boolean) => void) => {
    try {
      const sock = io(SOCKET_URL, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10000
      });

      sock.on('connect', () => {
        onStatusChange?.(true);
        sock.emit('join:live');
      });

      sock.on('disconnect', () => {
        onStatusChange?.(false);
      });

      sock.on('score:update', (payload) => {
        if (payload?.matchId) {
          onUpdate(payload);
        }
      });

      return sock;
    } catch (_e) {
      onStatusChange?.(false);
      return null;
    }
  },

  disconnectSocket: () => {
    if (currentSocket) {
      currentSocket.disconnect();
      currentSocket = null;
    }
  }
};

export const PlayerApi = {
  // --- PLAYER AUTHENTICATION ---
  register: async (payload: {
    name: string;
    email: string;
    mobile?: string;
    role?: string;
    category?: string;
    taluk?: string;
    battingStyle?: string;
    bowlingStyle?: string;
    clubChoice?: string;
  }) => {
    return request('/player/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  login: async (identifier: string) => {
    return request('/player/login', {
      method: 'POST',
      body: JSON.stringify({ nameOrEmail: identifier })
    });
  },

  verifyOtp: async (identifier: string, otp: string) => {
    const res = await request('/player/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ nameOrEmail: identifier, otp })
    });
    if (res.token) {
      setAuthToken(res.token, 'PLAYER');
      if (res.user) setCurrentUser(res.user);
    }
    return res;
  },

  // --- PROTECTED PLAYER OPERATIONS ---
  getProfile: async () => {
    return request('/player/profile');
  },

  updateProfile: async (updates: {
    name?: string;
    aadhaar?: string;
    battingStyle?: string;
    bowlingStyle?: string;
    jerseyNumber?: number;
    mobile?: string;
    taluk?: string;
    photo?: string | null;
    image_path?: string | null;
    player_details?: Record<string, any>;
    [key: string]: any;
  }) => {
    return request('/player/profile', {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  },

  uploadPhoto: async (photo: string) => {
    return request('/player/upload-photo', {
      method: 'POST',
      body: JSON.stringify({ photo, image_path: photo })
    });
  },

  getTeam: async () => {
    return request('/player/team');
  },

  getMatches: async () => {
    return request('/player/matches');
  },

  getMatchById: async (id: string) => {
    return request(`/player/matches/${id}`);
  },

  getScorecard: async (id: string) => {
    try {
      const res = await request(`/player/matches/${id}/scorecard`);
      if (res && (res.scorecard || res.data)) return res;
    } catch (_e) {}
    return request(`/matches/${id}/scorecard`);
  },

  getStatistics: async () => {
    return request('/player/statistics');
  },

  getNotifications: async () => {
    return request('/player/notifications');
  },

  getCareerRatings: async (playerId?: string) => {
    return request(playerId ? `/players/${playerId}/career-ratings` : '/player/career-ratings');
  },

  getPlayerForm: async (playerId?: string, matches: number = 5) => {
    return request(playerId ? `/players/${playerId}/form?matches=${matches}` : `/player/form?matches=${matches}`);
  },

  getDistrictBenchmarks: async (format: string = 'ALL') => {
    return request(`/player/rating-benchmarks/district?format=${encodeURIComponent(format)}`);
  },

  searchByEmail: async (email: string, signal?: AbortSignal) => {
    return request(`/players/search?email=${encodeURIComponent(email)}`, { signal });
  },

  getProfileByEmail: async (email: string, lookupToken?: string | null, signal?: AbortSignal) => {
    const headers: Record<string, string> = {};
    if (lookupToken) headers['x-lookup-token'] = lookupToken;
    return request(`/players/profile-by-email?email=${encodeURIComponent(email)}`, {
      headers,
      signal
    });
  },

  getPlayerRatings: async (playerId?: string) => {
    return request(playerId ? `/players/${playerId}/ratings` : '/player/ratings');
  },

  getRatingsLeaderboard: async (params?: { category?: string; format?: string; limit?: number }) => {
    const query = new URLSearchParams();
    if (params?.category) query.append('category', params.category);
    if (params?.format) query.append('format', params.format);
    if (params?.limit) query.append('limit', String(params.limit));
    const qs = query.toString();
    return request(`/players/leaderboards/ratings${qs ? `?${qs}` : ''}`);
  },

  logout: async () => {
    return ScorerApi.logout();
  }
};

export const TeamApi = {
  // --- TEAM REGISTRATION & AUTHENTICATION ---
  register: async (payload: {
    teamName: string;
    coachName: string;
    coachEmail: string;
    taluk?: string;
    city?: string;
    players: Array<{ name: string; email: string; role?: string; jerseyNumber?: number }>;
  }) => {
    return request('/team/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  login: async (coachName: string, coachEmail: string) => {
    return request('/team/login', {
      method: 'POST',
      body: JSON.stringify({ coachName, coachEmail })
    });
  },

  verifyOtp: async (coachEmail: string, otp: string) => {
    const res = await request('/team/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ coachEmail, otp })
    });
    if (res.token) {
      setAuthToken(res.token, 'TEAM');
      if (res.user) setCurrentUser(res.user);
    }
    return res;
  },

  // --- PROTECTED TEAM OPERATIONS ---
  getProfile: async () => {
    return request('/team/profile');
  },

  updateProfile: async (updates: {
    coachName?: string;
    coachPhone?: string;
    certification?: string;
    homeGround?: string;
    captain?: string;
    viceCaptain?: string;
    teamLogo?: string;
    photo?: string | null;
    image_path?: string | null;
    logo?: string | null;
  }) => {
    return request('/team/profile', {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  },

  uploadPhoto: async (photo: string) => {
    return request('/team/upload-photo', {
      method: 'POST',
      body: JSON.stringify({ photo, logo: photo, image_path: photo })
    });
  },

  submitAllocation: async (matchId: string, payload: {
    playingXI: string[];
    substitutes: string[];
    lineup?: any[];
    captainId?: string;
    viceCaptainId?: string;
    wicketKeeperId?: string;
  }) => {
    return request(`/team/matches/${matchId}/allocate`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },


  searchRegisteredPlayers: async (query: string) => {
    return request(`/team/search-players?q=${encodeURIComponent(query)}`);
  },

  lookupRegisteredPlayer: async (params: string | { playerId?: string; email?: string; associationPlayerId?: string }) => {
    if (typeof params === 'string') {
      return request(`/team/lookup-player?email=${encodeURIComponent(params)}`);
    }
    const qs = new URLSearchParams();
    if (params.playerId) qs.set('playerId', params.playerId);
    if (params.email) qs.set('email', params.email);
    if (params.associationPlayerId) qs.set('associationPlayerId', params.associationPlayerId);
    return request(`/team/lookup-player?${qs.toString()}`);
  },

  addPlayer: async (payload: {
    playerId?: string;
    associationPlayerId?: string;
    name?: string;
    email?: string;
    role?: string;
    jerseyNumber?: number;
    battingStyle?: string;
    bowlingStyle?: string;
    mobile?: string;
    phone?: string;
    aadhaar?: string;
  }) => {
    return request('/team/players', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  registerPlayer: async (payload: Record<string, any>) => {
    return request('/team/register-player', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  updatePlayer: async (playerId: string, payload: {
    name?: string;
    email?: string;
    role?: string;
    jerseyNumber?: number;
    battingStyle?: string;
    bowlingStyle?: string;
    mobile?: string;
    aadhaar?: string;
  }) => {
    return request(`/team/players/${playerId}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  deletePlayer: async (playerId: string) => {
    return request(`/team/players/${playerId}`, {
      method: 'DELETE'
    });
  },

  getSquad: async () => {
    return request('/team/squad');
  },

  getMatches: async () => {
    return request('/team/matches');
  },

  getMatchById: async (id: string) => {
    return request(`/team/matches/${id}`);
  },

  getScorecard: async (id: string) => {
    try {
      const res = await request(`/team/matches/${id}/scorecard`);
      if (res && (res.scorecard || res.data)) return res;
    } catch (_e) {}
    return request(`/matches/${id}/scorecard`);
  },

  getStatistics: async () => {
    return request('/team/statistics');
  },

  getPlayerStatistics: async () => {
    return request('/team/players/statistics');
  },

  getNotifications: async () => {
    return request('/team/notifications');
  },

  markNotificationRead: async (id: string) => {
    return request(`/team/notifications/${id}/read`, {
      method: 'PUT'
    });
  },

  // --- TOURNAMENTS & REGISTRATION ---
  getTournaments: async (params?: { status?: string; search?: string }) => {
    const q = new URLSearchParams(params as any).toString();
    return request(`/tournaments${q ? '?' + q : ''}`);
  },

  getTournamentRoadmap: async (tournamentId?: string) => {
    const q = tournamentId ? `?tournamentId=${encodeURIComponent(tournamentId)}` : '';
    return request(`/portal/tournament-roadmap${q}`);
  },

  registerForTournament: async (tournamentId: string, payloadOrNotes?: string | { notes?: string }) => {
    const notes = typeof payloadOrNotes === 'string' ? payloadOrNotes : payloadOrNotes?.notes;
    return request(`/tournaments/${tournamentId}/register`, {
      method: 'POST',
      body: JSON.stringify({ notes })
    });
  },

  getMyRegistrations: async () => {
    return request('/tournaments/my-registrations');
  },

  getTournamentApprovedTeams: async (tournamentId: string) => {
    return request(`/tournaments/${tournamentId}/approved-teams`);
  }
};

export const UmpireApi = {
  // --- UMPIRE PROFILE ---
  getProfile: async () => {
    return request('/umpire/profile');
  },

  updateProfile: async (payload: {
    mobile?: string;
    taluk?: string;
    certificationLevel?: string;
    experienceYears?: number;
    name?: string;
  }) => {
    return request('/umpire/profile', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  // --- ASSIGNED MATCHES ---
  getMatches: async (filter?: string) => {
    const q = filter ? `?filter=${encodeURIComponent(filter)}` : '';
    return request(`/umpire/matches${q}`);
  },

  // --- MATCH SUPERVISION & DETAILS ---
  getMatchById: async (matchId: string) => {
    return request(`/umpire/matches/${matchId}`);
  },

  // --- MATCH CONTROL ---
  startMatch: async (matchId: string, payload?: { tossWinner?: string; tossWinnerId?: string; tossDecision?: string }) => {
    return request(`/umpire/matches/${matchId}/start`, {
      method: 'PUT',
      body: JSON.stringify(payload || {})
    });
  },

  updateMatchStatus: async (matchId: string, status: string, reason?: string) => {
    return request(`/umpire/matches/${matchId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, reason })
    });
  },

  requestPostponement: async (matchId: string, reasonOrPayload: string | { reason: string; notes?: string }, notes?: string) => {
    const bodyObj = typeof reasonOrPayload === 'string'
      ? { reason: reasonOrPayload, notes }
      : reasonOrPayload;
    return request(`/umpire/matches/${matchId}/request-postponement`, {
      method: 'POST',
      body: JSON.stringify(bodyObj)
    });
  },

  // --- UMPIRE DECISIONS ---
  recordDecision: async (
    matchId: string,
    decision: {
      decisionType: string;
      description?: string;
      inning?: number;
      over?: number;
      ball?: number;
    }
  ) => {
    return request(`/umpire/matches/${matchId}/decisions`, {
      method: 'POST',
      body: JSON.stringify(decision)
    });
  },

  getDecisions: async (matchId: string) => {
    return request(`/umpire/matches/${matchId}/decisions`);
  },

  // --- CONFIRM RESULT ---
  confirmResult: async (
    matchId: string,
    payload: {
      resultSummary?: string;
      result?: string;
      notes?: string;
      playerOfMatch?: string;
    }
  ) => {
    return request(`/umpire/matches/${matchId}/result`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  logout: async () => {
    return ScorerApi.logout();
  }
};

export const fetchMasterSettings = async (category?: string) => {
  const query = category ? `?category=${encodeURIComponent(category)}` : '';
  try {
    const res = await request(`/master-settings${query}`);
    if (res && (res.success || Array.isArray(res) || Array.isArray(res.data) || res.grouped)) {
      return res;
    }
  } catch (err) {}

  try {
    const adminRes = await request(`/admin/master-settings${query}`);
    if (adminRes && (adminRes.success || Array.isArray(adminRes) || Array.isArray(adminRes.data) || adminRes.grouped)) {
      return adminRes;
    }
  } catch (adminErr) {}

  return { success: false, data: [], grouped: {} };
};

// ============================================================================
// DUAL-ADMIN ACCESS CONTROL & SECURITY API (CFVD Apex Protocol)
// ============================================================================
export const AdminSecurityApi = {
  getActiveAdmins: async () => {
    return request('/admin/access/admins');
  },
  searchCandidate: async (email: string) => {
    return request(`/admin/access/candidates?email=${encodeURIComponent(email)}`);
  },
  requestPromote: async (payload: { email: string; name?: string; approver1Id?: string; approver2Id?: string }) => {
    return request('/admin/access/promote/request', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  verifyDualOtp: async (requestId: string, otp1: string, otp2: string) => {
    return request(`/admin/access/requests/${requestId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ otp1, otp2 })
    });
  },
  resendDualOtp: async (requestId: string) => {
    return request(`/admin/access/requests/${requestId}/resend`, {
      method: 'POST'
    });
  },
  verifyCandidateOtp: async (requestId: string, code: string) => {
    return request(`/admin/access/promote/${requestId}/candidate-verify`, {
      method: 'POST',
      body: JSON.stringify({ code })
    });
  },
  requestRemove: async (targetAdminId: string, approver1Id?: string, approver2Id?: string) => {
    return request('/admin/access/remove/request', {
      method: 'POST',
      body: JSON.stringify({ targetAdminId, approver1Id, approver2Id })
    });
  },
  verifyRemove: async (requestId: string, otp1: string, otp2: string) => {
    return request(`/admin/access/remove/${requestId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ otp1, otp2 })
    });
  },
  getSecurityRequests: async () => {
    return request('/admin/access/requests');
  },
  getSecurityAuditLogs: async () => {
    return request('/admin/access/audit');
  }
};

export const authService = ScorerApi;

