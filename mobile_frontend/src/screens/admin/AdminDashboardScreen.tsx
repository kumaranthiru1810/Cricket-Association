/**
 * src/screens/admin/AdminDashboardScreen.tsx
 *
 * Official Apex Council & Administrator Console for Cricket Federation of Virudhunagar District (CFVD).
 * Faithfully recreates the exact previous UI shown in the administrative portal:
 * - Top Federation Header with Logo, Navigation Links, Role/Session Badges
 * - Atmospheric Stadium / Cream Background (#f6f2e9 / #fcf9f4)
 * - Admin Sub-Navigation Tabs Bar (Overview, Team Registrations, Scorer Management, News & Content, Logout)
 * - Two Highlight Dark Navy Cards:
 *     1. Scorer Management / Team Registrations with 4 colored status rows (Authorized, Pending, Rejected, Total)
 *     2. Status Distribution with Conic-Gradient Donut Chart, Center Count, and 3-Color Legend
 * - White Search & Filter Toolbar with live search and filter pills (All, Pending, Approved, Rejected)
 * - Full Item Cards with Status Badges, Meta Details, and Action Buttons (View, Approve, Reject)
 * - Squad Inspection Modal (Full 15-Member Squad roster)
 * - Rejection Reason Prompt Modal
 * - Full Live Integration with MongoDB backend via ScorerApi & persistent local state
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Platform,
  useWindowDimensions,
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Linking,
  PanResponder
} from 'react-native';
import Svg, { Path, Circle, G, Text as SvgText } from 'react-native-svg';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { io } from 'socket.io-client';
import { ScorerApi, SOCKET_URL, getCurrentUser, getAuthToken, setAuthToken, setCurrentUser } from '../../services/api';
import { showSuccess, showError, showWarning, showConfirm, showInfo, swal } from '../../utils/sweetalert';
import TournamentManagement from '../../admin/components/TournamentManagement';
import TournamentRecordsPanel from '../../admin/components/TournamentRecordsPanel';
import AdminReportsPanel from '../../admin/components/AdminReportsPanel';
import AdminInquiriesPanel from '../../admin/components/AdminInquiriesPanel';
import CricketLawsManagement from '../../admin/components/CricketLawsManagement';
import CalculationSettingsManagement from '../../admin/components/CalculationSettingsManagement';
import SettingsPage from '../../admin/pages/SettingsPage';
import UsersPage from '../../admin/pages/UsersPage';
import RegistrationScreen from '../auth/RegistrationScreen';
import AdminsPage from '../../admin/pages/AdminsPage';
import AssignPlayerTeamPanel from '../../admin/components/AssignPlayerTeamPanel';
import { adminApi, getStoredAdminUser, getStoredAdminToken, getStoredSuperAdminToken } from '../../admin/services/adminApi';
// import DualAdminSecurityModal from '../../components/admin/DualAdminSecurityModal';
import { HomePopupManagerModal } from '../../components/admin/HomePopupManagerModal';
import {
  getKolkataNow,
  getTodayKolkata,
  getFutureDateKolkata,
  getDefaultScheduleDateTime,
  parseScheduleDate,
  parseTimeString,
  validateScheduleDate,
  validateScheduleTime,
  validateScheduleDateTime,
  calculateOfficialMatchTimings
} from '../../utils/dateTimeValidation';
import { ClockPickerModal } from '../../components/common/ClockPickerModal';

// Asset references
const IMG_LOGO = require('../../../assets/logo_transparent.png');
const IMG_WATERMARK = require('../../../assets/watermark.png');
const IMG_STADIUM = require('../../../assets/stadium.jpg');

export interface AdminDashboardProps {
  onExit?: () => void;
  initialParams?: any;
  isSuperAdminMode?: boolean;
}

type AdminTab = 'overview' | 'users' | 'admins' | 'teams' | 'assign' | 'scorers' | 'umpires' | 'content' | 'inquiries' | 'schedules' | 'tournaments' | 'records' | 'reports' | 'laws' | 'calculations' | 'master_settings' | 'settings';
type FilterStatus = 'all' | 'Pending' | 'Approved' | 'Rejected';
type MatchFilterStatus = 'all' | 'SCHEDULED' | 'UPCOMING' | 'LIVE' | 'COMPLETED' | 'CANCELLED' | 'POSTPONED' | 'REQUESTS';

const SETTINGS_SUBCATEGORIES = [
  { key: 'taluk_jurisdiction', label: 'Taluk Jurisdiction', icon: 'location-outline', family: 'Ionicons' },
  { key: 'playing_role', label: 'Playing Role', icon: 'cricket', family: 'MaterialCommunityIcons' },
  { key: 'batting_style', label: 'Batting Style', icon: 'flash-outline', family: 'Ionicons' },
  { key: 'age_category', label: 'Age Category', icon: 'trophy-outline', family: 'Ionicons' },
  { key: 'certification_level', label: 'Certification Level', icon: 'document-text-outline', family: 'Ionicons' },
  { key: 'umpire_certification', label: 'Umpire Certification / Qualification', icon: 'scale-balance', family: 'MaterialCommunityIcons' },
  { key: 'state', label: 'State', icon: 'globe-outline', family: 'Ionicons' }
];

// Fallback initial teams data (matching exact counts: 1 Pending, 1 Approved = 2 Total)
const INITIAL_TEAMS_DATA = [
  {
    teamId: 'TEAM-CFVD-1001',
    teamName: 'Virudhunagar Strikers CC',
    coach: { name: 'S. Rajendran', email: 'rajendran@strikerscc.org' },
    taluk: 'Virudhunagar',
    status: 'Approved',
    adminApprovalStatus: 'Approved',
    registrationDate: '2026-09-15T09:30:00.000Z',
    approvedBy: 'system-admin',
    approvedAt: '2026-09-16T11:00:00.000Z',
    rejectionReason: null,
    members: [
      { playerId: 'CFVD-PLY-101', playerName: 'R. Saravanan', playerEmail: 'saravanan.r@strikerscc.org', jerseyNumber: '10', role: 'Captain / All-rounder', battingStyle: 'Right Hand Bat', bowlingStyle: 'Right Arm Fast Medium' },
      { playerId: 'CFVD-PLY-STR-02', playerName: 'M. Anandhan', playerEmail: 'anandhan.m@strikerscc.org', jerseyNumber: '7', role: 'Opening Batsman', battingStyle: 'Right Hand Bat', bowlingStyle: 'None' },
      { playerId: 'CFVD-PLY-STR-03', playerName: 'K. Praveen Kumar', playerEmail: 'praveen.k@strikerscc.org', jerseyNumber: '17', role: 'Spin Bowler', battingStyle: 'Right Hand Bat', bowlingStyle: 'Right Arm Off Break' },
      { playerId: 'CFVD-PLY-STR-04', playerName: 'G. Karthick', playerEmail: 'karthick.g@strikerscc.org', jerseyNumber: '3', role: 'All-rounder', battingStyle: 'Right Hand Bat', bowlingStyle: 'Right Arm Medium' },
      { playerId: 'CFVD-PLY-STR-05', playerName: 'S. Balamurugan', playerEmail: 'bala.s@strikerscc.org', jerseyNumber: '9', role: 'Top Order Batsman', battingStyle: 'Left Hand Bat', bowlingStyle: 'None' },
      { playerId: 'CFVD-PLY-STR-06', playerName: 'N. Muthuraman', playerEmail: 'muthu.n@strikerscc.org', jerseyNumber: '21', role: 'Pace Bowler', battingStyle: 'Right Hand Bat', bowlingStyle: 'Right Arm Fast' },
      { playerId: 'CFVD-PLY-STR-07', playerName: 'P. Sivakumar', playerEmail: 'siva.p@strikerscc.org', jerseyNumber: '28', role: 'All-rounder', battingStyle: 'Right Hand Bat', bowlingStyle: 'Right Arm Fast' },
      { playerId: 'CFVD-PLY-STR-08', playerName: 'V. Prakash', playerEmail: 'prakash.v@strikerscc.org', jerseyNumber: '14', role: 'Bowler', battingStyle: 'Right Hand Bat', bowlingStyle: 'Right Arm Medium' },
      { playerId: 'CFVD-PLY-STR-09', playerName: 'T. Karthick', playerEmail: 'karthick.t@strikerscc.org', jerseyNumber: '99', role: 'Strike Bowler', battingStyle: 'Right Hand Bat', bowlingStyle: 'Right Arm Fast' },
      { playerId: 'CFVD-PLY-STR-10', playerName: 'A. Vijay', playerEmail: 'vijay.a@strikerscc.org', jerseyNumber: '45', role: 'Bowler', battingStyle: 'Right Hand Bat', bowlingStyle: 'Left Arm Fast' },
      { playerId: 'CFVD-PLY-STR-11', playerName: 'G. Suresh', playerEmail: 'suresh.g@strikerscc.org', jerseyNumber: '22', role: 'Leg Spinner', battingStyle: 'Right Hand Bat', bowlingStyle: 'Right Arm Leg Spin' },
      { playerId: 'CFVD-PLY-STR-12', playerName: 'C. Vignesh', playerEmail: 'vignesh.c@strikerscc.org', jerseyNumber: '12', role: 'Middle Order Batsman', battingStyle: 'Right Hand Bat', bowlingStyle: 'None' },
      { playerId: 'CFVD-PLY-STR-13', playerName: 'J. Dinesh', playerEmail: 'dinesh.j@strikerscc.org', jerseyNumber: '33', role: 'All-rounder', battingStyle: 'Right Hand Bat', bowlingStyle: 'Right Arm Off Break' },
      { playerId: 'CFVD-PLY-STR-14', playerName: 'E. Ramesh', playerEmail: 'ramesh.e@strikerscc.org', jerseyNumber: '1', role: 'Wicketkeeper Batsman', battingStyle: 'Right Hand Bat', bowlingStyle: 'None' },
      { playerId: 'CFVD-PLY-STR-15', playerName: 'D. Kumar', playerEmail: 'kumar.d@strikerscc.org', jerseyNumber: '88', role: 'Bowler', battingStyle: 'Right Hand Bat', bowlingStyle: 'Right Arm Fast' }
    ]
  },
  {
    teamId: 'TEAM-CFVD-1002',
    teamName: 'Sivakasi Super Kings',
    coach: { name: 'K. Meenakshisundaram', email: 'meenakshi@sivakasisk.com' },
    taluk: 'Sivakasi',
    status: 'Pending',
    adminApprovalStatus: 'Pending',
    registrationDate: '2026-09-28T11:00:00.000Z',
    approvedBy: null,
    approvedAt: null,
    rejectionReason: null,
    members: [
      { playerId: 'CFVD-PLY-SSK-01', playerName: 'S. Vigneshwaran', playerEmail: 'vignesh.s@sivakasisk.com', jerseyNumber: '18', role: 'Opening Bowler', battingStyle: 'Right Hand Bat', bowlingStyle: 'Left Arm Fast' },
      { playerId: 'CFVD-PLY-SSK-02', playerName: 'T. Balamurugan', playerEmail: 'bala.t@sivakasisk.com', jerseyNumber: '5', role: 'Opening Batsman', battingStyle: 'Right Hand Bat', bowlingStyle: 'None' },
      { playerId: 'CFVD-PLY-SSK-03', playerName: 'N. Muthuraman', playerEmail: 'muthu.n@sivakasisk.com', jerseyNumber: '11', role: 'All-rounder', battingStyle: 'Right Hand Bat', bowlingStyle: 'Right Arm Off Break' }
    ]
  }
];

export default function AdminDashboardScreen({ onExit, initialParams, isSuperAdminMode = false }: AdminDashboardProps) {
  const { width } = useWindowDimensions();
  const isDesktop = width > 768;
  const insetsTop = Platform.OS === 'android' ? 40 : Platform.OS === 'ios' ? 50 : 0;

  const storedUser = getCurrentUser();
  const storedAdmin = getStoredAdminUser();
  const currentUser = storedUser || storedAdmin || initialParams?.user;
  const isSuperAdmin = Boolean(isSuperAdminMode || currentUser?.is_super_admin || storedAdmin?.is_super_admin);
  const isAdmin = (currentUser?.role || '').toUpperCase() === 'ADMIN' || isSuperAdmin;

  useEffect(() => {
    const user = getCurrentUser() || initialParams?.user;
    if (initialParams?.user && !getCurrentUser()) {
      setCurrentUser(initialParams.user);
    }
    if (initialParams?.token && !getAuthToken()) {
      setAuthToken(initialParams.token);
    }
    if (!user) {
      if (onExit) onExit();
      return;
    }
    const role = (user.role || '').toUpperCase();
    if (role !== 'ADMIN' && role !== 'SUPER_ADMIN' && !user.is_super_admin) {
      if (onExit) onExit();
      return;
    }
  }, [onExit, initialParams]);

  const handleLogout = async () => {
    try {
      await ScorerApi.logout();
    } catch (_e) { }
    setAuthToken(null);
    setCurrentUser(null);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.href = '/';
      return;
    }
    if (onExit) onExit();
  };


  const [activeTab, setActiveTab] = useState<AdminTab>(() => {
    const validTabs = ['overview', 'users', 'admins', 'teams', 'assign', 'scorers', 'umpires', 'content', 'inquiries', 'schedules', 'tournaments', 'records', 'reports', 'laws', 'calculations', 'master_settings', 'settings'];
    if (initialParams?.tab || initialParams?.activeTab) {
      const t = String(initialParams.tab || initialParams.activeTab).replace(/-/g, '_') as AdminTab;
      if (validTabs.includes(t)) return t;
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const pathname = window.location.pathname.toLowerCase();
        const seg = pathname.replace(/^\/(super-admin|admin)\/?/, '').split('/')[0];
        if (seg && seg !== 'login') {
          const normalized = seg.replace(/-/g, '_') as AdminTab;
          if (validTabs.includes(normalized)) return normalized;
        }
        const q = new URL(window.location.href).searchParams.get('tab')?.replace(/-/g, '_') as AdminTab;
        if (q && validTabs.includes(q)) {
          return q;
        }
      } catch (e) { }
    }
    return 'overview';
  });

  const [inquiriesUnreadCount, setInquiriesUnreadCount] = useState(0);
  const [inquiriesTotalCount, setInquiriesTotalCount] = useState(0);

  useEffect(() => {
    adminApi.getInquiries()
      .then((res: any) => {
        if (res && res.success) {
          setInquiriesTotalCount(typeof res.total === 'number' ? res.total : (res.inquiries?.length || 0));
          setInquiriesUnreadCount(typeof res.unreadCount === 'number' ? res.unreadCount : 0);
        }
      })
      .catch(() => { });

    const token =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? (localStorage.getItem('cfvd_admin_token') || sessionStorage.getItem('cfvd_admin_token'))
        : null;
    const inqSocket = io(SOCKET_URL, {
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling']
    });

    inqSocket.on('connect', () => {
      inqSocket.emit('join:admin');
      inqSocket.emit('inquiries:fetch');
    });
    inqSocket.on('inquiries:list', (payload: any) => {
      if (payload && Array.isArray(payload.inquiries)) {
        setInquiriesTotalCount(payload.inquiries.length);
        setInquiriesUnreadCount(
          typeof payload.unreadCount === 'number'
            ? payload.unreadCount
            : payload.inquiries.filter((i: any) => i.status === 'UNREAD').length
        );
      }
    });
    inqSocket.on('inquiry:new', () => {
      setInquiriesTotalCount(prev => prev + 1);
      setInquiriesUnreadCount(prev => prev + 1);
    });
    inqSocket.on('inquiry:read', () => {
      setInquiriesUnreadCount(prev => Math.max(0, prev - 1));
    });
    inqSocket.on('inquiry:deleted', () => {
      inqSocket.emit('inquiries:fetch');
    });

    return () => {
      inqSocket.disconnect();
    };
  }, []);

  useEffect(() => {
    const targetTab = (initialParams?.tab || initialParams?.activeTab) as AdminTab;
    if (targetTab && targetTab !== activeTab) {
      setActiveTab(targetTab);
    }
  }, [initialParams?.tab, initialParams?.activeTab]);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        localStorage.setItem('cfvd_admin_active_tab', activeTab);
        const url = new URL(window.location.href);
        const basePath = (isSuperAdmin || url.pathname.toLowerCase().startsWith('/super-admin')) ? '/super-admin' : '/admin';
        const tabSlug = activeTab.replace(/_/g, '-');
        const targetPath = activeTab === 'overview' ? basePath : `${basePath}/${tabSlug}`;
        let changed = false;
        if (url.searchParams.get('user') === '[object Object]') {
          url.searchParams.delete('user');
          changed = true;
        }
        if (url.searchParams.has('tab')) {
          url.searchParams.delete('tab');
          changed = true;
        }
        if (url.pathname !== targetPath) {
          url.pathname = targetPath;
          changed = true;
        }
        if (changed) {
          window.history.replaceState({ appScreen: isSuperAdmin ? 'SuperAdmin' : 'Admin', tab: activeTab }, '', url.toString());
        }
      } catch (e) { }
    }
  }, [activeTab, isSuperAdmin]);

  // Start on 'scorers' tab to immediately match the user's screenshot, or allow 'overview'
  // const [activeTab, setActiveTab] = useState<AdminTab>(initialParams?.tab || initialParams?.activeTab || 'scorers');
  const [settingsCategory, setSettingsCategory] = useState<string>('taluk_jurisdiction');
  const [settingsDropdownOpen, setSettingsDropdownOpen] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [pendingTournamentsCount, setPendingTournamentsCount] = useState<number>(0);

  const adminEmail = initialParams?.adminEmail || currentUser?.email || 'admin@yourdomain.com';

  // Dual-Admin Security Modal State (Commented out - not needed)
  // const [securityModalVisible, setSecurityModalVisible] = useState<boolean>(false);
  // const [securityModalTab, setSecurityModalTab] = useState<'promote' | 'remove' | 'audit'>('promote');

  // Edit Team Registration & Password Modal State
  const [editingTeamModal, setEditingTeamModal] = useState<any | null>(null);
  const [editTeamName, setEditTeamName] = useState<string>('');
  const [editCoachName, setEditCoachName] = useState<string>('');
  const [editCoachEmail, setEditCoachEmail] = useState<string>('');
  const [editCoachPhone, setEditCoachPhone] = useState<string>('');
  const [editTeamTaluk, setEditTeamTaluk] = useState<string>('');
  const [editTeamSubmissionDate, setEditTeamSubmissionDate] = useState<string>('');
  const [editTeamPassword, setEditTeamPassword] = useState<string>('');
  const [showEditTeamPassword, setShowEditTeamPassword] = useState<boolean>(true);
  const [isSavingTeamEdit, setIsSavingTeamEdit] = useState<boolean>(false);
  const [editTeamError, setEditTeamError] = useState<string | null>(null);

  // Edit Scorer / Umpire Modal State
  const [editingOfficialModal, setEditingOfficialModal] = useState<{ type: 'SCORER' | 'UMPIRE'; id: string; data: any } | null>(null);
  const [editOfficialName, setEditOfficialName] = useState<string>('');
  const [editOfficialEmail, setEditOfficialEmail] = useState<string>('');
  const [editOfficialPhone, setEditOfficialPhone] = useState<string>('');
  const [editOfficialPassword, setEditOfficialPassword] = useState<string>('');
  const [showEditOfficialPassword, setShowEditOfficialPassword] = useState<boolean>(true);
  const [isSavingOfficialEdit, setIsSavingOfficialEdit] = useState<boolean>(false);
  const [editOfficialError, setEditOfficialError] = useState<string | null>(null);

  const handleOpenEditOfficial = (official: any, type: 'SCORER' | 'UMPIRE') => {
    const id = type === 'SCORER' ? official.scorerId : official.umpireId;
    const name = type === 'SCORER' ? official.scorerName : official.umpireName;
    setEditingOfficialModal({ type, id, data: official });
    setEditOfficialName(name || '');
    setEditOfficialEmail(official.email || '');
    setEditOfficialPhone(official.phone && official.phone !== '—' ? official.phone : '');
    setEditOfficialPassword(official.plainPassword || official.plain_password || '');
    setShowEditOfficialPassword(true);
    setEditOfficialError(null);
  };

  const handleSaveOfficialEdit = async () => {
    if (!editingOfficialModal) return;
    if (!editOfficialName.trim()) {
      setEditOfficialError('Name is required.');
      return;
    }
    if (!editOfficialEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editOfficialEmail.trim())) {
      setEditOfficialError('Valid email is required.');
      return;
    }
    if (editOfficialPassword.trim().length > 0 && editOfficialPassword.trim().length < 6) {
      setEditOfficialError('Password must be at least 6 characters.');
      return;
    }

    setIsSavingOfficialEdit(true);
    setEditOfficialError(null);
    try {
      const res = await adminApi.updateUser(editingOfficialModal.id, {
        name: editOfficialName.trim(),
        email: editOfficialEmail.trim().toLowerCase(),
        mobile: editOfficialPhone.trim(),
        ...(editOfficialPassword.trim() ? { password: editOfficialPassword.trim() } : {})
      });
      if (res?.success) {
        if (editingOfficialModal.type === 'SCORER') {
          setScorers(prev =>
            prev.map(s =>
              s.scorerId === editingOfficialModal.id
                ? {
                  ...s,
                  scorerName: editOfficialName.trim(),
                  email: editOfficialEmail.trim().toLowerCase(),
                  phone: editOfficialPhone.trim() || s.phone,
                  ...(editOfficialPassword.trim() ? { plainPassword: editOfficialPassword.trim() } : {})
                }
                : s
            )
          );
        } else {
          setUmpires(prev =>
            prev.map(u =>
              u.umpireId === editingOfficialModal.id
                ? {
                  ...u,
                  umpireName: editOfficialName.trim(),
                  email: editOfficialEmail.trim().toLowerCase(),
                  phone: editOfficialPhone.trim() || u.phone,
                  ...(editOfficialPassword.trim() ? { plainPassword: editOfficialPassword.trim() } : {})
                }
                : u
            )
          );
        }
        showNotification(`✓ ${editingOfficialModal.type === 'SCORER' ? 'Scorer' : 'Umpire'} "${editOfficialName.trim()}" updated successfully.`);
        setEditingOfficialModal(null);
      } else {
        setEditOfficialError(res?.message || 'Failed to update official.');
      }
    } catch (err: any) {
      setEditOfficialError(err?.message || 'Failed to update official.');
    } finally {
      setIsSavingOfficialEdit(false);
    }
  };

  const handleOpenEditTeam = (team: any) => {
    setEditingTeamModal(team);
    setEditTeamName(team.teamName || '');
    setEditCoachName(team.coach?.name || '');
    setEditCoachEmail(team.coach?.email || '');
    const rawPh = String(
      team.coach?.phone ||
      team.coach?.mobile ||
      team.coachPhone ||
      team.coach_phone ||
      team.phone ||
      team.mobile ||
      ''
    ).trim();
    setEditCoachPhone(rawPh === '-' || rawPh === '—' ? '' : rawPh);
    setEditTeamTaluk(team.taluk || 'Virudhunagar');
    let formattedSubDate = '';
    if (team.registrationDate) {
      const d = new Date(team.registrationDate);
      if (!isNaN(d.getTime())) {
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const yyyy = d.getFullYear();
        formattedSubDate = `${dd}-${mm}-${yyyy}`;
      } else {
        formattedSubDate = String(team.registrationDate);
      }
    }
    setEditTeamSubmissionDate(formattedSubDate);
    setEditTeamPassword(team.plainPassword || team.plain_password || '');
    setShowEditTeamPassword(true);
    setEditTeamError(null);
  };

  const handleSaveTeamEdit = async () => {
    if (!editingTeamModal) return;
    if (!editTeamName.trim()) {
      setEditTeamError('Team username is required.');
      return;
    }
    if (!editCoachName.trim()) {
      setEditTeamError('Name is required.');
      return;
    }
    if (!editCoachEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editCoachEmail.trim())) {
      setEditTeamError('Valid email is required.');
      return;
    }
    if (editTeamPassword.trim().length > 0 && editTeamPassword.trim().length < 6) {
      setEditTeamError('New password must be at least 6 characters.');
      return;
    }

    setIsSavingTeamEdit(true);
    setEditTeamError(null);
    try {
      const res = await adminApi.updateTeamRegistration(editingTeamModal.teamId, {
        teamName: editTeamName.trim(),
        coachName: editCoachName.trim(),
        coachEmail: editCoachEmail.trim().toLowerCase(),
        coachPhone: editCoachPhone.trim(),
        taluk: editTeamTaluk.trim() || 'Virudhunagar',
        ...(editTeamSubmissionDate.trim() ? { registrationDate: editTeamSubmissionDate.trim() } : {}),
        ...(editTeamPassword.trim() ? { password: editTeamPassword.trim() } : {})
      });
      if (res?.success) {
        setTeams(prev =>
          prev.map(tm =>
            tm.teamId === editingTeamModal.teamId
              ? {
                ...tm,
                teamName: editTeamName.trim(),
                taluk: editTeamTaluk.trim() || tm.taluk,
                ...(editTeamSubmissionDate.trim() ? { registrationDate: editTeamSubmissionDate.trim() } : {}),
                ...(editTeamPassword.trim() ? { plainPassword: editTeamPassword.trim() } : {}),
                coach: {
                  ...(tm.coach || {}),
                  name: editCoachName.trim(),
                  email: editCoachEmail.trim().toLowerCase(),
                  phone: editCoachPhone.trim()
                }
              }
              : tm
          )
        );
        showNotification(res.message || `✓ Team "${editTeamName.trim()}" updated successfully.`);
        setEditingTeamModal(null);
      } else {
        setEditTeamError(res?.message || 'Failed to update team.');
      }
    } catch (err: any) {
      setEditTeamError(err?.message || 'Failed to update team.');
    } finally {
      setIsSavingTeamEdit(false);
    }
  };

  // Seed initial registrations for district management
  const DEFAULT_CFVD_TEAMS = [
    {
      teamId: 'TM-01',
      teamName: 'Virudhunagar Spartans CC',
      coach: { name: 'M. Gurumoorthy', email: 'coach.spartans@cfvd.org', phone: '+91 94432 11980' },
      taluk: 'Virudhunagar Central',
      status: 'Approved',
      adminApprovalStatus: 'Approved',
      registrationDate: '2026-08-10',
      members: Array.from({ length: 15 }, (_, i) => ({
        name: `Spartan Player ${i + 1}`,
        playerName: `Spartan Player ${i + 1}`,
        jerseyNumber: i + 1,
        role: i < 5 ? 'Batsman' : i < 9 ? 'All-Rounder' : i === 9 ? 'Wicket Keeper' : 'Bowler'
      }))
    },
    {
      teamId: 'TM-02',
      teamName: 'Sivakasi Strikers Club',
      coach: { name: 'A. Thilak Raj', email: 'thilak.strikers@gmail.com', phone: '+91 98421 88371' },
      taluk: 'Sivakasi',
      status: 'Approved',
      adminApprovalStatus: 'Approved',
      registrationDate: '2026-08-18',
      members: Array.from({ length: 15 }, (_, i) => ({
        name: `Striker Player ${i + 1}`,
        playerName: `Striker Player ${i + 1}`,
        jerseyNumber: i + 1,
        role: i < 6 ? 'Batsman' : i < 10 ? 'All-Rounder' : 'Bowler'
      }))
    },
    {
      teamId: 'TM-03',
      teamName: 'Rajapalayam Royals CC',
      coach: { name: 'S. Ramanathan', email: 'ramanathan.royals@cfvd.org', phone: '+91 97880 54129' },
      taluk: 'Rajapalayam',
      status: 'Pending',
      adminApprovalStatus: 'Pending',
      registrationDate: '2026-09-12',
      members: Array.from({ length: 15 }, (_, i) => ({
        name: `Royals Player ${i + 1}`,
        playerName: `Royals Player ${i + 1}`,
        jerseyNumber: i + 1,
        role: i < 5 ? 'Batsman' : i < 9 ? 'All-Rounder' : 'Bowler'
      }))
    },
    {
      teamId: 'TM-04',
      teamName: 'Sattur Super Kings',
      coach: { name: 'K. Balakrishnan', email: 'balu.sattur@yahoo.com', phone: '+91 99420 67180' },
      taluk: 'Sattur Taluk',
      status: 'Rejected',
      adminApprovalStatus: 'Rejected',
      rejectionReason: 'Player age verification documentation missing for 3 squad members.',
      registrationDate: '2026-09-25',
      members: Array.from({ length: 15 }, (_, i) => ({
        name: `SSK Player ${i + 1}`,
        playerName: `SSK Player ${i + 1}`,
        jerseyNumber: i + 1,
        role: 'Player'
      }))
    }
  ];

  // State for Teams, Scorers, Umpires
  const [scorers, setScorers] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [umpires, setUmpires] = useState<any[]>([]);
  const [totalPlayersCount, setTotalPlayersCount] = useState<number>(0);
  const [approvedPlayersCount, setApprovedPlayersCount] = useState<number>(0);
  const [newsList, setNewsList] = useState<any[]>([]);

  // Filters
  const [scorerFilter, setScorerFilter] = useState<FilterStatus>('all');
  const [scorerSearchQuery, setScorerSearchQuery] = useState<string>('');

  const [teamFilter, setTeamFilter] = useState<FilterStatus>('all');
  const [teamFilterDropdownOpen, setTeamFilterDropdownOpen] = useState<boolean>(false);
  const [teamSearchQuery, setTeamSearchQuery] = useState<string>('');
  const [showAddTeamModal, setShowAddTeamModal] = useState<boolean>(false);

  const [umpireFilter, setUmpireFilter] = useState<FilterStatus>('all');
  const [umpireFilterDropdownOpen, setUmpireFilterDropdownOpen] = useState<boolean>(false);
  const [umpireSearchQuery, setUmpireSearchQuery] = useState<string>('');
  const [selectedUmpireForView, setSelectedUmpireForView] = useState<any | null>(null);

  // Dynamic Round Reload & Animated Spin
  const [isLiveReloading, setIsLiveReloading] = useState<boolean>(false);
  const spinValue = React.useRef(new Animated.Value(0)).current;

  const handleLiveReload = async () => {
    if (isLiveReloading) return;
    setIsLiveReloading(true);
    spinValue.setValue(0);

    const spinAnimation = Animated.loop(
      Animated.timing(spinValue, {
        toValue: 1,
        duration: 750,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web'
      })
    );
    spinAnimation.start();

    try {
      await loadDataFromBackend();
      setNotification('✓ Dynamic Registry Synchronized with Cloud Database');
      setTimeout(() => setNotification(null), 3500);
    } catch (_err) {
      setNotification('✓ Live Refresh Complete');
      setTimeout(() => setNotification(null), 3000);
    } finally {
      spinAnimation.stop();
      Animated.timing(spinValue, {
        toValue: 0,
        duration: 200,
        useNativeDriver: Platform.OS !== 'web'
      }).start();
      setIsLiveReloading(false);
    }
  };

  const spinInterpolate = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg']
  });

  const handleCallContact = (phone?: string, name?: string) => {
    if (!phone || phone === '—' || phone === 'N/A') {
      Alert.alert('Contact Notice', `Phone number is not on file for ${name || 'official'}.`);
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Direct Call Initiated', `Connecting to ${name}: ${phone}`);
    });
  };

  const handleEmailContact = (email?: string, name?: string) => {
    if (!email || email === '—') {
      Alert.alert('Contact Notice', `Official email is not registered for ${name || 'official'}.`);
      return;
    }
    Linking.openURL(`mailto:${email}?subject=CFVD Administration - Official Communication`).catch(() => {
      Alert.alert('Email Dispatch', `Dispatching message to ${name} (${email})`);
    });
  };

  // Matches list initialized clean without fake data
  const INITIAL_MATCHES: any[] = [];

  // Match Schedules State
  const [matchesList, setMatchesList] = useState<any[]>(INITIAL_MATCHES);
  const [matchFilter, setMatchFilter] = useState<MatchFilterStatus>('all');
  const [matchFilterDropdownOpen, setMatchFilterDropdownOpen] = useState<boolean>(false);
  const [matchTournamentFilter, setMatchTournamentFilter] = useState<string>('ALL');
  const [matchTeamFilter, setMatchTeamFilter] = useState<string>('ALL');
  const [showMatchTournamentDropdown, setShowMatchTournamentDropdown] = useState<boolean>(false);
  const [showMatchTeamDropdown, setShowMatchTeamDropdown] = useState<boolean>(false);
  const [matchTeamSearchQuery, setMatchTeamSearchQuery] = useState<string>('');
  const [showMatchReportModal, setShowMatchReportModal] = useState<boolean>(false);
  const [reportScorecardsMap, setReportScorecardsMap] = useState<Record<string, any>>({});
  const [isLoadingReportScorecards, setIsLoadingReportScorecards] = useState<boolean>(false);

  const handleOpenMatchReportModal = async () => {
    setShowMatchReportModal(true);
    const completed = filteredMatches.filter(m => (m.status || '').toUpperCase() === 'COMPLETED' && m.id);
    const missing = completed.filter(m => !reportScorecardsMap[m.id]);
    if (missing.length === 0) return;
    setIsLoadingReportScorecards(true);
    try {
      const results = await Promise.all(
        missing.map(async (m) => {
          try {
            const res = await ScorerApi.getScorecard(m.id);
            return { id: m.id, data: res?.data || res };
          } catch (_e) {
            return { id: m.id, data: null };
          }
        })
      );
      setReportScorecardsMap(prev => {
        const next = { ...prev };
        results.forEach(r => {
          if (r.data) next[r.id] = r.data;
        });
        return next;
      });
    } finally {
      setIsLoadingReportScorecards(false);
    }
  };
  const [matchScorecardModal, setMatchScorecardModal] = useState<{
    match: any;
    scorecard: any;
    loading: boolean;
    error: string | null;
  } | null>(null);

  const handleOpenMatchScorecardReport = async (m: any) => {
    setMatchScorecardModal({ match: m, scorecard: null, loading: true, error: null });
    try {
      const res = await ScorerApi.getScorecard(m.id);
      const data = res?.data || res;
      setMatchScorecardModal({ match: m, scorecard: data, loading: false, error: null });
    } catch (err: any) {
      setMatchScorecardModal({
        match: m,
        scorecard: null,
        loading: false,
        error: err?.message || 'Unable to load match scorecard.'
      });
    }
  };
  const [matchSearchQuery, setMatchSearchQuery] = useState<string>('');
  const [isMatchesLoading, setIsMatchesLoading] = useState<boolean>(false);
  const [venuesList, setVenuesList] = useState<any[]>([]);
  const [tournamentsList, setTournamentsList] = useState<any[]>([]);
  const [officialsList, setOfficialsList] = useState<any[]>([]);
  const [allClubsList, setAllClubsList] = useState<any[]>([]);

  // Schedule Modal State & 3-Step Guided Workflow
  const [scheduleModalOpen, setScheduleModalOpen] = useState<boolean>(false);
  const [scheduleStep, setScheduleStep] = useState<1 | 2 | 3>(1);
  const [editingMatch, setEditingMatch] = useState<any | null>(null);
  const initialScheduleFormRef = useRef<any>(null);
  const initialScheduleSlot = getDefaultScheduleDateTime();
  const [scheduleForm, setScheduleForm] = useState({
    tournament_id: '',
    tournament_name: '',
    team_a_id: '',
    team_a_name: '',
    team_b_id: '',
    team_b_name: '',
    venue: '',
    venue_maps_url: '',
    match_date: initialScheduleSlot.date,
    match_time: initialScheduleSlot.time,
    match_type: 'T20',
    overs: 20,
    assigned_scorer_id: '',
    assigned_scorer_name: '',
    umpire1_id: '',
    umpire1_name: '',
    umpire2_id: '',
    umpire2_name: '',
    show_on_team_home: true,
    match_notes: '',
    timing_mode: 'AUTO' as 'AUTO' | 'MANUAL',
    toss_time_window: '',
    first_ball_time: '',
    scorer_reporting_time: '',
    stage: 'LEAGUE' as 'LEAGUE' | 'SUPER_LEAGUE' | 'SEMI_FINAL' | 'FINAL',
    group_id: '',
    group_name: ''
  });
  const [stageDropdownOpen, setStageDropdownOpen] = useState<boolean>(false);
  const [groupDropdownOpen, setGroupDropdownOpen] = useState<boolean>(false);
  const [scheduleTournamentProgression, setScheduleTournamentProgression] = useState<any | null>(null);
  const [scheduleTournamentDetails, setScheduleTournamentDetails] = useState<any | null>(null);

  const selectedScheduleTournament = useMemo(() => {
    const normName = (scheduleForm.tournament_name || '').trim().toLowerCase();
    const base =
      tournamentsList.find(
        (t: any) =>
          (scheduleForm.tournament_id && (t.id === scheduleForm.tournament_id || t._id === scheduleForm.tournament_id)) ||
          (normName && (t.name || '').trim().toLowerCase() === normName)
      ) || null;
    if (scheduleTournamentDetails) {
      return base ? { ...base, ...scheduleTournamentDetails } : scheduleTournamentDetails;
    }
    return base;
  }, [tournamentsList, scheduleForm.tournament_id, scheduleForm.tournament_name, scheduleTournamentDetails]);

  useEffect(() => {
    const normName = (scheduleForm.tournament_name || '').trim().toLowerCase();
    const targetTid =
      scheduleForm.tournament_id ||
      tournamentsList.find((t: any) => (t.name || '').trim().toLowerCase() === normName)?.id ||
      tournamentsList.find((t: any) => (t.name || '').trim().toLowerCase() === normName)?._id;
    if (!scheduleModalOpen || !targetTid) {
      setScheduleTournamentProgression(null);
      setScheduleTournamentDetails(null);
      return;
    }
    let cancelled = false;
    Promise.all([
      ScorerApi.getGroupPointsTable(targetTid).catch(() => null),
      ScorerApi.getTournamentById(targetTid).catch(() => null)
    ]).then(([gpRes, tourRes]) => {
      if (cancelled) return;
      if (gpRes && gpRes.success) {
        setScheduleTournamentProgression(gpRes);
      } else {
        setScheduleTournamentProgression(null);
      }
      const tData = tourRes?.tournament || tourRes?.data || null;
      if (tData) {
        setScheduleTournamentDetails(tData);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [scheduleModalOpen, scheduleForm.tournament_id, scheduleForm.tournament_name, tournamentsList]);
  const currentDateTimeVal = useMemo(() => {
    return validateScheduleDateTime(scheduleForm.match_date, scheduleForm.match_time);
  }, [scheduleForm.match_date, scheduleForm.match_time]);

  // Detect whether another active/scheduled/completed match already occupies this ground at the exact same date & time
  const step3VenueConflict = useMemo(() => {
    const targetVenue = (scheduleForm.venue || '').trim().toLowerCase();
    if (!targetVenue) return null;

    const parsedDate = parseScheduleDate(scheduleForm.match_date);
    const targetDate = parsedDate
      ? parsedDate.cleanDate
      : String(scheduleForm.match_date || '').split('T')[0].trim();
    if (!targetDate) return null;

    const targetTimeRaw = (scheduleForm.match_time || '').trim();
    if (!targetTimeRaw) return null;
    const parsedTargetTime = parseTimeString(targetTimeRaw);

    return matchesList.find((m: any) => {
      if (editingMatch && (m.id === editingMatch.id || m._id === editingMatch._id)) return false;
      const statusUpper = String(m.status || '').toUpperCase();
      if (statusUpper === 'CANCELLED' || statusUpper === 'POSTPONED' || statusUpper === 'ABANDONED') {
        return false;
      }

      const mVenue = String(m.venue || m.venue_name || '').trim().toLowerCase();
      if (!mVenue || mVenue !== targetVenue) return false;

      const mRawDate = String(m.match_date || m.date || '').trim();
      const mParsedDate = parseScheduleDate(mRawDate);
      const mDate = mParsedDate ? mParsedDate.cleanDate : mRawDate.split('T')[0].trim();
      if (!mDate || mDate !== targetDate) return false;

      const mTimeRaw = String(m.match_time || m.time || '').trim();
      const mParsedTime = parseTimeString(mTimeRaw);
      if (parsedTargetTime && mParsedTime) {
        return parsedTargetTime.totalMinutes === mParsedTime.totalMinutes;
      }
      return mTimeRaw.toLowerCase() === targetTimeRaw.toLowerCase();
    }) || null;
  }, [matchesList, editingMatch, scheduleForm.venue, scheduleForm.match_date, scheduleForm.match_time]);

  const manualTimingsVal = useMemo(() => {
    if (scheduleForm.timing_mode !== 'MANUAL') {
      return { isValid: true, tossError: null, firstBallError: null, reportingError: null };
    }

    // 1. Toss
    let tossError: string | null = null;
    const rawToss = (scheduleForm.toss_time_window || '').trim();
    if (!rawToss) {
      tossError = 'Toss window is required.';
    } else {
      const tossStart = rawToss.split(' to ')[0].trim();
      const check = validateScheduleTime(scheduleForm.match_date, tossStart);
      if (!check.isValid) {
        tossError = check.error || 'Invalid toss start time.';
      }
    }

    // 2. First Ball
    let firstBallError: string | null = null;
    const rawFb = (scheduleForm.first_ball_time || '').trim();
    if (!rawFb) {
      firstBallError = 'First ball deadline is required.';
    } else {
      const check = validateScheduleTime(scheduleForm.match_date, rawFb);
      if (!check.isValid) {
        firstBallError = check.error || 'Invalid first ball time.';
      }
    }

    // 3. Reporting
    let reportingError: string | null = null;
    const rawRep = (scheduleForm.scorer_reporting_time || '').trim();
    if (!rawRep) {
      reportingError = 'Scorer reporting time is required.';
    } else {
      const check = validateScheduleTime(scheduleForm.match_date, rawRep);
      if (!check.isValid) {
        reportingError = check.error || 'Invalid reporting time.';
      }
    }

    return {
      isValid: !tossError && !firstBallError && !reportingError,
      tossError,
      firstBallError,
      reportingError
    };
  }, [scheduleForm.timing_mode, scheduleForm.match_date, scheduleForm.toss_time_window, scheduleForm.first_ball_time, scheduleForm.scorer_reporting_time]);
  const [umpire1DropdownOpen, setUmpire1DropdownOpen] = useState<boolean>(false);
  const [umpire2DropdownOpen, setUmpire2DropdownOpen] = useState<boolean>(false);
  const [umpireSearch1, setUmpireSearch1] = useState<string>('');
  const [umpireSearch2, setUmpireSearch2] = useState<string>('');
  const [googleMapsModalOpen, setGoogleMapsModalOpen] = useState<boolean>(false);
  const [mapsSearchQuery, setMapsSearchQuery] = useState<string>('');
  const [scheduleFormError, setScheduleFormError] = useState<string | null>(null);
  const [isSubmittingSchedule, setIsSubmittingSchedule] = useState<boolean>(false);

  // Schedule Modal Advanced Window Controls & Dropdown States
  const [scheduleModalMinimized, setScheduleModalMinimized] = useState<boolean>(false);
  const [scheduleModalMaximized, setScheduleModalMaximized] = useState<boolean>(false);
  const [teamADropdownOpen, setTeamADropdownOpen] = useState<boolean>(false);
  const [teamBDropdownOpen, setTeamBDropdownOpen] = useState<boolean>(false);
  const [venueDropdownOpen, setVenueDropdownOpen] = useState<boolean>(false);
  const [tournamentDropdownOpen, setTournamentDropdownOpen] = useState<boolean>(false);
  const [eligibleClubsDropdownOpen, setEligibleClubsDropdownOpen] = useState<boolean>(false);
  const [formatDropdownOpen, setFormatDropdownOpen] = useState<boolean>(false);
  const [scorerDropdownOpen, setScorerDropdownOpen] = useState<boolean>(false);
  const [scorerSearch, setScorerSearch] = useState<string>('');
  const [tournamentSearchQuery, setTournamentSearchQuery] = useState<string>('');
  const [teamSearchQueryA, setTeamSearchQueryA] = useState<string>('');
  const [teamSearchQueryB, setTeamSearchQueryB] = useState<string>('');
  const [venueSearchQuery, setVenueSearchQuery] = useState<string>('');
  const [customTournamentInput, setCustomTournamentInput] = useState<string>('');
  const [notifyTeamsOnTimeChange, setNotifyTeamsOnTimeChange] = useState<boolean>(true);
  const [clockModalVisible, setClockModalVisible] = useState<boolean>(false);
  const [activeTimingClockTarget, setActiveTimingClockTarget] = useState<'MATCH_TIME' | 'TOSS_START' | 'FIRST_BALL' | 'REPORTING'>('MATCH_TIME');

  // Match Inspection, Cancel, Postpone & Reschedule Modals
  const [selectedMatchModal, setSelectedMatchModal] = useState<any | null>(null);
  const [isConfirmingScheduleId, setIsConfirmingScheduleId] = useState<string | null>(null);
  const [cancelMatchModal, setCancelMatchModal] = useState<{ id: string; teamA: string; teamB: string } | null>(null);
  const [cancelReasonInput, setCancelReasonInput] = useState<string>('Inclement weather / ground unplayable');
  const [isCancellingMatch, setIsCancellingMatch] = useState<boolean>(false);

  const [resultMatchModal, setResultMatchModal] = useState<any | null>(null);
  const [resultOutcome, setResultOutcome] = useState<'WIN' | 'TIE' | 'ABANDONED' | 'NO_RESULT'>('WIN');
  const [resultWinnerId, setResultWinnerId] = useState<string>('');
  const [resultSummaryInput, setResultSummaryInput] = useState<string>('');
  const [abandonReasonInput, setAbandonReasonInput] = useState<string>('');
  const [isSubmittingMatchResult, setIsSubmittingMatchResult] = useState<boolean>(false);

  const [postponeMatchModal, setPostponeMatchModal] = useState<{ id: string; teamA: string; teamB: string; date: string; time: string } | null>(null);
  const [selectedPostponeMatchId, setSelectedPostponeMatchId] = useState<string>('');
  const [postponeMatchSelectOpen, setPostponeMatchSelectOpen] = useState<boolean>(false);
  const [postponeReasonInput, setPostponeReasonInput] = useState<string>('Inclement weather / ground condition unplayable');
  const [isPostponingMatch, setIsPostponingMatch] = useState<boolean>(false);

  const [rescheduleModalMatch, setRescheduleModalMatch] = useState<{ id: string; teamA: string; teamB: string; date: string; time: string; venue: string } | null>(null);
  const [rescheduleDateInput, setRescheduleDateInput] = useState<string>('');
  const [rescheduleTimeInput, setRescheduleTimeInput] = useState<string>('09:30 AM');
  const [rescheduleReasonInput, setRescheduleReasonInput] = useState<string>('Rescheduled due to previous postponement');
  const [rescheduleErrors, setRescheduleErrors] = useState<{ dateError?: string | null; timeError?: string | null; generalError?: string | null }>({});
  const [isReschedulingMatch, setIsReschedulingMatch] = useState<boolean>(false);

  // Modals
  const [selectedSquadModal, setSelectedSquadModal] = useState<any | null>(null);
  const [editingSquadPlayer, setEditingSquadPlayer] = useState<{ teamId: string; playerIndex: number; player: any } | null>(null);
  const [editSpName, setEditSpName] = useState<string>('');
  const [editSpEmail, setEditSpEmail] = useState<string>('');
  const [editSpPhone, setEditSpPhone] = useState<string>('');
  const [editSpAadhaar, setEditSpAadhaar] = useState<string>('');
  const [editSpJersey, setEditSpJersey] = useState<string>('');
  const [editSpRole, setEditSpRole] = useState<string>('');
  const [editSpBattingStyle, setEditSpBattingStyle] = useState<string>('');
  const [editSpBowlingStyle, setEditSpBowlingStyle] = useState<string>('');
  const [editSpDob, setEditSpDob] = useState<string>('');
  const [editSpAgeCategory, setEditSpAgeCategory] = useState<string>('');
  const [editSpTaluk, setEditSpTaluk] = useState<string>('');
  const [editSpError, setEditSpError] = useState<string | null>(null);
  const [isSavingSquadPlayer, setIsSavingSquadPlayer] = useState<boolean>(false);

  const handleOpenEditSquadPlayer = (teamId: string, playerIndex: number, m: any) => {
    setEditingSquadPlayer({ teamId, playerIndex, player: m });
    setEditSpName(m.name || m.playerName || '');
    setEditSpEmail(m.email || m.playerEmail || '');
    setEditSpPhone(m.phone || m.mobile || '');
    setEditSpAadhaar(m.aadhaar || '');
    setEditSpJersey(String(m.jersey_number || m.jerseyNumber || ''));
    setEditSpRole(m.role || '');
    setEditSpBattingStyle(m.batting_style || m.battingStyle || '');
    setEditSpBowlingStyle(m.bowling_style || m.bowlingStyle || '');
    setEditSpDob(m.dob || '');
    setEditSpAgeCategory(m.age_category || m.ageCategory || '');
    setEditSpTaluk(m.taluk || m.city || selectedSquadModal?.taluk || '');
    setEditSpError(null);
  };

  const handleSaveSquadPlayer = async () => {
    if (!editingSquadPlayer) return;
    if (!editSpName.trim()) {
      setEditSpError('Player name is required.');
      return;
    }
    if (editSpEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editSpEmail.trim())) {
      setEditSpError('Please enter a valid email address.');
      return;
    }
    setIsSavingSquadPlayer(true);
    setEditSpError(null);
    const { teamId, playerIndex, player } = editingSquadPlayer;
    const targetPlayerId = String(player.playerId || player.id || player._id || playerIndex);
    const payload = {
      name: editSpName.trim(),
      email: editSpEmail.trim().toLowerCase(),
      phone: editSpPhone.trim(),
      aadhaar: editSpAadhaar.trim(),
      jerseyNumber: editSpJersey.trim(),
      role: editSpRole.trim(),
      battingStyle: editSpBattingStyle.trim(),
      bowlingStyle: editSpBowlingStyle.trim(),
      dob: editSpDob.trim(),
      ageCategory: editSpAgeCategory.trim(),
      taluk: editSpTaluk.trim(),
      city: editSpTaluk.trim(),
      playerIndex
    };
    try {
      const res = await adminApi.updateTeamMember(teamId, targetPlayerId, payload);
      if (res?.success) {
        const mergeMember = (m: any, i: number) =>
          i === playerIndex
            ? {
              ...m,
              name: payload.name,
              playerName: payload.name,
              email: payload.email,
              playerEmail: payload.email,
              phone: payload.phone,
              mobile: payload.phone,
              aadhaar: payload.aadhaar,
              jersey_number: payload.jerseyNumber,
              jerseyNumber: payload.jerseyNumber,
              role: payload.role,
              batting_style: payload.battingStyle,
              battingStyle: payload.battingStyle,
              bowling_style: payload.bowlingStyle,
              bowlingStyle: payload.bowlingStyle,
              dob: payload.dob,
              age_category: payload.ageCategory,
              ageCategory: payload.ageCategory,
              taluk: payload.taluk,
              city: payload.city
            }
            : m;
        setSelectedSquadModal((prev: any) =>
          prev ? { ...prev, members: (prev.members || []).map(mergeMember) } : prev
        );
        setTeams(prev =>
          prev.map(tm =>
            tm.teamId === teamId
              ? { ...tm, members: (tm.members || []).map(mergeMember) }
              : tm
          )
        );
        setEditingSquadPlayer(null);
        showSuccess('Player Updated', `${payload.name}'s registration details have been updated.`);
      } else {
        setEditSpError(res?.message || 'Failed to update player details.');
      }
    } catch (err: any) {
      setEditSpError(err?.message || 'Failed to update player details.');
    } finally {
      setIsSavingSquadPlayer(false);
    }
  };
  const [selectedScorerModal, setSelectedScorerModal] = useState<any | null>(null);
  const [rejectionModal, setRejectionModal] = useState<{ id: string; type: 'SCORER' | 'TEAM' | 'UMPIRE'; name: string } | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState<string>('Documents incomplete or credentials not fulfilled');
  const [logoutModalOpen, setLogoutModalOpen] = useState<boolean>(false);

  // Super Admin Activity Notifications (Database-backed)
  const [saNotifModalOpen, setSaNotifModalOpen] = useState<boolean>(false);
  const [saNotifications, setSaNotifications] = useState<any[]>([]);
  const [saUnreadCount, setSaUnreadCount] = useState<number>(0);
  const [saNotifLoading, setSaNotifLoading] = useState<boolean>(false);
  const [saNotifError, setSaNotifError] = useState<string | null>(null);

  const loadSuperAdminNotifications = async (silent = false) => {
    if (!isSuperAdmin) return;
    if (!silent) setSaNotifLoading(true);
    try {
      const res = await adminApi.getSuperAdminNotifications(100);
      if (res && res.success) {
        const list = Array.isArray(res.notifications) ? res.notifications : (Array.isArray(res.data) ? res.data : []);
        setSaNotifications(list);
        setSaUnreadCount(typeof res.unreadCount === 'number' ? res.unreadCount : list.filter((n: any) => n.status === 'UNREAD').length);
        setSaNotifError(null);
      }
    } catch (e: any) {
      if (!silent) {
        setSaNotifError(e?.message || 'Unable to load notifications. Please sign in as Super Admin again.');
      }
    } finally {
      if (!silent) setSaNotifLoading(false);
    }
  };

  useEffect(() => {
    if (!isSuperAdmin) return;
    loadSuperAdminNotifications(true);

    const token = getStoredSuperAdminToken() || getStoredAdminToken() || getAuthToken();
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      ...(token ? { auth: { token } } : {})
    });

    socket.on('connect', () => {
      socket.emit('join:super-admin');
    });

    socket.on('super-admin:notification', (newNotif: any) => {
      if (!newNotif) return;
      const newId = newNotif.id || newNotif._id;
      setSaNotifications(prev => {
        if (newId && prev.some(n => (n.id || n._id) === newId)) return prev;
        return [newNotif, ...prev];
      });
      if (newNotif.status !== 'READ') {
        setSaUnreadCount(prev => prev + 1);
      }
      setSaNotifError(null);
    });

    const interval = setInterval(() => {
      loadSuperAdminNotifications(true);
    }, 30000);

    return () => {
      clearInterval(interval);
      socket.disconnect();
    };
  }, [isSuperAdmin]);

  const handleMarkSaNotifRead = async (notif: any) => {
    const targetId = notif?.id || notif?._id;
    if (!targetId || notif?.status === 'READ') return;
    try {
      await adminApi.markSuperAdminNotificationRead(targetId);
      setSaNotifications(prev => prev.map(n => ((n.id || n._id) === targetId ? { ...n, status: 'READ' } : n)));
      setSaUnreadCount(prev => Math.max(0, prev - 1));
    } catch (_e) { }
  };

  const handleMarkAllSaNotifsRead = async () => {
    try {
      await adminApi.markAllSuperAdminNotificationsRead();
      setSaNotifications(prev => prev.map(n => ({ ...n, status: 'READ' })));
      setSaUnreadCount(0);
    } catch (_e) { }
  };

  const handleDeleteSaNotif = async (notif: any) => {
    const targetId = notif?.id || notif?._id;
    if (!targetId) return;
    try {
      await adminApi.deleteSuperAdminNotification(targetId);
      setSaNotifications(prev => prev.filter(n => (n.id || n._id) !== targetId));
      if (notif?.status === 'UNREAD') {
        setSaUnreadCount(prev => Math.max(0, prev - 1));
      }
    } catch (_e) { }
  };

  // Delete Confirmation & Floating Undo Toast State
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    isOpen: boolean;
    type: 'SCORER' | 'TEAM' | 'UMPIRE';
    id: string;
    name: string;
    item: any;
  } | null>(null);

  const [undoToast, setUndoToast] = useState<{
    visible: boolean;
    type: 'SCORER' | 'TEAM' | 'UMPIRE';
    id: string;
    name: string;
    item: any;
    index: number;
  } | null>(null);

  const undoTimerRef = useRef<any>(null);

  // News Publish form
  const [newNewsTitle, setNewNewsTitle] = useState<string>('');
  const [showHomePopupModal, setShowHomePopupModal] = useState<boolean>(false);
  const [newNewsCategory, setNewNewsCategory] = useState<string>('ANNOUNCEMENT');
  const [newNewsAuthor, setNewNewsAuthor] = useState<string>('CFVD Secretariat');

  // Top Highlights Ticker Advertisements (Tamil & English)
  const DEFAULT_ADMIN_HIGHLIGHTS_ADS: Array<{ id: string; lang: 'TA' | 'EN'; text: string; active: boolean; expiresAt?: string | null }> = [
    { id: 'ad-ta-1', lang: 'TA', text: '📢 விருதுநகர் மாவட்ட கிரிக்கெட் சம்மேளனம் (CFVD) — 2026 மாவட்ட கிரிக்கெட் லீக் அணிகள் & வீரர்கள் பதிவு நடைபெறுகிறது! விளம்பரம் & ஸ்பான்சர்ஷிப் தொடர்புக்கு CFVD அலுவலகத்தை அணுகவும்', active: true, expiresAt: null },
    { id: 'ad-en-1', lang: 'EN', text: '📢 CFVD Official District Cricket League 2026 — Team & Player Registrations Open! Contact CFVD Office for Match Sponsorship & Advertising', active: true, expiresAt: null },
    { id: 'ad-ta-2', lang: 'TA', text: '🏏 CFVD நேரடி ஸ்கோர்கார்டு & போட்டி ஒளிபரப்பில் உங்கள் நிறுவனத்தை விளம்பரப்படுத்துங்கள் • அங்கீகரிக்கப்பட்ட ஸ்கோரர்கள், நடுவர்கள் & மைதானங்கள்', active: true, expiresAt: null },
    { id: 'ad-en-2', lang: 'EN', text: '🏏 Promote Your Brand on CFVD Live Scorecards & Match Broadcasts • Accredited Scorers, Umpires & Official Grounds Available', active: true, expiresAt: null },
  ];
  const [highlightsAds, setHighlightsAds] = useState<Array<{ id: string; lang: 'TA' | 'EN'; text: string; active: boolean; expiresAt?: string | null }>>(DEFAULT_ADMIN_HIGHLIGHTS_ADS);
  const [newHighlightAdLang, setNewHighlightAdLang] = useState<'TA' | 'EN'>('TA');
  const [newHighlightAdText, setNewHighlightAdText] = useState<string>('');
  const [editingHighlightAdId, setEditingHighlightAdId] = useState<string | null>(null);
  const [newHighlightExpiresDate, setNewHighlightExpiresDate] = useState<string>('');
  const [newHighlightExpiresTime, setNewHighlightExpiresTime] = useState<string>('');
  const [isSavingHighlightsAds, setIsSavingHighlightsAds] = useState<boolean>(false);
  const [highlightsAdError, setHighlightsAdError] = useState<string | null>(null);
  const [highlightsAdSuccess, setHighlightsAdSuccess] = useState<string | null>(null);
  const [showTamilKeyboard, setShowTamilKeyboard] = useState<boolean>(true);
  const [isVoiceListening, setIsVoiceListening] = useState<boolean>(false);
  const voiceRecognitionRef = useRef<any>(null);

  const handleToggleVoiceInput = () => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      setHighlightsAdError('Voice-to-text microphone is supported in web browsers (Chrome, Edge, Safari).');
      return;
    }

    if (isVoiceListening && voiceRecognitionRef.current) {
      try {
        voiceRecognitionRef.current.stop();
      } catch { }
      setIsVoiceListening(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setHighlightsAdError('Voice-to-text is not supported in this browser. Please use Google Chrome, Microsoft Edge, or Safari.');
      return;
    }

    try {
      setHighlightsAdError(null);
      setHighlightsAdSuccess(null);
      const recognition = new SpeechRecognition();
      recognition.lang = newHighlightAdLang === 'TA' ? 'ta-IN' : 'en-IN';
      recognition.interimResults = true;
      recognition.continuous = true;

      const baseText = newHighlightAdText.trim();

      recognition.onresult = (event: any) => {
        let spoken = '';
        for (let i = 0; i < event.results.length; i++) {
          spoken += event.results[i][0]?.transcript || '';
        }
        const cleaned = spoken.trim();
        if (cleaned) {
          setNewHighlightAdText(baseText ? `${baseText} ${cleaned}` : cleaned);
        }
      };

      recognition.onerror = (event: any) => {
        setIsVoiceListening(false);
        if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
          setHighlightsAdError('Microphone access was blocked. Please allow microphone permission in your browser.');
        } else if (event?.error !== 'aborted') {
          setHighlightsAdError(`Voice input stopped (${event?.error || 'mic error'}). Please try again.`);
        }
      };

      recognition.onend = () => {
        setIsVoiceListening(false);
        voiceRecognitionRef.current = null;
      };

      voiceRecognitionRef.current = recognition;
      recognition.start();
      setIsVoiceListening(true);
    } catch (err: any) {
      setIsVoiceListening(false);
      setHighlightsAdError(err?.message || 'Unable to start voice-to-text microphone.');
    }
  };

  useEffect(() => {
    if (activeTab === 'content') {
      adminApi.getHighlightsAds().then((res: any) => {
        if (res?.success && Array.isArray(res.ads)) {
          setHighlightsAds(res.ads);
        }
      }).catch(() => { });
    }
  }, [activeTab]);

  // Dynamic Sidebar State
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);
  const drawerTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const drawerPanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gs) =>
        gs.dx < -14 && Math.abs(gs.dx) > Math.abs(gs.dy) * 1.2,
      onPanResponderRelease: (_, gs) => {
        if (gs.dx < -45) {
          setMobileSidebarOpen(false);
        }
      }
    })
  ).current;

  // Ensure the page and outer body is non-scrollable on web
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const origBodyOverflow = document.body.style.overflow;
      const origBodyHeight = document.body.style.height;
      const origDocOverflow = document.documentElement?.style.overflow || '';
      const origDocHeight = document.documentElement?.style.height || '';

      document.body.style.overflow = 'hidden';
      document.body.style.height = '100vh';
      if (document.documentElement) {
        document.documentElement.style.overflow = 'hidden';
        document.documentElement.style.height = '100vh';
      }

      return () => {
        document.body.style.overflow = origBodyOverflow;
        document.body.style.height = origBodyHeight;
        if (document.documentElement) {
          document.documentElement.style.overflow = origDocOverflow;
          document.documentElement.style.height = origDocHeight;
        }
      };
    }
  }, []);

  // Load data from backend on mount
  useEffect(() => {
    if (isAdmin) {
      loadDataFromBackend();
    }
  }, [isAdmin]);

  const loadDataFromBackend = async () => {
    setIsLoading(true);
    try {
      // 1. Fetch live registrations and registered teams from backend
      const [regRes, teamsRes] = await Promise.all([
        ScorerApi.getAllRegistrations().catch(err => {
          console.warn('[AdminDashboardScreen] getAllRegistrations error:', err);
          return { success: false, registrations: [] };
        }),
        ScorerApi.getTeams().catch(err => {
          console.warn('[AdminDashboardScreen] getTeams error:', err);
          return { success: false, teams: [] };
        })
      ]);

      const rawRegs: any[] =
        regRes && regRes.success
          ? Array.isArray(regRes.registrations)
            ? regRes.registrations
            : Array.isArray(regRes.data)
              ? regRes.data
              : typeof regRes === 'object'
                ? Object.keys(regRes)
                  .filter((k) => !isNaN(Number(k)))
                  .map((k) => regRes[k])
                : []
          : [];

      const rawTeams: any[] =
        teamsRes && (Array.isArray(teamsRes.teams) ? teamsRes.teams : (Array.isArray(teamsRes.data) ? teamsRes.data : []));

      const backendTeams: any[] = [];
      const backendScorers: any[] = [];
      const backendUmpires: any[] = [];
      const seenTeamNames = new Set<string>();

      if (rawRegs.length > 0) {
        rawRegs.forEach((r: any, idx: number) => {
          let normStatus = 'Pending';
          const s = (r.status || '').toUpperCase();
          if (s === 'APPROVED' || s === 'ACTIVE') normStatus = 'Approved';
          else if (s === 'REJECTED') normStatus = 'Rejected';

          if (r.type === 'TEAM') {
            const tName = (r.name || r.team_name || '').trim();
            if (tName) seenTeamNames.add(tName.toLowerCase());
            const rawTeamPhone = String(r.coachPhone || r.phone || r.details?.coachPhone || r.details?.phone || r.details?.mobile || '').trim();
            const cleanTeamPhone = rawTeamPhone === '-' || rawTeamPhone === '—' ? '' : rawTeamPhone;
            backendTeams.push({
              teamId: r.id || r.mongoId || `TEAM-${idx + 101}`,
              teamName: tName || 'Registered Club',
              coach: { name: r.contactName || r.name, email: r.contactEmail || r.email || '', phone: cleanTeamPhone },
              coachPhone: cleanTeamPhone,
              phone: cleanTeamPhone,
              taluk: r.taluk || r.details?.taluk || 'Virudhunagar',
              status: normStatus,
              adminApprovalStatus: normStatus,
              plainPassword: r.plain_password || '',
              registrationDate: r.created_at || new Date().toISOString(),
              approvedAt: r.details?.approvedAt || null,
              approvedBy: r.details?.approvedBy || (normStatus === 'Approved' ? 'system-admin' : null),
              rejectedAt: r.details?.rejectedAt || null,
              rejectionReason: r.details?.rejectionReason || null,
              members: (Array.isArray(r.members) && r.members.length > 0 ? r.members : (r.details?.players || [])).map((p: any) => ({
                ...p,
                name: p.name || p.playerName || 'Player',
                playerName: p.name || p.playerName || 'Player',
                email: p.email || p.playerEmail || '',
                playerEmail: p.email || p.playerEmail || '',
                jerseyNumber: p.jersey_number || p.jerseyNumber,
                role: p.role || 'Player'
              }))
            });
          } else if (r.type === 'SCORER') {
            backendScorers.push({
              scorerId: r.id || r.details?.certification_id || `SCORER-${101 + idx}`,
              scorerName: r.name,
              email: r.email,
              phone: r.phone || r.details?.phone || '—',
              grade: r.details?.specialty || r.roleDisplay || 'District Panel Scorer',
              taluk: r.details?.taluk || 'Virudhunagar',
              experienceYears: r.details?.experience_years || 2,
              status: normStatus,
              plainPassword: r.plain_password || '',
              registrationDate: r.created_at || new Date().toISOString(),
              approvedAt: r.details?.approvedAt || null,
              approvedBy: r.details?.approvedBy || (normStatus === 'Approved' ? 'system-admin' : null),
              rejectionReason: r.details?.rejectionReason || null
            });
          } else if (r.type === 'UMPIRE') {
            backendUmpires.push({
              umpireId: r.id || r.details?.certification_id || `UMP-${101 + idx}`,
              umpireName: r.name,
              email: r.email,
              phone: r.phone || r.details?.phone || r.details?.mobile || '—',
              qualification: r.details?.qualification || r.details?.specialty || r.roleDisplay || 'District Certified Umpire',
              experience: r.details?.experience || `${r.details?.experience_years || 2} Years`,
              experienceYears: r.details?.experience_years || 2,
              certificationNumber: r.details?.certification_number || r.details?.certificationNumber || '—',
              district: r.details?.district || r.details?.taluk || 'Virudhunagar',
              state: r.details?.state || 'Tamil Nadu',
              specialization: r.details?.specialization || 'On-field Umpire',
              previousOrganization: r.details?.previous_organization || r.details?.previousOrganization || '—',
              additionalInfo: r.details?.additional_info || r.details?.additionalInfo || '',
              status: normStatus,
              plainPassword: r.plain_password || '',
              registrationDate: r.created_at || new Date().toISOString(),
              approvedAt: r.details?.approvedAt || null,
              approvedBy: r.details?.approvedBy || (normStatus === 'Approved' ? 'system-admin' : null),
              rejectionReason: r.details?.rejectionReason || null
            });
          }
        });
      }

      // Also merge any teams directly from getTeams() that were not in registrations list
      if (rawTeams.length > 0) {
        rawTeams.forEach((t: any, idx: number) => {
          const tName = (t.team_name || t.name || '').trim();
          if (tName && !seenTeamNames.has(tName.toLowerCase())) {
            seenTeamNames.add(tName.toLowerCase());
            let normStatus = 'Pending';
            const s = (t.status || '').toUpperCase();
            if (s === 'APPROVED' || s === 'ACTIVE') normStatus = 'Approved';
            else if (s === 'REJECTED') normStatus = 'Rejected';

            const rawTeamPhone = String(t.coach_phone || t.coach_mobile || t.coachPhone || t.phone || t.mobile || '').trim();
            const cleanTeamPhone = rawTeamPhone === '-' || rawTeamPhone === '—' ? '' : rawTeamPhone;
            backendTeams.push({
              teamId: t.id || t.team_id || t._id || `TEAM-${idx + 201}`,
              teamName: tName,
              coach: { name: t.coach_name || 'Official', email: t.coach_email || t.email || '', phone: cleanTeamPhone },
              coachPhone: cleanTeamPhone,
              phone: cleanTeamPhone,
              taluk: t.taluk || t.city || 'Virudhunagar',
              status: normStatus,
              adminApprovalStatus: normStatus,
              plainPassword: t.plain_password || '',
              registrationDate: t.created_at || new Date().toISOString(),
              approvedAt: t.approved_at || null,
              approvedBy: t.approved_by || (normStatus === 'Approved' ? 'system-admin' : null),
              rejectedAt: t.rejected_at || null,
              rejectionReason: t.rejection_reason || null,
              members: (Array.isArray(t.players) ? t.players : []).map((p: any) => ({
                ...p,
                name: p.name || p.playerName || 'Player',
                playerName: p.name || p.playerName || 'Player',
                email: p.email || p.playerEmail || '',
                playerEmail: p.email || p.playerEmail || '',
                jerseyNumber: p.jersey_number || p.jerseyNumber,
                role: p.role || 'Player'
              }))
            });
          }
        });
      }

      setTeams(backendTeams);
      setScorers(backendScorers);
      setUmpires(backendUmpires);

      // Fetch real total players count from DB
      try {
        const dashStats = await adminApi.getDashboardStats();
        if (dashStats?.success && dashStats?.stats?.totalPlayers !== undefined) {
          setTotalPlayersCount(Number(dashStats.stats.totalPlayers) || 0);
          setApprovedPlayersCount(Number(dashStats.stats.approvedPlayers ?? dashStats.stats.totalPlayers) || 0);
        } else {
          const fallbackPlayers = backendTeams.reduce((acc, t) => acc + (Array.isArray(t.members) ? t.members.length : 0), 0);
          setTotalPlayersCount(fallbackPlayers);
          setApprovedPlayersCount(fallbackPlayers);
        }
      } catch (_e) {
        const fallbackPlayers = backendTeams.reduce((acc, t) => acc + (Array.isArray(t.members) ? t.members.length : 0), 0);
        setTotalPlayersCount(fallbackPlayers);
        setApprovedPlayersCount(fallbackPlayers);
      }

      // 2. Fetch live news from MongoDB
      const newsRes = await ScorerApi.getNews();
      const newsData = (newsRes && (Array.isArray(newsRes.data) ? newsRes.data : (Array.isArray(newsRes.news) ? newsRes.news : []))) || [];
      setNewsList(newsData);

      // 3. Fetch match schedules & logistics
      await loadMatchesAndLogistics();

      // 4. Fetch live tournament registrations count
      try {
        const tourRegRes = await ScorerApi.getAllTournamentRegistrations();
        const regs = tourRegRes.registrations || tourRegRes.data || [];
        const pend = regs.filter((r: any) => (r.status || 'PENDING').toUpperCase() === 'PENDING').length;
        setPendingTournamentsCount(pend);
      } catch (e) {
        // safe fallback
      }
    } catch (err) {
      console.warn('Backend sync note: using initial local state', err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadMatchesAndLogistics = async () => {
    setIsMatchesLoading(true);
    try {
      const [matchesRes, venuesRes, toursRes, offRes, teamsRes] = await Promise.all([
        ScorerApi.getAdminMatches().catch(() => ({ matches: [] })),
        ScorerApi.getVenues().catch(() => ({ venues: [] })),
        ScorerApi.getTournaments().catch(() => ({ tournaments: [] })),
        ScorerApi.getOfficials().catch(() => ({ officials: [] })),
        ScorerApi.getTeams().catch(() => ({ teams: [] }))
      ]);

      if (matchesRes && Array.isArray(matchesRes.matches)) {
        setMatchesList(matchesRes.matches);
      }
      if (venuesRes && Array.isArray(venuesRes.venues)) {
        setVenuesList(venuesRes.venues);
      }
      const extractedTournaments = Array.isArray(toursRes)
        ? toursRes
        : (Array.isArray(toursRes?.tournaments)
          ? toursRes.tournaments
          : (Array.isArray(toursRes?.data) ? toursRes.data : []));
      if (extractedTournaments && extractedTournaments.length > 0) {
        setTournamentsList(extractedTournaments);
      }
      if (offRes && Array.isArray(offRes.officials)) {
        setOfficialsList(offRes.officials);
      }
      if (teamsRes && Array.isArray(teamsRes.teams)) {
        setAllClubsList(teamsRes.teams);
      }
    } catch (e) {
      console.warn('Error fetching match schedule data:', e);
    } finally {
      setIsMatchesLoading(false);
    }
  };

  // Comprehensive registered teams for selection
  const availableTeams = useMemo(() => {
    const list: any[] = [];
    const ids = new Set<string>();
    const names = new Set<string>();

    allClubsList.forEach((c: any) => {
      const id = c.id || c.team_id || c.teamId;
      const teamName = (c.name || c.team_name || c.teamName || id || '').trim();
      const nameKey = teamName.toLowerCase();
      if (id && !ids.has(id) && (!nameKey || !names.has(nameKey))) {
        ids.add(id);
        if (nameKey) names.add(nameKey);
        list.push({
          id,
          altIds: [id, c.id, c._id, c.team_id, c.teamId].filter(Boolean).map(String),
          name: teamName || id,
          taluk: c.taluk || 'Virudhunagar',
          coachName: c.coach?.name || c.coach_name || 'Incharge',
          coachEmail: c.coach?.email || c.coach_email || `${id.toLowerCase()}@cfvd.org`
        });
      }
    });

    teams.forEach((t: any) => {
      const id = t.teamId || t.id;
      const teamName = (t.teamName || t.name || id || '').trim();
      const nameKey = teamName.toLowerCase();
      if (id && !ids.has(id) && (!nameKey || !names.has(nameKey))) {
        ids.add(id);
        if (nameKey) names.add(nameKey);
        list.push({
          id,
          altIds: [id, t.id, t.teamId, t._id, t.mongoId].filter(Boolean).map(String),
          name: teamName || id,
          taluk: t.taluk || 'District League',
          coachName: t.coach?.name || 'Team Manager',
          coachEmail: t.coach?.email || `${(t.teamName || id).toLowerCase().replace(/\s+/g, '')}@cfvd.org`
        });
      } else if (id && nameKey && names.has(nameKey)) {
        const existing = list.find(item => item.name.toLowerCase() === nameKey);
        if (existing) {
          const extra = [id, t.id, t.teamId, t._id, t.mongoId].filter(Boolean).map(String);
          existing.altIds = Array.from(new Set([...(existing.altIds || []), ...extra]));
        }
      }
    });

    // No fake teams pushed - uses only actual registered teams
    return list;
  }, [allClubsList, teams]);

  const availableStageGroups = useMemo(() => {
    if (scheduleForm.stage === 'LEAGUE') {
      if (Array.isArray(selectedScheduleTournament?.groups) && selectedScheduleTournament.groups.length > 0) {
        return selectedScheduleTournament.groups;
      }
      if (Array.isArray(selectedScheduleTournament?.format_config?.groups_snapshot) && selectedScheduleTournament.format_config.groups_snapshot.length > 0) {
        return selectedScheduleTournament.format_config.groups_snapshot.map((g: any) => ({
          id: g.id || g.key,
          name: g.name || g.key || g.id,
          teams: Array.isArray(g.teams) ? g.teams : []
        }));
      }
      const manual = selectedScheduleTournament?.format_config?.manual_groups;
      if (manual && typeof manual === 'object' && Object.keys(manual).length > 0) {
        return Object.entries(manual).map(([k, v]) => ({
          id: k,
          name: k.replace(/^GROUP_/, 'Group '),
          teams: Array.isArray(v) ? v : []
        }));
      }
      if (scheduleTournamentProgression?.groups && typeof scheduleTournamentProgression.groups === 'object' && Object.keys(scheduleTournamentProgression.groups).length > 0) {
        return Object.entries(scheduleTournamentProgression.groups).map(([k, rows]: [string, any]) => ({
          id: k,
          name: scheduleTournamentProgression.group_names?.[k] || k.replace(/_/g, ' '),
          teams: Array.isArray(rows) ? rows.map((r: any) => r.team_id) : []
        }));
      }
      return [];
    }
    if (scheduleForm.stage === 'SUPER_LEAGUE') {
      if (Array.isArray(selectedScheduleTournament?.super_league_groups) && selectedScheduleTournament.super_league_groups.length > 0) {
        return selectedScheduleTournament.super_league_groups;
      }
      if (scheduleTournamentProgression?.super_league_groups && typeof scheduleTournamentProgression.super_league_groups === 'object' && Object.keys(scheduleTournamentProgression.super_league_groups).length > 0) {
        return Object.entries(scheduleTournamentProgression.super_league_groups).map(([k, rows]: [string, any]) => ({
          id: k,
          name: scheduleTournamentProgression.super_league_group_names?.[k] || k.replace(/_/g, ' '),
          teams: Array.isArray(rows) ? rows.map((r: any) => r.team_id) : []
        }));
      }
      return [];
    }
    return [];
  }, [scheduleForm.stage, selectedScheduleTournament, scheduleTournamentProgression]);

  const stageFilteredTeams = useMemo(() => {
    if (scheduleForm.stage === 'LEAGUE' || scheduleForm.stage === 'SUPER_LEAGUE') {
      if (scheduleForm.group_id) {
        const grp = availableStageGroups.find((g: any) => g.id === scheduleForm.group_id || g.name === scheduleForm.group_name);
        if (grp && Array.isArray(grp.teams)) {
          const teamSet = new Set(grp.teams.map(String));
          const partTeams: any[] = Array.isArray(selectedScheduleTournament?.participating_teams)
            ? selectedScheduleTournament.participating_teams
            : [];
          const progRows: any[] = scheduleForm.stage === 'LEAGUE'
            ? (scheduleTournamentProgression?.groups?.[grp.id] || [])
            : (scheduleTournamentProgression?.super_league_groups?.[grp.id] || []);

          const matched: any[] = [];
          const coveredIds = new Set<string>();

          availableTeams.forEach(tm => {
            const tmIds = [tm.id, ...(tm.altIds || [])].map(String);
            const matchedId = tmIds.find(aid => teamSet.has(aid));
            if (matchedId) {
              matched.push({ ...tm, id: matchedId });
              tmIds.forEach(aid => coveredIds.add(aid));
            }
          });

          grp.teams.forEach((tidRaw: any) => {
            const tid = String(tidRaw);
            if (!coveredIds.has(tid)) {
              const pTeam = partTeams.find(pt => String(pt.id) === tid || String(pt.team_id) === tid);
              const rTeam = progRows.find(pr => String(pr.team_id) === tid);
              const resolvedName = pTeam?.name || rTeam?.team_name || tid;
              matched.push({
                id: tid,
                name: resolvedName,
                taluk: pTeam?.city || grp.name || 'District League',
                coachName: pTeam?.coach_name || 'Incharge'
              });
              coveredIds.add(tid);
            }
          });

          return matched;
        }
      }
      if (availableStageGroups.length > 0) {
        return [];
      }
      return availableTeams;
    }
    if (scheduleForm.stage === 'SEMI_FINAL') {
      const topOne: any[] = Array.isArray(scheduleTournamentProgression?.super_league_top_one)
        ? scheduleTournamentProgression.super_league_top_one
        : [];
      const topIds = new Set(topOne.map((t: any) => t.team_id));
      const matched = availableTeams.filter(tm => topIds.has(tm.id));
      // Include any qualified team even if not in availableTeams cache
      topOne.forEach((qt: any) => {
        if (!matched.some(m => m.id === qt.team_id)) {
          matched.push({ id: qt.team_id, name: qt.team_name || qt.team_id, taluk: qt.group_name || 'Super League', coachName: 'Qualified #1' });
        }
      });
      return matched;
    }
    if (scheduleForm.stage === 'FINAL') {
      const winners: any[] = Array.isArray(scheduleTournamentProgression?.semi_final_winners)
        ? scheduleTournamentProgression.semi_final_winners
        : [];
      const winIds = new Set(winners.map((w: any) => w.team_id));
      const matched = availableTeams.filter(tm => winIds.has(tm.id));
      winners.forEach((w: any) => {
        if (!matched.some(m => m.id === w.team_id)) {
          matched.push({ id: w.team_id, name: w.team_name || w.team_id, taluk: 'Semi Final Winner', coachName: 'Finalist' });
        }
      });
      return matched;
    }
    return availableTeams;
  }, [scheduleForm.stage, scheduleForm.group_id, scheduleForm.group_name, availableStageGroups, availableTeams, scheduleTournamentProgression]);

  // Comprehensive stadiums / venues with detailed metadata fetched from database & district registry
  const availableVenues = useMemo(() => {
    const defaultGrounds = [
      { id: 'VEN-01', name: 'Kamarajar District Stadium', location: 'Virudhunagar Central', capacity: 8000, floodlights: true, description: 'Main association ground with LED floodlights and pavilion.' },
      { id: 'VEN-02', name: 'King Turf', location: 'Sivakasi Road, Virudhunagar', capacity: 1500, floodlights: true, description: 'High-speed synthetic cricket turf with full night LED floodlights.' },
      { id: 'VEN-03', name: 'Sivakasi Cricket Ground', location: 'Sivakasi Bypass', capacity: 4500, floodlights: true, description: 'Premium turf pitch facility.' },
      { id: 'VEN-04', name: 'Rajapalayam RAC Ground', location: 'PACR Road, Rajapalayam', capacity: 3500, floodlights: false, description: 'Collegiate championship tournament venue.' },
      { id: 'VEN-05', name: 'Srivilliputhur Kalasalingam Cricket Ground', location: 'Krishnankoil, Srivilliputhur', capacity: 5000, floodlights: true, description: 'Standard ICC dimension turf ground.' },
      { id: 'VEN-06', name: 'Arasan Turf Ground', location: 'Sivakasi', capacity: 1200, floodlights: true, description: 'All-weather multi-wicket turf facility.' },
      { id: 'VEN-07', name: 'Aruppukottai SBK College Ground', location: 'Aruppukottai', capacity: 3000, floodlights: false, description: 'Taluk-level championship ground.' },
      { id: 'VEN-08', name: 'Sattur Railway Ground', location: 'Near Railway Station, Sattur', capacity: 2500, floodlights: false, description: 'Fast outfield and traditional turf pitch.' },
      { id: 'VEN-09', name: 'Vembakottai Sports Pavilion Ground', location: 'Vembakottai', capacity: 2000, floodlights: false, description: 'District rural sports development facility.' },
      { id: 'VEN-10', name: 'Kariapatti Sports Arena Ground', location: 'Main Road, Kariapatti', capacity: 2000, floodlights: false, description: 'Taluk arena with newly relaid central pitch.' }
    ];

    const list: any[] = [];
    const ids = new Set<string>();
    const names = new Set<string>();

    const safeList = Array.isArray(venuesList) ? venuesList.filter(Boolean) : [];
    safeList.forEach((v: any, idx: number) => {
      const vName = typeof v === 'string' ? v : (v?.name || '');
      if (!vName) return;
      const vId = String(v?.id || v?._id || `VEN-${idx + 1}`);
      const vLoc = typeof v === 'object' && v ? (v.location || v.address || 'Virudhunagar District') : 'Ground';
      const vCap = typeof v === 'object' && v ? (v.capacity || '5,000') : '5,000';
      const vLights = typeof v === 'object' && v ? (v.floodlights !== false) : true;
      const vDesc = typeof v === 'object' && v ? (v.description || '') : '';

      const normName = vName.toLowerCase().trim();
      names.add(normName);
      ids.add(vId);
      list.push({
        id: vId,
        name: vName,
        location: vLoc,
        capacity: vCap,
        floodlights: vLights,
        description: vDesc
      });
    });

    for (const dg of defaultGrounds) {
      const normName = dg.name.toLowerCase().trim();
      if (!names.has(normName)) {
        let uniqueId = dg.id;
        if (ids.has(uniqueId)) {
          uniqueId = `${dg.id}-DEF-${list.length + 1}`;
        }
        ids.add(uniqueId);
        names.add(normName);
        list.push({ ...dg, id: uniqueId });
      }
    }

    if (scheduleForm?.venue && !names.has(scheduleForm.venue.toLowerCase().trim())) {
      const customId = 'VEN-CUSTOM';
      list.push({
        id: ids.has(customId) ? `${customId}-${Date.now()}` : customId,
        name: scheduleForm.venue,
        location: 'Custom Google Maps Location',
        capacity: 1000,
        floodlights: true,
        description: 'Dynamically selected venue from Google Maps.'
      });
    }

    return list;
  }, [venuesList, scheduleForm?.venue]);

  const tournamentFilteredVenues = useMemo(() => {
    const rawList: string[] = Array.isArray(selectedScheduleTournament?.venues) && selectedScheduleTournament.venues.length > 0
      ? selectedScheduleTournament.venues
      : (Array.isArray(selectedScheduleTournament?.format_config?.venues) && selectedScheduleTournament.format_config.venues.length > 0
        ? selectedScheduleTournament.format_config.venues
        : (selectedScheduleTournament?.venue
          ? String(selectedScheduleTournament.venue).split(',').map((s: string) => s.trim()).filter(Boolean)
          : []));

    const uniqueNames = Array.from(new Set(rawList.map(v => String(v || '').trim()).filter(Boolean)));
    if (uniqueNames.length === 0) {
      return availableVenues;
    }

    return uniqueNames.map((vName, idx) => {
      const matched = availableVenues.find(av => (av?.name || '').trim().toLowerCase() === vName.toLowerCase());
      if (matched) return matched;
      return {
        id: `TOUR-VEN-${idx}`,
        name: vName,
        location: 'Tournament Venue',
        capacity: 5000,
        floodlights: false,
        description: 'Configured tournament stadium'
      };
    });
  }, [selectedScheduleTournament, availableVenues]);

  useEffect(() => {
    if (!scheduleModalOpen || editingMatch) return;
    if (tournamentFilteredVenues.length === 0) return;
    const currentNorm = (scheduleForm.venue || '').trim().toLowerCase();
    const isValid = tournamentFilteredVenues.some(v => (v?.name || '').trim().toLowerCase() === currentNorm);
    if (!isValid) {
      const firstVenue = tournamentFilteredVenues[0];
      if (firstVenue?.name) {
        setScheduleForm(prev => ({
          ...prev,
          venue: firstVenue.name,
          venue_maps_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(firstVenue.name + ' ' + (firstVenue.location || ''))}`
        }));
      }
    }
  }, [scheduleModalOpen, editingMatch, tournamentFilteredVenues, scheduleForm.venue]);

  // Comprehensive registered and dynamic umpires for selection (strictly approved/active UMPIRE role only)
  const availableUmpires = useMemo(() => {
    const list: any[] = [];
    const seen = new Set<string>();
    const seenEmails = new Set<string>();
    const LEGACY_DUMMY_IDS = new Set(['OFF-01', 'OFF-02', 'UMP-101', 'UMP-102']);

    (officialsList || []).forEach((o: any) => {
      const r = (o.role || o.type || '').toUpperCase();
      const statusUpper = (o.status || '').toUpperCase();
      const isApproved = statusUpper === 'APPROVED' || statusUpper === 'ACTIVE';
      const isUmpire = r === 'UMPIRE' || r.includes('UMP') || (o.id && String(o.id).toUpperCase().startsWith('UMP'));
      const id = o.id || o.umpireId;
      const emailKey = (o.email || '').trim().toLowerCase();
      if (id && !LEGACY_DUMMY_IDS.has(id) && isUmpire && isApproved && !seen.has(id) && (!emailKey || !seenEmails.has(emailKey))) {
        seen.add(id);
        if (emailKey) seenEmails.add(emailKey);
        list.push({
          id,
          name: o.name || o.umpireName || id,
          role: o.role || 'Official Umpire',
          email: o.email || ''
        });
      }
    });

    (umpires || []).forEach((u: any) => {
      const id = u.umpireId || u.id;
      const statusUpper = (u.status || '').toUpperCase();
      const isApproved = statusUpper === 'APPROVED' || statusUpper === 'ACTIVE';
      const emailKey = (u.email || '').trim().toLowerCase();
      if (id && !LEGACY_DUMMY_IDS.has(id) && isApproved && !seen.has(id) && (!emailKey || !seenEmails.has(emailKey))) {
        seen.add(id);
        if (emailKey) seenEmails.add(emailKey);
        list.push({
          id,
          name: u.umpireName || u.name || id,
          role: u.qualification || u.specialization || 'Registered Panel Umpire',
          email: u.email || ''
        });
      }
    });

    return list;
  }, [officialsList, umpires]);

  // Comprehensive accredited match scorers for dynamic selection (strictly approved/active SCORER role only)
  const availableScorers = useMemo(() => {
    const list: any[] = [];
    const seen = new Set<string>();
    const seenEmails = new Set<string>();
    const LEGACY_DUMMY_IDS = new Set(['OFF-01', 'OFF-02', 'UMP-101', 'UMP-102']);

    (officialsList || []).forEach((o: any) => {
      const r = (o.role || o.type || '').toUpperCase();
      const statusUpper = (o.status || '').toUpperCase();
      const isApproved = statusUpper === 'APPROVED' || statusUpper === 'ACTIVE';
      const isScorer = r === 'SCORER' || r.includes('SCOR') || (o.id && String(o.id).toUpperCase().startsWith('SCR'));
      const id = o.id || o.scorerId;
      const emailKey = (o.email || '').trim().toLowerCase();
      if (id && !LEGACY_DUMMY_IDS.has(id) && isScorer && isApproved && !seen.has(id) && (!emailKey || !seenEmails.has(emailKey))) {
        seen.add(id);
        if (emailKey) seenEmails.add(emailKey);
        list.push({
          id,
          name: o.name || o.scorerName || id,
          role: o.role || 'Official Scorer',
          email: o.email || '',
          phone: o.phone || o.mobile || ''
        });
      }
    });

    (scorers || []).forEach((s: any) => {
      const id = s.scorerId || s.id;
      const statusUpper = (s.status || '').toUpperCase();
      const isApproved = statusUpper === 'APPROVED' || statusUpper === 'ACTIVE';
      const emailKey = (s.email || '').trim().toLowerCase();
      if (id && !LEGACY_DUMMY_IDS.has(id) && isApproved && !seen.has(id) && (!emailKey || !seenEmails.has(emailKey))) {
        seen.add(id);
        if (emailKey) seenEmails.add(emailKey);
        list.push({
          id,
          name: s.scorerName || s.name || id,
          role: s.grade || s.role || 'Certified Scorer',
          email: s.email || '',
          phone: s.phone || ''
        });
      }
    });

    return list;
  }, [officialsList, scorers]);

  // Dynamic Time Delay calculator for Weather / Rain adjustments
  const applyDynamicTimeDelay = (minutesToAdd: number) => {
    try {
      const cur = scheduleForm.match_time || '09:30 AM';
      const parts = cur.trim().split(' ');
      const timeParts = (parts[0] || '09:30').split(':').map(Number);
      let h = timeParts[0] || 9;
      let m = timeParts[1] || 0;
      const isPM = (parts[1] || '').toUpperCase() === 'PM';
      if (isPM && h < 12) h += 12;
      if (!isPM && h === 12) h = 0;

      const totalMins = (h * 60 + m) + minutesToAdd;
      const newTotal = (totalMins % (24 * 60) + (24 * 60)) % (24 * 60);
      let newH = Math.floor(newTotal / 60);
      const newM = newTotal % 60;
      const modifier = newH >= 12 ? 'PM' : 'AM';
      let dispH = newH % 12;
      if (dispH === 0) dispH = 12;
      const formatted = `${String(dispH).padStart(2, '0')}:${String(newM).padStart(2, '0')} ${modifier}`;
      setScheduleForm(prev => ({ ...prev, match_time: formatted }));
    } catch (_e) {
      setScheduleForm(prev => ({ ...prev, match_time: '10:00 AM' }));
    }
  };

  // Comprehensive tournaments list with season & format info (excludes tournaments whose end date has passed)
  const availableTournaments = useMemo(() => {
    const list: any[] = [];
    const seenNames = new Set<string>();
    const todayStr = getTodayKolkata();

    if (Array.isArray(tournamentsList) && tournamentsList.length > 0) {
      tournamentsList.forEach((t: any) => {
        const rawEndDate = t.end_date || t.endDate || '';
        const parsedEnd = parseScheduleDate(rawEndDate);
        const endDateStr = parsedEnd ? parsedEnd.cleanDate : '';
        if (endDateStr && endDateStr < todayStr) {
          return;
        }

        const id = t.id || t.tournament_id || t._id;
        const rawName = t.name || t.tournament_name || (typeof id === 'string' && !id.startsWith('T-') ? id : '');
        const name = (rawName || '').trim();
        const normKey = name.toLowerCase();
        if (name && !seenNames.has(normKey)) {
          seenNames.add(normKey);
          const fmt = t.format || t.match_type || 'T20';
          const overs = Number(t.overs) || (fmt === 'ODI' || fmt === 'One Day' ? 50 : fmt === 'T10' || fmt === '10-Overs' ? 10 : fmt === '6-Overs' ? 6 : 20);
          list.push({
            id: id || `T-${Date.now()}-${list.length}`,
            name,
            season: t.season || '2026 Season',
            format: fmt,
            overs,
            start_date: t.start_date || t.startDate || '',
            end_date: endDateStr || rawEndDate || '',
            clubsCount: t.teamsCount || t.clubsCount || (Array.isArray(t.teams) ? t.teams.length : 12),
            status: t.status || 'Active'
          });
        }
      });

      return list;
    }

    return [
      {
        id: 'T-2026-VPL',
        name: 'Virudhunagar Premier League 2026',
        season: '2026',
        format: 'T20',
        overs: 20,
        clubsCount: 16,
        status: 'Active'
      },
      {
        id: 'T-2026-U19',
        name: 'District Under-19 Championship',
        season: '2026',
        format: 'ODI',
        overs: 50,
        clubsCount: 12,
        status: 'Active'
      },
      {
        id: 'T-2026-SUPER8',
        name: 'Kamarajar Memorial Knockout Trophy 2026',
        season: '2026',
        format: 'T20',
        overs: 20,
        clubsCount: 8,
        status: 'Active'
      }
    ];
  }, [tournamentsList]);

  const handleOpenScheduleModal = (matchToEdit: any | null = null) => {
    // Dynamically fetch and refresh latest tournaments, venues, and matches from database
    ScorerApi.getTournaments().then((res: any) => {
      const list = Array.isArray(res)
        ? res
        : (Array.isArray(res?.tournaments)
          ? res.tournaments
          : (Array.isArray(res?.data) ? res.data : []));
      if (list && list.length > 0) {
        setTournamentsList(list);
      }
    }).catch(() => { });
    ScorerApi.getVenues().then((res: any) => {
      const vList = Array.isArray(res) ? res : (Array.isArray(res?.venues) ? res.venues : []);
      if (vList && vList.length > 0) {
        setVenuesList(vList);
      }
    }).catch(() => { });
    ScorerApi.getAdminMatches().then((res: any) => {
      if (res && Array.isArray(res.matches)) {
        setMatchesList(res.matches);
      }
    }).catch(() => { });

    setScheduleFormError(null);
    setScheduleStep(1);
    setScheduleModalMinimized(false);
    setScheduleModalMaximized(false);
    setTeamADropdownOpen(false);
    setTeamBDropdownOpen(false);
    setVenueDropdownOpen(false);
    setTournamentDropdownOpen(false);
    setEligibleClubsDropdownOpen(false);
    setFormatDropdownOpen(false);
    setScorerDropdownOpen(false);
    setStageDropdownOpen(false);
    setGroupDropdownOpen(false);
    setClockModalVisible(false);
    setTournamentSearchQuery('');
    setTeamSearchQueryA('');
    setTeamSearchQueryB('');
    setVenueSearchQuery('');

    const slot = getDefaultScheduleDateTime();

    if (matchToEdit) {
      setEditingMatch(matchToEdit);
      const tourName = matchToEdit.tournament_name || 'Virudhunagar Premier League 2026';
      setCustomTournamentInput(tourName);
      const formData = {
        tournament_id: matchToEdit.tournament_id || '',
        tournament_name: tourName,
        team_a_id: matchToEdit.team_a_id || '',
        team_a_name: matchToEdit.team_a_name || matchToEdit.team_a_id || '',
        team_b_id: matchToEdit.team_b_id || '',
        team_b_name: matchToEdit.team_b_name || matchToEdit.team_b_id || '',
        venue: matchToEdit.venue || '',
        venue_maps_url: matchToEdit.venue_maps_url || (matchToEdit.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(matchToEdit.venue)}` : ''),
        match_date: matchToEdit.match_date || slot.date,
        match_time: matchToEdit.match_time || slot.time,
        match_type: matchToEdit.match_type || 'T20',
        overs: matchToEdit.overs_per_side || 20,
        assigned_scorer_id: matchToEdit.assigned_scorer_id || '',
        assigned_scorer_name: matchToEdit.scorer_name || '',
        umpire1_id: matchToEdit.umpire1_id || '',
        umpire1_name: matchToEdit.umpire1_name || '',
        umpire2_id: matchToEdit.umpire2_id || '',
        umpire2_name: matchToEdit.umpire2_name || '',
        show_on_team_home: matchToEdit.show_on_team_home !== false,
        match_notes: matchToEdit.notes || matchToEdit.match_notes || '',
        timing_mode: ((matchToEdit.toss_time_window || matchToEdit.first_ball_time) ? 'MANUAL' : 'AUTO') as 'AUTO' | 'MANUAL',
        toss_time_window: matchToEdit.toss_time_window || '',
        first_ball_time: matchToEdit.first_ball_time || '',
        scorer_reporting_time: matchToEdit.scorer_reporting_time || '',
        stage: ((matchToEdit.stage || 'LEAGUE').toUpperCase()) as 'LEAGUE' | 'SUPER_LEAGUE' | 'SEMI_FINAL' | 'FINAL',
        group_id: matchToEdit.group_id || '',
        group_name: matchToEdit.group_name || ''
      };
      setScheduleForm(formData);
      initialScheduleFormRef.current = { ...formData };
    } else {
      setEditingMatch(null);
      const firstTeam = availableTeams[0];
      const secondTeam = availableTeams.find(t => (t.id !== firstTeam?.id && t.name !== firstTeam?.name)) || (availableTeams[1]?.id !== firstTeam?.id ? availableTeams[1] : null);
      const defaultTeamAId = firstTeam?.id || '';
      const defaultTeamAName = firstTeam?.name || '';
      const defaultTeamBId = secondTeam?.id || '';
      const defaultTeamBName = secondTeam?.name || '';
      const defaultTour = availableTournaments[0]?.name || '';
      const defaultTourId = availableTournaments[0]?.id || '';
      const defaultScorerObj = availableScorers[0] || null;
      const defaultScorer = defaultScorerObj?.id || '';
      const defaultScorerName = defaultScorerObj?.name || '';
      setCustomTournamentInput(defaultTour);

      const formData = {
        tournament_id: defaultTourId,
        tournament_name: defaultTour,
        team_a_id: defaultTeamAId,
        team_a_name: defaultTeamAName,
        team_b_id: defaultTeamBId,
        team_b_name: defaultTeamBName,
        venue: venuesList[0]?.name || '',
        venue_maps_url: '',
        match_date: slot.date,
        match_time: slot.time,
        match_type: 'T20',
        overs: 20,
        assigned_scorer_id: defaultScorer,
        assigned_scorer_name: defaultScorerName,
        umpire1_id: '',
        umpire1_name: '',
        umpire2_id: '',
        umpire2_name: '',
        show_on_team_home: true,
        match_notes: '',
        timing_mode: 'AUTO' as 'AUTO' | 'MANUAL',
        toss_time_window: '',
        first_ball_time: '',
        scorer_reporting_time: '',
        stage: 'LEAGUE' as 'LEAGUE' | 'SUPER_LEAGUE' | 'SEMI_FINAL' | 'FINAL',
        group_id: '',
        group_name: ''
      };
      setScheduleForm(formData);
      initialScheduleFormRef.current = { ...formData };
    }
    setScheduleModalOpen(true);
  };

  // Requirement 3.G: Unsaved Changes Dialog before closing modal
  const handleCloseScheduleModal = async () => {
    if (isSubmittingSchedule) return;

    const init = initialScheduleFormRef.current;
    const isDirty = init && (
      (init.tournament_name || '') !== (scheduleForm.tournament_name || '') ||
      (init.team_a_id || '') !== (scheduleForm.team_a_id || '') ||
      (init.team_b_id || '') !== (scheduleForm.team_b_id || '') ||
      (init.venue || '') !== (scheduleForm.venue || '') ||
      (init.match_date || '') !== (scheduleForm.match_date || '') ||
      (init.match_time || '') !== (scheduleForm.match_time || '') ||
      (init.match_type || '') !== (scheduleForm.match_type || '') ||
      Number(init.overs || 0) !== Number(scheduleForm.overs || 0) ||
      (init.assigned_scorer_id || '') !== (scheduleForm.assigned_scorer_id || '') ||
      (init.match_notes || '') !== (scheduleForm.match_notes || '')
    );

    if (isDirty) {
      const confirmed = await showConfirm(
        'Discard Unsaved Changes?',
        'You have unsaved changes in this match fixture. Are you sure you want to discard them and exit?',
        'Discard Changes',
        'Keep Editing',
        'warning'
      );
      if (!confirmed) {
        return;
      }
    }

    setScheduleModalOpen(false);
    setScheduleModalMinimized(false);
    setEditingMatch(null);
    setScheduleStep(1);
    setScheduleFormError(null);
  };

  // Step 1 -> Step 2 validation (Requirement 3.B)
  const handleProceedToStep2 = async () => {
    setScheduleFormError(null);
    if (!scheduleForm.tournament_name || !scheduleForm.tournament_name.trim()) {
      setScheduleFormError('Please select or specify a tournament championship.');
      await showWarning(
        'Complete Required Fields',
        'Please select or type a tournament championship before continuing to team selection.'
      );
      return;
    }
    setScheduleStep(2);
  };

  // Step 2 -> Step 3 validation (Requirement 3.B)
  const handleProceedToStep3 = async () => {
    setScheduleFormError(null);
    if ((scheduleForm.stage === 'LEAGUE' && availableStageGroups.length > 0) || scheduleForm.stage === 'SUPER_LEAGUE') {
      if (!scheduleForm.group_id) {
        setScheduleFormError(`Please select a ${scheduleForm.stage === 'SUPER_LEAGUE' ? 'Super League ' : ''}Group before selecting teams.`);
        await showWarning(
          'Group Required',
          `Please select a ${scheduleForm.stage === 'SUPER_LEAGUE' ? 'Super League ' : ''}Group first.`
        );
        return;
      }
    }
    const effectiveA = (scheduleForm.team_a_name || scheduleForm.team_a_id || '').trim();
    const effectiveB = (scheduleForm.team_b_name || scheduleForm.team_b_id || '').trim();
    if (!effectiveA || !effectiveB) {
      setScheduleFormError('Please select both Home Team and Away Team.');
      await showWarning(
        'Complete Required Fields',
        'Please select both competing clubs (Home and Away) before continuing.'
      );
      return;
    }
    if (effectiveA.toLowerCase() === effectiveB.toLowerCase()) {
      setScheduleFormError('Home Team and Away Team cannot be the same club.');
      await showWarning(
        'Invalid Team Selection',
        'Home Team and Away Team cannot be the same club. Please select two distinct teams.'
      );
      return;
    }
    if (!scheduleForm.venue || !scheduleForm.venue.trim()) {
      setScheduleFormError('Please select or enter the official match stadium.');
      await showWarning(
        'Complete Required Fields',
        'Please select or enter the stadium venue for this fixture before continuing.'
      );
      return;
    }
    setScheduleStep(3);
  };

  const handleSaveSchedule = async () => {
    setScheduleFormError(null);
    const { team_a_id, team_b_id, team_a_name, team_b_name, venue, venue_maps_url, match_date, match_time, match_type, overs, tournament_id, tournament_name, assigned_scorer_id, umpire1_id, umpire1_name, umpire2_id, umpire2_name, show_on_team_home, match_notes } = scheduleForm;

    // 1. Comprehensive Validation (Requirement 3.B)
    if (!tournament_name || !tournament_name.trim()) {
      setScheduleStep(1);
      setScheduleFormError('Please select or specify a tournament championship.');
      await showWarning(
        'Complete Required Fields',
        'Please select a tournament, both teams, venue, date, and time before continuing.'
      );
      return;
    }
    if (!team_a_id || !team_b_id) {
      setScheduleStep(2);
      setScheduleFormError('Please select both Home Team and Away Team.');
      await showWarning(
        'Complete Required Fields',
        'Please select both Home and Away clubs for this match fixture.'
      );
      return;
    }
    if (team_a_id === team_b_id) {
      setScheduleStep(2);
      setScheduleFormError('Home Team and Away Team cannot be the same club.');
      await showWarning(
        'Invalid Teams',
        'Home Team and Away Team cannot be the same club. Please choose two distinct teams.'
      );
      return;
    }
    if (!venue || !venue.trim()) {
      setScheduleStep(2);
      setScheduleFormError('Please select or specify the stadium or venue.');
      await showWarning(
        'Complete Required Fields',
        'Please select a stadium or venue for this fixture.'
      );
      return;
    }
    const dtValidation = validateScheduleDateTime(match_date, match_time);
    if (!dtValidation.isValid) {
      setScheduleStep(3);
      setScheduleFormError(dtValidation.error || 'Invalid match schedule date or time.');
      await showWarning('Invalid Date / Time', dtValidation.error || 'Matches must be scheduled for future dates and times.');
      return;
    }

    if (scheduleForm.timing_mode === 'MANUAL') {
      if (!manualTimingsVal.isValid) {
        setScheduleStep(3);
        const err = manualTimingsVal.tossError || manualTimingsVal.firstBallError || manualTimingsVal.reportingError || 'Please correct timing errors.';
        setScheduleFormError(err);
        await showWarning('Invalid Match Timings', err);
        return;
      }
    }

    const cleanDate = dtValidation.cleanDate;
    const cleanTime = dtValidation.parsedTime?.formatted12 || match_time.trim();
    const normalizeDate = (dStr: string) => (dStr ? dStr.split('T')[0].trim() : '');
    const teamAName = availableTeams.find(t => t.id === team_a_id)?.name || team_a_id;
    const teamBName = availableTeams.find(t => t.id === team_b_id)?.name || team_b_id;
    const effectiveTourName = (tournament_name || customTournamentInput || 'Virudhunagar Premier League 2026').trim();

    // 2. Duplicate Fixture Check (Requirement 3.C)
    const duplicateMatch = matchesList.find(m => {
      if (editingMatch && (m.id === editingMatch.id || m._id === editingMatch._id)) return false;
      const statusUpper = (m.status || '').toUpperCase();
      if (statusUpper === 'CANCELLED') return false;
      const sameTeams = (m.team_a_id === team_a_id && m.team_b_id === team_b_id) ||
        (m.team_a_id === team_b_id && m.team_b_id === team_a_id);
      const mDate = normalizeDate(m.match_date || m.date);
      return sameTeams && mDate === cleanDate;
    });

    if (duplicateMatch) {
      const proceedDuplicate = await showConfirm(
        'Duplicate Fixture Detected ⚠️',
        `A match between ${teamAName} and ${teamBName} is already scheduled on ${cleanDate} at ${duplicateMatch.venue || 'District Grounds'}.\n\nDo you want to proceed with scheduling another fixture for these clubs on the same day?`,
        'Proceed Anyway',
        'Return to Edit',
        'warning'
      );
      if (!proceedDuplicate) {
        return;
      }
    }

    // 3. Scheduling Conflict Checks (Requirement 3.D)
    // A) Venue conflict: Strictly disallow scheduling another match at the same ground, date, and time
    const venueConflict = step3VenueConflict || matchesList.find(m => {
      if (editingMatch && (m.id === editingMatch.id || m._id === editingMatch._id)) return false;
      const statusUpper = (m.status || '').toUpperCase();
      if (statusUpper === 'CANCELLED' || statusUpper === 'POSTPONED' || statusUpper === 'ABANDONED') return false;
      const mParsedDate = parseScheduleDate(m.match_date || m.date);
      const mDate = mParsedDate ? mParsedDate.cleanDate : normalizeDate(m.match_date || m.date);
      const mVenue = (m.venue || m.venue_name || '').toLowerCase().trim();
      const targetVenue = (venue || '').toLowerCase().trim();
      const mTimeRaw = String(m.match_time || m.time || '').trim();
      const mParsedTime = parseTimeString(mTimeRaw);
      const targetParsedTime = dtValidation.parsedTime || parseTimeString(match_time);
      const sameTime = (mParsedTime && targetParsedTime)
        ? mParsedTime.totalMinutes === targetParsedTime.totalMinutes
        : mTimeRaw.toLowerCase() === match_time.trim().toLowerCase();
      return mDate === cleanDate && mVenue === targetVenue && sameTime;
    });

    if (venueConflict) {
      const conflictTeamA = venueConflict.team_a_name || venueConflict.teamAName || 'Team A';
      const conflictTeamB = venueConflict.team_b_name || venueConflict.teamBName || 'Team B';
      const conflictErr = `Cannot create match: "${venue}" is already scheduled on ${cleanDate} at ${cleanTime} for ${conflictTeamA} vs ${conflictTeamB}. Please choose a different date, time, or ground.`;
      setScheduleStep(3);
      setScheduleFormError(conflictErr);
      await showError('Ground / Stadium Already Booked', conflictErr);
      return;
    }

    // B) Team conflict: One of the teams already booked for another match on this day
    const teamConflict = matchesList.find(m => {
      if (editingMatch && (m.id === editingMatch.id || m._id === editingMatch._id)) return false;
      const statusUpper = (m.status || '').toUpperCase();
      if (statusUpper === 'CANCELLED') return false;
      const mDate = normalizeDate(m.match_date || m.date);
      return mDate === cleanDate && (
        m.team_a_id === team_a_id || m.team_b_id === team_a_id ||
        m.team_a_id === team_b_id || m.team_b_id === team_b_id
      );
    });

    if (teamConflict) {
      const conflictClub = (teamConflict.team_a_id === team_a_id || teamConflict.team_b_id === team_a_id) ? teamAName : teamBName;
      const proceedTeam = await showConfirm(
        'Scheduling Conflict — Team Already Booked ⚠️',
        `${conflictClub} is already scheduled to play a fixture on ${cleanDate} (${teamConflict.team_a_name || 'Team A'} vs ${teamConflict.team_b_name || 'Team B'}).\n\nDo you want to proceed with scheduling a double-header?`,
        'Proceed Anyway',
        'Change Date',
        'warning'
      );
      if (!proceedTeam) {
        return;
      }
    }

    // 4. Clean Pre-submission SweetAlert2 Confirmation Dialog (Requirement 3.A)
    const confirmResult = await swal.fire({
      title: editingMatch ? 'Confirm Match Reschedule' : 'Schedule Match Confirmation',
      html: `
        <div style="text-align: left; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 16px; margin-top: 12px; font-size: 13.5px; line-height: 1.6; color: #1e293b;">
          <div style="font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 8px;">
            🏏 ${teamAName} <span style="color: #64748b; font-weight: 500;">vs</span> ${teamBName}
          </div>
          <div style="display: flex; gap: 6px; margin-bottom: 4px;">
            <span style="color: #64748b; min-width: 95px; font-weight: 600;">🏆 Tournament:</span>
            <span style="font-weight: 700; color: #0f172a;">${effectiveTourName}</span>
          </div>
          <div style="display: flex; gap: 6px; margin-bottom: 4px;">
            <span style="color: #64748b; min-width: 95px; font-weight: 600;">📅 Date & Time:</span>
            <span style="font-weight: 700; color: #0f172a;">${cleanDate} • ${match_time.trim()}</span>
          </div>
          <div style="display: flex; gap: 6px; margin-bottom: 4px;">
            <span style="color: #64748b; min-width: 95px; font-weight: 600;">📍 Stadium:</span>
            <span style="font-weight: 700; color: #0f172a;">${venue || 'District Grounds'}</span>
          </div>
          <div style="display: flex; gap: 6px;">
            <span style="color: #64748b; min-width: 95px; font-weight: 600;">⚡ Format:</span>
            <span style="font-weight: 700; color: #0f172a;">${match_type || 'T20'} (${Number(overs)} Overs/side)</span>
          </div>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: editingMatch ? 'Confirm & Reschedule' : 'Confirm & Schedule',
      cancelButtonText: 'Review Details',
      confirmButtonColor: '#10b981',
      cancelButtonColor: '#64748b'
    });

    if (!confirmResult.isConfirmed) {
      return;
    }

    // 5. Submit to Backend API
    setIsSubmittingSchedule(true);
    try {
      const officialTimings = calculateOfficialMatchTimings(cleanTime);
      const isManualTiming = scheduleForm.timing_mode === 'MANUAL';
      const effectiveTossWindow = (isManualTiming && scheduleForm.toss_time_window?.trim())
        ? scheduleForm.toss_time_window.trim()
        : officialTimings.tossWindow;
      const effectiveFirstBall = (isManualTiming && scheduleForm.first_ball_time?.trim())
        ? scheduleForm.first_ball_time.trim()
        : officialTimings.firstBallTime;
      const effectiveReporting = (isManualTiming && scheduleForm.scorer_reporting_time?.trim())
        ? scheduleForm.scorer_reporting_time.trim()
        : officialTimings.reportingTime;

      const payload = {
        tournament_id: tournament_id || effectiveTourName.toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0, 24),
        tournament_name: effectiveTourName,
        team_a_id,
        team_b_id,
        team_a_name: team_a_name || teamAName,
        team_b_name: team_b_name || teamBName,
        venue,
        venue_maps_url: venue_maps_url || (venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue + ' Virudhunagar Tamil Nadu')}` : ''),
        match_date: cleanDate,
        match_time: match_time.trim(),
        match_type,
        overs_per_side: Number(overs),
        stage: scheduleForm.stage || 'LEAGUE',
        group_id: scheduleForm.group_id || null,
        group_name: scheduleForm.group_name || null,
        group_key: scheduleForm.group_id || null,
        assigned_scorer_id: scheduleForm.assigned_scorer_id || scheduleForm.assigned_scorer_name || 'SCR-101',
        assigned_scorer_name: scheduleForm.assigned_scorer_name || scheduleForm.assigned_scorer_id || '',
        scorer_name: scheduleForm.assigned_scorer_name || scheduleForm.assigned_scorer_id || '',
        toss_time_window: effectiveTossWindow,
        first_ball_time: effectiveFirstBall,
        scorer_reporting_time: effectiveReporting,
        umpire1_id: umpire1_id || '',
        umpire1_name: umpire1_name || '',
        umpire2_id: umpire2_id || '',
        umpire2_name: umpire2_name || '',
        notify_teams_and_coaches: notifyTeamsOnTimeChange,
        show_on_team_home: show_on_team_home !== false,
        notes: match_notes || ''
      };

      let newlyCreatedMatch: any = null;
      if (editingMatch) {
        await ScorerApi.updateMatch(editingMatch.id, payload);
        const alertMsg = notifyTeamsOnTimeChange
          ? `✓ Match ${editingMatch.id} updated! Automated rescheduling dispatch sent to registered team coaches & managers.`
          : `✓ Match ${editingMatch.id} successfully updated and rescheduled.`;
        showNotification(alertMsg);

        // Requirement 3.E: Successful Scheduling dialog
        await showSuccess(
          'Match Rescheduled Successfully!',
          `The fixture between ${teamAName} and ${teamBName} has been saved successfully and dispatches broadcasted.`
        );
      } else {
        const res = await ScorerApi.scheduleMatch(payload);
        newlyCreatedMatch = res?.match || null;
        const newId = newlyCreatedMatch?.id || newlyCreatedMatch?._id || 'Created';
        showNotification(`✓ New match fixture successfully scheduled (ID: ${newId}) and released to Scorer.`);

        // Requirement 3.E: Successful Scheduling dialog
        await showSuccess(
          'Match Scheduled Successfully!',
          `The fixture between ${teamAName} and ${teamBName} has been saved and sent to the assigned Scorer.`
        );
      }

      initialScheduleFormRef.current = null;
      setScheduleModalOpen(false);
      setScheduleModalMinimized(false);
      setEditingMatch(null);
      setScheduleStep(1);
      await loadMatchesAndLogistics();
    } catch (err: any) {
      // Requirement 3.F: API Error with retry option and preserve form data
      setScheduleFormError(err.message || 'Failed to save match schedule.');
      const shouldRetry = await showConfirm(
        'Scheduling Failed',
        `${err.message || 'Failed to communicate with match scheduling service.'}\n\nWould you like to retry?`,
        'Retry Now',
        'Review Form',
        'error'
      );
      if (shouldRetry) {
        handleSaveSchedule();
      }
    } finally {
      setIsSubmittingSchedule(false);
    }
  };

  const handleOpenResultModal = (targetMatch: any, defaultOutcome: 'WIN' | 'TIE' | 'ABANDONED' | 'NO_RESULT' = 'WIN') => {
    setResultMatchModal(targetMatch);
    setResultOutcome(defaultOutcome);
    setResultWinnerId(targetMatch?.team_a_id || '');
    setResultSummaryInput('');
    setAbandonReasonInput(defaultOutcome === 'ABANDONED' ? 'Heavy rain / wet outfield' : '');
  };

  const handleSaveMatchResult = async () => {
    if (!resultMatchModal) return;
    if (resultOutcome === 'WIN' && !resultWinnerId) {
      await showError('Winner Required', 'Please select the winning team.');
      return;
    }
    if (resultOutcome === 'ABANDONED' && !abandonReasonInput.trim()) {
      await showError('Reason Required', 'Please enter the reason for abandoning this match.');
      return;
    }
    setIsSubmittingMatchResult(true);
    try {
      await ScorerApi.submitAdminMatchResult(resultMatchModal.id, {
        outcome: resultOutcome,
        winner_id: resultOutcome === 'WIN' ? resultWinnerId : undefined,
        result_summary: (resultOutcome === 'WIN' || resultOutcome === 'TIE') ? resultSummaryInput.trim() : undefined,
        reason: (resultOutcome === 'ABANDONED' || resultOutcome === 'NO_RESULT') ? abandonReasonInput.trim() : undefined
      });
      showNotification(`✓ Match ${resultMatchModal.id} result updated (${resultOutcome}).`);
      setResultMatchModal(null);
      await loadMatchesAndLogistics();
    } catch (err: any) {
      await showError('Result Update Failed', err.message || 'Failed to update match result.');
    } finally {
      setIsSubmittingMatchResult(false);
    }
  };

  const handleConfirmCancelMatch = async () => {
    if (!cancelMatchModal) return;
    setIsCancellingMatch(true);
    try {
      await ScorerApi.cancelMatch(cancelMatchModal.id, cancelReasonInput);
      showNotification(`✓ Match ${cancelMatchModal.id} has been marked as CANCELLED.`);
      await showWarning(
        'Match Fixture Cancelled',
        `Match fixture ${cancelMatchModal.id} has been marked as CANCELLED.`
      );
      setCancelMatchModal(null);
      await loadMatchesAndLogistics();
    } catch (err: any) {
      await showError('Cancellation Error', err.message || 'Failed to cancel match.');
    } finally {
      setIsCancellingMatch(false);
    }
  };

  const eligibleMatchesForPostpone = useMemo(() => {
    return matchesList.filter(m => {
      const s = (m.status || '').toUpperCase();
      return s !== 'COMPLETED' && s !== 'CANCELLED' && s !== 'POSTPONED';
    });
  }, [matchesList]);

  const handleOpenPostponeModal = (targetMatch?: any) => {
    if (targetMatch) {
      setSelectedPostponeMatchId(targetMatch.id);
      setPostponeMatchModal({
        id: targetMatch.id,
        teamA: targetMatch.team_a_name || targetMatch.team_a_id,
        teamB: targetMatch.team_b_name || targetMatch.team_b_id,
        date: targetMatch.match_date,
        time: targetMatch.match_time || '09:30 AM'
      });
      setPostponeReasonInput('Inclement weather / ground condition unplayable');
      setPostponeMatchSelectOpen(false);
      return;
    }

    if (eligibleMatchesForPostpone.length === 0) {
      showWarning('No Active Fixtures', 'There are currently no active or scheduled match fixtures eligible for postponement.');
      return;
    }

    const defaultM = eligibleMatchesForPostpone[0];
    setSelectedPostponeMatchId(defaultM.id);
    setPostponeMatchModal({
      id: defaultM.id,
      teamA: defaultM.team_a_name || defaultM.team_a_id,
      teamB: defaultM.team_b_name || defaultM.team_b_id,
      date: defaultM.match_date,
      time: defaultM.match_time || '09:30 AM'
    });
    setPostponeReasonInput('Inclement weather / ground condition unplayable');
    setPostponeMatchSelectOpen(false);
  };

  const handleConfirmPostponeMatch = async () => {
    const targetMatchId = selectedPostponeMatchId || postponeMatchModal?.id;
    if (!targetMatchId) return;
    if (!postponeReasonInput.trim()) {
      await showError('Postponement Reason Required', 'Please enter a valid reason for postponing the match.');
      return;
    }
    setIsPostponingMatch(true);
    try {
      await ScorerApi.postponeMatch(targetMatchId, postponeReasonInput.trim());
      showNotification(`✓ Match ${targetMatchId} has been officially POSTPONED.`);
      await showSuccess(
        'Match Postponed',
        `Match fixture ${targetMatchId} has been marked as POSTPONED. Teams, scorers, and public portals have been notified.`
      );
      setPostponeMatchModal(null);
      setPostponeMatchSelectOpen(false);
      await loadMatchesAndLogistics();
    } catch (err: any) {
      await showError('Postponement Failed', err.message || 'Failed to postpone match.');
    } finally {
      setIsPostponingMatch(false);
    }
  };

  const handleOpenRescheduleModal = (m: any) => {
    setRescheduleModalMatch({
      id: m.id,
      teamA: m.team_a_name || m.team_a_id,
      teamB: m.team_b_name || m.team_b_id,
      date: m.match_date || getFutureDateKolkata(1),
      time: m.match_time || '09:30 AM',
      venue: m.venue || 'District Stadium'
    });
    setRescheduleDateInput(getFutureDateKolkata(1));
    setRescheduleTimeInput(m.match_time || '09:30 AM');
    setRescheduleReasonInput(m.postponement?.reason ? `Rescheduled after: ${m.postponement.reason}` : 'Rescheduled fixture');
    setRescheduleErrors({});
  };

  const handleConfirmRescheduleMatch = async () => {
    if (!rescheduleModalMatch) return;
    const validation = validateScheduleDateTime(rescheduleDateInput, rescheduleTimeInput);
    if (!validation.isValid) {
      setRescheduleErrors({
        dateError: validation.dateError,
        timeError: validation.timeError
      });
      return;
    }
    setRescheduleErrors({});
    setIsReschedulingMatch(true);
    try {
      await ScorerApi.rescheduleMatch(
        rescheduleModalMatch.id,
        rescheduleDateInput.trim(),
        rescheduleTimeInput.trim(),
        rescheduleReasonInput.trim()
      );
      showNotification(`✓ Match ${rescheduleModalMatch.id} rescheduled to ${rescheduleDateInput}.`);
      await showSuccess(
        'Match Rescheduled',
        `Match fixture ${rescheduleModalMatch.id} is now scheduled for ${rescheduleDateInput} at ${rescheduleTimeInput}.`
      );
      setRescheduleModalMatch(null);
      await loadMatchesAndLogistics();
    } catch (err: any) {
      setRescheduleErrors({ generalError: err.message || 'Failed to reschedule match.' });
      await showError('Rescheduling Failed', err.message || 'Failed to reschedule match.');
    } finally {
      setIsReschedulingMatch(false);
    }
  };

  const handleReviewUmpirePostponement = async (matchId: string, decision: 'APPROVE' | 'REJECT') => {
    const confirmed = await showConfirm(
      `${decision === 'APPROVE' ? 'Approve' : 'Reject'} Postponement Request?`,
      `Are you sure you want to ${decision === 'APPROVE' ? 'approve this postponement request and mark the match as postponed' : 'reject this postponement request'}?`,
      decision === 'APPROVE' ? 'Yes, Approve' : 'Yes, Reject',
      'Cancel',
      decision === 'APPROVE' ? 'info' : 'warning'
    );
    if (!confirmed) return;
    try {
      await ScorerApi.reviewPostponementRequest(
        matchId,
        decision,
        decision === 'APPROVE' ? 'Approved by Admin' : 'Rejected by Admin'
      );
      showNotification(`✓ Postponement request ${decision === 'APPROVE' ? 'APPROVED' : 'REJECTED'}.`);
      await showSuccess('Review Completed', `The postponement request has been ${decision.toLowerCase()}d.`);
      await loadMatchesAndLogistics();
    } catch (err: any) {
      await showError('Review Failed', err.message || 'Failed to review postponement request.');
    }
  };

  const handleConfirmMatchSchedule = async (match: any) => {
    const isA = match.team_a_allocation_status === 'SUBMITTED';
    const isB = match.team_b_allocation_status === 'SUBMITTED';
    const teamAName = match.team_a_name || match.team_a_id || 'Team 1';
    const teamBName = match.team_b_name || match.team_b_id || 'Team 2';

    if (!isA || !isB) {
      const pending: string[] = [];
      if (!isA) pending.push(teamAName);
      if (!isB) pending.push(teamBName);
      showWarning(
        'Squad Allocations Pending',
        `Both teams must submit their 11 Playing XI + substitutes before you can confirm and release this fixture to Scorer.\n\nPending: ${pending.join(', ')}`
      );
      return;
    }

    const confirmed = await showConfirm(
      'Confirm Match Schedule',
      `Are you sure you want to officially confirm the fixture between ${teamAName} and ${teamBName}?\n\nOnce confirmed, this match will immediately become active and visible in the Official Scorer Portal for toss and live scoring.`
    );
    if (!confirmed) return;

    try {
      setIsConfirmingScheduleId(match.id);
      const res = await ScorerApi.confirmMatchSchedule(match.id);
      if (res && (res.success || res.match)) {
        showSuccess('Schedule Confirmed!', `Fixture ${match.id} has been officially confirmed and released to Scorer.`);
        await loadMatchesAndLogistics();
        if (selectedMatchModal?.id === match.id) {
          setSelectedMatchModal((prev: any) => prev ? { ...prev, schedule_confirmation_status: 'CONFIRMED' } : null);
        }
      } else {
        showError('Confirmation Failed', res?.message || 'Could not confirm match schedule.');
      }
    } catch (err: any) {
      showError('Error', err?.message || 'Failed to confirm match schedule.');
    } finally {
      setIsConfirmingScheduleId(null);
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    const confirmed = await showConfirm(
      'Delete Match Fixture?',
      `Are you sure you want to permanently delete match fixture ${matchId}? This action cannot be undone.`,
      'Yes, Delete',
      'Cancel',
      'warning'
    );

    if (!confirmed) return;

    try {
      await ScorerApi.deleteMatch(matchId);
      showNotification(`✓ Match fixture ${matchId} permanently removed.`);
      await showSuccess(
        'Match Fixture Deleted',
        `Match fixture ${matchId} has been permanently removed from the schedule.`
      );
      await loadMatchesAndLogistics();
    } catch (err: any) {
      await showError('Deletion Error', err.message || 'Failed to delete fixture.');
    }
  };

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  };

  // Scorer Actions
  const handleApproveScorer = async (scorerId: string) => {
    const target = scorers.find(s => s.scorerId === scorerId);
    try {
      await ScorerApi.approveRegistration(scorerId, 'SCORER');
      if (target?.email) {
        await ScorerApi.updateScorerStatus(target.email, 'ACTIVE');
      }
    } catch (e) {
      console.warn('Backend approval note:', e);
    }
    setScorers(prev =>
      prev.map(s => (s.scorerId === scorerId ? { ...s, status: 'Approved', approvedBy: adminEmail, approvedAt: new Date().toISOString(), rejectionReason: null } : s))
    );

    // Send acceptance email notification to scorer
    if (target?.email) {
      const subject = encodeURIComponent('CFVD Scorer Registration – Application Approved ✅');
      const body = encodeURIComponent(
        `Dear ${target.scorerName || 'Scorer'},\n\n` +
        `Congratulations! Your scorer registration application (ID: ${scorerId}) has been APPROVED by the Cricket Federation of Virudhunagar District (CFVD).\n\n` +
        `You are now an authorized official scorer for CFVD district matches.\n` +
        `Grade: ${target.grade || 'Official Scorer'}\n` +
        `Taluk: ${target.taluk || 'Virudhunagar'}\n` +
        `Experience: ${target.experienceYears} Year(s)\n\n` +
        `You will be notified before assigned matches (2 hours prior unlock window).\n\n` +
        `CFVD Administration\nsystem-admin`
      );
      try {
        await Linking.openURL(`mailto:${target.email}?subject=${subject}&body=${body}`);
      } catch (_mailErr) {
        console.warn('Mail client unavailable, email logged.');
      }
    }

    showNotification(`✓ Scorer authorized! Acceptance email sent to ${target?.email || 'scorer'}.`);
    // Rich SweetAlert modal matching screenshot
    await showSuccess(
      'Scorer Application Approved',
      `Official scorer ${target?.scorerName || 'Official'} (ID: ${scorerId}) has been successfully approved! Acceptance email notification dispatched.`
    );
  };

  const handleOpenRejectModal = (id: string, type: 'SCORER' | 'TEAM' | 'UMPIRE', name: string) => {
    setRejectionModal({ id, type, name });
    setRejectionReasonInput(type === 'SCORER' ? 'Required scorer certification credentials expired. Renewal required.' : type === 'UMPIRE' ? 'Umpiring certification criteria not fulfilled. Re-submission required.' : 'Documentation criteria not fulfilled');
  };

  const handleConfirmReject = async () => {
    if (!rejectionModal) return;
    const { id, type, name } = rejectionModal;
    const reason = rejectionReasonInput.trim() || 'Criteria not met';

    try {
      await ScorerApi.rejectRegistration(id, type, reason);
    } catch (e) {
      console.warn('Backend reject note:', e);
    }

    if (type === 'SCORER') {
      setScorers(prev =>
        prev.map(s => (s.scorerId === id ? { ...s, status: 'Rejected', rejectionReason: reason, rejectedAt: new Date().toISOString(), rejectedBy: adminEmail } : s))
      );
      showNotification(`Scorer request rejected: ${name}.`);
      await showWarning(
        'Scorer Application Rejected',
        `The scorer application for ${name} has been rejected.\nReason: ${reason}`
      );
    } else if (type === 'UMPIRE') {
      setUmpires(prev =>
        prev.map(u => (u.umpireId === id ? { ...u, status: 'Rejected', rejectionReason: reason, rejectedAt: new Date().toISOString(), rejectedBy: adminEmail } : u))
      );
      showNotification(`Umpire registration request rejected: ${name}.`);
      await showWarning(
        'Umpire Registration Rejected',
        `The umpire application for ${name} has been rejected.\nReason: ${reason}`
      );
    } else {
      setTeams(prev =>
        prev.map(t => (t.teamId === id ? { ...t, status: 'Rejected', rejectionReason: reason, rejectedAt: new Date().toISOString(), rejectedBy: adminEmail } : t))
      );
      showNotification(`Team registration rejected: ${name}.`);
      await showWarning(
        'Team Registration Rejected',
        `The team registration for ${name} has been rejected.\nReason: ${reason}`
      );
    }

    setRejectionModal(null);
  };

  // Delete & Undo Handlers
  const handleOpenDeleteModal = (id: string, type: 'SCORER' | 'TEAM' | 'UMPIRE', name: string, item: any) => {
    setDeleteConfirmModal({ isOpen: true, type, id, name, item });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmModal) return;
    const { id, type, name, item } = deleteConfirmModal;
    setDeleteConfirmModal(null);

    let originalIndex = 0;
    if (type === 'SCORER') {
      originalIndex = scorers.findIndex(s => s.scorerId === id);
      setScorers(prev => prev.filter(s => s.scorerId !== id));
    } else if (type === 'TEAM') {
      originalIndex = teams.findIndex(t => t.teamId === id);
      setTeams(prev => prev.filter(t => t.teamId !== id));
    } else if (type === 'UMPIRE') {
      originalIndex = umpires.findIndex(u => u.umpireId === id);
      setUmpires(prev => prev.filter(u => u.umpireId !== id));
    }

    try {
      await ScorerApi.deleteRegistration(id, type);
    } catch (e) {
      console.warn('Backend delete registration note:', e);
    }

    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
    }

    setUndoToast({
      visible: true,
      type,
      id,
      name,
      item,
      index: originalIndex >= 0 ? originalIndex : 0
    });

    undoTimerRef.current = setTimeout(() => {
      setUndoToast(null);
    }, 9000);

    showNotification(`🗑️ ${type === 'TEAM' ? 'Team' : type === 'SCORER' ? 'Scorer' : 'Umpire'} "${name}" deleted.`);
  };

  const handleUndoDelete = async () => {
    if (!undoToast) return;
    const { id, type, name, item, index } = undoToast;
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
    }
    setUndoToast(null);

    if (type === 'SCORER') {
      setScorers(prev => {
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, item);
        return next;
      });
    } else if (type === 'TEAM') {
      setTeams(prev => {
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, item);
        return next;
      });
    } else if (type === 'UMPIRE') {
      setUmpires(prev => {
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, item);
        return next;
      });
    }

    try {
      await ScorerApi.restoreRegistration(id, type);
    } catch (e) {
      console.warn('Backend restore registration note:', e);
    }

    showNotification(`✓ Restored: "${name}" has been restored successfully!`);
    await showSuccess(
      'Restored Successfully',
      `"${name}" has been restored to active association records.`
    );
  };

  // Umpire Actions
  const handleApproveUmpire = async (umpireId: string) => {
    const target = umpires.find(u => u.umpireId === umpireId);
    try {
      await ScorerApi.approveRegistration(umpireId, 'UMPIRE');
      if (target?.email) {
        await ScorerApi.updateUmpireStatus(target.email, 'ACTIVE');
      }
    } catch (e) {
      console.warn('Backend umpire approval note:', e);
    }
    setUmpires(prev =>
      prev.map(u => (u.umpireId === umpireId ? { ...u, status: 'Approved', approvedBy: adminEmail, approvedAt: new Date().toISOString(), rejectionReason: null } : u))
    );
    showNotification('✓ Umpire accredited & authorized for match officiating in MongoDB.');
    await showSuccess(
      'Umpire Accredited & Approved',
      `Official umpire ${target?.umpireName || 'Official'} (ID: ${umpireId}) has been accredited and approved for match officiating!`
    );
  };

  // Team Actions
  const handleApproveTeam = async (teamId: string) => {
    const target = teams.find(t => t.teamId === teamId);
    try {
      await ScorerApi.approveRegistration(teamId, 'TEAM');
    } catch (e) {
      console.warn('Backend team approval note:', e);
    }
    setTeams(prev =>
      prev.map(t => (t.teamId === teamId ? { ...t, status: 'Approved', approvedBy: adminEmail, approvedAt: new Date().toISOString(), rejectionReason: null } : t))
    );
    showNotification('✓ Team registration approved for district tournaments.');
    await showSuccess(
      'Team Registration Approved',
      `Club / Team ${target?.teamName || teamId} has been successfully authorized for district tournament participation!`
    );
  };

  // News Actions
  const handlePublishNews = async () => {
    if (!newNewsTitle.trim()) {
      Alert.alert('Notice Title Required', 'Please enter an official article or notice title.');
      return;
    }
    const item = {
      id: `NEWS-${Date.now()}`,
      title: newNewsTitle.trim(),
      category: newNewsCategory,
      author: newNewsAuthor.trim() || 'CFVD Secretariat',
      createdAt: new Date().toISOString()
    };
    try {
      await ScorerApi.createNews(item);
    } catch (e) { }
    setNewsList(prev => [item, ...prev]);
    setNewNewsTitle('');
    showNotification('✓ Official announcement published successfully.');
  };

  const handleDeleteNews = async (newsId: string) => {
    try {
      await ScorerApi.deleteNews(newsId);
    } catch (e) { }
    setNewsList(prev => prev.filter(n => n.id !== newsId));
    showNotification('Official notice deleted.');
  };


  // Compute Scorer metrics
  const scorerTotal = scorers.length;
  const scorerApproved = scorers.filter(s => s.status === 'Approved').length;
  const scorerPending = scorers.filter(s => (s.status || 'Pending') === 'Pending').length;
  const scorerRejected = scorers.filter(s => s.status === 'Rejected').length;

  // Compute Team metrics
  const teamTotal = teams.length;
  const teamApproved = teams.filter(t => t.status === 'Approved').length;
  const teamPending = teams.filter(t => (t.status || 'Pending') === 'Pending').length;
  const teamRejected = teams.filter(t => t.status === 'Rejected').length;

  // Compute Umpire metrics
  const umpireTotal = umpires.length;
  const umpireApproved = umpires.filter(u => u.status === 'Approved').length;
  const umpirePending = umpires.filter(u => (u.status || 'Pending') === 'Pending').length;
  const umpireRejected = umpires.filter(u => u.status === 'Rejected').length;

  // Filtered Scorers
  const filteredScorers = useMemo(() => {
    return scorers.filter(s => {
      const matchFilter = scorerFilter === 'all' ? true : (s.status || 'Pending') === scorerFilter;
      const q = scorerSearchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        (s.scorerName || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        (s.grade || '').toLowerCase().includes(q) ||
        (s.taluk || '').toLowerCase().includes(q);
      return matchFilter && matchQuery;
    });
  }, [scorers, scorerFilter, scorerSearchQuery]);

  // Filtered Teams
  const filteredTeams = useMemo(() => {
    return teams.filter(t => {
      const matchFilter = teamFilter === 'all' ? true : (t.status || 'Pending') === teamFilter;
      const q = teamSearchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        (t.teamName || '').toLowerCase().includes(q) ||
        (t.taluk || '').toLowerCase().includes(q) ||
        (t.coach?.name || '').toLowerCase().includes(q);
      return matchFilter && matchQuery;
    });
  }, [teams, teamFilter, teamSearchQuery]);

  // Filtered Umpires
  const filteredUmpires = useMemo(() => {
    return umpires.filter(u => {
      const matchFilter = umpireFilter === 'all' ? true : (u.status || 'Pending') === umpireFilter;
      const q = umpireSearchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        (u.umpireName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.qualification || '').toLowerCase().includes(q) ||
        (u.district || '').toLowerCase().includes(q) ||
        (u.certificationNumber || '').toLowerCase().includes(q);
      return matchFilter && matchQuery;
    });
  }, [umpires, umpireFilter, umpireSearchQuery]);

  // Unique Tournament & Team options for Match Schedule Filters
  const matchTournamentOptions = useMemo(() => {
    const names = new Set<string>();
    matchesList.forEach(m => {
      if (m.tournament_name && String(m.tournament_name).trim()) {
        names.add(String(m.tournament_name).trim());
      }
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [matchesList]);

  const matchTeamOptions = useMemo(() => {
    const names = new Set<string>();
    matchesList.forEach(m => {
      if (m.team_a_name && String(m.team_a_name).trim()) names.add(String(m.team_a_name).trim());
      if (m.team_b_name && String(m.team_b_name).trim()) names.add(String(m.team_b_name).trim());
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [matchesList]);

  // Helper: determine if a SCHEDULED match is on a future date (UPCOMING) vs today/past date (SCHEDULED)
  const isMatchUpcomingByDate = (m: any): boolean => {
    const statusUpper = (m?.status || 'SCHEDULED').toUpperCase();
    if (statusUpper !== 'SCHEDULED') return false;
    const rawDate = String(m?.match_date || '').trim();
    if (!rawDate) return false;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    let matchStr = '';
    const datePart = rawDate.split('T')[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
      matchStr = datePart;
    } else {
      const dmy = datePart.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
      if (dmy) {
        matchStr = `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
      } else {
        const parsed = new Date(rawDate);
        if (!isNaN(parsed.getTime())) {
          matchStr = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
        }
      }
    }
    if (!matchStr) return false;
    return matchStr > todayStr;
  };

  // Filtered Matches (Only Scheduled / Upcoming & Completed — Live excluded)
  const filteredMatches = useMemo(() => {
    return matchesList.filter(m => {
      const statusUpper = (m.status || 'SCHEDULED').toUpperCase();
      if (statusUpper === 'LIVE' || statusUpper === 'INNINGS_BREAK') return false;

      const isUpcomingMatch = isMatchUpcomingByDate(m);
      let matchStatusFilter = statusUpper === 'SCHEDULED' || statusUpper === 'COMPLETED';
      if (matchFilter === 'SCHEDULED') matchStatusFilter = statusUpper === 'SCHEDULED' && !isUpcomingMatch;
      else if (matchFilter === 'UPCOMING') matchStatusFilter = isUpcomingMatch;
      else if (matchFilter === 'COMPLETED') matchStatusFilter = statusUpper === 'COMPLETED';
      else if (matchFilter === 'CANCELLED') matchStatusFilter = statusUpper === 'CANCELLED' || statusUpper === 'ABANDONED';
      else if (matchFilter === 'POSTPONED') matchStatusFilter = statusUpper === 'POSTPONED' || !!m.postponement?.is_postponed;
      else if (matchFilter === 'REQUESTS') matchStatusFilter = m.umpire_postponement_request?.status === 'PENDING';

      if (matchTournamentFilter !== 'ALL') {
        const tName = String(m.tournament_name || '').trim();
        if (tName.toLowerCase() !== matchTournamentFilter.toLowerCase()) return false;
      }

      if (matchTeamFilter !== 'ALL') {
        const tA = String(m.team_a_name || m.team_a_id || '').trim().toLowerCase();
        const tB = String(m.team_b_name || m.team_b_id || '').trim().toLowerCase();
        const target = matchTeamFilter.toLowerCase();
        if (tA !== target && tB !== target) return false;
      }

      const q = matchSearchQuery.toLowerCase().trim().replace(/\s+/g, ' ');
      const teamA = (m.team_a_name || m.team_a_id || '').toLowerCase();
      const teamB = (m.team_b_name || m.team_b_id || '').toLowerCase();
      const searchableText = [
        teamA,
        teamB,
        `${teamA} vs ${teamB}`,
        `${teamB} vs ${teamA}`,
        `${teamA} v ${teamB}`,
        `${teamB} v ${teamA}`,
        (m.venue || '').toLowerCase(),
        (m.tournament_name || '').toLowerCase(),
        (m.id || '').toLowerCase(),
        (m.match_date || '').toLowerCase(),
        (m.assigned_scorer_name || m.scorer_name || '').toLowerCase()
      ].join(' ');
      const tokens = q.split(/\s+/).filter(t => t && t !== 'vs' && t !== 'vs.' && t !== 'v');
      const matchSearch =
        !q ||
        searchableText.includes(q) ||
        (tokens.length > 0 && tokens.every(tok => searchableText.includes(tok)));

      return matchStatusFilter && matchSearch;
    });
  }, [matchesList, matchFilter, matchSearchQuery, matchTournamentFilter, matchTeamFilter]);

  const scheduledMatchesCount = useMemo(() => {
    return matchesList.filter(m => (m.status || '').toUpperCase() === 'SCHEDULED' && !isMatchUpcomingByDate(m)).length;
  }, [matchesList]);

  const upcomingMatchesCount = useMemo(() => {
    return matchesList.filter(m => isMatchUpcomingByDate(m)).length;
  }, [matchesList]);

  const liveMatchesCount = useMemo(() => {
    return matchesList.filter(m => ['LIVE', 'INNINGS_BREAK'].includes((m.status || '').toUpperCase())).length;
  }, [matchesList]);

  const completedMatchesCount = useMemo(() => {
    return matchesList.filter(m => (m.status || '').toUpperCase() === 'COMPLETED').length;
  }, [matchesList]);

  const cancelledMatchesCount = useMemo(() => {
    return matchesList.filter(m => ['CANCELLED', 'ABANDONED'].includes((m.status || '').toUpperCase())).length;
  }, [matchesList]);

  const postponedMatchesCount = useMemo(() => {
    return matchesList.filter(m => (m.status || '').toUpperCase() === 'POSTPONED' || !!m.postponement?.is_postponed).length;
  }, [matchesList]);

  const pendingPostponementRequests = useMemo(() => {
    return matchesList.filter(m => m.umpire_postponement_request?.status === 'PENDING');
  }, [matchesList]);

  const pendingPostponementCount = pendingPostponementRequests.length;

  // Helper for Donut Chart conic-gradient percentages
  const getDonutSegments = (approved: number, pending: number, rejected: number, total: number) => {
    if (total === 0) return { appPct: 33, pendPct: 33, rejPct: 34 };
    const appPct = Math.round((approved / total) * 100);
    const pendPct = Math.round((pending / total) * 100);
    const rejPct = 100 - appPct - pendPct;
    return { appPct, pendPct, rejPct };
  };

  const scorerSegments = getDonutSegments(scorerApproved, scorerPending, scorerRejected, scorerTotal);
  const teamSegments = getDonutSegments(teamApproved, teamPending, teamRejected, teamTotal);
  const umpireSegments = getDonutSegments(umpireApproved, umpirePending, umpireRejected, umpireTotal);

  const totalOverall = scorerTotal + teamTotal + umpireTotal;
  const overallApproved = scorerApproved + teamApproved + umpireApproved;
  const overallPending = scorerPending + teamPending + umpirePending;
  const overallRejected = scorerRejected + teamRejected + umpireRejected;
  const overallSegments = getDonutSegments(overallApproved, overallPending, overallRejected, totalOverall);

  // Real DB Latest Entries for Overview (sorted newest first across Teams, Scorers, Umpires)
  const latestEntries = useMemo(() => {
    const entries: any[] = [];
    teams.forEach((t) => {
      entries.push({
        id: `TEAM-${t.teamId}`,
        name: t.teamName || 'Registered Club',
        category: 'CLUB',
        status: (t.status || 'Pending').toUpperCase(),
        subtitle: `Incharge ${t.coach?.name || 'N/A'} • ${t.taluk || 'Virudhunagar'} • ${t.members?.length ?? 0} Squad Players`,
        phone: t.coach?.phone || '',
        date: t.registrationDate || '',
        tab: 'teams' as AdminTab
      });
    });
    scorers.forEach((s) => {
      entries.push({
        id: `SCORER-${s.scorerId}`,
        name: s.scorerName || 'Scorer',
        category: 'SCORER',
        status: (s.status || 'Pending').toUpperCase(),
        subtitle: `${s.grade || 'District Panel'} • ${s.experienceYears || 0} Yrs Exp${s.taluk ? ` • ${s.taluk}` : ''}`,
        phone: s.phone && s.phone !== '—' ? s.phone : '',
        date: s.registrationDate || '',
        tab: 'scorers' as AdminTab
      });
    });
    umpires.forEach((u) => {
      entries.push({
        id: `UMPIRE-${u.umpireId}`,
        name: u.umpireName || 'Umpire',
        category: 'UMPIRE',
        status: (u.status || 'Pending').toUpperCase(),
        subtitle: `${u.qualification || 'District Panel'} • ${u.district || 'Virudhunagar'}${u.certificationNumber && u.certificationNumber !== '—' ? ` • Cert ${u.certificationNumber}` : ''}`,
        phone: u.phone && u.phone !== '—' ? u.phone : '',
        date: u.registrationDate || '',
        tab: 'umpires' as AdminTab
      });
    });
    return entries
      .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
      .slice(0, 5);
  }, [teams, scorers, umpires]);

  // Real DB District Registry Breakdown Chart (Teams, Players, Scorers, Umpires, Completed Matches)
  const registryChart = useMemo(() => {
    const items = [
      { key: 'teams', label: 'Teams', count: teams.length, color: '#2563eb' },
      { key: 'players', label: 'Players', count: totalPlayersCount, color: '#10b981' },
      { key: 'scorers', label: 'Scorers', count: scorers.length, color: '#7c3aed' },
      { key: 'umpires', label: 'Umpires', count: umpires.length, color: '#0284c7' },
      { key: 'completed', label: 'Completed Matches', count: completedMatchesCount, color: '#f59e0b' }
    ];
    const total = items.reduce((sum, it) => sum + it.count, 0);
    let cursor = 0;
    const stops: string[] = [];
    const enriched = items.map((it) => {
      const pct = total > 0 ? Math.round((it.count / total) * 100) : 20;
      const start = cursor;
      const end = Math.min(100, start + (total > 0 ? (it.count / total) * 100 : 20));
      stops.push(`${it.color} ${start.toFixed(1)}% ${end.toFixed(1)}%`);
      cursor = end;
      return { ...it, pct };
    });
    const conicGradient = total > 0
      ? `conic-gradient(${stops.join(', ')})`
      : 'conic-gradient(#e2e8f0 0% 100%)';
    return { items: enriched, total, conicGradient };
  }, [teams.length, totalPlayersCount, scorers.length, umpires.length, completedMatchesCount]);

  const renderSidebarContent = (isMobileDrawer: boolean = false) => {
    const isCollapsed = !isMobileDrawer && sidebarCollapsed;
    return (
      <View style={[styles.sidebarInner, isCollapsed && styles.sidebarInnerCollapsed]}>
        <ScrollView
          style={styles.sidebarNavScroll}
          contentContainerStyle={[
            styles.sidebarNavScrollContent,
            isCollapsed && styles.sidebarNavScrollContentCollapsed
          ]}
          showsVerticalScrollIndicator={true}
          nestedScrollEnabled={true}
        >
          {/* Profile Card */}
          <View style={[styles.sidebarProfileCard, isCollapsed && styles.sidebarProfileCardCollapsed]}>
            <View style={[styles.sidebarAvatar, isSuperAdmin && { backgroundColor: '#F59E0B' }]}>
              <Text style={[styles.sidebarAvatarText, isSuperAdmin && { color: '#020612' }]}>
                {isSuperAdmin ? 'SA' : 'AD'}
              </Text>
            </View>
            {!isCollapsed && (
              <View style={styles.sidebarProfileInfo}>
                <Text style={styles.sidebarProfileName} numberOfLines={1}>
                  {isSuperAdmin ? 'CFVD Super Admin' : 'CFVD Admin'}
                </Text>
                <Text style={styles.sidebarProfileRole} numberOfLines={1}>
                  {isSuperAdmin ? 'SUPER ADMIN • APEX' : 'ADMIN • EXECUTIVE'}
                </Text>
                <View style={styles.sidebarOfficialBadge}>
                  <Text style={styles.sidebarOfficialBadgeText}>
                    {isSuperAdmin ? 'SUPER ADMIN' : 'CFVD OFFICIAL'}
                  </Text>
                </View>
              </View>
            )}
          </View>

          {/* Navigation Section */}
          {!isCollapsed && <Text style={styles.sidebarNavHeader}>NAVIGATION</Text>}

          {/* Overview */}
          <TouchableOpacity
            style={[
              styles.sidebarNavItem,
              activeTab === 'overview' && styles.sidebarNavItemOverviewActive,
              isCollapsed && styles.sidebarNavItemCollapsed
            ]}
            onPress={() => {
              setActiveTab('overview');
              if (isMobileDrawer) setMobileSidebarOpen(false);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="grid-outline" size={18} color={activeTab === 'overview' ? '#ffffff' : '#475569'} />
            {!isCollapsed && (
              <Text style={[styles.sidebarNavLabel, activeTab === 'overview' && styles.sidebarNavLabelActive]}>
                Overview
              </Text>
            )}
          </TouchableOpacity>

          {/* Users */}
          <TouchableOpacity
            style={[
              styles.sidebarNavItem,
              activeTab === 'users' && styles.sidebarNavItemUsersActive,
              isCollapsed && styles.sidebarNavItemCollapsed
            ]}
            onPress={() => {
              setActiveTab('users');
              if (isMobileDrawer) setMobileSidebarOpen(false);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="person-outline" size={18} color={activeTab === 'users' ? '#ffffff' : '#475569'} />
            {!isCollapsed && (
              <Text style={[styles.sidebarNavLabel, activeTab === 'users' && styles.sidebarNavLabelActive]}>
                Player Registration
              </Text>
            )}
          </TouchableOpacity>

          {/* Admins (Super Admin Only) */}
          {isSuperAdmin && (
            <TouchableOpacity
              style={[
                styles.sidebarNavItem,
                activeTab === 'admins' && styles.sidebarNavItemUsersActive,
                isCollapsed && styles.sidebarNavItemCollapsed
              ]}
              onPress={() => {
                setActiveTab('admins');
                if (isMobileDrawer) setMobileSidebarOpen(false);
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="shield-checkmark-outline" size={18} color={activeTab === 'admins' ? '#ffffff' : '#475569'} />
              {!isCollapsed && (
                <Text style={[styles.sidebarNavLabel, activeTab === 'admins' && styles.sidebarNavLabelActive]}>
                  Admins
                </Text>
              )}
            </TouchableOpacity>
          )}

          {/* Team Registrations */}
          <TouchableOpacity
            style={[
              styles.sidebarNavItem,
              activeTab === 'teams' && styles.sidebarNavItemTeamsActive,
              isCollapsed && styles.sidebarNavItemCollapsed
            ]}
            onPress={() => {
              setActiveTab('teams');
              if (isMobileDrawer) setMobileSidebarOpen(false);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="people-outline" size={18} color={activeTab === 'teams' ? '#ffffff' : '#475569'} />
            {!isCollapsed && (
              <Text style={[styles.sidebarNavLabel, activeTab === 'teams' && styles.sidebarNavLabelActive]}>
                Team Registrations
              </Text>
            )}
            {!isCollapsed && teamPending > 0 && (
              <View style={styles.sidebarBadgeBlue}>
                <Text style={styles.sidebarBadgeText}>{teamPending}</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Transfer Players Between Teams */}
          <TouchableOpacity
            style={[
              styles.sidebarNavItem,
              activeTab === 'assign' && styles.sidebarNavItemTeamsActive,
              isCollapsed && styles.sidebarNavItemCollapsed
            ]}
            onPress={() => {
              setActiveTab('assign');
              if (isMobileDrawer) setMobileSidebarOpen(false);
            }}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="account-switch" size={18} color={activeTab === 'assign' ? '#ffffff' : '#475569'} />
            {!isCollapsed && (
              <Text style={[styles.sidebarNavLabel, activeTab === 'assign' && styles.sidebarNavLabelActive]}>
                Transfer
              </Text>
            )}
          </TouchableOpacity>

          {/* Scorer Management */}
          <TouchableOpacity
            style={[
              styles.sidebarNavItem,
              activeTab === 'scorers' && styles.sidebarNavItemScorersActive,
              isCollapsed && styles.sidebarNavItemCollapsed
            ]}
            onPress={() => {
              setActiveTab('scorers');
              if (isMobileDrawer) setMobileSidebarOpen(false);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="clipboard-outline" size={18} color={activeTab === 'scorers' ? '#ffffff' : '#475569'} />
            {!isCollapsed && (
              <Text style={[styles.sidebarNavLabel, activeTab === 'scorers' && styles.sidebarNavLabelActive]}>
                Scorer Management
              </Text>
            )}
            {!isCollapsed && scorerPending > 0 && (
              <View style={styles.sidebarBadgeOrange}>
                <Text style={styles.sidebarBadgeText}>{scorerPending}</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Umpires */}
          <TouchableOpacity
            style={[
              styles.sidebarNavItem,
              activeTab === 'umpires' && styles.sidebarNavItemUmpiresActive,
              isCollapsed && styles.sidebarNavItemCollapsed
            ]}
            onPress={() => {
              setActiveTab('umpires');
              if (isMobileDrawer) setMobileSidebarOpen(false);
            }}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="scale-balance" size={18} color={activeTab === 'umpires' ? '#ffffff' : '#475569'} />
            {!isCollapsed && (
              <Text style={[styles.sidebarNavLabel, activeTab === 'umpires' && styles.sidebarNavLabelActive]}>
                Umpires
              </Text>
            )}
            {!isCollapsed && umpirePending > 0 && (
              <View style={styles.sidebarBadgePurple}>
                <Text style={styles.sidebarBadgeText}>{umpirePending}</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Tournaments Management */}
          <TouchableOpacity
            style={[
              styles.sidebarNavItem,
              activeTab === 'tournaments' && styles.sidebarNavItemTournamentsActive,
              isCollapsed && styles.sidebarNavItemCollapsed
            ]}
            onPress={() => {
              setActiveTab('tournaments');
              if (isMobileDrawer) setMobileSidebarOpen(false);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="trophy-outline" size={18} color={activeTab === 'tournaments' ? '#ffffff' : '#475569'} />
            {!isCollapsed && (
              <Text style={[styles.sidebarNavLabel, activeTab === 'tournaments' && styles.sidebarNavLabelActive]}>
                Tournaments
              </Text>
            )}
            {!isCollapsed && pendingTournamentsCount > 0 && (
              <View style={styles.sidebarBadgeAmber}>
                <Text style={styles.sidebarBadgeText}>{pendingTournamentsCount}</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Match Schedules */}
          <TouchableOpacity
            style={[
              styles.sidebarNavItem,
              activeTab === 'schedules' && styles.sidebarNavItemSchedulesActive,
              isCollapsed && styles.sidebarNavItemCollapsed
            ]}
            onPress={() => {
              setActiveTab('schedules');
              if (isMobileDrawer) setMobileSidebarOpen(false);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="flash-outline" size={18} color={activeTab === 'schedules' ? '#ffffff' : '#475569'} />
            {!isCollapsed && (
              <Text style={[styles.sidebarNavLabel, activeTab === 'schedules' && styles.sidebarNavLabelActive]}>
                Match Schedules
              </Text>
            )}
            {!isCollapsed && pendingPostponementCount > 0 ? (
              <View style={[styles.sidebarBadgeOrange, { backgroundColor: '#dc2626', flexDirection: 'row', alignItems: 'center', gap: 3 }]}>
                <Ionicons name="warning" size={10} color="#ffffff" />
                <Text style={styles.sidebarBadgeText}>{pendingPostponementCount}</Text>
              </View>
            ) : (!isCollapsed && scheduledMatchesCount > 0 && (
              <View style={styles.sidebarBadgeGold}>
                <Text style={styles.sidebarBadgeText}>{scheduledMatchesCount}</Text>
              </View>
            ))}
          </TouchableOpacity>

          {/* Activity Reports (Day / Month / Year) */}
          <TouchableOpacity
            style={[
              styles.sidebarNavItem,
              activeTab === 'reports' && styles.sidebarNavItemTournamentsActive,
              isCollapsed && styles.sidebarNavItemCollapsed
            ]}
            onPress={() => {
              setActiveTab('reports');
              if (isMobileDrawer) setMobileSidebarOpen(false);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="document-text-outline" size={18} color={activeTab === 'reports' ? '#ffffff' : '#475569'} />
            {!isCollapsed && (
              <Text style={[styles.sidebarNavLabel, activeTab === 'reports' && styles.sidebarNavLabelActive]}>
                Reports
              </Text>
            )}
          </TouchableOpacity>

          {/* News & Content */}
          <TouchableOpacity
            style={[
              styles.sidebarNavItem,
              activeTab === 'content' && styles.sidebarNavItemContentActive,
              isCollapsed && styles.sidebarNavItemCollapsed
            ]}
            onPress={() => {
              setActiveTab('content');
              if (isMobileDrawer) setMobileSidebarOpen(false);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="newspaper-outline" size={18} color={activeTab === 'content' ? '#ffffff' : '#475569'} />
            {!isCollapsed && (
              <Text style={[styles.sidebarNavLabel, activeTab === 'content' && styles.sidebarNavLabelActive]}>
                News & Content
              </Text>
            )}
            {!isCollapsed && newsList.length > 0 && (
              <View style={styles.sidebarBadgeGray}>
                <Text style={styles.sidebarBadgeText}>{newsList.length}</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Secretariat Inquiries */}
          <TouchableOpacity
            style={[
              styles.sidebarNavItem,
              activeTab === 'inquiries' && styles.sidebarNavItemContentActive,
              isCollapsed && styles.sidebarNavItemCollapsed
            ]}
            onPress={() => {
              setActiveTab('inquiries');
              if (isMobileDrawer) setMobileSidebarOpen(false);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="mail-outline" size={18} color={activeTab === 'inquiries' ? '#ffffff' : '#475569'} />
            {!isCollapsed && (
              <Text style={[styles.sidebarNavLabel, activeTab === 'inquiries' && styles.sidebarNavLabelActive]}>
                Inquiries
              </Text>
            )}
            {!isCollapsed && (inquiriesUnreadCount > 0 || inquiriesTotalCount > 0) && (
              <View style={inquiriesUnreadCount > 0 ? styles.sidebarBadge : styles.sidebarBadgeGray}>
                <Text style={styles.sidebarBadgeText}>
                  {inquiriesUnreadCount > 0 ? inquiriesUnreadCount : inquiriesTotalCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Settings Navigation (Master Settings Database Dynamic Categories) */}
          <TouchableOpacity
            style={[
              styles.sidebarNavItem,
              (activeTab === 'settings' || activeTab === 'master_settings') && styles.sidebarNavItemSettingsActive,
              isCollapsed && styles.sidebarNavItemCollapsed
            ]}
            onPress={() => {
              setActiveTab('master_settings');
              setSettingsCategory('taluk_jurisdiction');
              if (isMobileDrawer) setMobileSidebarOpen(false);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="settings-outline" size={18} color={(activeTab === 'settings' || activeTab === 'master_settings') ? '#ffffff' : '#475569'} />
            {!isCollapsed && (
              <Text style={[styles.sidebarNavLabel, (activeTab === 'settings' || activeTab === 'master_settings') && styles.sidebarNavLabelActive]}>
                Settings
              </Text>
            )}
          </TouchableOpacity>

          {/* Dual-Admin Security Protocol (Commented out - not needed)
          <TouchableOpacity
            style={[
              styles.sidebarNavItem,
              isCollapsed && styles.sidebarNavItemCollapsed,
              { marginTop: 4, backgroundColor: '#fef2f2', borderColor: '#fecaca', borderWidth: 1 }
            ]}
            onPress={() => {
              setSecurityModalTab('promote');
              setSecurityModalVisible(true);
              if (isMobileDrawer) setMobileSidebarOpen(false);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="shield-checkmark" size={18} color="#b91c1c" />
            {!isCollapsed && (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flex: 1 }}>
                <Text style={[styles.sidebarNavLabel, { color: '#b91c1c', fontWeight: '800' }]}>
                  Dual-Admin Security
                </Text>
                <View style={[styles.sidebarBadge, { backgroundColor: '#fee2e2' }]}>
                  <Text style={[styles.sidebarBadgeText, { color: '#b91c1c' }]}>APEX</Text>
                </View>
              </View>
            )}
          </TouchableOpacity>
          */}
        </ScrollView>

        {/* Sidebar Footer (Pinned at bottom) */}
        <View style={[styles.sidebarFooterBox, isCollapsed && styles.sidebarFooterBoxCollapsed]}>
          <TouchableOpacity
            style={[styles.sidebarLogoutBtn, isCollapsed && styles.sidebarLogoutBtnCollapsed]}
            onPress={() => setLogoutModalOpen(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="log-out-outline" size={16} color="#dc2626" />
            {!isCollapsed && <Text style={styles.sidebarLogoutText}>Logout</Text>}
          </TouchableOpacity>

          {!isMobileDrawer && (
            <TouchableOpacity
              style={[styles.sidebarCollapseBtn, { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }]}
              onPress={() => setSidebarCollapsed(!sidebarCollapsed)}
              activeOpacity={0.7}
            >
              <Ionicons name={sidebarCollapsed ? 'chevron-forward' : 'chevron-back'} size={13} color="#64748b" />
              <Text style={styles.sidebarCollapseText}>
                {sidebarCollapsed ? 'Expand' : 'Collapse Sidebar'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  if (!isAdmin) {
    return (
      <View style={{ flex: 1, backgroundColor: '#0B111E', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Ionicons name="lock-closed" size={22} color="#EF4444" />
          <Text style={{ fontSize: 22, fontWeight: '800', color: '#EF4444' }}>Access Restricted</Text>
        </View>
        <Text style={{ fontSize: 14, color: '#94A3B8', textAlign: 'center', marginBottom: 24, maxWidth: 400 }}>
          This administrative management console is strictly restricted to authorized Association Administrators.
        </Text>
        <TouchableOpacity
          onPress={onExit}
          style={{ backgroundColor: '#D4AF37', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 }}
          activeOpacity={0.8}
        >
          <Text style={{ color: '#0F172A', fontWeight: '700', fontSize: 14 }}>Return to Portal</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const renderMobileInteractiveSummaryDiagram = (cfg: {
    title: string;
    accentColor: string;
    accentSoftBg: string;
    unitLabel: string;
    total: number;
    approved: number;
    pending: number;
    rejected: number;
    segments: { appPct: number; pendPct: number; rejPct: number };
    approvedLabel: string;
    activeFilter: FilterStatus;
    onSelectFilter: (next: FilterStatus) => void;
  }) => {
    const {
      title,
      accentColor,
      accentSoftBg,
      unitLabel,
      total,
      approved,
      pending,
      rejected,
      segments,
      approvedLabel,
      activeFilter,
      onSelectFilter
    } = cfg;

    const filterTiles: Array<{
      key: FilterStatus;
      label: string;
      count: number;
      dotColor: string;
      bg: string;
      border: string;
      textColor: string;
    }> = [
      {
        key: 'Approved',
        label: approvedLabel,
        count: approved,
        dotColor: '#10b981',
        bg: '#ecfdf5',
        border: '#10b981',
        textColor: '#065f46'
      },
      {
        key: 'Pending',
        label: 'Pending',
        count: pending,
        dotColor: '#f59e0b',
        bg: '#fffbeb',
        border: '#f59e0b',
        textColor: '#92400e'
      },
      {
        key: 'Rejected',
        label: 'Rejected',
        count: rejected,
        dotColor: '#ef4444',
        bg: '#fef2f2',
        border: '#ef4444',
        textColor: '#991b1b'
      },
      {
        key: 'all',
        label: 'Total / All',
        count: total,
        dotColor: accentColor,
        bg: accentSoftBg,
        border: accentColor,
        textColor: '#0f172a'
      }
    ];

    return (
      <View
        style={{
          backgroundColor: '#ffffff',
          borderRadius: 14,
          padding: 14,
          borderWidth: 1,
          borderColor: '#e2e8f0',
          marginBottom: 14,
          gap: 12
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="pie-chart-outline" size={16} color={accentColor} />
            <Text style={{ fontSize: 14.5, fontWeight: '800', color: '#0f172a' }}>{title}</Text>
          </View>
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748b' }}>Tap status to filter</Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <View
            style={[
              styles.donutOuterRing,
              { width: 104, height: 104, borderRadius: 52 },
              Platform.OS === 'web'
                ? ({
                    background: `conic-gradient(#10b981 0% ${segments.appPct}%, #f59e0b ${segments.appPct}% ${segments.appPct + segments.pendPct}%, #ef4444 ${segments.appPct + segments.pendPct}% 100%)`,
                    backgroundImage: `conic-gradient(#10b981 0% ${segments.appPct}%, #f59e0b ${segments.appPct}% ${segments.appPct + segments.pendPct}%, #ef4444 ${segments.appPct + segments.pendPct}% 100%)`
                  } as any)
                : {
                    borderWidth: 8,
                    borderColor: '#10b981',
                    borderTopColor: '#10b981',
                    borderRightColor: segments.pendPct > 0 ? '#f59e0b' : '#10b981',
                    borderBottomColor: segments.rejPct > 0 ? '#ef4444' : '#10b981',
                    borderLeftColor: '#10b981',
                    backgroundColor: '#ffffff'
                  }
            ]}
          >
            <View style={[styles.donutHole, { backgroundColor: '#ffffff', width: 64, height: 64, borderRadius: 32 }]}>
              <Text style={[styles.donutNumber, { color: '#0f172a', fontSize: 20 }]}>{total}</Text>
              <Text style={[styles.donutUnitLabel, { color: accentColor, fontSize: 7.5 }]}>{unitLabel}</Text>
            </View>
          </View>

          <View style={{ flex: 1, minWidth: 150, gap: 6 }}>
            <View style={[styles.distributionBarTrack, { backgroundColor: '#f1f5f9', height: 8 }]}>
              {segments.appPct > 0 && (
                <View style={[styles.distributionBarSegment, { width: `${segments.appPct}%`, backgroundColor: '#10b981' }]} />
              )}
              {segments.pendPct > 0 && (
                <View style={[styles.distributionBarSegment, { width: `${segments.pendPct}%`, backgroundColor: '#f59e0b' }]} />
              )}
              {segments.rejPct > 0 && (
                <View style={[styles.distributionBarSegment, { width: `${segments.rejPct}%`, backgroundColor: '#ef4444' }]} />
              )}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#047857' }}>{segments.appPct}% {approvedLabel}</Text>
              <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#b45309' }}>{segments.pendPct}% Pending</Text>
              <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#b91c1c' }}>{segments.rejPct}% Rejected</Text>
            </View>
          </View>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {filterTiles.map((tile) => {
            const isSelected = activeFilter === tile.key;
            return (
              <TouchableOpacity
                key={tile.key}
                activeOpacity={0.8}
                onPress={() => onSelectFilter(tile.key)}
                style={{
                  flexGrow: 1,
                  flexShrink: 0,
                  flexBasis: '46%',
                  minWidth: 0,
                  backgroundColor: tile.bg,
                  borderRadius: 10,
                  paddingHorizontal: 10,
                  paddingVertical: 9,
                  borderWidth: isSelected ? 2 : 1,
                  borderColor: isSelected ? tile.border : '#e2e8f0',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tile.dotColor, flexShrink: 0 }} />
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: tile.textColor, flexShrink: 1 }} numberOfLines={1}>
                    {tile.label}
                  </Text>
                </View>
                <Text style={{ fontSize: 15, fontWeight: '900', color: tile.textColor }}>{tile.count}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.rootContainer}>
      {/* ─────────────────────────────────────────────────────────────
          1. DEDICATED ADMIN TOP BAR WITH HAMBURGER
          ───────────────────────────────────────────────────────────── */}
      <View style={[styles.adminMinimalTopBar, !isDesktop && { paddingHorizontal: 12 }, { paddingTop: styles.adminMinimalTopBar.paddingVertical + insetsTop }]}>
        <View style={styles.adminMinimalBrandCol}>
          <TouchableOpacity
            style={styles.hamburgerBtn}
            onPress={(e: any) => {
              if (e && e.preventDefault) e.preventDefault();
              if (e && e.stopPropagation) e.stopPropagation();
              if (isDesktop) {
                setSidebarCollapsed(prev => !prev);
              } else {
                setMobileSidebarOpen(prev => !prev);
              }
            }}
            activeOpacity={0.7}
            accessibilityLabel="Toggle Admin Sidebar Menu"
          >
            <Ionicons name="menu" size={22} color="#fbbf24" />
          </TouchableOpacity>
          <Image source={IMG_LOGO} style={styles.adminMinimalLogo} resizeMode="contain" />
          <View style={{ marginLeft: 10, flex: 1, minWidth: 0 }}>
            <Text
              style={[styles.adminMinimalTitle, !isDesktop && { fontSize: 11.5, lineHeight: 15 }]}
              numberOfLines={isDesktop ? 1 : undefined}
              ellipsizeMode={isDesktop ? 'tail' : undefined}
            >
              CRICKET FEDERATION OF VIRUDHUNAGAR
            </Text>
            <Text
              style={[styles.adminMinimalSub, !isDesktop && { fontSize: 9.5 }]}
              numberOfLines={isDesktop ? 1 : undefined}
              ellipsizeMode={isDesktop ? 'tail' : undefined}
            >
              {isSuperAdmin ? 'Official Super Admin Console' : 'Official Admin Console'}
            </Text>
          </View>
        </View>
        {isDesktop ? (
          <View style={styles.adminMinimalActionRow}>
            {/* Dual-Admin Security (Commented out - not needed)
            <TouchableOpacity
              style={[styles.adminExitBtnPill, { backgroundColor: '#b91c1c', borderColor: '#ef4444', marginRight: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }]}
              onPress={() => {
                setSecurityModalTab('promote');
                setSecurityModalVisible(true);
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="shield-checkmark" size={14} color="#ffffff" />
              <Text style={[styles.adminExitBtnPillText, { color: '#ffffff', fontWeight: '800' }]}>Dual-Admin Security</Text>
            </TouchableOpacity>
            */}
            {isSuperAdmin ? (
              <TouchableOpacity
                style={styles.saBellBtn}
                onPress={() => {
                  setSaNotifModalOpen(true);
                  loadSuperAdminNotifications();
                }}
                activeOpacity={0.8}
                accessibilityLabel="Super Admin Notifications"
              >
                <Ionicons name="notifications-outline" size={19} color="#fbbf24" />
                {saUnreadCount > 0 && (
                  <View style={styles.saBellBadge}>
                    <Text style={styles.saBellBadgeText}>{saUnreadCount > 99 ? '99+' : saUnreadCount}</Text>
                  </View>
                )}
              </TouchableOpacity>
            ) : (
              <View style={[styles.adminUserBadgePill, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                <Ionicons name="person-circle-outline" size={16} color="#fbbf24" />
                <Text style={styles.adminUserBadgePillText}>{adminEmail}</Text>
              </View>
            )}
            <TouchableOpacity style={[styles.adminExitBtnPill, { flexDirection: 'row', alignItems: 'center', gap: 5 }]} onPress={() => setLogoutModalOpen(true)} activeOpacity={0.8}>
              <Ionicons name="log-out-outline" size={15} color="#ffffff" />
              <Text style={styles.adminExitBtnPillText}>Exit</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {isSuperAdmin && (
              <TouchableOpacity
                style={[styles.saBellBtn, { width: 34, height: 34 }]}
                onPress={() => {
                  setSaNotifModalOpen(true);
                  loadSuperAdminNotifications();
                }}
                activeOpacity={0.8}
                accessibilityLabel="Super Admin Notifications"
              >
                <Ionicons name="notifications-outline" size={18} color="#fbbf24" />
                {saUnreadCount > 0 && (
                  <View style={styles.saBellBadge}>
                    <Text style={styles.saBellBadgeText}>{saUnreadCount > 99 ? '99+' : saUnreadCount}</Text>
                  </View>
                )}
              </TouchableOpacity>
            )}
            {/* Dual-Admin Security (Commented out - not needed)
            <TouchableOpacity
              style={[styles.adminExitBtnPill, { backgroundColor: '#b91c1c', borderColor: '#ef4444', paddingHorizontal: 8, paddingVertical: 5, marginLeft: 4, flexDirection: 'row', alignItems: 'center', gap: 4 }]}
              onPress={() => {
                setSecurityModalTab('promote');
                setSecurityModalVisible(true);
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="shield-checkmark" size={13} color="#ffffff" />
              <Text style={[styles.adminExitBtnPillText, { color: '#ffffff', fontWeight: '800', fontSize: 10.5 }]}>Security</Text>
            </TouchableOpacity>
            */}
            <TouchableOpacity
              style={[styles.adminExitBtnPill, { paddingHorizontal: 10, paddingVertical: 5, marginLeft: 6 }]}
              onPress={() => setLogoutModalOpen(true)}
              activeOpacity={0.8}
            >
              <Text style={[styles.adminExitBtnPillText, { fontSize: 11 }]}>Exit</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* ─────────────────────────────────────────────────────────────
          2. DASHBOARD BODY: SIDEBAR + MAIN CONTENT AREA
          ───────────────────────────────────────────────────────────── */}
      <View style={styles.dashboardBodyRow}>
        {/* DESKTOP SIDEBAR */}
        {isDesktop && (
          <View style={[styles.sidebarContainer, sidebarCollapsed && styles.sidebarContainerCollapsed]}>
            {renderSidebarContent(false)}
          </View>
        )}

        {/* MOBILE DRAWER OVERLAY */}
        {!isDesktop && mobileSidebarOpen && (
          <View style={styles.mobileDrawerOverlay}>
            <TouchableOpacity
              style={styles.mobileDrawerBackdrop}
              activeOpacity={1}
              onPress={() => setMobileSidebarOpen(false)}
            />
            <View
              style={styles.mobileDrawerContent}
              {...drawerPanResponder.panHandlers}
              onTouchStart={(e: any) => {
                const t = e?.nativeEvent?.touches?.[0] || e?.changedTouches?.[0];
                if (t) {
                  drawerTouchStartRef.current = { x: t.pageX ?? t.clientX ?? 0, y: t.pageY ?? t.clientY ?? 0 };
                }
              }}
              onTouchEnd={(e: any) => {
                const start = drawerTouchStartRef.current;
                drawerTouchStartRef.current = null;
                if (!start) return;
                const t = e?.nativeEvent?.changedTouches?.[0] || e?.changedTouches?.[0];
                if (!t) return;
                const dx = (t.pageX ?? t.clientX ?? 0) - start.x;
                const dy = (t.pageY ?? t.clientY ?? 0) - start.y;
                if (dx < -45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                  setMobileSidebarOpen(false);
                }
              }}
            >
              <View style={styles.mobileDrawerHeader}>
                <Text style={styles.mobileDrawerTitle}>{isSuperAdmin ? 'Super Admin Menu' : 'Admin Menu'}</Text>
                <TouchableOpacity onPress={() => setMobileSidebarOpen(false)} style={styles.mobileDrawerCloseBtn}>
                  <Ionicons name="close" size={20} color="#475569" />
                </TouchableOpacity>
              </View>
              {renderSidebarContent(true)}
            </View>
          </View>
        )}

        {/* MAIN SCROLL CONTENT AREA */}
        <ScrollView
          style={styles.mainScrollView}
          contentContainerStyle={[styles.scrollContentContainer, !isDesktop && { paddingHorizontal: 10, paddingVertical: 14 }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.contentConstrained}>
            {/* Success Notification Banner */}
            {Boolean(notification) && (
              <View style={styles.notificationBanner}>
                <Text style={styles.notificationText}>{notification}</Text>
              </View>
            )}

            {/* MODERN PAGE HEADER ROW */}
            {!isSuperAdmin && activeTab !== 'admins' && (
              <View style={styles.pageHeaderRow}>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      {activeTab === 'overview' && <Ionicons name="grid-outline" size={22} color="#0f172a" />}
                      {activeTab === 'users' && <Ionicons name="person-outline" size={22} color="#0f172a" />}
                      {activeTab === 'teams' && <Ionicons name="people-outline" size={22} color="#0f172a" />}
                      {activeTab === 'assign' && <MaterialCommunityIcons name="account-switch" size={22} color="#0f172a" />}
                      {activeTab === 'scorers' && <Ionicons name="clipboard-outline" size={22} color="#0f172a" />}
                      {activeTab === 'umpires' && <MaterialCommunityIcons name="scale-balance" size={22} color="#0f172a" />}
                      {activeTab === 'schedules' && <Ionicons name="flash-outline" size={22} color="#0f172a" />}
                      {activeTab === 'tournaments' && <Ionicons name="trophy-outline" size={22} color="#0f172a" />}
                      {activeTab === 'content' && <Ionicons name="newspaper-outline" size={22} color="#0f172a" />}
                      {activeTab === 'inquiries' && <Ionicons name="mail-outline" size={22} color="#0f172a" />}
                      {activeTab === 'settings' && <Ionicons name="settings-outline" size={22} color="#0f172a" />}
                      <Text style={[styles.pageHeaderTitle, !isDesktop && { fontSize: 17 }]}>
                        {activeTab === 'overview' && 'Command Center Overview'}
                        {activeTab === 'users' && 'Player Registration'}
                        {activeTab === 'teams' && 'Team Registrations'}
                        {activeTab === 'assign' && 'Transfer Players'}
                        {activeTab === 'scorers' && 'Scorer Management'}
                        {activeTab === 'umpires' && 'Umpires Management'}
                        {activeTab === 'schedules' && 'Match Schedules'}
                        {activeTab === 'tournaments' && 'Tournament Management'}
                        {activeTab === 'content' && 'News & Content'}
                        {activeTab === 'inquiries' && 'Secretariat Inquiries'}
                        {activeTab === 'settings' && 'Settings & Dynamic Categories'}
                      </Text>
                    </View>
                    {activeTab === 'overview' && (
                      <View style={[styles.pageThemeBadge, { backgroundColor: '#0f172a', borderColor: '#d4af37', flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                        <Ionicons name="business-outline" size={12} color="#fbbf24" />
                        <Text style={[styles.pageThemeBadgeText, { color: '#fbbf24' }]}>MISSION CONTROL</Text>
                      </View>
                    )}
                    {activeTab === 'users' && (
                      <View style={[styles.pageThemeBadge, { backgroundColor: '#eff6ff', borderColor: '#1e3a8a', flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                        <Ionicons name="person" size={12} color="#1e3a8a" />
                        <Text style={[styles.pageThemeBadgeText, { color: '#1e3a8a' }]}>FEDERATION PLAYERS</Text>
                      </View>
                    )}
                    {activeTab === 'teams' && (
                      <View style={[styles.pageThemeBadge, { backgroundColor: '#ecfdf5', borderColor: '#10b981', flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                        <MaterialCommunityIcons name="cricket" size={12} color="#047857" />
                        <Text style={[styles.pageThemeBadgeText, { color: '#047857' }]}>ATHLETIC EMERALD</Text>
                      </View>
                    )}
                    {activeTab === 'scorers' && (
                      <View style={[styles.pageThemeBadge, { backgroundColor: '#eef2ff', borderColor: '#6366f1', flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                        <Ionicons name="clipboard" size={12} color="#4338ca" />
                        <Text style={[styles.pageThemeBadgeText, { color: '#4338ca' }]}>ROYAL VIOLET</Text>
                      </View>
                    )}
                    {activeTab === 'umpires' && (
                      <View style={[styles.pageThemeBadge, { backgroundColor: '#f0f9ff', borderColor: '#0ea5e9', flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                        <MaterialCommunityIcons name="scale-balance" size={12} color="#0369a1" />
                        <Text style={[styles.pageThemeBadgeText, { color: '#0369a1' }]}>OCEAN SAPPHIRE</Text>
                      </View>
                    )}
                    {activeTab === 'schedules' && (
                      <View style={[styles.pageThemeBadge, { backgroundColor: '#fff7ed', borderColor: '#f97316', flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                        <Ionicons name="flash" size={12} color="#c2410c" />
                        <Text style={[styles.pageThemeBadgeText, { color: '#c2410c' }]}>SUNSET FLAME</Text>
                      </View>
                    )}
                    {activeTab === 'content' && (
                      <View style={[styles.pageThemeBadge, { backgroundColor: '#fff1f2', borderColor: '#f43f5e', flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                        <Ionicons name="newspaper" size={12} color="#be123c" />
                        <Text style={[styles.pageThemeBadgeText, { color: '#be123c' }]}>ROSE CORAL</Text>
                      </View>
                    )}
                    {activeTab === 'settings' && (
                      <View style={[styles.pageThemeBadge, { backgroundColor: '#eff6ff', borderColor: '#3b82f6', flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                        <Ionicons name="settings" size={12} color="#1d4ed8" />
                        <Text style={[styles.pageThemeBadgeText, { color: '#1d4ed8' }]}>DYNAMIC MASTER REGISTRY</Text>
                      </View>
                    )}
                  </View>
                </View>
                <View style={styles.dynamicSyncHeaderGroup}>
                  <View style={styles.liveSyncBadgeContainer}>
                    <View style={[styles.pulsingLiveDot, isLiveReloading && styles.pulsingLiveDotActive]} />
                    <Text style={styles.liveSyncBadgeText}>
                      {isLiveReloading ? 'SYNCING REGISTRY...' : 'LIVE CLOUD SYNC'}
                    </Text>
                  </View>

                  {/* Round Circular Reload Button with Spinning Animation */}
                  <TouchableOpacity
                    style={[styles.roundReloadBtn, isLiveReloading && styles.roundReloadBtnSpinning]}
                    onPress={handleLiveReload}
                    activeOpacity={0.7}
                    accessibilityLabel="Dynamic Live Reload"
                  >
                    <Animated.View style={{ transform: [{ rotate: spinInterpolate }] }}>
                      <Ionicons name="sync" size={18} color="#0a1936" />
                    </Animated.View>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* ─────────────────────────────────────────────────────────────
              4. TAB CONTENT: SCORER MANAGEMENT (Exact Match to Screenshot)
              ───────────────────────────────────────────────────────────── */}
            {activeTab === 'scorers' && (
              <View>
                {/* MOBILE: SINGLE INTERACTIVE SUMMARY DIAGRAM (TAPPING FILTERS LIST BELOW) */}
                {!isDesktop ? (
                  renderMobileInteractiveSummaryDiagram({
                    title: 'Scorer Status Distribution',
                    accentColor: '#4338ca',
                    accentSoftBg: '#eef2ff',
                    unitLabel: 'SCORERS',
                    total: scorerTotal,
                    approved: scorerApproved,
                    pending: scorerPending,
                    rejected: scorerRejected,
                    segments: scorerSegments,
                    approvedLabel: 'Authorized',
                    activeFilter: scorerFilter,
                    onSelectFilter: (next) => setScorerFilter(next)
                  })
                ) : (
                /* TOP TWO SIDE-BY-SIDE HIGHLIGHT CARDS (DESKTOP) */
                <View style={[styles.highlightCardsRow, { flexDirection: 'row' }]}>
                  {/* Left Card: Scorer Management Stats (Royal Violet & Indigo Themed Modern White Card) */}
                  <View style={styles.scorerStatCard}>
                    <View style={styles.statCardHeader}>
                      <View style={styles.scorerIconBox}>
                        <Ionicons name="clipboard" size={16} color="#4338ca" />
                      </View>
                      <View>
                        <Text style={styles.scorerCardTitle}>Scorer Management</Text>
                        <Text style={styles.scorerBadgeTag}>DIGITAL ARBITER REGISTRY</Text>
                      </View>
                    </View>
                    <Text style={styles.scorerCardSubtitle}>
                      Official accredited match scorers authorized for live digital scorecards across Virudhunagar District.
                    </Text>

                    {/* 4 Colored Pill Rows */}
                    <View style={styles.pillRowsContainer}>
                      {/* Authorized Scorers */}
                      <View style={[styles.statRowPill, styles.scorerPillApproved]}>
                        <View style={styles.pillLeftGroup}>
                          <View style={[styles.glowingDot, { backgroundColor: '#10b981' }]} />
                          <Text style={[styles.pillLabel, { color: '#065f46' }]}>Authorized Scorers</Text>
                        </View>
                        <Text style={[styles.pillCount, { color: '#047857' }]}>{scorerApproved}</Text>
                      </View>

                      {/* Pending Approval */}
                      <View style={[styles.statRowPill, styles.scorerPillPending]}>
                        <View style={styles.pillLeftGroup}>
                          <View style={[styles.glowingDot, { backgroundColor: '#f59e0b' }]} />
                          <Text style={[styles.pillLabel, { color: '#92400e' }]}>Pending Approval</Text>
                        </View>
                        <Text style={[styles.pillCount, { color: '#b45309' }]}>{scorerPending}</Text>
                      </View>

                      {/* Rejected */}
                      <View style={[styles.statRowPill, styles.scorerPillRejected]}>
                        <View style={styles.pillLeftGroup}>
                          <View style={[styles.glowingDot, { backgroundColor: '#ef4444' }]} />
                          <Text style={[styles.pillLabel, { color: '#991b1b' }]}>Rejected</Text>
                        </View>
                        <Text style={[styles.pillCount, { color: '#dc2626' }]}>{scorerRejected}</Text>
                      </View>

                      {/* Total Scorers */}
                      <View style={[styles.statRowPill, styles.scorerPillTotal]}>
                        <View style={styles.pillLeftGroup}>
                          <View style={[styles.glowingDot, { backgroundColor: '#6366f1' }]} />
                          <Text style={[styles.pillLabel, { color: '#3730a3' }]}>Total Registered</Text>
                        </View>
                        <Text style={[styles.pillCount, { color: '#4338ca' }]}>{scorerTotal}</Text>
                      </View>
                    </View>
                  </View>

                  {/* Right Card: Status Distribution with Donut Chart */}
                  <View style={[styles.scorerStatCard, styles.donutCardAlign, !isDesktop && { width: '100%', minWidth: 0, height: 'auto', minHeight: 0, padding: 14 }]}>
                    <View style={styles.donutHeader}>
                      <Ionicons name="pie-chart-outline" size={16} color="#4338ca" style={{ marginRight: 6 }} />
                      <Text style={styles.scorerCardTitle}>Status Distribution</Text>
                    </View>

                    {/* Donut Chart with CSS Conic Gradient on Web / Multi-border Ring on Native */}
                    <View style={styles.donutWrapper}>
                      <View
                        style={[
                          styles.donutOuterRing,
                          !isDesktop && { width: 140, height: 140, borderRadius: 70 },
                          Platform.OS === 'web'
                            ? ({
                              background: `conic-gradient(#10b981 0% ${scorerSegments.appPct}%, #f59e0b ${scorerSegments.appPct}% ${scorerSegments.appPct + scorerSegments.pendPct}%, #ef4444 ${scorerSegments.appPct + scorerSegments.pendPct}% 100%)`,
                              backgroundImage: `conic-gradient(#10b981 0% ${scorerSegments.appPct}%, #f59e0b ${scorerSegments.appPct}% ${scorerSegments.appPct + scorerSegments.pendPct}%, #ef4444 ${scorerSegments.appPct + scorerSegments.pendPct}% 100%)`
                            } as any)
                            : {
                              borderWidth: 10,
                              borderColor: '#10b981',
                              borderTopColor: '#10b981',
                              borderRightColor: scorerSegments.pendPct > 0 ? '#f59e0b' : '#10b981',
                              borderBottomColor: scorerSegments.rejPct > 0 ? '#ef4444' : '#10b981',
                              borderLeftColor: '#10b981',
                              backgroundColor: '#ffffff'
                            }
                        ]}
                      >
                        {/* Center Hole */}
                        <View style={[styles.donutHole, { backgroundColor: '#ffffff' }, !isDesktop && { width: 80, height: 80, borderRadius: 40 }]}>
                          <Text style={[styles.donutNumber, { color: '#1e1b4b' }, !isDesktop && { fontSize: 24 }]}>{scorerTotal}</Text>
                          <Text style={[styles.donutUnitLabel, { color: '#6366f1' }, !isDesktop && { fontSize: 8 }]}>SCORERS</Text>
                        </View>
                      </View>
                    </View>

                    {/* Dynamic Proportional Distribution Bar (Desktop only — mobile shows single Donut diagram) */}
                    {isDesktop && (
                      <View style={styles.distributionBarWrapper}>
                        <View style={[styles.distributionBarTrack, { backgroundColor: '#f1f5f9' }]}>
                          {scorerSegments.appPct > 0 && (
                            <View style={[styles.distributionBarSegment, { width: `${scorerSegments.appPct}%`, backgroundColor: '#10b981' }]} />
                          )}
                          {scorerSegments.pendPct > 0 && (
                            <View style={[styles.distributionBarSegment, { width: `${scorerSegments.pendPct}%`, backgroundColor: '#f59e0b' }]} />
                          )}
                          {scorerSegments.rejPct > 0 && (
                            <View style={[styles.distributionBarSegment, { width: `${scorerSegments.rejPct}%`, backgroundColor: '#ef4444' }]} />
                          )}
                        </View>
                        <View style={styles.distributionPctRow}>
                          <Text style={[styles.distributionPctText, { color: '#047857' }]}>{scorerSegments.appPct}% Authorized</Text>
                          <Text style={[styles.distributionPctText, { color: '#b45309' }]}>{scorerSegments.pendPct}% Pending</Text>
                          <Text style={[styles.distributionPctText, { color: '#b91c1c' }]}>{scorerSegments.rejPct}% Rejected</Text>
                        </View>
                      </View>
                    )}

                    {/* 3-Color Legend */}
                    <View style={[styles.donutLegendRow, !isDesktop && { flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 10 }]}>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: '#10b981' }]} />
                        <Text style={[styles.legendText, { color: '#334155' }]}>Authorized ({scorerApproved})</Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: '#f59e0b' }]} />
                        <Text style={[styles.legendText, { color: '#334155' }]}>Pending ({scorerPending})</Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: '#ef4444' }]} />
                        <Text style={[styles.legendText, { color: '#334155' }]}>Rejected ({scorerRejected})</Text>
                      </View>
                    </View>
                  </View>
                </View>
                )}

                {/* Dynamic Live Scorer Status Strip */}
                <View style={[styles.dynamicRegistryStrip, { backgroundColor: '#f5f3ff', borderColor: '#ddd6fe' }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name="clipboard-outline" size={16} color="#4338ca" />
                    <Text style={[styles.dynamicRegistryText, { color: '#4338ca' }]}>
                      LIVE SCORER REGISTRY • {scorerTotal} Registered • {scorerApproved} Authorized • {scorerPending} Awaiting Review
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <View style={styles.badgeCategoryPurple}>
                      <Text style={styles.badgeCategoryPurpleText}>Grade A Panel</Text>
                    </View>
                    <View style={styles.badgeCategoryIndigo}>
                      <Text style={styles.badgeCategoryIndigoText}>Digital Arbiters</Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.roundReloadBtnSm, isLiveReloading && styles.roundReloadBtnSpinning]}
                      onPress={handleLiveReload}
                      activeOpacity={0.7}
                      accessibilityLabel="Reload live scorers"
                    >
                      <Animated.View style={{ transform: [{ rotate: spinInterpolate }] }}>
                        <Ionicons name="sync" size={14} color="#0a1936" />
                      </Animated.View>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* SEARCH & FILTER TOOLBAR */}
                <View style={styles.toolbarCard}>
                  <View style={styles.searchBox}>
                    <Ionicons name="search" size={15} color="#64748b" style={{ marginRight: 8 }} />
                    <TextInput
                      style={styles.searchInput}
                      value={scorerSearchQuery}
                      onChangeText={setScorerSearchQuery}
                      placeholder="Search by scorer name, email or grade..."
                      placeholderTextColor="#94a3b8"
                    />
                  </View>

                  <View style={styles.filterPillsGroup}>
                    <Text style={styles.filterStatusLabel}>Filter Status:</Text>
                    <TouchableOpacity
                      style={[styles.filterPill, scorerFilter === 'all' && styles.filterPillActive]}
                      onPress={() => setScorerFilter('all')}
                    >
                      <Text style={[styles.filterPillText, scorerFilter === 'all' && styles.filterPillTextActive]}>
                        All ({scorerTotal})
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.filterPill, scorerFilter === 'Pending' && styles.filterPillActive]}
                      onPress={() => setScorerFilter('Pending')}
                    >
                      <Text style={[styles.filterPillText, scorerFilter === 'Pending' && styles.filterPillTextActive]}>
                        Pending ({scorerPending})
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.filterPill, scorerFilter === 'Approved' && styles.filterPillActive]}
                      onPress={() => setScorerFilter('Approved')}
                    >
                      <Text style={[styles.filterPillText, scorerFilter === 'Approved' && styles.filterPillTextActive]}>
                        Approved ({scorerApproved})
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.filterPill, scorerFilter === 'Rejected' && styles.filterPillActive]}
                      onPress={() => setScorerFilter('Rejected')}
                    >
                      <Text style={[styles.filterPillText, scorerFilter === 'Rejected' && styles.filterPillTextActive]}>
                        Rejected ({scorerRejected})
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* SCORERS LIST CARDS */}
                <View style={styles.itemsListContainer}>
                  {filteredScorers.length === 0 ? null : (
                    filteredScorers.map(s => {
                      const isApproved = s.status === 'Approved';
                      const isPending = (s.status || 'Pending') === 'Pending';
                      const isRejected = s.status === 'Rejected';

                      return (
                        <View
                          key={s.scorerId}
                          style={[
                            styles.whiteItemCard,
                            isApproved && styles.cardApprovedBorder,
                            isPending && styles.cardPendingBorder,
                            isRejected && styles.cardRejectedBorder
                          ]}
                        >
                          <View style={styles.itemCardHeaderRow}>
                            <View style={styles.itemTitleGroup}>
                              <View style={styles.itemTitleBadgeRow}>
                                <Text style={styles.itemNameText}>{s.scorerName}</Text>
                                {isApproved && (
                                  <View style={[styles.badgeConfirmed, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                    <Ionicons name="checkmark" size={11} color="#047857" />
                                    <Text style={styles.badgeConfirmedText}>Approved</Text>
                                  </View>
                                )}
                                {isPending && (
                                  <View style={[styles.badgePending, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                    <Ionicons name="hourglass-outline" size={11} color="#b45309" />
                                    <Text style={styles.badgePendingText}>Pending</Text>
                                  </View>
                                )}
                                {isRejected && (
                                  <View style={[styles.badgeRejected, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                    <Ionicons name="ban-outline" size={11} color="#dc2626" />
                                    <Text style={styles.badgeRejectedText}>Rejected</Text>
                                  </View>
                                )}
                              </View>

                              {/* Colorful Category Badges Row */}
                              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 5 }}>
                                <View style={styles.badgeCategoryIndigo}>
                                  <Text style={styles.badgeCategoryIndigoText}>ID: {s.scorerId}</Text>
                                </View>
                                <View style={[styles.badgeCategoryPurple, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                  <Ionicons name="ribbon-outline" size={11} color="#6d28d9" />
                                  <Text style={styles.badgeCategoryPurpleText}>{s.grade}</Text>
                                </View>
                                <View style={[styles.badgeCategoryRose, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                  <Ionicons name="location-outline" size={11} color="#be123c" />
                                  <Text style={styles.badgeCategoryRoseText}>{s.taluk || 'Virudhunagar'}</Text>
                                </View>
                                <View style={[styles.badgeCategoryAmber, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                  <Ionicons name="time-outline" size={11} color="#b45309" />
                                  <Text style={styles.badgeCategoryAmberText}>{s.experienceYears != null ? `${s.experienceYears} Yr${s.experienceYears !== 1 ? 's' : ''}` : 'N/A'} Exp</Text>
                                </View>
                              </View>
                            </View>

                            {/* Action Buttons */}
                            <View style={[styles.itemActionsRow, { flexWrap: 'wrap' }, !isDesktop && { width: '100%', marginTop: 4 }]}>
                              <TouchableOpacity
                                style={[styles.btnOutlineEdit, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                onPress={() => handleOpenEditOfficial(s, 'SCORER')}
                                activeOpacity={0.8}
                              >
                                <Ionicons name="create-outline" size={12} color="#1d4ed8" />
                                <Text style={styles.btnOutlineEditText}>Edit</Text>
                              </TouchableOpacity>

                              {isPending ? (
                                <>
                                  <TouchableOpacity
                                    style={[styles.btnSuccessSm, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                    onPress={() => handleApproveScorer(s.scorerId)}
                                    activeOpacity={0.8}
                                  >
                                    <Ionicons name="checkmark" size={12} color="#ffffff" />
                                    <Text style={styles.btnSuccessSmText}>Approve</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={[styles.btnOutlineDanger, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                    onPress={() => handleOpenRejectModal(s.scorerId, 'SCORER', s.scorerName)}
                                    activeOpacity={0.8}
                                  >
                                    <Ionicons name="ban-outline" size={12} color="#dc2626" />
                                    <Text style={styles.btnOutlineDangerText}>Reject</Text>
                                  </TouchableOpacity>
                                </>
                              ) : isApproved ? (
                                <TouchableOpacity
                                  style={[styles.btnOutlineDanger, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleOpenRejectModal(s.scorerId, 'SCORER', s.scorerName)}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="ban-outline" size={12} color="#dc2626" />
                                  <Text style={styles.btnOutlineDangerText}>Reject</Text>
                                </TouchableOpacity>
                              ) : (
                                <TouchableOpacity
                                  style={[styles.btnSuccessSm, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleApproveScorer(s.scorerId)}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="checkmark" size={12} color="#ffffff" />
                                  <Text style={styles.btnSuccessSmText}>Approve</Text>
                                </TouchableOpacity>
                              )}

                              <TouchableOpacity
                                style={[styles.btnActionDelete, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                onPress={() => handleOpenDeleteModal(s.scorerId, 'SCORER', s.scorerName, s)}
                                activeOpacity={0.8}
                                accessibilityLabel="Delete Scorer"
                              >
                                <Ionicons name="trash-outline" size={12} color="#dc2626" />
                                <Text style={styles.btnActionDeleteText}>Delete</Text>
                              </TouchableOpacity>
                            </View>
                          </View>

                          {/* Item Meta Details */}
                          <View style={styles.itemMetaGrid}>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Email Address</Text>
                              <Text style={styles.metaVal}>{s.email}</Text>
                            </View>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Contact Phone</Text>
                              <Text style={styles.metaVal}>{s.phone || 'N/A'}</Text>
                            </View>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Taluk / Jurisdiction</Text>
                              <Text style={styles.metaVal}>{s.taluk || 'Virudhunagar'}</Text>
                            </View>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Experience</Text>
                              <Text style={styles.metaVal}>{s.experienceYears != null ? `${s.experienceYears} Year${s.experienceYears !== 1 ? 's' : ''}` : 'Not Specified'}</Text>
                            </View>
                          </View>

                          {isRejected && s.rejectionReason && (
                            <View style={styles.rejectionNoticeBox}>
                              <Text style={styles.rejectionNoticeLabel}>Rejection Reason:</Text>
                              <Text style={styles.rejectionNoticeText}>{s.rejectionReason}</Text>
                            </View>
                          )}
                        </View>
                      );
                    })
                  )}
                </View>
              </View>
            )}

            {/* ─────────────────────────────────────────────────────────────
              4B. TAB CONTENT: UMPIRE MANAGEMENT
              ───────────────────────────────────────────────────────────── */}
            {activeTab === 'umpires' && (
              <View>
                {/* MOBILE: SINGLE INTERACTIVE SUMMARY DIAGRAM (TAPPING FILTERS LIST BELOW) */}
                {!isDesktop ? (
                  renderMobileInteractiveSummaryDiagram({
                    title: 'Umpire Status Distribution',
                    accentColor: '#0284c7',
                    accentSoftBg: '#f0f9ff',
                    unitLabel: 'UMPIRES',
                    total: umpireTotal,
                    approved: umpireApproved,
                    pending: umpirePending,
                    rejected: umpireRejected,
                    segments: umpireSegments,
                    approvedLabel: 'Authorized',
                    activeFilter: umpireFilter,
                    onSelectFilter: (next) => setUmpireFilter(next)
                  })
                ) : (
                /* TOP TWO SIDE-BY-SIDE HIGHLIGHT CARDS (DESKTOP) */
                <View style={[styles.highlightCardsRow, { flexDirection: 'row' }]}>
                  {/* Left Card: Umpire Management Stats (Ocean Cyan & Sapphire Blue Modern White Card) */}
                  <View style={styles.umpireStatCard}>
                    <View style={styles.statCardHeader}>
                      <View style={styles.umpireIconBox}>
                        <MaterialCommunityIcons name="scale-balance" size={16} color="#0369a1" />
                      </View>
                      <View>
                        <Text style={styles.umpireCardTitle}>Umpire Accreditation</Text>
                        <Text style={styles.umpireBadgeTag}>OFFICIAL DISTRICT ARBITER REGISTRY</Text>
                      </View>
                    </View>
                    <Text style={styles.umpireCardSubtitle}>
                      Official certified umpires and match officiating access requests across Virudhunagar District.
                    </Text>

                    {/* 4 Colored Pill Rows */}
                    <View style={styles.pillRowsContainer}>
                      {/* Authorized Umpires */}
                      <View style={[styles.statRowPill, styles.umpirePillApproved]}>
                        <View style={styles.pillLeftGroup}>
                          <View style={[styles.glowingDot, { backgroundColor: '#10b981' }]} />
                          <Text style={[styles.pillLabel, { color: '#065f46' }]}>Authorized Umpires</Text>
                        </View>
                        <Text style={[styles.pillCount, { color: '#047857' }]}>{umpireApproved}</Text>
                      </View>

                      {/* Pending Approval */}
                      <View style={[styles.statRowPill, styles.umpirePillPending]}>
                        <View style={styles.pillLeftGroup}>
                          <View style={[styles.glowingDot, { backgroundColor: '#f59e0b' }]} />
                          <Text style={[styles.pillLabel, { color: '#92400e' }]}>Pending Approval</Text>
                        </View>
                        <Text style={[styles.pillCount, { color: '#b45309' }]}>{umpirePending}</Text>
                      </View>

                      {/* Rejected */}
                      <View style={[styles.statRowPill, styles.umpirePillRejected]}>
                        <View style={styles.pillLeftGroup}>
                          <View style={[styles.glowingDot, { backgroundColor: '#ef4444' }]} />
                          <Text style={[styles.pillLabel, { color: '#991b1b' }]}>Rejected</Text>
                        </View>
                        <Text style={[styles.pillCount, { color: '#dc2626' }]}>{umpireRejected}</Text>
                      </View>

                      {/* Total Umpires */}
                      <View style={[styles.statRowPill, styles.umpirePillTotal]}>
                        <View style={styles.pillLeftGroup}>
                          <View style={[styles.glowingDot, { backgroundColor: '#0284c7' }]} />
                          <Text style={[styles.pillLabel, { color: '#075985' }]}>Total Umpires</Text>
                        </View>
                        <Text style={[styles.pillCount, { color: '#0284c7' }]}>{umpireTotal}</Text>
                      </View>
                    </View>
                  </View>

                  {/* Right Card: Status Distribution with Donut Chart */}
                  <View style={[styles.umpireStatCard, styles.donutCardAlign, !isDesktop && { width: '100%', minWidth: 0, height: 'auto', minHeight: 0, padding: 14 }]}>
                    <View style={styles.donutHeader}>
                      <Ionicons name="pie-chart-outline" size={16} color="#0369a1" style={{ marginRight: 6 }} />
                      <Text style={styles.umpireCardTitle}>Status Distribution</Text>
                    </View>

                    {/* Donut Chart */}
                    <View style={styles.donutWrapper}>
                      <View
                        style={[
                          styles.donutOuterRing,
                          !isDesktop && { width: 140, height: 140, borderRadius: 70 },
                          Platform.OS === 'web'
                            ? ({
                              background: `conic-gradient(#10b981 0% ${umpireSegments.appPct}%, #f59e0b ${umpireSegments.appPct}% ${umpireSegments.appPct + umpireSegments.pendPct}%, #ef4444 ${umpireSegments.appPct + umpireSegments.pendPct}% 100%)`,
                              backgroundImage: `conic-gradient(#10b981 0% ${umpireSegments.appPct}%, #f59e0b ${umpireSegments.appPct}% ${umpireSegments.appPct + umpireSegments.pendPct}%, #ef4444 ${umpireSegments.appPct + umpireSegments.pendPct}% 100%)`
                            } as any)
                            : {
                              borderWidth: 10,
                              borderColor: '#10b981',
                              borderTopColor: '#10b981',
                              borderRightColor: umpireSegments.pendPct > 0 ? '#f59e0b' : '#10b981',
                              borderBottomColor: umpireSegments.rejPct > 0 ? '#ef4444' : '#10b981',
                              borderLeftColor: '#10b981',
                              backgroundColor: '#ffffff'
                            }
                        ]}
                      >
                        {/* Center Hole */}
                        <View style={[styles.donutHole, { backgroundColor: '#ffffff' }, !isDesktop && { width: 80, height: 80, borderRadius: 40 }]}>
                          <Text style={[styles.donutNumber, { color: '#0c4a6e' }, !isDesktop && { fontSize: 24 }]}>{umpireTotal}</Text>
                          <Text style={[styles.donutUnitLabel, { color: '#0284c7' }, !isDesktop && { fontSize: 8 }]}>UMPIRES</Text>
                        </View>
                      </View>
                    </View>

                    {/* Dynamic Proportional Distribution Bar (Desktop only — mobile shows single Donut diagram) */}
                    {isDesktop && (
                      <View style={styles.distributionBarWrapper}>
                        <View style={[styles.distributionBarTrack, { backgroundColor: '#f1f5f9' }]}>
                          {umpireSegments.appPct > 0 && (
                            <View style={[styles.distributionBarSegment, { width: `${umpireSegments.appPct}%`, backgroundColor: '#10b981' }]} />
                          )}
                          {umpireSegments.pendPct > 0 && (
                            <View style={[styles.distributionBarSegment, { width: `${umpireSegments.pendPct}%`, backgroundColor: '#f59e0b' }]} />
                          )}
                          {umpireSegments.rejPct > 0 && (
                            <View style={[styles.distributionBarSegment, { width: `${umpireSegments.rejPct}%`, backgroundColor: '#ef4444' }]} />
                          )}
                        </View>
                        <View style={styles.distributionPctRow}>
                          <Text style={[styles.distributionPctText, { color: '#047857' }]}>{umpireSegments.appPct}% Authorized</Text>
                          <Text style={[styles.distributionPctText, { color: '#b45309' }]}>{umpireSegments.pendPct}% Pending</Text>
                          <Text style={[styles.distributionPctText, { color: '#b91c1c' }]}>{umpireSegments.rejPct}% Rejected</Text>
                        </View>
                      </View>
                    )}

                    {/* 3-Color Legend */}
                    <View style={[styles.donutLegendRow, !isDesktop && { flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 10 }]}>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: '#10b981' }]} />
                        <Text style={[styles.legendText, { color: '#334155' }]}>Authorized ({umpireApproved})</Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: '#f59e0b' }]} />
                        <Text style={[styles.legendText, { color: '#334155' }]}>Pending ({umpirePending})</Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: '#ef4444' }]} />
                        <Text style={[styles.legendText, { color: '#334155' }]}>Rejected ({umpireRejected})</Text>
                      </View>
                    </View>
                  </View>
                </View>
                )}

                {/* Dynamic Live Umpire Status Strip */}
                <View style={[styles.dynamicRegistryStrip, { backgroundColor: '#f0f9ff', borderColor: '#bae6fd' }, !isDesktop && { flexDirection: 'column', alignItems: 'stretch', gap: 10 }]}>
                  <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, isDesktop ? { flex: 1, minWidth: 0 } : { width: '100%' }]}>
                    <MaterialCommunityIcons name="scale-balance" size={16} color="#0369a1" />
                    <Text style={[styles.dynamicRegistryText, { color: '#0369a1', flex: 1, flexShrink: 1 }]}>
                      LIVE UMPIRE REGISTRY • {umpireTotal} Officials • {umpireApproved} Accredited • {umpirePending} Pending Review
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center', justifyContent: isDesktop ? 'flex-end' : 'space-between' }}>
                    <View style={styles.badgeCategoryCyan}>
                      <Text style={styles.badgeCategoryCyanText}>BCCI & TNCA Panel</Text>
                    </View>
                    <View style={styles.badgeCategoryEmerald}>
                      <Text style={styles.badgeCategoryEmeraldText}>Certified Match Arbiters</Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.roundReloadBtnSm, isLiveReloading && styles.roundReloadBtnSpinning]}
                      onPress={handleLiveReload}
                      activeOpacity={0.7}
                      accessibilityLabel="Reload live umpires"
                    >
                      <Animated.View style={{ transform: [{ rotate: spinInterpolate }] }}>
                        <Ionicons name="sync" size={14} color="#0a1936" />
                      </Animated.View>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* SEARCH & FILTER TOOLBAR */}
                <View style={[styles.toolbarCard, { zIndex: 50, position: 'relative' }]}>
                  <View style={styles.searchBox}>
                    <Ionicons name="search" size={15} color="#64748b" style={{ marginRight: 8 }} />
                    <TextInput
                      style={styles.searchInput}
                      value={umpireSearchQuery}
                      onChangeText={setUmpireSearchQuery}
                      placeholder="Search by umpire name, email, qualification or district..."
                      placeholderTextColor="#94a3b8"
                    />
                  </View>

                  <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, position: 'relative', zIndex: 100 }, !isDesktop && { width: '100%', justifyContent: 'space-between' }]}>
                    <Text style={styles.filterStatusLabel}>Filter Status:</Text>
                    <View style={{ position: 'relative', minWidth: 165, flex: !isDesktop ? 1 : undefined }}>
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          backgroundColor: '#f8fafc',
                          borderWidth: 1.5,
                          borderColor: umpireFilterDropdownOpen ? '#0284c7' : '#cbd5e1',
                          borderRadius: 8,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          gap: 8
                        }}
                        onPress={() => setUmpireFilterDropdownOpen(prev => !prev)}
                        activeOpacity={0.8}
                      >
                        <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0f172a' }}>
                          {umpireFilter === 'all'
                            ? `All (${umpireTotal})`
                            : umpireFilter === 'Pending'
                              ? `Pending (${umpirePending})`
                              : umpireFilter === 'Approved'
                                ? `Approved (${umpireApproved})`
                                : `Rejected (${umpireRejected})`}
                        </Text>
                        <Text style={{ fontSize: 10, color: '#64748b', fontWeight: '800' }}>
                          {umpireFilterDropdownOpen ? '▲' : '▼'}
                        </Text>
                      </TouchableOpacity>

                      {umpireFilterDropdownOpen && (
                        <View
                          style={{
                            position: 'absolute',
                            top: 42,
                            left: 0,
                            right: 0,
                            minWidth: 185,
                            backgroundColor: '#ffffff',
                            borderWidth: 1,
                            borderColor: '#cbd5e1',
                            borderRadius: 8,
                            shadowColor: '#000',
                            shadowOffset: { width: 0, height: 6 },
                            shadowOpacity: 0.14,
                            shadowRadius: 12,
                            elevation: 12,
                            zIndex: 9999,
                            overflow: 'hidden'
                          }}
                        >
                          {[
                            { key: 'all' as FilterStatus, label: `All (${umpireTotal})` },
                            { key: 'Pending' as FilterStatus, label: `Pending (${umpirePending})` },
                            { key: 'Approved' as FilterStatus, label: `Approved (${umpireApproved})` },
                            { key: 'Rejected' as FilterStatus, label: `Rejected (${umpireRejected})` }
                          ].map(opt => {
                            const isSelected = umpireFilter === opt.key;
                            return (
                              <TouchableOpacity
                                key={opt.key}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  paddingHorizontal: 12,
                                  paddingVertical: 10,
                                  backgroundColor: isSelected ? '#f0f9ff' : '#ffffff',
                                  borderBottomWidth: 1,
                                  borderBottomColor: '#f1f5f9'
                                }}
                                onPress={() => {
                                  setUmpireFilter(opt.key);
                                  setUmpireFilterDropdownOpen(false);
                                }}
                              >
                                <Text style={{ fontSize: 12.5, fontWeight: isSelected ? '800' : '600', color: isSelected ? '#0369a1' : '#334155' }}>
                                  {opt.label}
                                </Text>
                                {isSelected && <Ionicons name="checkmark" size={14} color="#0284c7" />}
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  </View>
                </View>

                {/* UMPIRES LIST CARDS */}
                <View style={styles.itemsListContainer}>
                  {filteredUmpires.length === 0 ? (
                    <View style={[styles.whiteItemCard, { alignItems: 'center', paddingVertical: 32 }]}>
                      <MaterialCommunityIcons name="scale-balance" size={28} color="#0284c7" style={{ marginBottom: 8 }} />
                      <Text style={{ fontSize: 16, fontWeight: '700', color: '#0f172a' }}>No Umpire Registrations Found</Text>
                      <Text style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
                        {umpireSearchQuery ? 'No umpires matched your search query.' : 'No umpires in this category.'}
                      </Text>
                    </View>
                  ) : (
                    filteredUmpires.map(u => {
                      const isApproved = u.status === 'Approved';
                      const isPending = (u.status || 'Pending') === 'Pending';
                      const isRejected = u.status === 'Rejected';

                      return (
                        <View
                          key={u.umpireId}
                          style={[
                            styles.whiteItemCard,
                            isApproved && styles.cardApprovedBorder,
                            isPending && styles.cardPendingBorder,
                            isRejected && styles.cardRejectedBorder
                          ]}
                        >
                          <View style={styles.itemCardHeaderRow}>
                            <View style={[styles.itemTitleGroup, !isDesktop && { minWidth: '100%' }]}>
                              <View style={styles.itemTitleBadgeRow}>
                                <Text style={[styles.itemNameText, { flexShrink: 1 }]}>{u.umpireName}</Text>
                                {isApproved && (
                                  <View style={[styles.badgeConfirmed, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                    <Ionicons name="checkmark" size={11} color="#047857" />
                                    <Text style={styles.badgeConfirmedText}>Approved</Text>
                                  </View>
                                )}
                                {isPending && (
                                  <View style={[styles.badgePending, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                    <Ionicons name="hourglass-outline" size={11} color="#b45309" />
                                    <Text style={styles.badgePendingText}>Pending</Text>
                                  </View>
                                )}
                                {isRejected && (
                                  <View style={[styles.badgeRejected, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                    <Ionicons name="ban-outline" size={11} color="#dc2626" />
                                    <Text style={styles.badgeRejectedText}>Rejected</Text>
                                  </View>
                                )}
                              </View>

                              {/* Colorful Category Badges Row */}
                              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 5 }}>
                                <View style={styles.badgeCategoryCyan}>
                                  <Text style={styles.badgeCategoryCyanText}>ID: {u.umpireId}</Text>
                                </View>
                                <View style={[styles.badgeCategoryPurple, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                  <MaterialCommunityIcons name="scale-balance" size={11} color="#6d28d9" />
                                  <Text style={styles.badgeCategoryPurpleText}>{u.qualification}</Text>
                                </View>
                                <View style={[styles.badgeCategoryEmerald, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                  <Ionicons name="radio-button-on-outline" size={11} color="#047857" />
                                  <Text style={styles.badgeCategoryEmeraldText}>{u.specialization || 'On-field Official'}</Text>
                                </View>
                                <View style={[styles.badgeCategoryAmber, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                  <Ionicons name="time-outline" size={11} color="#b45309" />
                                  <Text style={styles.badgeCategoryAmberText}>{u.experience || `${u.experienceYears || 2} Yrs`}</Text>
                                </View>
                                {u.certificationNumber && u.certificationNumber !== '—' && (
                                  <View style={[styles.badgeCategoryRose, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                    <Ionicons name="document-text-outline" size={11} color="#be123c" />
                                    <Text style={styles.badgeCategoryRoseText}>{u.certificationNumber}</Text>
                                  </View>
                                )}
                              </View>
                            </View>

                            {/* Action Buttons */}
                            <View style={[styles.itemActionsRow, { flexWrap: 'wrap' }, !isDesktop && { width: '100%', marginTop: 4 }]}>
                              <TouchableOpacity
                                style={[styles.btnOutlineEdit, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                onPress={() => handleOpenEditOfficial(u, 'UMPIRE')}
                                activeOpacity={0.8}
                              >
                                <Ionicons name="create-outline" size={12} color="#1d4ed8" />
                                <Text style={styles.btnOutlineEditText}>Edit</Text>
                              </TouchableOpacity>

                              {isPending ? (
                                <>
                                  <TouchableOpacity
                                    style={[styles.btnSuccessSm, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                    onPress={() => handleApproveUmpire(u.umpireId)}
                                    activeOpacity={0.8}
                                  >
                                    <Ionicons name="checkmark" size={12} color="#ffffff" />
                                    <Text style={styles.btnSuccessSmText}>Approve</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={[styles.btnOutlineDanger, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                    onPress={() => handleOpenRejectModal(u.umpireId, 'UMPIRE', u.umpireName)}
                                    activeOpacity={0.8}
                                  >
                                    <Ionicons name="ban-outline" size={12} color="#dc2626" />
                                    <Text style={styles.btnOutlineDangerText}>Reject</Text>
                                  </TouchableOpacity>
                                </>
                              ) : isApproved ? (
                                <TouchableOpacity
                                  style={[styles.btnOutlineDanger, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleOpenRejectModal(u.umpireId, 'UMPIRE', u.umpireName)}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="ban-outline" size={12} color="#dc2626" />
                                  <Text style={styles.btnOutlineDangerText}>Reject</Text>
                                </TouchableOpacity>
                              ) : (
                                <TouchableOpacity
                                  style={[styles.btnSuccessSm, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleApproveUmpire(u.umpireId)}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="checkmark" size={12} color="#ffffff" />
                                  <Text style={styles.btnSuccessSmText}>Approve</Text>
                                </TouchableOpacity>
                              )}

                              <TouchableOpacity
                                style={[styles.btnActionDelete, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                onPress={() => handleOpenDeleteModal(u.umpireId, 'UMPIRE', u.umpireName, u)}
                                activeOpacity={0.8}
                                accessibilityLabel="Delete Umpire"
                              >
                                <Ionicons name="trash-outline" size={12} color="#dc2626" />
                                <Text style={styles.btnActionDeleteText}>Delete</Text>
                              </TouchableOpacity>
                            </View>
                          </View>

                          {/* Item Meta Details */}
                          <View style={styles.itemMetaGrid}>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Official Email</Text>
                              <Text style={styles.metaVal}>{u.email || '—'}</Text>
                            </View>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Experience</Text>
                              <Text style={styles.metaVal}>{u.experience || `${u.experienceYears} Years`}</Text>
                            </View>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>District & State</Text>
                              <Text style={styles.metaVal}>{u.district || 'Virudhunagar'}, {u.state || 'Tamil Nadu'}</Text>
                            </View>
                          </View>

                          {isRejected && u.rejectionReason && (
                            <View style={styles.rejectionNoticeBox}>
                              <Text style={styles.rejectionNoticeLabel}>Rejection Reason:</Text>
                              <Text style={styles.rejectionNoticeText}>{u.rejectionReason}</Text>
                            </View>
                          )}
                        </View>
                      );
                    })
                  )}
                </View>
              </View>
            )}

            {/* ─────────────────────────────────────────────────────────────
              5. TAB CONTENT: TEAM REGISTRATIONS
              ───────────────────────────────────────────────────────────── */}
            {activeTab === 'teams' && (
              <View>
                {/* TOP ACTION BAR: + ADD TEAM (RESPONSIVE ACROSS ALL DEVICES) */}
                <View style={{ flexDirection: 'row', justifyContent: isDesktop ? 'flex-end' : 'flex-start', marginBottom: 12 }}>
                  <TouchableOpacity
                    onPress={() => setShowAddTeamModal(true)}
                    activeOpacity={0.85}
                    style={[
                      {
                        backgroundColor: '#0284c7',
                        paddingHorizontal: 18,
                        paddingVertical: 11,
                        borderRadius: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        minHeight: 42
                      },
                      isDesktop ? { flexShrink: 0 } : { flex: 1, width: '100%' }
                    ]}
                  >
                    <Ionicons name="add-circle-outline" size={17} color="#ffffff" />
                    <Text style={{ color: '#ffffff', fontSize: 13.5, fontWeight: '800' }} numberOfLines={1}>+ Add Team</Text>
                  </TouchableOpacity>
                </View>

                {/* MOBILE: SINGLE INTERACTIVE SUMMARY DIAGRAM (TAPPING FILTERS LIST BELOW) */}
                {!isDesktop ? (
                  renderMobileInteractiveSummaryDiagram({
                    title: 'Team Status Distribution',
                    accentColor: '#047857',
                    accentSoftBg: '#eff6ff',
                    unitLabel: 'CLUBS',
                    total: teamTotal,
                    approved: teamApproved,
                    pending: teamPending,
                    rejected: teamRejected,
                    segments: teamSegments,
                    approvedLabel: 'Approved',
                    activeFilter: teamFilter,
                    onSelectFilter: (next) => setTeamFilter(next)
                  })
                ) : (
                /* TOP TWO SIDE-BY-SIDE HIGHLIGHT CARDS FOR TEAMS (DESKTOP) */
                <View style={[styles.highlightCardsRow, { flexDirection: 'row' }]}>
                  {/* Left Card: Team Registrations Stats (Emerald & Athletic Gold Themed Modern White Card) */}
                  <View style={[styles.teamStatCard, !isDesktop && { width: '100%', minWidth: 0, padding: 14 }]}>
                    {/* 4 Colored Pill Rows */}
                    <View style={styles.pillRowsContainer}>
                      <View style={[styles.statRowPill, styles.teamPillApproved]}>
                        <View style={styles.pillLeftGroup}>
                          <View style={[styles.glowingDot, { backgroundColor: '#10b981' }]} />
                          <Text style={[styles.pillLabel, { color: '#065f46' }]}>Approved Clubs</Text>
                        </View>
                        <Text style={[styles.pillCount, { color: '#047857' }]}>{teamApproved}</Text>
                      </View>

                      <View style={[styles.statRowPill, styles.teamPillPending]}>
                        <View style={styles.pillLeftGroup}>
                          <View style={[styles.glowingDot, { backgroundColor: '#f59e0b' }]} />
                          <Text style={[styles.pillLabel, { color: '#92400e' }]}>Pending Approval</Text>
                        </View>
                        <Text style={[styles.pillCount, { color: '#b45309' }]}>{teamPending}</Text>
                      </View>

                      <View style={[styles.statRowPill, styles.teamPillRejected]}>
                        <View style={styles.pillLeftGroup}>
                          <View style={[styles.glowingDot, { backgroundColor: '#ef4444' }]} />
                          <Text style={[styles.pillLabel, { color: '#991b1b' }]}>Rejected Teams</Text>
                        </View>
                        <Text style={[styles.pillCount, { color: '#dc2626' }]}>{teamRejected}</Text>
                      </View>

                      <View style={[styles.statRowPill, styles.teamPillTotal]}>
                        <View style={styles.pillLeftGroup}>
                          <View style={[styles.glowingDot, { backgroundColor: '#3b82f6' }]} />
                          <Text style={[styles.pillLabel, { color: '#1e40af' }]}>Total Registered</Text>
                        </View>
                        <Text style={[styles.pillCount, { color: '#1d4ed8' }]}>{teamTotal}</Text>
                      </View>
                    </View>
                  </View>

                  {/* Right Card: Teams Status Distribution Donut */}
                  <View style={[styles.teamStatCard, styles.donutCardAlign, !isDesktop && { width: '100%', minWidth: 0, height: 'auto', minHeight: 0, padding: 14 }]}>
                    <View style={styles.donutHeader}>
                      <Ionicons name="pie-chart-outline" size={16} color="#047857" style={{ marginRight: 6 }} />
                      <Text style={styles.teamCardTitle}>Status Distribution</Text>
                    </View>

                    <View style={styles.donutWrapper}>
                      <View
                        style={[
                          styles.donutOuterRing,
                          !isDesktop && { width: 140, height: 140, borderRadius: 70 },
                          Platform.OS === 'web'
                            ? ({
                              background: `conic-gradient(#10b981 0% ${teamSegments.appPct}%, #f59e0b ${teamSegments.appPct}% ${teamSegments.appPct + teamSegments.pendPct}%, #ef4444 ${teamSegments.appPct + teamSegments.pendPct}% 100%)`,
                              backgroundImage: `conic-gradient(#10b981 0% ${teamSegments.appPct}%, #f59e0b ${teamSegments.appPct}% ${teamSegments.appPct + teamSegments.pendPct}%, #ef4444 ${teamSegments.appPct + teamSegments.pendPct}% 100%)`
                            } as any)
                            : {
                              borderWidth: 10,
                              borderColor: '#10b981',
                              borderTopColor: '#10b981',
                              borderRightColor: teamSegments.pendPct > 0 ? '#f59e0b' : '#10b981',
                              borderBottomColor: teamSegments.rejPct > 0 ? '#ef4444' : '#10b981',
                              borderLeftColor: '#10b981',
                              backgroundColor: '#ffffff'
                            }
                        ]}
                      >
                        <View style={[styles.donutHole, { backgroundColor: '#ffffff' }, !isDesktop && { width: 80, height: 80, borderRadius: 40 }]}>
                          <Text style={[styles.donutNumber, { color: '#064e3b' }, !isDesktop && { fontSize: 24 }]}>{teamTotal}</Text>
                          <Text style={[styles.donutUnitLabel, { color: '#059669' }, !isDesktop && { fontSize: 8 }]}>CLUBS</Text>
                        </View>
                      </View>
                    </View>

                    {/* Dynamic Proportional Distribution Bar (Desktop only — mobile shows single Donut diagram) */}
                    {isDesktop && (
                      <View style={styles.distributionBarWrapper}>
                        <View style={[styles.distributionBarTrack, { backgroundColor: '#f1f5f9' }]}>
                          {teamSegments.appPct > 0 && (
                            <View style={[styles.distributionBarSegment, { width: `${teamSegments.appPct}%`, backgroundColor: '#10b981' }]} />
                          )}
                          {teamSegments.pendPct > 0 && (
                            <View style={[styles.distributionBarSegment, { width: `${teamSegments.pendPct}%`, backgroundColor: '#f59e0b' }]} />
                          )}
                          {teamSegments.rejPct > 0 && (
                            <View style={[styles.distributionBarSegment, { width: `${teamSegments.rejPct}%`, backgroundColor: '#ef4444' }]} />
                          )}
                        </View>
                        <View style={styles.distributionPctRow}>
                          <Text style={[styles.distributionPctText, { color: '#047857' }]}>{teamSegments.appPct}% Approved</Text>
                          <Text style={[styles.distributionPctText, { color: '#b45309' }]}>{teamSegments.pendPct}% Pending</Text>
                          <Text style={[styles.distributionPctText, { color: '#b91c1c' }]}>{teamSegments.rejPct}% Rejected</Text>
                        </View>
                      </View>
                    )}

                    <View style={[styles.donutLegendRow, !isDesktop && { flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 10 }]}>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: '#10b981' }]} />
                        <Text style={[styles.legendText, { color: '#334155' }]}>Approved ({teamApproved})</Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: '#f59e0b' }]} />
                        <Text style={[styles.legendText, { color: '#334155' }]}>Pending ({teamPending})</Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: '#ef4444' }]} />
                        <Text style={[styles.legendText, { color: '#334155' }]}>Rejected ({teamRejected})</Text>
                      </View>
                    </View>
                  </View>
                </View>
                )}

                {/* TEAMS TOOLBAR */}
                <View
                  style={[
                    styles.toolbarCard,
                    { zIndex: 50, position: 'relative' },
                    !isDesktop && { flexDirection: 'column', alignItems: 'stretch', gap: 10, padding: 12 }
                  ]}
                >
                  <View style={[styles.searchBox, !isDesktop && { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%', minWidth: 0 }]}>
                    <Ionicons name="search" size={15} color="#64748b" style={{ marginRight: 8 }} />
                    <TextInput
                      style={[styles.searchInput, { minWidth: 0 }]}
                      value={teamSearchQuery}
                      onChangeText={setTeamSearchQuery}
                      placeholder="Search by team name, manager or taluk..."
                      placeholderTextColor="#94a3b8"
                    />
                  </View>

                  <View
                    style={[
                      { flexDirection: 'row', alignItems: 'center', gap: 10, position: 'relative', zIndex: 100 },
                      !isDesktop && { width: '100%', justifyContent: 'space-between' }
                    ]}
                  >
                    <Text style={styles.filterStatusLabel}>Filter Status:</Text>
                    <View style={{ position: 'relative', minWidth: isDesktop ? 165 : 0, flex: isDesktop ? 0 : 1 }}>
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          backgroundColor: '#f8fafc',
                          borderWidth: 1.5,
                          borderColor: teamFilterDropdownOpen ? '#059669' : '#cbd5e1',
                          borderRadius: 8,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          gap: 8
                        }}
                        onPress={() => setTeamFilterDropdownOpen(prev => !prev)}
                        activeOpacity={0.8}
                      >
                        <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0f172a' }}>
                          {teamFilter === 'all'
                            ? `All (${teamTotal})`
                            : teamFilter === 'Pending'
                              ? `Pending (${teamPending})`
                              : teamFilter === 'Approved'
                                ? `Approved (${teamApproved})`
                                : `Rejected (${teamRejected})`}
                        </Text>
                        <Text style={{ fontSize: 10, color: '#64748b', fontWeight: '800' }}>
                          {teamFilterDropdownOpen ? '▲' : '▼'}
                        </Text>
                      </TouchableOpacity>

                      {teamFilterDropdownOpen && (
                        <View
                          style={{
                            position: 'absolute',
                            top: 42,
                            left: 0,
                            right: 0,
                            minWidth: isDesktop ? 185 : undefined,
                            width: '100%',
                            backgroundColor: '#ffffff',
                            borderWidth: 1,
                            borderColor: '#cbd5e1',
                            borderRadius: 8,
                            shadowColor: '#000',
                            shadowOffset: { width: 0, height: 6 },
                            shadowOpacity: 0.14,
                            shadowRadius: 12,
                            elevation: 12,
                            zIndex: 9999,
                            overflow: 'hidden'
                          }}
                        >
                          {[
                            { key: 'all' as FilterStatus, label: `All (${teamTotal})` },
                            { key: 'Pending' as FilterStatus, label: `Pending (${teamPending})` },
                            { key: 'Approved' as FilterStatus, label: `Approved (${teamApproved})` },
                            { key: 'Rejected' as FilterStatus, label: `Rejected (${teamRejected})` }
                          ].map(opt => {
                            const isSelected = teamFilter === opt.key;
                            return (
                              <TouchableOpacity
                                key={opt.key}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  paddingHorizontal: 12,
                                  paddingVertical: 10,
                                  backgroundColor: isSelected ? '#ecfdf5' : '#ffffff',
                                  borderBottomWidth: 1,
                                  borderBottomColor: '#f1f5f9'
                                }}
                                onPress={() => {
                                  setTeamFilter(opt.key);
                                  setTeamFilterDropdownOpen(false);
                                }}
                              >
                                <Text style={{ fontSize: 12.5, fontWeight: isSelected ? '800' : '600', color: isSelected ? '#065f46' : '#334155' }}>
                                  {opt.label}
                                </Text>
                                {isSelected && <Ionicons name="checkmark" size={14} color="#059669" />}
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  </View>
                </View>

                {/* TEAMS LIST CARDS */}
                <View style={styles.itemsListContainer}>
                  {filteredTeams.length === 0 ? (
                    <View style={styles.emptyBox}>
                      <Ionicons name="people-outline" size={30} color="#059669" style={{ marginBottom: 8 }} />
                      <Text style={styles.emptyTitle}>No Teams Found</Text>
                      <Text style={styles.emptySubtitle}>No club applications match the current filter selection.</Text>
                    </View>
                  ) : (
                    filteredTeams.map(t => {
                      const isApproved = t.status === 'Approved';
                      const isPending = (t.status || 'Pending') === 'Pending';
                      const isRejected = t.status === 'Rejected';

                      const initials = (t.teamName || 'TM')
                        .split(' ')
                        .map((w: string) => w[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase();

                      const crestBg = isApproved ? '#059669' : isPending ? '#d97706' : '#dc2626';

                      return (
                        <View
                          key={t.teamId}
                          style={[
                            styles.whiteItemCard,
                            isApproved && styles.cardApprovedBorder,
                            isPending && styles.cardPendingBorder,
                            isRejected && styles.cardRejectedBorder
                          ]}
                        >
                          <View style={styles.itemCardHeaderRow}>
                            <View style={{ flexDirection: 'row', alignItems: 'flex-start', flex: 1, minWidth: isDesktop ? 260 : '100%' }}>
                              {/* Colorful Team Initial Crest */}
                              <View style={[styles.teamCrestAvatar, { backgroundColor: crestBg }]}>
                                <Text style={styles.teamCrestText}>{initials}</Text>
                              </View>

                              <View style={styles.itemTitleGroup}>
                                <View style={styles.itemTitleBadgeRow}>
                                  <Text style={[styles.itemNameText, { flexShrink: 1 }]}>{t.teamName}</Text>
                                  {isApproved && (
                                    <View style={[styles.badgeConfirmed, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                      <Ionicons name="checkmark" size={11} color="#047857" />
                                      <Text style={styles.badgeConfirmedText}>Approved</Text>
                                    </View>
                                  )}
                                  {isPending && (
                                    <View style={[styles.badgePending, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                      <Ionicons name="hourglass-outline" size={11} color="#b45309" />
                                      <Text style={styles.badgePendingText}>Pending</Text>
                                    </View>
                                  )}
                                  {isRejected && (
                                    <View style={[styles.badgeRejected, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                      <Ionicons name="ban-outline" size={11} color="#dc2626" />
                                      <Text style={styles.badgeRejectedText}>Rejected</Text>
                                    </View>
                                  )}
                                </View>

                                {/* Colorful Category Badges Row */}
                                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 5 }}>
                                  <View style={styles.badgeCategoryEmerald}>
                                    <Text style={styles.badgeCategoryEmeraldText}>ID: {String(t.teamId || '').replace(/VRD/gi, 'CFVD')}</Text>
                                  </View>
                                  <View style={[styles.badgeCategoryAmber, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                    <Ionicons name="person-outline" size={11} color="#b45309" />
                                    <Text style={styles.badgeCategoryAmberText}>{t.coach?.name || 'Official'}</Text>
                                  </View>
                                  {(t.coach?.phone || t.coach?.mobile || t.coachPhone || t.phone) && (
                                    <View style={{ backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                      <Ionicons name="call-outline" size={11} color="#166534" />
                                      <Text style={{ color: '#166534', fontSize: 11, fontWeight: '700' }}>{t.coach?.phone || t.coach?.mobile || t.coachPhone || t.phone}</Text>
                                    </View>
                                  )}
                                  {(t.coach?.aadhaar || t.coach_aadhaar || t.coachAadhaar || t.aadhaar) && (
                                    <View style={{ backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                      <Ionicons name="card-outline" size={11} color="#991b1b" />
                                      <Text style={{ color: '#991b1b', fontSize: 11, fontWeight: '700' }}>UIDAI: {t.coach?.aadhaar || t.coach_aadhaar || t.coachAadhaar || t.aadhaar}</Text>
                                    </View>
                                  )}
                                  <View style={[styles.badgeCategoryIndigo, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                    <MaterialCommunityIcons name="cricket" size={11} color="#3730a3" />
                                    <Text style={styles.badgeCategoryIndigoText}>{t.members?.length ?? 0} Players</Text>
                                  </View>
                                  <View style={[styles.badgeCategoryPurple, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                    <Ionicons name="location-outline" size={11} color="#6d28d9" />
                                    <Text style={styles.badgeCategoryPurpleText}>{t.taluk || 'Virudhunagar'}</Text>
                                  </View>
                                </View>
                              </View>
                            </View>

                            {/* Action Buttons */}
                            <View style={[styles.itemActionsRow, { flexWrap: 'wrap' }, !isDesktop && { width: '100%', marginTop: 4 }]}>
                              <TouchableOpacity
                                style={[styles.btnOutlineEdit, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                onPress={() => handleOpenEditTeam(t)}
                                activeOpacity={0.8}
                                accessibilityLabel="Edit Team"
                              >
                                <Ionicons name="create-outline" size={12} color="#1d4ed8" />
                                <Text style={styles.btnOutlineEditText}>Edit</Text>
                              </TouchableOpacity>

                              <TouchableOpacity
                                style={[styles.btnActionViewEmerald, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                onPress={() => setSelectedSquadModal(t)}
                                activeOpacity={0.8}
                              >
                                <Ionicons name="eye-outline" size={12} color="#047857" />
                                <Text style={styles.btnActionViewEmeraldText}>View Team ({t.members?.length ?? 0})</Text>
                              </TouchableOpacity>

                              {isPending ? (
                                <>
                                  <TouchableOpacity
                                    style={[styles.btnSuccessSm, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                    onPress={() => handleApproveTeam(t.teamId)}
                                    activeOpacity={0.8}
                                  >
                                    <Ionicons name="checkmark" size={12} color="#ffffff" />
                                    <Text style={styles.btnSuccessSmText}>Approve</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={[styles.btnOutlineDanger, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                    onPress={() => handleOpenRejectModal(t.teamId, 'TEAM', t.teamName)}
                                    activeOpacity={0.8}
                                  >
                                    <Ionicons name="ban-outline" size={12} color="#dc2626" />
                                    <Text style={styles.btnOutlineDangerText}>Reject</Text>
                                  </TouchableOpacity>
                                </>
                              ) : isApproved ? (
                                <TouchableOpacity
                                  style={[styles.btnOutlineDanger, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleOpenRejectModal(t.teamId, 'TEAM', t.teamName)}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="ban-outline" size={12} color="#dc2626" />
                                  <Text style={styles.btnOutlineDangerText}>Reject</Text>
                                </TouchableOpacity>
                              ) : (
                                <TouchableOpacity
                                  style={[styles.btnSuccessSm, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleApproveTeam(t.teamId)}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="checkmark" size={12} color="#ffffff" />
                                  <Text style={styles.btnSuccessSmText}>Approve</Text>
                                </TouchableOpacity>
                              )}

                              <TouchableOpacity
                                style={[styles.btnActionDelete, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                onPress={() => handleOpenDeleteModal(t.teamId, 'TEAM', t.teamName, t)}
                                activeOpacity={0.8}
                                accessibilityLabel="Delete Team"
                              >
                                <Ionicons name="trash-outline" size={12} color="#dc2626" />
                                <Text style={styles.btnActionDeleteText}>Delete</Text>
                              </TouchableOpacity>
                            </View>
                          </View>

                          <View style={styles.itemMetaGrid}>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Official Email</Text>
                              <Text style={styles.metaVal}>{t.coach?.email || 'N/A'}</Text>
                            </View>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Taluk / Jurisdiction</Text>
                              <Text style={styles.metaVal}>{t.taluk || 'Virudhunagar'}</Text>
                            </View>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Registered Squad</Text>
                              <Text style={styles.metaVal}>{t.members?.length ?? 0} Players Registered</Text>
                            </View>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Submission Date</Text>
                              <Text style={styles.metaVal}>
                                {(() => {
                                  if (!t.registrationDate) return 'Active';
                                  const d = new Date(t.registrationDate);
                                  if (isNaN(d.getTime())) return String(t.registrationDate);
                                  const dd = String(d.getDate()).padStart(2, '0');
                                  const mm = String(d.getMonth() + 1).padStart(2, '0');
                                  const yyyy = d.getFullYear();
                                  return `${dd}-${mm}-${yyyy}`;
                                })()}
                              </Text>
                            </View>
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              </View>
            )}

            {/* ─────────────────────────────────────────────────────────────
              6. TAB CONTENT: OVERVIEW
              ───────────────────────────────────────────────────────────── */}
            {activeTab === 'overview' && (
              <View style={{ gap: 20 }}>
                {/* 1. EXECUTIVE COMMAND HERO BANNER (Removed as requested) */}

                {/* URGENT POSTPONEMENT REQUESTS BANNER (OVERVIEW) */}
                {pendingPostponementCount > 0 && (
                  <View style={{ backgroundColor: '#fff1f2', borderColor: '#f43f5e', borderWidth: 1.5, borderRadius: 12, padding: 18 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#ffe4e6', alignItems: 'center', justifyContent: 'center' }}>
                          <Ionicons name="warning" size={19} color="#e11d48" />
                        </View>
                        <View>
                          <Text style={{ color: '#9f1239', fontWeight: '800', fontSize: 15, letterSpacing: 0.3 }}>
                            ACTION REQUIRED: {pendingPostponementCount} UMPIRE POSTPONEMENT REQUEST{pendingPostponementCount > 1 ? 'S' : ''} PENDING
                          </Text>
                          <Text style={{ color: '#be123c', fontSize: 12, marginTop: 1 }}>
                            Assigned Umpires have submitted official postponement requests awaiting your approval.
                          </Text>
                        </View>
                      </View>
                      <TouchableOpacity
                        style={{ backgroundColor: '#e11d48', paddingVertical: 6, paddingHorizontal: 14, borderRadius: 6 }}
                        onPress={() => {
                          setMatchFilter('REQUESTS');
                          setActiveTab('schedules');
                        }}
                      >
                        <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 12 }}>View in Schedules →</Text>
                      </TouchableOpacity>
                    </View>

                    {pendingPostponementRequests.map(m => (
                      <View key={m.id} style={{ backgroundColor: '#ffffff', borderRadius: 8, padding: 14, marginTop: 8, borderColor: '#fecdd3', borderWidth: 1 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                          <View style={{ flex: 1, minWidth: 220 }}>
                            <Text style={{ fontWeight: '700', fontSize: 14, color: '#1e293b' }}>
                              {m.team_a_name || m.team_a_id} vs {m.team_b_name || m.team_b_id} (Match #{m.id})
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
                              <Ionicons name="calendar-outline" size={12} color="#64748b" />
                              <Text style={{ color: '#64748b', fontSize: 12 }}>
                                {m.match_date} at {m.match_time || '09:30 AM'}
                              </Text>
                              <Ionicons name="location-outline" size={12} color="#64748b" />
                              <Text style={{ color: '#64748b', fontSize: 12 }}>
                                {m.venue || 'District Stadium'}
                              </Text>
                            </View>
                            <Text style={{ color: '#9f1239', fontSize: 12, fontWeight: '600', marginTop: 4 }}>
                              Requested by: {m.umpire_postponement_request?.umpire_name || 'Assigned Umpire'}
                            </Text>
                            <Text style={{ color: '#881337', fontSize: 12, fontStyle: 'italic', marginTop: 1 }}>
                              Reason: "{m.umpire_postponement_request?.reason}"
                            </Text>
                          </View>
                          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                            <TouchableOpacity
                              style={{ backgroundColor: '#16a34a', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 5 }}
                              onPress={() => handleReviewUmpirePostponement(m.id, 'APPROVE')}
                              activeOpacity={0.8}
                            >
                              <Ionicons name="checkmark" size={13} color="#ffffff" />
                              <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 12 }}>Approve & Postpone</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={{ backgroundColor: '#dc2626', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 5 }}
                              onPress={() => handleReviewUmpirePostponement(m.id, 'REJECT')}
                              activeOpacity={0.8}
                            >
                              <Ionicons name="close" size={13} color="#ffffff" />
                              <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 12 }}>Reject</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                {/* 2. FIVE DISTINCT SECTOR HUB CARDS (2-column compact grid on mobile) */}
                <View style={[styles.overviewHubsGrid, { flexDirection: 'row', flexWrap: 'wrap', gap: isDesktop ? 16 : 10 }]}>
                  {/* Hub 0: Player Registrations */}
                  <TouchableOpacity
                    style={[
                      styles.overviewHubCard,
                      styles.hubBorderEmerald,
                      !isDesktop && { flexGrow: 1, flexShrink: 0, flexBasis: '47%', minWidth: 0, padding: 12 }
                    ]}
                    onPress={() => setActiveTab('users')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.hubHeaderRow}>
                      <Text style={[styles.hubCardTitle, { marginTop: 0, flex: 1 }, !isDesktop && { fontSize: 12 }]} numberOfLines={2}>Player Registrations</Text>
                      <View style={[styles.hubIconBox, { backgroundColor: '#10b981' }, !isDesktop && { width: 30, height: 30, borderRadius: 8 }]}>
                        <Ionicons name="person-add" size={!isDesktop ? 15 : 18} color="#ffffff" />
                      </View>
                    </View>
                    <Text style={[styles.hubCardBigCount, !isDesktop && { fontSize: 22, marginVertical: 4 }]}>{approvedPlayersCount}</Text>
                    <Text style={[styles.hubFooterLinkEmerald, !isDesktop && { fontSize: 10.5 }]} numberOfLines={1}>Open Player Registration →</Text>
                  </TouchableOpacity>

                  {/* Hub 1: Teams & Clubs (Emerald) */}
                  <TouchableOpacity
                    style={[
                      styles.overviewHubCard,
                      styles.hubBorderEmerald,
                      !isDesktop && { flexGrow: 1, flexShrink: 0, flexBasis: '47%', minWidth: 0, padding: 12 }
                    ]}
                    onPress={() => setActiveTab('teams')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.hubHeaderRow}>
                      <Text style={[styles.hubCardTitle, { marginTop: 0, flex: 1 }, !isDesktop && { fontSize: 12 }]} numberOfLines={2}>Registered Clubs</Text>
                      <View style={[styles.hubIconBox, { backgroundColor: '#059669' }, !isDesktop && { width: 30, height: 30, borderRadius: 8 }]}>
                        <Ionicons name="shield-checkmark" size={!isDesktop ? 15 : 18} color="#ffffff" />
                      </View>
                    </View>
                    <Text style={[styles.hubCardBigCount, !isDesktop && { fontSize: 22, marginVertical: 4 }]}>{teamApproved}</Text>
                    <Text style={[styles.hubFooterLinkEmerald, !isDesktop && { fontSize: 10.5 }]} numberOfLines={1}>Open Team Registry →</Text>
                  </TouchableOpacity>

                  {/* Hub 2: Match Scorers (Royal Violet) */}
                  <TouchableOpacity
                    style={[
                      styles.overviewHubCard,
                      styles.hubBorderViolet,
                      !isDesktop && { flexGrow: 1, flexShrink: 0, flexBasis: '47%', minWidth: 0, padding: 12 }
                    ]}
                    onPress={() => setActiveTab('scorers')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.hubHeaderRow}>
                      <Text style={[styles.hubCardTitle, { marginTop: 0, flex: 1 }, !isDesktop && { fontSize: 12 }]} numberOfLines={2}>Scorer Guild</Text>
                      <View style={[styles.hubIconBox, { backgroundColor: '#4f46e5' }, !isDesktop && { width: 30, height: 30, borderRadius: 8 }]}>
                        <Ionicons name="clipboard" size={!isDesktop ? 15 : 18} color="#ffffff" />
                      </View>
                    </View>
                    <Text style={[styles.hubCardBigCount, !isDesktop && { fontSize: 22, marginVertical: 4 }]}>{scorerApproved}</Text>
                    <Text style={[styles.hubFooterLinkViolet, !isDesktop && { fontSize: 10.5 }]} numberOfLines={1}>Manage Scorer Cadre →</Text>
                  </TouchableOpacity>

                  {/* Hub 3: Umpires (Ocean Sapphire Cyan) */}
                  <TouchableOpacity
                    style={[
                      styles.overviewHubCard,
                      styles.hubBorderCyan,
                      !isDesktop && { flexGrow: 1, flexShrink: 0, flexBasis: '47%', minWidth: 0, padding: 12 }
                    ]}
                    onPress={() => setActiveTab('umpires')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.hubHeaderRow}>
                      <Text style={[styles.hubCardTitle, { marginTop: 0, flex: 1 }, !isDesktop && { fontSize: 12 }]} numberOfLines={2}>Umpire Cadre</Text>
                      <View style={[styles.hubIconBox, { backgroundColor: '#0284c7' }, !isDesktop && { width: 30, height: 30, borderRadius: 8 }]}>
                        <MaterialCommunityIcons name="scale-balance" size={!isDesktop ? 15 : 18} color="#ffffff" />
                      </View>
                    </View>
                    <Text style={[styles.hubCardBigCount, !isDesktop && { fontSize: 22, marginVertical: 4 }]}>{umpireApproved}</Text>
                    <Text style={[styles.hubFooterLinkCyan, !isDesktop && { fontSize: 10.5 }]} numberOfLines={1}>Accredit Umpires →</Text>
                  </TouchableOpacity>

                  {/* Hub 4: Completed Matches (Flame Orange) */}
                  <TouchableOpacity
                    style={[
                      styles.overviewHubCard,
                      styles.hubBorderOrange,
                      !isDesktop && { flexGrow: 1, flexShrink: 0, flexBasis: '47%', minWidth: 0, padding: 12 }
                    ]}
                    onPress={() => {
                      setMatchFilter('COMPLETED');
                      setActiveTab('schedules');
                    }}
                    activeOpacity={0.85}
                  >
                    <View style={styles.hubHeaderRow}>
                      <Text style={[styles.hubCardTitle, { marginTop: 0, flex: 1 }, !isDesktop && { fontSize: 12 }]} numberOfLines={2}>Completed Matches</Text>
                      <View style={[styles.hubIconBox, { backgroundColor: '#ea580c' }, !isDesktop && { width: 30, height: 30, borderRadius: 8 }]}>
                        <Ionicons name="checkmark-done" size={!isDesktop ? 15 : 18} color="#ffffff" />
                      </View>
                    </View>
                    <Text style={[styles.hubCardBigCount, !isDesktop && { fontSize: 22, marginVertical: 4 }]}>{completedMatchesCount}</Text>
                    <Text style={[styles.hubFooterLinkOrange, !isDesktop && { fontSize: 10.5 }]} numberOfLines={1}>View Completed Matches →</Text>
                  </TouchableOpacity>
                </View>

                {/* 3. TWO-COLUMN INTERACTIVE MATRIX (Activity Feed + Donut Analytics) */}
                <View style={[styles.overviewTwoColRow, { flexDirection: isDesktop ? 'row' : 'column' }]}>
                  {/* Left Column: Live Recent Registry Submissions */}
                  <View style={[styles.whiteItemCard, { flex: 1.2 }]}>
                    <View style={styles.overviewSectionHeaderRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name="clipboard-outline" size={18} color="#4f46e5" />
                        <View>
                          <Text style={styles.overviewSectionTitle}>Live District Submissions Stream</Text>
                          <Text style={styles.overviewSectionSubtitle}>Real-time application feed across clubs & officials</Text>
                        </View>
                      </View>
                      <View style={styles.badgeCategoryIndigo}>
                        <Text style={styles.badgeCategoryIndigoText}>LATEST ENTRIES</Text>
                      </View>
                    </View>

                    <View style={{ gap: 10, marginTop: 14 }}>
                      {latestEntries.length === 0 ? (
                        <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                          <Ionicons name="document-text-outline" size={28} color="#94a3b8" />
                          <Text style={{ fontSize: 13, color: '#64748b', marginTop: 6, fontWeight: '600' }}>
                            No submissions recorded in database yet.
                          </Text>
                        </View>
                      ) : (
                        latestEntries.map((entry) => {
                          const isApproved = entry.status === 'APPROVED';
                          const isRejected = entry.status === 'REJECTED';
                          const dotColor = isApproved ? '#059669' : isRejected ? '#dc2626' : '#f59e0b';
                          const badgeStyle = isApproved
                            ? styles.badgeCategoryEmerald
                            : isRejected
                              ? styles.badgeCategoryAmber
                              : styles.badgeCategoryPurple;
                          const badgeTextStyle = isApproved
                            ? styles.badgeCategoryEmeraldText
                            : isRejected
                              ? styles.badgeCategoryAmberText
                              : styles.badgeCategoryPurpleText;
                          const btnStyle = entry.tab === 'scorers'
                            ? styles.btnActionViewViolet
                            : entry.tab === 'umpires'
                              ? styles.btnActionViewCyan
                              : styles.btnActionViewEmerald;
                          const btnTextStyle = entry.tab === 'scorers'
                            ? styles.btnActionViewVioletText
                            : entry.tab === 'umpires'
                              ? styles.btnActionViewCyanText
                              : styles.btnActionViewEmeraldText;

                          return (
                            <View key={entry.id} style={styles.overviewActivityRow}>
                              <View style={[styles.overviewActivityDot, { backgroundColor: dotColor }]} />
                              <View style={{ flex: 1 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <Text style={styles.overviewActivityName}>{entry.name}</Text>
                                  <View style={badgeStyle}>
                                    <Text style={badgeTextStyle}>
                                      {entry.category} • {entry.status}
                                    </Text>
                                  </View>
                                </View>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                                  <Text style={styles.overviewActivitySub}>{entry.subtitle}</Text>
                                  {Boolean(entry.phone) && (
                                    <>
                                      <Ionicons name="call-outline" size={11} color="#64748b" />
                                      <Text style={styles.overviewActivitySub}>{entry.phone}</Text>
                                    </>
                                  )}
                                </View>
                              </View>
                              <TouchableOpacity
                                style={btnStyle}
                                onPress={() => setActiveTab(entry.tab)}
                              >
                                <Text style={btnTextStyle}>{entry.tab === 'umpires' ? 'Inspect' : 'Review'}</Text>
                              </TouchableOpacity>
                            </View>
                          );
                        })
                      )}
                    </View>
                  </View>

                  {/* Right Column: District Accreditation Gauge (Teams, Players, Scorers, Umpires, Completed Matches) */}
                  <View style={[styles.whiteItemCard, styles.donutCardAlign, { flex: 1 }]}>
                    <View style={styles.overviewSectionHeaderRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name="pie-chart-outline" size={18} color="#0284c7" />
                        <View>
                          <Text style={styles.overviewSectionTitle}>District Accreditation Gauge</Text>
                          <Text style={styles.overviewSectionSubtitle}>
                            Teams, Players, Scorers, Umpires & Completed Matches
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Donut Chart */}
                    <View style={styles.donutWrapper}>
                      <View
                        style={[
                          styles.donutOuterRing,
                          !isDesktop && { width: 140, height: 140, borderRadius: 70 },
                          Platform.OS === 'web'
                            ? ({
                              background: registryChart.conicGradient,
                              backgroundImage: registryChart.conicGradient
                            } as any)
                            : {
                              borderWidth: 10,
                              borderColor: '#2563eb',
                              borderTopColor: '#10b981',
                              borderRightColor: '#7c3aed',
                              borderBottomColor: '#f59e0b',
                              borderLeftColor: '#0284c7',
                              backgroundColor: '#ffffff'
                            }
                        ]}
                      >
                        <View style={[styles.donutHole, { backgroundColor: '#ffffff' }, !isDesktop && { width: 80, height: 80, borderRadius: 40 }]}>
                          <Text style={[styles.donutNumber, { color: '#0f172a' }, !isDesktop && { fontSize: 24 }]}>
                            {registryChart.total}
                          </Text>
                          <Text style={[styles.donutUnitLabel, { color: '#0284c7' }, !isDesktop && { fontSize: 8 }]}>
                            RECORDS
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Proportional Distribution Bar */}
                    <View style={styles.distributionBarWrapper}>
                      <View style={[styles.distributionBarTrack, { backgroundColor: '#f1f5f9' }]}>
                        {registryChart.items.map((it) =>
                          it.count > 0 ? (
                            <View
                              key={it.key}
                              style={[
                                styles.distributionBarSegment,
                                {
                                  width: `${Math.max(4, it.pct)}%`,
                                  backgroundColor: it.color
                                }
                              ]}
                            />
                          ) : null
                        )}
                      </View>
                    </View>

                    <View style={[styles.donutLegendRow, { flexWrap: 'wrap', justifyContent: 'center', gap: 10 }]}>
                      {registryChart.items.map((it) => (
                        <View key={it.key} style={styles.legendItem}>
                          <View style={[styles.legendDot, { backgroundColor: it.color }]} />
                          <Text style={[styles.legendText, { color: '#334155' }]}>
                            {it.label}: {it.count} ({registryChart.total > 0 ? it.pct : 0}%)
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                </View>
              </View>
            )}

            {/* ─────────────────────────────────────────────────────────────
              7. TAB CONTENT: NEWS & CONTENT MANAGEMENT
              ───────────────────────────────────────────────────────────── */}
            {activeTab === 'content' && (
              <View>
                {/* Header Box */}
                <View style={[styles.contentTopCard, { flexWrap: 'wrap', gap: 12 }]}>
                  <View style={[styles.contentTopLeft, { flex: 1, minWidth: 240 }]}>
                    <View style={styles.goldIconBox}>
                      <Ionicons name="newspaper" size={16} color="#92400e" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.contentTopTitle}>Official News, Circulars & Media Management</Text>
                      <Text style={styles.contentTopSub}>
                        Create, publish, and delete official tournament announcements, press releases, match reports, and circulars shown across the portal.
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={() => setShowHomePopupModal(true)}
                    activeOpacity={0.85}
                    style={{
                      backgroundColor: '#f59e0b',
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderRadius: 10,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      shadowColor: '#d97706',
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 0.25,
                      shadowRadius: 4,
                      elevation: 3
                    }}
                  >
                    <Ionicons name="megaphone" size={16} color="#0f172a" />
                    <Text style={{ color: '#0f172a', fontWeight: '900', fontSize: 13 }}>
                      Home Popup Alert
                    </Text>
                  </TouchableOpacity>
                </View>

                <HomePopupManagerModal
                  visible={showHomePopupModal}
                  onClose={() => setShowHomePopupModal(false)}
                />

                {/* Top Highlights Ticker Advertisements */}
                <View style={[styles.newsFormCard, { marginBottom: 18 }, !isDesktop && { padding: 14 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                      <View style={[styles.goldIconBox, { backgroundColor: '#fef3c7', flexShrink: 0 }]}>
                        <Ionicons name="megaphone-outline" size={16} color="#b45309" />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: isDesktop ? 15 : 14, fontWeight: '800', color: '#0f172a', flexShrink: 1 }}>
                          Top Highlights Advertisements
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <TouchableOpacity
                        onPress={() => {
                          setNewHighlightAdLang('TA');
                          setHighlightsAdError(null);
                          setHighlightsAdSuccess(null);
                        }}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: newHighlightAdLang === 'TA' ? '#d97706' : '#cbd5e1',
                          backgroundColor: newHighlightAdLang === 'TA' ? '#fef3c7' : '#ffffff',
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '800', color: newHighlightAdLang === 'TA' ? '#92400e' : '#475569' }}>
                          தமிழ் (Tamil)
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          if (isVoiceListening && voiceRecognitionRef.current) {
                            try { voiceRecognitionRef.current.stop(); } catch { }
                            setIsVoiceListening(false);
                          }
                          setNewHighlightAdLang('EN');
                          setHighlightsAdError(null);
                          setHighlightsAdSuccess(null);
                        }}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: newHighlightAdLang === 'EN' ? '#2563eb' : '#cbd5e1',
                          backgroundColor: newHighlightAdLang === 'EN' ? '#eff6ff' : '#ffffff',
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '800', color: newHighlightAdLang === 'EN' ? '#1e40af' : '#475569' }}>
                          English (EN)
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <TouchableOpacity
                        onPress={handleToggleVoiceInput}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 6,
                          backgroundColor: isVoiceListening ? '#fef2f2' : '#eef2ff',
                          borderWidth: 1,
                          borderColor: isVoiceListening ? '#dc2626' : '#6366f1',
                        }}
                      >
                        <Ionicons
                          name={isVoiceListening ? 'mic' : 'mic-outline'}
                          size={14}
                          color={isVoiceListening ? '#dc2626' : '#4338ca'}
                        />
                        <Text style={{ fontSize: 11, fontWeight: '800', color: isVoiceListening ? '#dc2626' : '#3730a3' }}>
                          {isVoiceListening
                            ? 'Listening... (Stop)'
                            : newHighlightAdLang === 'TA' ? 'Speak Tamil (Mic)' : 'Speak English (Mic)'}
                        </Text>
                      </TouchableOpacity>
                      {newHighlightAdLang === 'TA' && (
                        <TouchableOpacity
                          onPress={() => setShowTamilKeyboard(prev => !prev)}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 6,
                            backgroundColor: showTamilKeyboard ? '#fef3c7' : '#f1f5f9',
                            borderWidth: 1,
                            borderColor: showTamilKeyboard ? '#f59e0b' : '#cbd5e1',
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#92400e' }}>
                            ⌨️ {showTamilKeyboard ? 'Hide Tamil Keyboard' : 'Show Tamil Keyboard'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>

                  <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 10, marginBottom: 10 }}>
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <TextInput
                        value={newHighlightAdText}
                        onChangeText={(txt) => {
                          setNewHighlightAdText(txt);
                          if (highlightsAdError) setHighlightsAdError(null);
                          if (highlightsAdSuccess) setHighlightsAdSuccess(null);
                        }}
                        placeholder={newHighlightAdLang === 'TA' ? 'தமிழில் விளம்பர வாசகத்தை உள்ளிடவும் அல்லது Mic அழுத்தவும்...' : 'Enter English text or tap Mic to speak...'}
                        placeholderTextColor="#94a3b8"
                        {...(Platform.OS === 'web' ? ({ lang: newHighlightAdLang === 'TA' ? 'ta' : 'en' } as any) : {})}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          borderWidth: 1,
                          borderColor: isVoiceListening ? '#dc2626' : (highlightsAdError ? '#ef4444' : '#cbd5e1'),
                          borderRadius: 8,
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          fontSize: 13,
                          color: '#0f172a',
                          backgroundColor: '#ffffff',
                        }}
                      />
                      <TouchableOpacity
                        onPress={handleToggleVoiceInput}
                        accessibilityLabel="Voice to Text Microphone"
                        style={{
                          width: 42,
                          height: 42,
                          borderRadius: 8,
                          backgroundColor: isVoiceListening ? '#dc2626' : '#0e184e',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Ionicons
                          name={isVoiceListening ? 'stop-circle-outline' : 'mic'}
                          size={20}
                          color="#ffffff"
                        />
                      </TouchableOpacity>
                    </View>
                    <TouchableOpacity
                      disabled={isSavingHighlightsAds || !newHighlightAdText.trim()}
                      onPress={async () => {
                        const txt = newHighlightAdText.trim();
                        if (!txt) return;
                        setHighlightsAdError(null);
                        setHighlightsAdSuccess(null);

                        const hasTamil = /[\u0B80-\u0BFF]/.test(txt);
                        const hasEnglish = /[A-Za-z]/.test(txt);
                        if (newHighlightAdLang === 'TA' && !hasTamil) {
                          setHighlightsAdError('Tamil mode requires Tamil script characters (தமிழ் எழுத்துக்கள் தேவை). Use the Tamil Keyboard below or switch to English (EN).');
                          return;
                        }
                        if (newHighlightAdLang === 'EN' && (hasTamil || !hasEnglish)) {
                          setHighlightsAdError('English mode only accepts English text (no Tamil characters). Switch to தமிழ் (Tamil) for Tamil ads.');
                          return;
                        }

                        let computedExpiresAt: string | null = null;
                        if (newHighlightExpiresDate.trim()) {
                          const timePart = newHighlightExpiresTime.trim() || '23:59';
                          const candidate = new Date(`${newHighlightExpiresDate.trim()}T${timePart}:00`);
                          if (Number.isNaN(candidate.getTime())) {
                            setHighlightsAdError('Invalid expiry date or time.');
                            return;
                          }
                          if (candidate.getTime() <= Date.now()) {
                            setHighlightsAdError('Please select a future date & time (previous date/time is not allowed).');
                            return;
                          }
                          computedExpiresAt = candidate.toISOString();
                        }

                        const next = editingHighlightAdId
                          ? highlightsAds.map(item =>
                            item.id === editingHighlightAdId
                              ? { ...item, lang: newHighlightAdLang, text: txt, expiresAt: computedExpiresAt }
                              : item
                          )
                          : [
                            ...highlightsAds,
                            { id: `ad-${Date.now()}`, lang: newHighlightAdLang, text: txt, active: true, expiresAt: computedExpiresAt },
                          ];
                        setIsSavingHighlightsAds(true);
                        try {
                          const res = await adminApi.updateHighlightsAds(next);
                          if (res?.success) {
                            setHighlightsAds(res.ads || next);
                            setNewHighlightAdText('');
                            setEditingHighlightAdId(null);
                            setNewHighlightExpiresDate('');
                            setNewHighlightExpiresTime('');
                            setHighlightsAdSuccess(editingHighlightAdId ? 'Advertisement updated and saved.' : 'Advertisement added and saved to database.');
                          } else {
                            setHighlightsAdError(res?.error || res?.message || 'Failed to save advertisement.');
                          }
                        } catch (err: any) {
                          setHighlightsAdError(err?.message || 'Failed to save advertisement. Please ensure the backend server is restarted.');
                        } finally {
                          setIsSavingHighlightsAds(false);
                        }
                      }}
                      style={{
                        backgroundColor: !newHighlightAdText.trim() ? '#cbd5e1' : '#0e184e',
                        paddingHorizontal: 16,
                        paddingVertical: 10,
                        borderRadius: 8,
                        justifyContent: 'center',
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 13 }}>
                        {isSavingHighlightsAds ? 'Saving...' : editingHighlightAdId ? 'Save Changes' : '+ Add & Save'}
                      </Text>
                    </TouchableOpacity>
                    {editingHighlightAdId && (
                      <TouchableOpacity
                        onPress={() => {
                          setEditingHighlightAdId(null);
                          setNewHighlightAdText('');
                          setNewHighlightExpiresDate('');
                          setNewHighlightExpiresTime('');
                          setHighlightsAdError(null);
                        }}
                        style={{
                          backgroundColor: '#e2e8f0',
                          paddingHorizontal: 14,
                          paddingVertical: 10,
                          borderRadius: 8,
                          justifyContent: 'center',
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ color: '#334155', fontWeight: '700', fontSize: 12.5 }}>Cancel</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Duration / Expiry Date & Time Picker (Future only) */}
                  {(() => {
                    const nowObj = new Date();
                    const todayIso = `${nowObj.getFullYear()}-${String(nowObj.getMonth() + 1).padStart(2, '0')}-${String(nowObj.getDate()).padStart(2, '0')}`;
                    const nowTimeStr = `${String(nowObj.getHours()).padStart(2, '0')}:${String(nowObj.getMinutes()).padStart(2, '0')}`;
                    const minTimeForToday = newHighlightExpiresDate === todayIso ? nowTimeStr : undefined;
                    return (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 10, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#f8fafc', borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0' }}>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>
                          ⏱️ Display Duration Until:
                        </Text>
                        {Platform.OS === 'web' ? (
                          <>
                            <input
                              type="date"
                              min={todayIso}
                              value={newHighlightExpiresDate}
                              onChange={(e: any) => {
                                setNewHighlightExpiresDate(e.target.value);
                                if (highlightsAdError) setHighlightsAdError(null);
                              }}
                              style={{
                                height: 32,
                                padding: '0 8px',
                                borderRadius: 6,
                                border: '1px solid #cbd5e1',
                                fontSize: 12,
                                color: '#0f172a',
                                backgroundColor: '#ffffff'
                              }}
                            />
                            <input
                              type="time"
                              min={minTimeForToday}
                              value={newHighlightExpiresTime}
                              onChange={(e: any) => {
                                setNewHighlightExpiresTime(e.target.value);
                                if (highlightsAdError) setHighlightsAdError(null);
                              }}
                              style={{
                                height: 32,
                                padding: '0 8px',
                                borderRadius: 6,
                                border: '1px solid #cbd5e1',
                                fontSize: 12,
                                color: '#0f172a',
                                backgroundColor: '#ffffff'
                              }}
                            />
                          </>
                        ) : (
                          <>
                            <TextInput
                              value={newHighlightExpiresDate}
                              onChangeText={setNewHighlightExpiresDate}
                              placeholder="YYYY-MM-DD"
                              placeholderTextColor="#94a3b8"
                              style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, width: 110, backgroundColor: '#ffffff' }}
                            />
                            <TextInput
                              value={newHighlightExpiresTime}
                              onChangeText={setNewHighlightExpiresTime}
                              placeholder="HH:MM"
                              placeholderTextColor="#94a3b8"
                              style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, width: 80, backgroundColor: '#ffffff' }}
                            />
                          </>
                        )}
                        {(newHighlightExpiresDate || newHighlightExpiresTime) ? (
                          <TouchableOpacity
                            onPress={() => {
                              setNewHighlightExpiresDate('');
                              setNewHighlightExpiresTime('');
                            }}
                            style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: '#e2e8f0' }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569' }}>Clear (Always Active)</Text>
                          </TouchableOpacity>
                        ) : (
                          <Text style={{ fontSize: 11.5, color: '#64748b' }}>Always Active (leave blank for no expiry)</Text>
                        )}
                      </View>
                    );
                  })()}

                  {highlightsAdError && (
                    <View style={{ backgroundColor: '#fef2f2', borderColor: '#fecaca', borderWidth: 1, borderRadius: 8, padding: 10, marginBottom: 10 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#b91c1c' }}>⚠️ {highlightsAdError}</Text>
                    </View>
                  )}
                  {highlightsAdSuccess && (
                    <View style={{ backgroundColor: '#f0fdf4', borderColor: '#bbf7d0', borderWidth: 1, borderRadius: 8, padding: 10, marginBottom: 10 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#15803d' }}>✓ {highlightsAdSuccess}</Text>
                    </View>
                  )}

                  {newHighlightAdLang === 'TA' && showTamilKeyboard && (
                    <View style={{ backgroundColor: '#fffbeb', borderColor: '#fde68a', borderWidth: 1, borderRadius: 8, padding: 10, marginBottom: 12 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#92400e' }}>
                          தமிழ் விசைப்பலகை (On-Screen Tamil Keyboard)
                        </Text>
                        <TouchableOpacity
                          onPress={handleToggleVoiceInput}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderRadius: 999,
                            backgroundColor: isVoiceListening ? '#dc2626' : '#ffffff',
                            borderWidth: 1,
                            borderColor: isVoiceListening ? '#dc2626' : '#f59e0b',
                          }}
                        >
                          <Ionicons name="mic" size={12} color={isVoiceListening ? '#ffffff' : '#b45309'} />
                          <Text style={{ fontSize: 10.5, fontWeight: '800', color: isVoiceListening ? '#ffffff' : '#92400e' }}>
                            {isVoiceListening ? 'Listening...' : 'Voice to Text'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                        {[
                          'அ', 'ஆ', 'இ', 'ஈ', 'உ', 'ஊ', 'எ', 'ஏ', 'ஐ', 'ஒ', 'ஓ', 'ஔ', 'ஃ',
                          'க', 'ங', 'ச', 'ஞ', 'ட', 'ண', 'த', 'ந', 'ப', 'ம', 'ய', 'ர', 'ல', 'வ', 'ழ', 'ள', 'ற', 'ன',
                          'ா', 'ி', 'ீ', 'ு', 'ூ', 'ெ', 'ே', 'ை', 'ொ', 'ோ', 'ௌ', '்'
                        ].map((ch) => (
                          <TouchableOpacity
                            key={ch}
                            onPress={() => {
                              setNewHighlightAdText(prev => prev + ch);
                              if (highlightsAdError) setHighlightsAdError(null);
                            }}
                            style={{
                              minWidth: 28,
                              height: 28,
                              paddingHorizontal: 6,
                              borderRadius: 5,
                              backgroundColor: '#ffffff',
                              borderWidth: 1,
                              borderColor: '#fcd34d',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>{ch}</Text>
                          </TouchableOpacity>
                        ))}
                        <TouchableOpacity
                          onPress={() => setNewHighlightAdText(prev => prev + ' ')}
                          style={{
                            paddingHorizontal: 10,
                            height: 28,
                            borderRadius: 5,
                            backgroundColor: '#fef3c7',
                            borderWidth: 1,
                            borderColor: '#f59e0b',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '800', color: '#92400e' }}>Space</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => setNewHighlightAdText(prev => prev.slice(0, -1))}
                          style={{
                            paddingHorizontal: 10,
                            height: 28,
                            borderRadius: 5,
                            backgroundColor: '#fee2e2',
                            borderWidth: 1,
                            borderColor: '#fca5a5',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '800', color: '#b91c1c' }}>⌫ Back</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {highlightsAds.map((ad) => {
                    const expDate = ad.expiresAt ? new Date(ad.expiresAt) : null;
                    const isExpired = expDate ? expDate.getTime() <= Date.now() : false;
                    return (
                      <View
                        key={ad.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 8,
                          paddingVertical: 8,
                          paddingHorizontal: 10,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: editingHighlightAdId === ad.id ? '#0284c7' : '#e2e8f0',
                          backgroundColor: editingHighlightAdId === ad.id ? '#f0f9ff' : ad.active ? '#ffffff' : '#f8fafc',
                          marginBottom: 8,
                        }}
                      >
                        <View style={{
                          backgroundColor: ad.lang === 'TA' ? '#fef3c7' : '#eff6ff',
                          borderColor: ad.lang === 'TA' ? '#fde68a' : '#bfdbfe',
                          borderWidth: 1,
                          borderRadius: 5,
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                        }}>
                          <Text style={{ fontSize: 10.5, fontWeight: '800', color: ad.lang === 'TA' ? '#92400e' : '#1e40af' }}>
                            {ad.lang === 'TA' ? 'தமிழ்' : 'EN'}
                          </Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 180 }}>
                          <Text style={{ fontSize: 12.5, color: ad.active && !isExpired ? '#0f172a' : '#94a3b8', fontWeight: '600' }}>
                            {ad.text}
                          </Text>
                          <Text style={{ fontSize: 10.5, color: isExpired ? '#dc2626' : '#64748b', marginTop: 2 }}>
                            {expDate
                              ? (isExpired ? `Expired (${expDate.toLocaleString()})` : `Until: ${expDate.toLocaleString()}`)
                              : 'Always Active'}
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => {
                            setEditingHighlightAdId(ad.id);
                            setNewHighlightAdLang(ad.lang);
                            setNewHighlightAdText(ad.text);
                            setHighlightsAdError(null);
                            setHighlightsAdSuccess(null);
                            if (ad.expiresAt) {
                              const d = new Date(ad.expiresAt);
                              if (!Number.isNaN(d.getTime())) {
                                setNewHighlightExpiresDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
                                setNewHighlightExpiresTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
                              }
                            } else {
                              setNewHighlightExpiresDate('');
                              setNewHighlightExpiresTime('');
                            }
                          }}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 6,
                            backgroundColor: '#e0f2fe',
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '800', color: '#0369a1' }}>Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={async () => {
                            const next = highlightsAds.map(item =>
                              item.id === ad.id ? { ...item, active: !item.active } : item
                            );
                            setHighlightsAds(next);
                            await adminApi.updateHighlightsAds(next).catch(() => { });
                          }}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 6,
                            backgroundColor: ad.active ? '#dcfce7' : '#e2e8f0',
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '800', color: ad.active ? '#166534' : '#475569' }}>
                            {ad.active ? 'Active' : 'Paused'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={async () => {
                            const next = highlightsAds.filter(item => item.id !== ad.id);
                            setHighlightsAds(next);
                            if (editingHighlightAdId === ad.id) {
                              setEditingHighlightAdId(null);
                              setNewHighlightAdText('');
                            }
                            await adminApi.updateHighlightsAds(next).catch(() => { });
                          }}
                          style={{ padding: 6 }}
                        >
                          <Ionicons name="trash-outline" size={16} color="#ef4444" />
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>

                {/* Publish Form Box */}
                <View style={[styles.newsFormCard, !isDesktop && { padding: 14 }]}>
                  <View style={styles.newsFormHeader}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                      <Ionicons name="create-outline" size={16} color="#0f172a" style={{ flexShrink: 0 }} />
                      <Text style={[styles.newsFormTitle, !isDesktop && { fontSize: 14 }]}>Publish Official Article or Notice</Text>
                    </View>
                  </View>

                  <View style={[styles.formRow, !isDesktop && { flexDirection: 'column', gap: 12 }]}>
                    <View style={[styles.formGroup, !isDesktop && { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%', minWidth: 0 }]}>
                      <Text style={styles.formLabel}>Article / Notice Title *</Text>
                      <TextInput
                        style={styles.formInput}
                        value={newNewsTitle}
                        onChangeText={setNewNewsTitle}
                        placeholder="e.g. Under-19 District Selection Trials Announced"
                        placeholderTextColor="#94a3b8"
                      />
                    </View>

                    <View style={[styles.formGroup, !isDesktop && { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%', minWidth: 0 }]}>
                      <Text style={styles.formLabel}>Category</Text>
                      <TextInput
                        style={styles.formInput}
                        value={newNewsCategory}
                        onChangeText={setNewNewsCategory}
                        placeholder="e.g. TOURNAMENT, ANNOUNCEMENT"
                        placeholderTextColor="#94a3b8"
                      />
                    </View>

                    <View style={[styles.formGroup, !isDesktop && { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%', minWidth: 0 }]}>
                      <Text style={styles.formLabel}>Author / Department</Text>
                      <TextInput
                        style={styles.formInput}
                        value={newNewsAuthor}
                        onChangeText={setNewNewsAuthor}
                        placeholder="e.g. CFVD Secretariat"
                        placeholderTextColor="#94a3b8"
                      />
                    </View>
                  </View>

                  <TouchableOpacity style={[styles.btnPublishNews, { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }]} onPress={handlePublishNews} activeOpacity={0.8}>
                    <Ionicons name="send" size={14} color="#ffffff" />
                    <Text style={styles.btnPublishNewsText}>Dispatch & Publish Notice</Text>
                  </TouchableOpacity>
                </View>

                {/* Published News List */}
                <View style={styles.newsListContainer}>
                  <Text style={styles.sectionHeading}>Published Official Notices ({newsList.length})</Text>
                  {newsList.length === 0 ? (
                    <View style={{ padding: 24, alignItems: 'center' }}>
                      <Text style={{ color: '#64748b' }}>No official notices published yet.</Text>
                    </View>
                  ) : (
                    newsList.map((n: any) => (
                      <View key={n.id || n._id} style={styles.newsItemRow}>
                        <View style={styles.newsItemTextCol}>
                          <Text style={styles.newsItemTitle}>{n.title}</Text>
                          <Text style={styles.newsItemMeta}>
                            <Text style={{ fontWeight: '700', color: '#1e293b' }}>Category: </Text>
                            {n.category} • <Text style={{ fontWeight: '700', color: '#1e293b' }}>Author: </Text>
                            {n.author} • {n.createdAt || n.published_at ? new Date(n.createdAt || n.published_at).toLocaleDateString() : 'Live'}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={[styles.btnDeleteNews, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                          onPress={() => handleDeleteNews(n.id || n._id)}
                          activeOpacity={0.8}
                        >
                          <Ionicons name="trash-outline" size={12} color="#dc2626" />
                          <Text style={styles.btnDeleteNewsText}>Delete</Text>
                        </TouchableOpacity>
                      </View>
                    ))
                  )}
                </View>
              </View>
            )}

            {/* ─────────────────────────────────────────────────────────────
              8. TAB CONTENT: MATCH SCHEDULES MANAGEMENT (Distinct Vibrant Styling)
              ───────────────────────────────────────────────────────────── */}
            {activeTab === 'schedules' && (
              <View>
                {/* TOP TWO SIDE-BY-SIDE HIGHLIGHT CARDS FOR SCHEDULES */}
                <View style={[styles.highlightCardsRow, { flexDirection: isDesktop ? 'row' : 'column' }]}>
                  {/* Left Card: Match Schedules Stats */}
                  <View style={styles.schedulesStatCard}>
                    <View style={styles.statCardHeader}>
                      <View style={styles.schedulesIconBox}>
                        <MaterialCommunityIcons name="cricket" size={16} color="#ea580c" />
                      </View>
                      <View>
                        <Text style={styles.schedulesStatCardTitle}>Match Schedules & Upcoming Tracking</Text>
                        <Text style={styles.schedulesStatCardTag}>CHAMPIONSHIP OPERATIONS</Text>
                      </View>
                    </View>
                    <Text style={styles.schedulesStatCardSubtitle}>
                      Real-time championship fixtures, upcoming matches, venue allocations, and accredited scorer appointments.
                    </Text>

                    {/* Responsive Donut Pie Chart & Legend */}
                    {(() => {
                      const totalMatches = matchesList.length;
                      const radius = 38;
                      const circumference = 2 * Math.PI * radius; // ~238.76

                      const slices = [
                        { count: upcomingMatchesCount, color: '#6366f1', label: 'Upcoming' },
                        { count: scheduledMatchesCount, color: '#0284c7', label: 'Scheduled' },
                        { count: completedMatchesCount, color: '#10b981', label: 'Completed' },
                        { count: postponedMatchesCount, color: '#f59e0b', label: 'Postponed' },
                        { count: cancelledMatchesCount, color: '#64748b', label: 'Cancelled' }
                      ].filter(s => s.count > 0);

                      let accumulatedOffset = 0;

                      return (
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, marginTop: 14 }}>
                          {/* Left: SVG Donut Chart */}
                          <View style={{ alignItems: 'center', justifyContent: 'center', width: 120, height: 120, alignSelf: 'center' }}>
                            <Svg width={120} height={120} viewBox="0 0 120 120">
                              <G transform="rotate(-90 60 60)">
                                {/* Background Ring */}
                                <Circle
                                  cx={60}
                                  cy={60}
                                  r={radius}
                                  stroke="#e2e8f0"
                                  strokeWidth={16}
                                  fill="none"
                                />
                                {totalMatches > 0 && slices.map((slice, idx) => {
                                  const strokeDash = (slice.count / totalMatches) * circumference;
                                  const offset = accumulatedOffset;
                                  accumulatedOffset += strokeDash;
                                  return (
                                    <Circle
                                      key={idx}
                                      cx={60}
                                      cy={60}
                                      r={radius}
                                      stroke={slice.color}
                                      strokeWidth={16}
                                      strokeDasharray={`${strokeDash} ${circumference}`}
                                      strokeDashoffset={-offset}
                                      strokeLinecap="round"
                                      fill="none"
                                    />
                                  );
                                })}
                              </G>
                              {/* Center Count */}
                              <SvgText
                                x={60}
                                y={57}
                                textAnchor="middle"
                                fill="#0f172a"
                                fontSize="18"
                                fontWeight="900"
                              >
                                {totalMatches}
                              </SvgText>
                              <SvgText
                                x={60}
                                y={71}
                                textAnchor="middle"
                                fill="#94a3b8"
                                fontSize="8"
                                fontWeight="800"
                              >
                                MATCHES
                              </SvgText>
                            </Svg>
                          </View>

                          {/* Right: Status Pill Breakdown (Clickable Filters) */}
                          <View style={{ flex: 1, minWidth: 155, gap: 5 }}>
                            <TouchableOpacity
                              activeOpacity={0.75}
                              onPress={() => setMatchFilter(prev => prev === 'UPCOMING' ? 'all' : 'UPCOMING')}
                              style={[
                                styles.statRowPill,
                                { backgroundColor: '#eef2ff', borderColor: matchFilter === 'UPCOMING' ? '#4f46e5' : '#c7d2fe', borderWidth: matchFilter === 'UPCOMING' ? 2 : 1, marginVertical: 0, paddingVertical: 5 }
                              ]}
                            >
                              <View style={styles.pillLeftGroup}>
                                <View style={[styles.glowingDot, { backgroundColor: '#6366f1' }]} />
                                <Text style={[styles.statPillLabel, { color: '#4338ca', fontSize: 11 }]}>Upcoming</Text>
                              </View>
                              <Text style={[styles.statPillCount, { color: '#4f46e5', fontSize: 12 }]}>{upcomingMatchesCount}</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              activeOpacity={0.75}
                              onPress={() => setMatchFilter(prev => prev === 'SCHEDULED' ? 'all' : 'SCHEDULED')}
                              style={[
                                styles.statRowPill,
                                styles.schedulesPillScheduled,
                                { marginVertical: 0, paddingVertical: 5 },
                                matchFilter === 'SCHEDULED' && { borderWidth: 2, borderColor: '#0284c7' }
                              ]}
                            >
                              <View style={styles.pillLeftGroup}>
                                <View style={[styles.glowingDot, { backgroundColor: '#0284c7' }]} />
                                <Text style={[styles.statPillLabel, { color: '#0369a1', fontSize: 11 }]}>Scheduled</Text>
                              </View>
                              <Text style={[styles.statPillCount, { color: '#0284c7', fontSize: 12 }]}>{scheduledMatchesCount}</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              activeOpacity={0.75}
                              onPress={() => setMatchFilter(prev => prev === 'COMPLETED' ? 'all' : 'COMPLETED')}
                              style={[
                                styles.statRowPill,
                                styles.schedulesPillCompleted,
                                { marginVertical: 0, paddingVertical: 5 },
                                matchFilter === 'COMPLETED' && { borderWidth: 2, borderColor: '#059669' }
                              ]}
                            >
                              <View style={styles.pillLeftGroup}>
                                <View style={[styles.glowingDot, { backgroundColor: '#059669' }]} />
                                <Text style={[styles.statPillLabel, { color: '#065f46', fontSize: 11 }]}>Completed</Text>
                              </View>
                              <Text style={[styles.statPillCount, { color: '#059669', fontSize: 12 }]}>{completedMatchesCount}</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              activeOpacity={0.75}
                              onPress={() => setMatchFilter(prev => prev === 'POSTPONED' ? 'all' : 'POSTPONED')}
                              style={[
                                styles.statRowPill,
                                { backgroundColor: '#fef3c7', borderColor: matchFilter === 'POSTPONED' ? '#b45309' : '#f59e0b', borderWidth: matchFilter === 'POSTPONED' ? 2 : 1, marginVertical: 0, paddingVertical: 5 }
                              ]}
                            >
                              <View style={styles.pillLeftGroup}>
                                <View style={[styles.glowingDot, { backgroundColor: '#f59e0b' }]} />
                                <Text style={[styles.statPillLabel, { color: '#b45309', fontSize: 11 }]}>Postponed</Text>
                              </View>
                              <Text style={[styles.statPillCount, { color: '#b45309', fontSize: 12 }]}>{postponedMatchesCount}</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })()}
                  </View>

                  {/* Right Card: Quick Action & Logistics Overview */}
                  <View style={[styles.schedulesOpsCard, !isDesktop && { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%', height: 'auto', minHeight: 0, padding: 16 }]}>
                    <View style={styles.statCardHeader}>
                      <View style={styles.schedulesGoldIconBox}>
                        <Ionicons name="settings-outline" size={16} color="#b45309" />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.schedulesStatCardTitle}>Fixture Operations</Text>
                        <Text style={styles.schedulesOpsTag}>GOVERNANCE PORTAL</Text>
                      </View>
                    </View>
                    <Text style={styles.schedulesStatCardSubtitle}>
                      Schedule new official fixtures between approved teams, designate match venues, and assign certified scorers.
                    </Text>

                    <View style={{ marginTop: 14, gap: 10, width: '100%', flexGrow: 0, flexShrink: 0 }}>
                      <TouchableOpacity
                        style={[styles.btnScheduleGradient, { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexGrow: 0, flexShrink: 0, minHeight: 44, width: '100%' }]}
                        onPress={() => handleOpenScheduleModal()}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="add-circle-outline" size={16} color="#ffffff" />
                        <Text style={styles.btnScheduleGradientText}>Schedule New Match</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.btnScheduleGradient, { backgroundColor: '#fffbeb', borderColor: '#f59e0b', borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexGrow: 0, flexShrink: 0, minHeight: 44, width: '100%' }]}
                        onPress={() => handleOpenPostponeModal()}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="pause-circle-outline" size={16} color="#b45309" />
                        <Text style={[styles.btnScheduleGradientText, { color: '#b45309' }]}>Postpone a Match</Text>
                      </TouchableOpacity>

                      <View style={[styles.scheduleInfoBoxModern, { marginTop: 2, flexGrow: 0, flexShrink: 0, width: '100%' }]}>
                        <View style={styles.scheduleInfoRow}>
                          <Text style={styles.scheduleInfoLabel}>• Approved Teams Available:</Text>
                          <Text style={styles.scheduleInfoVal}>{availableTeams.length}</Text>
                        </View>
                        <View style={styles.scheduleInfoRow}>
                          <Text style={styles.scheduleInfoLabel}>• Venues Registered:</Text>
                          <Text style={styles.scheduleInfoVal}>{availableVenues.length}</Text>
                        </View>
                        <View style={styles.scheduleInfoRow}>
                          <Text style={styles.scheduleInfoLabel}>• Accredited Scorers & Officials:</Text>
                          <Text style={styles.scheduleInfoVal}>{officialsList.length}</Text>
                        </View>
                      </View>
                    </View>
                  </View>
                </View>

                {/* SEARCH & FILTER TOOLBAR */}
                <View style={[styles.filterToolbarCard, { position: 'relative', zIndex: 2000 }]}>
                  {/* Urgent Pending Postponements Banner in Schedules */}
                  {pendingPostponementCount > 0 && (
                    <View style={{ backgroundColor: '#fff1f2', borderColor: '#f43f5e', borderWidth: 1.5, borderRadius: 10, padding: 12, marginBottom: 12, width: '100%' }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Ionicons name="warning" size={15} color="#9f1239" />
                          <Text style={{ color: '#9f1239', fontWeight: '800', fontSize: 13 }}>
                            {pendingPostponementCount} Umpire Postponement Request(s) Awaiting Admin Decision
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={{ backgroundColor: '#e11d48', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 4 }}
                          onPress={() => setMatchFilter('REQUESTS')}
                        >
                          <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 11 }}>Filter Requests</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  <View style={[styles.filterControlsRow, { position: 'relative', zIndex: 2000 }, !isDesktop && { flexDirection: 'column', alignItems: 'stretch' }]}>
                    <View style={styles.searchBoxWrap}>
                      <Ionicons name="search" size={15} color="#64748b" style={{ marginRight: 8 }} />
                      <TextInput
                        style={styles.searchInput}
                        placeholder="Search fixtures by team name, venue, tournament, or ID..."
                        placeholderTextColor="#94a3b8"
                        value={matchSearchQuery}
                        onChangeText={setMatchSearchQuery}
                      />
                      {matchSearchQuery ? (
                        <TouchableOpacity onPress={() => setMatchSearchQuery('')}>
                          <Ionicons name="close" size={16} color="#94a3b8" />
                        </TouchableOpacity>
                      ) : null}
                    </View>

                    {/* Status Filter Dropdown Selector & Refresh */}
                    {(() => {
                      const matchFilterOptions = [
                        { key: 'all' as MatchFilterStatus, label: 'All Fixtures', count: scheduledMatchesCount + upcomingMatchesCount + completedMatchesCount, icon: 'clipboard-outline' as const, color: '#0f172a' },
                        ...(pendingPostponementCount > 0
                          ? [{ key: 'REQUESTS' as MatchFilterStatus, label: 'Postponement Requests', count: pendingPostponementCount, icon: 'warning-outline' as const, color: '#b91c1c' }]
                          : []),
                        { key: 'SCHEDULED' as MatchFilterStatus, label: 'Scheduled Fixtures', count: scheduledMatchesCount, icon: 'calendar-outline' as const, color: '#2563eb' },
                        { key: 'UPCOMING' as MatchFilterStatus, label: 'Upcoming Fixtures', count: upcomingMatchesCount, icon: 'time-outline' as const, color: '#4f46e5' },
                        { key: 'COMPLETED' as MatchFilterStatus, label: 'Completed Matches', count: completedMatchesCount, icon: 'checkmark-circle-outline' as const, color: '#16a34a' },
                        { key: 'CANCELLED' as MatchFilterStatus, label: 'Cancelled Fixtures', count: cancelledMatchesCount, icon: 'close-circle-outline' as const, color: '#64748b' },
                        { key: 'POSTPONED' as MatchFilterStatus, label: 'Postponed Matches', count: postponedMatchesCount, icon: 'pause-circle-outline' as const, color: '#d97706' },
                      ];
                      const activeMatchFilterOption = matchFilterOptions.find(o => o.key === matchFilter) || matchFilterOptions[0];

                      return (
                        <View style={[styles.filterRightActions, { position: 'relative', zIndex: 2000 }, !isDesktop && { width: '100%' }]}>
                          <View style={[isDesktop ? { width: 225, flexShrink: 0 } : { flex: 1, minWidth: 160 }, { position: 'relative', zIndex: 1000 }]}>
                            <TouchableOpacity
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                backgroundColor: '#ffffff',
                                borderWidth: 1.5,
                                borderColor: activeMatchFilterOption.color === '#0f172a' ? '#cbd5e1' : activeMatchFilterOption.color,
                                borderRadius: 8,
                                paddingHorizontal: 12,
                                height: 40
                              }}
                              onPress={() => {
                                setMatchFilterDropdownOpen(!matchFilterDropdownOpen);
                                setShowMatchTournamentDropdown(false);
                                setShowMatchTeamDropdown(false);
                              }}
                              activeOpacity={0.8}
                            >
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                                <Ionicons name={activeMatchFilterOption.icon} size={15} color={activeMatchFilterOption.color} />
                                <Text style={{ fontSize: 13, fontWeight: '700', color: activeMatchFilterOption.color }} numberOfLines={1}>
                                  {activeMatchFilterOption.label}
                                </Text>
                              </View>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <View style={{ backgroundColor: activeMatchFilterOption.color, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 }}>
                                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#ffffff' }}>
                                    {activeMatchFilterOption.count}
                                  </Text>
                                </View>
                                <Ionicons name={matchFilterDropdownOpen ? 'chevron-up' : 'chevron-down'} size={13} color="#64748b" />
                              </View>
                            </TouchableOpacity>

                            {/* Dropdown Menu */}
                            {matchFilterDropdownOpen && (
                              <View
                                style={{
                                  position: 'absolute',
                                  top: 44,
                                  left: 0,
                                  right: 0,
                                  minWidth: 220,
                                  backgroundColor: '#ffffff',
                                  borderRadius: 10,
                                  borderWidth: 1.5,
                                  borderColor: '#cbd5e1',
                                  boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                                  elevation: 25,
                                  zIndex: 9999,
                                  overflow: 'hidden'
                                }}
                              >
                                {matchFilterOptions.map((opt) => {
                                  const isSelected = matchFilter === opt.key;
                                  return (
                                    <TouchableOpacity
                                      key={opt.key}
                                      style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        paddingHorizontal: 14,
                                        paddingVertical: 11,
                                        backgroundColor: isSelected ? '#f8fafc' : '#ffffff',
                                        borderBottomWidth: 1,
                                        borderBottomColor: '#f1f5f9'
                                      }}
                                      onPress={() => {
                                        setMatchFilter(opt.key);
                                        setMatchFilterDropdownOpen(false);
                                      }}
                                      activeOpacity={0.7}
                                    >
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                        <Ionicons name={opt.icon} size={15} color={opt.color} />
                                        <Text style={{ fontSize: 13, fontWeight: isSelected ? '800' : '600', color: opt.color }}>
                                          {opt.label}
                                        </Text>
                                      </View>
                                      <View
                                        style={{
                                          backgroundColor: isSelected ? opt.color : '#f1f5f9',
                                          paddingHorizontal: 8,
                                          paddingVertical: 3,
                                          borderRadius: 12
                                        }}
                                      >
                                        <Text
                                          style={{
                                            fontSize: 11,
                                            fontWeight: '800',
                                            color: isSelected ? '#ffffff' : '#475569'
                                          }}
                                        >
                                          {opt.count}
                                        </Text>
                                      </View>
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>
                            )}
                          </View>

                          {/* Refresh Button */}
                          <TouchableOpacity
                            style={[styles.refreshBtnSm, { height: 40, paddingHorizontal: 14, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 5 }]}
                            onPress={loadMatchesAndLogistics}
                            activeOpacity={0.8}
                          >
                            <Ionicons name="sync" size={14} color="#0f172a" />
                            <Text style={styles.refreshBtnSmText}>Refresh</Text>
                          </TouchableOpacity>
                        </View>
                      );
                    })()}
                  </View>

                  {/* Tournament & Team Filters + Match Summary Report Row */}
                  <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 10, marginTop: 10, alignItems: isDesktop ? 'center' : 'stretch', zIndex: 900 }}>
                    {/* Tournament Filter */}
                    <View style={{ flex: 1, position: 'relative', zIndex: 920 }}>
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          backgroundColor: '#ffffff',
                          borderWidth: 1.5,
                          borderColor: matchTournamentFilter !== 'ALL' ? '#1d4ed8' : '#cbd5e1',
                          borderRadius: 8,
                          paddingHorizontal: 12,
                          height: 40
                        }}
                        onPress={() => {
                          setShowMatchTournamentDropdown(prev => !prev);
                          setShowMatchTeamDropdown(false);
                        }}
                        activeOpacity={0.8}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, minWidth: 0 }}>
                          <Ionicons name="trophy-outline" size={14} color={matchTournamentFilter !== 'ALL' ? '#1d4ed8' : '#64748b'} />
                          <Text style={{ fontSize: 12.5, fontWeight: '700', color: matchTournamentFilter !== 'ALL' ? '#1d4ed8' : '#334155' }} numberOfLines={1}>
                            {matchTournamentFilter === 'ALL' ? 'All Tournaments' : matchTournamentFilter}
                          </Text>
                        </View>
                        <Ionicons name={showMatchTournamentDropdown ? 'chevron-up' : 'chevron-down'} size={13} color="#64748b" />
                      </TouchableOpacity>
                      {showMatchTournamentDropdown && (
                        <View style={{
                          position: 'absolute',
                          top: 44,
                          left: 0,
                          right: 0,
                          maxHeight: 220,
                          backgroundColor: '#ffffff',
                          borderRadius: 10,
                          borderWidth: 1.5,
                          borderColor: '#cbd5e1',
                          elevation: 25,
                          zIndex: 9999,
                          overflow: 'hidden'
                        }}>
                          <ScrollView nestedScrollEnabled style={{ maxHeight: 220 }}>
                            {['ALL', ...matchTournamentOptions].map(opt => {
                              const isSel = matchTournamentFilter === opt;
                              return (
                                <TouchableOpacity
                                  key={opt}
                                  style={{ paddingHorizontal: 12, paddingVertical: 10, backgroundColor: isSel ? '#eff6ff' : '#ffffff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}
                                  onPress={() => {
                                    setMatchTournamentFilter(opt);
                                    setShowMatchTournamentDropdown(false);
                                  }}
                                >
                                  <Text style={{ fontSize: 12.5, fontWeight: isSel ? '800' : '600', color: isSel ? '#1d4ed8' : '#0f172a' }}>
                                    {opt === 'ALL' ? 'All Tournaments' : opt}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </ScrollView>
                        </View>
                      )}
                    </View>

                    {/* Team Filter */}
                    <View style={{ flex: 1, position: 'relative', zIndex: 910 }}>
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          backgroundColor: '#ffffff',
                          borderWidth: 1.5,
                          borderColor: matchTeamFilter !== 'ALL' ? '#059669' : '#cbd5e1',
                          borderRadius: 8,
                          paddingHorizontal: 12,
                          height: 40
                        }}
                        onPress={() => {
                          setShowMatchTeamDropdown(prev => !prev);
                          setShowMatchTournamentDropdown(false);
                        }}
                        activeOpacity={0.8}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, minWidth: 0 }}>
                          <Ionicons name="shield-outline" size={14} color={matchTeamFilter !== 'ALL' ? '#059669' : '#64748b'} />
                          <Text style={{ fontSize: 12.5, fontWeight: '700', color: matchTeamFilter !== 'ALL' ? '#059669' : '#334155' }} numberOfLines={1}>
                            {matchTeamFilter === 'ALL' ? 'All Teams' : matchTeamFilter}
                          </Text>
                        </View>
                        <Ionicons name={showMatchTeamDropdown ? 'chevron-up' : 'chevron-down'} size={13} color="#64748b" />
                      </TouchableOpacity>
                      {showMatchTeamDropdown && (
                        <View style={{
                          position: 'absolute',
                          top: 44,
                          left: 0,
                          right: 0,
                          maxHeight: 260,
                          backgroundColor: '#ffffff',
                          borderRadius: 10,
                          borderWidth: 1.5,
                          borderColor: '#cbd5e1',
                          elevation: 25,
                          zIndex: 9999,
                          overflow: 'hidden'
                        }}>
                          <View style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            paddingHorizontal: 10,
                            paddingVertical: 6,
                            borderBottomWidth: 1,
                            borderBottomColor: '#e2e8f0',
                            backgroundColor: '#f8fafc',
                            gap: 6
                          }}>
                            <Ionicons name="search" size={14} color="#64748b" />
                            <TextInput
                              value={matchTeamSearchQuery}
                              onChangeText={setMatchTeamSearchQuery}
                              placeholder="Search team..."
                              placeholderTextColor="#94a3b8"
                              style={{ flex: 1, fontSize: 12.5, color: '#0f172a', paddingVertical: 4, minWidth: 0 }}
                            />
                            {matchTeamSearchQuery ? (
                              <TouchableOpacity onPress={() => setMatchTeamSearchQuery('')}>
                                <Ionicons name="close-circle" size={15} color="#94a3b8" />
                              </TouchableOpacity>
                            ) : null}
                          </View>
                          <ScrollView nestedScrollEnabled style={{ maxHeight: 215 }}>
                            {['ALL', ...matchTeamOptions]
                              .filter(opt => {
                                const q = matchTeamSearchQuery.trim().toLowerCase();
                                if (!q) return true;
                                const label = opt === 'ALL' ? 'all teams' : opt.toLowerCase();
                                return label.includes(q);
                              })
                              .map(opt => {
                                const isSel = matchTeamFilter === opt;
                                return (
                                  <TouchableOpacity
                                    key={opt}
                                    style={{ paddingHorizontal: 12, paddingVertical: 10, backgroundColor: isSel ? '#ecfdf5' : '#ffffff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}
                                    onPress={() => {
                                      setMatchTeamFilter(opt);
                                      setShowMatchTeamDropdown(false);
                                      setMatchTeamSearchQuery('');
                                    }}
                                  >
                                    <Text style={{ fontSize: 12.5, fontWeight: isSel ? '800' : '600', color: isSel ? '#059669' : '#0f172a' }}>
                                      {opt === 'ALL' ? 'All Teams' : opt}
                                    </Text>
                                  </TouchableOpacity>
                                );
                              })}
                          </ScrollView>
                        </View>
                      )}
                    </View>

                    {/* Match Summary Report Button */}
                    <TouchableOpacity
                      style={{
                        height: 40,
                        paddingHorizontal: 16,
                        borderRadius: 8,
                        backgroundColor: '#0f2452',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6
                      }}
                      onPress={handleOpenMatchReportModal}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="document-text-outline" size={15} color="#ffffff" />
                      <Text style={{ color: '#ffffff', fontSize: 12.5, fontWeight: '800' }}>
                        Match Report ({filteredMatches.length})
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* FIXTURES LIST CONTAINER */}
                <View style={styles.itemsListContainer}>
                  {isMatchesLoading ? (
                    <View style={styles.loadingContainerBox}>
                      <ActivityIndicator size="large" color="#d4af37" />
                      <Text style={styles.loadingText}>Retrieving Official Match Fixtures from MongoDB...</Text>
                    </View>
                  ) : filteredMatches.length === 0 ? (
                    <View style={styles.emptyContainerBox}>
                      <MaterialCommunityIcons name="cricket" size={38} color="#94a3b8" style={{ marginBottom: 8 }} />
                      <Text style={styles.emptyTitle}>
                        {matchFilter === 'CANCELLED' ? 'No Cancelled Matches' :
                          matchFilter === 'POSTPONED' ? 'No Postponed Matches' :
                            matchFilter === 'COMPLETED' ? 'No Completed Matches' :
                              matchFilter === 'LIVE' ? 'No Live Matches Active' :
                                'No Match Schedules Found'}
                      </Text>
                      <Text style={styles.emptySubtitle}>
                        {matchSearchQuery
                          ? `No match schedules matching "${matchSearchQuery}"`
                          : matchFilter === 'CANCELLED' ? 'There are currently no cancelled match fixtures.'
                            : matchFilter === 'POSTPONED' ? 'There are currently no postponed match fixtures.'
                              : 'No fixtures match the selected filter.'}
                      </Text>
                      {(matchFilter === 'all' || matchFilter === 'SCHEDULED') && (
                        <TouchableOpacity
                          style={[styles.btnPrimarySchedule, { marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 6 }]}
                          onPress={() => handleOpenScheduleModal()}
                        >
                          <Ionicons name="add-circle-outline" size={16} color="#ffffff" />
                          <Text style={styles.btnPrimaryScheduleText}>Schedule Match</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ) : (
                    filteredMatches.map((m) => {
                      const statusUpper = (m.status || 'SCHEDULED').toUpperCase();
                      const isScheduled = statusUpper === 'SCHEDULED';
                      const isUpcoming = isScheduled && isMatchUpcomingByDate(m);
                      const isLive = statusUpper === 'LIVE' || statusUpper === 'INNINGS_BREAK';
                      const isCompleted = statusUpper === 'COMPLETED';
                      const isCancelled = statusUpper === 'CANCELLED' || statusUpper === 'ABANDONED';
                      const isPostponed = statusUpper === 'POSTPONED' || !!m.postponement?.is_postponed;

                      return (
                        <View
                          key={m.id}
                          style={[
                            styles.itemCard,
                            isLive && styles.matchCardLive,
                            isScheduled && styles.matchCardScheduled,
                            isCompleted && styles.matchCardCompleted,
                            isCancelled && styles.matchCardCancelled,
                            isPostponed && { borderColor: '#f59e0b', backgroundColor: '#fffdf5' }
                          ]}
                        >
                          {/* Top Header Row */}
                          <View style={[styles.itemCardTop, !isDesktop && { flexDirection: 'column', alignItems: 'flex-start', gap: 10 }]}>
                            <View style={[styles.itemTitleRow, { flex: 1, minWidth: 0, width: '100%' }]}>
                              <View style={[
                                styles.itemCrest,
                                isLive && { backgroundColor: '#ef4444' },
                                isScheduled && { backgroundColor: '#2563eb' },
                                isCompleted && { backgroundColor: '#10b981' },
                                isCancelled && { backgroundColor: '#64748b' },
                                isPostponed && { backgroundColor: '#f59e0b' }
                              ]}>
                                {isLive ? (
                                  <Ionicons name="radio-button-on" size={18} color="#ffffff" />
                                ) : isPostponed ? (
                                  <Ionicons name="pause" size={18} color="#ffffff" />
                                ) : (
                                  <MaterialCommunityIcons name="cricket" size={18} color="#ffffff" />
                                )}
                              </View>
                              <View style={[styles.itemTitleCol, { flex: 1, minWidth: 0 }]}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                  <Text style={styles.itemName} numberOfLines={2}>
                                    {m.team_a_name || m.team_a_id} <Text style={{ color: '#d97706' }}>vs</Text> {m.team_b_name || m.team_b_id}
                                  </Text>
                                  <View style={styles.matchIdBadge}>
                                    <Text style={styles.matchIdBadgeText}>{m.id}</Text>
                                  </View>
                                </View>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2, flexWrap: 'wrap' }}>
                                  <Ionicons name="trophy-outline" size={12} color="#64748b" />
                                  <Text style={[styles.itemSub, { flexShrink: 1 }]} numberOfLines={2}>
                                    {m.tournament_name || m.tournament_display_name || 'District Championship'} • {m.match_type || 'T20'} ({m.overs_per_side || 20} Overs)
                                  </Text>
                                  {(() => {
                                    const st = String(m.stage || 'LEAGUE').toUpperCase();
                                    const stageLabel =
                                      st === 'SUPER_LEAGUE'
                                        ? 'Super League Match'
                                        : st === 'SEMI_FINAL'
                                          ? 'Semi Final Match'
                                          : st === 'FINAL'
                                            ? 'Final Match'
                                            : 'League Match';
                                    let grpLabel = m.group_name || (m.group_id ? String(m.group_id).replace(/_/g, ' ') : '');
                                    if (!grpLabel && (st === 'LEAGUE' || st === 'SUPER_LEAGUE')) {
                                      const tObj = tournamentsList.find((t: any) =>
                                        (m.tournament_id && (t.id === m.tournament_id || t._id === m.tournament_id)) ||
                                        (m.tournament_name && t.name && t.name.trim().toLowerCase() === m.tournament_name.trim().toLowerCase())
                                      );
                                      const pool = st === 'SUPER_LEAGUE' ? (tObj?.super_league_groups || []) : (tObj?.groups || []);
                                      const getTeamAllIds = (tid: any, tname: any) => {
                                        const ids = new Set<string>();
                                        if (tid) ids.add(String(tid));
                                        const normN = String(tname || '').trim().toLowerCase();
                                        const found = availableTeams.find(at =>
                                          (tid && (at.id === String(tid) || (at.altIds || []).includes(String(tid)))) ||
                                          (normN && at.name.trim().toLowerCase() === normN)
                                        );
                                        if (found) {
                                          ids.add(String(found.id));
                                          (found.altIds || []).forEach((aid: string) => ids.add(String(aid)));
                                        }
                                        return ids;
                                      };
                                      const idsA = getTeamAllIds(m.team_a_id, m.team_a_name);
                                      const idsB = getTeamAllIds(m.team_b_id, m.team_b_name);
                                      const matchedGrp = pool.find((g: any) => {
                                        const ts = (g.teams || []).map(String);
                                        const hasA = ts.some((id: string) => idsA.has(id));
                                        const hasB = ts.some((id: string) => idsB.has(id));
                                        return hasA && hasB;
                                      });
                                      if (matchedGrp?.name) grpLabel = matchedGrp.name;
                                    }
                                    return (
                                      <>
                                        <View style={{ backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', borderWidth: 1, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6 }}>
                                          <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#1D4ED8' }}>{stageLabel}</Text>
                                        </View>
                                        {grpLabel ? (
                                          <View style={{ backgroundColor: '#FEF3C7', borderColor: '#FDE68A', borderWidth: 1, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6 }}>
                                            <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#92400E' }}>{grpLabel}</Text>
                                          </View>
                                        ) : null}
                                      </>
                                    );
                                  })()}
                                </View>
                              </View>
                            </View>

                            {/* Status Badge */}
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: isDesktop ? 'auto' : 'flex-start' }}>
                              {isScheduled && !isUpcoming && (
                                <View style={[styles.statusBadge, styles.badgeScheduled, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                  <Ionicons name="calendar-outline" size={11} color="#1d4ed8" />
                                  <Text style={styles.badgeScheduledText}>SCHEDULED</Text>
                                </View>
                              )}
                              {isUpcoming && (
                                <View style={[styles.statusBadge, { backgroundColor: '#eef2ff', borderColor: '#c7d2fe', borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                  <Ionicons name="time-outline" size={11} color="#4338ca" />
                                  <Text style={{ color: '#4338ca', fontWeight: '800', fontSize: 11 }}>UPCOMING</Text>
                                </View>
                              )}
                              {isPostponed && (
                                <View style={[styles.statusBadge, { backgroundColor: '#fef3c7', borderColor: '#f59e0b', borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                  <Ionicons name="pause-circle-outline" size={11} color="#b45309" />
                                  <Text style={{ color: '#b45309', fontWeight: '700', fontSize: 11 }}>POSTPONED</Text>
                                </View>
                              )}
                              {isLive && (
                                <View style={[styles.statusBadge, styles.badgeLive, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                  <Ionicons name="radio-button-on" size={11} color="#dc2626" />
                                  <Text style={styles.badgeLiveText}>LIVE MATCH</Text>
                                </View>
                              )}
                              {isCompleted && (
                                <View style={[styles.statusBadge, styles.badgeCompleted, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                  <Ionicons name="checkmark" size={11} color="#047857" />
                                  <Text style={styles.badgeCompletedText}>COMPLETED</Text>
                                </View>
                              )}
                              {isCancelled && (
                                <View style={[styles.statusBadge, styles.badgeCancelled, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                                  <Ionicons name="close" size={11} color="#475569" />
                                  <Text style={styles.badgeCancelledText}>
                                    {statusUpper === 'ABANDONED' ? 'ABANDONED' : 'CANCELLED'}
                                  </Text>
                                </View>
                              )}
                            </View>
                          </View>

                          {/* Item Meta Details Grid */}
                          <View style={styles.itemMetaGrid}>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Match Date & Time</Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Ionicons name="calendar-outline" size={12} color="#475569" />
                                <Text style={styles.metaVal}>{m.match_date} •</Text>
                                <Ionicons name="time-outline" size={12} color="#475569" />
                                <Text style={styles.metaVal}>{m.match_time || '09:30 AM'}</Text>
                              </View>
                            </View>
                            <TouchableOpacity
                              style={styles.metaCell}
                              onPress={() => {
                                const v = m.venue || 'Cricket Ground Virudhunagar';
                                const url = m.venue_maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v)}`;
                                if (Platform.OS === 'web' && typeof window !== 'undefined') {
                                  window.open(url, '_blank');
                                } else {
                                  Linking.openURL(url).catch(() => { });
                                }
                              }}
                              activeOpacity={0.7}
                            >
                              <Text style={styles.metaLabel}>Venue / Stadium</Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Ionicons name="location-outline" size={12} color="#0284c7" />
                                <Text style={[styles.metaVal, { color: '#0284c7', textDecorationLine: 'underline', flexShrink: 1 }]} numberOfLines={1}>{m.venue || 'District Stadium'} ↗</Text>
                              </View>
                            </TouchableOpacity>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Official Scorer</Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Ionicons name="person-outline" size={12} color="#475569" />
                                <Text style={styles.metaVal}>{m.scorer_name || m.assigned_scorer_id || 'SCR-101'}</Text>
                              </View>
                            </View>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Official Umpires</Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <MaterialCommunityIcons name="scale-balance" size={12} color="#475569" />
                                <Text style={styles.metaVal} numberOfLines={1}>
                                  {[m.umpire1_name, m.umpire2_name].filter(Boolean).join(' • ') || 'Not Assigned'}
                                </Text>
                              </View>
                            </View>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Current Status</Text>
                              <Text style={styles.metaVal}>
                                {isLive ? 'Scorecard Active' : (isCompleted ? 'Finalized' : (isCancelled ? 'Cancelled' : (isPostponed ? 'Postponed' : 'Awaiting Toss')))}
                              </Text>
                            </View>
                          </View>

                          {/* Postponement Information Banner */}
                          {isPostponed && (
                            <View style={{ backgroundColor: '#fffbeb', borderColor: '#fcd34d', borderWidth: 1, borderRadius: 8, padding: 10, marginTop: 10, gap: 3 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                <Ionicons name="pause-circle-outline" size={13} color="#b45309" />
                                <Text style={{ color: '#b45309', fontWeight: '700', fontSize: 12 }}>
                                  Match Postponed: {m.postponement?.reason || 'Reason not specified'}
                                </Text>
                              </View>
                              {Boolean(m.postponement?.postponed_score_display) && (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                  <Ionicons name="stats-chart-outline" size={12} color="#92400e" />
                                  <Text style={{ color: '#92400e', fontWeight: '700', fontSize: 11.5 }}>
                                    State at Postponement: {m.postponement.postponed_score_display}
                                  </Text>
                                </View>
                              )}
                              {Boolean(m.postponement?.original_date) && (
                                <Text style={{ color: '#78350f', fontSize: 11 }}>
                                  Original Schedule: {m.postponement.original_date} • {m.postponement.original_time || '09:30 AM'}
                                </Text>
                              )}
                              {m.postponement?.rescheduled_date ? (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                  <Ionicons name="calendar-outline" size={12} color="#15803d" />
                                  <Text style={{ color: '#15803d', fontSize: 11, fontWeight: '700' }}>
                                    Rescheduled Date: {m.postponement.rescheduled_date} • {m.postponement.rescheduled_time || '09:30 AM'}
                                  </Text>
                                </View>
                              ) : (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                  <Ionicons name="hourglass-outline" size={12} color="#92400e" />
                                  <Text style={{ color: '#92400e', fontSize: 11, fontStyle: 'italic' }}>
                                    Pending Reschedule: Please click "Reschedule Match" below to set a new date and time.
                                  </Text>
                                </View>
                              )}
                            </View>
                          )}

                          {/* Umpire Postponement Request Banner */}
                          {m.umpire_postponement_request?.status === 'PENDING' && (
                            <View style={{ backgroundColor: '#fef2f2', borderColor: '#fca5a5', borderWidth: 1, borderRadius: 8, padding: 10, marginTop: 10 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                <Ionicons name="warning" size={13} color="#991b1b" />
                                <Text style={{ color: '#991b1b', fontWeight: '700', fontSize: 12 }}>
                                  Umpire Postponement Request Pending Review
                                </Text>
                              </View>
                              <Text style={{ color: '#7f1d1d', fontSize: 11, marginTop: 3 }}>
                                Submitted by: <Text style={{ fontWeight: '600' }}>{m.umpire_postponement_request.umpire_name || 'Assigned Umpire'}</Text>
                              </Text>
                              <Text style={{ color: '#991b1b', fontSize: 11, marginTop: 2 }}>
                                Reason: {m.umpire_postponement_request.reason}
                              </Text>
                              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                                <TouchableOpacity
                                  style={{ backgroundColor: '#16a34a', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}
                                  onPress={() => handleReviewUmpirePostponement(m.id, 'APPROVE')}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="checkmark" size={12} color="#ffffff" />
                                  <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 12 }}>Approve & Postpone</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={{ backgroundColor: '#dc2626', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}
                                  onPress={() => handleReviewUmpirePostponement(m.id, 'REJECT')}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="close" size={12} color="#ffffff" />
                                  <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 12 }}>Reject</Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          )}

                          {/* Result / Score Note if present */}
                          {Boolean(m.result_summary) && (
                            <View style={[styles.resultNoticeBox, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                              <Ionicons name="information-circle-outline" size={14} color="#0369a1" />
                              <Text style={styles.resultNoticeText}>{m.result_summary}</Text>
                            </View>
                          )}

                          {/* Action Buttons Row */}
                          <View style={styles.scheduleActionsRow}>
                            <TouchableOpacity
                              style={[styles.btnOutlineGold, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                              onPress={() => setSelectedMatchModal(m)}
                              activeOpacity={0.8}
                            >
                              <Ionicons name="eye-outline" size={13} color="#b45309" />
                              <Text style={styles.btnOutlineGoldText}>View Details</Text>
                            </TouchableOpacity>

                            {isCompleted && (
                              <TouchableOpacity
                                style={[styles.btnOutlineEdit, { borderColor: '#059669', backgroundColor: '#ecfdf5', flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                onPress={() => handleOpenMatchScorecardReport(m)}
                                activeOpacity={0.8}
                              >
                                <Ionicons name="document-text-outline" size={13} color="#047857" />
                                <Text style={[styles.btnOutlineEditText, { color: '#047857', fontWeight: '800' }]}>Report</Text>
                              </TouchableOpacity>
                            )}

                            {isScheduled && (
                              <>
                                {m.schedule_confirmation_status !== 'CONFIRMED' && (
                                  <TouchableOpacity
                                    style={[
                                      styles.btnOutlineEdit,
                                      {
                                        borderColor: (m.team_a_allocation_status === 'SUBMITTED' && m.team_b_allocation_status === 'SUBMITTED') ? '#16a34a' : '#94a3b8',
                                        backgroundColor: (m.team_a_allocation_status === 'SUBMITTED' && m.team_b_allocation_status === 'SUBMITTED') ? '#ecfdf5' : '#f1f5f9',
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        gap: 4
                                      }
                                    ]}
                                    onPress={() => handleConfirmMatchSchedule(m)}
                                    activeOpacity={0.8}
                                    disabled={isConfirmingScheduleId === m.id}
                                  >
                                    <Ionicons
                                      name={(m.team_a_allocation_status === 'SUBMITTED' && m.team_b_allocation_status === 'SUBMITTED') ? 'checkmark' : 'hourglass-outline'}
                                      size={12}
                                      color={(m.team_a_allocation_status === 'SUBMITTED' && m.team_b_allocation_status === 'SUBMITTED') ? '#16a34a' : '#64748b'}
                                    />
                                    <Text style={[
                                      styles.btnOutlineEditText,
                                      {
                                        color: (m.team_a_allocation_status === 'SUBMITTED' && m.team_b_allocation_status === 'SUBMITTED') ? '#16a34a' : '#64748b',
                                        fontWeight: '800'
                                      }
                                    ]}>
                                      Confirm
                                    </Text>
                                  </TouchableOpacity>
                                )}

                                <TouchableOpacity
                                  style={[styles.btnOutlineEdit, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleOpenScheduleModal(m)}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="create-outline" size={12} color="#1d4ed8" />
                                  <Text style={styles.btnOutlineEditText}>Edit</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={[styles.btnOutlineEdit, { borderColor: '#d97706', backgroundColor: '#fffbeb', flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleOpenPostponeModal(m)}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="pause-circle-outline" size={12} color="#d97706" />
                                  <Text style={[styles.btnOutlineEditText, { color: '#d97706', fontWeight: '700' }]}>Postpone</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={[styles.btnOutlineEdit, { borderColor: '#059669', backgroundColor: '#ecfdf5', flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleOpenResultModal(m, 'WIN')}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="trophy-outline" size={12} color="#047857" />
                                  <Text style={[styles.btnOutlineEditText, { color: '#047857', fontWeight: '800' }]}>Give Result</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={[styles.btnOutlineEdit, { borderColor: '#b45309', backgroundColor: '#fef3c7', flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleOpenResultModal(m, 'ABANDONED')}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="rainy-outline" size={12} color="#b45309" />
                                  <Text style={[styles.btnOutlineEditText, { color: '#b45309', fontWeight: '700' }]}>Abandon</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={[styles.btnOutlineDanger, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => setCancelMatchModal({ id: m.id, teamA: m.team_a_name || m.team_a_id, teamB: m.team_b_name || m.team_b_id })}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="ban-outline" size={12} color="#dc2626" />
                                  <Text style={styles.btnOutlineDangerText}>Cancel</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={[styles.btnOutlineDelete, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleDeleteMatch(m.id)}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="trash-outline" size={12} color="#dc2626" />
                                  <Text style={styles.btnOutlineDeleteText}>Delete</Text>
                                </TouchableOpacity>
                              </>
                            )}

                            {isPostponed && (
                              <>
                                <TouchableOpacity
                                  style={[styles.btnOutlineEdit, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleOpenScheduleModal(m)}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="create-outline" size={12} color="#1d4ed8" />
                                  <Text style={styles.btnOutlineEditText}>Edit</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={[styles.btnOutlineEdit, { borderColor: '#0284c7', backgroundColor: '#e0f2fe', flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleOpenRescheduleModal(m)}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="calendar-outline" size={12} color="#0284c7" />
                                  <Text style={[styles.btnOutlineEditText, { color: '#0284c7', fontWeight: '700' }]}>Reschedule Match</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={[styles.btnOutlineEdit, { borderColor: '#059669', backgroundColor: '#ecfdf5', flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleOpenResultModal(m, 'WIN')}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="trophy-outline" size={12} color="#047857" />
                                  <Text style={[styles.btnOutlineEditText, { color: '#047857', fontWeight: '800' }]}>Give Result</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={[styles.btnOutlineEdit, { borderColor: '#b45309', backgroundColor: '#fef3c7', flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleOpenResultModal(m, 'ABANDONED')}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="rainy-outline" size={12} color="#b45309" />
                                  <Text style={[styles.btnOutlineEditText, { color: '#b45309', fontWeight: '700' }]}>Abandon</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={[styles.btnOutlineDanger, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => setCancelMatchModal({ id: m.id, teamA: m.team_a_name || m.team_a_id, teamB: m.team_b_name || m.team_b_id })}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="ban-outline" size={12} color="#dc2626" />
                                  <Text style={styles.btnOutlineDangerText}>Cancel</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={[styles.btnOutlineDelete, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                  onPress={() => handleDeleteMatch(m.id)}
                                  activeOpacity={0.8}
                                >
                                  <Ionicons name="trash-outline" size={12} color="#dc2626" />
                                  <Text style={styles.btnOutlineDeleteText}>Delete Fixture</Text>
                                </TouchableOpacity>
                              </>
                            )}

                            {isCancelled && (
                              <TouchableOpacity
                                style={[styles.btnOutlineDelete, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                onPress={() => handleDeleteMatch(m.id)}
                                activeOpacity={0.8}
                              >
                                <Ionicons name="trash-outline" size={12} color="#dc2626" />
                                <Text style={styles.btnOutlineDeleteText}>Delete Fixture</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              </View>
            )}

            {/* ─────────────────────────────────────────────────────────────
              USERS & DYNAMIC ADMINISTRATOR GOVERNANCE (NODEMAILER OTP)
              ───────────────────────────────────────────────────────────── */}
            {activeTab === 'users' && (
              <View style={{ flex: 1, width: '100%' }}>
                <UsersPage />
              </View>
            )}

            {activeTab === 'admins' && isSuperAdmin && (
              <View style={{ flex: 1, width: '100%' }}>
                <AdminsPage />
              </View>
            )}

            {activeTab === 'assign' && (
              <View style={{ flex: 1, width: '100%' }}>
                <AssignPlayerTeamPanel />
              </View>
            )}

            {showAddTeamModal && (
              <Modal
                visible={showAddTeamModal}
                transparent
                animationType="fade"
                onRequestClose={() => setShowAddTeamModal(false)}
              >
                <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.65)', justifyContent: 'center', alignItems: 'center', padding: isDesktop ? 12 : 8 }}>
                  <View
                    style={{
                      maxWidth: isDesktop ? 980 : Math.max(280, width - 16),
                      width: '100%',
                      height: isDesktop ? '92%' : '94%',
                      backgroundColor: '#ffffff',
                      borderRadius: isDesktop ? 14 : 10,
                      overflow: 'hidden'
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingHorizontal: isDesktop ? 16 : 12, paddingVertical: isDesktop ? 12 : 10, backgroundColor: '#0f172a', borderBottomWidth: 1, borderBottomColor: '#1e293b' }}>
                      <Text style={{ color: '#ffffff', fontSize: isDesktop ? 14 : 13, fontWeight: '800', flex: 1, minWidth: 0 }}>
                        + Register Cricket Team (Official Form)
                      </Text>
                      <TouchableOpacity onPress={() => setShowAddTeamModal(false)} style={{ padding: 4, flexShrink: 0 }}>
                        <Ionicons name="close" size={20} color="#e2e8f0" />
                      </TouchableOpacity>
                    </View>
                    <View style={{ flex: 1 }}>
                      <RegistrationScreen
                        adminMode
                        initialRole="TEAM"
                        onExit={() => setShowAddTeamModal(false)}
                        onAdminSuccess={() => {
                          setShowAddTeamModal(false);
                          handleLiveReload();
                        }}
                      />
                    </View>
                  </View>
                </View>
              </Modal>
            )}

            {/* ─────────────────────────────────────────────────────────────
              9. TAB CONTENT: TOURNAMENT MANAGEMENT & TEAM APPROVALS
              ───────────────────────────────────────────────────────────── */}
            {activeTab === 'tournaments' && (
              <TournamentManagement />
            )}

            {activeTab === 'records' && (
              <TournamentRecordsPanel tournaments={tournamentsList} />
            )}

            {activeTab === 'reports' && (
              <AdminReportsPanel />
            )}

            {activeTab === 'inquiries' && (
              <AdminInquiriesPanel
                onCountChange={(total, unread) => {
                  setInquiriesTotalCount(total);
                  setInquiriesUnreadCount(unread);
                }}
              />
            )}

            {/* ─────────────────────────────────────────────────────────────
              10. TAB CONTENT: SETTINGS (MASTER SETTINGS / DB DYNAMIC CATEGORIES)
              ───────────────────────────────────────────────────────────── */}
            {(activeTab === 'master_settings' || activeTab === 'settings') && (
              <SettingsPage initialCategory={settingsCategory || 'taluk_jurisdiction'} />
            )}
          </View>
        </ScrollView>
      </View>

      {/* ─────────────────────────────────────────────────────────────
          8. SQUAD INSPECTION MODAL (15 Member Roster)
          ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={!!selectedSquadModal}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedSquadModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalDialogLarge}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.modalTitle}>{selectedSquadModal?.teamName}</Text>
                <Text style={styles.modalSubtitle}>
                  ID: {selectedSquadModal?.teamId} • Taluk: {selectedSquadModal?.taluk || 'Virudhunagar'} • Total Players: {selectedSquadModal?.members?.length ?? 0}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedSquadModal(null)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBodyScroll} showsVerticalScrollIndicator={true}>
              {/* Team Overview & Player Count Summary Banner */}
              <View style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 10,
                backgroundColor: '#f8fafc',
                borderWidth: 1,
                borderColor: '#e2e8f0',
                borderRadius: 10,
                padding: 12,
                marginBottom: 14
              }}>
                <View style={{ flex: 1, minWidth: 130 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Total Squad Players</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
                    <MaterialCommunityIcons name="cricket" size={16} color="#059669" />
                    <Text style={{ fontSize: 16, fontWeight: '800', color: '#059669' }}>
                      {selectedSquadModal?.members?.length ?? 0} Players
                    </Text>
                  </View>
                </View>
                <View style={{ flex: 1, minWidth: 150 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Official</Text>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a', marginTop: 2 }}>
                    {selectedSquadModal?.coach?.name || 'Official'}
                  </Text>
                  {Boolean(selectedSquadModal?.coach?.email) && (
                    <Text style={{ fontSize: 11.5, color: '#475569' }}>{selectedSquadModal.coach.email}</Text>
                  )}
                </View>
                <View style={{ flex: 1, minWidth: 120 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Approval Status</Text>
                  <Text style={{
                    fontSize: 13,
                    fontWeight: '800',
                    marginTop: 2,
                    color: selectedSquadModal?.status === 'Approved' ? '#059669' : selectedSquadModal?.status === 'Rejected' ? '#dc2626' : '#d97706'
                  }}>
                    {selectedSquadModal?.status || 'Pending'}
                  </Text>
                </View>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator style={{ width: '100%' }}>
                <View style={[styles.squadTableContainer, { minWidth: isDesktop ? '100%' : 520, width: '100%' }]}>
                  <View style={styles.squadTableHeader}>
                    <Text style={[styles.thCell, { width: 45 }]}>S.No</Text>
                    <Text style={[styles.thCell, { flex: 1.8, minWidth: 160 }]}>Email</Text>
                    <Text style={[styles.thCell, { flex: 1.8, minWidth: 165 }]}>Phone & Aadhaar</Text>
                    <Text style={[styles.thCell, { width: 85, textAlign: 'center' }]}>Action</Text>
                  </View>

                  {selectedSquadModal?.members && selectedSquadModal.members.length > 0 ? (
                    selectedSquadModal.members.map((m: any, idx: number) => (
                      <View key={m.playerId || m._id || idx} style={[styles.squadTableRow, idx % 2 === 1 && styles.rowAlt]}>
                        <Text style={[styles.tdCell, { width: 45, fontWeight: '700', color: '#475569' }]}>{idx + 1}</Text>
                        <View style={{ flex: 1.8, minWidth: 160, paddingVertical: 4, justifyContent: 'center' }}>
                          <Text style={{ color: '#0f172a', fontWeight: '600', fontSize: 12.5 }}>{m.email || m.playerEmail || '—'}</Text>
                        </View>
                        <View style={{ flex: 1.8, minWidth: 165, paddingVertical: 4, justifyContent: 'center' }}>
                          {(m.phone || m.mobile) && (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <Ionicons name="call-outline" size={11} color="#166534" />
                              <Text style={{ color: '#166534', fontSize: 11, fontWeight: '700' }}>+91 {m.phone || m.mobile}</Text>
                            </View>
                          )}
                          {m.aadhaar && (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                              <Ionicons name="card-outline" size={11} color="#991b1b" />
                              <Text style={{ color: '#991b1b', fontSize: 11, fontWeight: '700' }}>UIDAI: {m.aadhaar}</Text>
                            </View>
                          )}
                          {!m.phone && !m.mobile && !m.aadhaar && (
                            <Text style={{ color: '#94a3b8', fontSize: 11 }}>—</Text>
                          )}
                        </View>
                        <View style={{ width: 85, alignItems: 'center', justifyContent: 'center' }}>
                          <TouchableOpacity
                            onPress={() => handleOpenEditSquadPlayer(selectedSquadModal.teamId, idx, m)}
                            style={[styles.btnOutlineEdit, { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5 }]}
                            activeOpacity={0.8}
                          >
                            <Ionicons name="create-outline" size={12} color="#1d4ed8" />
                            <Text style={styles.btnOutlineEditText}>Edit</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  ) : (
                    <View style={{ padding: 20, alignItems: 'center' }}>
                      <Text style={{ color: '#64748b' }}>No players registered for this squad yet.</Text>
                    </View>
                  )}
                </View>
              </ScrollView>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setSelectedSquadModal(null)}
              >
                <Text style={styles.modalCancelBtnText}>Close Squad View</Text>
              </TouchableOpacity>
              {selectedSquadModal?.status === 'Pending' && (
                <TouchableOpacity
                  style={[styles.modalApproveBtn, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}
                  onPress={() => {
                    handleApproveTeam(selectedSquadModal.teamId);
                    setSelectedSquadModal(null);
                  }}
                >
                  <Ionicons name="checkmark" size={14} color="#ffffff" />
                  <Text style={styles.modalApproveBtnText}>Approve Squad Registration</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Registered Squad Player Modal (All Registration Details) */}
      <Modal
        visible={!!editingSquadPlayer}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!isSavingSquadPlayer) setEditingSquadPlayer(null); }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalDialogLarge, !isDesktop && { maxWidth: Math.max(280, width - 20), maxHeight: '90%' }]}>
            <View style={[styles.modalHeader, !isDesktop && { paddingHorizontal: 14, paddingVertical: 12 }]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.modalTitle, !isDesktop && { fontSize: 15 }]}>
                  Edit Registered Player Details
                </Text>
                <Text style={styles.modalSubtitle} numberOfLines={1}>
                  {editingSquadPlayer?.player?.playerId ? `Player ID: ${editingSquadPlayer.player.playerId}` : 'Squad Member Registration'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => !isSavingSquadPlayer && setEditingSquadPlayer(null)}
                style={[styles.modalCloseBtn, { flexShrink: 0 }]}
              >
                <Ionicons name="close" size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView style={[styles.modalBodyScroll, !isDesktop && { padding: 12 }]} showsVerticalScrollIndicator>
              {editSpError && (
                <View style={{ backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', borderRadius: 8, padding: 10, marginBottom: 12 }}>
                  <Text style={{ color: '#b91c1c', fontSize: 12, fontWeight: '700' }}>{editSpError}</Text>
                </View>
              )}

              <View style={{ gap: 10 }}>
                <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 10 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.formLabel}>Full Name *</Text>
                    <TextInput style={styles.formInput} value={editSpName} onChangeText={setEditSpName} placeholder="Player Full Name" placeholderTextColor="#94a3b8" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.formLabel}>Email Address</Text>
                    <TextInput style={styles.formInput} value={editSpEmail} onChangeText={setEditSpEmail} keyboardType="email-address" autoCapitalize="none" placeholder="player@email.com" placeholderTextColor="#94a3b8" />
                  </View>
                </View>

                <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 10 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.formLabel}>Phone / Mobile</Text>
                    <TextInput style={styles.formInput} value={editSpPhone} onChangeText={setEditSpPhone} keyboardType="phone-pad" placeholder="10-digit mobile" placeholderTextColor="#94a3b8" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.formLabel}>Aadhaar Number</Text>
                    <TextInput style={styles.formInput} value={editSpAadhaar} onChangeText={setEditSpAadhaar} keyboardType="number-pad" placeholder="12-digit Aadhaar" placeholderTextColor="#94a3b8" />
                  </View>
                </View>

                <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 10 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.formLabel}>Jersey Number</Text>
                    <TextInput style={styles.formInput} value={editSpJersey} onChangeText={setEditSpJersey} keyboardType="number-pad" placeholder="e.g. 10" placeholderTextColor="#94a3b8" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.formLabel}>Playing Role</Text>
                    <TextInput style={styles.formInput} value={editSpRole} onChangeText={setEditSpRole} placeholder="e.g. All-Rounder, Batsman" placeholderTextColor="#94a3b8" />
                  </View>
                </View>

                <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 10 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.formLabel}>Batting Style</Text>
                    <TextInput style={styles.formInput} value={editSpBattingStyle} onChangeText={setEditSpBattingStyle} placeholder="e.g. Right Hand Bat" placeholderTextColor="#94a3b8" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.formLabel}>Bowling Style</Text>
                    <TextInput style={styles.formInput} value={editSpBowlingStyle} onChangeText={setEditSpBowlingStyle} placeholder="e.g. Right Arm Fast Medium" placeholderTextColor="#94a3b8" />
                  </View>
                </View>

                <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 10 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.formLabel}>Date of Birth</Text>
                    <TextInput style={styles.formInput} value={editSpDob} onChangeText={setEditSpDob} placeholder="YYYY-MM-DD" placeholderTextColor="#94a3b8" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.formLabel}>Age Category</Text>
                    <TextInput style={styles.formInput} value={editSpAgeCategory} onChangeText={setEditSpAgeCategory} placeholder="e.g. Senior Men, Under-19" placeholderTextColor="#94a3b8" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.formLabel}>Taluk / City</Text>
                    <TextInput style={styles.formInput} value={editSpTaluk} onChangeText={setEditSpTaluk} placeholder="e.g. Virudhunagar" placeholderTextColor="#94a3b8" />
                  </View>
                </View>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, !isDesktop && { paddingHorizontal: 12, paddingVertical: 10 }]}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setEditingSquadPlayer(null)}
                disabled={isSavingSquadPlayer}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalApproveBtn, isSavingSquadPlayer && { opacity: 0.6 }]}
                onPress={handleSaveSquadPlayer}
                disabled={isSavingSquadPlayer}
              >
                <Text style={styles.modalApproveBtnText}>
                  {isSavingSquadPlayer ? 'Saving...' : 'Save Player Changes'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          9. SCORER DETAILS MODAL
          ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={!!selectedScorerModal}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedScorerModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalDialogMedium}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>{selectedScorerModal?.scorerName}</Text>
                <Text style={styles.modalSubtitle}>Certification ID: {selectedScorerModal?.scorerId}</Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedScorerModal(null)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <View style={styles.detailsModalBody}>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Accreditation Grade:</Text>
                <Text style={styles.detailValBold}>{selectedScorerModal?.grade}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Official Email:</Text>
                <Text style={styles.detailVal}>{selectedScorerModal?.email}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Phone Number:</Text>
                <Text style={styles.detailVal}>{selectedScorerModal?.phone || 'N/A'}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>District Taluk:</Text>
                <Text style={styles.detailVal}>{selectedScorerModal?.taluk}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Experience:</Text>
                <Text style={styles.detailVal}>{selectedScorerModal?.experienceYears} Years</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Current Status:</Text>
                <Text
                  style={[
                    styles.detailValBold,
                    {
                      color:
                        selectedScorerModal?.status === 'Approved'
                          ? '#16a34a'
                          : selectedScorerModal?.status === 'Rejected'
                            ? '#dc2626'
                            : '#d97706'
                    }
                  ]}
                >
                  {selectedScorerModal?.status}
                </Text>
              </View>
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setSelectedScorerModal(null)}>
                <Text style={styles.modalCancelBtnText}>Close</Text>
              </TouchableOpacity>
              {selectedScorerModal?.status === 'Pending' && (
                <TouchableOpacity
                  style={[styles.modalApproveBtn, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}
                  onPress={() => {
                    handleApproveScorer(selectedScorerModal.scorerId);
                    setSelectedScorerModal(null);
                  }}
                >
                  <Ionicons name="checkmark" size={14} color="#ffffff" />
                  <Text style={styles.modalApproveBtnText}>Authorize Scorer</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          9B. UMPIRE DETAILS MODAL
          ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={!!selectedUmpireForView}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedUmpireForView(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalDialogMedium}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>{selectedUmpireForView?.umpireName}</Text>
                <Text style={styles.modalSubtitle}>Accreditation ID: {selectedUmpireForView?.umpireId}</Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedUmpireForView(null)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <View style={styles.detailsModalBody}>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Accreditation Qualification:</Text>
                <Text style={styles.detailValBold}>{selectedUmpireForView?.qualification}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Official Email:</Text>
                <Text style={styles.detailVal}>{selectedUmpireForView?.email}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Phone Number:</Text>
                <Text style={styles.detailVal}>{selectedUmpireForView?.phone || '—'}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>District & State:</Text>
                <Text style={styles.detailVal}>
                  {selectedUmpireForView?.district || 'Virudhunagar'}, {selectedUmpireForView?.state || 'Tamil Nadu'}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Experience:</Text>
                <Text style={styles.detailVal}>
                  {selectedUmpireForView?.experience || `${selectedUmpireForView?.experienceYears} Years`}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Certification Number:</Text>
                <Text style={styles.detailVal}>{selectedUmpireForView?.certificationNumber || '—'}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Specialization:</Text>
                <Text style={styles.detailVal}>{selectedUmpireForView?.specialization || 'On-field Umpire'}</Text>
              </View>
              {selectedUmpireForView?.previousOrganization && selectedUmpireForView?.previousOrganization !== '—' && (
                <View style={styles.detailRow}>
                  <Text style={styles.detailKey}>Previous Association:</Text>
                  <Text style={styles.detailVal}>{selectedUmpireForView?.previousOrganization}</Text>
                </View>
              )}
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Current Status:</Text>
                <Text
                  style={[
                    styles.detailValBold,
                    {
                      color:
                        selectedUmpireForView?.status === 'Approved'
                          ? '#16a34a'
                          : selectedUmpireForView?.status === 'Rejected'
                            ? '#dc2626'
                            : '#d97706'
                    }
                  ]}
                >
                  {selectedUmpireForView?.status}
                </Text>
              </View>
              {Boolean(selectedUmpireForView?.rejectionReason) && (
                <View style={[styles.detailRow, { flexDirection: 'column', alignItems: 'flex-start' }]}>
                  <Text style={[styles.detailKey, { color: '#dc2626' }]}>Rejection Reason:</Text>
                  <Text style={[styles.detailVal, { color: '#dc2626', marginTop: 4 }]}>
                    {selectedUmpireForView?.rejectionReason}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setSelectedUmpireForView(null)}>
                <Text style={styles.modalCancelBtnText}>Close</Text>
              </TouchableOpacity>
              {selectedUmpireForView?.status === 'Pending' && (
                <TouchableOpacity
                  style={[styles.modalApproveBtn, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}
                  onPress={() => {
                    handleApproveUmpire(selectedUmpireForView.umpireId);
                    setSelectedUmpireForView(null);
                  }}
                >
                  <Ionicons name="checkmark" size={14} color="#ffffff" />
                  <Text style={styles.modalApproveBtnText}>Authorize Umpire</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          10. REJECTION REASON PROMPT MODAL
          ───────────────────────────────────────────────────────────── */}
      <Modal visible={!!rejectionModal} transparent animationType="fade" onRequestClose={() => setRejectionModal(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalDialogSmall}>
            <Text style={styles.rejectModalHeading}>Confirm Official Rejection</Text>
            <Text style={styles.rejectModalSubtitle}>
              Please provide the official governing council reason for rejecting <Text style={{ fontWeight: '700' }}>{rejectionModal?.name}</Text>:
            </Text>

            <TextInput
              style={styles.rejectInput}
              value={rejectionReasonInput}
              onChangeText={setRejectionReasonInput}
              multiline
              numberOfLines={3}
              placeholder="e.g. Incomplete credentials, expired documents..."
              placeholderTextColor="#94a3b8"
            />

            <View style={styles.rejectModalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setRejectionModal(null)}>
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnDangerConfirm} onPress={handleConfirmReject}>
                <Text style={styles.btnDangerConfirmText}>Confirm Rejection</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          10B. DELETE CONFIRMATION MODAL
          ───────────────────────────────────────────────────────────── */}
      <Modal visible={!!deleteConfirmModal} transparent animationType="fade" onRequestClose={() => setDeleteConfirmModal(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.deleteModalDialog}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#fee2e2', justifyContent: 'center', alignItems: 'center' }}>
                <Ionicons name="trash-outline" size={20} color="#dc2626" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.deleteModalHeading}>
                  Delete {deleteConfirmModal?.type === 'TEAM' ? 'Team Registration' : deleteConfirmModal?.type === 'SCORER' ? 'Official Scorer' : 'Official Umpire'}
                </Text>
                <Text style={{ fontSize: 12, color: '#64748b', fontWeight: '600' }}>Official Association District Registry</Text>
              </View>
            </View>

            <Text style={{ fontSize: 14, color: '#334155', marginTop: 4, lineHeight: 20 }}>
              Are you sure you want to delete <Text style={{ fontWeight: '800', color: '#0f172a' }}>{deleteConfirmModal?.name}</Text> from the active registry?
            </Text>

            {deleteConfirmModal?.item && (
              <View style={styles.deleteModalDetailsBox}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '700' }}>REGISTRATION ID</Text>
                  <Text style={{ fontSize: 12, color: '#1e293b', fontWeight: '700' }}>{deleteConfirmModal.id}</Text>
                </View>
                {Boolean(deleteConfirmModal.item.taluk) && (
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '700' }}>TALUK / JURISDICTION</Text>
                    <Text style={{ fontSize: 12, color: '#1e293b', fontWeight: '700' }}>{deleteConfirmModal.item.taluk}</Text>
                  </View>
                )}
                {Boolean(deleteConfirmModal.item.email || deleteConfirmModal.item.coach?.email) && (
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '700' }}>CONTACT EMAIL</Text>
                    <Text style={{ fontSize: 12, color: '#0369a1', fontWeight: '600' }}>
                      {deleteConfirmModal.item.email || deleteConfirmModal.item.coach?.email}
                    </Text>
                  </View>
                )}
              </View>
            )}

            <View style={[styles.deleteModalWarningBox, { flexDirection: 'row', alignItems: 'flex-start', gap: 6 }]}>
              <Ionicons name="warning" size={15} color="#991b1b" style={{ marginTop: 1 }} />
              <Text style={{ fontSize: 12, color: '#991b1b', fontWeight: '600', lineHeight: 18, flex: 1 }}>
                This will remove this record from active match assignments and tournament fixtures. An immediate Undo option will appear on screen.
              </Text>
            </View>

            <View style={styles.rejectModalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setDeleteConfirmModal(null)}>
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnDangerConfirm, { backgroundColor: '#dc2626', borderColor: '#b91c1c', flexDirection: 'row', alignItems: 'center', gap: 5 }]}
                onPress={handleConfirmDelete}
              >
                <Ionicons name="trash-outline" size={14} color="#ffffff" />
                <Text style={styles.btnDangerConfirmText}>Yes, Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          11. LOGOUT CONFIRMATION MODAL
          ───────────────────────────────────────────────────────────── */}
      <Modal visible={logoutModalOpen} transparent animationType="fade" onRequestClose={() => setLogoutModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalDialogSmall}>
            <Text style={styles.rejectModalHeading}>Administrator Sign Out</Text>
            <Text style={styles.rejectModalSubtitle}>
              Are you sure you want to sign out of the official CFVD Administration Console?
            </Text>
            <View style={styles.rejectModalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setLogoutModalOpen(false)}>
                <Text style={styles.modalCancelBtnText}>Stay Logged In</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnDangerConfirm}
                onPress={() => {
                  setLogoutModalOpen(false);
                  handleLogout();
                }}
              >
                <Text style={styles.btnDangerConfirmText}>Confirm Logout</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {/* ─────────────────────────────────────────────────────────────
          11A. SUPER ADMIN ACTIVITY NOTIFICATIONS MODAL (DB-BACKED)
          ───────────────────────────────────────────────────────────── */}
      {isSuperAdmin && (
        <Modal
          visible={saNotifModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setSaNotifModalOpen(false)}
        >
          <View style={styles.saNotifOverlay}>
            <View style={styles.saNotifModal}>
              <View style={styles.saNotifHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <View style={styles.saNotifHeaderIcon}>
                    <Ionicons name="notifications" size={18} color="#fbbf24" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.saNotifTitle}>Admin Activity Notifications</Text>
                    <Text style={styles.saNotifSub}>
                      {saUnreadCount > 0 ? `${saUnreadCount} unread change(s)` : 'All caught up'} • Stored in Database
                    </Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {saUnreadCount > 0 && (
                    <TouchableOpacity
                      style={styles.saNotifActionBtn}
                      onPress={handleMarkAllSaNotifsRead}
                      activeOpacity={0.75}
                    >
                      <Ionicons name="checkmark-done-outline" size={14} color="#0f172a" />
                      <Text style={styles.saNotifActionBtnText}>Mark all read</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={styles.saNotifRefreshBtn}
                    onPress={() => loadSuperAdminNotifications(false)}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="refresh-outline" size={16} color="#475569" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.saNotifCloseBtn}
                    onPress={() => setSaNotifModalOpen(false)}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="close" size={18} color="#475569" />
                  </TouchableOpacity>
                </View>
              </View>

              <ScrollView style={styles.saNotifList} contentContainerStyle={{ padding: 14, gap: 10 }}>
                {saNotifLoading ? (
                  <View style={{ paddingVertical: 40, alignItems: 'center', gap: 10 }}>
                    <ActivityIndicator size="small" color="#d97706" />
                    <Text style={{ fontSize: 12.5, color: '#64748b' }}>Loading notifications from database...</Text>
                  </View>
                ) : saNotifError ? (
                  <View style={{ paddingVertical: 36, alignItems: 'center', gap: 8, paddingHorizontal: 16 }}>
                    <Ionicons name="alert-circle-outline" size={32} color="#dc2626" />
                    <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#991b1b', textAlign: 'center' }}>{saNotifError}</Text>
                  </View>
                ) : saNotifications.length === 0 ? (
                  <View style={{ paddingVertical: 44, alignItems: 'center', gap: 8 }}>
                    <Ionicons name="notifications-off-outline" size={34} color="#cbd5e1" />
                    <Text style={{ fontSize: 14, fontWeight: '700', color: '#334155' }}>No Admin Changes Yet</Text>
                    <Text style={{ fontSize: 12, color: '#64748b', textAlign: 'center', maxWidth: 280 }}>
                      When an Admin adds, edits, approves, or deletes any record, it will appear here with their name, email, and phone number.
                    </Text>
                  </View>
                ) : (
                  saNotifications.map((n: any, idx: number) => {
                    const isUnread = n.status === 'UNREAD';
                    const actionUpper = String(n.action || '').toUpperCase();
                    const badgeStyle =
                      actionUpper === 'DELETE'
                        ? { bg: '#fee2e2', text: '#b91c1c' }
                        : actionUpper === 'ADD' || actionUpper === 'CREATE' || actionUpper === 'APPROVE'
                          ? { bg: '#dcfce7', text: '#15803d' }
                          : actionUpper === 'REJECT'
                            ? { bg: '#ffedd5', text: '#c2410c' }
                            : { bg: '#dbeafe', text: '#1d4ed8' };

                    return (
                      <TouchableOpacity
                        key={n.id || n._id || String(idx)}
                        style={[styles.saNotifCard, isUnread && styles.saNotifCardUnread]}
                        onPress={() => handleMarkSaNotifRead(n)}
                        activeOpacity={0.85}
                      >
                        <View style={styles.saNotifCardTop}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                            {isUnread && <View style={styles.saNotifUnreadDot} />}
                            <View style={[styles.saNotifBadge, { backgroundColor: badgeStyle.bg }]}>
                              <Text style={[styles.saNotifBadgeText, { color: badgeStyle.text }]}>{actionUpper || 'UPDATE'}</Text>
                            </View>
                            <Text style={styles.saNotifCardTitle} numberOfLines={1}>
                              {n.title || 'Admin Activity'}
                            </Text>
                          </View>
                          <TouchableOpacity
                            onPress={() => handleDeleteSaNotif(n)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Ionicons name="trash-outline" size={14} color="#94a3b8" />
                          </TouchableOpacity>
                        </View>

                        <Text style={styles.saNotifCardMsg}>{n.message}</Text>

                        {/* Admin Person Details: Name, Email, Phone Number */}
                        <View style={styles.saNotifPersonBox}>
                          <View style={styles.saNotifPersonRow}>
                            <Ionicons name="person-outline" size={13} color="#475569" />
                            <Text style={styles.saNotifPersonLabel}>By:</Text>
                            <Text style={styles.saNotifPersonValue}>{n.admin_name || 'Admin'}</Text>
                          </View>
                          <View style={styles.saNotifPersonRow}>
                            <Ionicons name="mail-outline" size={13} color="#475569" />
                            <Text style={styles.saNotifPersonLabel}>Email:</Text>
                            <Text style={styles.saNotifPersonValue}>{n.admin_email || 'N/A'}</Text>
                          </View>
                          <View style={styles.saNotifPersonRow}>
                            <Ionicons name="call-outline" size={13} color="#475569" />
                            <Text style={styles.saNotifPersonLabel}>Phone:</Text>
                            <Text style={styles.saNotifPersonValue}>{n.admin_phone || 'Not provided'}</Text>
                          </View>
                        </View>

                        <View style={styles.saNotifCardFooter}>
                          <Text style={styles.saNotifTime}>
                            {n.created_at ? new Date(n.created_at).toLocaleString() : ''}
                          </Text>
                          {isUnread && <Text style={styles.saNotifTapHint}>Tap to mark read</Text>}
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
      {/* ─────────────────────────────────────────────────────────────
          11B. EDIT TEAM REGISTRATION & COACH PASSWORD MODAL
          ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={!!editingTeamModal}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!isSavingTeamEdit) setEditingTeamModal(null); }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalDialogMedium, { maxWidth: 480 }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Ionicons name="create-outline" size={20} color="#1d4ed8" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle} numberOfLines={1}>Edit Team & Password</Text>
                  <Text style={styles.modalSubtitle}>ID: {String(editingTeamModal?.teamId || '').replace(/VRD/gi, 'CFVD')}</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => !isSavingTeamEdit && setEditingTeamModal(null)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 440, padding: 18 }} showsVerticalScrollIndicator={false}>
              {editTeamError ? (
                <View style={{ backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', borderRadius: 8, padding: 10, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="warning" size={14} color="#dc2626" />
                  <Text style={{ color: '#b91c1c', fontSize: 12, fontWeight: '600', flex: 1 }}>{editTeamError}</Text>
                </View>
              ) : null}

              <View style={{ marginBottom: 12 }}>
                <Text style={styles.formFieldLabel}>Name *</Text>
                <TextInput
                  style={styles.formTextInputCompact}
                  value={editCoachName}
                  onChangeText={setEditCoachName}
                  placeholder="Enter name"
                  placeholderTextColor="#94a3b8"
                />
              </View>

              <View style={{ marginBottom: 12 }}>
                <Text style={styles.formFieldLabel}>Email (Username) *</Text>
                <TextInput
                  style={styles.formTextInputCompact}
                  value={editCoachEmail}
                  onChangeText={setEditCoachEmail}
                  placeholder="Enter email"
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>

              <View style={{ marginBottom: 12 }}>
                <Text style={styles.formFieldLabel}>Mobile</Text>
                <TextInput
                  style={styles.formTextInputCompact}
                  value={editCoachPhone}
                  onChangeText={setEditCoachPhone}
                  placeholder="Mobile number"
                  placeholderTextColor="#94a3b8"
                  keyboardType="phone-pad"
                />
              </View>

              <View style={{ marginBottom: 12 }}>
                <Text style={styles.formFieldLabel}>Team Name *</Text>
                <TextInput
                  style={styles.formTextInputCompact}
                  value={editTeamName}
                  onChangeText={setEditTeamName}
                  placeholder="Enter team name"
                  placeholderTextColor="#94a3b8"
                />
              </View>

              <View style={{ marginBottom: 12 }}>
                <Text style={styles.formFieldLabel}>Submission Date (DD-MM-YYYY)</Text>
                <TextInput
                  style={styles.formTextInputCompact}
                  value={editTeamSubmissionDate}
                  onChangeText={setEditTeamSubmissionDate}
                  placeholder="DD-MM-YYYY"
                  placeholderTextColor="#94a3b8"
                />
              </View>

              <View style={{ marginBottom: 8, backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 10, padding: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <Ionicons name="key-outline" size={14} color="#b45309" />
                  <Text style={[styles.formFieldLabel, { color: '#92400e', marginBottom: 0 }]}>
                    Password (Optional)
                  </Text>
                </View>
                <View style={{ position: 'relative' }}>
                  <TextInput
                    style={[styles.formTextInputCompact, { paddingRight: 42, backgroundColor: '#ffffff' }]}
                    value={editTeamPassword}
                    onChangeText={setEditTeamPassword}
                    placeholder="Leave blank to keep existing password (min 6 chars)"
                    placeholderTextColor="#94a3b8"
                    secureTextEntry={!showEditTeamPassword}
                  />
                  <TouchableOpacity
                    onPress={() => setShowEditTeamPassword(prev => !prev)}
                    style={{ position: 'absolute', right: 10, top: 10, padding: 4 }}
                  >
                    <Ionicons name={showEditTeamPassword ? 'eye-off-outline' : 'eye-outline'} size={16} color="#64748b" />
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setEditingTeamModal(null)}
                disabled={isSavingTeamEdit}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalApproveBtn, { flexDirection: 'row', alignItems: 'center', gap: 6 }, isSavingTeamEdit && { opacity: 0.6 }]}
                onPress={handleSaveTeamEdit}
                disabled={isSavingTeamEdit}
              >
                {isSavingTeamEdit ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={15} color="#ffffff" />
                    <Text style={styles.modalApproveBtnText}>Save Changes</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          11C. EDIT SCORER / UMPIRE MODAL (EMAIL & PASSWORD)
          ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={!!editingOfficialModal}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!isSavingOfficialEdit) setEditingOfficialModal(null); }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalDialogMedium, { maxWidth: 460 }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Ionicons name="create-outline" size={20} color="#1d4ed8" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle} numberOfLines={1}>
                    Edit {editingOfficialModal?.type === 'SCORER' ? 'Scorer' : 'Umpire'}
                  </Text>
                  <Text style={styles.modalSubtitle}>ID: {editingOfficialModal?.id}</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => !isSavingOfficialEdit && setEditingOfficialModal(null)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420, padding: 18 }} showsVerticalScrollIndicator={false}>
              {editOfficialError ? (
                <View style={{ backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', borderRadius: 8, padding: 10, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="warning" size={14} color="#dc2626" />
                  <Text style={{ color: '#b91c1c', fontSize: 12, fontWeight: '600', flex: 1 }}>{editOfficialError}</Text>
                </View>
              ) : null}

              <View style={{ marginBottom: 12 }}>
                <Text style={styles.formFieldLabel}>Name *</Text>
                <TextInput
                  style={styles.formTextInputCompact}
                  value={editOfficialName}
                  onChangeText={setEditOfficialName}
                  placeholder="Enter name"
                  placeholderTextColor="#94a3b8"
                />
              </View>

              <View style={{ marginBottom: 12 }}>
                <Text style={styles.formFieldLabel}>Email (Username) *</Text>
                <TextInput
                  style={styles.formTextInputCompact}
                  value={editOfficialEmail}
                  onChangeText={setEditOfficialEmail}
                  placeholder="Enter email"
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>

              <View style={{ marginBottom: 12 }}>
                <Text style={styles.formFieldLabel}>Mobile</Text>
                <TextInput
                  style={styles.formTextInputCompact}
                  value={editOfficialPhone}
                  onChangeText={setEditOfficialPhone}
                  placeholder="Mobile number"
                  placeholderTextColor="#94a3b8"
                  keyboardType="phone-pad"
                />
              </View>

              <View style={{ marginBottom: 8, backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 10, padding: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <Ionicons name="key-outline" size={14} color="#b45309" />
                  <Text style={[styles.formFieldLabel, { color: '#92400e', marginBottom: 0 }]}>
                    Password (Optional)
                  </Text>
                </View>
                <View style={{ position: 'relative' }}>
                  <TextInput
                    style={[styles.formTextInputCompact, { paddingRight: 42, backgroundColor: '#ffffff' }]}
                    value={editOfficialPassword}
                    onChangeText={setEditOfficialPassword}
                    placeholder="Leave blank to keep existing password (min 6 chars)"
                    placeholderTextColor="#94a3b8"
                    secureTextEntry={!showEditOfficialPassword}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    onPress={() => setShowEditOfficialPassword(prev => !prev)}
                    style={{ position: 'absolute', right: 10, top: 10, padding: 4 }}
                  >
                    <Ionicons name={showEditOfficialPassword ? 'eye-off-outline' : 'eye-outline'} size={16} color="#64748b" />
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setEditingOfficialModal(null)}
                disabled={isSavingOfficialEdit}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalApproveBtn, { flexDirection: 'row', alignItems: 'center', gap: 6 }, isSavingOfficialEdit && { opacity: 0.6 }]}
                onPress={handleSaveOfficialEdit}
                disabled={isSavingOfficialEdit}
              >
                {isSavingOfficialEdit ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={15} color="#ffffff" />
                    <Text style={styles.modalApproveBtnText}>Save Changes</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          11D. MATCH SUMMARY REPORT MODAL (TOURNAMENT / TEAM)
          ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={showMatchReportModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMatchReportModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalDialogMedium, { maxWidth: 760, width: '94%' }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Ionicons name="document-text-outline" size={20} color="#0f2452" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle} numberOfLines={1}>Official Match Summary Report</Text>
                  <Text style={styles.modalSubtitle} numberOfLines={1}>
                    Tournament: {matchTournamentFilter === 'ALL' ? 'All Tournaments' : matchTournamentFilter} • Team: {matchTeamFilter === 'ALL' ? 'All Teams' : matchTeamFilter}
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setShowMatchReportModal(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingTop: 12, flexWrap: 'wrap' }}>
              <View style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0f172a' }}>Total Matches: {filteredMatches.length}</Text>
              </View>
              <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#166534' }}>
                  Completed: {filteredMatches.filter(m => (m.status || '').toUpperCase() === 'COMPLETED').length}
                </Text>
              </View>
              <View style={{ backgroundColor: '#dbeafe', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#1d4ed8' }}>
                  Scheduled: {filteredMatches.filter(m => (m.status || '').toUpperCase() === 'SCHEDULED').length}
                </Text>
              </View>
            </View>

            <ScrollView style={{ maxHeight: 480, padding: 18 }} showsVerticalScrollIndicator={true}>
              {isLoadingReportScorecards && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, padding: 8, backgroundColor: '#f8fafc', borderRadius: 8 }}>
                  <ActivityIndicator size="small" color="#059669" />
                  <Text style={{ fontSize: 12, color: '#475569', fontWeight: '600' }}>Loading batting & bowling scorecards...</Text>
                </View>
              )}
              {filteredMatches.length === 0 ? (
                <View style={{ padding: 28, alignItems: 'center' }}>
                  <Text style={{ color: '#64748b', fontSize: 13, fontWeight: '600' }}>
                    No matches found for the selected tournament/team filter.
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 14 }}>
                  {filteredMatches.map((m, idx) => {
                    const teamA = m.team_a_name || m.team_a_id || 'Team A';
                    const teamB = m.team_b_name || m.team_b_id || 'Team B';
                    const scoreA = m.team_a_score !== undefined && m.team_a_score !== null
                      ? `${m.team_a_score}/${m.team_a_wickets ?? 0}${m.team_a_overs ? ` (${m.team_a_overs} ov)` : ''}`
                      : '—';
                    const scoreB = m.team_b_score !== undefined && m.team_b_score !== null
                      ? `${m.team_b_score}/${m.team_b_wickets ?? 0}${m.team_b_overs ? ` (${m.team_b_overs} ov)` : ''}`
                      : '—';
                    const st = (m.status || 'SCHEDULED').toUpperCase();
                    const sc = reportScorecardsMap[m.id] || null;
                    const innings: any[] = Array.isArray(sc?.innings) ? sc.innings : [];

                    return (
                      <View key={m.id || idx} style={{ backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 12, gap: 8 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0f172a' }}>
                            #{idx + 1} • {teamA} vs {teamB}
                          </Text>
                          <View style={{ backgroundColor: st === 'COMPLETED' ? '#dcfce7' : '#dbeafe', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                            <Text style={{ fontSize: 10.5, fontWeight: '800', color: st === 'COMPLETED' ? '#166534' : '#1d4ed8' }}>{st}</Text>
                          </View>
                        </View>
                        <Text style={{ fontSize: 11.5, color: '#475569', fontWeight: '600' }}>
                          🏆 {m.tournament_name || 'Association Match'} • 📅 {m.match_date || 'TBD'} {m.match_time || ''} • 📍 {m.venue || 'District Stadium'}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#1e293b' }}>{teamA}: {scoreA}</Text>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#1e293b' }}>{teamB}: {scoreB}</Text>
                        </View>
                        {Boolean(m.toss_winner || m.toss_decision) && (
                          <Text style={{ fontSize: 11, color: '#64748b' }}>
                            Toss: {m.toss_winner || '—'} {m.toss_decision ? `(${m.toss_decision})` : ''}
                          </Text>
                        )}
                        {Boolean(sc?.resultSummary || m.result_summary || m.winner_name) && (
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#065f46' }}>
                            Summary: {sc?.resultSummary || m.result_summary || `${m.winner_name} won`}
                          </Text>
                        )}

                        {st === 'COMPLETED' && innings.length > 0 && (
                          <View style={{ gap: 10, marginTop: 4 }}>
                            {innings.map((inn: any, iIdx: number) => {
                              const batters: any[] = Array.isArray(inn.batters) ? inn.batters : [];
                              const bowlers: any[] = Array.isArray(inn.bowlers) ? inn.bowlers : [];
                              const teamLabel = inn.battingTeamName || inn.teamName || `Innings ${iIdx + 1}`;
                              const totalRuns = inn.totalRuns ?? inn.runs ?? 0;
                              const wickets = inn.wickets ?? 0;
                              const overs = inn.overs ?? '0.0';
                              return (
                                <View key={inn.id || iIdx} style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, overflow: 'hidden', backgroundColor: '#ffffff' }}>
                                  <View style={{ backgroundColor: '#0f2452', paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <Text style={{ color: '#ffffff', fontSize: 12.5, fontWeight: '800' }}>{teamLabel} (Innings {inn.inningsNumber || iIdx + 1})</Text>
                                    <Text style={{ color: '#fbbf24', fontSize: 13, fontWeight: '900' }}>{totalRuns}/{wickets} ({overs} ov)</Text>
                                  </View>
                                  <View style={{ padding: 10, gap: 4 }}>
                                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#1e293b', textTransform: 'uppercase' }}>Batting</Text>
                                    <View style={{ flexDirection: 'row', backgroundColor: '#f1f5f9', paddingVertical: 5, paddingHorizontal: 6, borderRadius: 4 }}>
                                      <Text style={{ flex: 2.2, fontSize: 10.5, fontWeight: '800', color: '#475569' }}>Batter</Text>
                                      <Text style={{ flex: 2.2, fontSize: 10.5, fontWeight: '800', color: '#475569' }}>Dismissal</Text>
                                      <Text style={{ flex: 0.7, fontSize: 10.5, fontWeight: '800', color: '#475569', textAlign: 'right' }}>R</Text>
                                      <Text style={{ flex: 0.7, fontSize: 10.5, fontWeight: '800', color: '#475569', textAlign: 'right' }}>B</Text>
                                      <Text style={{ flex: 0.6, fontSize: 10.5, fontWeight: '800', color: '#475569', textAlign: 'right' }}>4s</Text>
                                      <Text style={{ flex: 0.6, fontSize: 10.5, fontWeight: '800', color: '#475569', textAlign: 'right' }}>6s</Text>
                                      <Text style={{ flex: 0.9, fontSize: 10.5, fontWeight: '800', color: '#475569', textAlign: 'right' }}>SR</Text>
                                    </View>
                                    {batters.map((b: any, bIdx: number) => (
                                      <View key={b.id || bIdx} style={{ flexDirection: 'row', paddingVertical: 4, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                                        <Text style={{ flex: 2.2, fontSize: 11, fontWeight: '700', color: '#0f172a' }} numberOfLines={1}>{b.name || 'Batter'}</Text>
                                        <Text style={{ flex: 2.2, fontSize: 10.5, color: '#475569' }} numberOfLines={1}>{b.dismissal || 'not out'}</Text>
                                        <Text style={{ flex: 0.7, fontSize: 11, fontWeight: '800', color: '#0f172a', textAlign: 'right' }}>{b.runs ?? 0}</Text>
                                        <Text style={{ flex: 0.7, fontSize: 11, color: '#334155', textAlign: 'right' }}>{b.balls ?? 0}</Text>
                                        <Text style={{ flex: 0.6, fontSize: 11, color: '#334155', textAlign: 'right' }}>{b.fours ?? 0}</Text>
                                        <Text style={{ flex: 0.6, fontSize: 11, color: '#334155', textAlign: 'right' }}>{b.sixes ?? 0}</Text>
                                        <Text style={{ flex: 0.9, fontSize: 11, color: '#334155', textAlign: 'right' }}>{b.strikeRate ?? 0}</Text>
                                      </View>
                                    ))}
                                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#1e293b', textTransform: 'uppercase', marginTop: 6 }}>Bowling</Text>
                                    <View style={{ flexDirection: 'row', backgroundColor: '#f1f5f9', paddingVertical: 5, paddingHorizontal: 6, borderRadius: 4 }}>
                                      <Text style={{ flex: 2.6, fontSize: 10.5, fontWeight: '800', color: '#475569' }}>Bowler</Text>
                                      <Text style={{ flex: 0.8, fontSize: 10.5, fontWeight: '800', color: '#475569', textAlign: 'right' }}>O</Text>
                                      <Text style={{ flex: 0.7, fontSize: 10.5, fontWeight: '800', color: '#475569', textAlign: 'right' }}>M</Text>
                                      <Text style={{ flex: 0.8, fontSize: 10.5, fontWeight: '800', color: '#475569', textAlign: 'right' }}>R</Text>
                                      <Text style={{ flex: 0.8, fontSize: 10.5, fontWeight: '800', color: '#475569', textAlign: 'right' }}>W</Text>
                                      <Text style={{ flex: 1.0, fontSize: 10.5, fontWeight: '800', color: '#475569', textAlign: 'right' }}>Econ</Text>
                                    </View>
                                    {bowlers.map((bw: any, bwIdx: number) => (
                                      <View key={bw.id || bwIdx} style={{ flexDirection: 'row', paddingVertical: 4, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                                        <Text style={{ flex: 2.6, fontSize: 11, fontWeight: '700', color: '#0f172a' }} numberOfLines={1}>{bw.name || 'Bowler'}</Text>
                                        <Text style={{ flex: 0.8, fontSize: 11, color: '#334155', textAlign: 'right' }}>{bw.overs ?? '0.0'}</Text>
                                        <Text style={{ flex: 0.7, fontSize: 11, color: '#334155', textAlign: 'right' }}>{bw.maidens ?? 0}</Text>
                                        <Text style={{ flex: 0.8, fontSize: 11, color: '#334155', textAlign: 'right' }}>{bw.runs ?? 0}</Text>
                                        <Text style={{ flex: 0.8, fontSize: 11, fontWeight: '800', color: '#0f172a', textAlign: 'right' }}>{bw.wickets ?? 0}</Text>
                                        <Text style={{ flex: 1.0, fontSize: 11, color: '#334155', textAlign: 'right' }}>{bw.economy ?? '0.00'}</Text>
                                      </View>
                                    ))}
                                  </View>
                                </View>
                              );
                            })}
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              {Platform.OS === 'web' && typeof window !== 'undefined' && (
                <TouchableOpacity
                  style={[styles.modalApproveBtn, { backgroundColor: '#059669', flexDirection: 'row', alignItems: 'center', gap: 6 }]}
                  onPress={() => {
                    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    const matchesHtml = filteredMatches.map((m, idx) => {
                      const teamA = m.team_a_name || m.team_a_id || 'Team A';
                      const teamB = m.team_b_name || m.team_b_id || 'Team B';
                      const sc = reportScorecardsMap[m.id] || null;
                      const innings: any[] = Array.isArray(sc?.innings) ? sc.innings : [];
                      const inningsHtml = innings.map((inn: any, iIdx: number) => {
                        const batters = (inn.batters || []).map((b: any) =>
                          `<tr><td>${esc(b.name)}</td><td>${esc(b.dismissal || 'not out')}</td><td style="text-align:right"><b>${esc(b.runs ?? 0)}</b></td><td style="text-align:right">${esc(b.balls ?? 0)}</td><td style="text-align:right">${esc(b.fours ?? 0)}</td><td style="text-align:right">${esc(b.sixes ?? 0)}</td><td style="text-align:right">${esc(b.strikeRate ?? 0)}</td></tr>`
                        ).join('');
                        const bowlers = (inn.bowlers || []).map((bw: any) =>
                          `<tr><td>${esc(bw.name)}</td><td style="text-align:right">${esc(bw.overs ?? '0.0')}</td><td style="text-align:right">${esc(bw.maidens ?? 0)}</td><td style="text-align:right">${esc(bw.runs ?? 0)}</td><td style="text-align:right"><b>${esc(bw.wickets ?? 0)}</b></td><td style="text-align:right">${esc(bw.economy ?? '0.00')}</td></tr>`
                        ).join('');
                        return `
                          <div style="margin-top:10px;border:1px solid #cbd5e1;border-radius:6px;overflow:hidden;">
                            <div style="background:#0f2452;color:#fff;padding:7px 12px;display:flex;justify-content:space-between;font-weight:700;font-size:12px;">
                              <span>${esc(inn.battingTeamName || inn.teamName || `Innings ${iIdx + 1}`)}</span>
                              <span>${esc(inn.totalRuns ?? inn.runs ?? 0)}/${esc(inn.wickets ?? 0)} (${esc(inn.overs ?? '0.0')} ov)</span>
                            </div>
                            <div style="padding:10px;">
                              <div style="font-weight:700;font-size:11px;margin-bottom:4px;">BATTING</div>
                              <table style="width:100%;border-collapse:collapse;font-size:11px;">
                                <thead><tr style="background:#f1f5f9;"><th style="text-align:left;padding:4px;">Batter</th><th style="text-align:left;padding:4px;">Dismissal</th><th style="text-align:right;padding:4px;">R</th><th style="text-align:right;padding:4px;">B</th><th style="text-align:right;padding:4px;">4s</th><th style="text-align:right;padding:4px;">6s</th><th style="text-align:right;padding:4px;">SR</th></tr></thead>
                                <tbody>${batters}</tbody>
                              </table>
                              <div style="font-weight:700;font-size:11px;margin:8px 0 4px;">BOWLING</div>
                              <table style="width:100%;border-collapse:collapse;font-size:11px;">
                                <thead><tr style="background:#f1f5f9;"><th style="text-align:left;padding:4px;">Bowler</th><th style="text-align:right;padding:4px;">O</th><th style="text-align:right;padding:4px;">M</th><th style="text-align:right;padding:4px;">R</th><th style="text-align:right;padding:4px;">W</th><th style="text-align:right;padding:4px;">Econ</th></tr></thead>
                                <tbody>${bowlers}</tbody>
                              </table>
                            </div>
                          </div>`;
                      }).join('');
                      const summaryText = sc?.resultSummary || m.result_summary || (m.winner_name ? `${m.winner_name} won` : '');
                      return `
                        <div style="margin-bottom:18px;padding:12px;border:1px solid #94a3b8;border-radius:8px;page-break-inside:avoid;">
                          <div style="display:flex;justify-content:space-between;align-items:center;">
                            <strong style="font-size:14px;">#${idx + 1} • ${esc(teamA)} vs ${esc(teamB)}</strong>
                            <span style="font-size:11px;font-weight:700;">${esc((m.status || 'SCHEDULED').toUpperCase())}</span>
                          </div>
                          <div style="font-size:12px;color:#475569;margin:4px 0;">${esc(m.tournament_name || 'Association Match')} | ${esc(m.match_date || 'TBD')} | ${esc(m.venue || 'District Stadium')}</div>
                          ${summaryText ? `<div style="font-size:12px;font-weight:700;color:#065f46;margin-bottom:4px;">${esc(summaryText)}</div>` : ''}
                          ${inningsHtml}
                        </div>`;
                    }).join('');
                    const tFilter = matchTournamentFilter === 'ALL' ? 'All Tournaments' : matchTournamentFilter;
                    const tmFilter = matchTeamFilter === 'ALL' ? 'All Teams' : matchTeamFilter;
                    const html = `<!DOCTYPE html><html><head><title>CFVD Match & Tournament Report</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;}td{padding:4px;border-bottom:1px solid #e2e8f0;}</style></head><body><h2>CFVD Official Match &amp; Tournament Report</h2><p><b>Tournament:</b> ${esc(tFilter)} | <b>Team:</b> ${esc(tmFilter)} | <b>Total Matches:</b> ${filteredMatches.length}</p>${matchesHtml}</body></html>`;
                    const iframe = document.createElement('iframe');
                    iframe.style.position = 'fixed';
                    iframe.style.right = '0';
                    iframe.style.bottom = '0';
                    iframe.style.width = '0';
                    iframe.style.height = '0';
                    iframe.style.border = '0';
                    document.body.appendChild(iframe);
                    const doc = iframe.contentWindow?.document;
                    if (doc && iframe.contentWindow) {
                      doc.open();
                      doc.write(html);
                      doc.close();
                      const cleanup = () => {
                        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
                      };
                      iframe.contentWindow.onafterprint = cleanup;
                      iframe.contentWindow.focus();
                      iframe.contentWindow.print();
                      setTimeout(cleanup, 1000);
                    }
                  }}
                >
                  <Ionicons name="print-outline" size={15} color="#ffffff" />
                  <Text style={styles.modalApproveBtnText}>Print Report</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowMatchReportModal(false)}>
                <Text style={styles.modalCancelBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          11E. COMPLETED MATCH SCORECARD REPORT MODAL (PRINTABLE)
          ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={!!matchScorecardModal}
        transparent
        animationType="fade"
        onRequestClose={() => setMatchScorecardModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalDialogMedium, { maxWidth: 820, width: '95%' }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Ionicons name="document-text-outline" size={20} color="#047857" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle} numberOfLines={1}>
                    {matchScorecardModal?.match?.team_a_name || 'Team A'} vs {matchScorecardModal?.match?.team_b_name || 'Team B'} — Match Report
                  </Text>
                  <Text style={styles.modalSubtitle} numberOfLines={1}>
                    {matchScorecardModal?.match?.tournament_name || 'District Championship'} • {matchScorecardModal?.match?.match_date || ''} • {matchScorecardModal?.match?.venue || ''}
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setMatchScorecardModal(null)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 500, padding: 18 }} showsVerticalScrollIndicator={true}>
              {matchScorecardModal?.loading ? (
                <View style={{ padding: 36, alignItems: 'center', gap: 10 }}>
                  <ActivityIndicator size="large" color="#059669" />
                  <Text style={{ color: '#64748b', fontSize: 13, fontWeight: '600' }}>Loading Batting & Bowling Scorecard...</Text>
                </View>
              ) : matchScorecardModal?.error ? (
                <View style={{ padding: 24, alignItems: 'center', gap: 6 }}>
                  <Ionicons name="alert-circle-outline" size={28} color="#dc2626" />
                  <Text style={{ color: '#b91c1c', fontSize: 13, fontWeight: '700' }}>{matchScorecardModal.error}</Text>
                </View>
              ) : (() => {
                const m = matchScorecardModal?.match || {};
                const sc = matchScorecardModal?.scorecard || {};
                const innings: any[] = Array.isArray(sc.innings) ? sc.innings : [];
                return (
                  <View style={{ gap: 16 }}>
                    {/* Match Summary Banner */}
                    <View style={{ backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0', borderRadius: 10, padding: 12, gap: 4 }}>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: '#065f46' }}>
                        {sc.resultSummary || m.result_summary || (m.winner_name ? `${m.winner_name} won` : 'Match Completed')}
                      </Text>
                      {Boolean(sc.toss || m.toss_winner) && (
                        <Text style={{ fontSize: 11.5, color: '#047857' }}>
                          Toss: {sc.toss || `${m.toss_winner} (${m.toss_decision || ''})`}
                        </Text>
                      )}
                    </View>

                    {innings.length === 0 ? (
                      <View style={{ padding: 20, backgroundColor: '#f8fafc', borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0' }}>
                        <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#334155', marginBottom: 6 }}>Team Scores</Text>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>
                          {m.team_a_name || 'Team A'}: {m.team_a_score ?? 0}/{m.team_a_wickets ?? 0} {m.team_a_overs ? `(${m.team_a_overs} ov)` : ''}
                        </Text>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a', marginTop: 4 }}>
                          {m.team_b_name || 'Team B'}: {m.team_b_score ?? 0}/{m.team_b_wickets ?? 0} {m.team_b_overs ? `(${m.team_b_overs} ov)` : ''}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: '#64748b', marginTop: 8 }}>
                          Detailed ball-by-ball batting & bowling scorecard entries were not recorded for this match.
                        </Text>
                      </View>
                    ) : (
                      innings.map((inn: any, iIdx: number) => {
                        const batters: any[] = Array.isArray(inn.batters) ? inn.batters : [];
                        const bowlers: any[] = Array.isArray(inn.bowlers) ? inn.bowlers : [];
                        const teamLabel = inn.battingTeamName || inn.teamName || `Innings ${iIdx + 1}`;
                        const totalRuns = inn.totalRuns ?? inn.runs ?? 0;
                        const wickets = inn.wickets ?? 0;
                        const overs = inn.overs ?? '0.0';
                        return (
                          <View key={inn.id || iIdx} style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, overflow: 'hidden', backgroundColor: '#ffffff' }}>
                            {/* Innings Header */}
                            <View style={{ backgroundColor: '#0f2452', paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={{ color: '#ffffff', fontSize: 13.5, fontWeight: '800' }}>
                                {teamLabel} (Innings {inn.inningsNumber || iIdx + 1})
                              </Text>
                              <Text style={{ color: '#fbbf24', fontSize: 14, fontWeight: '900' }}>
                                {totalRuns}/{wickets} ({overs} ov)
                              </Text>
                            </View>

                            {/* Batting Table */}
                            <View style={{ padding: 12, gap: 6 }}>
                              <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#1e293b', textTransform: 'uppercase' }}>Batting</Text>
                              <View style={{ flexDirection: 'row', backgroundColor: '#f1f5f9', paddingVertical: 6, paddingHorizontal: 8, borderRadius: 6 }}>
                                <Text style={{ flex: 2.2, fontSize: 11, fontWeight: '800', color: '#475569' }}>Batter</Text>
                                <Text style={{ flex: 2.2, fontSize: 11, fontWeight: '800', color: '#475569' }}>Dismissal</Text>
                                <Text style={{ flex: 0.7, fontSize: 11, fontWeight: '800', color: '#475569', textAlign: 'right' }}>R</Text>
                                <Text style={{ flex: 0.7, fontSize: 11, fontWeight: '800', color: '#475569', textAlign: 'right' }}>B</Text>
                                <Text style={{ flex: 0.6, fontSize: 11, fontWeight: '800', color: '#475569', textAlign: 'right' }}>4s</Text>
                                <Text style={{ flex: 0.6, fontSize: 11, fontWeight: '800', color: '#475569', textAlign: 'right' }}>6s</Text>
                                <Text style={{ flex: 0.9, fontSize: 11, fontWeight: '800', color: '#475569', textAlign: 'right' }}>SR</Text>
                              </View>
                              {batters.length === 0 ? (
                                <Text style={{ fontSize: 11.5, color: '#64748b', paddingVertical: 4 }}>No batting records.</Text>
                              ) : (
                                batters.map((b: any, bIdx: number) => (
                                  <View key={b.id || bIdx} style={{ flexDirection: 'row', paddingVertical: 5, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                                    <Text style={{ flex: 2.2, fontSize: 11.5, fontWeight: '700', color: '#0f172a' }} numberOfLines={1}>{b.name || 'Batter'}</Text>
                                    <Text style={{ flex: 2.2, fontSize: 11, color: '#475569' }} numberOfLines={1}>{b.dismissal || 'not out'}</Text>
                                    <Text style={{ flex: 0.7, fontSize: 11.5, fontWeight: '800', color: '#0f172a', textAlign: 'right' }}>{b.runs ?? 0}</Text>
                                    <Text style={{ flex: 0.7, fontSize: 11.5, color: '#334155', textAlign: 'right' }}>{b.balls ?? 0}</Text>
                                    <Text style={{ flex: 0.6, fontSize: 11.5, color: '#334155', textAlign: 'right' }}>{b.fours ?? 0}</Text>
                                    <Text style={{ flex: 0.6, fontSize: 11.5, color: '#334155', textAlign: 'right' }}>{b.sixes ?? 0}</Text>
                                    <Text style={{ flex: 0.9, fontSize: 11.5, color: '#334155', textAlign: 'right' }}>{b.strikeRate ?? 0}</Text>
                                  </View>
                                ))
                              )}
                              {inn.extras?.breakdown ? (
                                <Text style={{ fontSize: 11, color: '#475569', marginTop: 4 }}>
                                  Extras: {inn.extras.total ?? 0} ({inn.extras.breakdown})
                                </Text>
                              ) : null}
                            </View>

                            {/* Bowling Table */}
                            <View style={{ padding: 12, paddingTop: 4, gap: 6 }}>
                              <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#1e293b', textTransform: 'uppercase' }}>Bowling</Text>
                              <View style={{ flexDirection: 'row', backgroundColor: '#f1f5f9', paddingVertical: 6, paddingHorizontal: 8, borderRadius: 6 }}>
                                <Text style={{ flex: 2.6, fontSize: 11, fontWeight: '800', color: '#475569' }}>Bowler</Text>
                                <Text style={{ flex: 0.8, fontSize: 11, fontWeight: '800', color: '#475569', textAlign: 'right' }}>O</Text>
                                <Text style={{ flex: 0.7, fontSize: 11, fontWeight: '800', color: '#475569', textAlign: 'right' }}>M</Text>
                                <Text style={{ flex: 0.8, fontSize: 11, fontWeight: '800', color: '#475569', textAlign: 'right' }}>R</Text>
                                <Text style={{ flex: 0.8, fontSize: 11, fontWeight: '800', color: '#475569', textAlign: 'right' }}>W</Text>
                                <Text style={{ flex: 1.0, fontSize: 11, fontWeight: '800', color: '#475569', textAlign: 'right' }}>Econ</Text>
                              </View>
                              {bowlers.length === 0 ? (
                                <Text style={{ fontSize: 11.5, color: '#64748b', paddingVertical: 4 }}>No bowling records.</Text>
                              ) : (
                                bowlers.map((bw: any, bwIdx: number) => (
                                  <View key={bw.id || bwIdx} style={{ flexDirection: 'row', paddingVertical: 5, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                                    <Text style={{ flex: 2.6, fontSize: 11.5, fontWeight: '700', color: '#0f172a' }} numberOfLines={1}>{bw.name || 'Bowler'}</Text>
                                    <Text style={{ flex: 0.8, fontSize: 11.5, color: '#334155', textAlign: 'right' }}>{bw.overs ?? '0.0'}</Text>
                                    <Text style={{ flex: 0.7, fontSize: 11.5, color: '#334155', textAlign: 'right' }}>{bw.maidens ?? 0}</Text>
                                    <Text style={{ flex: 0.8, fontSize: 11.5, color: '#334155', textAlign: 'right' }}>{bw.runs ?? 0}</Text>
                                    <Text style={{ flex: 0.8, fontSize: 11.5, fontWeight: '800', color: '#0f172a', textAlign: 'right' }}>{bw.wickets ?? 0}</Text>
                                    <Text style={{ flex: 1.0, fontSize: 11.5, color: '#334155', textAlign: 'right' }}>{bw.economy ?? '0.00'}</Text>
                                  </View>
                                ))
                              )}
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>
                );
              })()}
            </ScrollView>

            <View style={styles.modalFooter}>
              {Platform.OS === 'web' && typeof window !== 'undefined' && !matchScorecardModal?.loading && (
                <TouchableOpacity
                  style={[styles.modalApproveBtn, { backgroundColor: '#059669', flexDirection: 'row', alignItems: 'center', gap: 6 }]}
                  onPress={() => {
                    const m = matchScorecardModal?.match || {};
                    const sc = matchScorecardModal?.scorecard || {};
                    const innings: any[] = Array.isArray(sc.innings) ? sc.innings : [];
                    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    const inningsHtml = innings.length === 0
                      ? `<div style="margin-top:14px;padding:12px;border:1px solid #cbd5e1;border-radius:8px;">
                           <p><strong>${esc(m.team_a_name || 'Team A')}:</strong> ${esc(m.team_a_score ?? 0)}/${esc(m.team_a_wickets ?? 0)}</p>
                           <p><strong>${esc(m.team_b_name || 'Team B')}:</strong> ${esc(m.team_b_score ?? 0)}/${esc(m.team_b_wickets ?? 0)}</p>
                         </div>`
                      : innings.map((inn: any, idx: number) => {
                        const batters = (inn.batters || []).map((b: any) =>
                          `<tr><td>${esc(b.name)}</td><td>${esc(b.dismissal || 'not out')}</td><td style="text-align:right"><b>${esc(b.runs ?? 0)}</b></td><td style="text-align:right">${esc(b.balls ?? 0)}</td><td style="text-align:right">${esc(b.fours ?? 0)}</td><td style="text-align:right">${esc(b.sixes ?? 0)}</td><td style="text-align:right">${esc(b.strikeRate ?? 0)}</td></tr>`
                        ).join('');
                        const bowlers = (inn.bowlers || []).map((bw: any) =>
                          `<tr><td>${esc(bw.name)}</td><td style="text-align:right">${esc(bw.overs ?? '0.0')}</td><td style="text-align:right">${esc(bw.maidens ?? 0)}</td><td style="text-align:right">${esc(bw.runs ?? 0)}</td><td style="text-align:right"><b>${esc(bw.wickets ?? 0)}</b></td><td style="text-align:right">${esc(bw.economy ?? '0.00')}</td></tr>`
                        ).join('');
                        return `
                            <div style="margin-top:16px;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;">
                              <div style="background:#0f2452;color:#fff;padding:10px 14px;display:flex;justify-content:space-between;font-weight:700;">
                                <span>${esc(inn.battingTeamName || inn.teamName || `Innings ${idx + 1}`)}</span>
                                <span>${esc(inn.totalRuns ?? inn.runs ?? 0)}/${esc(inn.wickets ?? 0)} (${esc(inn.overs ?? '0.0')} ov)</span>
                              </div>
                              <div style="padding:12px;">
                                <h4 style="margin:0 0 6px;">Batting</h4>
                                <table style="width:100%;border-collapse:collapse;font-size:12px;">
                                  <thead><tr style="background:#f1f5f9;"><th style="text-align:left;padding:6px;">Batter</th><th style="text-align:left;padding:6px;">Dismissal</th><th style="text-align:right;padding:6px;">R</th><th style="text-align:right;padding:6px;">B</th><th style="text-align:right;padding:6px;">4s</th><th style="text-align:right;padding:6px;">6s</th><th style="text-align:right;padding:6px;">SR</th></tr></thead>
                                  <tbody>${batters}</tbody>
                                </table>
                                <h4 style="margin:14px 0 6px;">Bowling</h4>
                                <table style="width:100%;border-collapse:collapse;font-size:12px;">
                                  <thead><tr style="background:#f1f5f9;"><th style="text-align:left;padding:6px;">Bowler</th><th style="text-align:right;padding:6px;">O</th><th style="text-align:right;padding:6px;">M</th><th style="text-align:right;padding:6px;">R</th><th style="text-align:right;padding:6px;">W</th><th style="text-align:right;padding:6px;">Econ</th></tr></thead>
                                  <tbody>${bowlers}</tbody>
                                </table>
                              </div>
                            </div>`;
                      }).join('');
                    const html = `<!DOCTYPE html><html><head><title>Match Report - ${esc(m.team_a_name)} vs ${esc(m.team_b_name)}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;}td{padding:5px 6px;border-bottom:1px solid #e2e8f0;}</style></head><body><h2>CFVD Official Match Scorecard Report</h2><p><b>${esc(m.team_a_name || 'Team A')} vs ${esc(m.team_b_name || 'Team B')}</b> | ${esc(m.tournament_name || '')} | ${esc(m.match_date || '')} | ${esc(m.venue || '')}</p><p style="color:#065f46;font-weight:700;">${esc(sc.resultSummary || m.result_summary || '')}</p>${inningsHtml}</body></html>`;
                    const iframe = document.createElement('iframe');
                    iframe.style.position = 'fixed';
                    iframe.style.right = '0';
                    iframe.style.bottom = '0';
                    iframe.style.width = '0';
                    iframe.style.height = '0';
                    iframe.style.border = '0';
                    document.body.appendChild(iframe);
                    const doc = iframe.contentWindow?.document;
                    if (doc && iframe.contentWindow) {
                      doc.open();
                      doc.write(html);
                      doc.close();
                      const cleanup = () => {
                        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
                      };
                      iframe.contentWindow.onafterprint = cleanup;
                      iframe.contentWindow.focus();
                      iframe.contentWindow.print();
                      setTimeout(cleanup, 1000);
                    }
                  }}
                >
                  <Ionicons name="print-outline" size={15} color="#ffffff" />
                  <Text style={styles.modalApproveBtnText}>Print Report</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setMatchScorecardModal(null)}>
                <Text style={styles.modalCancelBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          12. ENHANCED SCHEDULE / RESCHEDULE MATCH MODAL
          ───────────────────────────────────────────────────────────── */}
      {/* Minimized Dock Bar at Bottom Right */}
      {scheduleModalOpen && scheduleModalMinimized && (
        <View style={styles.minimizedDockBar}>
          <View style={styles.minimizedDockLeft}>
            <View style={styles.minimizedDockIconBox}>
              <MaterialCommunityIcons name="cricket" size={16} color="#fbbf24" />
            </View>
            <View>
              <Text style={styles.minimizedDockTitle}>Match Fixture in Progress</Text>
              <Text style={styles.minimizedDockSub}>
                {scheduleForm.team_a_id || 'Team A'} vs {scheduleForm.team_b_id || 'Team B'} • {scheduleForm.match_date} {scheduleForm.match_time}
              </Text>
            </View>
          </View>
          <View style={styles.minimizedDockActions}>
            <TouchableOpacity
              style={[styles.minimizedRestoreBtn, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
              onPress={() => setScheduleModalMinimized(false)}
              activeOpacity={0.8}
            >
              <Ionicons name="expand-outline" size={13} color="#ffffff" />
              <Text style={styles.minimizedRestoreBtnText}>Restore</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.minimizedCloseBtn}
              onPress={() => {
                setScheduleModalMinimized(false);
                setScheduleModalOpen(false);
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="close" size={15} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal
        visible={scheduleModalOpen && !scheduleModalMinimized}
        transparent
        animationType="fade"
        onRequestClose={handleCloseScheduleModal}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalDialogLarge, styles.scheduleModalDialog, scheduleModalMaximized && styles.modalDialogMaximized]}>
            {/* Modal Header with Icon and Top Controls: Minimize, Maximize, and Red Close */}
            <View style={styles.modalHeader}>
              <View style={styles.scheduleModalHeaderLeft}>
                <View style={styles.scheduleModalHeaderIconBox}>
                  <MaterialCommunityIcons name="cricket" size={20} color="#0f172a" />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {editingMatch ? (
                      <Ionicons name="create-outline" size={18} color="#0f172a" />
                    ) : (
                      <MaterialCommunityIcons name="cricket" size={18} color="#0f172a" />
                    )}
                    <Text style={styles.modalTitle}>
                      {editingMatch ? 'Edit Match Schedule' : 'Schedule Match'}
                    </Text>
                  </View>
                  {editingMatch ? (
                    <Text style={styles.modalSubtitle}>
                      {`Update match logistics, timing, venue, or accredited officials for Match ${editingMatch.id}`}
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* Window Controls: Minimize, Maximize, and Red Close */}
              <View style={styles.modalHeaderControls}>
                {/* Minimize Button */}
                <TouchableOpacity
                  style={[styles.modalWindowBtn, styles.modalMinimizeBtn]}
                  onPress={() => setScheduleModalMinimized(true)}
                  activeOpacity={0.7}
                  accessibilityLabel="Minimize Window"
                >
                  <Ionicons name="remove" size={16} color="#475569" />
                </TouchableOpacity>

                {/* Maximize / Restore Button */}
                <TouchableOpacity
                  style={[styles.modalWindowBtn, styles.modalMaximizeBtn]}
                  onPress={() => setScheduleModalMaximized(prev => !prev)}
                  activeOpacity={0.7}
                  accessibilityLabel="Maximize Window"
                >
                  <Ionicons name={scheduleModalMaximized ? 'contract-outline' : 'expand-outline'} size={15} color="#475569" />
                </TouchableOpacity>

                {/* Close Button: Red on top (Requirement 3.G: Checks unsaved changes) */}
                <TouchableOpacity
                  style={[styles.modalWindowBtn, styles.modalCloseRedBtn]}
                  onPress={handleCloseScheduleModal}
                  activeOpacity={0.7}
                  accessibilityLabel="Close Window"
                >
                  <Ionicons name="close" size={16} color="#ffffff" />
                </TouchableOpacity>
              </View>
            </View>

            {/* ───────────────────────────────────────────────────────
                GUIDED 3-STEP PROGRESS INDICATOR (Requirement 2)
                ─────────────────────────────────────────────────────── */}
            <View style={styles.stepProgressBarContainer}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.stepProgressBar}
              >
                {/* Step 1: Tournament */}
                <TouchableOpacity
                  style={[styles.stepItem, scheduleStep === 1 && styles.stepItemActive, scheduleStep > 1 && styles.stepItemDone]}
                  onPress={() => setScheduleStep(1)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.stepCircle, scheduleStep === 1 && styles.stepCircleActive, scheduleStep > 1 && styles.stepCircleDone]}>
                    <Text style={[styles.stepCircleText, (scheduleStep === 1 || scheduleStep > 1) && styles.stepCircleTextActive]}>
                      {scheduleStep > 1 ? '✓' : '1'}
                    </Text>
                  </View>
                  <View style={styles.stepTextWrap}>
                    <Text style={[styles.stepNumberLabel, scheduleStep === 1 && styles.stepNumberLabelActive]}>STEP 1</Text>
                    <Text style={[styles.stepTitleLabel, scheduleStep === 1 && styles.stepTitleLabelActive]}>Tournament</Text>
                  </View>
                </TouchableOpacity>

                <View style={[styles.stepConnectorLine, scheduleStep >= 2 && styles.stepConnectorLineActive]} />

                {/* Step 2: Teams & Venue */}
                <TouchableOpacity
                  style={[styles.stepItem, scheduleStep === 2 && styles.stepItemActive, scheduleStep > 2 && styles.stepItemDone]}
                  onPress={() => {
                    if (scheduleForm.tournament_name) setScheduleStep(2);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={[styles.stepCircle, scheduleStep === 2 && styles.stepCircleActive, scheduleStep > 2 && styles.stepCircleDone]}>
                    <Text style={[styles.stepCircleText, (scheduleStep === 2 || scheduleStep > 2) && styles.stepCircleTextActive]}>
                      {scheduleStep > 2 ? '✓' : '2'}
                    </Text>
                  </View>
                  <View style={styles.stepTextWrap}>
                    <Text style={[styles.stepNumberLabel, scheduleStep === 2 && styles.stepNumberLabelActive]}>STEP 2</Text>
                    <Text style={[styles.stepTitleLabel, scheduleStep === 2 && styles.stepTitleLabelActive]}>Teams & Venue</Text>
                  </View>
                </TouchableOpacity>

                <View style={[styles.stepConnectorLine, scheduleStep >= 3 && styles.stepConnectorLineActive]} />

                {/* Step 3: Match Details */}
                <TouchableOpacity
                  style={[styles.stepItem, scheduleStep === 3 && styles.stepItemActive]}
                  onPress={() => {
                    if (scheduleForm.tournament_name && scheduleForm.team_a_id && scheduleForm.team_b_id && scheduleForm.venue) {
                      setScheduleStep(3);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <View style={[styles.stepCircle, scheduleStep === 3 && styles.stepCircleActive]}>
                    <Text style={[styles.stepCircleText, scheduleStep === 3 && styles.stepCircleTextActive]}>3</Text>
                  </View>
                  <View style={styles.stepTextWrap}>
                    <Text style={[styles.stepNumberLabel, scheduleStep === 3 && styles.stepNumberLabelActive]}>STEP 3</Text>
                    <Text style={[styles.stepTitleLabel, scheduleStep === 3 && styles.stepTitleLabelActive]}>Match Details</Text>
                  </View>
                </TouchableOpacity>
              </ScrollView>
            </View>

            {/* Scrollable Form Body */}
            <ScrollView style={styles.scheduleModalBodyScroll} showsVerticalScrollIndicator={true}>
              {Boolean(scheduleFormError) && (
                <View style={[styles.formErrorBoxCompact, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                  <Ionicons name="warning" size={14} color="#dc2626" />
                  <Text style={styles.formErrorText}>{scheduleFormError}</Text>
                </View>
              )}

              {/* ───────────────────────────────────────────────────────
                  STEP 1: TOURNAMENT SELECTION (Requirement 2 - Step 1)
                  ─────────────────────────────────────────────────────── */}
              {scheduleStep === 1 && (
                <View style={styles.stepSectionContainer}>
                  <View style={styles.stepHeaderCard}>
                    <View style={[styles.stepHeaderCardLeft, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                      <Ionicons name="trophy" size={16} color="#d97706" />
                      <Text style={styles.stepHeaderTitle}>Select Tournament Championship</Text>
                    </View>
                    <View style={styles.stepTagPill}>
                      <Text style={styles.stepTagPillText}>AFFILIATED SEASON 2026</Text>
                    </View>
                  </View>

                  {/* Tournament Dropdown from Database */}
                  <View style={{ marginTop: 14 }}>
                    <Text style={styles.formFieldLabel}>Select Tournament *</Text>
                    <View style={styles.timeInputContainer}>
                      <TextInput
                        style={[styles.formTextInputCompact, { paddingRight: 40 }]}
                        placeholder="Type to search or select championship..."
                        placeholderTextColor="#94a3b8"
                        value={tournamentDropdownOpen ? tournamentSearchQuery : (scheduleForm.tournament_name || '')}
                        onChangeText={(val) => {
                          setTournamentSearchQuery(val);
                          if (!tournamentDropdownOpen) setTournamentDropdownOpen(true);
                        }}
                        onFocus={() => {
                          setTournamentDropdownOpen(true);
                          setTournamentSearchQuery('');
                        }}
                      />
                      <TouchableOpacity
                        style={styles.fieldDropdownIconBtn}
                        onPress={() => {
                          const nextOpen = !tournamentDropdownOpen;
                          if (nextOpen) setTournamentSearchQuery('');
                          setTournamentDropdownOpen(nextOpen);
                        }}
                        activeOpacity={0.7}
                      >
                        <Text style={{ fontSize: 13, color: '#64748b' }}>{tournamentDropdownOpen ? '▲' : '▼'}</Text>
                      </TouchableOpacity>
                    </View>

                    {tournamentDropdownOpen && (
                      <View style={[styles.dropdownTablePanelCompact, { maxHeight: 220, marginTop: 4 }]}>
                        <ScrollView style={styles.dropdownTableScrollCompact} nestedScrollEnabled={true}>
                          {availableTournaments
                            .filter(t => !tournamentSearchQuery.trim() || t.name.toLowerCase().includes(tournamentSearchQuery.trim().toLowerCase()))
                            .map(t => (
                              <TouchableOpacity
                                key={`t-${t.id}`}
                                style={[
                                  styles.dropdownTableRowCompact,
                                  scheduleForm.tournament_name === t.name && { backgroundColor: '#f0fdf4' }
                                ]}
                                onPress={() => {
                                  const oversNum = t.overs || (t.format === 'ODI' || t.format === 'One Day' ? 50 : t.format === 'T10' || t.format === '10-Overs' ? 10 : 20);
                                  const fmt = t.format || (oversNum === 50 ? 'One Day' : oversNum === 10 ? '10-Overs' : 'T20');
                                  setScheduleForm(prev => ({
                                    ...prev,
                                    tournament_id: t.id,
                                    tournament_name: t.name,
                                    overs: oversNum,
                                    match_type: fmt
                                  }));
                                  setCustomTournamentInput(t.name);
                                  setTournamentDropdownOpen(false);
                                  setTournamentSearchQuery('');
                                  setScheduleFormError(null);
                                }}
                              >
                                <View style={{ flex: 1 }}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                    <Ionicons name="trophy-outline" size={13} color="#d97706" />
                                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>{t.name}</Text>
                                  </View>
                                  <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                                    {t.format} ({t.overs || 20} Overs) • {t.season}{t.end_date ? ` • Ends ${t.end_date}` : ''}
                                  </Text>
                                </View>
                                {scheduleForm.tournament_name === t.name && (
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                                    <Ionicons name="checkmark" size={13} color="#16a34a" />
                                    <Text style={{ fontSize: 12, color: '#16a34a', fontWeight: '800' }}>Selected</Text>
                                  </View>
                                )}
                              </TouchableOpacity>
                            ))}
                          {availableTournaments.filter(t => !tournamentSearchQuery.trim() || t.name.toLowerCase().includes(tournamentSearchQuery.trim().toLowerCase())).length === 0 && (
                            <View style={{ padding: 12, alignItems: 'center' }}>
                              <Text style={{ fontSize: 12, color: '#94a3b8' }}>
                                {availableTournaments.length === 0
                                  ? 'No active or upcoming tournaments available.'
                                  : 'No tournaments match your search.'}
                              </Text>
                            </View>
                          )}
                        </ScrollView>
                      </View>
                    )}
                  </View>

                  {/* Dynamic Registered Teams Preview for Selected Tournament */}
                  {scheduleForm.tournament_name ? (
                    <View style={styles.tournamentAssignedBox}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          <Ionicons name="checkmark-circle" size={15} color="#16a34a" />
                          <Text style={styles.tournamentAssignedTitle}>
                            Assigned Championship: <Text style={{ color: '#166534', fontWeight: '800' }}>{scheduleForm.tournament_name}</Text>
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={styles.eligibleTeamsPill}
                          onPress={() => setEligibleClubsDropdownOpen(prev => !prev)}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.eligibleTeamsPillText}>
                            {availableTeams.length} Clubs Eligible {eligibleClubsDropdownOpen ? '▲' : '▼'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      <Text style={styles.tournamentAssignedSub}>
                        Competing clubs in Step 2 will dynamically load registered squads for this championship.
                      </Text>

                      {/* Dropdown Toggle Bar */}
                      <TouchableOpacity
                        style={styles.eligibleClubsToggleBar}
                        onPress={() => setEligibleClubsDropdownOpen(prev => !prev)}
                        activeOpacity={0.75}
                      >
                        <Text style={styles.eligibleClubsToggleText}>
                          {eligibleClubsDropdownOpen ? '▲ Hide Eligible Clubs' : `▼ Click to Dropdown & View All (${availableTeams.length}) Clubs`}
                        </Text>
                      </TouchableOpacity>

                      {/* Dropdown Expanded View */}
                      {eligibleClubsDropdownOpen ? (
                        <View style={styles.eligibleClubsDropdownContainer}>
                          <View style={[styles.eligibleClubsDropdownHeader, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                            <MaterialCommunityIcons name="cricket" size={14} color="#0f172a" />
                            <Text style={styles.eligibleClubsDropdownHeaderText}>
                              All Eligible Clubs for {scheduleForm.tournament_name} ({availableTeams.length}):
                            </Text>
                          </View>
                          <ScrollView style={styles.eligibleClubsDropdownScroll} nestedScrollEnabled={true}>
                            {availableTeams.map((tm, idx) => (
                              <View key={`all-team-${tm.id || idx}`} style={styles.eligibleClubRow}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                                  <Text style={styles.eligibleClubIndex}>{idx + 1}.</Text>
                                  <MaterialCommunityIcons name="cricket" size={13} color="#059669" />
                                  <Text style={styles.eligibleClubName}>{tm.name}</Text>
                                </View>
                                {tm.taluk ? (
                                  <View style={styles.eligibleClubTalukBadge}>
                                    <Text style={styles.eligibleClubTalukText}>{tm.taluk}</Text>
                                  </View>
                                ) : null}
                              </View>
                            ))}
                          </ScrollView>
                        </View>
                      ) : (
                        /* Compact Preview Chips when collapsed */
                        <View style={styles.teamBadgePreviewRow}>
                          {availableTeams.slice(0, 5).map(tm => (
                            <View key={tm.id} style={[styles.teamMiniChip, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                              <MaterialCommunityIcons name="cricket" size={11} color="#059669" />
                              <Text style={styles.teamMiniChipText}>{tm.name}</Text>
                            </View>
                          ))}
                          {availableTeams.length > 5 && (
                            <TouchableOpacity
                              style={[styles.teamMiniChip, { backgroundColor: '#fef3c7', borderColor: '#fde68a' }]}
                              onPress={() => setEligibleClubsDropdownOpen(true)}
                              activeOpacity={0.7}
                            >
                              <Text style={[styles.teamMiniChipText, { color: '#92400e', fontWeight: '800' }]}>
                                +{availableTeams.length - 5} More (Click to view all)
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      )}
                    </View>
                  ) : (
                    <View style={[styles.inlineWarningAlert, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                      <Ionicons name="warning" size={15} color="#b45309" />
                      <Text style={styles.inlineWarningAlertText}>
                        Please select or type a tournament above to proceed to team and venue selection.
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {/* ───────────────────────────────────────────────────────
                  STEP 2: TEAMS AND VENUE (Dynamic Teams & Google Maps Picker)
                  ─────────────────────────────────────────────────────── */}
              {scheduleStep === 2 && (
                <View style={styles.stepSectionContainer}>
                  <View style={styles.stepHeaderCard}>
                    <View style={[styles.stepHeaderCardLeft, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                      <MaterialCommunityIcons name="cricket" size={16} color="#059669" />
                      <Text style={styles.stepHeaderTitle}>Teams & Venue</Text>
                    </View>
                    <View style={styles.stepTagPill}>
                      <Text style={styles.stepTagPillText}>STEP 2 OF 3</Text>
                    </View>
                  </View>

                  {/* Match Stage & Group Selection Row */}
                  {(() => {
                    const hasLeagueGroups =
                      (Array.isArray(selectedScheduleTournament?.groups) && selectedScheduleTournament.groups.length > 0) ||
                      (scheduleTournamentProgression?.groups && Object.keys(scheduleTournamentProgression.groups).length > 0);
                    const hasSlGroups =
                      (Array.isArray(selectedScheduleTournament?.super_league_groups) && selectedScheduleTournament.super_league_groups.length > 0) ||
                      (scheduleTournamentProgression?.super_league_groups && Object.keys(scheduleTournamentProgression.super_league_groups).length > 0);
                    const leagueDone = Boolean(scheduleTournamentProgression?.league_completed);
                    const slDone = Boolean(scheduleTournamentProgression?.super_league_completed);
                    const sfDone = Boolean(scheduleTournamentProgression?.semi_final_completed);

                    const stageOptions = [
                      { key: 'LEAGUE' as const, label: 'League Match', unlocked: true, reason: '' },
                      {
                        key: 'SUPER_LEAGUE' as const,
                        label: 'Super League Match',
                        unlocked: leagueDone && hasSlGroups,
                        reason: !hasLeagueGroups
                          ? 'Create League groups in Tournament first'
                          : !leagueDone
                            ? 'Complete all League matches first'
                            : 'Split Super League groups in Tournament Edit Step 3'
                      },
                      {
                        key: 'SEMI_FINAL' as const,
                        label: 'Semi Final Match',
                        unlocked: slDone,
                        reason: !leagueDone
                          ? 'Complete League & Super League matches first'
                          : 'Complete all Super League matches first'
                      },
                      {
                        key: 'FINAL' as const,
                        label: 'Final Match',
                        unlocked: sfDone,
                        reason: !slDone
                          ? 'Complete Super League & Semi Final matches first'
                          : 'Complete all Semi Final matches first'
                      }
                    ];
                    const currentStageMeta = stageOptions.find(s => s.key === scheduleForm.stage) || stageOptions[0];
                    const needsGroup = scheduleForm.stage === 'LEAGUE' || scheduleForm.stage === 'SUPER_LEAGUE';

                    return (
                      <View style={[styles.twoColFormGrid, { marginBottom: 14 }]}>
                        {/* Field 1: Match (Stage) */}
                        <View style={styles.colFormCard}>
                          <View style={styles.fieldLabelRow}>
                            <Text style={styles.formFieldLabel}>Match *</Text>
                          </View>
                          <TouchableOpacity
                            style={[styles.formTextInputCompact, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
                            onPress={() => {
                              setStageDropdownOpen(!stageDropdownOpen);
                              setGroupDropdownOpen(false);
                              setTeamADropdownOpen(false);
                              setTeamBDropdownOpen(false);
                            }}
                            activeOpacity={0.8}
                          >
                            <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#0f172a' }}>
                              {currentStageMeta.label}
                            </Text>
                            <Text style={{ fontSize: 13, color: '#64748b' }}>{stageDropdownOpen ? '▲' : '▼'}</Text>
                          </TouchableOpacity>

                          {stageDropdownOpen && (
                            <View style={[styles.dropdownTablePanelCompact, { marginTop: 4 }]}>
                              <ScrollView style={styles.dropdownTableScrollCompact} nestedScrollEnabled={true}>
                                {stageOptions.map(opt => {
                                  const isCurrent = scheduleForm.stage === opt.key;
                                  const canSelect = opt.unlocked || (editingMatch && (editingMatch.stage || '').toUpperCase() === opt.key);
                                  return (
                                    <TouchableOpacity
                                      key={opt.key}
                                      style={[
                                        styles.dropdownTableRowCompact,
                                        !canSelect && { opacity: 0.5, backgroundColor: '#f8fafc' }
                                      ]}
                                      onPress={() => {
                                        if (!canSelect) {
                                          showWarning('Stage Locked', opt.reason);
                                          return;
                                        }
                                        setScheduleForm(prev => ({
                                          ...prev,
                                          stage: opt.key,
                                          group_id: '',
                                          group_name: '',
                                          team_a_id: '',
                                          team_a_name: '',
                                          team_b_id: '',
                                          team_b_name: ''
                                        }));
                                        setStageDropdownOpen(false);
                                        setScheduleFormError(null);
                                      }}
                                      activeOpacity={canSelect ? 0.8 : 1}
                                    >
                                      <View style={{ flex: 1 }}>
                                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                          <Text style={{ fontSize: 13, fontWeight: isCurrent ? '800' : '700', color: canSelect ? '#0f172a' : '#64748b' }}>
                                            {canSelect ? '🏏' : '🔒'} {opt.label}
                                          </Text>
                                          {isCurrent && <Text style={{ fontSize: 11, fontWeight: '800', color: '#059669' }}>Selected</Text>}
                                        </View>
                                        {!canSelect && opt.reason ? (
                                          <Text style={{ fontSize: 11, color: '#dc2626', marginTop: 2 }}>{opt.reason}</Text>
                                        ) : null}
                                      </View>
                                    </TouchableOpacity>
                                  );
                                })}
                              </ScrollView>
                            </View>
                          )}
                        </View>

                        {/* Field 2: Group */}
                        <View style={styles.colFormCard}>
                          <View style={styles.fieldLabelRow}>
                            <Text style={styles.formFieldLabel}>
                              Group {needsGroup && availableStageGroups.length > 0 ? '*' : ''}
                            </Text>
                          </View>
                          {needsGroup ? (
                            <>
                              <TouchableOpacity
                                style={[styles.formTextInputCompact, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
                                onPress={() => {
                                  setGroupDropdownOpen(!groupDropdownOpen);
                                  setStageDropdownOpen(false);
                                  setTeamADropdownOpen(false);
                                  setTeamBDropdownOpen(false);
                                }}
                                activeOpacity={0.8}
                              >
                                <Text style={{ fontSize: 13.5, fontWeight: '700', color: scheduleForm.group_name ? '#0f172a' : '#94a3b8' }}>
                                  {scheduleForm.group_name || (availableStageGroups.length > 0 ? 'Select Group...' : 'No groups in tournament')}
                                </Text>
                                <Text style={{ fontSize: 13, color: '#64748b' }}>{groupDropdownOpen ? '▲' : '▼'}</Text>
                              </TouchableOpacity>

                              {groupDropdownOpen && (
                                <View style={[styles.dropdownTablePanelCompact, { marginTop: 4 }]}>
                                  <ScrollView style={styles.dropdownTableScrollCompact} nestedScrollEnabled={true}>
                                    {availableStageGroups.length === 0 ? (
                                      <View style={styles.dropdownTableRowCompact}>
                                        <Text style={{ fontSize: 12, color: '#64748b' }}>No groups configured for this stage.</Text>
                                      </View>
                                    ) : (
                                      availableStageGroups.map((grp: any) => (
                                        <TouchableOpacity
                                          key={`grp-${grp.id}`}
                                          style={styles.dropdownTableRowCompact}
                                          onPress={() => {
                                            setScheduleForm(prev => ({
                                              ...prev,
                                              group_id: grp.id,
                                              group_name: grp.name,
                                              team_a_id: '',
                                              team_a_name: '',
                                              team_b_id: '',
                                              team_b_name: ''
                                            }));
                                            setGroupDropdownOpen(false);
                                            setScheduleFormError(null);
                                          }}
                                          activeOpacity={0.8}
                                        >
                                          <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>
                                            📁 {grp.name}
                                          </Text>
                                          <Text style={{ fontSize: 11, color: '#64748b' }}>
                                            {(grp.teams || []).length} team(s)
                                          </Text>
                                        </TouchableOpacity>
                                      ))
                                    )}
                                  </ScrollView>
                                </View>
                              )}
                            </>
                          ) : (
                            <View style={[styles.formTextInputCompact, { justifyContent: 'center', backgroundColor: '#f8fafc' }]}>
                              <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#475569' }}>
                                {scheduleForm.stage === 'SEMI_FINAL'
                                  ? `Top 1 per Super League Group (${stageFilteredTeams.length} team${stageFilteredTeams.length === 1 ? '' : 's'})`
                                  : `Semi Final Winners (${stageFilteredTeams.length} team${stageFilteredTeams.length === 1 ? '' : 's'})`}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    );
                  })()}

                  {/* Competing Teams Grid (Dynamic Custom Name + Registered Selectors) */}
                  <View style={styles.twoColFormGrid}>
                    {/* Team 1 (Home Club) */}
                    <View style={styles.colFormCard}>
                      <View style={styles.fieldLabelRow}>
                        <Text style={styles.formFieldLabel}>Team 1 (Home Club) *</Text>
                      </View>

                      {/* Direct Editable Dynamic Team 1 Name with Integrated Dropdown */}
                      <View style={styles.timeInputContainer}>
                        <TextInput
                          style={[styles.formTextInputCompact, { paddingRight: 40 }]}
                          placeholder="Type Team 1 or pick from clubs..."
                          placeholderTextColor="#94a3b8"
                          value={scheduleForm.team_a_name || ''}
                          onChangeText={(val) => {
                            setScheduleForm(prev => ({
                              ...prev,
                              team_a_name: val,
                              team_a_id: prev.team_a_id && (prev.team_a_id.startsWith('TEAM-CFVD-') || prev.team_a_id.startsWith('TEAM-VRD-')) ? prev.team_a_id : (val ? val.trim() : '')
                            }));
                            setTeamSearchQueryA(val);
                            if (!teamADropdownOpen) setTeamADropdownOpen(true);
                            setScheduleFormError(null);
                          }}
                          onFocus={() => {
                            setTeamADropdownOpen(true);
                            setTeamBDropdownOpen(false);
                          }}
                        />
                        <TouchableOpacity
                          style={styles.fieldDropdownIconBtn}
                          onPress={() => {
                            setTeamADropdownOpen(!teamADropdownOpen);
                            setTeamBDropdownOpen(false);
                            setVenueDropdownOpen(false);
                          }}
                          activeOpacity={0.7}
                        >
                          <Text style={{ fontSize: 13, color: '#64748b' }}>{teamADropdownOpen ? '▲' : '▼'}</Text>
                        </TouchableOpacity>
                      </View>

                      {teamADropdownOpen && (
                        <View style={[styles.dropdownTablePanelCompact, { marginTop: 4 }]}>
                          <ScrollView style={styles.dropdownTableScrollCompact} nestedScrollEnabled={true}>
                            {stageFilteredTeams
                              .filter(tm => {
                                if (scheduleForm.team_b_name && (tm.name.toLowerCase().trim() === scheduleForm.team_b_name.toLowerCase().trim() || (scheduleForm.team_b_id && tm.id === scheduleForm.team_b_id))) {
                                  return false;
                                }
                                return !teamSearchQueryA || tm.name.toLowerCase().includes(teamSearchQueryA.toLowerCase());
                              })
                              .map(tm => (
                                <TouchableOpacity
                                  key={`dd-a-${tm.id}`}
                                  style={styles.dropdownTableRowCompact}
                                  onPress={() => {
                                    setScheduleForm(prev => ({
                                      ...prev,
                                      team_a_id: tm.id,
                                      team_a_name: tm.name
                                    }));
                                    setTeamADropdownOpen(false);
                                    setTeamSearchQueryA('');
                                    setScheduleFormError(null);
                                  }}
                                  activeOpacity={0.8}
                                >
                                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>🏏 {tm.name}</Text>
                                  <Text style={{ fontSize: 11, color: '#64748b' }}>Manager: {tm.coachName} • {tm.taluk}</Text>
                                </TouchableOpacity>
                              ))}
                          </ScrollView>
                        </View>
                      )}
                    </View>

                    {/* Team 2 (Away Club) */}
                    <View style={styles.colFormCard}>
                      <View style={styles.fieldLabelRow}>
                        <Text style={styles.formFieldLabel}>Team 2 (Away Club) *</Text>
                      </View>

                      {/* Direct Editable Dynamic Team 2 Name with Integrated Dropdown */}
                      <View style={styles.timeInputContainer}>
                        <TextInput
                          style={[styles.formTextInputCompact, { paddingRight: 40 }]}
                          placeholder="Type Team 2 or pick from clubs..."
                          placeholderTextColor="#94a3b8"
                          value={scheduleForm.team_b_name || ''}
                          onChangeText={(val) => {
                            setScheduleForm(prev => ({
                              ...prev,
                              team_b_name: val,
                              team_b_id: prev.team_b_id && (prev.team_b_id.startsWith('TEAM-CFVD-') || prev.team_b_id.startsWith('TEAM-VRD-')) ? prev.team_b_id : (val ? val.trim() : '')
                            }));
                            setTeamSearchQueryB(val);
                            if (!teamBDropdownOpen) setTeamBDropdownOpen(true);
                            setScheduleFormError(null);
                          }}
                          onFocus={() => {
                            setTeamBDropdownOpen(true);
                            setTeamADropdownOpen(false);
                          }}
                        />
                        <TouchableOpacity
                          style={styles.fieldDropdownIconBtn}
                          onPress={() => {
                            setTeamBDropdownOpen(!teamBDropdownOpen);
                            setTeamADropdownOpen(false);
                            setVenueDropdownOpen(false);
                          }}
                          activeOpacity={0.7}
                        >
                          <Text style={{ fontSize: 13, color: '#64748b' }}>{teamBDropdownOpen ? '▲' : '▼'}</Text>
                        </TouchableOpacity>
                      </View>

                      {teamBDropdownOpen && (
                        <View style={[styles.dropdownTablePanelCompact, { marginTop: 4 }]}>
                          <ScrollView style={styles.dropdownTableScrollCompact} nestedScrollEnabled={true}>
                            {stageFilteredTeams
                              .filter(tm => {
                                if (scheduleForm.team_a_name && (tm.name.toLowerCase().trim() === scheduleForm.team_a_name.toLowerCase().trim() || (scheduleForm.team_a_id && tm.id === scheduleForm.team_a_id))) {
                                  return false;
                                }
                                return !teamSearchQueryB || tm.name.toLowerCase().includes(teamSearchQueryB.toLowerCase());
                              })
                              .map(tm => (
                                <TouchableOpacity
                                  key={`dd-b-${tm.id}`}
                                  style={styles.dropdownTableRowCompact}
                                  onPress={() => {
                                    setScheduleForm(prev => ({
                                      ...prev,
                                      team_b_id: tm.id,
                                      team_b_name: tm.name
                                    }));
                                    setTeamBDropdownOpen(false);
                                    setTeamSearchQueryB('');
                                    setScheduleFormError(null);
                                  }}
                                  activeOpacity={0.8}
                                >
                                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>🏏 {tm.name}</Text>
                                  <Text style={{ fontSize: 11, color: '#64748b' }}>Manager: {tm.coachName} • {tm.taluk}</Text>
                                </TouchableOpacity>
                              ))}
                          </ScrollView>
                        </View>
                      )}
                    </View>
                  </View>

                  {/* Duplicate Team Selection Alert */}
                  {Boolean(
                    scheduleForm.team_a_name &&
                    scheduleForm.team_b_name &&
                    scheduleForm.team_a_name.trim().toLowerCase() === scheduleForm.team_b_name.trim().toLowerCase()
                  ) && (
                    <View style={{ backgroundColor: '#fee2e2', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#fca5a5', marginTop: 10 }}>
                      <Text style={{ fontSize: 12, color: '#991b1b', fontWeight: '700' }}>
                        ⚠️ Team 1 and Team 2 cannot be the same club. Please select two different competing clubs.
                      </Text>
                    </View>
                  )}

                  {/* Venue and Stadium Selection with Google Maps Integration */}
                  <View style={[styles.formSectionCard, { marginTop: 14 }]}>
                    <View style={styles.fieldLabelRow}>
                      <Text style={styles.formFieldLabel}>Select Ground</Text>
                      {scheduleForm.venue ? (
                        <View style={{ backgroundColor: '#ecfdf5', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12, borderWidth: 1, borderColor: '#a7f3d0' }}>
                          <Text style={{ fontSize: 11, color: '#059669', fontWeight: '700' }}>✓ Location Set</Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Ground / Venue Selection Dropdown from Database */}
                    {Platform.OS === 'web' ? (
                      <select
                        aria-label="Select Ground"
                        value={tournamentFilteredVenues.some(v => v?.name === scheduleForm.venue) ? scheduleForm.venue : (scheduleForm.venue ? '__custom__' : '')}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '__custom__') return;
                          const found = tournamentFilteredVenues.find(v => v?.name === val);
                          const groundName = found ? found.name : val;
                          const mapsLoc = found && found.location ? `${found.name} ${found.location}` : groundName;
                          setScheduleForm(prev => ({
                            ...prev,
                            venue: groundName,
                            venue_maps_url: groundName ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsLoc)}` : ''
                          }));
                          setScheduleFormError(null);
                        }}
                        style={{
                          padding: '10px 14px',
                          fontSize: '13px',
                          fontWeight: '600',
                          borderRadius: '8px',
                          border: '1.5px solid #cbd5e1',
                          backgroundColor: '#ffffff',
                          color: '#0f172a',
                          width: '100%',
                          outlineStyle: 'none' as any,
                          cursor: 'pointer',
                          marginBottom: 8
                        }}
                      >
                        <option value="" disabled>Select Ground</option>
                        {tournamentFilteredVenues.filter(Boolean).map((v, idx) => {
                          const venueName = typeof v === 'string' ? v : (v?.name || '');
                          const venueKey = String(v?.id || v?._id || venueName || `venue-${idx}`);
                          return (
                            <option key={venueKey} value={venueName}>
                              {venueName}
                            </option>
                          );
                        })}
                        {scheduleForm.venue && !tournamentFilteredVenues.some(v => v?.name === scheduleForm.venue) && (
                          <option key="__custom__" value="__custom__">
                            Custom: {scheduleForm.venue}
                          </option>
                        )}
                      </select>
                    ) : (
                      <TouchableOpacity
                        style={[styles.dropdownTriggerCompact, { paddingVertical: 10, paddingHorizontal: 12, marginBottom: 8 }]}
                        onPress={() => setVenueDropdownOpen(!venueDropdownOpen)}
                        activeOpacity={0.8}
                      >
                        <Text style={{ fontSize: 13, fontWeight: '700', color: scheduleForm.venue ? '#0f172a' : '#94a3b8' }}>
                          {scheduleForm.venue || 'Select Ground'}
                        </Text>
                        <Text style={{ fontSize: 12, color: '#64748b' }}>{venueDropdownOpen ? '▲' : '▼'}</Text>
                      </TouchableOpacity>
                    )}

                    {venueDropdownOpen && (
                      <View style={[styles.dropdownTablePanelCompact, { marginBottom: 8 }]}>
                        <ScrollView style={styles.dropdownTableScrollCompact} nestedScrollEnabled={true}>
                          {tournamentFilteredVenues.filter(Boolean).map((v, idx) => {
                            const venueName = typeof v === 'string' ? v : (v?.name || '');
                            const venueKey = String(v?.id || v?._id || venueName || `venue-m-${idx}`);
                            return (
                              <TouchableOpacity
                                key={venueKey}
                                style={styles.dropdownTableRowCompact}
                                onPress={() => {
                                  setScheduleForm(prev => ({
                                    ...prev,
                                    venue: venueName,
                                    venue_maps_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venueName + ' ' + (v?.location || ''))}`
                                  }));
                                  setVenueDropdownOpen(false);
                                  setScheduleFormError(null);
                                }}
                              >
                                <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>{venueName}</Text>
                                <Text style={{ fontSize: 11, color: '#64748b' }}>{v?.location || 'Ground'} • {v?.capacity || '5,000'}</Text>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </View>
                    )}

                    {/* Editable / Custom Ground Name Input */}
                    <TextInput
                      style={styles.formTextInputCompact}
                      placeholder="Or enter custom ground name if not in list..."
                      placeholderTextColor="#94a3b8"
                      value={scheduleForm.venue}
                      onChangeText={(val) => {
                        setScheduleForm(prev => ({
                          ...prev,
                          venue: val,
                          venue_maps_url: val ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(val)}` : ''
                        }));
                        setScheduleFormError(null);
                      }}
                    />

                    {/* Google Maps Actions Row */}
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                      <TouchableOpacity
                        style={[styles.mapsPickerTriggerBtn, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}
                        onPress={() => {
                          setMapsSearchQuery(scheduleForm.venue || '');
                          setGoogleMapsModalOpen(true);
                        }}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="location-outline" size={14} color="#ffffff" />
                        <Text style={styles.mapsPickerTriggerBtnText}>Set Location via Google Maps (GPS)</Text>
                      </TouchableOpacity>

                      {scheduleForm.venue ? (
                        <TouchableOpacity
                          style={[styles.mapsPreviewTriggerBtn, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}
                          onPress={() => {
                            const url = scheduleForm.venue_maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(scheduleForm.venue)}`;
                            if (Platform.OS === 'web' && typeof window !== 'undefined') {
                              window.open(url, '_blank');
                            } else {
                              Linking.openURL(url).catch(() => { });
                            }
                          }}
                          activeOpacity={0.8}
                        >
                          <Ionicons name="map-outline" size={14} color="#0369a1" />
                          <Text style={styles.mapsPreviewTriggerBtnText}>View on Google Maps ↗</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>


                  </View>
                </View>
              )}

              {/* ───────────────────────────────────────────────────────
                  STEP 3: MATCH DETAILS & OFFICIALS (Scorer & Umpires)
                  ─────────────────────────────────────────────────────── */}
              {scheduleStep === 3 && (
                <View style={styles.stepSectionContainer}>
                  <View style={styles.stepHeaderCard}>
                    <View style={[styles.stepHeaderCardLeft, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                      <Ionicons name="settings-outline" size={16} color="#0f172a" />
                      <Text style={styles.stepHeaderTitle}>Match Details & Officials</Text>
                    </View>
                    <View style={styles.stepTagPill}>
                      <Text style={styles.stepTagPillText}>STEP 3 OF 3</Text>
                    </View>
                  </View>

                  {/* Date & Start Time Selector with Calendar & Clock Modals */}
                  <View style={styles.twoColFormGrid}>
                    <View style={styles.colFormCard}>
                      <Text style={styles.formFieldLabel}>Match Date (YYYY-MM-DD) *</Text>
                      {Platform.OS === 'web' ? (
                        <input
                          type="date"
                          min={getTodayKolkata()}
                          value={scheduleForm.match_date}
                          onChange={(e: any) => {
                            const newDate = e.target.value;
                            setScheduleForm(prev => {
                              const checkTime = validateScheduleTime(newDate, prev.match_time);
                              return {
                                ...prev,
                                match_date: newDate,
                                match_time: checkTime.isValid ? prev.match_time : getDefaultScheduleDateTime().time
                              };
                            });
                            setScheduleFormError(null);
                          }}
                          style={{
                            width: '100%',
                            height: 38,
                            border: (currentDateTimeVal.dateError || step3VenueConflict) ? '1.5px solid #dc2626' : '1px solid #cbd5e1',
                            borderRadius: 8,
                            padding: '0 10px',
                            fontSize: 13,
                            color: '#0f172a',
                            backgroundColor: '#ffffff',
                            outline: 'none',
                            boxSizing: 'border-box',
                            fontFamily: 'inherit'
                          }}
                        />
                      ) : (
                        <TextInput
                          style={[
                            styles.formTextInputCompact,
                            (currentDateTimeVal.dateError || step3VenueConflict) ? { borderColor: '#dc2626', borderWidth: 1.5 } : null
                          ]}
                          placeholder="YYYY-MM-DD"
                          placeholderTextColor="#94a3b8"
                          value={scheduleForm.match_date}
                          onChangeText={(val) => setScheduleForm(prev => ({ ...prev, match_date: val }))}
                        />
                      )}
                      {currentDateTimeVal.dateError ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                          <Ionicons name="warning" size={12} color="#dc2626" />
                          <Text style={{ fontSize: 11, color: '#dc2626', fontWeight: '600' }}>
                            {currentDateTimeVal.dateError}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={styles.colFormCard}>
                      <Text style={styles.formFieldLabel}>Match Start Time *</Text>
                      <View style={styles.timeInputContainer}>
                        <TextInput
                          style={[
                            styles.formTextInputCompact,
                            { paddingRight: 80 },
                            (currentDateTimeVal.timeError || step3VenueConflict) ? { borderColor: '#dc2626', borderWidth: 1.5 } : null
                          ]}
                          placeholder="09:30 AM"
                          placeholderTextColor="#94a3b8"
                          value={scheduleForm.match_time}
                          onChangeText={(val) => setScheduleForm(prev => ({ ...prev, match_time: val }))}
                        />
                        <TouchableOpacity
                          style={styles.fieldClockBtn}
                          onPress={() => {
                            setActiveTimingClockTarget('MATCH_TIME');
                            setClockModalVisible(true);
                          }}
                          activeOpacity={0.7}
                        >
                          <Ionicons name="time-outline" size={13} color="#0f172a" />
                          <Text style={styles.fieldClockBtnText}>Clock</Text>
                        </TouchableOpacity>
                      </View>
                      {currentDateTimeVal.timeError ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                          <Ionicons name="warning" size={12} color="#dc2626" />
                          <Text style={{ fontSize: 11, color: '#dc2626', fontWeight: '600' }}>
                            {currentDateTimeVal.timeError}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  {Boolean(step3VenueConflict) && (
                    <View
                      style={{
                        backgroundColor: '#fef2f2',
                        borderWidth: 1.5,
                        borderColor: '#fca5a5',
                        borderRadius: 8,
                        padding: 10,
                        marginTop: 10,
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: 8
                      }}
                    >
                      <Ionicons name="alert-circle" size={18} color="#dc2626" style={{ marginTop: 1 }} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#991b1b' }}>
                          Ground / Stadium Already Scheduled — Cannot Create Match
                        </Text>
                        <Text style={{ fontSize: 11.5, color: '#b91c1c', marginTop: 2, lineHeight: 16 }}>
                          {`Another match (${step3VenueConflict.team_a_name || step3VenueConflict.teamAName || 'Team A'} vs ${step3VenueConflict.team_b_name || step3VenueConflict.teamBName || 'Team B'}) is already scheduled at "${scheduleForm.venue}" on ${currentDateTimeVal.cleanDate || scheduleForm.match_date} at ${currentDateTimeVal.parsedTime?.formatted12 || scheduleForm.match_time}. Please select a different date, time, or ground.`}
                        </Text>
                      </View>
                    </View>
                  )}

                  {/* Weather / Rain Delay Adjustments (Shown in Reschedule Mode) */}
                  {editingMatch && (
                    <View style={styles.weatherQuickRowCompact}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                        <Ionicons name="rainy-outline" size={14} color="#dc2626" />
                        <Text style={{ fontSize: 12, color: '#dc2626', fontWeight: '800' }}>Weather / Rain Delay Adjustments</Text>
                      </View>
                      <View style={styles.dynamicRescheduleGrid}>
                        <TouchableOpacity style={[styles.dynamicRescheduleBox, { flexDirection: 'row', alignItems: 'center', gap: 4 }]} onPress={() => applyDynamicTimeDelay(30)} activeOpacity={0.8}>
                          <Ionicons name="rainy-outline" size={12} color="#0f172a" />
                          <Text style={styles.dynamicRescheduleBoxTitle}>+30m Delay</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.dynamicRescheduleBox, { flexDirection: 'row', alignItems: 'center', gap: 4 }]} onPress={() => applyDynamicTimeDelay(60)} activeOpacity={0.8}>
                          <Ionicons name="rainy-outline" size={12} color="#0f172a" />
                          <Text style={styles.dynamicRescheduleBoxTitle}>+1 Hour Delay</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.dynamicRescheduleBox, { flexDirection: 'row', alignItems: 'center', gap: 4 }]} onPress={() => applyDynamicTimeDelay(120)} activeOpacity={0.8}>
                          <Ionicons name="rainy-outline" size={12} color="#0f172a" />
                          <Text style={styles.dynamicRescheduleBoxTitle}>+2 Hours Delay</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.dynamicRescheduleBox, { flexDirection: 'row', alignItems: 'center', gap: 4 }]} onPress={() => setScheduleForm(prev => ({ ...prev, match_time: '02:00 PM' }))} activeOpacity={0.8}>
                          <Ionicons name="sunny-outline" size={12} color="#d97706" />
                          <Text style={styles.dynamicRescheduleBoxTitle}>02:00 PM</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.dynamicRescheduleBox, { flexDirection: 'row', alignItems: 'center', gap: 4 }]} onPress={() => setScheduleForm(prev => ({ ...prev, match_time: '06:00 PM' }))} activeOpacity={0.8}>
                          <Ionicons name="bulb-outline" size={12} color="#d97706" />
                          <Text style={styles.dynamicRescheduleBoxTitle}>06:00 PM D/N</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {/* DYNAMIC MATCH SCORER SELECTION */}
                  <View style={[styles.formSectionCard, { marginTop: 14 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                      <Ionicons name="person-outline" size={14} color="#0f172a" />
                      <Text style={[styles.formFieldLabel, { marginBottom: 0 }]}>Official Match Scorer (Dynamic Selection) *</Text>
                    </View>
                    <View style={styles.timeInputContainer}>
                      <TextInput
                        style={[styles.formTextInputCompact, { paddingRight: 40 }]}
                        placeholder="Type or select Scorer..."
                        placeholderTextColor="#94a3b8"
                        value={scheduleForm.assigned_scorer_name || scheduleForm.assigned_scorer_id || ''}
                        onChangeText={(val) => {
                          setScheduleForm(prev => ({ ...prev, assigned_scorer_name: val, assigned_scorer_id: val }));
                          setScorerSearch(val);
                          if (!scorerDropdownOpen) setScorerDropdownOpen(true);
                        }}
                        onFocus={() => setScorerDropdownOpen(true)}
                      />
                      <TouchableOpacity
                        style={styles.fieldDropdownIconBtn}
                        onPress={() => setScorerDropdownOpen(!scorerDropdownOpen)}
                        activeOpacity={0.7}
                      >
                        <Text style={{ fontSize: 13, color: '#64748b' }}>{scorerDropdownOpen ? '▲' : '▼'}</Text>
                      </TouchableOpacity>
                    </View>

                    {scorerDropdownOpen && (
                      <View style={[styles.dropdownTablePanelCompact, { marginTop: 4 }]}>
                        <ScrollView style={styles.dropdownTableScrollCompact} nestedScrollEnabled={true}>
                          {availableScorers
                            .filter((sc: any) => {
                              const matchesQuery = !scorerSearch || (sc.name || '').toLowerCase().includes(scorerSearch.toLowerCase()) || (sc.id || '').toLowerCase().includes(scorerSearch.toLowerCase());
                              return matchesQuery;
                            })
                            .map((sc: any) => (
                              <TouchableOpacity
                                key={`sc-${sc.id}`}
                                style={styles.dropdownTableRowCompact}
                                onPress={() => {
                                  setScheduleForm(prev => ({ ...prev, assigned_scorer_id: sc.id, assigned_scorer_name: sc.name }));
                                  setScorerDropdownOpen(false);
                                  setScorerSearch('');
                                }}
                              >
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                  <Ionicons name="person-outline" size={13} color="#0f172a" />
                                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>{sc.name}</Text>
                                </View>
                                <Text style={{ fontSize: 11, color: '#64748b' }}>{sc.id} • {sc.email || sc.phone || sc.role || 'Certified Scorer'}</Text>
                              </TouchableOpacity>
                            ))}
                          {availableScorers.filter((sc: any) => {
                            const matchesQuery = !scorerSearch || (sc.name || '').toLowerCase().includes(scorerSearch.toLowerCase()) || (sc.id || '').toLowerCase().includes(scorerSearch.toLowerCase());
                            return matchesQuery;
                          }).length === 0 && (
                            <View style={{ padding: 10, alignItems: 'center' }}>
                              <Text style={{ fontSize: 11.5, color: '#94a3b8' }}>No matching scorers found. You can type any scorer name above.</Text>
                            </View>
                          )}
                        </ScrollView>
                      </View>
                    )}

                    {/* SCORER INFORMATION & OFFICIAL MATCH TIMINGS CARD */}
                    {Boolean(scheduleForm.assigned_scorer_name || scheduleForm.assigned_scorer_id || scheduleForm.match_time) && (
                      <View style={styles.scorerInfoCard}>
                        <View style={styles.scorerInfoHeaderRow}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 180 }}>
                            <Ionicons name="clipboard-outline" size={16} color="#0f172a" />
                            <Text style={[styles.scorerInfoTitle, { flexShrink: 1 }]}>Scorer Information & Match Timings</Text>
                          </View>
                          <View style={[styles.scorerInfoBadge, { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 }]}>
                            <Ionicons name={scheduleForm.timing_mode === 'MANUAL' ? 'create-outline' : 'flash'} size={12} color="#1e293b" />
                            <Text style={styles.scorerInfoBadgeText}>
                              {scheduleForm.timing_mode === 'MANUAL' ? 'Custom Timings' : 'Auto Calculated'}
                            </Text>
                          </View>
                        </View>

                        {/* Scorer Details */}
                        <View style={styles.scorerDetailsRow}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                            <Ionicons name="person-outline" size={14} color="#0f172a" />
                            <Text style={styles.scorerNameText}>
                              {scheduleForm.assigned_scorer_name || scheduleForm.assigned_scorer_id || 'Not Assigned'}
                            </Text>
                          </View>
                          <Text style={styles.scorerRoleSubtext}>
                            Official Match Scorer • Virudhunagar District Cricket Panel
                          </Text>
                        </View>

                        {/* Official Match Timings Header & Mode Selector */}
                        {(() => {
                          const autoTimings = calculateOfficialMatchTimings(scheduleForm.match_time);
                          const isAuto = scheduleForm.timing_mode !== 'MANUAL';
                          
                          // Displayed values:
                          const displayToss = (!isAuto && scheduleForm.toss_time_window) 
                            ? scheduleForm.toss_time_window 
                            : autoTimings.tossWindow;
                          const displayFirstBall = (!isAuto && scheduleForm.first_ball_time) 
                            ? scheduleForm.first_ball_time 
                            : autoTimings.firstBallTime;
                          const displayReporting = (!isAuto && scheduleForm.scorer_reporting_time) 
                            ? scheduleForm.scorer_reporting_time 
                            : autoTimings.reportingTime;

                          return (
                            <View style={styles.timingsCardSection}>
                              {/* Header & Mode Switcher */}
                              <View style={styles.timingModeHeaderRow}>
                                <View style={{ flex: 1, minWidth: 200 }}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                    <Ionicons name="time-outline" size={15} color="#0f172a" />
                                    <Text style={[styles.timingSectionTitle, { flexShrink: 1 }]}>Match Timings & Schedule Directives</Text>
                                  </View>
                                  <Text style={styles.timingSectionSubtitle}>
                                    Configure toss window, first ball delivery deadline, and scorer reporting
                                  </Text>
                                </View>
                                
                                {/* Mode Selector Buttons */}
                                <View style={styles.timingModeToggleGroup}>
                                  <TouchableOpacity
                                    style={[styles.timingModeBtn, isAuto && styles.timingModeBtnActive, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                    onPress={() => {
                                      setScheduleForm(prev => ({
                                        ...prev,
                                        timing_mode: 'AUTO',
                                        toss_time_window: autoTimings.tossWindow,
                                        first_ball_time: autoTimings.firstBallTime,
                                        scorer_reporting_time: autoTimings.reportingTime
                                      }));
                                    }}
                                    activeOpacity={0.8}
                                  >
                                    <Ionicons name="flash" size={12} color={isAuto ? '#ffffff' : '#475569'} />
                                    <Text style={[styles.timingModeBtnText, isAuto && styles.timingModeBtnTextActive]}>
                                      Auto Calculate
                                    </Text>
                                  </TouchableOpacity>

                                  <TouchableOpacity
                                    style={[styles.timingModeBtn, !isAuto && styles.timingModeBtnActive, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                    onPress={() => {
                                      setScheduleForm(prev => ({
                                        ...prev,
                                        timing_mode: 'MANUAL',
                                        toss_time_window: prev.toss_time_window || autoTimings.tossWindow,
                                        first_ball_time: prev.first_ball_time || autoTimings.firstBallTime,
                                        scorer_reporting_time: prev.scorer_reporting_time || autoTimings.reportingTime
                                      }));
                                    }}
                                    activeOpacity={0.8}
                                  >
                                    <Ionicons name="create-outline" size={12} color={!isAuto ? '#ffffff' : '#475569'} />
                                    <Text style={[styles.timingModeBtnText, !isAuto && styles.timingModeBtnTextActive]}>
                                      Manual Custom
                                    </Text>
                                  </TouchableOpacity>
                                </View>
                              </View>

                              {/* Timings Display / Editing Body */}
                              {isAuto ? (
                                <View style={styles.timingsGrid}>
                                  {/* Auto Mode Info Banner */}
                                  <View style={styles.timingAutoBanner}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1, minWidth: 180 }}>
                                      <Ionicons name="flash" size={13} color="#0369a1" />
                                      <Text style={[styles.timingAutoBannerText, { flex: 1 }]}>
                                        <Text style={{ fontWeight: '700' }}>Auto Mode Active:</Text> Timings calculated from Match Start Time ({scheduleForm.match_time || '12:45 PM'}).
                                      </Text>
                                    </View>
                                    <TouchableOpacity
                                      style={[styles.timingRecalcBtn, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                      onPress={() => {
                                        const recomputed = calculateOfficialMatchTimings(scheduleForm.match_time);
                                        setScheduleForm(prev => ({
                                          ...prev,
                                          timing_mode: 'AUTO',
                                          toss_time_window: recomputed.tossWindow,
                                          first_ball_time: recomputed.firstBallTime,
                                          scorer_reporting_time: recomputed.reportingTime
                                        }));
                                      }}
                                    >
                                      <Ionicons name="sync" size={12} color="#0369a1" />
                                      <Text style={styles.timingRecalcBtnText}>Recalculate</Text>
                                    </TouchableOpacity>
                                  </View>

                                  {/* Toss Timing Box */}
                                  <View style={styles.timingCardItem}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                        <MaterialCommunityIcons name="circle-multiple-outline" size={13} color="#475569" />
                                        <Text style={styles.timingLabelTamil}>Toss Window</Text>
                                      </View>
                                      <Text style={styles.timingTagText}>Toss Window</Text>
                                    </View>
                                    <Text style={styles.timingValueText}>{displayToss}</Text>
                                    <Text style={styles.timingSubtext}>15 - 30 mins before first ball</Text>
                                  </View>

                                  {/* First Ball Throw Time Box */}
                                  <View style={[styles.timingCardItem, { borderColor: '#f59e0b', backgroundColor: '#fffbeb' }]}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                        <MaterialCommunityIcons name="cricket" size={13} color="#b45309" />
                                        <Text style={[styles.timingLabelTamil, { color: '#b45309' }]}>First Ball Delivery</Text>
                                      </View>
                                      <Text style={[styles.timingTagText, { backgroundColor: '#fef3c7', color: '#b45309' }]}>First Ball</Text>
                                    </View>
                                    <Text style={[styles.timingValueText, { color: '#92400e' }]}>{displayFirstBall}</Text>
                                    <Text style={[styles.timingSubtext, { color: '#b45309' }]}>Mandatory Delivery Deadline</Text>
                                  </View>

                                  {/* Scorer Reporting Time */}
                                  <View style={[styles.timingCardItem, { borderColor: '#3b82f6', backgroundColor: '#eff6ff' }]}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                        <Ionicons name="alarm-outline" size={13} color="#1d4ed8" />
                                        <Text style={[styles.timingLabelTamil, { color: '#1d4ed8' }]}>Scorer Reporting</Text>
                                      </View>
                                      <Text style={[styles.timingTagText, { backgroundColor: '#dbeafe', color: '#1d4ed8' }]}>Reporting</Text>
                                    </View>
                                    <Text style={styles.timingValueText}>{displayReporting}</Text>
                                    <Text style={[styles.timingSubtext, { color: '#2563eb' }]}>At Scorer Booth & Team List Verification</Text>
                                  </View>
                                </View>
                              ) : (
                                /* Manual Mode Input Fields */
                                <View style={styles.timingManualContainer}>
                                  <View style={[styles.timingManualBanner, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                                    <Ionicons name="create-outline" size={14} color="#92400e" />
                                    <Text style={[styles.timingManualBannerText, { flex: 1 }]}>
                                      <Text style={{ fontWeight: '700' }}>Manual Entry Active:</Text> Type or edit custom timings below, or click preset chips for quick setup.
                                    </Text>
                                  </View>

                                  {/* 1. Toss Time Window Input */}
                                  <View style={styles.timingInputCard}>
                                    <View style={styles.fieldLabelRow}>
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                        <MaterialCommunityIcons name="circle-multiple-outline" size={13} color="#0f172a" />
                                        <Text style={styles.formFieldLabel}>Toss Window *</Text>
                                      </View>
                                      <Text style={styles.fieldSubBadge}>Manual</Text>
                                    </View>
                                    <View style={styles.timeInputContainer}>
                                      <TextInput
                                        style={[
                                          styles.formTextInputCompact,
                                          { paddingRight: 80 },
                                          manualTimingsVal.tossError ? { borderColor: '#dc2626', borderWidth: 1.5 } : null
                                        ]}
                                        value={scheduleForm.toss_time_window || ''}
                                        onChangeText={(val) => setScheduleForm(prev => ({ ...prev, toss_time_window: val }))}
                                        placeholder="e.g. 08:00 AM to 08:15 AM"
                                        placeholderTextColor="#94a3b8"
                                      />
                                      <TouchableOpacity
                                        style={styles.fieldClockBtn}
                                        onPress={() => {
                                          setActiveTimingClockTarget('TOSS_START');
                                          setClockModalVisible(true);
                                        }}
                                        activeOpacity={0.7}
                                      >
                                        <Text style={{ fontSize: 13 }}>🕒</Text>
                                        <Text style={styles.fieldClockBtnText}>Clock</Text>
                                      </TouchableOpacity>
                                    </View>
                                    {manualTimingsVal.tossError ? (
                                      <Text style={{ fontSize: 11, color: '#dc2626', marginTop: 4, fontWeight: '600' }}>
                                        ⚠️ {manualTimingsVal.tossError}
                                      </Text>
                                    ) : null}
                                    {/* Preset Chips */}
                                    <View style={styles.timingPresetChipsRow}>
                                      <TouchableOpacity
                                        style={styles.timingPresetChip}
                                        onPress={() => setScheduleForm(prev => ({ ...prev, toss_time_window: '08:00 AM to 08:15 AM' }))}
                                      >
                                        <Text style={styles.timingPresetChipText}>🌅 08:00 - 08:15 AM</Text>
                                      </TouchableOpacity>
                                      <TouchableOpacity
                                        style={styles.timingPresetChip}
                                        onPress={() => setScheduleForm(prev => ({ ...prev, toss_time_window: '01:00 PM to 01:15 PM' }))}
                                      >
                                        <Text style={styles.timingPresetChipText}>☀️ 01:00 - 01:15 PM</Text>
                                      </TouchableOpacity>
                                      <TouchableOpacity
                                        style={[styles.timingPresetChip, { backgroundColor: '#f1f5f9' }]}
                                        onPress={() => setScheduleForm(prev => ({ ...prev, toss_time_window: autoTimings.tossWindow }))}
                                      >
                                        <Text style={[styles.timingPresetChipText, { color: '#475569' }]}>⚡ Auto: {autoTimings.tossWindow}</Text>
                                      </TouchableOpacity>
                                    </View>
                                  </View>

                                  {/* 2. First Ball Delivery Input */}
                                  <View style={styles.timingInputCard}>
                                    <View style={styles.fieldLabelRow}>
                                      <Text style={styles.formFieldLabel}>🏏 First Ball Delivery Deadline *</Text>
                                      <Text style={[styles.fieldSubBadge, { borderColor: '#fde68a', backgroundColor: '#fef3c7', color: '#b45309' }]}>Delivery</Text>
                                    </View>
                                    <View style={styles.timeInputContainer}>
                                      <TextInput
                                        style={[
                                          styles.formTextInputCompact,
                                          { paddingRight: 80 },
                                          manualTimingsVal.firstBallError ? { borderColor: '#dc2626', borderWidth: 1.5 } : null
                                        ]}
                                        value={scheduleForm.first_ball_time || ''}
                                        onChangeText={(val) => setScheduleForm(prev => ({ ...prev, first_ball_time: val }))}
                                        placeholder="e.g. 08:30 AM or 01:30 PM"
                                        placeholderTextColor="#94a3b8"
                                      />
                                      <TouchableOpacity
                                        style={styles.fieldClockBtn}
                                        onPress={() => {
                                          setActiveTimingClockTarget('FIRST_BALL');
                                          setClockModalVisible(true);
                                        }}
                                        activeOpacity={0.7}
                                      >
                                        <Text style={{ fontSize: 13 }}>🕒</Text>
                                        <Text style={styles.fieldClockBtnText}>Clock</Text>
                                      </TouchableOpacity>
                                    </View>
                                    {manualTimingsVal.firstBallError ? (
                                      <Text style={{ fontSize: 11, color: '#dc2626', marginTop: 4, fontWeight: '600' }}>
                                        ⚠️ {manualTimingsVal.firstBallError}
                                      </Text>
                                    ) : null}
                                    {/* Preset Chips */}
                                    <View style={styles.timingPresetChipsRow}>
                                      <TouchableOpacity
                                        style={styles.timingPresetChip}
                                        onPress={() => setScheduleForm(prev => ({ ...prev, first_ball_time: '08:30 AM' }))}
                                      >
                                        <Text style={styles.timingPresetChipText}>08:30 AM</Text>
                                      </TouchableOpacity>
                                      <TouchableOpacity
                                        style={styles.timingPresetChip}
                                        onPress={() => setScheduleForm(prev => ({ ...prev, first_ball_time: '01:30 PM' }))}
                                      >
                                        <Text style={styles.timingPresetChipText}>01:30 PM</Text>
                                      </TouchableOpacity>
                                      <TouchableOpacity
                                        style={styles.timingPresetChip}
                                        onPress={() => setScheduleForm(prev => ({ ...prev, first_ball_time: scheduleForm.match_time || '08:30 AM' }))}
                                      >
                                        <Text style={styles.timingPresetChipText}>Match Time ({scheduleForm.match_time || '08:30 AM'})</Text>
                                      </TouchableOpacity>
                                    </View>
                                  </View>

                                  {/* 3. Scorer Reporting Time Input */}
                                  <View style={styles.timingInputCard}>
                                    <View style={styles.fieldLabelRow}>
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                        <Ionicons name="alarm-outline" size={13} color="#0f172a" />
                                        <Text style={styles.formFieldLabel}>Scorer Reporting Time *</Text>
                                      </View>
                                      <Text style={[styles.fieldSubBadge, { borderColor: '#bfdbfe', backgroundColor: '#eff6ff', color: '#1d4ed8' }]}>Reporting</Text>
                                    </View>
                                    <View style={styles.timeInputContainer}>
                                      <TextInput
                                        style={[
                                          styles.formTextInputCompact,
                                          { paddingRight: 80 },
                                          manualTimingsVal.reportingError ? { borderColor: '#dc2626', borderWidth: 1.5 } : null
                                        ]}
                                        value={scheduleForm.scorer_reporting_time || ''}
                                        onChangeText={(val) => setScheduleForm(prev => ({ ...prev, scorer_reporting_time: val }))}
                                        placeholder="e.g. 08:00 AM or 01:00 PM"
                                        placeholderTextColor="#94a3b8"
                                      />
                                      <TouchableOpacity
                                        style={styles.fieldClockBtn}
                                        onPress={() => {
                                          setActiveTimingClockTarget('REPORTING');
                                          setClockModalVisible(true);
                                        }}
                                        activeOpacity={0.7}
                                      >
                                        <Ionicons name="time-outline" size={13} color="#0f172a" />
                                        <Text style={styles.fieldClockBtnText}>Clock</Text>
                                      </TouchableOpacity>
                                    </View>
                                    {manualTimingsVal.reportingError ? (
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                                        <Ionicons name="warning" size={12} color="#dc2626" />
                                        <Text style={{ fontSize: 11, color: '#dc2626', fontWeight: '600' }}>
                                          {manualTimingsVal.reportingError}
                                        </Text>
                                      </View>
                                    ) : null}
                                    {/* Preset Chips */}
                                    <View style={styles.timingPresetChipsRow}>
                                      <TouchableOpacity
                                        style={styles.timingPresetChip}
                                        onPress={() => setScheduleForm(prev => ({ ...prev, scorer_reporting_time: '08:00 AM' }))}
                                      >
                                        <Text style={styles.timingPresetChipText}>08:00 AM</Text>
                                      </TouchableOpacity>
                                      <TouchableOpacity
                                        style={styles.timingPresetChip}
                                        onPress={() => setScheduleForm(prev => ({ ...prev, scorer_reporting_time: '01:00 PM' }))}
                                      >
                                        <Text style={styles.timingPresetChipText}>01:00 PM</Text>
                                      </TouchableOpacity>
                                      <TouchableOpacity
                                        style={[styles.timingPresetChip, { backgroundColor: '#f1f5f9', flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                                        onPress={() => setScheduleForm(prev => ({ ...prev, scorer_reporting_time: autoTimings.reportingTime }))}
                                      >
                                        <Ionicons name="flash" size={12} color="#475569" />
                                        <Text style={[styles.timingPresetChipText, { color: '#475569' }]}>Auto: {autoTimings.reportingTime}</Text>
                                      </TouchableOpacity>
                                    </View>
                                  </View>
                                </View>
                              )}
                            </View>
                          );
                        })()}

                        {/* Official Association Rules Notice */}
                        <View style={styles.scorerRuleNotice}>
                          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                            <Ionicons name="document-text-outline" size={14} color="#475569" style={{ marginTop: 1 }} />
                            <Text style={[styles.scorerRuleNoticeText, { flex: 1 }]}>
                              <Text style={{ fontWeight: '700' }}>Association Timings Rule:</Text> Toss window: 08:00 AM to 08:15 AM (Morning) & 01:00 PM to 01:15 PM (Afternoon). First ball: 08:30 AM & 01:30 PM.
                            </Text>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 4 }}>
                            <Ionicons name="notifications-outline" size={14} color="#0369a1" style={{ marginTop: 1 }} />
                            <Text style={[styles.scorerRuleNoticeText, { color: '#0369a1', flex: 1 }]}>
                              When the Scorer logs in, these mandatory timings will appear as an acknowledgement popup before portal entry.
                            </Text>
                          </View>
                        </View>
                      </View>
                    )}
                  </View>

                  {/* DYNAMIC UMPIRES SELECTION (Field Umpire 1 & Square Leg Umpire 2) */}
                  <View style={{ marginTop: 14 }}>
                    <Text style={styles.formFieldLabel}>Match Umpires (Dynamic Selection)</Text>
                    <View style={styles.twoColFormGrid}>
                      {/* Field Umpire 1 */}
                      <View style={styles.colFormCard}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}>
                          <MaterialCommunityIcons name="scale-balance" size={13} color="#475569" />
                          <Text style={[styles.formFieldLabel, { fontSize: 11.5, color: '#475569', marginBottom: 0 }]}>Field Umpire 1 (Lead)</Text>
                        </View>
                        <View style={styles.timeInputContainer}>
                          <TextInput
                            style={[styles.formTextInputCompact, { paddingRight: 40 }]}
                            placeholder="Type or select Umpire 1..."
                            placeholderTextColor="#94a3b8"
                            value={scheduleForm.umpire1_name || ''}
                            onChangeText={(val) => {
                              setScheduleForm(prev => ({ ...prev, umpire1_name: val, umpire1_id: val }));
                              setUmpireSearch1(val);
                              if (!umpire1DropdownOpen) setUmpire1DropdownOpen(true);
                            }}
                            onFocus={() => {
                              setUmpire1DropdownOpen(true);
                              setUmpire2DropdownOpen(false);
                            }}
                          />
                          <TouchableOpacity
                            style={styles.fieldDropdownIconBtn}
                            onPress={() => {
                              setUmpire1DropdownOpen(!umpire1DropdownOpen);
                              setUmpire2DropdownOpen(false);
                            }}
                            activeOpacity={0.7}
                          >
                            <Text style={{ fontSize: 13, color: '#64748b' }}>{umpire1DropdownOpen ? '▲' : '▼'}</Text>
                          </TouchableOpacity>
                        </View>

                        {umpire1DropdownOpen && (
                          <View style={[styles.dropdownTablePanelCompact, { marginTop: 4 }]}>
                            <ScrollView style={styles.dropdownTableScrollCompact} nestedScrollEnabled={true}>
                              {availableUmpires
                                .filter(u => {
                                  if (scheduleForm.umpire2_name && u.name.trim().toLowerCase() === scheduleForm.umpire2_name.trim().toLowerCase()) {
                                    return false;
                                  }
                                  return !umpireSearch1 || (u.name || '').toLowerCase().includes(umpireSearch1.toLowerCase());
                                })
                                .map(u => (
                                  <TouchableOpacity
                                    key={`u1-${u.id}`}
                                    style={styles.dropdownTableRowCompact}
                                    onPress={() => {
                                      setScheduleForm(prev => ({ ...prev, umpire1_id: u.id, umpire1_name: u.name }));
                                      setUmpire1DropdownOpen(false);
                                      setUmpireSearch1('');
                                    }}
                                  >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                      <MaterialCommunityIcons name="scale-balance" size={13} color="#0f172a" />
                                      <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>{u.name}</Text>
                                    </View>
                                    <Text style={{ fontSize: 11, color: '#64748b' }}>{u.role || 'Official Umpire'} • {u.id}</Text>
                                  </TouchableOpacity>
                                ))}
                              {availableUmpires.filter(u => {
                                if (scheduleForm.umpire2_name && u.name.trim().toLowerCase() === scheduleForm.umpire2_name.trim().toLowerCase()) {
                                  return false;
                                }
                                return !umpireSearch1 || (u.name || '').toLowerCase().includes(umpireSearch1.toLowerCase());
                              }).length === 0 && (
                                <View style={{ padding: 10, alignItems: 'center' }}>
                                  <Text style={{ fontSize: 11.5, color: '#94a3b8' }}>No matching umpires found.</Text>
                                </View>
                              )}
                            </ScrollView>
                          </View>
                        )}
                      </View>

                      {/* Field Umpire 2 */}
                      <View style={styles.colFormCard}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}>
                          <MaterialCommunityIcons name="scale-balance" size={13} color="#475569" />
                          <Text style={[styles.formFieldLabel, { fontSize: 11.5, color: '#475569', marginBottom: 0 }]}>Field Umpire 2 (Square Leg)</Text>
                        </View>
                        <View style={styles.timeInputContainer}>
                          <TextInput
                            style={[styles.formTextInputCompact, { paddingRight: 40 }]}
                            placeholder="Type or select Umpire 2..."
                            placeholderTextColor="#94a3b8"
                            value={scheduleForm.umpire2_name || ''}
                            onChangeText={(val) => {
                              setScheduleForm(prev => ({ ...prev, umpire2_name: val, umpire2_id: val }));
                              setUmpireSearch2(val);
                              if (!umpire2DropdownOpen) setUmpire2DropdownOpen(true);
                            }}
                            onFocus={() => {
                              setUmpire2DropdownOpen(true);
                              setUmpire1DropdownOpen(false);
                            }}
                          />
                          <TouchableOpacity
                            style={styles.fieldDropdownIconBtn}
                            onPress={() => {
                              setUmpire2DropdownOpen(!umpire2DropdownOpen);
                              setUmpire1DropdownOpen(false);
                            }}
                            activeOpacity={0.7}
                          >
                            <Text style={{ fontSize: 13, color: '#64748b' }}>{umpire2DropdownOpen ? '▲' : '▼'}</Text>
                          </TouchableOpacity>
                        </View>

                        {umpire2DropdownOpen && (
                          <View style={[styles.dropdownTablePanelCompact, { marginTop: 4 }]}>
                            <ScrollView style={styles.dropdownTableScrollCompact} nestedScrollEnabled={true}>
                              {availableUmpires
                                .filter(u => {
                                  if (scheduleForm.umpire1_name && u.name.trim().toLowerCase() === scheduleForm.umpire1_name.trim().toLowerCase()) {
                                    return false;
                                  }
                                  return !umpireSearch2 || (u.name || '').toLowerCase().includes(umpireSearch2.toLowerCase());
                                })
                                .map(u => (
                                  <TouchableOpacity
                                    key={`u2-${u.id}`}
                                    style={styles.dropdownTableRowCompact}
                                    onPress={() => {
                                      setScheduleForm(prev => ({ ...prev, umpire2_id: u.id, umpire2_name: u.name }));
                                      setUmpire2DropdownOpen(false);
                                      setUmpireSearch2('');
                                    }}
                                  >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                      <MaterialCommunityIcons name="scale-balance" size={13} color="#0f172a" />
                                      <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>{u.name}</Text>
                                    </View>
                                    <Text style={{ fontSize: 11, color: '#64748b' }}>{u.role || 'Official Umpire'} • {u.id}</Text>
                                  </TouchableOpacity>
                                ))}
                              {availableUmpires.filter(u => {
                                if (scheduleForm.umpire1_name && u.name.trim().toLowerCase() === scheduleForm.umpire1_name.trim().toLowerCase()) {
                                  return false;
                                }
                                return !umpireSearch2 || (u.name || '').toLowerCase().includes(umpireSearch2.toLowerCase());
                              }).length === 0 && (
                                <View style={{ padding: 10, alignItems: 'center' }}>
                                  <Text style={{ fontSize: 11.5, color: '#94a3b8' }}>No matching umpires found.</Text>
                                </View>
                              )}
                            </ScrollView>
                          </View>
                        )}
                      </View>
                    </View>

                    {/* Duplicate Umpire Validation Banner */}
                    {Boolean(
                      scheduleForm.umpire1_name &&
                      scheduleForm.umpire2_name &&
                      scheduleForm.umpire1_name.trim().toLowerCase() === scheduleForm.umpire2_name.trim().toLowerCase()
                    ) && (
                      <View style={{ backgroundColor: '#fee2e2', padding: 8, borderRadius: 6, borderWidth: 1, borderColor: '#fca5a5', marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Ionicons name="warning" size={14} color="#991b1b" />
                        <Text style={{ fontSize: 11.5, color: '#991b1b', fontWeight: '700', flex: 1 }}>
                          Field Umpire 1 and Field Umpire 2 cannot be the same official. Please assign two different umpires.
                        </Text>
                      </View>
                    )}
                  </View>

                  {/* Optional Match Notes & Preferences */}
                  <View style={[styles.formSectionCard, { marginTop: 14 }]}>
                    <Text style={styles.formFieldLabel}>Match Notes (Optional)</Text>
                    <TextInput
                      style={styles.formTextAreaCompact}
                      placeholder="e.g. Pitch conditions, reserve day info..."
                      placeholderTextColor="#94a3b8"
                      multiline={true}
                      numberOfLines={2}
                      value={scheduleForm.match_notes}
                      onChangeText={(val) => setScheduleForm(prev => ({ ...prev, match_notes: val }))}
                    />

                    {/* Notification Alert Preference */}
                    <TouchableOpacity
                      style={styles.toggleRow}
                      onPress={() => setNotifyTeamsOnTimeChange(!notifyTeamsOnTimeChange)}
                      activeOpacity={0.8}
                    >
                      <View style={[styles.toggleCheckbox, notifyTeamsOnTimeChange && styles.toggleCheckboxActive]}>
                        {notifyTeamsOnTimeChange && <Text style={styles.toggleCheckText}>✓</Text>}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.toggleTitle}>Notify Teams</Text>
                        <Text style={styles.toggleSubtitle}>Send notifications to participating teams and match officials.</Text>
                      </View>
                    </TouchableOpacity>
                  </View>

                  {/* Clean Match Summary Card */}
                  <View style={styles.matchSummaryCard}>
                    <View style={styles.summaryCardHeader}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Ionicons name="clipboard-outline" size={15} color="#0f172a" />
                        <Text style={styles.summaryCardHeaderTitle}>Match Summary</Text>
                      </View>
                      <View style={styles.summaryCardBadge}>
                        <Text style={styles.summaryCardBadgeText}>{scheduleForm.match_type || 'T20'} • {scheduleForm.overs} OVERS</Text>
                      </View>
                    </View>

                    {/* Competing Teams Matchup */}
                    <View style={styles.summaryMatchupRow}>
                      <View style={styles.summaryTeamBox}>
                        <View style={[styles.teamCrestMini, { backgroundColor: '#1e3a8a' }]}>
                          <MaterialCommunityIcons name="cricket" size={14} color="#ffffff" />
                        </View>
                        <Text style={styles.summaryTeamName} numberOfLines={1}>
                          {scheduleForm.team_a_name || 'Team 1'}
                        </Text>
                        <Text style={styles.summaryTeamRole}>HOME</Text>
                      </View>

                      <View style={styles.summaryVsBox}>
                        <Text style={styles.summaryVsText}>VS</Text>
                      </View>

                      <View style={styles.summaryTeamBox}>
                        <View style={[styles.teamCrestMini, { backgroundColor: '#d97706' }]}>
                          <MaterialCommunityIcons name="cricket" size={14} color="#ffffff" />
                        </View>
                        <Text style={styles.summaryTeamName} numberOfLines={1}>
                          {scheduleForm.team_b_name || 'Team 2'}
                        </Text>
                        <Text style={styles.summaryTeamRole}>AWAY</Text>
                      </View>
                    </View>

                    {/* Logistics Breakdown Table */}
                    <View style={styles.summaryDetailsGrid}>
                      <View style={styles.summaryDetailItem}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons name="trophy-outline" size={12} color="#64748b" />
                          <Text style={styles.summaryDetailKey}>Tournament</Text>
                        </View>
                        <Text style={styles.summaryDetailVal} numberOfLines={1}>{scheduleForm.tournament_name || 'Tournament'}</Text>
                      </View>
                      <View style={styles.summaryDetailItem}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons name="calendar-outline" size={12} color="#64748b" />
                          <Text style={styles.summaryDetailKey}>Date & Time</Text>
                        </View>
                        <Text style={styles.summaryDetailVal}>{scheduleForm.match_date} • {scheduleForm.match_time}</Text>
                      </View>
                      <View style={styles.summaryDetailItem}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons name="location-outline" size={12} color="#64748b" />
                          <Text style={styles.summaryDetailKey}>Venue</Text>
                        </View>
                        <Text style={styles.summaryDetailVal} numberOfLines={1}>{scheduleForm.venue || 'Ground TBD'}</Text>
                      </View>
                      <View style={styles.summaryDetailItem}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons name="person-outline" size={12} color="#64748b" />
                          <Text style={styles.summaryDetailKey}>Scorer</Text>
                        </View>
                        <Text style={styles.summaryDetailVal} numberOfLines={1}>
                          {scheduleForm.assigned_scorer_name || availableScorers.find(o => o.id === scheduleForm.assigned_scorer_id)?.name || officialsList.find(o => o.id === scheduleForm.assigned_scorer_id)?.name || scheduleForm.assigned_scorer_id || 'Assigned'}
                        </Text>
                      </View>
                      {(scheduleForm.umpire1_name || scheduleForm.umpire2_name) ? (
                        <View style={[styles.summaryDetailItem, { width: '100%' }]}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <MaterialCommunityIcons name="scale-balance" size={12} color="#64748b" />
                            <Text style={styles.summaryDetailKey}>Umpires</Text>
                          </View>
                          <Text style={styles.summaryDetailVal} numberOfLines={1}>
                            {[scheduleForm.umpire1_name, scheduleForm.umpire2_name].filter(Boolean).join(' • ')}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>
              )}
            </ScrollView>

            {/* ───────────────────────────────────────────────────────
                COMPACT, RESPONSIVE ACTION BAR (Requirement 4)
                ─────────────────────────────────────────────────────── */}
            <View style={styles.modalFooterCompact}>
              <View style={styles.modalFooterLeft}>
                {scheduleStep === 1 ? (
                  <TouchableOpacity
                    style={styles.btnSecondaryCompact}
                    onPress={handleCloseScheduleModal}
                    disabled={isSubmittingSchedule}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.btnSecondaryCompactText}>Cancel</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={styles.btnSecondaryCompact}
                    onPress={() => setScheduleStep((prev) => (prev === 3 ? 2 : 1))}
                    disabled={isSubmittingSchedule}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.btnSecondaryCompactText}>← Back</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.modalFooterRight}>
                {scheduleStep === 1 && (
                  <TouchableOpacity
                    style={styles.btnPrimaryGreenCompact}
                    onPress={handleProceedToStep2}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.btnPrimaryGreenCompactText}>Continue to Teams & Venue →</Text>
                  </TouchableOpacity>
                )}

                {scheduleStep === 2 && (
                  <TouchableOpacity
                    style={styles.btnPrimaryGreenCompact}
                    onPress={handleProceedToStep3}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.btnPrimaryGreenCompactText}>Continue to Match Details →</Text>
                  </TouchableOpacity>
                )}

                {scheduleStep === 3 && (
                  <TouchableOpacity
                    style={[
                      styles.btnPrimaryGreenCompact,
                      (!currentDateTimeVal.isValid || !manualTimingsVal.isValid || Boolean(step3VenueConflict) || isSubmittingSchedule) && {
                        backgroundColor: '#94a3b8',
                        opacity: 0.6
                      }
                    ]}
                    onPress={handleSaveSchedule}
                    disabled={isSubmittingSchedule || !currentDateTimeVal.isValid || !manualTimingsVal.isValid || Boolean(step3VenueConflict)}
                    activeOpacity={0.85}
                  >
                    {isSubmittingSchedule ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <ActivityIndicator size="small" color="#ffffff" />
                        <Text style={styles.btnPrimaryGreenCompactText}>Broadcasting Schedule...</Text>
                      </View>
                    ) : (
                      <Text style={styles.btnPrimaryGreenCompactText}>
                        {editingMatch ? '💾 Save Changes' : '➕ Schedule Match'}
                      </Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Interactive Clock Picker Modal */}
      <ClockPickerModal
        visible={clockModalVisible}
        title={
          activeTimingClockTarget === 'TOSS_START'
            ? 'Select Toss Window Start Time'
            : activeTimingClockTarget === 'FIRST_BALL'
              ? 'Select First Ball Delivery Deadline'
              : activeTimingClockTarget === 'REPORTING'
                ? 'Select Scorer Reporting Time'
                : 'Select Match Start Time'
        }
        initialTime={
          activeTimingClockTarget === 'TOSS_START'
            ? ((scheduleForm.toss_time_window || '').split(' to ')[0].trim() || '08:00 AM')
            : activeTimingClockTarget === 'FIRST_BALL'
              ? (scheduleForm.first_ball_time || scheduleForm.match_time || '08:30 AM')
              : activeTimingClockTarget === 'REPORTING'
                ? (scheduleForm.scorer_reporting_time || '08:00 AM')
                : (scheduleForm.match_time || '08:30 AM')
        }
        selectedDate={scheduleForm.match_date}
        disablePast={true}
        onClose={() => {
          setClockModalVisible(false);
          setActiveTimingClockTarget('MATCH_TIME');
        }}
        onSelectTime={(formattedTime) => {
          const parsed = parseTimeString(formattedTime);
          const cleanFormatted = parsed ? parsed.formatted12 : formattedTime;
          const checkTime = validateScheduleTime(scheduleForm.match_date, cleanFormatted);

          if (!checkTime.isValid) {
            setScheduleFormError(checkTime.error || 'Time cannot be in the past for today.');
          } else {
            setScheduleFormError(null);
          }

          if (activeTimingClockTarget === 'TOSS_START') {
            if (parsed) {
              const startMin = parsed.totalMinutes;
              const endMin = (startMin + 15) % 1440;
              let endHh = Math.floor(endMin / 60);
              const endMm = endMin % 60;
              const endP = endHh >= 12 ? 'PM' : 'AM';
              endHh = endHh % 12 || 12;
              const endFmt = `${String(endHh).padStart(2, '0')}:${String(endMm).padStart(2, '0')} ${endP}`;
              setScheduleForm(prev => ({
                ...prev,
                toss_time_window: `${cleanFormatted} to ${endFmt}`
              }));
            } else {
              setScheduleForm(prev => ({
                ...prev,
                toss_time_window: cleanFormatted
              }));
            }
          } else if (activeTimingClockTarget === 'FIRST_BALL') {
            setScheduleForm(prev => ({
              ...prev,
              first_ball_time: cleanFormatted
            }));
          } else if (activeTimingClockTarget === 'REPORTING') {
            setScheduleForm(prev => ({
              ...prev,
              scorer_reporting_time: cleanFormatted
            }));
          } else {
            setScheduleForm(prev => ({
              ...prev,
              match_time: cleanFormatted
            }));
          }

          setClockModalVisible(false);
          setActiveTimingClockTarget('MATCH_TIME');
        }}
      />

      {/* ─────────────────────────────────────────────────────────────
          12B. GOOGLE MAPS VENUE LOCATION PICKER MODAL
          ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={googleMapsModalOpen}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setGoogleMapsModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.mapsPickerModalDialog}>
            <View style={styles.mapsModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="location" size={20} color="#dc2626" />
                <View>
                  <Text style={styles.mapsModalTitle}>Select Match Venue on Google Maps</Text>
                  <Text style={styles.mapsModalSubtitle}>Search or enter the ground / turf name or paste Google Maps location</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setGoogleMapsModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ padding: 18 }} showsVerticalScrollIndicator={true}>
              {/* Popular Virudhunagar Grounds & Turfs Quick Select */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                <Ionicons name="flash" size={13} color="#d97706" />
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>
                  Quick Select Popular District Turfs & Grounds:
                </Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 10 }}>
                {[
                  { name: 'King Turf', sub: 'Virudhunagar' },
                  { name: 'Kamarajar District Stadium', sub: 'Main Ground' },
                  { name: 'Sivakasi Cricket Ground', sub: 'Turf Pitch' },
                  { name: 'Arasan Turf Ground', sub: 'Sivakasi' },
                  { name: 'Rajapalayam RAC Ground', sub: 'Collegiate' },
                  { name: 'Srivilliputhur Kalasalingam Ground', sub: 'ICC Dimension' },
                  { name: 'Aruppukottai SBK College Ground', sub: 'SBK' },
                  { name: 'Sattur Railway Ground', sub: 'Traditional' }
                ].map((item) => {
                  const isCur = (mapsSearchQuery || '').toLowerCase().includes(item.name.toLowerCase());
                  return (
                    <TouchableOpacity
                      key={item.name}
                      onPress={() => setMapsSearchQuery(item.name)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 16,
                        backgroundColor: isCur ? '#eff6ff' : '#f8fafc',
                        borderWidth: 1.5,
                        borderColor: isCur ? '#2563eb' : '#cbd5e1',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4
                      }}
                    >
                      {item.name === 'King Turf' ? (
                        <MaterialCommunityIcons name="crown" size={13} color={isCur ? '#1d4ed8' : '#d97706'} />
                      ) : (
                        <Ionicons name="location-outline" size={13} color={isCur ? '#1d4ed8' : '#64748b'} />
                      )}
                      <Text style={{ fontSize: 12, fontWeight: isCur ? '700' : '600', color: isCur ? '#1d4ed8' : '#1e293b' }}>
                        {item.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Search Input */}
              <Text style={styles.formFieldLabel}>Ground Name / Location / Turf *</Text>
              <View style={styles.mapsSearchInputWrap}>
                <Ionicons name="search" size={16} color="#64748b" style={{ marginRight: 8 }} />
                <TextInput
                  style={styles.mapsSearchInput}
                  placeholder="e.g. King Turf, The Arasan Turf Court, Sivakasi..."
                  placeholderTextColor="#94a3b8"
                  value={mapsSearchQuery}
                  onChangeText={setMapsSearchQuery}
                />
              </View>

              {/* Action Buttons: Open Maps & GPS */}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                <TouchableOpacity
                  style={[styles.btnOpenMapsExternal, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}
                  onPress={() => {
                    const query = encodeURIComponent(mapsSearchQuery || 'Cricket Ground Virudhunagar');
                    const url = `https://www.google.com/maps/search/?api=1&query=${query}`;
                    if (Platform.OS === 'web' && typeof window !== 'undefined') {
                      window.open(url, '_blank');
                    } else {
                      Linking.openURL(url).catch(() => { });
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons name="globe-outline" size={14} color="#0369a1" />
                  <Text style={styles.btnOpenMapsExternalText}>Open in Google Maps ↗ (Search / View)</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.btnGpsLocation, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}
                  onPress={() => {
                    if (typeof navigator !== 'undefined' && navigator.geolocation) {
                      navigator.geolocation.getCurrentPosition(
                        (pos) => {
                          const lat = pos.coords.latitude.toFixed(6);
                          const lng = pos.coords.longitude.toFixed(6);
                          setMapsSearchQuery(`Ground Location (${lat}, ${lng})`);
                        },
                        () => {
                          showNotification('Could not retrieve GPS. Please type the ground name.');
                        }
                      );
                    } else {
                      showNotification('GPS not available on this device.');
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons name="locate" size={14} color="#0f172a" />
                  <Text style={styles.btnGpsLocationText}>Get Current GPS Location</Text>
                </TouchableOpacity>
              </View>

              {/* Selected Location Preview Box */}
              {mapsSearchQuery ? (
                <View style={styles.mapsPreviewCard}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <Ionicons name="location" size={16} color="#dc2626" />
                    <Text style={styles.mapsPreviewTitle} numberOfLines={1}>
                      {mapsSearchQuery}
                    </Text>
                  </View>
                  <Text style={styles.mapsPreviewSubtitle}>
                    Maps URL: https://www.google.com/maps/search/?api=1&query={encodeURIComponent(mapsSearchQuery)}
                  </Text>
                  {Platform.OS === 'web' && typeof window !== 'undefined' && (
                    <View style={{ marginTop: 8, borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: '#e2e8f0' }}>
                      {/* @ts-ignore web-only iframe embed */}
                      <iframe
                        title="Ground Map Preview"
                        src={`https://maps.google.com/maps?q=${encodeURIComponent(mapsSearchQuery + ' Virudhunagar Tamil Nadu')}&output=embed`}
                        width="100%"
                        height="200"
                        frameBorder="0"
                        style={{ border: 0, display: 'block' }}
                        allowFullScreen
                        loading="lazy"
                      />
                    </View>
                  )}
                  <Text style={styles.mapsPreviewHelp}>
                    Clicking below will save this ground location and return to match fixture creation. Players and teams can view this on Google Maps anytime.
                  </Text>
                </View>
              ) : null}
            </ScrollView>

            <View style={styles.mapsModalFooter}>
              <TouchableOpacity
                style={styles.btnSecondaryCompact}
                onPress={() => setGoogleMapsModalOpen(false)}
              >
                <Text style={styles.btnSecondaryCompactText}>Cancel / Exit</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.btnPrimaryGreenCompact, !mapsSearchQuery.trim() && { opacity: 0.5 }, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}
                disabled={!mapsSearchQuery.trim()}
                onPress={() => {
                  const vName = mapsSearchQuery.trim();
                  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(vName + ' Virudhunagar Tamil Nadu')}`;
                  setScheduleForm(prev => ({
                    ...prev,
                    venue: vName,
                    venue_maps_url: mapUrl
                  }));
                  setGoogleMapsModalOpen(false);
                  showNotification(`✓ Venue updated to "${vName}" with Google Maps link!`);
                }}
              >
                <Ionicons name="checkmark-circle" size={15} color="#ffffff" />
                <Text style={styles.btnPrimaryGreenCompactText}>Set Venue & Return to Match</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          13. CANCEL MATCH REASON PROMPT MODAL
          ───────────────────────────────────────────────────────────── */}
      {/* Admin Match Result & Abandon Modal */}
      <Modal
        visible={!!resultMatchModal}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!isSubmittingMatchResult) setResultMatchModal(null); }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalDialogSmall, { maxWidth: 480 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Ionicons name="trophy-outline" size={18} color="#047857" />
              <Text style={[styles.rejectModalHeading, { marginBottom: 0 }]}>
                Enter Match Result / Abandon
              </Text>
            </View>
            <Text style={styles.rejectModalSubtitle}>
              {resultMatchModal?.team_a_name || resultMatchModal?.team_a_id} vs{' '}
              {resultMatchModal?.team_b_name || resultMatchModal?.team_b_id} ({resultMatchModal?.match_date})
            </Text>

            <Text style={[styles.formLabel, { marginTop: 12 }]}>Match Outcome *</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {(
                [
                  { k: 'WIN', l: '🏆 Winner' },
                  { k: 'TIE', l: '🤝 Match Tied' },
                  { k: 'ABANDONED', l: '🌧️ Abandoned' },
                  { k: 'NO_RESULT', l: '⚪ No Result' }
                ] as const
              ).map((opt) => {
                const active = resultOutcome === opt.k;
                return (
                  <TouchableOpacity
                    key={opt.k}
                    onPress={() => setResultOutcome(opt.k)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 8,
                      borderWidth: 1.5,
                      borderColor: active ? (opt.k === 'ABANDONED' ? '#b45309' : '#059669') : '#cbd5e1',
                      backgroundColor: active ? (opt.k === 'ABANDONED' ? '#fef3c7' : '#ecfdf5') : '#f8fafc'
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: active ? (opt.k === 'ABANDONED' ? '#92400e' : '#065f46') : '#334155' }}>
                      {opt.l}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {resultOutcome === 'WIN' && (
              <>
                <Text style={styles.formLabel}>Select Winning Team *</Text>
                <View style={{ gap: 8, marginBottom: 12 }}>
                  {[
                    { id: resultMatchModal?.team_a_id, name: resultMatchModal?.team_a_name || resultMatchModal?.team_a_id },
                    { id: resultMatchModal?.team_b_id, name: resultMatchModal?.team_b_name || resultMatchModal?.team_b_id }
                  ].map((tm) => {
                    const active = resultWinnerId === tm.id;
                    return (
                      <TouchableOpacity
                        key={tm.id}
                        onPress={() => setResultWinnerId(tm.id)}
                        style={{
                          padding: 10,
                          borderRadius: 8,
                          borderWidth: 1.5,
                          borderColor: active ? '#1d4ed8' : '#cbd5e1',
                          backgroundColor: active ? '#eff6ff' : '#ffffff',
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between'
                        }}
                      >
                        <Text style={{ fontSize: 13, fontWeight: '700', color: active ? '#1e3a8a' : '#0f172a' }}>
                          {tm.name}
                        </Text>
                        {active && <Ionicons name="checkmark-circle" size={18} color="#1d4ed8" />}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.formLabel}>Result Summary (Optional)</Text>
                <TextInput
                  style={[styles.rejectInput, { minHeight: 44 }]}
                  value={resultSummaryInput}
                  onChangeText={setResultSummaryInput}
                  placeholder="e.g. Won by 24 runs / Won by 5 wickets"
                  placeholderTextColor="#94a3b8"
                />
              </>
            )}

            {resultOutcome === 'TIE' && (
              <>
                <Text style={styles.formLabel}>Tie Summary (Optional)</Text>
                <TextInput
                  style={[styles.rejectInput, { minHeight: 44 }]}
                  value={resultSummaryInput}
                  onChangeText={setResultSummaryInput}
                  placeholder="e.g. Match Tied (Scores level)"
                  placeholderTextColor="#94a3b8"
                />
              </>
            )}

            {(resultOutcome === 'ABANDONED' || resultOutcome === 'NO_RESULT') && (
              <>
                <Text style={styles.formLabel}>
                  {resultOutcome === 'ABANDONED' ? 'Abandoned Reason *' : 'No Result Reason (Optional)'}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  {['Heavy rain / wet outfield', 'Bad light', 'Ground unplayable', 'Walkover / Technical'].map((preset) => (
                    <TouchableOpacity
                      key={preset}
                      onPress={() => setAbandonReasonInput(preset)}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 6,
                        backgroundColor: abandonReasonInput === preset ? '#fef3c7' : '#f1f5f9',
                        borderWidth: 1,
                        borderColor: abandonReasonInput === preset ? '#f59e0b' : '#cbd5e1'
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '600', color: '#334155' }}>{preset}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={styles.rejectInput}
                  value={abandonReasonInput}
                  onChangeText={setAbandonReasonInput}
                  multiline
                  numberOfLines={3}
                  placeholder="Enter reason for abandoning match..."
                  placeholderTextColor="#94a3b8"
                />
              </>
            )}

            <View style={[styles.rejectModalActions, { marginTop: 14 }]}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setResultMatchModal(null)}
                disabled={isSubmittingMatchResult}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.btnDangerConfirm,
                  { backgroundColor: resultOutcome === 'ABANDONED' ? '#b45309' : '#059669' },
                  isSubmittingMatchResult && { opacity: 0.6 }
                ]}
                onPress={handleSaveMatchResult}
                disabled={isSubmittingMatchResult}
              >
                {isSubmittingMatchResult ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.btnDangerConfirmText}>
                    {resultOutcome === 'ABANDONED' ? 'Confirm Abandon' : 'Save Match Result'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!cancelMatchModal}
        transparent
        animationType="fade"
        onRequestClose={() => setCancelMatchModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalDialogSmall}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <Ionicons name="ban-outline" size={18} color="#dc2626" />
              <Text style={[styles.rejectModalHeading, { marginBottom: 0 }]}>Cancel Scheduled Match</Text>
            </View>
            <Text style={styles.rejectModalSubtitle}>
              Are you sure you want to cancel the match fixture between{' '}
              <Text style={{ fontWeight: '700' }}>{cancelMatchModal?.teamA}</Text> and{' '}
              <Text style={{ fontWeight: '700' }}>{cancelMatchModal?.teamB}</Text> (ID: {cancelMatchModal?.id})?
            </Text>

            <Text style={[styles.formLabel, { marginTop: 12 }]}>Reason for Cancellation / Abandonment *</Text>
            <TextInput
              style={styles.rejectInput}
              value={cancelReasonInput}
              onChangeText={setCancelReasonInput}
              multiline
              numberOfLines={3}
              placeholder="e.g. Inclement weather / heavy rain, waterlogged pitch, administrative postponement..."
              placeholderTextColor="#94a3b8"
            />

            <View style={styles.rejectModalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setCancelMatchModal(null)}
                disabled={isCancellingMatch}
              >
                <Text style={styles.modalCancelBtnText}>Dismiss</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnDangerConfirm, isCancellingMatch && { opacity: 0.6 }]}
                onPress={handleConfirmCancelMatch}
                disabled={isCancellingMatch}
              >
                {isCancellingMatch ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.btnDangerConfirmText}>Confirm Cancellation</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          13.1. POSTPONE MATCH MODAL (DYNAMIC MATCH SELECTOR & QUICK REASONS)
          ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={!!postponeMatchModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setPostponeMatchModal(null);
          setPostponeMatchSelectOpen(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalDialogSmall, { maxWidth: 520, width: '92%' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <Ionicons name="pause-circle-outline" size={18} color="#d97706" />
              <Text style={[styles.rejectModalHeading, { color: '#d97706', marginBottom: 0 }]}>Postpone Match Fixture</Text>
            </View>
            <Text style={styles.rejectModalSubtitle}>
              Select the match to freeze and provide a mandatory official reason for postponement.
            </Text>

            {/* Match Selector Dropdown */}
            <Text style={[styles.formLabel, { marginTop: 12, marginBottom: 4 }]}>Select Match to Postpone *</Text>
            <View style={{ position: 'relative', zIndex: 100 }}>
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: '#f8fafc',
                  borderWidth: 1.5,
                  borderColor: '#cbd5e1',
                  borderRadius: 8,
                  paddingHorizontal: 12,
                  paddingVertical: 10
                }}
                onPress={() => setPostponeMatchSelectOpen(!postponeMatchSelectOpen)}
                activeOpacity={0.8}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <MaterialCommunityIcons name="cricket" size={13} color="#0f172a" />
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a', flexShrink: 1 }} numberOfLines={1}>
                      {postponeMatchModal?.teamA} vs {postponeMatchModal?.teamB}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                    <Text style={{ fontSize: 11, color: '#64748b' }}>
                      ID: {postponeMatchModal?.id} •
                    </Text>
                    <Ionicons name="calendar-outline" size={11} color="#64748b" />
                    <Text style={{ fontSize: 11, color: '#64748b' }}>
                      {postponeMatchModal?.date}
                    </Text>
                  </View>
                </View>
                <Text style={{ fontSize: 12, color: '#64748b', fontWeight: 'bold' }}>
                  {postponeMatchSelectOpen ? '▲' : '▼'}
                </Text>
              </TouchableOpacity>

              {postponeMatchSelectOpen && (
                <View
                  style={{
                    position: 'absolute',
                    top: 54,
                    left: 0,
                    right: 0,
                    backgroundColor: '#ffffff',
                    borderRadius: 8,
                    borderWidth: 1.5,
                    borderColor: '#e2e8f0',
                    maxHeight: 200,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.15,
                    shadowRadius: 8,
                    elevation: 10,
                    zIndex: 200
                  }}
                >
                  <ScrollView nestedScrollEnabled style={{ maxHeight: 190 }}>
                    {eligibleMatchesForPostpone.length === 0 ? (
                      <View style={{ padding: 12, alignItems: 'center' }}>
                        <Text style={{ fontSize: 12, color: '#94a3b8' }}>No active fixtures eligible for postponement.</Text>
                      </View>
                    ) : (
                      eligibleMatchesForPostpone.map((em) => {
                        const isChosen = (selectedPostponeMatchId || postponeMatchModal?.id) === em.id;
                        const isLiveEm = (em.status || '').toUpperCase() === 'LIVE' || (em.status || '').toUpperCase() === 'INNINGS_BREAK';
                        return (
                          <TouchableOpacity
                            key={em.id}
                            style={{
                              paddingHorizontal: 12,
                              paddingVertical: 10,
                              backgroundColor: isChosen ? '#fef3c7' : '#ffffff',
                              borderBottomWidth: 1,
                              borderBottomColor: '#f1f5f9',
                              flexDirection: 'row',
                              justifyContent: 'space-between',
                              alignItems: 'center'
                            }}
                            onPress={() => {
                              setSelectedPostponeMatchId(em.id);
                              setPostponeMatchModal({
                                id: em.id,
                                teamA: em.team_a_name || em.team_a_id,
                                teamB: em.team_b_name || em.team_b_id,
                                date: em.match_date,
                                time: em.match_time || '09:30 AM'
                              });
                              setPostponeMatchSelectOpen(false);
                            }}
                          >
                            <View style={{ flex: 1, marginRight: 8 }}>
                              <Text style={{ fontSize: 12.5, fontWeight: isChosen ? '800' : '600', color: isChosen ? '#b45309' : '#0f172a' }} numberOfLines={1}>
                                {em.team_a_name || em.team_a_id} vs {em.team_b_name || em.team_b_id}
                              </Text>
                              <Text style={{ fontSize: 11, color: '#64748b' }}>
                                ID: {em.id} • {em.match_date}
                              </Text>
                            </View>
                            <View
                              style={{
                                paddingHorizontal: 6,
                                paddingVertical: 2,
                                borderRadius: 4,
                                backgroundColor: isLiveEm ? '#fee2e2' : '#e0f2fe'
                              }}
                            >
                              <Text style={{ fontSize: 10, fontWeight: '800', color: isLiveEm ? '#dc2626' : '#0369a1' }}>
                                {isLiveEm ? '● LIVE' : '🗓 SCHEDULED'}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })
                    )}
                  </ScrollView>
                </View>
              )}
            </View>

            {/* Quick Reason Chips */}
            <Text style={[styles.formLabel, { marginTop: 12 }]}>Reason for Postponement *</Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {[
                '🌧️ Heavy Rain / Pitch Unplayable',
                '💧 Waterlogged Ground',
                '💡 Bad Light / Sight-Screen Delay',
                '⚠️ Association / Administrative Delay'
              ].map((reasonChip, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={{
                    backgroundColor: postponeReasonInput === reasonChip ? '#fef3c7' : '#f1f5f9',
                    borderColor: postponeReasonInput === reasonChip ? '#f59e0b' : '#cbd5e1',
                    borderWidth: 1,
                    borderRadius: 6,
                    paddingHorizontal: 8,
                    paddingVertical: 4
                  }}
                  onPress={() => setPostponeReasonInput(reasonChip)}
                  activeOpacity={0.7}
                >
                  <Text style={{ fontSize: 11, color: postponeReasonInput === reasonChip ? '#b45309' : '#475569', fontWeight: '600' }}>
                    {reasonChip}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={styles.rejectInput}
              value={postponeReasonInput}
              onChangeText={setPostponeReasonInput}
              multiline
              numberOfLines={3}
              placeholder="e.g. Inclement weather / heavy rain, waterlogged pitch, administrative decision..."
              placeholderTextColor="#94a3b8"
            />

            <View style={styles.rejectModalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => {
                  setPostponeMatchModal(null);
                  setPostponeMatchSelectOpen(false);
                }}
                disabled={isPostponingMatch}
              >
                <Text style={styles.modalCancelBtnText}>Dismiss</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnDangerConfirm, { backgroundColor: '#d97706', borderColor: '#b45309' }, isPostponingMatch && { opacity: 0.6 }]}
                onPress={handleConfirmPostponeMatch}
                disabled={isPostponingMatch}
              >
                {isPostponingMatch ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.btnDangerConfirmText}>Confirm Postponement</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          13.2. RESCHEDULE POSTPONED MATCH MODAL
          ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={!!rescheduleModalMatch}
        transparent
        animationType="fade"
        onRequestClose={() => setRescheduleModalMatch(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalDialogSmall, { maxWidth: 520, width: '92%' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <Ionicons name="calendar-outline" size={18} color="#0284c7" />
              <Text style={[styles.rejectModalHeading, { color: '#0284c7', marginBottom: 0 }]}>Reschedule Match Fixture</Text>
            </View>
            <Text style={styles.rejectModalSubtitle}>
              Reschedule fixture between{' '}
              <Text style={{ fontWeight: '700' }}>{rescheduleModalMatch?.teamA}</Text> and{' '}
              <Text style={{ fontWeight: '700' }}>{rescheduleModalMatch?.teamB}</Text> (ID: {rescheduleModalMatch?.id}).
            </Text>

            {Boolean(rescheduleErrors.generalError) && (
              <View style={{ backgroundColor: '#fee2e2', borderColor: '#ef4444', borderWidth: 1, padding: 8, borderRadius: 6, marginVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="warning" size={14} color="#b91c1c" />
                <Text style={{ color: '#b91c1c', fontSize: 12, flex: 1 }}>{rescheduleErrors.generalError}</Text>
              </View>
            )}

            <Text style={[styles.formLabel, { marginTop: 10 }]}>New Match Date (Calendar) *</Text>
            {Platform.OS === 'web' ? (
              <input
                type="date"
                min={getTodayKolkata()}
                value={rescheduleDateInput}
                onChange={(e: any) => {
                  const newDate = e.target.value;
                  setRescheduleDateInput(newDate);
                  const dVal = validateScheduleDate(newDate);
                  const tVal = validateScheduleTime(newDate, rescheduleTimeInput);
                  setRescheduleErrors(prev => ({
                    ...prev,
                    dateError: dVal.isValid ? null : dVal.error,
                    timeError: tVal.isValid ? null : tVal.error
                  }));
                }}
                style={{
                  width: '100%',
                  height: 40,
                  border: rescheduleErrors.dateError ? '1.5px solid #ef4444' : '1px solid #cbd5e1',
                  borderRadius: 8,
                  padding: '0 10px',
                  fontSize: 13,
                  color: '#0f172a',
                  backgroundColor: '#f8fafc',
                  outline: 'none',
                  boxSizing: 'border-box',
                  fontFamily: 'inherit'
                }}
              />
            ) : (
              <TextInput
                style={[styles.formInput, rescheduleErrors.dateError ? { borderColor: '#ef4444' } : null]}
                value={rescheduleDateInput}
                onChangeText={(text) => {
                  setRescheduleDateInput(text);
                  const val = validateScheduleDate(text);
                  setRescheduleErrors(prev => ({ ...prev, dateError: val.isValid ? null : val.error }));
                }}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#94a3b8"
              />
            )}
            {Boolean(rescheduleErrors.dateError) && (
              <Text style={{ color: '#ef4444', fontSize: 11, marginTop: 2 }}>{rescheduleErrors.dateError}</Text>
            )}

            <View style={{ flexDirection: 'row', gap: 6, marginVertical: 6, flexWrap: 'wrap' }}>
              {[1, 2, 3, 7].map((days) => {
                const targetDate = getFutureDateKolkata(days);
                return (
                  <TouchableOpacity
                    key={days}
                    style={{ backgroundColor: '#f1f5f9', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 4, borderWidth: 1, borderColor: '#cbd5e1' }}
                    onPress={() => {
                      setRescheduleDateInput(targetDate);
                      const tVal = validateScheduleTime(targetDate, rescheduleTimeInput);
                      setRescheduleErrors(prev => ({ ...prev, dateError: null, timeError: tVal.isValid ? null : tVal.error }));
                    }}
                  >
                    <Text style={{ fontSize: 11, color: '#334155' }}>+{days}d ({targetDate})</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.formLabel, { marginTop: 10 }]}>New Match Time (Clock) *</Text>
            {Platform.OS === 'web' ? (() => {
              // Convert "02:30 PM" -> "14:30" for <input type="time">
              const to24h = (t: string) => {
                const m = String(t || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
                if (!m) return '09:30';
                let h = parseInt(m[1], 10);
                const min = m[2];
                const mer = (m[3] || '').toUpperCase();
                if (mer === 'PM' && h < 12) h += 12;
                if (mer === 'AM' && h === 12) h = 0;
                return `${String(h).padStart(2, '0')}:${min}`;
              };
              const to12h = (t24: string) => {
                const [hh, mm] = String(t24 || '09:30').split(':');
                let h = parseInt(hh, 10);
                if (Number.isNaN(h)) return '09:30 AM';
                const mer = h >= 12 ? 'PM' : 'AM';
                h = h % 12 || 12;
                return `${String(h).padStart(2, '0')}:${mm || '00'} ${mer}`;
              };
              const nowK = getKolkataNow();
              const isToday = rescheduleDateInput === getTodayKolkata();
              const minTime24 = isToday ? nowK.timeFormatted24 : undefined;
              return (
                <input
                  type="time"
                  min={minTime24}
                  value={to24h(rescheduleTimeInput)}
                  onChange={(e: any) => {
                    const next12 = to12h(e.target.value);
                    setRescheduleTimeInput(next12);
                    const val = validateScheduleTime(rescheduleDateInput, next12);
                    setRescheduleErrors(prev => ({ ...prev, timeError: val.isValid ? null : val.error }));
                  }}
                  style={{
                    width: '100%',
                    height: 40,
                    border: rescheduleErrors.timeError ? '1.5px solid #ef4444' : '1px solid #cbd5e1',
                    borderRadius: 8,
                    padding: '0 10px',
                    fontSize: 13,
                    color: '#0f172a',
                    backgroundColor: '#f8fafc',
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit'
                  }}
                />
              );
            })() : (
              <TextInput
                style={[styles.formInput, rescheduleErrors.timeError ? { borderColor: '#ef4444' } : null]}
                value={rescheduleTimeInput}
                onChangeText={(text) => {
                  setRescheduleTimeInput(text);
                  const val = validateScheduleTime(rescheduleDateInput, text);
                  setRescheduleErrors(prev => ({ ...prev, timeError: val.isValid ? null : val.error }));
                }}
                placeholder="e.g. 09:30 AM"
                placeholderTextColor="#94a3b8"
              />
            )}
            {Boolean(rescheduleErrors.timeError) && (
              <Text style={{ color: '#ef4444', fontSize: 11, marginTop: 2 }}>{rescheduleErrors.timeError}</Text>
            )}

            <View style={{ flexDirection: 'row', gap: 6, marginVertical: 6, flexWrap: 'wrap' }}>
              {['07:00 AM', '09:30 AM', '01:30 PM', '04:30 PM'].map((slot) => {
                const slotAllowed = validateScheduleTime(rescheduleDateInput, slot).isValid;
                return (
                  <TouchableOpacity
                    key={slot}
                    disabled={!slotAllowed}
                    style={{
                      backgroundColor: slotAllowed ? '#f1f5f9' : '#f8fafc',
                      paddingVertical: 4,
                      paddingHorizontal: 8,
                      borderRadius: 4,
                      borderWidth: 1,
                      borderColor: slotAllowed ? '#cbd5e1' : '#e2e8f0',
                      opacity: slotAllowed ? 1 : 0.45
                    }}
                    onPress={() => {
                      setRescheduleTimeInput(slot);
                      setRescheduleErrors(prev => ({ ...prev, timeError: null }));
                    }}
                  >
                    <Text style={{ fontSize: 11, color: slotAllowed ? '#334155' : '#94a3b8' }}>{slot}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.formLabel, { marginTop: 10 }]}>Rescheduling Reason / Notes</Text>
            <TextInput
              style={styles.rejectInput}
              value={rescheduleReasonInput}
              onChangeText={setRescheduleReasonInput}
              multiline
              numberOfLines={2}
              placeholder="e.g. Pitch ready, weather cleared, agreed by both teams..."
              placeholderTextColor="#94a3b8"
            />

            <View style={styles.rejectModalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setRescheduleModalMatch(null)}
                disabled={isReschedulingMatch}
              >
                <Text style={styles.modalCancelBtnText}>Dismiss</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnDangerConfirm, { backgroundColor: '#0284c7', borderColor: '#0369a1' }, isReschedulingMatch && { opacity: 0.6 }]}
                onPress={handleConfirmRescheduleMatch}
                disabled={isReschedulingMatch}
              >
                {isReschedulingMatch ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.btnDangerConfirmText}>Reschedule & Notify</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          14. MATCH DETAILS INSPECTION MODAL
          ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={!!selectedMatchModal}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedMatchModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalDialogLarge,
              !isDesktop && {
                maxWidth: Math.max(280, width - 20),
                maxHeight: '88%'
              }
            ]}
          >
            <View
              style={[
                styles.modalHeader,
                !isDesktop && {
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  alignItems: 'flex-start'
                }
              ]}
            >
              <View style={{ flex: 1, minWidth: 0, flexShrink: 1 }}>
                <Text style={[styles.modalTitle, !isDesktop && { fontSize: 15, lineHeight: 20 }]}>
                  {selectedMatchModal?.team_a_name || selectedMatchModal?.team_a_id} vs{' '}
                  {selectedMatchModal?.team_b_name || selectedMatchModal?.team_b_id}
                </Text>
                <Text style={[styles.modalSubtitle, !isDesktop && { fontSize: 11, lineHeight: 15 }]}>
                  Match Fixture ID: {selectedMatchModal?.id} • {selectedMatchModal?.tournament_name || 'VPL 2026'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setSelectedMatchModal(null)}
                style={[styles.modalCloseBtn, { flexShrink: 0 }]}
              >
                <Ionicons name="close" size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={[
                styles.modalBodyScroll,
                !isDesktop && { padding: 12, maxHeight: undefined, flexShrink: 1 }
              ]}
              showsVerticalScrollIndicator={true}
            >
              <View style={[styles.detailsGridBox, !isDesktop && { padding: 12, gap: 10 }]}>
                <View style={[styles.detailsRow, !isDesktop && { flexDirection: 'column', alignItems: 'flex-start', gap: 3 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Ionicons name="trophy-outline" size={13} color="#64748b" />
                    <Text style={styles.detailsKey}>Tournament:</Text>
                  </View>
                  <Text style={[styles.detailsVal, !isDesktop && { textAlign: 'left' }]}>
                    {selectedMatchModal?.tournament_name || 'Virudhunagar Premier League 2026'}
                  </Text>
                </View>
                <View style={[styles.detailsRow, !isDesktop && { flexDirection: 'column', alignItems: 'flex-start', gap: 3 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Ionicons name="location-outline" size={13} color="#64748b" />
                    <Text style={styles.detailsKey}>Venue / Ground:</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => {
                      const v = selectedMatchModal?.venue || 'Kamarajar District Stadium';
                      const url = selectedMatchModal?.venue_maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v)}`;
                      if (Platform.OS === 'web' && typeof window !== 'undefined') {
                        window.open(url, '_blank');
                      } else {
                        Linking.openURL(url).catch(() => { });
                      }
                    }}
                    style={isDesktop ? { flex: 1, minWidth: 170 } : { width: '100%' }}
                  >
                    <Text style={[styles.detailsVal, { color: '#0284c7', textDecorationLine: 'underline', fontWeight: '700', flexShrink: 1, textAlign: isDesktop ? 'right' : 'left' }]}>
                      {selectedMatchModal?.venue || 'District Stadium'} ↗ (Open in Google Maps)
                    </Text>
                  </TouchableOpacity>
                </View>
                {Boolean(selectedMatchModal?.umpire1_name || selectedMatchModal?.umpire2_name) && (
                  <View style={[styles.detailsRow, !isDesktop && { flexDirection: 'column', alignItems: 'flex-start', gap: 3 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <MaterialCommunityIcons name="scale-balance" size={13} color="#64748b" />
                      <Text style={styles.detailsKey}>Match Umpires:</Text>
                    </View>
                    <Text style={[styles.detailsVal, !isDesktop && { textAlign: 'left' }]}>
                      {[selectedMatchModal?.umpire1_name, selectedMatchModal?.umpire2_name].filter(Boolean).join(' • ')}
                    </Text>
                  </View>
                )}
                <View style={[styles.detailsRow, !isDesktop && { flexDirection: 'column', alignItems: 'flex-start', gap: 3 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Ionicons name="calendar-outline" size={13} color="#64748b" />
                    <Text style={styles.detailsKey}>Date & Time:</Text>
                  </View>
                  <Text style={[styles.detailsVal, !isDesktop && { textAlign: 'left' }]}>
                    {selectedMatchModal?.match_date} at {selectedMatchModal?.match_time || '09:30 AM'}
                  </Text>
                </View>
                <View style={[styles.detailsRow, !isDesktop && { flexDirection: 'column', alignItems: 'flex-start', gap: 3 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <MaterialCommunityIcons name="cricket" size={13} color="#64748b" />
                    <Text style={styles.detailsKey}>Format & Overs:</Text>
                  </View>
                  <Text style={[styles.detailsVal, !isDesktop && { textAlign: 'left' }]}>
                    {selectedMatchModal?.match_type || 'T20'} • {selectedMatchModal?.overs_per_side || 20} Overs Per Side
                  </Text>
                </View>
                <View style={[styles.detailsRow, !isDesktop && { flexDirection: 'column', alignItems: 'flex-start', gap: 3 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Ionicons name="person-outline" size={13} color="#64748b" />
                    <Text style={styles.detailsKey}>Official Scorer:</Text>
                  </View>
                  <Text style={[styles.detailsVal, !isDesktop && { textAlign: 'left' }]}>
                    {selectedMatchModal?.scorer_name || selectedMatchModal?.assigned_scorer_id || 'SCR-101'}
                  </Text>
                </View>
                <View style={[styles.detailsRow, !isDesktop && { flexDirection: 'column', alignItems: 'flex-start', gap: 3 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Ionicons name="stats-chart-outline" size={13} color="#64748b" />
                    <Text style={styles.detailsKey}>Current Status:</Text>
                  </View>
                  <Text style={[styles.detailsVal, { fontWeight: '700', color: '#1e3a8a' }, !isDesktop && { textAlign: 'left' }]}>
                    {selectedMatchModal?.status || 'SCHEDULED'}
                  </Text>
                </View>
                {Boolean(selectedMatchModal?.toss_winner_id) && (
                  <View style={[styles.detailsRow, !isDesktop && { flexDirection: 'column', alignItems: 'flex-start', gap: 3 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <MaterialCommunityIcons name="circle-multiple-outline" size={13} color="#64748b" />
                      <Text style={styles.detailsKey}>Toss Decision:</Text>
                    </View>
                    <Text style={[styles.detailsVal, !isDesktop && { textAlign: 'left' }]}>
                      Toss won by {selectedMatchModal.toss_winner_id}, elected to {selectedMatchModal.toss_decision}
                    </Text>
                  </View>
                )}
                {Boolean(selectedMatchModal?.result_summary) && (
                  <View style={[styles.detailsRow, !isDesktop && { flexDirection: 'column', alignItems: 'flex-start', gap: 3 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Ionicons name="flag-outline" size={13} color="#64748b" />
                      <Text style={styles.detailsKey}>Result / Notes:</Text>
                    </View>
                    <Text style={[styles.detailsVal, { color: '#b45309', fontWeight: '700' }, !isDesktop && { textAlign: 'left' }]}>
                      {selectedMatchModal.result_summary}
                    </Text>
                  </View>
                )}

                {/* Squad Allocation & Confirmation Status Details */}
                {((selectedMatchModal?.status || '').toUpperCase() === 'SCHEDULED' ||
                (selectedMatchModal?.status || '').toUpperCase() === 'POSTPONED' ||
                !!selectedMatchModal?.postponement?.is_postponed) && (
                  <View style={{
                    marginTop: 14,
                    padding: 12,
                    borderRadius: 8,
                    backgroundColor: selectedMatchModal?.schedule_confirmation_status === 'CONFIRMED' ? '#ecfdf5' : '#f8fafc',
                    borderWidth: 1.5,
                    borderColor: selectedMatchModal?.schedule_confirmation_status === 'CONFIRMED' ? '#86efac' : '#cbd5e1'
                  }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                      <Ionicons name="clipboard-outline" size={13} color="#1e293b" />
                      <Text style={{ fontSize: 12, fontWeight: '800', color: '#1e293b' }}>
                        Squad Allocation & Scorer Release Status
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                      <Text style={{ fontSize: 11, color: '#475569' }}>
                        {selectedMatchModal?.team_a_name || 'Team 1'}:{' '}
                        <Text style={{ fontWeight: '700', color: selectedMatchModal?.team_a_allocation_status === 'SUBMITTED' ? '#166534' : '#b91c1c' }}>
                          {selectedMatchModal?.team_a_allocation_status === 'SUBMITTED' ? '✓ Playing XI Locked' : '⏳ Pending'}
                        </Text>
                      </Text>
                      <Text style={{ fontSize: 11, color: '#94a3b8' }}>•</Text>
                      <Text style={{ fontSize: 11, color: '#475569' }}>
                        {selectedMatchModal?.team_b_name || 'Team 2'}:{' '}
                        <Text style={{ fontWeight: '700', color: selectedMatchModal?.team_b_allocation_status === 'SUBMITTED' ? '#166534' : '#b91c1c' }}>
                          {selectedMatchModal?.team_b_allocation_status === 'SUBMITTED' ? '✓ Playing XI Locked' : '⏳ Pending'}
                        </Text>
                      </Text>
                    </View>
                    <Text style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: selectedMatchModal?.schedule_confirmation_status === 'CONFIRMED' ? '#059669' : '#d97706'
                    }}>
                      {selectedMatchModal?.schedule_confirmation_status === 'CONFIRMED'
                        ? '✓ Schedule Confirmed by Admin (Fixture is active in Official Scorer Portal)'
                        : '⚠️ Awaiting Admin confirmation to release this match to Scorer.'}
                    </Text>
                  </View>
                )}
              </View>
            </ScrollView>

            <View
              style={[
                styles.modalFooter,
                !isDesktop && {
                  justifyContent: 'center',
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  gap: 8
                }
              ]}
            >
              <TouchableOpacity
                style={[styles.modalCancelBtn, !isDesktop && { flexGrow: 1, alignItems: 'center', justifyContent: 'center' }]}
                onPress={() => setSelectedMatchModal(null)}
              >
                <Text style={[styles.modalCancelBtnText, { textAlign: 'center' }]}>Close Details</Text>
              </TouchableOpacity>
              {(selectedMatchModal?.status || '').toUpperCase() === 'SCHEDULED' && selectedMatchModal?.schedule_confirmation_status !== 'CONFIRMED' && (
                <TouchableOpacity
                  style={[
                    {
                      backgroundColor: (selectedMatchModal.team_a_allocation_status === 'SUBMITTED' && selectedMatchModal.team_b_allocation_status === 'SUBMITTED') ? '#16a34a' : '#94a3b8',
                      paddingVertical: 10,
                      paddingHorizontal: 16,
                      borderRadius: 8,
                      alignItems: 'center',
                      justifyContent: 'center'
                    },
                    !isDesktop && { flexGrow: 1, paddingHorizontal: 12 }
                  ]}
                  onPress={() => handleConfirmMatchSchedule(selectedMatchModal)}
                  disabled={isConfirmingScheduleId === selectedMatchModal?.id}
                >
                  <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 13, textAlign: 'center' }}>
                    {(selectedMatchModal.team_a_allocation_status === 'SUBMITTED' && selectedMatchModal.team_b_allocation_status === 'SUBMITTED')
                      ? '✓ Confirm Schedule & Release to Scorer'
                      : '⏳ Confirm (Pending Squads)'}
                  </Text>
                </TouchableOpacity>
              )}
              {((selectedMatchModal?.status || '').toUpperCase() === 'SCHEDULED' ||
                (selectedMatchModal?.status || '').toUpperCase() === 'POSTPONED' ||
                !!selectedMatchModal?.postponement?.is_postponed) && (
                <TouchableOpacity
                  style={[
                    styles.modalApproveBtn,
                    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
                    !isDesktop && { flexGrow: 1 }
                  ]}
                  onPress={() => {
                    const m = selectedMatchModal;
                    setSelectedMatchModal(null);
                    handleOpenScheduleModal(m);
                  }}
                >
                  <Ionicons name="create-outline" size={14} color="#ffffff" />
                  <Text style={[styles.modalApproveBtnText, { textAlign: 'center' }]}>Edit Schedule</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* Dual-Admin Security Approval & Revocation Modal (Commented out - not needed)
      <DualAdminSecurityModal
        visible={securityModalVisible}
        onClose={() => setSecurityModalVisible(false)}
        initialTab={securityModalTab}
        onSuccess={() => {
          showSuccess('Security Action Authorized', 'Dual-admin cryptographic verification was successful.');
        }}
      />
      */}

      {/* ─────────────────────────────────────────────────────────────
          13. RESPONSIVE FLOATING UNDO TOAST
          ───────────────────────────────────────────────────────────── */}
      {undoToast && undoToast.visible && (
        <View style={styles.floatingUndoToast}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 200 }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: '#334155', justifyContent: 'center', alignItems: 'center' }}>
              <Ionicons name="trash-outline" size={14} color="#ffffff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.floatingUndoText} numberOfLines={1}>
                {undoToast.type === 'TEAM' ? 'Team' : undoToast.type === 'SCORER' ? 'Scorer' : 'Umpire'} "{undoToast.name}" deleted.
              </Text>
              <Text style={{ fontSize: 10, color: '#94a3b8' }}>Tap undo to restore immediately</Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.floatingUndoBtn}
            onPress={handleUndoDelete}
            activeOpacity={0.8}
            accessibilityLabel="Undo Delete"
          >
            <Text style={styles.floatingUndoBtnText}>↩️ Undo</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.floatingUndoCloseBtn}
            onPress={() => setUndoToast(null)}
            accessibilityLabel="Dismiss Undo Toast"
          >
            <Text style={styles.floatingUndoCloseText}>✕</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// STYLES: Faithfully Matching the Previous UI
// ─────────────────────────────────────────────────────────────
const styles: any = StyleSheet.create({
  rootContainer: {
    flex: 1,
    width: '100%',
    height: Platform.OS === 'web' ? ('100vh' as any) : '100%',
    maxHeight: Platform.OS === 'web' ? ('100vh' as any) : '100%',
    overflow: 'hidden',
    backgroundColor: '#ffffff'
  },
  dashboardBodyRow: {
    flex: 1,
    flexDirection: 'row',
    width: '100%',
    minHeight: 0,
    height: Platform.OS === 'web' ? ('calc(100vh - 64px)' as any) : '100%',
    maxHeight: Platform.OS === 'web' ? ('calc(100vh - 64px)' as any) : '100%',
    overflow: 'hidden',
    backgroundColor: '#ffffff'
  },
  sidebarContainer: {
    width: 250,
    backgroundColor: '#ffffff',
    borderRightWidth: 1,
    borderRightColor: '#e2e8f0',
    height: '100%',
    maxHeight: '100%',
    minHeight: 0,
    flexShrink: 0,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column'
  },
  sidebarContainerCollapsed: {
    width: 74
  },
  sidebarInner: {
    flex: 1,
    width: '100%',
    height: '100%',
    maxHeight: '100%',
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden'
  },
  sidebarInnerCollapsed: {
    alignItems: 'center'
  },
  sidebarProfileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
    gap: 10
  },
  sidebarProfileCardCollapsed: {
    padding: 6,
    justifyContent: 'center',
    backgroundColor: 'transparent',
    borderWidth: 0,
    marginBottom: 12
  },
  sidebarAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#0a1432',
    borderWidth: 2,
    borderColor: '#d4af37',
    alignItems: 'center',
    justifyContent: 'center'
  },
  sidebarAvatarText: {
    color: '#d4af37',
    fontSize: 15,
    fontWeight: '900'
  },
  sidebarProfileInfo: {
    flex: 1
  },
  sidebarProfileName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0f172a'
  },
  sidebarProfileRole: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
    marginTop: 1
  },
  sidebarOfficialBadge: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    alignSelf: 'flex-start',
    marginTop: 3
  },
  sidebarOfficialBadgeText: {
    color: '#b45309',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5
  },
  sidebarNavScroll: {
    flex: 1,
    width: '100%',
    minHeight: 0,
    ...(Platform.OS === 'web'
      ? ({
        overflowY: 'auto',
        overflowX: 'hidden',
        scrollbarWidth: 'thin',
        scrollbarColor: '#cbd5e1 transparent',
        WebkitOverflowScrolling: 'touch',
        overscrollBehavior: 'contain'
      } as any)
      : {})
  },
  sidebarNavScrollContent: {
    paddingVertical: 14,
    paddingHorizontal: 12,
    paddingBottom: 24
  },
  sidebarNavScrollContentCollapsed: {
    paddingVertical: 10,
    paddingHorizontal: 6,
    paddingBottom: 36,
    alignItems: 'center'
  },
  sidebarNavHeader: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 8,
    paddingHorizontal: 6
  },
  sidebarNavItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 5,
    gap: 10
  },
  sidebarNavItemActive: {
    backgroundColor: '#d4af37',
    boxShadow: '0 4px 12px rgba(212, 175, 55, 0.35)',
    elevation: 2
  },
  sidebarNavItemOverviewActive: {
    backgroundColor: '#0f172a',
    borderWidth: 1.5,
    borderColor: '#d4af37',
    boxShadow: '0 4px 14px rgba(212, 175, 55, 0.35)',
    elevation: 3
  },
  sidebarNavItemUsersActive: {
    backgroundColor: '#1e3a8a',
    borderWidth: 1.5,
    borderColor: '#60a5fa',
    boxShadow: '0 4px 14px rgba(30, 58, 138, 0.4)',
    elevation: 3
  },
  sidebarNavItemTeamsActive: {
    backgroundColor: '#059669',
    borderWidth: 1.5,
    borderColor: '#34d399',
    boxShadow: '0 4px 14px rgba(16, 185, 129, 0.4)',
    elevation: 3
  },
  sidebarNavItemScorersActive: {
    backgroundColor: '#4f46e5',
    borderWidth: 1.5,
    borderColor: '#818cf8',
    boxShadow: '0 4px 14px rgba(79, 70, 229, 0.4)',
    elevation: 3
  },
  sidebarNavItemUmpiresActive: {
    backgroundColor: '#0284c7',
    borderWidth: 1.5,
    borderColor: '#38bdf8',
    boxShadow: '0 4px 14px rgba(2, 132, 199, 0.4)',
    elevation: 3
  },
  sidebarNavItemSchedulesActive: {
    backgroundColor: '#ea580c',
    borderWidth: 1.5,
    borderColor: '#fb923c',
    boxShadow: '0 4px 14px rgba(234, 88, 12, 0.4)',
    elevation: 3
  },
  sidebarNavItemContentActive: {
    backgroundColor: '#e11d48',
    borderWidth: 1.5,
    borderColor: '#fb7185',
    boxShadow: '0 4px 14px rgba(225, 29, 72, 0.4)',
    elevation: 3
  },
  sidebarNavItemTournamentsActive: {
    backgroundColor: '#b45309',
    borderWidth: 1.5,
    borderColor: '#f59e0b',
    boxShadow: '0 4px 14px rgba(212, 175, 55, 0.4)',
    elevation: 3
  },
  sidebarNavItemCollapsed: {
    paddingHorizontal: 8,
    justifyContent: 'center'
  },
  sidebarNavIcon: {
    fontSize: 16,
    color: '#475569'
  },
  sidebarNavIconActive: {
    color: '#ffffff'
  },
  sidebarNavLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    flex: 1
  },
  sidebarNavLabelActive: {
    color: '#ffffff',
    fontWeight: '800'
  },
  sidebarBadgeBlue: {
    backgroundColor: '#dbeafe',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  sidebarBadgeOrange: {
    backgroundColor: '#ffedd5',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  sidebarBadgePurple: {
    backgroundColor: '#f3e8ff',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  sidebarBadgeGold: {
    backgroundColor: '#fef3c7',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  sidebarBadgeGray: {
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  sidebarBadgeEmerald: {
    backgroundColor: '#d1fae5',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  sidebarBadgeCyan: {
    backgroundColor: '#cffafe',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  sidebarNavItemLawsActive: {
    backgroundColor: '#059669',
    borderWidth: 1.5,
    borderColor: '#34d399',
    boxShadow: '0 4px 14px rgba(5, 150, 105, 0.4)',
    elevation: 3
  },
  sidebarNavItemCalculationsActive: {
    backgroundColor: '#0891b2',
    borderWidth: 1.5,
    borderColor: '#22d3ee',
    boxShadow: '0 4px 14px rgba(8, 145, 178, 0.4)',
    elevation: 3
  },
  sidebarNavItemMasterSettingsActive: {
    backgroundColor: '#7c3aed',
    borderWidth: 1.5,
    borderColor: '#a78bfa',
    boxShadow: '0 4px 14px rgba(124, 58, 237, 0.4)',
    elevation: 3
  },
  sidebarNavItemSettingsActive: {
    backgroundColor: '#2563eb',
    borderWidth: 1.5,
    borderColor: '#60a5fa',
    boxShadow: '0 4px 14px rgba(37, 99, 235, 0.4)',
    elevation: 3
  },
  sidebarSettingsGroup: {
    marginBottom: 4
  },
  sidebarChevron: {
    fontSize: 9,
    color: '#94a3b8',
    marginLeft: 'auto',
    marginRight: 4
  },
  sidebarSubMenuContainer: {
    paddingLeft: 18,
    paddingRight: 6,
    paddingVertical: 5,
    marginLeft: 14,
    borderLeftWidth: 2,
    borderLeftColor: '#cbd5e1',
    marginBottom: 6,
    gap: 3
  },
  sidebarSubMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 6,
    gap: 8,
    backgroundColor: 'transparent'
  },
  sidebarSubMenuItemActive: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe'
  },
  sidebarSubMenuIcon: {
    fontSize: 12
  },
  sidebarSubMenuLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    flex: 1
  },
  sidebarSubMenuLabelActive: {
    color: '#1d4ed8',
    fontWeight: '800'
  },
  sidebarBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0f172a'
  },
  sidebarFooterBox: {
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: '#ffffff',
    flexShrink: 0
  },
  sidebarFooterBoxCollapsed: {
    paddingHorizontal: 6,
    alignItems: 'center'
  },
  sidebarLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 8,
    paddingVertical: 8,
    gap: 6
  },
  sidebarLogoutBtnCollapsed: {
    paddingHorizontal: 6
  },
  sidebarLogoutIcon: {
    color: '#ef4444',
    fontSize: 14,
    fontWeight: '800'
  },
  sidebarLogoutText: {
    color: '#ef4444',
    fontSize: 12.5,
    fontWeight: '700'
  },
  sidebarCollapseBtn: {
    alignItems: 'center',
    paddingVertical: 6
  },
  sidebarCollapseText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600'
  },
  mobileDrawerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    flexDirection: 'row'
  },
  mobileDrawerBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)'
  },
  mobileDrawerContent: {
    width: 270,
    backgroundColor: '#ffffff',
    height: '100%',
    maxHeight: '100%',
    minHeight: 0,
    zIndex: 1001,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column'
  },
  mobileDrawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexShrink: 0,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0'
  },
  mobileDrawerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f2452'
  },
  mobileDrawerCloseBtn: {
    padding: 6
  },
  mobileDrawerCloseText: {
    fontSize: 16,
    color: '#64748b',
    fontWeight: '700'
  },
  pageHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    flexWrap: 'wrap',
    gap: 12
  },
  pageHeaderTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0f172a',
    letterSpacing: -0.2
  },
  pageHeaderSubtitle: {
    fontSize: 12.5,
    color: '#64748b',
    marginTop: 2
  },
  btnRefreshData: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1
  },
  btnRefreshDataText: {
    color: '#0f2452',
    fontSize: 12.5,
    fontWeight: '700'
  },

  // 1. TOP FEDERATION HEADER
  webHeader: {
    width: '100%',
    backgroundColor: '#071026',
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(212, 175, 55, 0.4)',
    zIndex: 100,
    boxShadow: '0 4px 20px rgba(0,0,0,0.25)'
  },
  headerInner: {
    maxWidth: 1300,
    marginHorizontal: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 10,
    flexWrap: 'wrap',
    gap: 12
  },
  brandBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  brandLogo: {
    width: 44,
    height: 44
  },
  brandTextCol: {
    justifyContent: 'center'
  },
  brandTitleMain: {
    color: '#f59e0b',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.8
  },
  brandTitleSub: {
    color: '#d4af37',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5
  },
  brandGoverning: {
    color: '#94a3b8',
    fontSize: 9,
    marginTop: 2
  },
  navLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16
  },
  navLinkItem: {
    paddingHorizontal: 8,
    paddingVertical: 6
  },
  navLinkText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600'
  },
  headerRightBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  badgePillGoldOutline: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.5)',
    backgroundColor: 'rgba(212, 175, 55, 0.1)'
  },
  badgePillGoldOutlineText: {
    color: '#fde68a',
    fontSize: 11,
    fontWeight: '600'
  },
  badgePillActiveUser: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#d4af37'
  },
  badgePillActiveUserText: {
    color: '#0f172a',
    fontSize: 12,
    fontWeight: '800'
  },
  badgePillStatus: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#0a1633',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.5)'
  },
  badgePillStatusText: {
    color: '#60a5fa',
    fontSize: 11,
    fontWeight: '700'
  },
  gearButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#0a1633',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.4)',
    alignItems: 'center',
    justifyContent: 'center'
  },

  // 2. MAIN SCROLL CONTAINER
  mainScrollView: {
    flex: 1,
    backgroundColor: '#f8fafc'
  },
  scrollContentContainer: {
    paddingVertical: 24,
    paddingHorizontal: 16,
    paddingBottom: 150
  },
  contentConstrained: {
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center'
  },
  notificationBanner: {
    backgroundColor: '#dcfce7',
    borderLeftWidth: 4,
    borderLeftColor: '#16a34a',
    padding: 14,
    borderRadius: 8,
    marginBottom: 16
  },
  notificationText: {
    color: '#15803d',
    fontSize: 14,
    fontWeight: '700'
  },

  // 3. ADMIN TABS BAR
  adminTabsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 8,
    marginBottom: 20,
    boxShadow: '0 4px 16px rgba(0,0,0,0.05)',
    flexWrap: 'wrap',
    gap: 8
  },
  adminTabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  adminTabBtnActive: {
    backgroundColor: '#d4af37',
    borderColor: '#d4af37',
    boxShadow: '0 4px 14px rgba(212, 175, 55, 0.35)'
  },
  adminTabBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155'
  },
  adminTabBtnTextActive: {
    color: '#020612',
    fontWeight: '800'
  },
  tabBadgeRed: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    marginLeft: 6
  },
  tabBadgeRedText: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '800'
  },
  tabBadgeOrange: {
    backgroundColor: '#ffedd5',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    marginLeft: 6
  },
  tabBadgeOrangeText: {
    color: '#c2410c',
    fontSize: 11,
    fontWeight: '800'
  },
  tabBadgeGold: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    marginLeft: 6
  },
  tabBadgeGoldText: {
    color: '#b45309',
    fontSize: 11,
    fontWeight: '800'
  },
  tabBadgePurple: {
    backgroundColor: '#f3e8ff',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    marginLeft: 6
  },
  tabBadgePurpleText: {
    color: '#7e22ce',
    fontSize: 11,
    fontWeight: '800'
  },
  adminLogoutBtn: {
    marginLeft: 'auto',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.05)'
  },
  adminLogoutBtnText: {
    color: '#ef4444',
    fontSize: 12,
    fontWeight: '700'
  },

  // 4. TWO HIGHLIGHT DARK NAVY CARDS
  highlightCardsRow: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 20,
    flexWrap: 'wrap'
  },
  navyStatCard: {
    flex: 1,
    minWidth: 200,
    width: '100%',
    backgroundColor: '#0a1432',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(254, 215, 102, 0.45)',
    padding: 16,
    boxShadow: '0 6px 24px rgba(10, 20, 50, 0.15)',
    elevation: 3
  },
  statCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8
  },
  blueIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center'
  },
  statCardTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.2
  },
  statCardSubtitle: {
    color: 'rgba(180, 196, 230, 0.75)',
    fontSize: 12.5,
    lineHeight: 18,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(254, 215, 102, 0.15)',
    paddingBottom: 14,
    marginBottom: 16
  },
  pillRowsContainer: {
    gap: 10
  },
  statRowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1
  },
  rowPillGreen: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.5)',
    borderLeftWidth: 4,
    borderLeftColor: '#10b981'
  },
  rowPillAmber: {
    backgroundColor: 'rgba(234, 179, 8, 0.12)',
    borderColor: 'rgba(234, 179, 8, 0.5)',
    borderLeftWidth: 4,
    borderLeftColor: '#eab308'
  },
  rowPillRed: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderColor: 'rgba(239, 68, 68, 0.5)',
    borderLeftWidth: 4,
    borderLeftColor: '#ef4444'
  },
  rowPillIndigo: {
    backgroundColor: 'rgba(99, 102, 241, 0.12)',
    borderColor: 'rgba(99, 102, 241, 0.5)',
    borderLeftWidth: 4,
    borderLeftColor: '#818cf8'
  },
  pillLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  glowingDot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  pillLabel: {
    fontSize: 13.5,
    fontWeight: '600'
  },
  pillCount: {
    fontSize: 22,
    fontWeight: '900'
  },

  // Donut Chart Styling
  donutCardAlign: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  donutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16
  },
  donutWrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 10
  },
  donutOuterRing: {
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 0 30px rgba(59,130,246,0.3)',
    elevation: 4
  },
  donutHole: {
    position: 'absolute',
    width: 118,
    height: 118,
    borderRadius: 59,
    backgroundColor: '#071026',
    borderWidth: 2,
    borderColor: 'rgba(59, 130, 246, 0.3)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  donutNumber: {
    color: '#ffffff',
    fontSize: 34,
    fontWeight: '900',
    lineHeight: 36
  },
  donutUnitLabel: {
    color: 'rgba(147, 197, 253, 0.9)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: 2
  },
  distributionBarWrapper: {
    width: '100%',
    marginVertical: 14,
    paddingHorizontal: 8
  },
  distributionBarTrack: {
    height: 12,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    flexDirection: 'row',
    overflow: 'hidden'
  },
  distributionBarSegment: {
    height: '100%'
  },
  distributionPctRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    flexWrap: 'wrap',
    gap: 8
  },
  distributionPctText: {
    fontSize: 11.5,
    fontWeight: '700'
  },
  donutLegendRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 10,
    flexWrap: 'wrap',
    justifyContent: 'center'
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5
  },
  legendText: {
    fontSize: 12,
    fontWeight: '600'
  },

  // 5. TOOLBAR (SEARCH + FILTER PILLS)
  toolbarCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    boxShadow: '0 2px 10px rgba(0,0,0,0.04)'
  },
  searchBox: {
    flex: 1,
    minWidth: 200,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 12
  },
  searchIcon: {
    fontSize: 14,
    marginRight: 8
  },
  searchInput: {
    flex: 1,
    height: 38,
    fontSize: 13,
    color: '#0f172a'
  },
  filterPillsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    maxWidth: '100%',
    flexShrink: 1
  },
  filterStatusLabel: {
    fontSize: 12.5,
    color: '#64748b',
    fontWeight: '600'
  },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  filterPillActive: {
    backgroundColor: '#d4af37',
    borderColor: '#d4af37',
    boxShadow: '0 2px 8px rgba(212, 175, 55, 0.35)'
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155'
  },
  filterPillTextActive: {
    color: '#020612',
    fontWeight: '800'
  },

  // 6. CARDS LIST
  itemsListContainer: {
    gap: 14
  },
  whiteItemCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 18,
    boxShadow: '0 3px 12px rgba(0,0,0,0.04)'
  },
  cardApprovedBorder: {
    borderLeftWidth: 5,
    borderLeftColor: '#10b981'
  },
  cardPendingBorder: {
    borderLeftWidth: 5,
    borderLeftColor: '#f59e0b'
  },
  cardRejectedBorder: {
    borderLeftWidth: 5,
    borderLeftColor: '#ef4444'
  },
  itemCardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 14
  },
  itemTitleGroup: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1
  },
  itemTitleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap'
  },
  itemNameText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a'
  },
  badgeConfirmed: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)'
  },
  badgeConfirmedText: {
    color: '#15803d',
    fontSize: 11,
    fontWeight: '800'
  },
  badgePending: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)'
  },
  badgePendingText: {
    color: '#b45309',
    fontSize: 11,
    fontWeight: '800'
  },
  badgeRejected: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)'
  },
  badgeRejectedText: {
    color: '#b91c1c',
    fontSize: 11,
    fontWeight: '800'
  },
  itemIdGradeText: {
    fontSize: 12.5,
    color: '#b45309',
    fontWeight: '600',
    marginTop: 4
  },
  itemActionsRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center'
  },
  btnOutlineGold: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#d97706',
    backgroundColor: '#fffbeb'
  },
  btnOutlineGoldText: {
    color: '#b45309',
    fontSize: 12,
    fontWeight: '700'
  },
  btnSuccessSm: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#16a34a'
  },
  btnSuccessSmText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700'
  },
  btnOutlineDanger: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#ef4444',
    backgroundColor: '#fef2f2'
  },
  btnOutlineDangerText: {
    color: '#dc2626',
    fontSize: 12,
    fontWeight: '700'
  },
  btnActionDelete: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#fca5a5',
    backgroundColor: '#fff1f2',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  btnActionDeleteText: {
    color: '#b91c1c',
    fontSize: 12,
    fontWeight: '700'
  },
  deleteModalDialog: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    width: '92%',
    maxWidth: 500,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10
  },
  deleteModalHeading: {
    fontSize: 18,
    fontWeight: '800',
    color: '#991b1b'
  },
  deleteModalDetailsBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 12,
    marginVertical: 12
  },
  deleteModalWarningBox: {
    backgroundColor: '#fef2f2',
    borderLeftWidth: 4,
    borderLeftColor: '#ef4444',
    padding: 10,
    borderRadius: 4,
    marginBottom: 16
  },
  floatingUndoToast: {
    position: 'fixed' as any,
    bottom: 24,
    right: 24,
    zIndex: 9999,
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#d4af37',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    maxWidth: 460,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 12
  },
  floatingUndoText: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '700'
  },
  floatingUndoBtn: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 6,
    boxShadow: '0 2px 8px rgba(245, 158, 11, 0.4)'
  },
  floatingUndoBtnText: {
    color: '#000000',
    fontSize: 12,
    fontWeight: '800'
  },
  floatingUndoCloseBtn: {
    padding: 6
  },
  floatingUndoCloseText: {
    color: '#94a3b8',
    fontSize: 14,
    fontWeight: '800'
  },
  itemMetaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 10,
    width: '100%'
  },
  metaCell: {
    flex: 1,
    minWidth: 120,
    maxWidth: '100%'
  },
  metaLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5
  },
  metaVal: {
    fontSize: 13,
    color: '#1e293b',
    fontWeight: '700',
    marginTop: 2
  },
  rejectionNoticeBox: {
    marginTop: 12,
    padding: 10,
    backgroundColor: '#fef2f2',
    borderLeftWidth: 3,
    borderLeftColor: '#ef4444',
    borderRadius: 4
  },
  rejectionNoticeLabel: {
    fontSize: 11,
    color: '#991b1b',
    fontWeight: '800'
  },
  rejectionNoticeText: {
    fontSize: 12,
    color: '#b91c1c',
    marginTop: 2
  },

  // 7. OVERVIEW TAB STYLES
  overviewIntro: {
    marginBottom: 16
  },
  overviewTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0f172a'
  },
  overviewSubtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 4
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginBottom: 24
  },
  summaryCard: {
    flex: 1,
    minWidth: 260,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 18,
    boxShadow: '0 2px 10px rgba(0,0,0,0.04)'
  },
  summaryCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10
  },
  summaryIconBox: {
    width: 38,
    height: 38,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  summaryCountText: {
    fontSize: 28,
    fontWeight: '900'
  },
  summaryCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a'
  },
  summaryCardDesc: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 3
  },
  quickActionBanner: {
    backgroundColor: '#0a1432',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(254, 215, 102, 0.45)',
    padding: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 16
  },
  quickActionTextCol: {
    flex: 1,
    minWidth: 260
  },
  quickActionTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800'
  },
  quickActionDesc: {
    color: 'rgba(180, 196, 230, 0.8)',
    fontSize: 12.5,
    marginTop: 4
  },
  quickActionBtnRow: {
    flexDirection: 'row',
    gap: 10
  },
  btnGoldSm: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8
  },
  btnGoldSmText: {
    color: '#0f172a',
    fontSize: 12.5,
    fontWeight: '800'
  },

  // 8. NEWS & CONTENT TAB STYLES
  contentTopCard: {
    backgroundColor: '#0a1432',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(254, 215, 102, 0.45)',
    padding: 20,
    marginBottom: 18
  },
  contentTopLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14
  },
  goldIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#f59e0b',
    alignItems: 'center',
    justifyContent: 'center'
  },
  contentTopTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '800'
  },
  contentTopSub: {
    color: 'rgba(180, 196, 230, 0.75)',
    fontSize: 12,
    marginTop: 2
  },
  newsFormCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(212, 175, 55, 0.35)',
    padding: 20,
    marginBottom: 20
  },
  newsFormHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingBottom: 10,
    marginBottom: 14
  },
  newsFormTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    flexShrink: 1
  },
  tagDirectDispatch: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4
  },
  tagDirectDispatchText: {
    color: '#b45309',
    fontSize: 10,
    fontWeight: '800'
  },
  formRow: {
    flexDirection: 'row',
    gap: 14,
    flexWrap: 'wrap',
    marginBottom: 14
  },
  formGroup: {
    flex: 1,
    minWidth: 200
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 5
  },
  formInput: {
    height: 40,
    backgroundColor: '#f8fafc',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 10,
    fontSize: 13,
    color: '#0f172a'
  },
  btnPublishNews: {
    backgroundColor: '#0f172a',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignSelf: 'flex-start'
  },
  btnPublishNewsText: {
    color: '#f59e0b',
    fontSize: 13,
    fontWeight: '800'
  },
  newsListContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 18
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 14
  },
  newsItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingVertical: 12,
    gap: 12
  },
  newsItemTextCol: {
    flex: 1
  },
  newsItemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a'
  },
  newsItemMeta: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2
  },
  btnDeleteNews: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#ef4444',
    backgroundColor: '#fef2f2'
  },
  btnDeleteNewsText: {
    color: '#dc2626',
    fontSize: 11,
    fontWeight: '700'
  },

  // EMPTY BOX
  emptyBox: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center'
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a'
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 4
  },

  // 9. MODALS
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8
  },
  modalDialogLarge: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    width: '100%',
    minWidth: 0,
    maxWidth: 820,
    maxHeight: '90%',
    alignSelf: 'center',
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
    overflow: 'hidden'
  },
  modalDialogMedium: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    width: '100%',
    maxWidth: 550,
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
    overflow: 'hidden'
  },
  modalDialogSmall: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    width: '100%',
    maxWidth: 460,
    padding: 22,
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)'
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 22,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#f8fafc'
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a'
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center'
  },
  modalCloseBtnText: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '700'
  },
  modalBodyScroll: {
    maxHeight: 460,
    padding: 16
  },
  squadTableContainer: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden'
  },
  squadTableHeader: {
    flexDirection: 'row',
    backgroundColor: '#0f172a',
    paddingVertical: 10,
    paddingHorizontal: 12
  },
  thCell: {
    color: '#f59e0b',
    fontSize: 12,
    fontWeight: '800'
  },
  squadTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  rowAlt: {
    backgroundColor: '#f8fafc'
  },
  tdCell: {
    fontSize: 12.5,
    color: '#334155'
  },
  // Google Maps Picker & Dynamic Umpire Styles
  mapsPickerTriggerBtn: {
    backgroundColor: '#0284c7',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  mapsPickerTriggerBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700'
  },
  mapsPreviewTriggerBtn: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#86efac',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  mapsPreviewTriggerBtnText: {
    color: '#15803d',
    fontSize: 12,
    fontWeight: '700'
  },
  dropdownToggleSmall: {
    paddingVertical: 5,
    paddingHorizontal: 8,
    backgroundColor: '#f1f5f9',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignSelf: 'flex-start'
  },
  dropdownToggleSmallText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569'
  },
  mapsPickerModalDialog: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    width: '90%',
    maxWidth: 620,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 10
  },
  mapsModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#f8fafc'
  },
  mapsModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a'
  },
  mapsModalSubtitle: {
    fontSize: 12,
    color: '#64748b'
  },
  mapsModalBody: {
    padding: 18
  },
  mapsSearchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    backgroundColor: '#ffffff',
    height: 42
  },
  mapsSearchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#0f172a',
    paddingVertical: 6
  },
  btnOpenMapsExternal: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8
  },
  btnOpenMapsExternalText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700'
  },
  btnGpsLocation: {
    backgroundColor: '#059669',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8
  },
  btnGpsLocationText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700'
  },
  mapsPreviewCard: {
    marginTop: 14,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 10,
    padding: 12
  },
  mapsPreviewTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#166534',
    flex: 1
  },
  mapsPreviewSubtitle: {
    fontSize: 11.5,
    color: '#15803d',
    marginTop: 2
  },
  mapsPreviewHelp: {
    fontSize: 11,
    color: '#4b5563',
    marginTop: 6,
    lineHeight: 16
  },
  mapsModalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#f8fafc'
  },
  modalFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#f8fafc'
  },
  modalCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  modalCancelBtnText: {
    color: '#475569',
    fontSize: 12.5,
    fontWeight: '700'
  },
  modalApproveBtn: {
    backgroundColor: '#16a34a',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6
  },
  modalApproveBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800'
  },
  detailsModalBody: {
    padding: 22,
    gap: 12
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 8
  },
  detailKey: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600'
  },
  detailVal: {
    fontSize: 13,
    color: '#0f172a',
    fontWeight: '600'
  },
  detailValBold: {
    fontSize: 13,
    color: '#0f172a',
    fontWeight: '800'
  },
  rejectModalHeading: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 6
  },
  rejectModalSubtitle: {
    fontSize: 13,
    color: '#64748b',
    marginBottom: 14,
    lineHeight: 18
  },
  rejectInput: {
    height: 80,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    padding: 10,
    fontSize: 13,
    color: '#0f172a',
    textAlignVertical: 'top',
    marginBottom: 16
  },
  rejectModalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10
  },
  btnDangerConfirm: {
    backgroundColor: '#ef4444',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6
  },
  btnDangerConfirmText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800'
  },
  adminMinimalTopBar: {
    backgroundColor: '#0a1936',
    borderBottomWidth: 1.5,
    borderBottomColor: '#d4af37',
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 100,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4
  },
  adminMinimalBrandCol: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    marginRight: 8
  },
  adminMinimalLogo: {
    width: 38,
    height: 38,
    borderRadius: 6
  },
  adminMinimalTitle: {
    color: '#d4af37',
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: 0.5
  },
  adminMinimalSub: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1
  },
  adminMinimalActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  adminUserBadgePill: {
    backgroundColor: 'rgba(212, 175, 55, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.5)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16
  },
  adminUserBadgePillText: {
    color: '#fbbf24',
    fontSize: 11.5,
    fontWeight: '600'
  },
  saBellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(251, 191, 36, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative'
  },
  saBellBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#ef4444',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#0f172a'
  },
  saBellBadgeText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '800'
  },
  saNotifOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  saNotifModal: {
    width: '100%',
    maxWidth: 540,
    maxHeight: '85%',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  saNotifHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#0f172a',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    gap: 10
  },
  saNotifHeaderIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(251, 191, 36, 0.15)',
    justifyContent: 'center',
    alignItems: 'center'
  },
  saNotifTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800'
  },
  saNotifSub: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 1
  },
  saNotifActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fbbf24',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6
  },
  saNotifActionBtnText: {
    color: '#0f172a',
    fontSize: 11,
    fontWeight: '700'
  },
  saNotifRefreshBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center'
  },
  saNotifCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center'
  },
  saNotifList: {
    maxHeight: 500,
    backgroundColor: '#f8fafc'
  },
  saNotifCard: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8
  },
  saNotifCardUnread: {
    borderColor: '#f59e0b',
    backgroundColor: '#fffbeb'
  },
  saNotifCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  saNotifUnreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#d97706'
  },
  saNotifBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5
  },
  saNotifBadgeText: {
    fontSize: 10,
    fontWeight: '800'
  },
  saNotifCardTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0f172a',
    flex: 1
  },
  saNotifCardMsg: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 18
  },
  saNotifPersonBox: {
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    padding: 9,
    gap: 4
  },
  saNotifPersonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  saNotifPersonLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569'
  },
  saNotifPersonValue: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#0f172a',
    flex: 1
  },
  saNotifCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  saNotifTime: {
    fontSize: 11,
    color: '#64748b'
  },
  saNotifTapHint: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#b45309'
  },
  adminExitBtnPill: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 6,
    shadowColor: '#dc2626',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2
  },
  adminExitBtnPillText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800'
  },

  // 9. MATCH SCHEDULES MANAGEMENT STYLES
  tabBadgeBlue: {
    backgroundColor: '#dbeafe',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    marginLeft: 6
  },
  tabBadgeBlueText: {
    color: '#2563eb',
    fontSize: 11,
    fontWeight: '800'
  },
  statPillLabel: {
    fontSize: 13.5,
    fontWeight: '600'
  },
  statPillCount: {
    fontSize: 22,
    fontWeight: '900'
  },
  rowPillBlue: {
    backgroundColor: 'rgba(59, 130, 246, 0.12)',
    borderColor: 'rgba(59, 130, 246, 0.5)',
    borderLeftWidth: 4,
    borderLeftColor: '#3b82f6'
  },
  rowPillGray: {
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    borderColor: 'rgba(148, 163, 184, 0.5)',
    borderLeftWidth: 4,
    borderLeftColor: '#94a3b8'
  },
  rowPillNavy: {
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    borderColor: 'rgba(212, 175, 55, 0.4)',
    borderLeftWidth: 4,
    borderLeftColor: '#d4af37'
  },
  btnPrimarySchedule: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  btnPrimaryScheduleText: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '800'
  },
  scheduleInfoBox: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 8,
    padding: 12,
    marginBottom: 14
  },
  scheduleInfoText: {
    color: '#1e40af',
    fontSize: 12.5,
    lineHeight: 18
  },
  filterToolbarCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    marginBottom: 16,
    position: 'relative',
    zIndex: 50,
    elevation: 4,
    width: '100%'
  },
  filterControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%'
  },
  filterRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  searchBoxWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 12,
    height: 40
  },
  filterPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap'
  },
  refreshBtnSm: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: '#f8fafc'
  },
  refreshBtnSmText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700'
  },
  loadingContainerBox: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center'
  },
  loadingText: {
    marginTop: 12,
    color: '#64748b',
    fontSize: 13.5,
    fontWeight: '600'
  },
  emptyContainerBox: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center'
  },
  itemCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden'
  },
  itemCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    flex: 1,
    minWidth: 0
  },
  itemCrest: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#0a1432',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.4)'
  },
  itemCrestText: {
    color: '#f59e0b',
    fontSize: 18,
    fontWeight: '900'
  },
  itemTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2
  },
  itemName: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0f172a',
    flexShrink: 1
  },
  matchIdBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  matchIdBadgeText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '700'
  },
  itemSub: {
    fontSize: 12.5,
    color: '#64748b',
    fontWeight: '500'
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1
  },
  badgeScheduled: {
    backgroundColor: '#eff6ff',
    borderColor: '#93c5fd'
  },
  badgeScheduledText: {
    color: '#2563eb',
    fontSize: 11.5,
    fontWeight: '800'
  },
  badgeLive: {
    backgroundColor: '#fef2f2',
    borderColor: '#fca5a5'
  },
  badgeLiveText: {
    color: '#dc2626',
    fontSize: 11.5,
    fontWeight: '800'
  },
  badgeCompleted: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0'
  },
  badgeCompletedText: {
    color: '#059669',
    fontSize: 11.5,
    fontWeight: '800'
  },
  badgeCancelled: {
    backgroundColor: '#f8fafc',
    borderColor: '#cbd5e1'
  },
  badgeCancelledText: {
    color: '#64748b',
    fontSize: 11.5,
    fontWeight: '800'
  },
  resultNoticeBox: {
    marginTop: 10,
    padding: 8,
    backgroundColor: '#f0fdf4',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#bbf7d0'
  },
  resultNoticeText: {
    color: '#166534',
    fontSize: 12,
    fontWeight: '600'
  },
  scheduleActionsRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    flexWrap: 'wrap'
  },
  btnOutlineEdit: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#3b82f6',
    backgroundColor: '#eff6ff'
  },
  btnOutlineEditText: {
    color: '#2563eb',
    fontSize: 12,
    fontWeight: '700'
  },
  btnOutlineDelete: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc'
  },
  btnOutlineDeleteText: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '700'
  },
  formErrorBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 8,
    padding: 12,
    marginBottom: 14
  },
  formErrorText: {
    color: '#b91c1c',
    fontSize: 12.5,
    fontWeight: '600'
  },
  modalFormSection: {
    marginBottom: 16
  },
  formSectionHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 8
  },
  pillsRowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  selectPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc'
  },
  selectPillActive: {
    backgroundColor: '#0a1432',
    borderColor: '#d4af37'
  },
  selectPillText: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '600'
  },
  selectPillTextActive: {
    color: '#f59e0b',
    fontWeight: '800'
  },
  twoColFormGrid: {
    width: '100%',
    flexDirection: 'row',
    gap: 14,
    flexWrap: 'wrap',
    marginBottom: 14
  },
  pillsColWrap: {
    gap: 6,
    maxHeight: 160
  },
  selectPillBlock: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc'
  },
  selectPillBlockActive: {
    backgroundColor: '#0a1432',
    borderColor: '#d4af37'
  },
  selectPillBlockText: {
    fontSize: 12.5,
    color: '#334155',
    fontWeight: '600'
  },
  selectPillBlockTextActive: {
    color: '#f59e0b',
    fontWeight: '800'
  },
  formRowInputs: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
    marginBottom: 12
  },
  formInputCol: {
    flex: 1,
    minWidth: 140
  },
  formTextInput: {
    height: 42,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 12,
    fontSize: 13,
    color: '#0f172a'
  },
  formatSelectRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14
  },
  formatBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center'
  },
  formatBtnActive: {
    backgroundColor: '#0a1432',
    borderColor: '#d4af37'
  },
  formatBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569'
  },
  formatBtnTextActive: {
    color: '#f59e0b',
    fontWeight: '800'
  },
  detailsGridBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    gap: 10
  },
  detailsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 6
  },
  detailsKey: {
    fontSize: 12.5,
    color: '#64748b',
    fontWeight: '600'
  },
  detailsVal: {
    fontSize: 13,
    color: '#0f172a',
    fontWeight: '700',
    flexShrink: 1,
    maxWidth: '100%'
  },

  // Hamburger Button & Icon Styles
  hamburgerBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: 'rgba(212, 175, 55, 0.15)',
    borderWidth: 1.5,
    borderColor: 'rgba(212, 175, 55, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    cursor: 'pointer'
  },
  hamburgerIcon: {
    fontSize: 22,
    color: '#fbbf24',
    fontWeight: '900',
    lineHeight: 24,
    textAlign: 'center'
  },

  // Distinct Match Schedules Highlight & Operations Cards
  schedulesStatCard: {
    flex: 1,
    minWidth: 200,
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#f59e0b',
    padding: 16,
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 3
  },
  schedulesOpsCard: {
    flex: 1,
    minWidth: 200,
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#f59e0b',
    padding: 16,
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 3
  },
  schedulesIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#fde68a',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2
  },
  schedulesGoldIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#fde68a',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2
  },
  schedulesStatCardTitle: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '800'
  },
  schedulesStatCardTag: {
    color: '#d97706',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8
  },
  schedulesOpsTag: {
    color: '#d97706',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8
  },
  schedulesStatCardSubtitle: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 6,
    lineHeight: 18
  },

  // Schedules Metric Pill Rows
  schedulesPillLive: {
    backgroundColor: '#fef2f2',
    borderLeftWidth: 4,
    borderLeftColor: '#ef4444',
    borderWidth: 1,
    borderColor: '#fca5a5'
  },
  schedulesPillScheduled: {
    backgroundColor: '#f0f9ff',
    borderLeftWidth: 4,
    borderLeftColor: '#0284c7',
    borderWidth: 1,
    borderColor: '#bae6fd'
  },
  schedulesPillCompleted: {
    backgroundColor: '#ecfdf5',
    borderLeftWidth: 4,
    borderLeftColor: '#059669',
    borderWidth: 1,
    borderColor: '#a7f3d0'
  },
  schedulesPillTotal: {
    backgroundColor: '#fffbeb',
    borderLeftWidth: 4,
    borderLeftColor: '#d97706',
    borderWidth: 1,
    borderColor: '#fde68a'
  },
  livePulseTag: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 8
  },
  livePulseTagText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5
  },

  // Fixture Operations Action & Info
  btnScheduleGradient: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#d97706',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3
  },
  btnScheduleGradientText: {
    color: '#78350f',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.3
  },
  scheduleInfoBoxModern: {
    backgroundColor: '#fffbeb',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fde68a',
    padding: 12,
    gap: 8
  },
  scheduleInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  scheduleInfoLabel: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '600'
  },
  scheduleInfoVal: {
    color: '#b45309',
    fontSize: 13,
    fontWeight: '800'
  },

  // Filter Pills with Status-Differentiated Colors
  filterPillActiveScheduled: {
    backgroundColor: '#2563eb',
    borderColor: '#1d4ed8'
  },
  filterPillActiveLive: {
    backgroundColor: '#dc2626',
    borderColor: '#b91c1c'
  },
  filterPillActiveCompleted: {
    backgroundColor: '#059669',
    borderColor: '#047857'
  },
  filterPillActiveCancelled: {
    backgroundColor: '#475569',
    borderColor: '#334155'
  },

  // Differentiated Match Cards
  matchCardLive: {
    borderLeftWidth: 6,
    borderLeftColor: '#ef4444',
    borderColor: '#fca5a5',
    backgroundColor: '#fffafb',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 4
  },
  matchCardScheduled: {
    borderLeftWidth: 6,
    borderLeftColor: '#2563eb',
    borderColor: '#bfdbfe',
    backgroundColor: '#ffffff'
  },
  matchCardCompleted: {
    borderLeftWidth: 6,
    borderLeftColor: '#10b981',
    borderColor: '#bbf7d0',
    backgroundColor: '#ffffff'
  },
  matchCardCancelled: {
    borderLeftWidth: 6,
    borderLeftColor: '#94a3b8',
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    opacity: 0.85
  },

  // Schedule Modal Advanced Window Controls & Layout
  modalDialogMaximized: {
    maxWidth: '96%',
    width: '96%',
    maxHeight: '96%',
    height: '96%'
  },
  scheduleModalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1
  },
  scheduleModalHeaderIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#0a1936',
    borderWidth: 1.5,
    borderColor: '#d4af37',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0a1936',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 3
  },
  scheduleModalBadgePill: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  scheduleModalBadgePillText: {
    color: '#b45309',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6
  },
  modalHeaderControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 12
  },
  modalWindowBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    cursor: 'pointer'
  },
  modalMinimizeBtn: {
    backgroundColor: '#fef3c7',
    borderColor: '#fde68a'
  },
  modalMinimizeText: {
    color: '#b45309',
    fontSize: 16,
    fontWeight: '900',
    lineHeight: 16
  },
  modalMaximizeBtn: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe'
  },
  modalMaximizeText: {
    color: '#2563eb',
    fontSize: 13,
    fontWeight: '900'
  },
  modalCloseRedBtn: {
    backgroundColor: '#ef4444',
    borderColor: '#dc2626',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 3
  },
  modalCloseRedText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900'
  },

  // Minimized Dock Bar
  minimizedDockBar: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    backgroundColor: '#0a1936',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#d4af37',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    zIndex: 9999,
    boxShadow: '0 8px 30px rgba(0,0,0,0.45)',
    elevation: 8,
    maxWidth: 480
  },
  minimizedDockLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1
  },
  minimizedDockIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#1e3a8a',
    alignItems: 'center',
    justifyContent: 'center'
  },
  minimizedDockTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800'
  },
  minimizedDockSub: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 1
  },
  minimizedDockActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  minimizedRestoreBtn: {
    backgroundColor: '#d4af37',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6
  },
  minimizedRestoreBtnText: {
    color: '#0f172a',
    fontSize: 11.5,
    fontWeight: '800'
  },
  minimizedCloseBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1,
    borderColor: '#ef4444',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6
  },
  minimizedCloseBtnText: {
    color: '#f87171',
    fontSize: 11.5,
    fontWeight: '800'
  },

  // Section Headers & Meta
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
    flexWrap: 'wrap',
    gap: 8
  },
  sectionRequiredTag: {
    fontSize: 10,
    fontWeight: '800',
    color: '#d97706',
    letterSpacing: 0.6
  },
  sectionSubDesc: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 10
  },

  // Tournament Typed Format
  tournamentInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    paddingHorizontal: 12,
    height: 44,
    boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
  },
  inputPrefixIcon: {
    fontSize: 16,
    marginRight: 8
  },
  tournamentTextInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#0f172a',
    fontWeight: '600'
  },
  quickPresetHeading: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 6
  },
  selectPillModern: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff'
  },
  selectPillModernActive: {
    backgroundColor: '#0a1936',
    borderColor: '#d4af37'
  },
  selectPillModernText: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '600'
  },
  selectPillModernTextActive: {
    color: '#fbbf24',
    fontWeight: '800'
  },
  tournamentAssignedBadge: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 10
  },
  tournamentAssignedBadgeText: {
    fontSize: 12,
    color: '#92400e',
    fontWeight: '600'
  },

  // Dynamic Dropdown Tables
  dropdownContainer: {
    position: 'relative',
    zIndex: 10
  },
  dropdownSelectBox: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
  },
  dropdownSelectBoxActive: {
    borderColor: '#d4af37',
    boxShadow: '0 0 0 3px rgba(212, 175, 55, 0.2)'
  },
  dropdownSelectedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1
  },
  teamCrestMini: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  dropdownSelectedTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a'
  },
  dropdownSelectedSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1
  },
  dropdownArrow: {
    fontSize: 12,
    color: '#64748b',
    marginLeft: 8
  },
  dropdownTablePanel: {
    marginTop: 6,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#d4af37',
    padding: 10,
    boxShadow: '0 10px 30px rgba(0,0,0,0.12)',
    maxHeight: 240
  },
  dropdownSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 10,
    height: 36,
    marginBottom: 8
  },
  dropdownSearchInput: {
    flex: 1,
    fontSize: 12.5,
    color: '#0f172a'
  },
  dropdownTableScroll: {
    maxHeight: 180
  },
  dropdownTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  dropdownTableRowActive: {
    backgroundColor: '#fef3c7'
  },
  dropdownTableRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1
  },
  dropdownRowTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0f172a'
  },
  dropdownRowTitleActive: {
    color: '#b45309',
    fontWeight: '800'
  },
  dropdownRowMeta: {
    fontSize: 10.5,
    color: '#64748b',
    marginTop: 1
  },
  dropdownRowCheck: {
    color: '#16a34a',
    fontSize: 14,
    fontWeight: '900'
  },

  // Weather & Rain Timing Quick Presets
  weatherQuickRow: {
    marginTop: 10,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 10
  },
  weatherQuickLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6
  },
  btnDelayChip: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  btnDelayChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1e3a8a'
  },

  // Dynamic Weather Reschedule Boxes
  dynamicRescheduleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6
  },
  dynamicRescheduleBox: {
    flex: 1,
    minWidth: 140,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#fca5a5',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 2px 8px rgba(220, 38, 38, 0.08)'
  },
  dynamicRescheduleBoxTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#dc2626',
    textAlign: 'center'
  },
  dynamicRescheduleBoxSub: {
    fontSize: 10.5,
    color: '#991b1b',
    marginTop: 2,
    textAlign: 'center'
  },

  // Automated Dispatch Notice
  automatedDispatchNoticeBox: {
    marginTop: 12,
    backgroundColor: '#eff6ff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    padding: 12
  },
  automatedDispatchTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1e40af'
  },
  automatedDispatchDesc: {
    fontSize: 11.5,
    color: '#1e3a8a',
    lineHeight: 16
  },
  dispatchRecipientRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8
  },
  recipientPill: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#93c5fd',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  recipientPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#1d4ed8'
  },

  // Dynamic Overs Pills (50, 25, 20, 15, 10, 5)
  oversSelectPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff'
  },
  oversSelectPillActive: {
    backgroundColor: '#0a1936',
    borderColor: '#d4af37'
  },
  oversSelectPillText: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '700'
  },
  oversSelectPillTextActive: {
    color: '#fbbf24',
    fontWeight: '800'
  },

  // Officials Cards
  umpiresCardRow: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
    marginTop: 10
  },
  umpireCard: {
    flex: 1,
    minWidth: 240,
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12
  },
  umpireRoleTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0f172a'
  },
  umpireNameText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#2563eb',
    marginTop: 3
  },
  umpireMetaText: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2
  },

  // Dynamic Responsive Submit Button
  modalDynamicSubmitBtn: {
    backgroundColor: '#16a34a',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 14px rgba(22, 163, 74, 0.35)',
    elevation: 3
  },
  modalDynamicSubmitBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.3
  },

  // Venue Google Maps Link
  venueMapLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderWidth: 1.5,
    borderColor: '#10b981',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
    gap: 10,
    boxShadow: '0 2px 10px rgba(16, 185, 129, 0.12)'
  },
  venueMapIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#d1fae5',
    alignItems: 'center',
    justifyContent: 'center'
  },
  venueMapLinkTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#065f46'
  },
  venueMapLinkSub: {
    fontSize: 11,
    color: '#047857',
    marginTop: 1
  },
  venueMapOpenTag: {
    backgroundColor: '#059669',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  venueMapOpenTagText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5
  },

  // Overs Typed Input
  oversTypedInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 44
  },
  oversNumericInput: {
    flex: 1,
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '700'
  },
  oversUnitSuffix: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
    marginLeft: 6
  },
  oversTypedConfirmationBadge: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 10
  },
  oversTypedConfirmationText: {
    fontSize: 12,
    color: '#15803d',
    fontWeight: '600'
  },

  // Team Home Notice Checkbox
  teamHomeNoticeCheckboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
    gap: 12
  },
  customCheckboxBox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#d97706',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2
  },
  customCheckboxBoxChecked: {
    backgroundColor: '#d97706',
    borderColor: '#b45309'
  },
  customCheckboxCheck: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    lineHeight: 14
  },
  checkboxTitleText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#92400e'
  },
  checkboxSubText: {
    fontSize: 11.5,
    color: '#b45309',
    marginTop: 2,
    lineHeight: 16
  },

  // ─────────────────────────────────────────────────────────────
  // MODERN 3-STEP MATCH SCHEDULING INTERFACE STYLES (Requirements 1, 2, 4)
  // ─────────────────────────────────────────────────────────────
  scheduleModalDialog: {
    maxWidth: 820,
    width: '96%',
    maxHeight: '94%',
    height: '92%',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden'
  },
  scheduleModalBodyScroll: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 14
  },
  formErrorBoxCompact: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12
  },

  // 3-Step Guided Progress Indicator (Requirement 2)
  stepProgressBarContainer: {
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    width: '100%'
  },
  stepProgressBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexGrow: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 4
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderRadius: 8,
    flexShrink: 1
  },
  stepItemActive: {},
  stepItemDone: {},
  stepCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#cbd5e1'
  },
  stepCircleActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a'
  },
  stepCircleDone: {
    backgroundColor: '#16a34a',
    borderColor: '#16a34a'
  },
  stepCircleText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#64748b'
  },
  stepCircleTextActive: {
    color: '#ffffff'
  },
  stepTextWrap: {},
  stepNumberLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.5
  },
  stepNumberLabelActive: {
    color: '#0f172a'
  },
  stepTitleLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748b'
  },
  stepTitleLabelActive: {
    color: '#0f172a',
    fontWeight: '800'
  },
  stepConnectorLine: {
    flex: 1,
    minWidth: 12,
    height: 2,
    backgroundColor: '#e2e8f0',
    marginHorizontal: 6
  },
  stepConnectorLineActive: {
    backgroundColor: '#16a34a'
  },

  // Step Section Card
  stepSectionContainer: {
    paddingBottom: 16
  },
  stepHeaderCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
    gap: 10
  },
  stepHeaderCardLeft: {
    flex: 1
  },
  stepHeaderTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0f172a'
  },
  stepHeaderSubtitle: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 2,
    lineHeight: 16
  },
  stepTagPill: {
    backgroundColor: '#e0e7ff',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3
  },
  stepTagPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#3730a3',
    letterSpacing: 0.5
  },
  formFieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 5
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5
  },
  fieldSubBadge: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#2563eb',
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4
  },
  compactSubHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 8
  },

  // Tournament Cards Grid
  tournamentsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  tournamentCard: {
    flex: 1,
    minWidth: 260,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    padding: 12,
    boxShadow: '0 1px 4px rgba(0,0,0,0.03)'
  },
  tournamentCardSelected: {
    borderColor: '#16a34a',
    backgroundColor: '#f0fdf4',
    boxShadow: '0 4px 14px rgba(22, 163, 74, 0.12)'
  },
  tournamentCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8
  },
  tournamentCardIcon: {
    fontSize: 18,
    marginTop: 1
  },
  tournamentCardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a'
  },
  tournamentCardTitleActive: {
    color: '#15803d',
    fontWeight: '800'
  },
  tournamentCardSeason: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2
  },
  tournamentCheckBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center'
  },
  tournamentCheckBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900'
  },
  tournamentCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9'
  },
  tournamentClubCountText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600'
  },
  tournamentStatusPill: {
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  statusActivePill: {
    backgroundColor: '#dcfce7'
  },
  statusUpcomingPill: {
    backgroundColor: '#fef3c7'
  },
  tournamentStatusText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#166534'
  },

  // Tournament Assigned Box & dynamic preview
  tournamentAssignedBox: {
    marginTop: 12,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 10,
    padding: 12
  },
  tournamentAssignedTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#166534'
  },
  eligibleTeamsPill: {
    backgroundColor: '#dcfce7',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2.5
  },
  eligibleTeamsPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#15803d'
  },
  tournamentAssignedSub: {
    fontSize: 11,
    color: '#15803d',
    marginTop: 3
  },
  teamBadgePreviewRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8
  },
  teamMiniChip: {
    backgroundColor: '#ffffff',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 8,
    paddingVertical: 3
  },
  teamMiniChipText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#0f172a'
  },
  eligibleClubsToggleBar: {
    marginTop: 8,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer'
  },
  eligibleClubsToggleText: {
    color: '#047857',
    fontSize: 11,
    fontWeight: '800'
  },
  eligibleClubsDropdownContainer: {
    marginTop: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#86efac',
    borderRadius: 8,
    padding: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2
  },
  eligibleClubsDropdownHeader: {
    paddingBottom: 6,
    marginBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  eligibleClubsDropdownHeaderText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#166534'
  },
  eligibleClubsDropdownScroll: {
    maxHeight: 180
  },
  eligibleClubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: '#f8fafc',
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  eligibleClubIndex: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
    width: 22
  },
  eligibleClubName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a'
  },
  eligibleClubTalukBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4
  },
  eligibleClubTalukText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569'
  },
  inlineWarningAlert: {
    backgroundColor: '#fffbeb',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fde68a',
    padding: 10,
    marginTop: 12
  },
  inlineWarningAlertText: {
    color: '#b45309',
    fontSize: 11.5,
    fontWeight: '600'
  },

  // Two column grid & compact cards
  colFormCard: {
    flex: 1,
    minWidth: 240,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12
  },
  fieldActionTriggerBtn: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    cursor: 'pointer'
  },
  fieldActionTriggerBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400e'
  },
  fieldCalendarIconBtn: {
    width: 36,
    height: 36,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer'
  },
  fieldClockIconBtn: {
    width: 36,
    height: 36,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer'
  },
  formSectionCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12
  },
  dropdownSelectBoxCompact: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  dropdownTablePanelCompact: {
    marginTop: 6,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#16a34a',
    padding: 8,
    boxShadow: '0 8px 24px rgba(0,0,0,0.1)',
    maxHeight: 200
  },
  dropdownSearchWrapCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 8,
    height: 32,
    marginBottom: 6
  },
  dropdownSearchInputCompact: {
    flex: 1,
    fontSize: 11.5,
    color: '#0f172a'
  },
  dropdownTableScrollCompact: {
    maxHeight: 150
  },
  dropdownTableRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  formTextInputCompact: {
    height: 38,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 13,
    color: '#0f172a',
    backgroundColor: '#ffffff'
  },
  timeInputContainer: {
    position: 'relative',
    justifyContent: 'center',
    width: '100%'
  },
  fieldClockBtn: {
    position: 'absolute',
    right: 4,
    top: 4,
    bottom: 4,
    backgroundColor: '#fef3c7',
    borderColor: '#fde68a',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4
  },
  fieldClockBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#b45309'
  },
  fieldDropdownIconBtn: {
    position: 'absolute',
    right: 4,
    top: 4,
    bottom: 4,
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  venueMapLinkBtnCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#ecfdf5',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#a7f3d0'
  },
  venueMapLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#065f46'
  },

  // Quick Preset Chips
  quickPresetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6
  },
  quickDateChip: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  quickDateChipActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a'
  },
  quickDateChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569'
  },
  quickDateChipTextActive: {
    color: '#ffffff'
  },

  // Weather quick row compact
  weatherQuickRowCompact: {
    marginTop: 10,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 8,
    padding: 10
  },
  rescheduleBadgePill: {
    backgroundColor: '#ffffff',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#fca5a5',
    paddingHorizontal: 6,
    paddingVertical: 1.5
  },
  rescheduleBadgePillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#dc2626'
  },

  // Umpires compact cards
  umpiresCardRowCompact: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap'
  },
  umpireCardCompact: {
    flex: 1,
    minWidth: 200,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 8
  },
  umpireRoleTitleCompact: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0f172a'
  },
  umpireNameTextCompact: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563eb',
    marginTop: 2
  },
  umpireMetaTextCompact: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 1
  },

  // Textarea and Toggles
  formTextAreaCompact: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    textAlignVertical: 'top'
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10
  },
  toggleCheckbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center'
  },
  toggleCheckboxActive: {
    backgroundColor: '#16a34a',
    borderColor: '#16a34a'
  },
  toggleCheckText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900'
  },
  toggleTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a'
  },
  toggleSubtitle: {
    fontSize: 10.5,
    color: '#64748b'
  },

  // Compact Match Summary Card (Requirement 2 & 3)
  matchSummaryCard: {
    marginTop: 14,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    padding: 14,
    boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
  },
  summaryCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0'
  },
  summaryCardHeaderTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0f172a'
  },
  summaryCardBadge: {
    backgroundColor: '#e0f2fe',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2.5
  },
  summaryCardBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0284c7'
  },
  summaryMatchupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 8,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10
  },
  summaryTeamBox: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8
  },
  summaryTeamName: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 4,
    textAlign: 'center'
  },
  summaryTeamRole: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748b',
    marginTop: 1
  },
  summaryVsBox: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#f1f5f9'
  },
  summaryVsText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#64748b'
  },
  summaryDetailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  summaryDetailItem: {
    flex: 1,
    minWidth: 160,
    backgroundColor: '#ffffff',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 8
  },
  summaryDetailKey: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b'
  },
  summaryDetailVal: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 2
  },

  // Compact Footer Action Bar (Requirement 4)
  modalFooterCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#f8fafc',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0'
  },
  modalFooterLeft: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  modalFooterRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  btnSecondaryCompact: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center'
  },
  btnSecondaryCompactText: {
    color: '#475569',
    fontSize: 12.5,
    fontWeight: '700'
  },
  btnPrimaryGreenCompact: {
    backgroundColor: '#16a34a',
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 12px rgba(22, 163, 74, 0.28)',
    elevation: 2
  },
  btnPrimaryGreenCompactText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3
  },

  // Scorer Management Royal Violet / Indigo Card Styles
  scorerStatCard: {
    flex: 1,
    minWidth: 200,
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#e0e7ff',
    padding: 16,
    boxShadow: '0 8px 30px rgba(79, 70, 229, 0.08)',
    elevation: 3
  },
  scorerIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#4f46e5',
    alignItems: 'center',
    justifyContent: 'center'
  },
  scorerCardTitle: {
    color: '#1e1b4b',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.2
  },
  scorerBadgeTag: {
    color: '#6366f1',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8
  },
  scorerCardSubtitle: {
    color: '#64748b',
    fontSize: 12.5,
    lineHeight: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 14,
    marginBottom: 16
  },
  scorerPillApproved: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0'
  },
  scorerPillPending: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a'
  },
  scorerPillRejected: {
    backgroundColor: '#fff1f2',
    borderColor: '#fecdd3'
  },
  scorerPillTotal: {
    backgroundColor: '#eef2ff',
    borderColor: '#c7d2fe'
  },

  // Team Registration Emerald & Athletic Gold Card Styles
  teamStatCard: {
    flex: 1,
    minWidth: 200,
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#d1fae5',
    padding: 16,
    boxShadow: '0 8px 30px rgba(5, 150, 105, 0.08)',
    elevation: 3
  },
  teamIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center'
  },
  teamCardTitle: {
    color: '#064e3b',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.2
  },
  teamBadgeTag: {
    color: '#059669',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8
  },
  teamCardSubtitle: {
    color: '#64748b',
    fontSize: 12.5,
    lineHeight: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 14,
    marginBottom: 16
  },
  teamPillApproved: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0'
  },
  teamPillPending: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a'
  },
  teamPillRejected: {
    backgroundColor: '#fff1f2',
    borderColor: '#fecdd3'
  },
  teamPillTotal: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe'
  },

  // Umpire Management Ocean Sapphire & Electric Cyan Styles
  umpireStatCard: {
    flex: 1,
    minWidth: 200,
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#bae6fd',
    padding: 16,
    boxShadow: '0 8px 30px rgba(2, 132, 199, 0.08)',
    elevation: 3
  },
  umpireIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center'
  },
  umpireCardTitle: {
    color: '#0c4a6e',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.2
  },
  umpireBadgeTag: {
    color: '#0284c7',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8
  },
  umpireCardSubtitle: {
    color: '#64748b',
    fontSize: 12.5,
    lineHeight: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 14,
    marginBottom: 16
  },
  umpirePillApproved: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0'
  },
  umpirePillPending: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a'
  },
  umpirePillRejected: {
    backgroundColor: '#fff1f2',
    borderColor: '#fecdd3'
  },
  umpirePillTotal: {
    backgroundColor: '#e0f2fe',
    borderColor: '#bae6fd'
  },

  // Dynamic Round Reload & Live Header Styles
  dynamicSyncHeaderGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  liveSyncBadgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
  },
  pulsingLiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10b981'
  },
  pulsingLiveDotActive: {
    backgroundColor: '#3b82f6'
  },
  liveSyncBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#334155',
    letterSpacing: 0.5
  },
  roundReloadBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: '#d4af37',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0a1936',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3
  },
  roundReloadBtnSpinning: {
    borderColor: '#3b82f6',
    backgroundColor: '#eff6ff'
  },
  roundReloadIcon: {
    fontSize: 18,
    color: '#0a1936'
  },
  roundReloadBtnSm: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2
  },
  roundReloadIconSm: {
    fontSize: 15,
    color: '#1e293b'
  },

  // Dynamic Colorful Action Buttons
  btnActionCall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8
  },
  btnActionCallText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#065f46'
  },
  btnActionEmail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8
  },
  btnActionEmailText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1d4ed8'
  },
  btnActionViewViolet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f5f3ff',
    borderWidth: 1,
    borderColor: '#ddd6fe',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8
  },
  btnActionViewVioletText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6d28d9'
  },
  btnActionViewCyan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#e0f2fe',
    borderWidth: 1,
    borderColor: '#bae6fd',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8
  },
  btnActionViewCyanText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0369a1'
  },
  btnActionViewEmerald: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8
  },
  btnActionViewEmeraldText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#047857'
  },

  // Dynamic Colorful Badges
  badgeCategoryPurple: {
    backgroundColor: '#f5f3ff',
    borderWidth: 1,
    borderColor: '#ddd6fe',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6
  },
  badgeCategoryPurpleText: {
    color: '#7c3aed',
    fontSize: 11,
    fontWeight: '700'
  },
  badgeCategoryCyan: {
    backgroundColor: '#ecfeff',
    borderWidth: 1,
    borderColor: '#a5f3fc',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6
  },
  badgeCategoryCyanText: {
    color: '#0891b2',
    fontSize: 11,
    fontWeight: '700'
  },
  badgeCategoryEmerald: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6
  },
  badgeCategoryEmeraldText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '700'
  },
  badgeCategoryAmber: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6
  },
  badgeCategoryAmberText: {
    color: '#b45309',
    fontSize: 11,
    fontWeight: '700'
  },
  badgeCategoryRose: {
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6
  },
  badgeCategoryRoseText: {
    color: '#e11d48',
    fontSize: 11,
    fontWeight: '700'
  },
  badgeCategoryIndigo: {
    backgroundColor: '#eef2ff',
    borderWidth: 1,
    borderColor: '#c7d2fe',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6
  },
  badgeCategoryIndigoText: {
    color: '#4338ca',
    fontSize: 11,
    fontWeight: '700'
  },
  teamCrestAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.8)'
  },
  teamCrestText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 0.5
  },
  dynamicRegistryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginBottom: 16,
    borderWidth: 1,
    flexWrap: 'wrap',
    gap: 8
  },
  dynamicRegistryText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3
  },

  // Overview Executive Command Center UI/UX Styles
  overviewHeroCard: {
    backgroundColor: '#0a1532',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(212, 175, 55, 0.45)',
    padding: 22,
    shadowColor: '#0a1532',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 4
  },
  overviewHeroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    paddingBottom: 16,
    marginBottom: 16
  },
  overviewHeroIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(212, 175, 55, 0.15)',
    borderWidth: 1.5,
    borderColor: '#d4af37',
    alignItems: 'center',
    justifyContent: 'center'
  },
  overviewHeroTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: -0.2
  },
  heroLiveStatusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: '#10b981',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12
  },
  heroLiveStatusText: {
    color: '#34d399',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6
  },
  overviewHeroSubtitle: {
    fontSize: 12.5,
    color: 'rgba(203, 213, 225, 0.85)',
    marginTop: 3
  },
  heroLaunchpadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8
  },
  heroLaunchpadHeading: {
    color: 'rgba(212, 175, 55, 0.9)',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginRight: 4
  },
  btnLaunchpadOrange: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    shadowColor: '#ea580c',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 2
  },
  btnLaunchpadOrangeText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800'
  },
  btnLaunchpadEmerald: {
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    shadowColor: '#059669',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 2
  },
  btnLaunchpadEmeraldText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800'
  },
  btnLaunchpadViolet: {
    backgroundColor: '#4f46e5',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    shadowColor: '#4f46e5',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 2
  },
  btnLaunchpadVioletText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800'
  },
  btnLaunchpadCyan: {
    backgroundColor: '#0284c7',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    shadowColor: '#0284c7',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 2
  },
  btnLaunchpadCyanText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800'
  },
  btnLaunchpadRose: {
    backgroundColor: '#e11d48',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    shadowColor: '#e11d48',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 2
  },
  btnLaunchpadRoseText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800'
  },

  // 4 Sector Hubs
  overviewHubsGrid: {
    gap: 16
  },
  overviewHubCard: {
    flex: 1,
    minWidth: 220,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1.5
  },
  hubBorderEmerald: {
    borderColor: '#a7f3d0',
    borderTopWidth: 4,
    borderTopColor: '#059669'
  },
  hubBorderViolet: {
    borderColor: '#c7d2fe',
    borderTopWidth: 4,
    borderTopColor: '#4f46e5'
  },
  hubBorderCyan: {
    borderColor: '#bae6fd',
    borderTopWidth: 4,
    borderTopColor: '#0284c7'
  },
  hubBorderOrange: {
    borderColor: '#fed7aa',
    borderTopWidth: 4,
    borderTopColor: '#ea580c'
  },
  hubHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10
  },
  hubIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center'
  },
  hubTagEmerald: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#a7f3d0'
  },
  hubTagEmeraldText: {
    color: '#065f46',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5
  },
  hubTagViolet: {
    backgroundColor: '#f5f3ff',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#ddd6fe'
  },
  hubTagVioletText: {
    color: '#6d28d9',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5
  },
  hubTagCyan: {
    backgroundColor: '#f0f9ff',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#bae6fd'
  },
  hubTagCyanText: {
    color: '#0369a1',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5
  },
  hubTagOrange: {
    backgroundColor: '#fff7ed',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#fed7aa'
  },
  hubTagOrangeText: {
    color: '#c2410c',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5
  },
  hubCardTitle: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '700'
  },
  hubCardBigCount: {
    color: '#0f172a',
    fontSize: 28,
    fontWeight: '900',
    marginVertical: 4
  },
  hubMiniPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginVertical: 6
  },
  hubMiniPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6
  },
  hubMiniPillText: {
    fontSize: 10.5,
    fontWeight: '700'
  },
  hubFooterLinkEmerald: {
    color: '#059669',
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 6
  },
  hubFooterLinkViolet: {
    color: '#4f46e5',
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 6
  },
  hubFooterLinkCyan: {
    color: '#0284c7',
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 6
  },
  hubFooterLinkOrange: {
    color: '#ea580c',
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 6
  },

  // Overview Two-Column Matrix
  overviewTwoColRow: {
    gap: 16
  },
  overviewSectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 12,
    marginBottom: 10,
    flexWrap: 'wrap',
    gap: 8
  },
  overviewSectionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0f172a'
  },
  overviewSectionSubtitle: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 1
  },
  overviewActivityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc'
  },
  overviewActivityDot: {
    width: 10,
    height: 10,
    borderRadius: 5
  },
  overviewActivityName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#1e293b'
  },
  overviewActivitySub: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 2
  },

  // Page Theme Badges
  pageThemeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1
  },
  pageThemeBadgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.8
  },

  // Scorer Information & Match Timings Card
  scorerInfoCard: {
    marginTop: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 14,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2
  },
  scorerInfoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    marginBottom: 10
  },
  scorerInfoTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a'
  },
  scorerInfoBadge: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  scorerInfoBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#15803d'
  },
  scorerDetailsRow: {
    marginBottom: 10,
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  scorerNameText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0f172a'
  },
  scorerRoleSubtext: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2
  },
  timingsGrid: {
    flexDirection: 'column',
    gap: 8,
    marginBottom: 10
  },
  timingCardItem: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    padding: 10
  },
  timingLabelTamil: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1e293b'
  },
  timingTagText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#475569',
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4
  },
  timingValueText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0f172a',
    marginTop: 2
  },
  timingSubtext: {
    fontSize: 10.5,
    color: '#64748b',
    marginTop: 2
  },
  scorerRuleNotice: {
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 8,
    padding: 10
  },
  scorerRuleNoticeText: {
    fontSize: 11.5,
    lineHeight: 17,
    color: '#0369a1'
  },
  timingsCardSection: {
    marginTop: 8,
    marginBottom: 10
  },
  timingModeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10
  },
  timingSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a'
  },
  timingSectionSubtitle: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1
  },
  timingModeToggleGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#e2e8f0',
    borderRadius: 8,
    padding: 3,
    gap: 3
  },
  timingModeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    justifyContent: 'center'
  },
  timingModeBtnActive: {
    backgroundColor: '#0f172a'
  },
  timingModeBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569'
  },
  timingModeBtnTextActive: {
    color: '#ffffff',
    fontWeight: '800'
  },
  timingAutoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 8,
    flexWrap: 'wrap',
    marginBottom: 8
  },
  timingAutoBannerText: {
    fontSize: 11.5,
    color: '#1d4ed8',
    flex: 1
  },
  timingRecalcBtn: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6
  },
  timingRecalcBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700'
  },
  timingManualContainer: {
    gap: 10
  },
  timingManualBanner: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7
  },
  timingManualBannerText: {
    fontSize: 11.5,
    color: '#92400e'
  },
  timingInputCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 10
  },
  timingPresetChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6
  },
  timingPresetChip: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3.5
  },
  timingPresetChipText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#334155'
  }
} as any);
