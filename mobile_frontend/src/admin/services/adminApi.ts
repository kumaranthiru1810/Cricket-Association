/**
 * src/admin/services/adminApi.ts
 * Dedicated API Service for Cricket Association Professional Admin Panel.
 * Connects to Express backend database endpoints.
 */

import { Platform } from 'react-native';
import { API_URL, getAuthToken } from '../../services/api';
export { API_URL };

const ADMIN_TOKEN_KEY = 'cfvd_admin_token';
const ADMIN_USER_KEY = 'cfvd_admin_user';
const SUPER_ADMIN_TOKEN_KEY = 'cfvd_super_admin_token';
const SUPER_ADMIN_USER_KEY = 'cfvd_super_admin_user';

let memoryAdminToken: string | null = null;
let memoryAdminUser: any | null = null;
let memorySuperAdminToken: string | null = null;
let memorySuperAdminUser: any | null = null;

export const getStoredSuperAdminToken = (): string | null => {
  if (memorySuperAdminToken) return memorySuperAdminToken;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      return (
        localStorage.getItem(SUPER_ADMIN_TOKEN_KEY) ||
        (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(SUPER_ADMIN_TOKEN_KEY) : null)
      );
    } catch (_e) {
      return null;
    }
  }
  return null;
};

export const setStoredSuperAdminToken = (token: string | null, remember = true) => {
  memorySuperAdminToken = token;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      if (!token) {
        localStorage.removeItem(SUPER_ADMIN_TOKEN_KEY);
        if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(SUPER_ADMIN_TOKEN_KEY);
      } else if (remember) {
        localStorage.setItem(SUPER_ADMIN_TOKEN_KEY, token);
      } else if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(SUPER_ADMIN_TOKEN_KEY, token);
      }
    } catch (_e) {}
  }
};

export const setStoredSuperAdminUser = (user: any | null, remember = true) => {
  memorySuperAdminUser = user;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      if (!user) {
        localStorage.removeItem(SUPER_ADMIN_USER_KEY);
        if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(SUPER_ADMIN_USER_KEY);
      } else {
        const str = JSON.stringify(user);
        if (remember) {
          localStorage.setItem(SUPER_ADMIN_USER_KEY, str);
        } else if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem(SUPER_ADMIN_USER_KEY, str);
        }
      }
    } catch (_e) {}
  }
};

export const getStoredAdminToken = (): string | null => {
  if (memoryAdminToken) return memoryAdminToken;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      return (
        localStorage.getItem(ADMIN_TOKEN_KEY) ||
        (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(ADMIN_TOKEN_KEY) : null) ||
        localStorage.getItem('auth_token') ||
        (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('auth_token') : null)
      );
    } catch (_e) {
      return null;
    }
  }
  return null;
};

export const setStoredAdminToken = (token: string | null, remember = true) => {
  memoryAdminToken = token;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      if (!token) {
        localStorage.removeItem(ADMIN_TOKEN_KEY);
        if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(ADMIN_TOKEN_KEY);
      } else if (remember) {
        localStorage.setItem(ADMIN_TOKEN_KEY, token);
      } else if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
      }
    } catch (_e) {}
  }
};

export const getStoredAdminUser = (): any | null => {
  if (memoryAdminUser) return memoryAdminUser;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      const str = localStorage.getItem(ADMIN_USER_KEY) || (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(ADMIN_USER_KEY) : null);
      if (!str) return null;
      memoryAdminUser = JSON.parse(str);
      return memoryAdminUser;
    } catch (e) {
      return null;
    }
  }
  return null;
};

export const setStoredAdminUser = (user: any | null, remember = true) => {
  memoryAdminUser = user;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      if (!user) {
        localStorage.removeItem(ADMIN_USER_KEY);
        if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(ADMIN_USER_KEY);
      } else {
        const str = JSON.stringify(user);
        if (remember) {
          localStorage.setItem(ADMIN_USER_KEY, str);
        } else if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem(ADMIN_USER_KEY, str);
        }
      }
    } catch (_e) {}
  }
};

async function adminRequest(endpoint: string, options: RequestInit = {}) {
  const token = getStoredAdminToken() || getStoredSuperAdminToken() || getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };

  const url = `${API_URL}${endpoint}`;
  try {
    const res = await fetch(url, {
      ...options,
      headers: { ...headers, ...(options.headers as any) }
    });

    let data: any = {};
    try {
      data = await res.json();
    } catch (parseErr) {
      data = {};
    }

    if (!res.ok) {
      const rawError = String(data.message || data.error || '');
      const isRawApiError =
        !rawError ||
        /\/api\/|Cannot (GET|POST|PUT|PATCH|DELETE)|404 Not Found|HTTP \d{3}|Cannot read properties/i.test(rawError);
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

    return data;
  } catch (err: any) {
    console.warn(`[AdminApi] ${endpoint} error:`, err?.message || err);
    throw err;
  }
}

export const adminApi = {
  // 1. Auth
  login: async (email: string, password: string) => {
    return adminRequest('/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
  },

  superAdminLogin: async (email: string, password: string) => {
    return adminRequest('/auth/super-admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
  },

  getMe: async () => {
    return adminRequest('/admin/me');
  },

  // 2. Dashboard Stats & Feeds
  getDashboardStats: async () => {
    return adminRequest('/admin/dashboard-stats');
  },

  // 3. Users Management
  getUsers: async (params?: { search?: string; role?: string; status?: string; teamId?: string }) => {
    const cleanParams: Record<string, string> = {};
    if (params?.search) cleanParams.search = params.search;
    if (params?.role && params.role !== 'ALL') cleanParams.role = params.role;
    if (params?.status && params.status !== 'ALL') cleanParams.status = params.status;
    if (params?.teamId && params.teamId !== 'ALL') cleanParams.teamId = params.teamId;
    const query = new URLSearchParams(cleanParams).toString();
    return adminRequest(`/admin/users${query ? '?' + query : ''}`);
  },

  getAdministrators: async () => {
    return adminRequest('/admin/administrators');
  },

  createAdministrator: async (data: { name: string; email: string; mobile?: string; password: string; admin_level?: string; is_super_admin?: boolean }) => {
    return adminRequest('/admin/administrators', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  updateAdministrator: async (id: string, data: { name?: string; email?: string; mobile?: string; password?: string; admin_level?: string; status?: string; is_super_admin?: boolean }) => {
    return adminRequest(`/admin/administrators/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  deleteAdministrator: async (id: string) => {
    return adminRequest(`/admin/administrators/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  updateUserStatus: async (
    id: string,
    status: string,
    options?: { reason?: string; suspendFrom?: string; suspendTo?: string }
  ) => {
    return adminRequest(`/admin/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ...(options || {}) })
    });
  },

  updateUser: async (id: string, data: any) => {
    return adminRequest(`/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  createUser: async (data: {
    name: string;
    email: string;
    mobile?: string;
    role: string;
    password?: string;
    status?: string;
    aadhaar?: string;
    [key: string]: any;
  }) => {
    return adminRequest('/admin/users', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  createTeam: async (data: {
    name: string;
    shortName?: string;
    coachName?: string;
    coachEmail?: string;
    coachPhone?: string;
    coachMobile?: string;
    coachAadhaar?: string;
    password?: string;
    city?: string;
    taluk?: string;
    players?: Array<{ name: string; email: string; phone?: string; aadhaar?: string; role?: string }>;
  }) => {
    return adminRequest('/admin/teams', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  deleteUser: async (id: string) => {
    return adminRequest(`/admin/users/${id}`, {
      method: 'DELETE'
    });
  },

  verifyPlayerPhoto: async (id: string, status: 'VERIFIED' | 'REJECTED', reason?: string) => {
    return adminRequest(`/admin/users/${id}/photo-verification`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason })
    });
  },

  // Super Admin Nodemailer Email OTP Security Verification & Dynamic Admin Management
  sendSuperAdminOtp: async (action: string, targetData?: any, targetId?: string, targetEmail?: string) => {
    return adminRequest('/admin/otp/send', {
      method: 'POST',
      body: JSON.stringify({ action, targetData, targetId, targetEmail })
    });
  },

  resendSuperAdminOtp: async (sessionId: string) => {
    return adminRequest('/admin/otp/resend', {
      method: 'POST',
      body: JSON.stringify({ sessionId })
    });
  },

  verifySuperAdminOtp: async (sessionId: string, otp: string) => {
    return adminRequest('/admin/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ sessionId, otp })
    });
  },

  approveAdmin: async (payload: { targetId?: string; targetEmail?: string; targetName?: string; sessionId?: string; otp?: string }) => {
    return adminRequest('/admin/approve', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  rejectAdmin: async (payload: { targetId?: string; targetEmail?: string; targetName?: string; sessionId?: string; otp?: string }) => {
    return adminRequest('/admin/reject', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  createAdminAccount: async (payload: { name: string; email: string; mobile?: string; password?: string; roleLevel?: string; sessionId?: string; otp?: string }) => {
    return adminRequest('/admin/create', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  getSmtpStatus: async () => {
    return adminRequest('/admin/smtp/status');
  },

  // Dual-Admin Security Authorization (Super-Admin Protocol fallback)
  requestDualAdminOtp: async (action: 'CREATE_ADMIN' | 'PROMOTE_ADMIN', targetData: any) => {
    return adminRequest('/admin/dual-auth/request', {
      method: 'POST',
      body: JSON.stringify({ action, targetData })
    });
  },

  verifyDualAdminAuth: async (authSessionId: string, admin1Otp: string, admin2Otp?: string) => {
    return adminRequest('/admin/dual-auth/verify', {
      method: 'POST',
      body: JSON.stringify({ authSessionId, admin1Otp, otp: admin1Otp, admin2Otp })
    });
  },

  // 4. Players Management
  getPlayers: async (params?: { search?: string; team?: string; role?: string; status?: string }) => {
    const query = new URLSearchParams(params as any).toString();
    return adminRequest(`/admin/players${query ? '?' + query : ''}`);
  },

  createPlayer: async (data: any) => {
    return adminRequest('/admin/players', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  updatePlayer: async (id: string, data: any) => {
    return adminRequest(`/admin/players/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  // 5. Teams Management
  getTeams: async (params?: { search?: string; status?: string }) => {
    const query = new URLSearchParams(params as any).toString();
    return adminRequest(`/admin/teams-list${query ? '?' + query : ''}`);
  },

  getTeamById: async (id: string) => {
    return adminRequest(`/admin/teams-list/${id}`);
  },

  updateTeamStatus: async (id: string, status: string) => {
    return adminRequest(`/admin/teams-list/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },

  updateTeamRegistration: async (
    id: string,
    data: { teamName?: string; coachName?: string; coachEmail?: string; coachPhone?: string; taluk?: string; password?: string; registrationDate?: string }
  ) => {
    return adminRequest(`/admin/teams/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  updateTeamMember: async (teamId: string, playerId: string, data: any) => {
    return adminRequest(`/admin/teams/${encodeURIComponent(teamId)}/players/${encodeURIComponent(playerId)}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  // 6. Tournaments Management
  getTournaments: async (params?: { status?: string; search?: string }) => {
    const q = new URLSearchParams(params as any).toString();
    return adminRequest(`/admin/tournaments${q ? '?' + q : ''}`);
  },

  getTournamentById: async (id: string) => {
    return adminRequest(`/admin/tournaments/${id}`);
  },

  createTournament: async (data: any) => {
    return adminRequest('/admin/tournaments', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  updateTournament: async (id: string, data: any) => {
    return adminRequest(`/admin/tournaments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  deleteTournament: async (id: string) => {
    return adminRequest(`/admin/tournaments/${id}`, {
      method: 'DELETE'
    });
  },

  addTournamentTeams: async (id: string, teams: string[]) => {
    return adminRequest(`/admin/tournaments/${id}/teams`, {
      method: 'POST',
      body: JSON.stringify({ teams })
    });
  },

  removeTournamentTeam: async (id: string, teamId: string) => {
    return adminRequest(`/admin/tournaments/${id}/teams/${teamId}`, {
      method: 'DELETE'
    });
  },

  generateTournamentMatches: async (id: string, options?: any) => {
    return adminRequest(`/admin/tournaments/${id}/generate-matches`, {
      method: 'POST',
      body: JSON.stringify(options || {})
    });
  },

  previewTournamentMatches: async (id: string, options?: any) => {
    return adminRequest(`/admin/tournaments/${id}/preview-matches`, {
      method: 'POST',
      body: JSON.stringify(options || {})
    });
  },

  getTournamentSchedule: async (id: string) => {
    return adminRequest(`/admin/tournaments/${id}/schedule`);
  },

  getTournamentPointsTable: async (id: string) => {
    return adminRequest(`/admin/tournaments/${id}/points-table`);
  },

  getTournamentStatistics: async (id: string) => {
    return adminRequest(`/admin/tournaments/${id}/statistics`);
  },

  updateTournamentStatus: async (id: string, status: string) => {
    return adminRequest(`/admin/tournaments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },

  getAllTournamentRegistrations: async (tournamentId?: string, status?: string) => {
    const params = new URLSearchParams();
    if (tournamentId && tournamentId !== 'ALL') params.append('tournamentId', tournamentId);
    if (status && status !== 'ALL') params.append('status', status);
    const q = params.toString();
    return adminRequest(`/admin/tournaments/registrations/all${q ? '?' + q : ''}`);
  },

  approveTournamentRegistration: async (regId: string) => {
    return adminRequest(`/admin/tournaments/registrations/${regId}/approve`, {
      method: 'PATCH'
    });
  },

  rejectTournamentRegistration: async (regId: string, reason?: string) => {
    return adminRequest(`/admin/tournaments/registrations/${regId}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ reason })
    });
  },

  getTournamentApprovedTeams: async (tournamentId: string) => {
    return adminRequest(`/admin/tournaments/${tournamentId}/approved-teams`);
  },

  allocateTournamentGroups: async (id: string, config: any) => {
    return adminRequest(`/admin/tournaments/${id}/groups/allocate`, {
      method: 'POST',
      body: JSON.stringify(config)
    });
  },

  moveTeamBetweenGroups: async (id: string, payload: { teamId: string; fromGroupId?: string; toGroupId: string }) => {
    return adminRequest(`/admin/tournaments/${id}/groups/move-team`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  confirmTournamentGroups: async (id: string) => {
    return adminRequest(`/admin/tournaments/${id}/groups/confirm`, {
      method: 'POST'
    });
  },

  updateQualificationConfig: async (id: string, config: any) => {
    return adminRequest(`/admin/tournaments/${id}/qualification-config`, {
      method: 'PUT',
      body: JSON.stringify(config)
    });
  },

  previewTournamentSchedule: async (id: string, options?: any) => {
    return adminRequest(`/admin/tournaments/${id}/preview-schedule`, {
      method: 'POST',
      body: JSON.stringify(options || {})
    });
  },

  getTournamentStandings: async (id: string) => {
    return adminRequest(`/admin/tournaments/${id}/standings`);
  },

  resolveTournamentTie: async (id: string, payload: { groupId?: string; resolvedOrder: string[]; reason?: string }) => {
    return adminRequest(`/admin/tournaments/${id}/resolve-tie`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  generateNextStage: async (id: string) => {
    return adminRequest(`/admin/tournaments/${id}/generate-next-stage`, {
      method: 'POST'
    });
  },

  getTournamentBracket: async (id: string) => {
    return adminRequest(`/admin/tournaments/${id}/bracket`);
  },

  withdrawTournamentTeam: async (id: string, payload: { teamId: string; reason?: string; rule?: string }) => {
    return adminRequest(`/admin/tournaments/${id}/withdraw`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  checkPlayerEligibility: async (id: string, payload: { teamId: string; playerIds?: string[] }) => {
    return adminRequest(`/admin/tournaments/${id}/eligibility-check`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  simulateTournamentWhatIf: async (id: string, simulatedResults: any[]) => {
    return adminRequest(`/admin/tournaments/${id}/simulate`, {
      method: 'POST',
      body: JSON.stringify({ simulatedResults })
    });
  },

  reverseMatchResult: async (matchId: string, options?: { reopenMatch?: boolean; force?: boolean }) => {
    return adminRequest(`/admin/matches/${matchId}/reverse-result`, {
      method: 'POST',
      body: JSON.stringify(options || {})
    });
  },

  getTournamentRecords: async (id: string) => {
    return adminRequest(`/admin/tournaments/${encodeURIComponent(id)}/records`);
  },

  importTournamentRecords: async (id: string, payload: any) => {
    return adminRequest(`/admin/tournaments/${encodeURIComponent(id)}/records/import`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // 6b. Venues & Grounds Management
  getVenues: async () => {
    return adminRequest('/admin/venues');
  },

  saveVenue: async (data: any) => {
    return adminRequest('/admin/venues', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  deleteVenue: async (id: string) => {
    return adminRequest(`/admin/venues/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  // 7. Matches Management
  getMatches: async () => {
    return adminRequest('/admin/matches');
  },

  createMatch: async (data: any) => {
    return adminRequest('/admin/matches', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  deleteMatch: async (id: string) => {
    return adminRequest(`/admin/matches/${id}`, {
      method: 'DELETE'
    });
  },

  updateMatch: async (id: string, data: any) => {
    return adminRequest(`/admin/matches/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    });
  },

  postponeMatch: async (id: string, reason: string) => {
    return adminRequest(`/admin/matches/${id}/postpone`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  },

    confirmMatchSchedule: async (id: string) => {
    return adminRequest(`/admin/matches/${id}/confirm-schedule`, {
      method: 'POST'
    });
  },

  rescheduleMatch: async (id: string, newDate: string, newTime: string, reason?: string) => {
    return adminRequest(`/admin/matches/${id}/reschedule`, {
      method: 'POST',
      body: JSON.stringify({ newDate, newTime, reason })
    });
  },

  getPostponementRequests: async () => {
    return adminRequest('/admin/matches/postponement-requests');
  },

  reviewPostponementRequest: async (id: string, decision: 'APPROVE' | 'REJECT', reviewNotes?: string) => {
    return adminRequest(`/admin/matches/${id}/postponement-requests/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, reviewNotes })
    });
  },

  // 8. Approvals Pipeline
  getApprovals: async () => {
    return adminRequest('/admin/approvals');
  },

  handleApproval: async (type: string, id: string, action: 'approve' | 'reject' | 'delete' | 'restore', reason?: string) => {
    return adminRequest(`/admin/approvals/${type}/${id}`, {
      method: 'POST',
      body: JSON.stringify({ action, reason })
    });
  },

  // 9. Live Scoring
  getLiveScoring: async () => {
    return adminRequest('/admin/live-scoring');
  },

  // 10. Statistics
  getStatistics: async () => {
    return adminRequest('/admin/statistics');
  },

  // 11. Notifications
  getNotifications: async () => {
    return adminRequest('/admin/notifications');
  },

  createNotification: async (data: any) => {
    return adminRequest('/admin/notifications', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  markNotificationRead: async (id: string) => {
    return adminRequest(`/admin/notifications/${id}/read`, {
      method: 'PATCH'
    });
  },

  deleteNotification: async (id: string) => {
    return adminRequest(`/admin/notifications/${id}`, {
      method: 'DELETE'
    });
  },

  // 11B. Super Admin Activity Notifications (DB-persisted Admin audit notifications)
  getSuperAdminNotifications: async (limit = 50) => {
    const saToken = getStoredSuperAdminToken();
    return adminRequest(`/admin/super-admin-notifications?limit=${limit}`, {
      ...(saToken ? { headers: { Authorization: `Bearer ${saToken}` } } : {})
    });
  },

  markSuperAdminNotificationRead: async (id: string) => {
    const saToken = getStoredSuperAdminToken();
    return adminRequest(`/admin/super-admin-notifications/${id}/read`, {
      method: 'PATCH',
      ...(saToken ? { headers: { Authorization: `Bearer ${saToken}` } } : {})
    });
  },

  markAllSuperAdminNotificationsRead: async () => {
    const saToken = getStoredSuperAdminToken();
    return adminRequest('/admin/super-admin-notifications/read-all', {
      method: 'PATCH',
      ...(saToken ? { headers: { Authorization: `Bearer ${saToken}` } } : {})
    });
  },

  deleteSuperAdminNotification: async (id: string) => {
    const saToken = getStoredSuperAdminToken();
    return adminRequest(`/admin/super-admin-notifications/${id}`, {
      method: 'DELETE',
      ...(saToken ? { headers: { Authorization: `Bearer ${saToken}` } } : {})
    });
  },

  // 12. Content Management
  getContent: async () => {
    return adminRequest('/admin/content');
  },

  createContent: async (data: any) => {
    return adminRequest('/admin/content', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  updateContent: async (id: string, data: any) => {
    return adminRequest(`/admin/content/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  deleteContent: async (id: string) => {
    return adminRequest(`/admin/content/${id}`, {
      method: 'DELETE'
    });
  },

  // 13. Settings
  getSettings: async () => {
    return adminRequest('/admin/settings');
  },

  updateSettings: async (data: any) => {
    return adminRequest('/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  // 14. Master Settings & Dynamic Subcategories (Taluk, Playing Role, Batting Style, Age Category, Certification, Umpire, State)
  getMasterSettings: async (category?: string, includeInactive = true) => {
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (includeInactive) params.set('includeInactive', 'true');
    const queryStr = params.toString();
    const query = queryStr ? `?${queryStr}` : '';
    try {
      const res = await adminRequest(`/admin/master-settings${query}`);
      if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
        return res;
      }
      // If /admin/master-settings returned empty, fallback to public /master-settings endpoint
      const pubRes = await fetch(`${API_URL}/master-settings${query}`).then(r => r.json());
      if (pubRes && pubRes.success) return pubRes;
      return res;
    } catch (e) {
      // If admin endpoint threw (e.g. 401/403 or network error), fallback to public /master-settings
      try {
        const pubRes = await fetch(`${API_URL}/master-settings${query}`).then(r => r.json());
        if (pubRes && pubRes.success) return pubRes;
      } catch (pubErr) {}
      throw e;
    }
  },

  addMasterSetting: async (data: { category: string; name: string; code?: string; description?: string; sort_order?: number }) => {
    try {
      return await adminRequest('/admin/master-settings', {
        method: 'POST',
        body: JSON.stringify(data)
      });
    } catch (adminErr: any) {
      // Fallback to public endpoint if admin endpoint was blocked
      try {
        const token = getStoredAdminToken();
        const pubRes = await fetch(`${API_URL}/master-settings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify(data)
        });
        const pubJson = await pubRes.json();
        if (pubRes.ok && (pubJson.success || pubJson.data)) return pubJson;
        if (!pubRes.ok && pubJson?.message) {
          throw new Error(pubJson.message);
        }
      } catch (pubErr: any) {
        throw new Error(pubErr.message || adminErr?.message || 'Database error: failed to add master setting');
      }
      throw adminErr;
    }
  },

  updateMasterSetting: async (id: string, data: any) => {
    try {
      return await adminRequest(`/admin/master-settings/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(data)
      });
    } catch (adminErr: any) {
      try {
        const token = getStoredAdminToken();
        const pubRes = await fetch(`${API_URL}/master-settings/${encodeURIComponent(id)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify(data)
        });
        const pubJson = await pubRes.json();
        if (pubRes.ok && (pubJson.success || pubJson.data)) return pubJson;
        if (!pubRes.ok && pubJson?.message) {
          throw new Error(pubJson.message);
        }
      } catch (pubErr: any) {
        throw new Error(pubErr.message || adminErr?.message || 'Database error: failed to update master setting');
      }
      throw adminErr;
    }
  },

  deleteMasterSetting: async (id: string) => {
    try {
      return await adminRequest(`/admin/master-settings/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
    } catch (adminErr: any) {
      try {
        const token = getStoredAdminToken();
        const pubRes = await fetch(`${API_URL}/master-settings/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          }
        });
        const pubJson = await pubRes.json();
        if (pubRes.ok && (pubJson.success || pubJson.data)) return pubJson;
        if (!pubRes.ok && pubJson?.message) {
          throw new Error(pubJson.message);
        }
      } catch (pubErr: any) {
        throw new Error(pubErr.message || adminErr?.message || 'Database error: failed to delete master setting');
      }
      throw adminErr;
    }
  },

  getHomePopup: async () => {
    return adminRequest('/admin/home-popup');
  },

  updateHomePopup: async (config: any) => {
    return adminRequest('/admin/home-popup', {
      method: 'PUT',
      body: JSON.stringify(config)
    });
  },

  getHighlightsAds: async () => {
    return adminRequest('/admin/highlights-ads');
  },

  updateHighlightsAds: async (ads: Array<{ id: string; lang: 'TA' | 'EN'; text: string; active: boolean; expiresAt?: string | null }>) => {
    return adminRequest('/admin/highlights-ads', {
      method: 'PUT',
      body: JSON.stringify({ ads })
    });
  },

  getEmblemSequence: async () => {
    return adminRequest('/admin/emblem-sequence');
  },

  updateEmblemSequence: async (config: { enabled: boolean; sequence: string[] }) => {
    return adminRequest('/admin/emblem-sequence', {
      method: 'PUT',
      body: JSON.stringify(config)
    });
  },

  getRule15Config: async () => {
    return adminRequest('/admin/rule-15');
  },

  updateRule15Config: async (config: { enabled: boolean; minPlayers: number; ruleText?: string }) => {
    return adminRequest('/admin/rule-15', {
      method: 'PUT',
      body: JSON.stringify(config)
    });
  },

  getCommitteeMembers: async () => {
    return adminRequest('/admin/committee-members');
  },

  updateCommitteeMembers: async (config: any) => {
    return adminRequest('/admin/committee-members', {
      method: 'PUT',
      body: JSON.stringify(config)
    });
  },

  getPrivacyPolicy: async () => {
    return adminRequest(`/admin/privacy-policy?_t=${Date.now()}`);
  },

  updatePrivacyPolicy: async (config: {
    title?: string;
    organizationName?: string;
    contactEmail?: string;
    lastUpdated?: string;
    content: string;
  }) => {
    return adminRequest('/admin/privacy-policy', {
      method: 'PUT',
      body: JSON.stringify(config)
    });
  },

  getTermsOfUse: async () => {
    return adminRequest(`/admin/terms-of-use?_t=${Date.now()}`);
  },

  updateTermsOfUse: async (config: {
    title?: string;
    organizationName?: string;
    contactEmail?: string;
    lastUpdated?: string;
    content: string;
  }) => {
    return adminRequest('/admin/terms-of-use', {
      method: 'PUT',
      body: JSON.stringify(config)
    });
  },

  getInfrastructure: async () => {
    return adminRequest(`/admin/infrastructure?_t=${Date.now()}`);
  },

  createInfrastructure: async (item: any) => {
    return adminRequest('/admin/infrastructure', {
      method: 'POST',
      body: JSON.stringify(item)
    });
  },

  updateInfrastructure: async (id: string, item: any) => {
    return adminRequest(`/admin/infrastructure/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(item)
    });
  },

  deleteInfrastructure: async (id: string) => {
    return adminRequest(`/admin/infrastructure/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  getCfvdPages: async () => {
    return adminRequest(`/admin/cfvd-pages?_t=${Date.now()}`);
  },

  updateCfvdPages: async (pages: any) => {
    return adminRequest('/admin/cfvd-pages', {
      method: 'PUT',
      body: JSON.stringify(pages)
    });
  },

  getEmailStatus: async () => {
    return adminRequest('/admin/email-status');
  },

  getInquiries: async () => {
    return adminRequest('/admin/inquiries');
  },

  markInquiryRead: async (id: string) => {
    return adminRequest(`/admin/inquiries/${encodeURIComponent(id)}/read`, {
      method: 'PATCH'
    });
  },

  deleteInquiry: async (id: string) => {
    return adminRequest(`/admin/inquiries/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  getContactInfo: async () => {
    return adminRequest('/admin/contact-info');
  },

  updateContactInfo: async (data: { address: string; phone: string; email: string }) => {
    return adminRequest('/admin/contact-info', {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  // Player-Team Assignment & Shifting
  getAssignableTeams: async (search = '') => {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    return adminRequest(`/admin/assign/teams${query}`);
  },

  getAssignablePlayers: async (params: { search?: string; teamId?: string; page?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.teamId) qs.set('teamId', params.teamId);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const queryStr = qs.toString();
    return adminRequest(`/admin/assign/players${queryStr ? `?${queryStr}` : ''}`);
  },

  assignPlayerToTeam: async (payload: {
    playerId: string;
    teamId: string;
    jerseyNumber?: number | string;
    role?: string;
    remark?: string;
    acknowledgeLetter?: string | null;
  }) => {
    return adminRequest('/admin/assign/player', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  allocateMatchPlayers: async (matchId: string, payload: {
    teamAPlayingXI: string[];
    teamBPlayingXI: string[];
  }) => {
    return adminRequest(`/admin/matches/${encodeURIComponent(matchId)}/allocate-players`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }
};
