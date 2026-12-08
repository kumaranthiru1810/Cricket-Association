/**
 * src/screens/team/TeamDashboardScreen.tsx
 * 
 * Official Coach & Team Dashboard for Cricket Federation of Virudhunagar District (CFVD).
 * 
 * Layout Architecture:
 * - Top Header: Association Logo, Title, Refresh action, Coach profile badge, and Logout button
 * - Fixed/Collapsible Sidebar on Left: Team crest, coach name, 9 main navigation tabs with live badges
 * - Main Content Area on Right: Page header banner, KPI highlights, rich data cards, modals
 * - Fully Responsive: Desktop dual-column, mobile overlay drawer with hamburger toggle
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  Alert,
  Platform,
  Linking,
  useWindowDimensions,
  PanResponder,
  StatusBar as RNStatusBar
} from 'react-native';
import CricketLoader from '../../components/common/CricketLoader';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { TeamApi, PlayerApi, getCurrentUser, ScorerApi, SOCKET_URL, resolveImageUrl } from '../../services/api';
import { showError, showSuccess } from '../../utils/sweetalert';
import {
  RefreshIcon,
  MenuIcon,
  CloseIcon,
  LogoutIcon,
  ShieldIcon,
  DashboardIcon,
  UsersIcon,
  PlayersIcon,
  TournamentsIcon,
  MatchesIcon,
  CricketBatIcon,
  StatisticsIcon,
  BellIcon,
  AwardIcon,
  SettingsIcon,
  LiveScoringIcon
} from '../../admin/components/Icons';
import TeamSidebar, { TeamTabType as TabType, getTeamNavItems } from './TeamSidebar';
import MatchHighlightsBanner from '../../components/common/MatchHighlightsBanner';
import RegistrationScreen from '../auth/RegistrationScreen';

// ── Registration-Style Player & Bowling Options ──────────────────────────
const SQUAD_PLAYER_ROLES = ['Batsman', 'Bowler', 'All-Rounder', 'Wicket Keeper', 'Captain', 'Vice Captain'];
const SQUAD_BATTING_STYLES = ['Right-Handed Batsman', 'Left-Handed Batsman'];
const SQUAD_BOWLING_ARMS = ['Right-arm', 'Left-arm'];
const SQUAD_BOWLING_CATEGORIES = ['Fast Bowler', 'Medium Pacer', 'Spin Bowler'];
const SQUAD_BOWLING_ACTIONS_MAP: Record<string, Record<string, string[]>> = {
  'Right-arm': {
    'Fast Bowler': ['Right-Arm Fast', 'Right-Arm Fast-Medium'],
    'Medium Pacer': ['Right-Arm Medium Pace', 'Right-Arm Medium-Fast'],
    'Spin Bowler': ['Off Spinner (Off Break)', 'Leg Spinner (Leg Break)']
  },
  'Left-arm': {
    'Fast Bowler': ['Left-Arm Fast', 'Left-Arm Fast-Medium'],
    'Medium Pacer': ['Left-Arm Medium Pace', 'Left-Arm Medium-Fast'],
    'Spin Bowler': ['Left-Arm Orthodox (Finger Spin)', 'Left-Arm Chinaman (Wrist Spin)']
  }
};
const SQUAD_ALL_BOWLING_STYLES = [
  'None',
  'Right-Arm Fast',
  'Right-Arm Fast-Medium',
  'Right-Arm Medium Pace',
  'Right-Arm Medium-Fast',
  'Off Spinner (Off Break)',
  'Leg Spinner (Leg Break)',
  'Left-Arm Fast',
  'Left-Arm Fast-Medium',
  'Left-Arm Medium Pace',
  'Left-Arm Orthodox (Finger Spin)',
  'Left-Arm Chinaman (Wrist Spin)'
];

const IMG_LOGO = require('../../../assets/logo_transparent.png');

const safeTeamName = (teamObjOrName: any, fallback = ''): string => {
  if (!teamObjOrName) return fallback;
  if (typeof teamObjOrName === 'string') return teamObjOrName;
  if (typeof teamObjOrName === 'object') {
    return teamObjOrName.name || teamObjOrName.team_name || teamObjOrName.teamName || fallback;
  }
  return String(teamObjOrName);
};

const safeTeamId = (teamObjOrName: any, fallback = ''): string => {
  if (!teamObjOrName) return fallback;
  if (typeof teamObjOrName === 'string') return teamObjOrName;
  if (typeof teamObjOrName === 'object') {
    return teamObjOrName.id || teamObjOrName._id || teamObjOrName.teamId || teamObjOrName.team_id || fallback;
  }
  return String(teamObjOrName);
};

export interface TeamDashboardProps {
  onExit?: () => void;
  initialParams?: any;
}

export default function TeamDashboardScreen({ onExit, initialParams }: TeamDashboardProps) {
  const [activeTab, setActiveTab] = useState<TabType>(() => {
    if (initialParams?.initialTab || initialParams?.tab) {
      return (initialParams.initialTab || initialParams.tab) as TabType;
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const q = new URL(window.location.href).searchParams.get('tab') as TabType;
        if (q && ['overview', 'team', 'squad', 'tournaments', 'schedule', 'matches', 'scorecard', 'notifications', 'profile'].includes(q)) {
          return q;
        }
        const saved = localStorage.getItem('cfvd_team_active_tab') as TabType;
        if (saved && ['overview', 'team', 'squad', 'tournaments', 'schedule', 'matches', 'scorecard', 'notifications', 'profile'].includes(saved)) {
          return saved;
        }
      } catch (e) {}
    }
    return 'overview';
  });

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        localStorage.setItem('cfvd_team_active_tab', activeTab);
        const url = new URL(window.location.href);
        if (url.searchParams.get('tab') !== activeTab) {
          url.searchParams.set('tab', activeTab);
          window.history.replaceState({ appScreen: 'Team', tab: activeTab }, '', url.toString());
        }
      } catch (e) {}
    }
  }, [activeTab]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Responsive sidebar states
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isDesktop = width >= 900;
  const isTabletOrMobile = width < 900;
  const isMobile = width < 768;
  const isMobileS = width <= 375;
  const insetsTop = Platform.OS === 'web'
    ? 0
    : Platform.OS === 'android'
      ? Math.max(insets.top, RNStatusBar.currentHeight || 0, 24)
      : Math.max(insets.top, 20);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState<boolean>(false);

  // Core Data States
  const [profile, setProfile] = useState<any>(null);
  const [squad, setSquad] = useState<any[]>([]);
  const [matches, setMatches] = useState<any[]>([]);
  const [teamStats, setTeamStats] = useState<any>(null);
  const [playerStats, setPlayerStats] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);

  // Tournaments & Registration States
  const [tournaments, setTournaments] = useState<any[]>([]);
  const [myRegistrations, setMyRegistrations] = useState<any[]>([]);
  const [tournamentSubTab, setTournamentSubTab] = useState<'available' | 'my_registrations'>('available');
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState<boolean>(false);
  const [selectedTournamentForReg, setSelectedTournamentForReg] = useState<any | null>(null);
  const [regNotes, setRegNotes] = useState<string>('');
  const [isSubmittingReg, setIsSubmittingReg] = useState<boolean>(false);

  // Filter States
  const [matchFilter, setMatchFilter] = useState<'ALL' | 'LIVE' | 'SCHEDULED' | 'POSTPONED' | 'COMPLETED'>('ALL');
  const [squadSearchQuery, setSquadSearchQuery] = useState<string>('');
  const [squadRoleFilter, setSquadRoleFilter] = useState<'ALL' | 'BATTER' | 'BOWLER' | 'ALL_ROUNDER' | 'KEEPER'>('ALL');
  const [squadViewMode, setSquadViewMode] = useState<'grid' | 'list'>('grid');
  const [squadPage, setSquadPage] = useState<number>(1);
  const [failedSquadImages, setFailedSquadImages] = useState<Record<string, boolean>>({});
  const SQUAD_PAGE_SIZE = 24;

  // Read-Only Scorecard Modal State
  const [selectedScorecardMatchId, setSelectedScorecardMatchId] = useState<string | null>(null);
  const [scorecardData, setScorecardData] = useState<any>(null);
  const [isLoadingScorecard, setIsLoadingScorecard] = useState<boolean>(false);
  const [activeInningsTab, setActiveInningsTab] = useState<number>(0);

  // Edit Profile Modal State
  const [isEditProfileVisible, setIsEditProfileVisible] = useState<boolean>(false);
  const [editCoachName, setEditCoachName] = useState<string>('');
  const [editCoachPhone, setEditCoachPhone] = useState<string>('');
  const [editCertification, setEditCertification] = useState<string>('');
  const [certDropdownOpen, setCertDropdownOpen] = useState<boolean>(false);
  const [isCustomCert, setIsCustomCert] = useState<boolean>(false);
  const [editHomeGround, setEditHomeGround] = useState<string>('');
  const [editCaptain, setEditCaptain] = useState<string>('');
  const [editViceCaptain, setEditViceCaptain] = useState<string>('');
  const [captainDropdownOpen, setCaptainDropdownOpen] = useState<boolean>(false);
  const [viceCaptainDropdownOpen, setViceCaptainDropdownOpen] = useState<boolean>(false);
  const [editPhoto, setEditPhoto] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const [isDeletingLogo, setIsDeletingLogo] = useState<boolean>(false);
  const [showLogoNoteModal, setShowLogoNoteModal] = useState<boolean>(false);
  const [profileFeedback, setProfileFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Photo / Logo Crop Modal State
  const [isCropModalVisible, setIsCropModalVisible] = useState<boolean>(false);
  const [rawImageToCrop, setRawImageToCrop] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState<number>(1);
  const [cropPan, setCropPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [cropRotation, setCropRotation] = useState<number>(0);
  const [imageNaturalDimensions, setImageNaturalDimensions] = useState<{ width: number; height: number }>({ width: 300, height: 300 });
  const [isCropping, setIsCropping] = useState<boolean>(false);
  const [isCropDragging, setIsCropDragging] = useState<boolean>(false);

  const cropPanRef = React.useRef(cropPan);
  cropPanRef.current = cropPan;
  const startPanRef = React.useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const webDragStartRef = React.useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(null);

  const panResponder = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          startPanRef.current = { ...cropPanRef.current };
        },
        onPanResponderMove: (_evt, gestureState) => {
          setCropPan({
            x: Math.round(startPanRef.current.x + gestureState.dx),
            y: Math.round(startPanRef.current.y + gestureState.dy)
          });
        }
      }),
    []
  );

  // Player Add/View Modal States
  const [addPlayerModalVisible, setAddPlayerModalVisible] = useState<boolean>(false);
  const [viewingPlayer, setViewingPlayer] = useState<any | null>(null);
  const [previewPlayerDoc, setPreviewPlayerDoc] = useState<{ title: string; uri: string } | null>(null);
  const [editPlayerModalVisible, setEditPlayerModalVisible] = useState<boolean>(false);
  const [editingPlayer, setEditingPlayer] = useState<any | null>(null);
  const [playerForm, setPlayerForm] = useState<{
    name: string;
    email: string;
    role: string;
    jerseyNumber: string;
    battingStyle: string;
    bowlingArm: string;
    bowlingCategory: string;
    bowlingStyle: string;
    mobile: string;
  }>({
    name: '',
    email: '',
    role: 'Batsman',
    jerseyNumber: '',
    battingStyle: 'Right-Handed Batsman',
    bowlingArm: 'Right-arm',
    bowlingCategory: 'Fast Bowler',
    bowlingStyle: 'None',
    mobile: ''
  });
  const [pickerModalState, setPickerModalState] = useState<{
    visible: boolean;
    title: string;
    options: string[];
    selectedValue: string;
    onSelect: (val: string) => void;
  } | null>(null);
  const [isSavingPlayer, setIsSavingPlayer] = useState<boolean>(false);
  const [playerFormFeedback, setPlayerFormFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Registered Player Email Autocomplete & Auto-Fill States (for Add New Player modal)
  const [playerSearchResults, setPlayerSearchResults] = useState<any[]>([]);
  const [playerSearchDone, setPlayerSearchDone] = useState<boolean>(false);
  const [playerSearchQueryInput, setPlayerSearchQueryInput] = useState<string>('');
  const [isSearchingPlayerLookup, setIsSearchingPlayerLookup] = useState<boolean>(false);
  const [playerDropdownOpen, setPlayerDropdownOpen] = useState<boolean>(false);
  const [playerLookupStatus, setPlayerLookupStatus] = useState<'idle' | 'searching' | 'ready' | 'not_found' | 'not_verified' | 'duplicate' | 'error'>('idle');
  const [playerLookupError, setPlayerLookupError] = useState<string | null>(null);
  const [selectedLookupEmail, setSelectedLookupEmail] = useState<string>('');
  const [verifiedLookupPlayer, setVerifiedLookupPlayer] = useState<{
    id?: string;
    associationPlayerId?: string | null;
    name: string;
    email: string;
    phone: string;
    aadhaar_masked?: string | null;
    role?: string;
  } | null>(null);

  const normalizeLookupRole = (rawRole?: string): string => {
    const r = String(rawRole || '').toLowerCase();
    if (r.includes('keep')) return 'Wicket Keeper';
    if (r.includes('all')) return 'All-Rounder';
    if (r.includes('bowl')) return 'Bowler';
    if (r.includes('capt')) return 'Captain';
    return 'Batsman';
  };

  const applyVerifiedPlayerToForm = (p: any) => {
    const mappedRole = normalizeLookupRole(p.role);
    const batting = p.batting_style || 'Right-Handed Batsman';
    const bowling = p.bowling_style || 'None';
    let arm = p.bowling_arm || 'Right-arm';
    let cat = p.bowling_category || 'Medium Pacer';
    if (String(bowling).toLowerCase().includes('left')) arm = 'Left-arm';
    if (String(bowling).toLowerCase().includes('spin') || String(bowling).toLowerCase().includes('break')) cat = 'Spin Bowler';
    else if (String(bowling).toLowerCase().includes('fast')) cat = 'Fast Bowler';

    setPlayerForm((prev) => ({
      ...prev,
      name: p.name || prev.name,
      email: (p.email || prev.email).trim().toLowerCase(),
      mobile: String(p.phone || '').replace(/\D/g, '').slice(0, 10) || prev.mobile,
      role: mappedRole,
      battingStyle: batting,
      bowlingArm: arm,
      bowlingCategory: cat,
      bowlingStyle: bowling || 'None'
    }));
  };

  const verifyAndAutoFillPlayer = async (target: string | { playerId?: string; email?: string; associationPlayerId?: string }) => {
    const cleanEmail = (typeof target === 'string' ? target : (target.email || '')).trim().toLowerCase();
    const cleanId = typeof target === 'string' ? '' : String(target.playerId || '').trim();
    const cleanAssocId = typeof target === 'string' ? '' : String(target.associationPlayerId || '').trim().toUpperCase();

    if (!cleanId && !cleanAssocId && (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail))) {
      setPlayerLookupStatus('idle');
      setPlayerLookupError(null);
      setVerifiedLookupPlayer(null);
      return null;
    }

    const alreadyInSquad = squad.some((p) => {
      const pEmail = String(p.email || '').trim().toLowerCase();
      const pId = String(p.playerId || p.id || '').trim();
      const pAssoc = String(p.associationPlayerId || '').trim().toUpperCase();
      return (
        (cleanEmail && pEmail === cleanEmail) ||
        (cleanId && pId && pId === cleanId) ||
        (cleanAssocId && pAssoc && pAssoc === cleanAssocId)
      );
    });
    if (alreadyInSquad) {
      setPlayerLookupStatus('duplicate');
      setPlayerLookupError('This player is already added to your team.');
      setVerifiedLookupPlayer(null);
      return null;
    }

    setPlayerLookupStatus('searching');
    setPlayerLookupError(null);
    try {
      let res: any = null;
      try {
        res = await TeamApi.lookupRegisteredPlayer({
          playerId: cleanId || undefined,
          email: cleanEmail || undefined,
          associationPlayerId: cleanAssocId || undefined
        });
      } catch (_teamLookupErr) {
        if (cleanEmail) {
          res = await PlayerApi.getProfileByEmail(cleanEmail);
        } else {
          throw _teamLookupErr;
        }
      }
      const playerObj = res?.player;
      const isOk = Boolean(playerObj) && (Boolean(res?.found && res?.verified) || Boolean(res?.success));
      if (isOk) {
        const resolvedEmail = String(playerObj.email || cleanEmail).trim().toLowerCase();
        setSelectedLookupEmail(resolvedEmail);
        setPlayerSearchQueryInput(resolvedEmail);
        setVerifiedLookupPlayer(playerObj);
        setPlayerLookupStatus('ready');
        setPlayerLookupError(null);
        setPlayerDropdownOpen(false);
        setPlayerSearchDone(false);
        applyVerifiedPlayerToForm(playerObj);
        return playerObj;
      }
      setVerifiedLookupPlayer(null);
      if (res?.code === 'NOT_VERIFIED' || res?.code === 'INELIGIBLE') {
        setPlayerLookupStatus('not_verified');
        setPlayerLookupError(res.message || 'This player account is not verified.');
      } else {
        setPlayerLookupStatus('not_found');
        setPlayerLookupError(res?.message || 'Player account not found. Please ask the player to register first.');
      }
      return null;
    } catch (err: any) {
      setVerifiedLookupPlayer(null);
      const msg = err?.message || 'Unable to verify player right now.';
      const lower = msg.toLowerCase();
      if (lower.includes('not verified')) {
        setPlayerLookupStatus('not_verified');
      } else if (lower.includes('not found') || lower.includes('register first')) {
        setPlayerLookupStatus('not_found');
      } else {
        setPlayerLookupStatus('error');
      }
      setPlayerLookupError(msg);
      return null;
    }
  };

  useEffect(() => {
    if (!addPlayerModalVisible) return;
    const rawQ = (playerSearchQueryInput || playerForm.email).trim();
    const q = rawQ.toLowerCase();
    if (q.length < 2 || (selectedLookupEmail && q === selectedLookupEmail)) {
      setPlayerSearchResults([]);
      setPlayerDropdownOpen(false);
      setPlayerSearchDone(false);
      setIsSearchingPlayerLookup(false);
      return;
    }
    let cancelled = false;
    setPlayerSearchDone(false);
    setIsSearchingPlayerLookup(true);
    const timer = setTimeout(async () => {
      try {
        let res: any = null;
        try {
          res = await TeamApi.searchRegisteredPlayers(rawQ);
        } catch (_teamSearchErr) {
          try {
            res = await PlayerApi.searchByEmail(q);
          } catch (_playerSearchErr) {
            res = await ScorerApi.searchRegisteredPlayers(q);
          }
        }
        if (cancelled) return;
        const list = Array.isArray(res?.players) ? res.players : [];
        setPlayerSearchResults(list);
        setPlayerSearchDone(true);
        setPlayerDropdownOpen(list.length > 0);
      } catch (_e) {
        if (!cancelled) {
          setPlayerSearchResults([]);
          setPlayerSearchDone(true);
          setPlayerDropdownOpen(false);
        }
      } finally {
        if (!cancelled) setIsSearchingPlayerLookup(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [addPlayerModalVisible, playerSearchQueryInput, playerForm.email, selectedLookupEmail]);

  // Match Squad & Playing XI Allocation States
  const [selectedMatchForAllocation, setSelectedMatchForAllocation] = useState<any | null>(null);
  const [allocatedPlayingXI, setAllocatedPlayingXI] = useState<string[]>([]);
  const [allocatedSubstitutes, setAllocatedSubstitutes] = useState<string[]>([]);
  const [allocatedCaptainId, setAllocatedCaptainId] = useState<string>('');
  const [allocatedKeeperId, setAllocatedKeeperId] = useState<string>('');
  const [isSubmittingAllocation, setIsSubmittingAllocation] = useState<boolean>(false);
  const [allocationFeedback, setAllocationFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [allocationFilterRole, setAllocationFilterRole] = useState<string>('ALL');
  const [allocationSearch, setAllocationSearch] = useState<string>('');

  // Load All Team Data from MongoDB
  const loadTeamData = async () => {
    try {
      setErrorMessage(null);
      setIsLoading(true);

      // 1. Fetch Profile
      try {
        const profileRes = await TeamApi.getProfile();
        if (profileRes && profileRes.profile) {
          const prof = profileRes.profile;
          setProfile(prof);
          setEditCoachPhone(prof.coachPhone || prof.coach_phone || '');
          setEditCertification(prof.certification || prof.coach_certification || 'BCCI / TNCA Level 2 Certified');
          setEditHomeGround(prof.homeGround || prof.home_ground || 'Kamarajar Stadium Sports Complex, Virudhunagar');
          setEditCaptain(prof.captain || '');
          setEditViceCaptain(prof.viceCaptain || prof.vice_captain || '');
          setEditPhoto(prof.photo || prof.logo || prof.image_path || null);
        }
      } catch (e: any) {
        console.warn('Profile fetch note:', e?.message || e);
      }

      // 2. Fetch Squad
      try {
        const squadRes = await TeamApi.getSquad();
        if (squadRes && squadRes.squad) {
          setSquad(squadRes.squad);
        } else if (Array.isArray(squadRes)) {
          setSquad(squadRes);
        }
      } catch (e: any) {
        console.warn('Squad fetch note:', e?.message || e);
      }

      // 3. Fetch Matches
      try {
        const matchesRes = await TeamApi.getMatches();
        if (matchesRes && matchesRes.matches) {
          setMatches(matchesRes.matches);
        } else if (Array.isArray(matchesRes)) {
          setMatches(matchesRes);
        }
      } catch (e: any) {
        console.warn('Matches fetch note:', e?.message || e);
      }

      // 4. Fetch Team Statistics
      try {
        const statsRes = await TeamApi.getStatistics();
        if (statsRes && statsRes.statistics) {
          setTeamStats(statsRes.statistics);
        } else if (statsRes) {
          setTeamStats(statsRes);
        }
      } catch (e: any) {
        console.warn('Team stats fetch note:', e?.message || e);
      }

      // 5. Fetch Player Statistics
      try {
        const playerStatsRes = await TeamApi.getPlayerStatistics();
        if (playerStatsRes && playerStatsRes.statistics) {
          setPlayerStats(playerStatsRes.statistics);
        } else if (Array.isArray(playerStatsRes)) {
          setPlayerStats(playerStatsRes);
        }
      } catch (e: any) {
        console.warn('Player stats fetch note:', e?.message || e);
      }

      // 6. Fetch Notifications
      try {
        const notifRes = await TeamApi.getNotifications();
        if (notifRes && notifRes.notifications) {
          setNotifications(notifRes.notifications);
        } else if (Array.isArray(notifRes)) {
          setNotifications(notifRes);
        }
      } catch (e: any) {
        console.warn('Notifications fetch note:', e?.message || e);
      }

      // 7. Fetch Tournaments and Team Registrations
      try {
        const [tourRes, myRegRes] = await Promise.all([
          TeamApi.getTournaments().catch(() => ({ tournaments: [] })),
          TeamApi.getMyRegistrations().catch(() => ({ registrations: [] }))
        ]);
        if (tourRes && (tourRes.tournaments || tourRes.data)) {
          setTournaments(tourRes.tournaments || tourRes.data || []);
        }
        if (myRegRes && (myRegRes.registrations || myRegRes.data)) {
          setMyRegistrations(myRegRes.registrations || myRegRes.data || []);
        }
      } catch (e: any) {
        console.warn('Tournaments fetch note:', e?.message || e);
      }
    } catch (err: any) {
      console.error('Failed to load team data:', err);
      setErrorMessage(err?.message || 'Failed to load team data. Please check connection.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const handleOpenRegisterModal = (tour: any) => {
    setSelectedTournamentForReg(tour);
    setRegNotes('');
    setIsRegisterModalOpen(true);
  };

  const handleConfirmRegistration = async () => {
    if (!selectedTournamentForReg) return;
    setIsSubmittingReg(true);
    try {
      await TeamApi.registerForTournament(selectedTournamentForReg.id || selectedTournamentForReg._id, {
        notes: regNotes.trim()
      });
      setIsRegisterModalOpen(false);
      setSelectedTournamentForReg(null);
      setRegNotes('');
      Alert.alert(
        'Registration Submitted! 🏆',
        `Your application for '${selectedTournamentForReg.name}' has been successfully submitted to the Apex Council. Status is currently Pending Approval.`
      );
      // Refresh tournaments & my registrations
      const [tourRes, myRegRes] = await Promise.all([
        TeamApi.getTournaments(),
        TeamApi.getMyRegistrations()
      ]);
      setTournaments(tourRes.tournaments || tourRes.data || []);
      setMyRegistrations(myRegRes.registrations || myRegRes.data || []);
      setTournamentSubTab('my_registrations');
    } catch (err: any) {
      showError('Registration Failed', err.message || 'Unable to register team for tournament.');
    } finally {
      setIsSubmittingReg(false);
    }
  };

  useEffect(() => {
    const user = getCurrentUser();
    if (!user) {
      if (onExit) onExit();
      return;
    }
    const role = (user.role || '').toUpperCase();
    if (role !== 'TEAM' && role !== 'COACH' && role !== 'ADMIN') {
      if (onExit) onExit();
      return;
    }
    loadTeamData();
  }, [onExit]);

  // Periodic Live Match Polling (auto-updates score every 3 seconds for active matches)
  useEffect(() => {
    const hasLiveMatch = matches.some((m: any) => m.status === 'LIVE' || m.status === 'INNINGS_BREAK');
    if (!hasLiveMatch && !selectedScorecardMatchId) return;

    const timer = setInterval(() => {
      TeamApi.getMatches()
        .then((res: any) => {
          if (res?.matches) setMatches(res.matches);
        })
        .catch(() => {});

      if (selectedScorecardMatchId) {
        TeamApi.getScorecard(selectedScorecardMatchId)
          .then((res: any) => {
            const raw = res?.scorecard || res?.data || res;
            if (raw) setScorecardData(raw);
          })
          .catch(() => {});
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [matches, selectedScorecardMatchId]);

  // Resolve full URI for team photo / logo (handles base64 data URLs, absolute URLs, relative upload paths)
  const resolvePhotoUrl = (photoUri?: string | null): string | null => {
    return resolveImageUrl(photoUri);
  };

  // Open Interactive Photo Crop Modal
  const openCropModal = (imageUri: string) => {
    if (!imageUri) return;
    if (Platform.OS === 'web') {
      const img = new (window as any).Image();
      img.onload = () => {
        setImageNaturalDimensions({
          width: img.naturalWidth || 300,
          height: img.naturalHeight || 300
        });
        setCropZoom(1);
        setCropPan({ x: 0, y: 0 });
        setCropRotation(0);
        setRawImageToCrop(imageUri);
        setIsCropModalVisible(true);
      };
      img.src = imageUri;
    } else {
      Image.getSize(
        imageUri,
        (w, h) => {
          setImageNaturalDimensions({ width: w, height: h });
          setCropZoom(1);
          setCropPan({ x: 0, y: 0 });
          setCropRotation(0);
          setRawImageToCrop(imageUri);
          setIsCropModalVisible(true);
        },
        () => {
          setImageNaturalDimensions({ width: 300, height: 300 });
          setCropZoom(1);
          setCropPan({ x: 0, y: 0 });
          setCropRotation(0);
          setRawImageToCrop(imageUri);
          setIsCropModalVisible(true);
        }
      );
    }
  };

  const handleResetCrop = () => {
    setCropZoom(1);
    setCropPan({ x: 0, y: 0 });
    setCropRotation(0);
  };

  const handleCloseCropModal = () => {
    setIsCropModalVisible(false);
    setRawImageToCrop(null);
  };

  const handleApplyCrop = async () => {
    if (!rawImageToCrop) return;
    setIsCropping(true);

    try {
      if (Platform.OS === 'web') {
        const img = new (window as any).Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = rawImageToCrop;
        });

        const CROP_APERTURE = 240;
        const OUTPUT_SIZE = 300;
        const canvas = document.createElement('canvas');
        canvas.width = OUTPUT_SIZE;
        canvas.height = OUTPUT_SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Could not initialize canvas context');

        const ratio = OUTPUT_SIZE / CROP_APERTURE;
        const baseScale = Math.max(
          CROP_APERTURE / (img.naturalWidth || 1),
          CROP_APERTURE / (img.naturalHeight || 1)
        );

        ctx.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

        ctx.translate(
          OUTPUT_SIZE / 2 + cropPan.x * ratio,
          OUTPUT_SIZE / 2 + cropPan.y * ratio
        );

        ctx.rotate((cropRotation * Math.PI) / 180);

        const drawW = img.naturalWidth * baseScale * cropZoom * ratio;
        const drawH = img.naturalHeight * baseScale * cropZoom * ratio;
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

        const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.88);
        setEditPhoto(croppedDataUrl);
        setIsCropModalVisible(false);
        setRawImageToCrop(null);
        setProfileFeedback({
          message: 'Team logo cropped successfully! Click "Save Changes" to store directly in DB.',
          type: 'success'
        });
      } else {
        setEditPhoto(rawImageToCrop);
        setIsCropModalVisible(false);
        setRawImageToCrop(null);
        setProfileFeedback({
          message: 'Team logo selected! Click "Save Changes" to store directly in DB.',
          type: 'success'
        });
      }
    } catch (err: any) {
      console.error('Error cropping image:', err);
      Alert.alert('Crop Error', 'Failed to crop team logo. Please try again.');
    } finally {
      setIsCropping(false);
    }
  };

  const CERTIFICATION_PRESETS = [
    'BCCI / TNCA Level 1 Certified',
    'BCCI / TNCA Level 2 Certified',
    'BCCI / TNCA Level 3 Certified',
    'District / Club Certified Coach'
  ];

  const handleOpenEditProfile = () => {
    setEditCoachName(profile?.coachName || profile?.coach_name || user?.name || '');
    const rawPhone = String(profile?.coachPhone || profile?.coach_phone || user?.mobile || '');
    const digitsOnly = rawPhone.replace(/\D/g, '');
    setEditCoachPhone(digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly);
    setEditPhoto(profile?.photo || profile?.logo || profile?.image_path || null);
    setProfileFeedback(null);
    setIsEditProfileVisible(true);
  };

  const isLogoLocked = profile?.canChangeLogo === false;
  const nextLogoDateLabel = profile?.nextLogoChangeAt
    ? new Date(profile.nextLogoChangeAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '';

  const getPreviewNextMonthLabel = () => {
    const d = new Date();
    const targetMonth = d.getMonth() + 1;
    d.setMonth(targetMonth);
    if (d.getMonth() !== targetMonth % 12) {
      d.setDate(0);
    }
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const handleRequestPickLogo = () => {
    if (isLogoLocked) {
      const msg = nextLogoDateLabel
        ? `Team logo can only be changed once a month. Next change allowed on ${nextLogoDateLabel}. You can still delete your current logo.`
        : 'Team logo can only be changed once a month. You can still delete your current logo.';
      setProfileFeedback({ message: msg, type: 'error' });
      return;
    }
    setShowLogoNoteModal(true);
  };

  const handleDeleteTeamLogo = async () => {
    const savedLogo = profile?.photo || profile?.logo || profile?.image_path || null;
    if (!savedLogo) {
      setEditPhoto(null);
      return;
    }
    setProfileFeedback(null);
    setIsDeletingLogo(true);
    try {
      const res = await TeamApi.updateProfile({ photo: null, logo: null, image_path: null });
      const savedObj = res?.profile || res?.team || {};
      setEditPhoto(null);
      setProfile((prev: any) => ({
        ...prev,
        ...savedObj,
        photo: null,
        logo: null,
        image_path: null
      }));
      setProfileFeedback({
        message: isLogoLocked && nextLogoDateLabel
          ? `✓ Team logo deleted. Next logo upload allowed on ${nextLogoDateLabel}.`
          : '✓ Team logo deleted successfully.',
        type: 'success'
      });
    } catch (err: any) {
      setProfileFeedback({ message: err?.message || 'Failed to delete team logo.', type: 'error' });
    } finally {
      setIsDeletingLogo(false);
    }
  };

  const handleTakePhoto = async () => {
    if (Platform.OS === 'web') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.setAttribute('capture', 'environment');
      input.onchange = (e: any) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          const raw = ev.target?.result as string;
          if (raw) openCropModal(raw);
        };
        reader.readAsDataURL(file);
      };
      input.click();
      return;
    }
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Camera Permission Required', 'Please allow camera access to take a photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: false,
      quality: 0.9,
      base64: true
    });
    if (!result.canceled && result.assets?.[0]) {
      const asset = result.assets[0];
      const uri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
      openCropModal(uri);
    }
  };

  const handlePickPhoto = async () => {
    if (Platform.OS === 'web') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = (e: any) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          const raw = ev.target?.result as string;
          if (raw) openCropModal(raw);
        };
        reader.readAsDataURL(file);
      };
      input.click();
      return;
    }
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Please allow photo library access to upload a team logo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.9,
      base64: true
    });
    if (!result.canceled && result.assets?.[0]) {
      const asset = result.assets[0];
      const uri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
      openCropModal(uri);
    }
  };

  // Save Profile Updates (Safe fields + Direct DB Logo/Photo storage)
  const handleSaveProfile = async () => {
    setProfileFeedback(null);

    const cleanInchargeName = editCoachName.trim();
    if (!cleanInchargeName || cleanInchargeName.length < 2) {
      setProfileFeedback({ message: 'Please enter a valid Team Incharge Name (at least 2 characters).', type: 'error' });
      return;
    }

    const cleanPhone = editCoachPhone.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanPhone)) {
      setProfileFeedback({ message: 'Please enter a valid 10-digit mobile number (numbers only).', type: 'error' });
      return;
    }

    setIsSavingProfile(true);

    try {
      const updates = {
        coachName: cleanInchargeName,
        coachPhone: cleanPhone,
        photo: editPhoto,
        logo: editPhoto,
        image_path: editPhoto
      };

      const res = await TeamApi.updateProfile(updates);
      const savedObj = res?.profile || res?.team || updates;
      setProfile((prev: any) => ({
        ...prev,
        ...savedObj,
        coachName: savedObj.coachName || savedObj.coach_name || cleanInchargeName,
        photo: editPhoto,
        logo: editPhoto,
        image_path: editPhoto
      }));
      setProfileFeedback({ message: '✓ Team Profile & Logo stored directly in DB!', type: 'success' });
      setTimeout(() => {
        setIsEditProfileVisible(false);
        setProfileFeedback(null);
      }, 1200);
    } catch (err: any) {
      setProfileFeedback({ message: err?.message || 'Failed to update profile.', type: 'error' });
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Open Scorecard Modal
  const handleOpenScorecard = async (matchId: string, silent = false) => {
    setSelectedScorecardMatchId(matchId);
    if (!silent) {
      setIsLoadingScorecard(true);
      setScorecardData(null);
      setActiveInningsTab(0);
    }

    try {
      const res = await TeamApi.getScorecard(matchId);
      const raw = res?.scorecard || res?.data || res;
      if (raw) {
        setScorecardData(raw);
      }
    } catch (err: any) {
      if (!silent) {
        showError('Scorecard Error', err?.message || 'Could not retrieve match scorecard.');
      }
    } finally {
      if (!silent) {
        setIsLoadingScorecard(false);
      }
    }
  };

  // Auto-refresh Live Match Scorecard every 4 seconds while modal is open
  useEffect(() => {
    const matchStatus = (scorecardData?.status || scorecardData?.match?.status || '').toUpperCase();
    if (!selectedScorecardMatchId || matchStatus !== 'LIVE') return;
    const interval = setInterval(() => {
      handleOpenScorecard(selectedScorecardMatchId, true);
    }, 4000);
    return () => clearInterval(interval);
  }, [selectedScorecardMatchId, scorecardData?.status, scorecardData?.match?.status]);

  // Mark notification read
  const handleMarkNotifRead = async (id: string) => {
    try {
      await TeamApi.markNotificationRead(id);
      setNotifications(prev =>
        prev.map(n => (n.id === id || n._id === id ? { ...n, isRead: true } : n))
      );
    } catch (e) {
      // optimistic update
      setNotifications(prev =>
        prev.map(n => (n.id === id || n._id === id ? { ...n, isRead: true } : n))
      );
    }
  };

  // Resolved display metadata
  const user = getCurrentUser() || initialParams?.user;
  const teamName =
    profile?.teamName ||
    profile?.team_name ||
    initialParams?.team?.teamName ||
    initialParams?.team?.name ||
    user?.teamName ||
    'Virudhunagar Spartans';
  const teamId =
    profile?.teamId ||
    profile?.team_id ||
    initialParams?.team?.teamId ||
    initialParams?.teamId ||
    user?.teamId ||
    'TM-01';
  const coachName =
    profile?.coachName ||
    profile?.coach_name ||
    user?.name ||
    'Head Coach';
  const coachEmail =
    profile?.coachEmail ||
    profile?.coach_email ||
    initialParams?.coachEmail ||
    user?.email ||
    'coach@cfvd.org';
  const status =
    profile?.approvalStatus ||
    profile?.status ||
    'Approved';
  const division =
    profile?.division ||
    'Virudhunagar 1st Division League 2026';
  const captain =
    profile?.captain ||
    '';
  const viceCaptain =
    profile?.viceCaptain ||
    profile?.vice_captain ||
    '';
  const homeGround =
    profile?.homeGround ||
    profile?.home_ground ||
    'Kamarajar Stadium Sports Complex, Virudhunagar';
  const certification =
    profile?.certification ||
    'BCCI / TNCA Level 2 Certified';
  const coachPhone =
    profile?.coachPhone ||
    profile?.coach_phone ||
    '+91 94431 23456';
  const displayTeamId = String(teamId || '').replace(/VRD/gi, 'CFVD');
  const certNumber =
    profile?.approvalCert ||
    `CFVD-TM-${teamId.replace(/[^0-9]/g, '') || '1001'}`;

  // Filtered matches
  const filteredMatches = useMemo(() => {
    return matches.filter(m => {
      if (matchFilter === 'ALL') return true;
      const statusUpper = (m.status || '').toUpperCase();
      if (matchFilter === 'POSTPONED') return statusUpper === 'POSTPONED' || m.isPostponed;
      return statusUpper === matchFilter;
    });
  }, [matches, matchFilter]);

  // Upcoming matches for Schedule tab and Overview KPI
  const upcomingMatches = useMemo(() => {
    return matches.filter(m => {
      const statusUpper = (m.status || 'SCHEDULED').toUpperCase();
      return statusUpper === 'SCHEDULED' || statusUpper === 'UPCOMING' || statusUpper === 'LIVE';
    });
  }, [matches]);

  // Allocation pending count
  const allocationPendingMatches = useMemo(() => {
    return upcomingMatches.filter(m => m.myAllocationStatus !== 'SUBMITTED');
  }, [upcomingMatches]);

  // Postponed matches involving this team
  const postponedMatches = useMemo(() => {
    return matches.filter(m => {
      const statusUpper = (m.status || '').toUpperCase();
      return statusUpper === 'POSTPONED' || m.isPostponed;
    });
  }, [matches]);

  // Filtered squad
  const filteredSquad = useMemo(() => {
    return squad.filter(p => {
      if (squadRoleFilter !== 'ALL') {
        const r = (p.role || '').toUpperCase();
        if (squadRoleFilter === 'BATTER' && !r.includes('BAT')) return false;
        if (squadRoleFilter === 'BOWLER' && !r.includes('BOWL')) return false;
        if (squadRoleFilter === 'ALL_ROUNDER' && !r.includes('ALL') && !r.includes('ROUND')) return false;
        if (squadRoleFilter === 'KEEPER' && !r.includes('KEEP') && !r.includes('WK')) return false;
      }
      if (!squadSearchQuery.trim()) return true;
      const q = squadSearchQuery.trim().toLowerCase();
      return (
        (p.name || '').toLowerCase().includes(q) ||
        String(p.associationPlayerId || '').toLowerCase().includes(q) ||
        String(p.playerId || p.player_id || p.id || '').toLowerCase().includes(q) ||
        (p.role || '').toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q) ||
        String(p.jersey || p.jerseyNumber || p.jersey_number || '').toLowerCase().includes(q)
      );
    });
  }, [squad, squadSearchQuery, squadRoleFilter]);

  useEffect(() => {
    setSquadPage(1);
  }, [squadSearchQuery, squadRoleFilter]);

  const totalSquadPages = Math.max(1, Math.ceil(filteredSquad.length / SQUAD_PAGE_SIZE));
  const safeSquadPage = Math.min(squadPage, totalSquadPages);
  const paginatedSquad = useMemo(() => {
    const start = (safeSquadPage - 1) * SQUAD_PAGE_SIZE;
    return filteredSquad.slice(start, start + SQUAD_PAGE_SIZE);
  }, [filteredSquad, safeSquadPage]);

  // Squad role counts
  const batterCount = squad.filter(p => (p.role || '').toUpperCase().includes('BAT')).length;
  const bowlerCount = squad.filter(p => (p.role || '').toUpperCase().includes('BOWL')).length;
  const allRounderCount = squad.filter(p => (p.role || '').toUpperCase().includes('ROUND')).length;
  const keeperCount = squad.filter(p => (p.role || '').toUpperCase().includes('KEEP')).length;

  const getPageTitle = (tab: TabType) => {
    switch (tab) {
      case 'overview': return '⚡ Team Command Dashboard';
      case 'team': return '🛡️ Official Club & Team Registration';
      case 'squad': return '👥 Official Team Squad Roster';
      case 'tournaments': return '🏆 Tournament & Championship Directory';
      case 'allocation': return '📋 Match Squad & Playing XI Allocation';
      case 'schedule': return '📅 Match Fixtures & Official Schedule';
      case 'matches': return '🏏 Match Results & Live Encounters';
      case 'postponed': return '⏸️ Postponed Matches';
      case 'scorecard': return '📊 Official Match Scorecard Viewer';
      case 'statistics': return '📈 Team & Player Performance Statistics';
      case 'notifications': return '🔔 Association Notices & Circulars';
      case 'profile': return '👤 Team Manager Profile & Settings';
      default: return 'Team Portal';
    }
  };

  const getPageSubtitle = (tab: TabType) => {
    switch (tab) {
      case 'overview': return `Live operational snapshot for ${teamName} • Division: ${division}`;
      case 'team': return `Official certification and administrative records for Team ID: ${displayTeamId}`;
      case 'squad': return `Verified 15-member player lineup registered with the District Cricket Association`;
      case 'tournaments': return `Register your team for district championships and monitor Apex Council approval status`;
      case 'allocation': return `Select and lock your 11 Playing XI players and substitutes before match toss`;
      case 'schedule': return `Upcoming association fixtures, ground venues, and reporting times`;
      case 'matches': return `Filter by LIVE, SCHEDULED, POSTPONED, and COMPLETED league encounters`;
      case 'postponed': return `Official fixtures involving ${teamName} that have been postponed or are awaiting rescheduling`;
      case 'scorecard': return `Complete ball-by-ball innings records, batting totals, and bowling analyses`;
      case 'statistics': return `Real match-derived averages, win rates, and individual player milestones`;
      case 'notifications': return `Official association communications, bulletins, and administrative advisories`;
      case 'profile': return `Manage permitted team manager contact information, home ground, and captaincy`;
      default: return '';
    }
  };

  // ── Player Add/Edit Handlers (Registration-Style Dynamic) ──────────────
  const handleRoleChange = (newRole: string) => {
    setPlayerForm((prev) => {
      let arm = prev.bowlingArm || 'Right-arm';
      let cat = prev.bowlingCategory || 'Fast Bowler';
      let style = prev.bowlingStyle;

      if (newRole === 'Bowler') {
        cat = 'Fast Bowler';
        style = SQUAD_BOWLING_ACTIONS_MAP[arm]?.[cat]?.[0] || 'Right-Arm Fast';
      } else if (newRole === 'All-Rounder') {
        cat = 'Medium Pacer';
        style = SQUAD_BOWLING_ACTIONS_MAP[arm]?.[cat]?.[0] || 'Right-Arm Medium Pace';
      } else {
        style = 'None';
      }

      return {
        ...prev,
        role: newRole,
        bowlingArm: arm,
        bowlingCategory: cat,
        bowlingStyle: style
      };
    });
  };

  const handleBowlingArmChange = (newArm: string) => {
    setPlayerForm((prev) => {
      const validOpts = SQUAD_BOWLING_ACTIONS_MAP[newArm]?.[prev.bowlingCategory] || ['Right-Arm Fast'];
      const style = validOpts.includes(prev.bowlingStyle) ? prev.bowlingStyle : validOpts[0];
      return {
        ...prev,
        bowlingArm: newArm,
        bowlingStyle: style
      };
    });
  };

  const handleBowlingCategoryChange = (newCat: string) => {
    setPlayerForm((prev) => {
      const validOpts = SQUAD_BOWLING_ACTIONS_MAP[prev.bowlingArm]?.[newCat] || ['Right-Arm Fast'];
      const style = validOpts.includes(prev.bowlingStyle) ? prev.bowlingStyle : validOpts[0];
      return {
        ...prev,
        bowlingCategory: newCat,
        bowlingStyle: style
      };
    });
  };

  const openAddPlayerModal = () => {
    setPlayerForm({
      name: '',
      email: '',
      role: 'Batsman',
      jerseyNumber: '',
      battingStyle: 'Right-Handed Batsman',
      bowlingArm: 'Right-arm',
      bowlingCategory: 'Fast Bowler',
      bowlingStyle: 'None',
      mobile: ''
    });
    setPlayerFormFeedback(null);
    setPlayerSearchQueryInput('');
    setIsSearchingPlayerLookup(false);
    setPlayerSearchResults([]);
    setPlayerDropdownOpen(false);
    setPlayerLookupStatus('idle');
    setPlayerLookupError(null);
    setSelectedLookupEmail('');
    setVerifiedLookupPlayer(null);
    setAddPlayerModalVisible(true);
  };

  const openEditPlayerModal = (player: any) => {
    setEditingPlayer(player);
    const r = player.role || 'Batsman';
    const batting = player.battingStyle || player.batting || player.batting_style || 'Right-Handed Batsman';
    const bowling = player.bowlingStyle || player.bowling || player.bowling_style || 'None';

    let arm = 'Right-arm';
    let cat = 'Medium Pacer';
    if (String(bowling).toLowerCase().includes('left')) arm = 'Left-arm';
    if (String(bowling).toLowerCase().includes('spin') || String(bowling).toLowerCase().includes('break')) {
      cat = 'Spin Bowler';
    } else if (String(bowling).toLowerCase().includes('fast')) {
      cat = 'Fast Bowler';
    }

    setPlayerForm({
      name: player.name || '',
      email: player.email || '',
      role: r,
      jerseyNumber: String(player.jerseyNumber || player.jersey || player.jersey_number || ''),
      battingStyle: batting,
      bowlingArm: arm,
      bowlingCategory: cat,
      bowlingStyle: bowling,
      mobile: player.mobile || player.phone || ''
    });
    setPlayerFormFeedback(null);
    setEditPlayerModalVisible(true);
  };

  const validatePlayerForm = (): string | null => {
    const cleanName = playerForm.name.trim();
    if (!cleanName || cleanName.length < 2) {
      return 'Full Name must be at least 2 characters.';
    }
    if (!/^[A-Za-z][A-Za-z\s.'-]{1,}$/.test(cleanName)) {
      return 'Full Name should contain only letters, spaces, and dots.';
    }
    const cleanEmail = playerForm.email.trim().toLowerCase();
    if (!cleanEmail || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(cleanEmail)) {
      return 'Please enter a valid email address (e.g. ravi@gmail.com).';
    }
    const cleanMobile = playerForm.mobile.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanMobile)) {
      return 'Please enter a valid 10-digit mobile number (numbers only).';
    }
    if (playerForm.jerseyNumber.trim()) {
      const jNum = Number(playerForm.jerseyNumber.trim());
      if (!Number.isInteger(jNum) || jNum < 1 || jNum > 999) {
        return 'Jersey Number must be between 1 and 999.';
      }
      const duplicatePlayer = squad.find((p: any) => {
        const existingJ = Number(p.jerseyNumber ?? p.jersey ?? p.jersey_number);
        const isSamePlayer = editingPlayer && editPlayerModalVisible && (p.id === editingPlayer.id || p.playerId === editingPlayer.playerId);
        return !isSamePlayer && existingJ === jNum;
      });
      if (duplicatePlayer) {
        return `Jersey #${jNum} is already assigned to ${duplicatePlayer.name || 'another player'} in this team.`;
      }
    }
    return null;
  };

  const handleSaveNewPlayer = async () => {
    const cleanMobile = playerForm.mobile.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanMobile)) {
      setPlayerFormFeedback({ message: 'Please enter a valid 10-digit phone number.', type: 'error' });
      return;
    }
    setIsSavingPlayer(true);
    setPlayerFormFeedback(null);
    try {
      await TeamApi.addPlayer({
        mobile: cleanMobile,
        phone: cleanMobile
      });
      setPlayerFormFeedback({ message: 'Player added successfully!', type: 'success' });
      const squadRes = await TeamApi.getSquad();
      if (squadRes && squadRes.squad) setSquad(squadRes.squad);
      else if (Array.isArray(squadRes)) setSquad(squadRes);
      setTimeout(() => setAddPlayerModalVisible(false), 1000);
    } catch (err: any) {
      setPlayerFormFeedback({ message: err.message || 'This player is not registered', type: 'error' });
    } finally {
      setIsSavingPlayer(false);
    }
  };

  const handleUpdatePlayer = async () => {
    if (!editingPlayer) return;
    const validationError = validatePlayerForm();
    if (validationError) {
      setPlayerFormFeedback({ message: validationError, type: 'error' });
      return;
    }
    setIsSavingPlayer(true);
    setPlayerFormFeedback(null);
    try {
      const playerId = editingPlayer.id || String(editingPlayer._id);
      const finalBowling = (playerForm.role === 'Bowler' || playerForm.role === 'All-Rounder')
        ? playerForm.bowlingStyle
        : (playerForm.bowlingStyle || 'None');

      await TeamApi.updatePlayer(playerId, {
        name: playerForm.name.trim(),
        email: playerForm.email.trim().toLowerCase(),
        role: playerForm.role,
        jerseyNumber: playerForm.jerseyNumber ? Number(playerForm.jerseyNumber) : undefined,
        battingStyle: playerForm.battingStyle,
        bowlingStyle: finalBowling,
        mobile: playerForm.mobile.replace(/\D/g, '')
      });
      setPlayerFormFeedback({ message: 'Player updated successfully!', type: 'success' });
      const squadRes = await TeamApi.getSquad();
      if (squadRes && squadRes.squad) setSquad(squadRes.squad);
      else if (Array.isArray(squadRes)) setSquad(squadRes);
      setTimeout(() => setEditPlayerModalVisible(false), 1000);
    } catch (err: any) {
      setPlayerFormFeedback({ message: err.message || 'Failed to update player.', type: 'error' });
    } finally {
      setIsSavingPlayer(false);
    }
  };

  const handleDeletePlayer = async (player?: any) => {
    const target = player || editingPlayer;
    if (!target) return;
    const playerId = target.id || String(target._id);
    const playerName = target.name || 'this player';
    
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && !window.confirm(`Are you sure you want to remove "${playerName}" from the squad?`)) {
        return;
      }
    }

    setIsSavingPlayer(true);
    try {
      await TeamApi.deletePlayer(playerId);
      const squadRes = await TeamApi.getSquad();
      if (squadRes && squadRes.squad) setSquad(squadRes.squad);
      else if (Array.isArray(squadRes)) setSquad(squadRes);
      setEditPlayerModalVisible(false);
    } catch (err: any) {
      if (setPlayerFormFeedback) {
        setPlayerFormFeedback({ message: err.message || 'Failed to delete player.', type: 'error' });
      } else {
        Alert.alert('Error', err.message || 'Failed to delete player.');
      }
    } finally {
      setIsSavingPlayer(false);
    }
  };

  // ── Registration-Style Form Select Field (Web & Mobile Hybrid) ─────────
  const FormSelectField = ({
    label,
    value,
    options,
    onSelect,
    required,
    placeholder = 'Select...'
  }: {
    label: string;
    value: string;
    options: string[];
    onSelect: (val: string) => void;
    required?: boolean;
    placeholder?: string;
  }) => {
    if (Platform.OS === 'web') {
      return (
        <View style={{ marginTop: 12, marginBottom: 4 }}>
          <Text style={styles.playerFormLabel}>
            {label} {required && <Text style={{ color: '#ef4444' }}>*</Text>}
          </Text>
          <View style={styles.selectWrapperWeb}>
            {React.createElement(
              'select',
              {
                value: value || '',
                onChange: (e: any) => onSelect(e.target.value),
                style: {
                  width: '100%',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: 8,
                  padding: '11px 14px',
                  paddingRight: '36px',
                  fontSize: 13,
                  color: value ? '#0f172a' : '#64748b',
                  outlineStyle: 'none' as any,
                  cursor: 'pointer',
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  fontFamily: 'inherit',
                  fontWeight: '500'
                }
              },
              React.createElement('option', { value: '', disabled: true }, placeholder),
              options.map((opt) =>
                React.createElement('option', { key: opt, value: opt, style: { color: '#0f172a' } }, opt)
              )
            )}
            <View style={styles.selectChevronWeb} pointerEvents="none">
              <Text style={{ color: '#64748b', fontSize: 13, fontWeight: 'bold' }}>▾</Text>
            </View>
          </View>
        </View>
      );
    }

    return (
      <View style={{ marginTop: 12, marginBottom: 4 }}>
        <Text style={styles.playerFormLabel}>
          {label} {required && <Text style={{ color: '#ef4444' }}>*</Text>}
        </Text>
        <TouchableOpacity
          style={styles.dropdownSelectBox}
          activeOpacity={0.7}
          onPress={() =>
            setPickerModalState({
              visible: true,
              title: `Select ${label.replace(' *', '')}`,
              options,
              selectedValue: value,
              onSelect
            })
          }
        >
          <Text style={[styles.dropdownSelectText, !value && { color: '#94a3b8' }]} numberOfLines={1}>
            {value || placeholder}
          </Text>
          <Text style={styles.dropdownSelectChevron}>▾</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderPlayerFormFields = (mode: 'add' | 'edit' = 'edit') => {
    const isAdding = mode === 'add';
    if (isAdding) {
      return (
        <View>
          <Text style={styles.playerFormLabel}>
            Phone Number * (10 Digits)
          </Text>
          <TextInput
            style={styles.playerFormInput}
            placeholder="Enter 10-digit registered player phone number"
            placeholderTextColor="#94a3b8"
            keyboardType="phone-pad"
            maxLength={10}
            value={playerForm.mobile}
            onChangeText={(v) => {
              setPlayerForm((f) => ({ ...f, mobile: v.replace(/\D/g, '').slice(0, 10) }));
              if (playerFormFeedback) setPlayerFormFeedback(null);
            }}
          />
          <Text style={{ fontSize: 11.5, color: '#64748b', marginTop: 6 }}>
            Only players registered and approved by Admin can be added using their phone number.
          </Text>
        </View>
      );
    }
    const isBowlerOrAllRounder = playerForm.role === 'Bowler' || playerForm.role === 'All-Rounder';
    const validBowlingActions = SQUAD_BOWLING_ACTIONS_MAP[playerForm.bowlingArm]?.[playerForm.bowlingCategory] || [
      'Right-Arm Fast'
    ];

    return (
      <View>
        {/* Search Player by Full Name, Email, or Association ID */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <Text style={[styles.playerFormLabel, { marginBottom: 0 }]}>
            {isAdding ? 'Search Player (Name, Email, or Association ID)' : 'Email Address'} <Text style={{ color: '#ef4444' }}>*</Text>
          </Text>
          {isAdding && playerLookupStatus === 'ready' && verifiedLookupPlayer ? (
            <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 }}>
              <Text style={{ fontSize: 10, fontWeight: '800', color: '#166534' }}>
                ✓ Retrieved from registered account
              </Text>
            </View>
          ) : null}
        </View>
        <View style={{ position: 'relative', zIndex: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TextInput
              style={[
                styles.playerFormInput,
                { flex: 1, paddingRight: 36 },
                isAdding && playerLookupStatus === 'ready' && { borderColor: '#16a34a', backgroundColor: '#f0fdf4' },
                isAdding && (playerLookupStatus === 'not_found' || playerLookupStatus === 'not_verified' || playerLookupStatus === 'duplicate') && { borderColor: '#dc2626', backgroundColor: '#fef2f2' }
              ]}
              placeholder={isAdding ? 'Type Name, Email, or Association ID (e.g. 26CAVD001)' : 'Player email'}
              placeholderTextColor="#94a3b8"
              keyboardType={isAdding ? 'default' : 'email-address'}
              autoCapitalize="none"
              editable={isAdding || !editPlayerModalVisible}
              value={isAdding ? playerSearchQueryInput : playerForm.email}
              onChangeText={(v) => {
                if (!isAdding) {
                  setPlayerForm((f) => ({ ...f, email: v.replace(/\s+/g, '').toLowerCase() }));
                  return;
                }
                setPlayerSearchQueryInput(v);
                const clean = v.trim().toLowerCase();
                setPlayerForm((f) => ({ ...f, email: clean.includes('@') ? clean : '' }));
                setSelectedLookupEmail('');
                setVerifiedLookupPlayer(null);
                setPlayerLookupStatus('idle');
                setPlayerLookupError(null);
              }}
              onBlur={() => {
                if (isAdding && playerSearchQueryInput.trim()) {
                  setTimeout(() => setPlayerDropdownOpen(false), 180);
                  const trimmed = playerSearchQueryInput.trim();
                  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) || /^\d{2}CAVD\d{3,}$/i.test(trimmed)) {
                    verifyAndAutoFillPlayer(
                      /^\d{2}CAVD\d{3,}$/i.test(trimmed)
                        ? { associationPlayerId: trimmed.toUpperCase() }
                        : { email: trimmed.toLowerCase() }
                    );
                  }
                }
              }}
            />
            {isAdding && playerSearchQueryInput.length > 0 && (
              <TouchableOpacity
                onPress={() => {
                  setPlayerForm((f) => ({
                    ...f,
                    email: '',
                    name: '',
                    mobile: '',
                    role: 'Batsman',
                    battingStyle: 'Right-Handed Batsman',
                    bowlingStyle: 'None'
                  }));
                  setPlayerSearchQueryInput('');
                  setIsSearchingPlayerLookup(false);
                  setSelectedLookupEmail('');
                  setVerifiedLookupPlayer(null);
                  setPlayerLookupStatus('idle');
                  setPlayerLookupError(null);
                  setPlayerSearchResults([]);
                  setPlayerSearchDone(false);
                  setPlayerDropdownOpen(false);
                }}
                style={{
                  position: 'absolute',
                  right: 10,
                  top: 8,
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  backgroundColor: '#e2e8f0',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#475569' }}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {isAdding && isSearchingPlayerLookup && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, marginBottom: 6 }}>
              <ActivityIndicator size="small" color="#1d4ed8" />
              <Text style={{ fontSize: 11.5, color: '#1d4ed8', fontWeight: '600' }}>
                Searching registered verified players...
              </Text>
            </View>
          )}

          {isAdding && !isSearchingPlayerLookup && playerDropdownOpen && playerSearchResults.length > 0 && (
            <ScrollView
              nestedScrollEnabled={true}
              style={{
                marginTop: 4,
                backgroundColor: '#ffffff',
                borderWidth: 1,
                borderColor: '#cbd5e1',
                borderRadius: 10,
                maxHeight: 240,
                marginBottom: 8
              }}
            >
              {playerSearchResults.map((item) => (
                <TouchableOpacity
                  key={item.id || item.email}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    borderBottomWidth: 1,
                    borderBottomColor: '#f1f5f9'
                  }}
                  onPress={() => {
                    setPlayerForm((f) => ({ ...f, email: item.email }));
                    setPlayerSearchQueryInput(item.email);
                    setPlayerDropdownOpen(false);
                    verifyAndAutoFillPlayer({
                      playerId: item.id,
                      email: item.email,
                      associationPlayerId: item.associationPlayerId
                    });
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <View style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      backgroundColor: '#eff6ff',
                      borderWidth: 1,
                      borderColor: '#bfdbfe',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden'
                    }}>
                      {item.photo ? (
                        <Image
                          source={{ uri: resolveImageUrl(item.photo) || item.photo }}
                          style={{ width: 36, height: 36, borderRadius: 18 }}
                          resizeMode="cover"
                        />
                      ) : (
                        <Text style={{ fontSize: 13, fontWeight: '800', color: '#1d4ed8' }}>
                          {String(item.name || item.email || 'P').charAt(0).toUpperCase()}
                        </Text>
                      )}
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                        <Text style={{ fontSize: 13, fontWeight: '800', color: '#0f172a' }} numberOfLines={1}>
                          {item.name || 'Registered Player'}
                        </Text>
                        {item.associationPlayerId ? (
                          <View style={{ backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fde68a', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5 }}>
                            <Text style={{ fontSize: 10, fontWeight: '800', color: '#92400e' }}>{item.associationPlayerId}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={{ fontSize: 11.5, color: '#475569' }} numberOfLines={1}>
                        {item.email}
                      </Text>
                      {item.existingTeam ? (
                        <Text style={{ fontSize: 10.5, fontWeight: '600', color: '#b45309' }} numberOfLines={1}>
                          Existing Team: {item.existingTeam}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, marginLeft: 8 }}>
                    <Text style={{ fontSize: 10, fontWeight: '800', color: '#15803d' }}>✓ VERIFIED</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
          {isAdding && !isSearchingPlayerLookup && playerSearchDone && playerSearchResults.length === 0 && playerSearchQueryInput.trim().length >= 2 && !selectedLookupEmail && playerLookupStatus === 'idle' ? (
            <View style={{ padding: 8, borderRadius: 6, backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', marginTop: 4, marginBottom: 8 }}>
              <Text style={{ fontSize: 11.5, fontWeight: '600', color: '#b91c1c' }}>
                No verified registered player found matching "{playerSearchQueryInput.trim()}". Player must register first.
              </Text>
            </View>
          ) : null}
          {isAdding && playerSearchDone && playerSearchResults.length === 0 && playerForm.email.trim().length >= 3 && !selectedLookupEmail && playerLookupStatus === 'idle' ? (
            <View style={{ padding: 8, borderRadius: 6, backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', marginTop: 4, marginBottom: 8 }}>
              <Text style={{ fontSize: 11.5, fontWeight: '600', color: '#b91c1c' }}>
                No registered verified player found for this email. Player must register first.
              </Text>
            </View>
          ) : null}
        </View>

        {isAdding && playerLookupStatus === 'searching' && (
          <Text style={{ fontSize: 11.5, color: '#1d4ed8', fontWeight: '600', marginBottom: 8 }}>
            🔍 Searching registered player account...
          </Text>
        )}
        {isAdding && playerLookupStatus === 'ready' && verifiedLookupPlayer && (
          <View style={{ padding: 10, borderRadius: 8, backgroundColor: '#dcfce7', borderWidth: 1, borderColor: '#86efac', marginBottom: 10, gap: 2 }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: '#15803d' }}>
              ✓ Selected: {verifiedLookupPlayer.name}
              {verifiedLookupPlayer.associationPlayerId ? ` (${verifiedLookupPlayer.associationPlayerId})` : ''}
            </Text>
            <Text style={{ fontSize: 11, fontWeight: '600', color: '#166534' }}>
              Email: {verifiedLookupPlayer.email} • DB ID: {verifiedLookupPlayer.id}
            </Text>
          </View>
        )}
        {isAdding && Boolean(playerLookupError) && (
          <View style={{ padding: 8, borderRadius: 6, backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', marginBottom: 10 }}>
            <Text style={{ fontSize: 11.5, fontWeight: '600', color: '#dc2626' }}>
              ⚠️ {playerLookupError}
            </Text>
          </View>
        )}

        {/* Full Name */}
        <Text style={styles.playerFormLabel}>Full Name {isAdding && verifiedLookupPlayer ? '(Verified)' : ''} <Text style={{ color: '#ef4444' }}>*</Text></Text>
        <TextInput
          style={[
            styles.playerFormInput,
            isAdding && verifiedLookupPlayer && { backgroundColor: '#f1f5f9', color: '#0f172a', fontWeight: '600' }
          ]}
          placeholder="Auto-filled from registered account"
          placeholderTextColor="#94a3b8"
          editable={!(isAdding && verifiedLookupPlayer)}
          value={playerForm.name}
          onChangeText={v => setPlayerForm(f => ({ ...f, name: v }))}
        />

        {/* Role Select */}
        <FormSelectField
          label="Playing Role"
          required
          value={playerForm.role}
          options={SQUAD_PLAYER_ROLES}
          onSelect={handleRoleChange}
        />

        {/* Jersey Number */}
        <Text style={styles.playerFormLabel}>Jersey Number</Text>
        <TextInput
          style={styles.playerFormInput}
          placeholder="e.g. 7"
          placeholderTextColor="#94a3b8"
          keyboardType="number-pad"
          maxLength={3}
          value={playerForm.jerseyNumber}
          onChangeText={v => setPlayerForm(f => ({ ...f, jerseyNumber: v.replace(/\D/g, '').slice(0, 3) }))}
        />

        {/* Batting Style Select */}
        <FormSelectField
          label="Batting Style"
          required
          value={playerForm.battingStyle}
          options={SQUAD_BATTING_STYLES}
          onSelect={v => setPlayerForm(f => ({ ...f, battingStyle: v }))}
        />

        {/* Dynamic Bowling Fields like Registration */}
        {isBowlerOrAllRounder ? (
          <View style={styles.dynamicBowlingBox}>
            <Text style={styles.dynamicBowlingTitle}>⚡ Bowling Specialization</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <FormSelectField
                  label="Bowling Arm"
                  value={playerForm.bowlingArm}
                  options={SQUAD_BOWLING_ARMS}
                  onSelect={handleBowlingArmChange}
                />
              </View>
              <View style={{ flex: 1 }}>
                <FormSelectField
                  label="Bowling Type"
                  value={playerForm.bowlingCategory}
                  options={SQUAD_BOWLING_CATEGORIES}
                  onSelect={handleBowlingCategoryChange}
                />
              </View>
            </View>
            <FormSelectField
              label="Bowling Action / Sub-Type"
              value={playerForm.bowlingStyle}
              options={validBowlingActions}
              onSelect={v => setPlayerForm(f => ({ ...f, bowlingStyle: v }))}
            />
          </View>
        ) : (
          <FormSelectField
            label="Bowling Style (Optional)"
            value={playerForm.bowlingStyle}
            options={SQUAD_ALL_BOWLING_STYLES}
            onSelect={v => setPlayerForm(f => ({ ...f, bowlingStyle: v }))}
          />
        )}

        {/* Mobile Number */}
        <Text style={styles.playerFormLabel}>Mobile Number <Text style={{ color: '#ef4444' }}>*</Text> (10 Digits)</Text>
        <TextInput
          style={styles.playerFormInput}
          placeholder="Enter 10-digit mobile number"
          placeholderTextColor="#94a3b8"
          keyboardType="number-pad"
          maxLength={10}
          value={playerForm.mobile}
          onChangeText={v => setPlayerForm(f => ({ ...f, mobile: v.replace(/\D/g, '').slice(0, 10) }))}
        />
      </View>
    );
  };

  // ── Playing XI & Match Allocation Handlers ───────────────────────────
  const handleSelectMatchForAllocation = (match: any) => {
    setSelectedMatchForAllocation(match);
    setAllocationFeedback(null);

    const existingXI: string[] = Array.isArray(match.myPlayingXI) ? [...match.myPlayingXI] : [];
    const existingSubs: string[] = Array.isArray(match.mySubstitutes) ? [...match.mySubstitutes] : [];
    const lineup: any[] = Array.isArray(match.myLineup) ? match.myLineup : [];

    setAllocatedPlayingXI(existingXI);
    setAllocatedSubstitutes(existingSubs);

    const lineupCap = lineup.find((l: any) => l.isCaptain || l.role === 'CAPTAIN')?.playerId;
    const squadCap = squad.find(p => p.name === profile?.captain)?.id || (existingXI[0] || '');
    setAllocatedCaptainId(lineupCap || squadCap || '');

    const lineupWk = lineup.find((l: any) => l.isKeeper || l.role === 'WICKET_KEEPER')?.playerId;
    const squadWk = squad.find(p => (p.role || '').toLowerCase().includes('keep'))?.id || '';
    setAllocatedKeeperId(lineupWk || squadWk || '');
  };

  useEffect(() => {
    if (!selectedMatchForAllocation && upcomingMatches.length > 0) {
      handleSelectMatchForAllocation(upcomingMatches[0]);
    } else if (selectedMatchForAllocation) {
      const fresh = matches.find(m => m.id === selectedMatchForAllocation.id);
      if (fresh) setSelectedMatchForAllocation(fresh);
    }
  }, [matches, upcomingMatches]);

  const togglePlayingXI = (playerId: string) => {
    setAllocationFeedback(null);
    if (allocatedPlayingXI.includes(playerId)) {
      setAllocatedPlayingXI(prev => prev.filter(id => id !== playerId));
      if (allocatedCaptainId === playerId) setAllocatedCaptainId('');
      if (allocatedKeeperId === playerId) setAllocatedKeeperId('');
    } else {
      if (allocatedPlayingXI.length >= 11) {
        setAllocationFeedback({
          message: 'Playing XI already has 11 players. Remove a player first before adding another.',
          type: 'error'
        });
        return;
      }
      setAllocatedSubstitutes(prev => prev.filter(id => id !== playerId));
      setAllocatedPlayingXI(prev => [...prev, playerId]);
    }
  };

  const toggleSubstitute = (playerId: string) => {
    setAllocationFeedback(null);
    if (allocatedSubstitutes.includes(playerId)) {
      setAllocatedSubstitutes(prev => prev.filter(id => id !== playerId));
    } else {
      if (allocatedSubstitutes.length >= 5) {
        setAllocationFeedback({
          message: 'Maximum 5 substitute players allowed.',
          type: 'error'
        });
        return;
      }
      setAllocatedPlayingXI(prev => prev.filter(id => id !== playerId));
      if (allocatedCaptainId === playerId) setAllocatedCaptainId('');
      if (allocatedKeeperId === playerId) setAllocatedKeeperId('');
      setAllocatedSubstitutes(prev => [...prev, playerId]);
    }
  };

  const autoSelectFirst11 = () => {
    if (squad.length < 11) {
      setAllocationFeedback({
        message: `Your squad only has ${squad.length} players. At least 11 players are needed to auto-fill Playing XI.`,
        type: 'error'
      });
      return;
    }
    const xi = squad.slice(0, 11).map(p => p.id);
    const subs = squad.slice(11, 13).map(p => p.id);
    setAllocatedPlayingXI(xi);
    setAllocatedSubstitutes(subs);

    const cap = squad.find(p => p.name === profile?.captain)?.id || xi[0];
    setAllocatedCaptainId(cap);

    const wk = squad.find(p => (p.role || '').toLowerCase().includes('keep'))?.id || xi[1] || '';
    setAllocatedKeeperId(wk);

    setAllocationFeedback({
      message: '⚡ Auto-selected first 11 players for Playing XI and 2 substitutes. Review and adjust as needed.',
      type: 'success'
    });
  };

  const resetAllocation = () => {
    setAllocatedPlayingXI([]);
    setAllocatedSubstitutes([]);
    setAllocatedCaptainId('');
    setAllocatedKeeperId('');
    setAllocationFeedback(null);
  };

  const handleSubmitAllocation = async () => {
    if (!selectedMatchForAllocation) {
      setAllocationFeedback({ message: 'Please select a fixture first.', type: 'error' });
      return;
    }

    if (allocatedPlayingXI.length !== 11) {
      setAllocationFeedback({
        message: `Exactly 11 players must be in the Playing XI. Currently selected: ${allocatedPlayingXI.length}/11.`,
        type: 'error'
      });
      return;
    }

    if (allocatedSubstitutes.length < 1 || allocatedSubstitutes.length > 5) {
      setAllocationFeedback({
        message: `Please select between 1 and 5 substitute players. Currently selected: ${allocatedSubstitutes.length}.`,
        type: 'error'
      });
      return;
    }

    try {
      setIsSubmittingAllocation(true);
      setAllocationFeedback(null);

      const lineup = allocatedPlayingXI.map((pId, idx) => ({
        playerId: pId,
        battingOrder: idx + 1,
        isCaptain: pId === allocatedCaptainId,
        isKeeper: pId === allocatedKeeperId
      }));

      const res = await TeamApi.submitAllocation(selectedMatchForAllocation.id, {
        playingXI: allocatedPlayingXI,
        substitutes: allocatedSubstitutes,
        lineup,
        captainId: allocatedCaptainId || undefined,
        wicketKeeperId: allocatedKeeperId || undefined
      });

      if (res && (res.success || res.match)) {
        setAllocationFeedback({
          message: '🎉 Playing XI & Substitutes successfully submitted! Match Officials and Admin have been notified.',
          type: 'success'
        });
        showSuccess('Squad Allocation Submitted!', 'Official Playing XI is locked for this fixture.');
        await loadTeamData();
      } else {
        setAllocationFeedback({
          message: res?.message || 'Failed to submit allocation. Please try again.',
          type: 'error'
        });
      }
    } catch (err: any) {
      setAllocationFeedback({
        message: err?.message || 'Server error while submitting allocation.',
        type: 'error'
      });
    } finally {
      setIsSubmittingAllocation(false);
    }
  };

  return (
    <View style={styles.rootContainer}>
      <StatusBar style="light" />

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 1. TOP HEADER BAR (Full width across top of viewport)          */}
      {/* ───────────────────────────────────────────────────────────── */}
      <View style={[styles.topHeaderBar, { paddingTop: insetsTop + (isDesktop ? 10 : 8) }]}>
        <View style={styles.brandRow}>
          {!isDesktop && (
            <TouchableOpacity
              style={styles.mobileHamburgerBtn}
              onPress={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
              activeOpacity={0.7}
              accessibilityLabel="Toggle Menu"
            >
              <MenuIcon size={20} color="#f59e0b" />
            </TouchableOpacity>
          )}
          <Image source={IMG_LOGO} style={[styles.brandLogo, !isDesktop && { width: 34, height: 34 }]} resizeMode="contain" />
          <View style={{ marginLeft: !isDesktop ? 8 : 10, flexShrink: 1 }}>
            <Text style={[styles.brandTitleMain, !isDesktop && { fontSize: 13 }]} numberOfLines={1}>
              {!isDesktop ? 'CRICKET ASSOC.' : 'CRICKET ASSOCIATION'}
            </Text>
            <Text style={[styles.brandTitleSub, !isDesktop && { fontSize: 9.5 }]} numberOfLines={1}>
              {!isDesktop ? `Team • ${teamName}` : `Official Team Portal • ${teamName}`}
            </Text>
          </View>
        </View>

        <View style={[styles.headerRightActions, !isDesktop && { gap: 6 }]}>
          <TouchableOpacity
            style={[styles.refreshPillBtn, !isDesktop && { paddingHorizontal: 9, paddingVertical: 9 }]}
            onPress={() => { setIsRefreshing(true); loadTeamData(); }}
            disabled={isRefreshing}
            activeOpacity={0.7}
            accessibilityLabel="Refresh Data"
          >
            <RefreshIcon size={14} color="#334155" />
            {isDesktop && (
              <Text style={styles.refreshPillBtnText}>
                {isRefreshing ? 'Refreshing...' : 'Refresh'}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.coachBadgeHeader, !isDesktop && { paddingHorizontal: 3, paddingVertical: 3, borderRadius: 16 }]}
            onPress={() => setActiveTab('profile')}
            activeOpacity={0.8}
            accessibilityLabel="Team Manager Profile"
          >
            <View style={styles.coachAvatarCircle}>
              {resolvePhotoUrl(profile?.photo || profile?.logo || profile?.image_path) ? (
                <Image
                  source={{ uri: resolvePhotoUrl(profile.photo || profile.logo || profile.image_path)! }}
                  style={{ width: 28, height: 28, borderRadius: 14 }}
                  resizeMode="cover"
                />
              ) : (
                <Text style={styles.coachAvatarText}>
                  {(coachName || teamName || 'C').charAt(0).toUpperCase()}
                </Text>
              )}
            </View>
            {isDesktop && (
              <View style={{ marginLeft: 8 }}>
                <Text style={styles.coachHeaderName} numberOfLines={1}>
                  {coachName}
                </Text>
                <Text style={styles.coachHeaderRole}>
                  Team Manager • ID: {displayTeamId}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {onExit && (
            <TouchableOpacity
              style={[styles.exitBtnPill, !isDesktop && { paddingHorizontal: 9, paddingVertical: 9 }]}
              onPress={() => setLogoutModalOpen(true)}
              activeOpacity={0.8}
              accessibilityLabel="Logout"
            >
              <LogoutIcon size={14} color="#ffffff" />
              {isDesktop && <Text style={styles.exitBtnPillText}>Logout</Text>}
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 2. BODY LAYOUT: FIXED/COLLAPSIBLE SIDEBAR + MAIN CONTENT AREA  */}
      {/* ───────────────────────────────────────────────────────────── */}
      <View style={styles.layoutRoot}>
        {/* SIDEBAR ON LEFT */}
        <TeamSidebar
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            if (!isDesktop) setIsMobileSidebarOpen(false);
          }}
          teamPhoto={resolvePhotoUrl(profile?.photo || profile?.logo || profile?.image_path)}
          teamName={teamName}
          coachName={coachName}
          teamId={teamId}
          taluk={division}
          squadCount={squad.length || 15}
          matchesCount={matches.length}
          allocationPendingCount={allocationPendingMatches.length}
          upcomingCount={upcomingMatches.length}
          postponedCount={postponedMatches.length}
          registrationsCount={myRegistrations.length}
          notificationsCount={notifications.filter(n => !n.isRead).length}
          isDesktop={isDesktop}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onLogout={() => {
            if (!isDesktop) setIsMobileSidebarOpen(false);
            setLogoutModalOpen(true);
          }}
        />

        {/* MAIN CONTENT AREA ON RIGHT (Begins strictly AFTER the sidebar) */}
        <View style={styles.mainColumn}>
          {isLoading && !isRefreshing ? (
            <CricketLoader fullScreen={false} />
          ) : (
            <ScrollView
              style={styles.rightContentScrollView}
              contentContainerStyle={[
                styles.scrollContentContainer,
                !isDesktop && { paddingHorizontal: 12, paddingVertical: 14 }
              ]}
              showsVerticalScrollIndicator={true}
            >
              <View style={styles.contentConstrained}>
                {/* Mobile Back Navigation Bar (when inside any sub-section) */}
                {!isDesktop && activeTab !== 'overview' && (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 10,
                      paddingHorizontal: 2
                    }}
                  >
                    <TouchableOpacity
                      onPress={() => setActiveTab('overview')}
                      activeOpacity={0.75}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: '#0f172a',
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: 'rgba(212, 175, 55, 0.4)'
                      }}
                    >
                      <Text style={{ color: '#f59e0b', fontSize: 13, fontWeight: '900' }}>← Back</Text>
                      <Text style={{ color: '#e2e8f0', fontSize: 11, fontWeight: '700' }}>Overview</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setIsMobileSidebarOpen(true)}
                      activeOpacity={0.75}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        backgroundColor: '#ffffff',
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: '#cbd5e1'
                      }}
                    >
                      <Text style={{ color: '#0f172a', fontSize: 12, fontWeight: '800' }}>☰ Menu</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Global Page Header Banner */}
                <View style={[styles.pageHeaderBanner, !isDesktop && { paddingHorizontal: 14, paddingVertical: 10, gap: 8 }]}>
                  <View style={{ flex: 1, minWidth: !isDesktop ? 160 : 200 }}>
                    <Text style={[styles.pageHeaderTitle, !isDesktop && { fontSize: 15 }]}>{getPageTitle(activeTab)}</Text>
                    <Text style={styles.pageHeaderSubtitle}>{getPageSubtitle(activeTab)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {activeTab === 'allocation' && upcomingMatches.length > 0 && (
                      <>
                        <View style={styles.verifiedTag}>
                          <Text style={styles.verifiedTagText}>
                            📅 {upcomingMatches.length} Fixture{upcomingMatches.length !== 1 ? 's' : ''}
                          </Text>
                        </View>
                        {allocationPendingMatches.length > 0 ? (
                          <View style={[styles.verifiedTag, { backgroundColor: '#fef3c7', borderColor: '#f59e0b' }]}>
                            <Text style={[styles.verifiedTagText, { color: '#b45309' }]}>
                              ⚠️ {allocationPendingMatches.length} Pending
                            </Text>
                          </View>
                        ) : (
                          <View style={[styles.verifiedTag, { backgroundColor: '#dcfce7', borderColor: '#16a34a' }]}>
                            <Text style={[styles.verifiedTagText, { color: '#166534' }]}>
                              ✅ All Allocated
                            </Text>
                          </View>
                        )}
                      </>
                    )}
                    <View style={styles.pageHeaderRightPill}>
                      <Text style={styles.pageHeaderRightPillText}>
                        🛡️ {teamName} • #{displayTeamId}
                      </Text>
                    </View>
                  </View>
                </View>

                {errorMessage && (
                  <View style={styles.errorBannerBox}>
                    <Text style={styles.errorBannerText}>⚠️ {errorMessage}</Text>
                    <TouchableOpacity onPress={() => loadTeamData()}>
                      <Text style={styles.retryBtnText}>Retry</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* ══════════════════════════════════════════════════════════ */}
                {/* 1. DASHBOARD / OVERVIEW TAB                                */}
                {/* ══════════════════════════════════════════════════════════ */}
                {activeTab === 'overview' && (
                  <View>
                    {/* PROMINENT MATCH DAY ALERT BANNER */}
                    {(() => {
                      const todayStr = new Date().toISOString().split('T')[0];
                      const activeMatch = matches.find((m: any) => {
                        const mTeamAId = m.teamAId || m.team_a_id || safeTeamId(m.teamA);
                        const mTeamBId = m.teamBId || m.team_b_id || safeTeamId(m.teamB);
                        const mTeamAName = (m.team_a_name || safeTeamName(m.teamA)).toLowerCase();
                        const mTeamBName = (m.team_b_name || safeTeamName(m.teamB)).toLowerCase();
                        const curName = String(teamName || '').toLowerCase();
                        const isOurMatch = (mTeamAId && mTeamAId === teamId) ||
                                           (mTeamBId && mTeamBId === teamId) ||
                                           (curName && (mTeamAName.includes(curName) || mTeamBName.includes(curName)));
                        const mDate = m.match_date || m.date || '';
                        const isTodayOrActive = mDate === todayStr || m.status === 'LIVE' || m.status === 'Live' || m.status === 'SCHEDULED' || m.status === 'Scheduled';
                        const showOnHome = m.show_on_team_home !== false;
                        return isOurMatch && isTodayOrActive && showOnHome;
                      }) || (matches.length > 0 && matches[0]?.status !== 'COMPLETED' ? matches[0] : null);

                      if (!activeMatch) return null;

                      const activeTeamAId = activeMatch.teamAId || activeMatch.team_a_id || safeTeamId(activeMatch.teamA);
                      const activeTeamAName = activeMatch.team_a_name || safeTeamName(activeMatch.teamA);
                      const activeTeamBName = activeMatch.team_b_name || safeTeamName(activeMatch.teamB);
                      const isTeamA = (activeTeamAId && activeTeamAId === teamId) || (activeTeamAName && activeTeamAName.toLowerCase().includes(String(teamName || '').toLowerCase()));
                      const opponentName = isTeamA
                        ? (activeTeamBName || 'Opponent Club')
                        : (activeTeamAName || 'Opponent Club');
                      const matchVenue = activeMatch.venue || 'Kamarajar District Stadium';
                      const matchTime = activeMatch.match_time || activeMatch.time || '09:30 AM';
                      const matchOvers = activeMatch.overs_per_side || activeMatch.overs || 20;

                      return (
                        <View style={styles.matchDayAlertBanner}>
                          <View style={styles.matchDayAlertHeader}>
                            <View style={styles.matchDayBadge}>
                              <Text style={styles.matchDayBadgeDot}>🔴</Text>
                              <Text style={styles.matchDayBadgeText}>MATCH DAY FIXTURE NOTICE</Text>
                            </View>
                            <Text style={styles.matchDayDateText}>Today • {matchTime}</Text>
                          </View>
                          <Text style={styles.matchDayTitleText}>
                            🏏 {teamName} <Text style={{ color: '#f59e0b' }}>VS</Text> {opponentName}
                          </Text>
                          <Text style={styles.matchDayMetaText}>
                            📍 Ground: {matchVenue} • {matchOvers} Overs Limit • Format: {activeMatch.match_type || 'T20'}
                          </Text>
                          <View style={styles.matchDayActionsRow}>
                            <TouchableOpacity
                              style={styles.matchDayMapBtn}
                              onPress={() => {
                                const query = encodeURIComponent(`${matchVenue} Virudhunagar Tamil Nadu`);
                                const url = `https://www.google.com/maps/search/?api=1&query=${query}`;
                                if (Platform.OS === 'web' && typeof window !== 'undefined') {
                                  window.open(url, '_blank');
                                } else {
                                  Linking.openURL(url).catch(() => {});
                                }
                              }}
                            >
                              <Text style={styles.matchDayMapBtnText}>🗺️ View Ground on Google Maps</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.matchDaySquadBtn}
                              onPress={() => setActiveTab('squad')}
                            >
                              <Text style={styles.matchDaySquadBtnText}>👥 Review 15-Member Squad</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })()}

                    {/* KPI HIGHLIGHT CARDS ROW */}
                    <View style={styles.kpiCardsRow}>
                      <TouchableOpacity
                        style={[styles.kpiCard, styles.kpiCardBlue]}
                        onPress={() => setActiveTab('squad')}
                        activeOpacity={0.8}
                      >
                        <View style={styles.kpiIconWrapBlue}>
                          <PlayersIcon size={20} color="#2563eb" />
                        </View>
                        <View style={styles.kpiInfo}>
                          <Text style={styles.kpiVal}>{squad.length || 15}</Text>
                          <Text style={styles.kpiLabel}>Squad Players</Text>
                        </View>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.kpiCard, styles.kpiCardOrange]}
                        onPress={() => setActiveTab('schedule')}
                        activeOpacity={0.8}
                      >
                        <View style={styles.kpiIconWrapOrange}>
                          <CricketBatIcon size={20} color="#ea580c" />
                        </View>
                        <View style={styles.kpiInfo}>
                          <Text style={styles.kpiVal}>{upcomingMatches.length}</Text>
                          <Text style={styles.kpiLabel}>Upcoming Fixtures</Text>
                        </View>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.kpiCard, styles.kpiCardEmerald]}
                        onPress={() => setActiveTab('matches')}
                        activeOpacity={0.8}
                      >
                        <View style={styles.kpiIconWrapEmerald}>
                          <AwardIcon size={20} color="#16a34a" />
                        </View>
                        <View style={styles.kpiInfo}>
                          <Text style={styles.kpiVal}>
                            {teamStats?.matchesWon ?? 0} / {teamStats?.matchesPlayed ?? 0}
                          </Text>
                          <Text style={styles.kpiLabel}>
                            Won ({teamStats?.winRate !== undefined && teamStats?.winRate !== null ? `${teamStats.winRate}%` : '0%'})
                          </Text>
                        </View>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.kpiCard, styles.kpiCardGold]}
                        onPress={() => setActiveTab('tournaments')}
                        activeOpacity={0.8}
                      >
                        <View style={styles.kpiIconWrapGold}>
                          <TournamentsIcon size={20} color="#d97706" />
                        </View>
                        <View style={styles.kpiInfo}>
                          <Text style={styles.kpiVal}>{myRegistrations.length || 1}</Text>
                          <Text style={styles.kpiLabel}>Tournaments Applied</Text>
                        </View>
                      </TouchableOpacity>
                    </View>

                    {/* OFFICIAL MATCH HIGHLIGHTS & MILESTONES SHOWCASE */}
                    <MatchHighlightsBanner
                      title="🏆 TEAM & MATCH HIGHLIGHTS"
                      subtitle="Official verified club milestones: Centuries, Fifers, Player of the Match & Record Spells"
                    />

                    {/* HERO CLUB STATUS CARD */}
                    <View style={styles.heroCard}>
                      <View style={styles.heroTopRow}>
                        <View style={styles.heroShieldCircle}>
                          <Text style={styles.heroShieldBig}>🛡️</Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: 12 }}>
                          <Text style={styles.heroTeamName}>{teamName}</Text>
                          <Text style={styles.heroDivision}>{division}</Text>
                          <View style={styles.heroBadgeRow}>
                            <View style={styles.goldBadge}>
                              <Text style={styles.goldBadgeText}>Official Club #{displayTeamId}</Text>
                            </View>
                            <View style={styles.certBadge}>
                              <Text style={styles.certBadgeText}>Certified Tier 1</Text>
                            </View>
                          </View>
                        </View>
                        <View style={styles.approvalStamp}>
                          <Text style={styles.approvalStampText}>✓ APPROVED</Text>
                        </View>
                      </View>

                      <View style={styles.heroDivider} />

                      {/* Squad & Record snapshot */}
                      <View style={styles.heroStatsGrid}>
                        <View style={styles.heroStatCol}>
                          <Text style={styles.heroStatValue}>{squad.length}</Text>
                          <Text style={styles.heroStatLabel}>Squad Players</Text>
                        </View>
                        <View style={styles.heroStatCol}>
                          <Text style={styles.heroStatValue}>{teamStats?.matchesPlayed ?? 0}</Text>
                          <Text style={styles.heroStatLabel}>Played</Text>
                        </View>
                        <View style={styles.heroStatCol}>
                          <Text style={[styles.heroStatValue, { color: '#10b981' }]}>{teamStats?.matchesWon ?? 0}</Text>
                          <Text style={styles.heroStatLabel}>Won</Text>
                        </View>
                        <View style={styles.heroStatCol}>
                          <Text style={[styles.heroStatValue, { color: '#f59e0b' }]}>
                            {teamStats?.winRate !== undefined && teamStats?.winRate !== null ? `${teamStats.winRate}%` : '0%'}
                          </Text>
                          <Text style={styles.heroStatLabel}>Win Rate</Text>
                        </View>
                      </View>
                    </View>

                    {/* ACTION SHORTCUTS */}
                    <View style={styles.actionRow}>
                      <TouchableOpacity style={styles.actionBtn} onPress={() => setIsEditProfileVisible(true)}>
                        <Text style={styles.actionBtnIcon}>✏️</Text>
                        <Text style={styles.actionBtnText}>Edit Profile</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.actionBtn} onPress={() => setActiveTab('tournaments')}>
                        <Text style={styles.actionBtnIcon}>🏆</Text>
                        <Text style={styles.actionBtnText}>Tournaments</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.actionBtn} onPress={() => setActiveTab('squad')}>
                        <Text style={styles.actionBtnIcon}>👥</Text>
                        <Text style={styles.actionBtnText}>View Squad</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.actionBtn} onPress={() => setActiveTab('allocation')}>
                        <Text style={styles.actionBtnIcon}>📋</Text>
                        <Text style={styles.actionBtnText}>Allocation</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.actionBtn} onPress={() => setActiveTab('schedule')}>
                        <Text style={styles.actionBtnIcon}>📅</Text>
                        <Text style={styles.actionBtnText}>Schedule</Text>
                      </TouchableOpacity>
                    </View>

                    {/* RECENT MATCH HIGHLIGHT */}
                    {matches.length > 0 && (
                      <View style={styles.card}>
                        <View style={styles.cardHeader}>
                          <Text style={styles.cardTitle}>Upcoming Match Highlight</Text>
                          <View style={styles.liveTag}>
                            <Text style={styles.liveTagText}>{matches[0]?.status || 'SCHEDULED'}</Text>
                          </View>
                        </View>
                        <Text style={styles.matchVersusText}>
                          {safeTeamName(matches[0]?.teamA, teamName)} vs {safeTeamName(matches[0]?.teamB, 'Strikers')}
                        </Text>
                        <View style={styles.matchMetaRow}>
                          <Text style={styles.matchMetaItem}>📍 {matches[0]?.venue || 'Kamarajar Stadium, Virudhunagar'}</Text>
                          <Text style={styles.matchMetaItem}>📅 {matches[0]?.date || 'Today'} • {matches[0]?.time || '09:30 AM'}</Text>
                          <Text style={styles.matchMetaItem}>⚡ {matches[0]?.overs || 20} Overs/side</Text>
                        </View>
                        <TouchableOpacity
                          style={styles.scorecardTriggerBtn}
                          onPress={() => handleOpenScorecard(matches[0]?.id || 'M001')}
                        >
                          <Text style={styles.scorecardTriggerBtnText}>View Full Match Scorecard →</Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {/* LATEST NOTIFICATION */}
                    {notifications.length > 0 && (
                      <View style={styles.card}>
                        <View style={styles.cardHeader}>
                          <Text style={styles.cardTitle}>Latest Association Circular</Text>
                          <Text style={styles.cardMeta}>{new Date(notifications[0]?.createdAt || Date.now()).toLocaleDateString()}</Text>
                        </View>
                        <Text style={styles.noticeTitle}>{notifications[0]?.title}</Text>
                        <Text style={styles.noticeBody}>{notifications[0]?.message}</Text>
                      </View>
                    )}
                  </View>
                )}

                {/* ══════════════════════════════════════════════════════════ */}
                {/* 2. TEAM PROFILE & REGISTRATION TAB                         */}
                {/* ══════════════════════════════════════════════════════════ */}
                {activeTab === 'team' && (
                  <View>
                    {/* Official Registration Header */}
                    <View style={styles.card}>
                      <View style={styles.cardHeader}>
                        <Text style={styles.cardTitle}>Official Team Registration Details</Text>
                        <View style={styles.verifiedTag}>
                          <Text style={styles.verifiedTagText}>✓ BCCI / TNCA Approved</Text>
                        </View>
                      </View>

                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Registered Team Name:</Text>
                        <Text style={styles.detailValueBold}>{teamName}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Official Team ID:</Text>
                        <Text style={[styles.detailValueBold, { color: '#f59e0b' }]}>{displayTeamId}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>League Division:</Text>
                        <Text style={styles.detailValue}>{division}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Approval Certificate #:</Text>
                        <Text style={styles.detailValue}>{certNumber}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Verification Status:</Text>
                        <Text style={[styles.detailValueBold, { color: '#10b981' }]}>ACTIVE & VERIFIED</Text>
                      </View>
                    </View>

                    {/* Home Stadium & Facilities */}
                    <View style={styles.card}>
                      <View style={styles.cardHeader}>
                        <Text style={styles.cardTitle}>Home Ground & Training Facilities</Text>
                        <TouchableOpacity style={styles.editBtnSmall} onPress={() => setIsEditProfileVisible(true)}>
                          <Text style={styles.editBtnSmallText}>Edit Details ✏️</Text>
                        </TouchableOpacity>
                      </View>

                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Home Stadium / Ground:</Text>
                        <Text style={styles.detailValueBold}>{homeGround}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Taluk / District Jurisdiction:</Text>
                        <Text style={styles.detailValue}>{profile?.taluk || 'Virudhunagar'}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Appointed Captain:</Text>
                        <Text style={[styles.detailValueBold, { color: '#f59e0b' }]}>{captain}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Appointed Vice-Captain:</Text>
                        <Text style={styles.detailValueBold}>{viceCaptain}</Text>
                      </View>
                    </View>

                    {/* Compliance & Security Note */}
                    <View style={styles.card}>
                      <Text style={styles.cardTitle}>🔒 Security & Compliance Note</Text>
                      <Text style={styles.securityNote}>
                        Team name, Team ID, and administrative division can only be modified by the District Association
                        Board. Any updates to team captaincy, home facilities, or manager phone numbers are saved directly to
                        the official MongoDB association records.
                      </Text>
                    </View>
                  </View>
                )}

                {/* ══════════════════════════════════════════════════════════ */}
                {/* 3. SQUAD TAB (PLAYERS)                                     */}
                {/* ══════════════════════════════════════════════════════════ */}
                {activeTab === 'squad' && (
                  <View>
                    {/* Squad Header & Role Summary */}
                    <View style={styles.card}>
                      <View style={styles.cardHeader}>
                        <View style={{ flex: 1, marginRight: 12 }}>
                          <Text style={styles.cardTitle}>Official Squad & Players</Text>
                          <Text style={styles.cardSubtitle}>Certified players registered under {teamName}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <View style={styles.verifiedTag}>
                            <Text style={styles.verifiedTagText}>✓ {squad.length} Players</Text>
                          </View>
                          <View style={{ flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 10, padding: 3, borderWidth: 1, borderColor: '#e2e8f0' }}>
                            <TouchableOpacity
                              onPress={() => setSquadViewMode('grid')}
                              activeOpacity={0.8}
                              style={{
                                paddingHorizontal: 9,
                                paddingVertical: 6,
                                borderRadius: 7,
                                backgroundColor: squadViewMode === 'grid' ? '#0f172a' : 'transparent',
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4
                              }}
                            >
                              <Ionicons name="grid-outline" size={14} color={squadViewMode === 'grid' ? '#ffffff' : '#64748b'} />
                              <Text style={{ fontSize: 11.5, fontWeight: '700', color: squadViewMode === 'grid' ? '#ffffff' : '#64748b' }}>Grid</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => setSquadViewMode('list')}
                              activeOpacity={0.8}
                              style={{
                                paddingHorizontal: 9,
                                paddingVertical: 6,
                                borderRadius: 7,
                                backgroundColor: squadViewMode === 'list' ? '#0f172a' : 'transparent',
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4
                              }}
                            >
                              <Ionicons name="list-outline" size={14} color={squadViewMode === 'list' ? '#ffffff' : '#64748b'} />
                              <Text style={{ fontSize: 11.5, fontWeight: '700', color: squadViewMode === 'list' ? '#ffffff' : '#64748b' }}>List</Text>
                            </TouchableOpacity>
                          </View>
                          <TouchableOpacity
                            style={styles.addPlayerBtn}
                            onPress={openAddPlayerModal}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.addPlayerBtnText}>➕ New Player</Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {/* Interactive Role Filter Chips */}
                      <View style={styles.roleChipsRow}>
                        {[
                          { key: 'ALL' as const, label: `All (${squad.length})` },
                          { key: 'BATTER' as const, label: `🏏 Batters: ${batterCount}` },
                          { key: 'BOWLER' as const, label: `⚡ Bowlers: ${bowlerCount}` },
                          { key: 'ALL_ROUNDER' as const, label: `🌟 All-Rounders: ${allRounderCount}` },
                          { key: 'KEEPER' as const, label: `🧤 Keepers: ${keeperCount}` }
                        ].map(chip => {
                          const isActive = squadRoleFilter === chip.key;
                          return (
                            <TouchableOpacity
                              key={chip.key}
                              activeOpacity={0.75}
                              onPress={() => setSquadRoleFilter(prev => (prev === chip.key && chip.key !== 'ALL') ? 'ALL' : chip.key)}
                              style={[
                                styles.roleChip,
                                isActive && { backgroundColor: '#fef3c7', borderColor: '#f59e0b' },
                                Platform.OS === 'web' && ({ cursor: 'pointer' } as any)
                              ]}
                            >
                              <Text style={[
                                styles.roleChipText,
                                isActive && { color: '#92400e', fontWeight: '800' }
                              ]}>
                                {chip.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      {/* Squad Search Bar */}
                      <View style={styles.searchBarBox}>
                        <TextInput
                          style={styles.searchBarInput}
                          placeholder="Search by Name, Email, Association ID (26CAVD001), Team ID, or Jersey #..."
                          placeholderTextColor="#64748b"
                          value={squadSearchQuery}
                          onChangeText={setSquadSearchQuery}
                        />
                        {squadSearchQuery ? (
                          <TouchableOpacity onPress={() => setSquadSearchQuery('')}>
                            <Text style={{ color: '#94a3b8', fontSize: 14 }}>✕</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>

                    {/* Squad Players Grid / List */}
                    <View style={squadViewMode === 'grid' ? { gap: 18 } : styles.card}>
                      {filteredSquad.length === 0 ? (
                        <View style={[styles.emptyCard, squadViewMode === 'grid' && styles.card]}>
                          <Text style={styles.emptyText}>
                            {squad.length === 0
                              ? 'No players in your squad yet. Click "New Player" to add your team players.'
                              : 'No players match your search filter.'}
                          </Text>
                          <TouchableOpacity
                            style={[styles.addPlayerBtn, { marginTop: 12, alignSelf: 'center' }]}
                            onPress={openAddPlayerModal}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.addPlayerBtnText}>➕ Add New Player</Text>
                          </TouchableOpacity>
                        </View>
                      ) : squadViewMode === 'grid' ? (
                        (() => {
                          const roleGroups: Array<{ title: string; icon: string; items: Array<{ player: any; idx: number }> }> = [
                            { title: 'Batters', icon: '🏏', items: [] },
                            { title: 'Wicket-Keepers', icon: '🧤', items: [] },
                            { title: 'All-Rounders', icon: '🌟', items: [] },
                            { title: 'Bowlers', icon: '⚡', items: [] },
                            { title: 'Squad Members', icon: '👤', items: [] }
                          ];
                          paginatedSquad.forEach((player, idx) => {
                            const r = String(player.role || '').toUpperCase();
                            if (r.includes('KEEP') || r.includes('WK')) roleGroups[1].items.push({ player, idx });
                            else if (r.includes('ALL') || r.includes('ROUND')) roleGroups[2].items.push({ player, idx });
                            else if (r.includes('BOWL')) roleGroups[3].items.push({ player, idx });
                            else if (r.includes('BAT')) roleGroups[0].items.push({ player, idx });
                            else roleGroups[4].items.push({ player, idx });
                          });

                          return (
                            <>
                              {roleGroups
                                .filter((g) => g.items.length > 0)
                                .map((group) => (
                                  <View key={group.title} style={{ gap: 10 }}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 2 }}>
                                      <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f172a' }}>
                                        {group.icon} {group.title}
                                      </Text>
                                      <View style={{ backgroundColor: '#e2e8f0', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 }}>
                                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#334155' }}>{group.items.length}</Text>
                                      </View>
                                    </View>

                                    <View
                                      style={
                                        Platform.OS === 'web'
                                          ? ({
                                              display: 'grid',
                                              gridTemplateColumns: isMobile
                                                ? '1fr'
                                                : 'repeat(auto-fill, minmax(min(100%, 305px), 1fr))',
                                              gap: 12,
                                              width: '100%'
                                            } as any)
                                          : { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }
                                      }
                                    >
                                      {group.items.map(({ player, idx }) => {
                                        const isCap = Boolean(
                                          player.isCaptain ||
                                          (captain && player.name && String(player.name).trim().toLowerCase() === String(captain).trim().toLowerCase())
                                        );
                                        const isVc = Boolean(
                                          player.isViceCaptain ||
                                          (viceCaptain && player.name && String(player.name).trim().toLowerCase() === String(viceCaptain).trim().toLowerCase())
                                        );
                                        const imgKey = String(player.id || player.email || idx);
                                        const rawPhotoUri = resolvePhotoUrl(player.photo || player.image || player.image_path);
                                        const photoUri = rawPhotoUri && !failedSquadImages[imgKey] ? rawPhotoUri : null;
                                        const roleLabel = player.role ? String(player.role).replace(/_/g, ' ') : 'Batter';
                                        const batLabel = player.battingStyle || player.batting || player.batting_style || 'Right-Handed Batsman';
                                        const bowlLabel = player.bowlingStyle || player.bowling || player.bowling_style;
                                        const jerseyVal = player.jersey || player.jerseyNumber || player.jersey_number || (idx + 1);
                                        const statusLabel = player.status || 'Verified';

                                        return (
                                          <View
                                            key={player.id || idx}
                                            style={{
                                              ...(Platform.OS !== 'web'
                                                ? {
                                                    flexGrow: 1,
                                                    flexBasis: isDesktop ? '31%' : isTabletOrMobile ? '47%' : '100%',
                                                    maxWidth: isDesktop ? '32.5%' : isTabletOrMobile ? '49%' : '100%'
                                                  }
                                                : { width: '100%' }),
                                              minHeight: 168,
                                              backgroundColor: '#ffffff',
                                              borderRadius: 16,
                                              borderWidth: 1,
                                              borderColor: isCap ? '#fcd34d' : isVc ? '#93c5fd' : '#e2e8f0',
                                              flexDirection: 'row',
                                              alignItems: 'stretch',
                                              overflow: 'hidden',
                                              shadowColor: '#0f172a',
                                              shadowOffset: { width: 0, height: 2 },
                                              shadowOpacity: 0.05,
                                              shadowRadius: 8,
                                              elevation: 2
                                            }}
                                          >
                                            {/* Left Details Column */}
                                            <View style={{ flex: 1, minWidth: 0, padding: 13, justifyContent: 'space-between', gap: 6 }}>
                                              <View style={{ gap: 4 }}>
                                                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
                                                  {player.associationPlayerId ? (
                                                    <View style={{ backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fde68a', paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 6 }}>
                                                      <Text style={{ fontSize: 10, fontWeight: '800', color: '#92400e' }}>{player.associationPlayerId}</Text>
                                                    </View>
                                                  ) : null}
                                                  {(player.playerId || player.id) ? (
                                                    <View style={{ backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 6 }}>
                                                      <Text style={{ fontSize: 10, fontWeight: '700', color: '#1d4ed8' }} numberOfLines={1}>{player.playerId || player.id}</Text>
                                                    </View>
                                                  ) : null}
                                                  {isCap ? (
                                                    <View style={styles.captainBadge}>
                                                      <Text style={styles.captainBadgeText}>C</Text>
                                                    </View>
                                                  ) : isVc ? (
                                                    <View style={styles.vcBadge}>
                                                      <Text style={styles.vcBadgeText}>VC</Text>
                                                    </View>
                                                  ) : null}
                                                </View>

                                                <Text style={{ fontSize: 15, fontWeight: '800', color: '#0f172a', marginTop: 2 }} numberOfLines={1} ellipsizeMode="tail">
                                                  {player.name}
                                                </Text>

                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#334155' }} numberOfLines={1}>
                                                    {roleLabel} • #{jerseyVal}
                                                  </Text>
                                                  <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999 }}>
                                                    <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#15803d' }}>✓ {statusLabel}</Text>
                                                  </View>
                                                </View>

                                                <Text style={{ fontSize: 11, color: '#64748b' }} numberOfLines={1} ellipsizeMode="tail">
                                                  {batLabel}{bowlLabel && bowlLabel !== 'None' ? ` • ${bowlLabel}` : ''}
                                                </Text>
                                                {player.email ? (
                                                  <Text style={{ fontSize: 10.5, color: '#64748b' }} numberOfLines={1} ellipsizeMode="tail">
                                                    {player.email}
                                                  </Text>
                                                ) : null}
                                              </View>

                                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                                                <TouchableOpacity
                                                  style={[styles.editPlayerBtn, { paddingHorizontal: 10, paddingVertical: 5, backgroundColor: '#f8fafc', borderColor: '#cbd5e1' }]}
                                                  onPress={() => setViewingPlayer(player)}
                                                  activeOpacity={0.8}
                                                >
                                                  <Text style={[styles.editPlayerBtnText, { fontSize: 11, color: '#0f172a' }]}>👁️ View</Text>
                                                </TouchableOpacity>
                                              </View>
                                            </View>

                                            {/* Right Full-Image Portrait Container (contain, aspect-ratio preserved) */}
                                            <View style={{
                                              width: isMobileS ? 90 : 108,
                                              minHeight: 156,
                                              backgroundColor: '#f8fafc',
                                              borderLeftWidth: 1,
                                              borderLeftColor: '#f1f5f9',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              padding: 6,
                                              position: 'relative'
                                            }}>
                                              {photoUri ? (
                                                <Image
                                                  source={{ uri: photoUri }}
                                                  style={[
                                                    { width: '100%', height: '100%', borderRadius: 8 },
                                                    Platform.OS === 'web' && ({ objectFit: 'contain' } as any)
                                                  ]}
                                                  resizeMode="contain"
                                                  onError={() => setFailedSquadImages((prev) => ({ ...prev, [imgKey]: true }))}
                                                />
                                              ) : (
                                                <View style={{ alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                                                  <View style={{
                                                    width: 52,
                                                    height: 52,
                                                    borderRadius: 26,
                                                    backgroundColor: '#0f172a',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    borderWidth: 2,
                                                    borderColor: '#f59e0b'
                                                  }}>
                                                    <Text style={{ color: '#ffffff', fontSize: 19, fontWeight: '800' }}>
                                                      {String(player.name || 'P').charAt(0).toUpperCase()}
                                                    </Text>
                                                  </View>
                                                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#64748b' }}>
                                                    #{jerseyVal}
                                                  </Text>
                                                </View>
                                              )}
                                            </View>
                                          </View>
                                        );
                                      })}
                                    </View>
                                  </View>
                                ))}
                            </>
                          );
                        })()
                      ) : (
                        paginatedSquad.map((player, idx) => {
                          const isCap = Boolean(
                            player.isCaptain ||
                            (captain && player.name && String(player.name).trim().toLowerCase() === String(captain).trim().toLowerCase())
                          );
                          const isVc = Boolean(
                            player.isViceCaptain ||
                            (viceCaptain && player.name && String(player.name).trim().toLowerCase() === String(viceCaptain).trim().toLowerCase())
                          );
                          const imgKey = `list-${player.id || player.email || idx}`;
                          const rawPhotoUri = resolvePhotoUrl(player.photo || player.image || player.image_path);
                          const photoUri = rawPhotoUri && !failedSquadImages[imgKey] ? rawPhotoUri : null;
                          const jerseyVal = player.jersey || player.jerseyNumber || player.jersey_number || (idx + 1);

                          return (
                            <View key={player.id || idx} style={styles.squadPlayerCard}>
                              <View style={[styles.squadAvatarPhotoFrame, { backgroundColor: '#f8fafc', padding: 2 }]}>
                                {photoUri ? (
                                  <Image
                                    source={{ uri: photoUri }}
                                    style={[
                                      styles.squadAvatarPhotoImg,
                                      Platform.OS === 'web' && ({ objectFit: 'contain' } as any)
                                    ]}
                                    resizeMode="contain"
                                    onError={() => setFailedSquadImages((prev) => ({ ...prev, [imgKey]: true }))}
                                  />
                                ) : (
                                  <View style={styles.squadJerseyCircle}>
                                    <Text style={styles.squadJerseyText}>{jerseyVal}</Text>
                                  </View>
                                )}
                              </View>
                              <View style={{ flex: 1, minWidth: 0, marginLeft: 12 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                                  <Text style={styles.squadPlayerName} numberOfLines={1}>{player.name}</Text>
                                  {player.associationPlayerId ? (
                                    <View style={{ backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fde68a', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 }}>
                                      <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#92400e' }}>{player.associationPlayerId}</Text>
                                    </View>
                                  ) : null}
                                  {(player.playerId || player.id) ? (
                                    <View style={{ backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 }}>
                                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#1d4ed8' }}>{player.playerId || player.id}</Text>
                                    </View>
                                  ) : null}
                                  {isCap ? (
                                    <View style={styles.captainBadge}>
                                      <Text style={styles.captainBadgeText}>CAPTAIN</Text>
                                    </View>
                                  ) : null}
                                  {isVc && !isCap ? (
                                    <View style={styles.vcBadge}>
                                      <Text style={styles.vcBadgeText}>VICE-CAPTAIN</Text>
                                    </View>
                                  ) : null}
                                </View>
                                <Text style={styles.squadPlayerMeta} numberOfLines={1}>
                                  #{jerseyVal} • {player.role ? String(player.role).replace(/_/g, ' ') : 'Batter'} • {player.battingStyle || player.batting || player.batting_style || 'Right-Handed Batsman'}
                                  {player.bowlingStyle || player.bowling || player.bowling_style ? ` • ${player.bowlingStyle || player.bowling || player.bowling_style}` : ''}
                                </Text>
                                {player.email ? (
                                  <Text style={styles.squadPlayerEmail} numberOfLines={1}>{player.email}</Text>
                                ) : null}
                              </View>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <TouchableOpacity
                                  style={[styles.editPlayerBtn, { backgroundColor: '#f8fafc', borderColor: '#cbd5e1' }]}
                                  onPress={() => setViewingPlayer(player)}
                                  activeOpacity={0.8}
                                >
                                  <Text style={[styles.editPlayerBtnText, { color: '#0f172a' }]}>👁️ View</Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          );
                        })
                      )}

                      {filteredSquad.length > SQUAD_PAGE_SIZE ? (
                        <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingVertical: 12 }]}>
                          <Text style={{ fontSize: 12.5, fontWeight: '600', color: '#475569' }}>
                            {`Showing ${(safeSquadPage - 1) * SQUAD_PAGE_SIZE + 1}–${Math.min(safeSquadPage * SQUAD_PAGE_SIZE, filteredSquad.length)} of ${filteredSquad.length} players`}
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <TouchableOpacity
                              disabled={safeSquadPage <= 1}
                              onPress={() => setSquadPage((p) => Math.max(1, p - 1))}
                              style={{
                                paddingHorizontal: 12,
                                paddingVertical: 6,
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: '#cbd5e1',
                                backgroundColor: safeSquadPage <= 1 ? '#f1f5f9' : '#ffffff',
                                opacity: safeSquadPage <= 1 ? 0.5 : 1
                              }}
                            >
                              <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f172a' }}>← Prev</Text>
                            </TouchableOpacity>
                            <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0f172a' }}>
                              {`Page ${safeSquadPage} / ${totalSquadPages}`}
                            </Text>
                            <TouchableOpacity
                              disabled={safeSquadPage >= totalSquadPages}
                              onPress={() => setSquadPage((p) => Math.min(totalSquadPages, p + 1))}
                              style={{
                                paddingHorizontal: 12,
                                paddingVertical: 6,
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: '#cbd5e1',
                                backgroundColor: safeSquadPage >= totalSquadPages ? '#f1f5f9' : '#ffffff',
                                opacity: safeSquadPage >= totalSquadPages ? 0.5 : 1
                              }}
                            >
                              <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f172a' }}>Next →</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      ) : null}
                    </View>
                  </View>
                )}

                {/* ══════════════════════════════════════════════════════════ */}
                {/* 4. TOURNAMENTS & REGISTRATION TAB                          */}
                {/* ══════════════════════════════════════════════════════════ */}
                {activeTab === 'tournaments' && (
                  <View>
                    {/* Sub-Tabs Bar */}
                    <View style={styles.tournamentSubTabsBar}>
                      <TouchableOpacity
                        style={[
                          styles.tournamentSubTabBtn,
                          tournamentSubTab === 'available' && styles.tournamentSubTabBtnActive
                        ]}
                        onPress={() => setTournamentSubTab('available')}
                        activeOpacity={0.8}
                      >
                        <Text style={[
                          styles.tournamentSubTabBtnText,
                          tournamentSubTab === 'available' && styles.tournamentSubTabBtnTextActive
                        ]}>
                          🏆 Available Championships ({tournaments.length})
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.tournamentSubTabBtn,
                          tournamentSubTab === 'my_registrations' && styles.tournamentSubTabBtnActive
                        ]}
                        onPress={() => setTournamentSubTab('my_registrations')}
                        activeOpacity={0.8}
                      >
                        <Text style={[
                          styles.tournamentSubTabBtnText,
                          tournamentSubTab === 'my_registrations' && styles.tournamentSubTabBtnTextActive
                        ]}>
                          📝 My Team Applications ({myRegistrations.length})
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {/* Sub-View 1: Available Tournaments */}
                    {tournamentSubTab === 'available' && (
                      <View style={{ gap: 14 }}>
                        {tournaments.length === 0 ? (
                          <View style={styles.emptyCard}>
                            <Text style={styles.emptyText}>No championships are currently open for registration.</Text>
                          </View>
                        ) : (
                          tournaments.map(tour => {
                            const myExistingReg = myRegistrations.find(
                              r => (r.tournament_id === tour.id || r.tournament_id === tour._id)
                            );
                            const hasApplied = Boolean(myExistingReg);
                            const regStatus = (myExistingReg?.status || '').toUpperCase();
                            const isPending = regStatus === 'PENDING';
                            const isApproved = regStatus === 'APPROVED';
                            const isRejected = regStatus === 'REJECTED';

                            const isOpen = tour.is_registration_open !== false &&
                              tour.status !== 'CANCELLED' &&
                              tour.status !== 'INACTIVE' &&
                              tour.status !== 'COMPLETED' &&
                              tour.status !== 'REGISTRATION_CLOSED';

                            const slotsLeft = tour.available_slots !== undefined
                              ? tour.available_slots
                              : ((tour.max_teams || 16) - (tour.approved_teams_count || 0));

                            return (
                              <View key={tour.id || tour._id} style={styles.tourCardCoach}>
                                <View style={styles.tourCardHeader}>
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.tourCardName}>{tour.name}</Text>
                                    <Text style={styles.tourCardVenue}>📍 {tour.venue || 'Virudhunagar District'}</Text>
                                  </View>

                                  <View style={[
                                    styles.tourStatusBadge,
                                    isOpen ? styles.tourStatusBadgeOpen : styles.tourStatusBadgeClosed
                                  ]}>
                                    <Text style={[
                                      styles.tourStatusBadgeText,
                                      isOpen ? styles.tourStatusBadgeTextOpen : styles.tourStatusBadgeTextClosed
                                    ]}>
                                      {isOpen ? '🟢 REGISTRATION OPEN' : '🔴 CLOSED'}
                                    </Text>
                                  </View>
                                </View>

                                <View style={styles.tourMetaRow}>
                                  <View style={styles.tourMetaCol}>
                                    <Text style={styles.tourMetaLabel}>FORMAT</Text>
                                    <Text style={styles.tourMetaVal}>{tour.format || tour.tournament_type || 'T20'}</Text>
                                  </View>
                                  <View style={styles.tourMetaCol}>
                                    <Text style={styles.tourMetaLabel}>SLOTS LEFT</Text>
                                    <Text style={[styles.tourMetaVal, { color: slotsLeft > 0 ? '#10b981' : '#ef4444' }]}>
                                      {slotsLeft > 0 ? `${slotsLeft} Slots` : 'FULL'}
                                    </Text>
                                  </View>
                                  <View style={styles.tourMetaCol}>
                                    <Text style={styles.tourMetaLabel}>DATES</Text>
                                    <Text style={styles.tourMetaVal}>
                                      {tour.start_date ? tour.start_date.split('T')[0] : 'Upcoming'}
                                    </Text>
                                  </View>
                                  <View style={styles.tourMetaCol}>
                                    <Text style={styles.tourMetaLabel}>DEADLINE</Text>
                                    <Text style={styles.tourMetaVal}>
                                      {tour.registration_end_date ? tour.registration_end_date.split('T')[0] : 'Open'}
                                    </Text>
                                  </View>
                                </View>

                                {/* Action / Registration Status Button */}
                                <View style={{ marginTop: 12 }}>
                                  {isApproved && (
                                    <View style={styles.approvedStatusNotice}>
                                      <Text style={styles.approvedStatusNoticeText}>
                                        ✅ Officially Approved & Confirmed Participant!
                                      </Text>
                                    </View>
                                  )}

                                  {isPending && (
                                    <View style={styles.pendingStatusNotice}>
                                      <Text style={styles.pendingStatusNoticeText}>
                                        ⏳ Registration Submitted • Awaiting Apex Council Clearance
                                      </Text>
                                    </View>
                                  )}

                                  {isRejected && (
                                    <View style={styles.rejectedStatusNotice}>
                                      <View style={{ flex: 1 }}>
                                        <Text style={styles.rejectedStatusNoticeText}>
                                          ❌ Application Rejected by Committee
                                        </Text>
                                        {Boolean(myExistingReg?.rejection_reason) && (
                                          <Text style={styles.rejectionReasonSnippet}>
                                            Reason: "{myExistingReg.rejection_reason}"
                                          </Text>
                                        )}
                                      </View>
                                      <TouchableOpacity
                                        style={styles.btnReapply}
                                        onPress={() => handleOpenRegisterModal(tour)}
                                      >
                                        <Text style={styles.btnReapplyText}>Re-apply</Text>
                                      </TouchableOpacity>
                                    </View>
                                  )}

                                  {!hasApplied && (
                                    <>
                                      {!isOpen ? (
                                        <View style={styles.disabledRegNotice}>
                                          <Text style={styles.disabledRegNoticeText}>⏳ Registration deadline has passed.</Text>
                                        </View>
                                      ) : (
                                        <TouchableOpacity
                                          style={styles.btnRegisterTeam}
                                          onPress={() => handleOpenRegisterModal(tour)}
                                          activeOpacity={0.8}
                                        >
                                          <Text style={styles.btnRegisterTeamText}>📝 Register Team for Championship</Text>
                                        </TouchableOpacity>
                                      )}
                                    </>
                                  )}
                                </View>
                              </View>
                            );
                          })
                        )}
                      </View>
                    )}

                    {/* Sub-View 2: My Applications */}
                    {tournamentSubTab === 'my_registrations' && (
                      <View style={{ gap: 14 }}>
                        <View style={styles.card}>
                          <View style={styles.cardHeader}>
                            <Text style={styles.cardTitle}>My Tournament Applications</Text>
                            <Text style={styles.cardSubtitle}>
                              Track the live status of your club's registrations with the Cricket Federation Apex Council.
                            </Text>
                          </View>
                        </View>

                        {myRegistrations.length === 0 ? (
                          <View style={styles.emptyCard}>
                            <Text style={{ fontSize: 32, marginBottom: 8 }}>📋</Text>
                            <Text style={styles.emptyText}>You have not applied for any tournaments yet.</Text>
                            <TouchableOpacity
                              style={[styles.btnRegisterTeam, { marginTop: 14 }]}
                              onPress={() => setTournamentSubTab('available')}
                            >
                              <Text style={styles.btnRegisterTeamText}>Browse Available Championships</Text>
                            </TouchableOpacity>
                          </View>
                        ) : (
                          myRegistrations.map((r, idx) => {
                            const st = (r.status || 'PENDING').toUpperCase();
                            const isPending = st === 'PENDING';
                            const isApproved = st === 'APPROVED';
                            const isRejected = st === 'REJECTED';

                            return (
                              <View key={r.id || r._id || idx} style={styles.myAppCard}>
                                <View style={styles.myAppHeader}>
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.myAppTourName}>{r.tournament_name || 'District Championship'}</Text>
                                    <Text style={styles.myAppMetaDate}>
                                      Applied on: {r.registration_date ? r.registration_date.split('T')[0] : 'Recent'}
                                    </Text>
                                  </View>

                                  <View style={[
                                    styles.appStatusPill,
                                    isApproved && styles.appStatusApproved,
                                    isPending && styles.appStatusPending,
                                    isRejected && styles.appStatusRejected
                                  ]}>
                                    <Text style={[
                                      styles.appStatusPillText,
                                      isApproved && styles.appStatusTextApproved,
                                      isPending && styles.appStatusTextPending,
                                      isRejected && styles.appStatusTextRejected
                                    ]}>
                                      {isApproved ? '✅ APPROVED' : isPending ? '⏳ PENDING APPROVAL' : '❌ REJECTED'}
                                    </Text>
                                  </View>
                                </View>

                                <View style={styles.myAppRosterRow}>
                                  <Text style={styles.myAppRosterText}>
                                    🛡️ Club: {r.team_name || profile?.teamName || 'Our Club'} • 👥 Squad: {r.squad_count || squad.length || 15} Players Registered
                                  </Text>
                                  {r.captain ? (
                                    <Text style={styles.myAppRosterText}>👑 Captain: {r.captain}</Text>
                                  ) : null}
                                </View>

                                {isPending && (
                                  <View style={styles.statusDescriptionBox}>
                                    <Text style={styles.statusDescriptionText}>
                                      ⏳ Your application is currently awaiting clearance by the Association Apex Council. You will receive an official notification once approved.
                                    </Text>
                                  </View>
                                )}

                                {isApproved && (
                                  <View style={[styles.statusDescriptionBox, { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }]}>
                                    <Text style={[styles.statusDescriptionText, { color: '#065f46' }]}>
                                      🌟 Officially Approved! Your team has been added to the championship roster and is eligible for match fixture scheduling.
                                    </Text>
                                  </View>
                                )}

                                {isRejected && (
                                  <View style={[styles.statusDescriptionBox, { backgroundColor: '#fef2f2', borderColor: '#fecaca' }]}>
                                    <Text style={[styles.statusDescriptionText, { color: '#991b1b', fontWeight: '700' }]}>
                                      Association Rejection Reason:
                                    </Text>
                                    <Text style={[styles.statusDescriptionText, { color: '#b91c1c', marginTop: 4, fontStyle: 'italic' }]}>
                                      "{r.rejection_reason || 'Roster criteria not met'}"
                                    </Text>
                                  </View>
                                )}
                              </View>
                            );
                          })
                        )}
                      </View>
                    )}
                  </View>
                )}

                {/* ══════════════════════════════════════════════════════════ */}
                {/* 4.5. ALLOCATION TAB (Match Squad & Playing XI Allocation)  */}
                {/* ══════════════════════════════════════════════════════════ */}
                {activeTab === 'allocation' && (
                  <View style={{ gap: 16 }}>
                    {/* Step 1: Match Selector */}
                    {upcomingMatches.length === 0 ? (
                      <View style={styles.emptyCard}>
                        <Text style={{ fontSize: 36, marginBottom: 8 }}>🏏</Text>
                        <Text style={styles.emptyText}>No upcoming fixtures found for your team at this time.</Text>
                        <Text style={[styles.emptyText, { fontSize: 13, color: '#64748b', marginTop: 4 }]}>
                          Once fixtures are published by the District Cricket Association, you will be able to allocate your Playing XI here.
                        </Text>
                        <TouchableOpacity
                          style={[styles.btnRegisterTeam, { marginTop: 16 }]}
                          onPress={() => setActiveTab('tournaments')}
                        >
                          <Text style={styles.btnRegisterTeamText}>🏆 Browse Active Tournaments</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <>
                        {/* Fixtures Selector Horizontal/List */}
                        <View style={styles.allocFixtureSelectorCard}>
                          <Text style={styles.allocSectionTitle}>1. Select Upcoming Fixture to Allocate</Text>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 6 }}>
                            {upcomingMatches.map((m) => {
                              const isSelected = selectedMatchForAllocation?.id === m.id;
                              const isAllocated = m.myAllocationStatus === 'SUBMITTED';
                              const oppName = m.isCurrentTeamA ? (m.team_b_name || m.teamB?.name || 'Opponent') : (m.team_a_name || m.teamA?.name || 'Opponent');

                              return (
                                <TouchableOpacity
                                  key={m.id}
                                  style={[
                                    styles.allocMatchPill,
                                    isSelected && styles.allocMatchPillSelected,
                                    isAllocated && styles.allocMatchPillDone
                                  ]}
                                  onPress={() => handleSelectMatchForAllocation(m)}
                                  activeOpacity={0.8}
                                >
                                  <View style={styles.allocMatchPillTop}>
                                    <Text style={[styles.allocMatchPillOpp, isSelected && { color: '#1d4ed8' }]}>
                                      vs {oppName}
                                    </Text>
                                    <View style={[
                                      styles.allocBadgeSmall,
                                      isAllocated ? styles.allocBadgeDone : styles.allocBadgePending
                                    ]}>
                                      <Text style={[
                                        styles.allocBadgeSmallText,
                                        isAllocated ? styles.allocBadgeDoneText : styles.allocBadgePendingText
                                      ]}>
                                        {isAllocated ? '✓ Allocated' : '⚠️ Pending'}
                                      </Text>
                                    </View>
                                  </View>
                                  <Text style={styles.allocMatchPillTour}>{m.tournament || 'District Match'}</Text>
                                  <Text style={styles.allocMatchPillDate}>📅 {m.date || 'TBD'} • ⏰ {m.time || 'TBD'}</Text>
                                  <Text style={styles.allocMatchPillVenue} numberOfLines={1}>📍 {m.venue || 'Stadium'}</Text>
                                </TouchableOpacity>
                              );
                            })}
                          </ScrollView>
                        </View>

                        {/* Step 2: Allocation Workspace for the Selected Match */}
                        {selectedMatchForAllocation && (
                          <View style={styles.allocWorkspaceCard}>
                            {/* Selected Match Summary Header */}
                            <View style={styles.allocWorkspaceHeader}>
                              <View style={{ flex: 1 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                  <Text style={styles.allocWorkspaceTitle}>
                                    vs {selectedMatchForAllocation.isCurrentTeamA
                                      ? (selectedMatchForAllocation.team_b_name || selectedMatchForAllocation.teamB?.name || 'Opponent')
                                      : (selectedMatchForAllocation.team_a_name || selectedMatchForAllocation.teamA?.name || 'Opponent')}
                                  </Text>
                                  <View style={[
                                    styles.allocBadgeSmall,
                                    selectedMatchForAllocation.myAllocationStatus === 'SUBMITTED' ? styles.allocBadgeDone : styles.allocBadgePending
                                  ]}>
                                    <Text style={[
                                      styles.allocBadgeSmallText,
                                      selectedMatchForAllocation.myAllocationStatus === 'SUBMITTED' ? styles.allocBadgeDoneText : styles.allocBadgePendingText
                                    ]}>
                                      {selectedMatchForAllocation.myAllocationStatus === 'SUBMITTED' ? '✅ Officially Allocated' : '⚠️ Allocation Required'}
                                    </Text>
                                  </View>
                                </View>
                                <Text style={styles.allocWorkspaceMeta}>
                                  🏆 {selectedMatchForAllocation.tournament || 'Tournament'} • 📍 {selectedMatchForAllocation.venue || 'Venue'} • 📅 {selectedMatchForAllocation.date} {selectedMatchForAllocation.time}
                                </Text>
                              </View>

                              {/* Quick Actions */}
                              <View style={styles.allocWorkspaceQuickActions}>
                                <TouchableOpacity
                                  style={styles.allocBtnQuickFill}
                                  onPress={autoSelectFirst11}
                                  activeOpacity={0.8}
                                >
                                  <Text style={styles.allocBtnQuickFillText}>⚡ Auto-Fill 11</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={styles.allocBtnReset}
                                  onPress={resetAllocation}
                                  activeOpacity={0.8}
                                >
                                  <Text style={styles.allocBtnResetText}>🔄 Clear</Text>
                                </TouchableOpacity>
                              </View>
                            </View>

                            {/* Counters Strip */}
                            <View style={styles.allocCountersBar}>
                              <View style={[
                                styles.allocCounterBox,
                                allocatedPlayingXI.length === 11 ? styles.allocCounterBoxValid : styles.allocCounterBoxIncomplete
                              ]}>
                                <Text style={styles.allocCounterLabel}>PLAYING XI</Text>
                                <Text style={[
                                  styles.allocCounterVal,
                                  allocatedPlayingXI.length === 11 ? { color: '#16a34a' } : { color: '#d97706' }
                                ]}>
                                  {allocatedPlayingXI.length} / 11
                                </Text>
                                <Text style={styles.allocCounterHint}>
                                  {allocatedPlayingXI.length === 11 ? '✓ Complete' : `Need ${11 - allocatedPlayingXI.length} more`}
                                </Text>
                              </View>

                              <View style={[
                                styles.allocCounterBox,
                                allocatedSubstitutes.length >= 1 ? styles.allocCounterBoxValid : styles.allocCounterBoxIncomplete
                              ]}>
                                <Text style={styles.allocCounterLabel}>SUBSTITUTES</Text>
                                <Text style={[
                                  styles.allocCounterVal,
                                  allocatedSubstitutes.length >= 1 ? { color: '#2563eb' } : { color: '#64748b' }
                                ]}>
                                  {allocatedSubstitutes.length} (Max 5)
                                </Text>
                                <Text style={styles.allocCounterHint}>
                                  {allocatedSubstitutes.length >= 1 ? '✓ Added' : 'Min 1 required'}
                                </Text>
                              </View>

                              <View style={styles.allocCounterBox}>
                                <Text style={styles.allocCounterLabel}>CAPTAIN (C)</Text>
                                <Text style={[styles.allocCounterVal, { fontSize: 13, color: allocatedCaptainId ? '#0f172a' : '#ef4444' }]} numberOfLines={1}>
                                  {allocatedCaptainId ? (squad.find(p => p.id === allocatedCaptainId)?.name || 'Selected') : 'None'}
                                </Text>
                                <Text style={styles.allocCounterHint}>
                                  {allocatedCaptainId ? '👑 Assigned' : '⚠️ Required'}
                                </Text>
                              </View>

                              <View style={styles.allocCounterBox}>
                                <Text style={styles.allocCounterLabel}>WICKET KEEPER (WK)</Text>
                                <Text style={[styles.allocCounterVal, { fontSize: 13, color: allocatedKeeperId ? '#0f172a' : '#ef4444' }]} numberOfLines={1}>
                                  {allocatedKeeperId ? (squad.find(p => p.id === allocatedKeeperId)?.name || 'Selected') : 'None'}
                                </Text>
                                <Text style={styles.allocCounterHint}>
                                  {allocatedKeeperId ? '🧤 Assigned' : '⚠️ Required'}
                                </Text>
                              </View>
                            </View>

                            {/* Feedback Banner */}
                            {allocationFeedback && (
                              <View style={[
                                styles.feedbackBanner,
                                allocationFeedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError,
                                { marginHorizontal: 16, marginTop: 12 }
                              ]}>
                                <Text style={styles.feedbackText}>{allocationFeedback.message}</Text>
                              </View>
                            )}

                            {/* Player Filter and Search */}
                            <View style={styles.allocSearchFilterBar}>
                              <View style={{ flex: 1, minWidth: 200 }}>
                                <TextInput
                                  style={styles.allocSearchInput}
                                  placeholder="Search squad player by name or jersey..."
                                  placeholderTextColor="#94a3b8"
                                  value={allocationSearch}
                                  onChangeText={setAllocationSearch}
                                />
                              </View>
                              <View style={styles.allocFilterPills}>
                                {['ALL', 'BATSMAN', 'BOWLER', 'ALL-ROUNDER', 'WICKET KEEPER'].map((r) => (
                                  <TouchableOpacity
                                    key={r}
                                    style={[
                                      styles.allocRolePill,
                                      allocationFilterRole === r && styles.allocRolePillActive
                                    ]}
                                    onPress={() => setAllocationFilterRole(r)}
                                  >
                                    <Text style={[
                                      styles.allocRolePillText,
                                      allocationFilterRole === r && styles.allocRolePillTextActive
                                    ]}>
                                      {r === 'ALL' ? 'All Squad' : r}
                                    </Text>
                                  </TouchableOpacity>
                                ))}
                              </View>
                            </View>

                            {/* Squad Player List */}
                            <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
                              <Text style={styles.allocSectionTitle}>
                                Squad Players ({squad.length}) • Click "+ Playing XI" or "+ Substitute"
                              </Text>

                              <View style={{ gap: 8, marginTop: 8 }}>
                                {squad
                                  .filter(p => {
                                    if (allocationFilterRole !== 'ALL') {
                                      const pRole = (p.role || '').toUpperCase();
                                      if (!pRole.includes(allocationFilterRole.replace('-', ' '))) return false;
                                    }
                                    if (allocationSearch.trim()) {
                                      const q = allocationSearch.toLowerCase();
                                      return (p.name || '').toLowerCase().includes(q) ||
                                        String(p.jerseyNumber || p.jersey || '').includes(q);
                                    }
                                    return true;
                                  })
                                  .map((p, idx) => {
                                    const inXI = allocatedPlayingXI.includes(p.id);
                                    const inSub = allocatedSubstitutes.includes(p.id);
                                    const isCap = allocatedCaptainId === p.id;
                                    const isWk = allocatedKeeperId === p.id;
                                    const xiIndex = allocatedPlayingXI.indexOf(p.id);

                                    return (
                                      <View
                                        key={p.id || idx}
                                        style={[
                                          styles.allocPlayerRow,
                                          inXI && styles.allocPlayerRowXI,
                                          inSub && styles.allocPlayerRowSub
                                        ]}
                                      >
                                        {/* Jersey & Number */}
                                        <View style={[
                                          styles.allocJerseyCircle,
                                          inXI ? styles.allocJerseyCircleXI : (inSub ? styles.allocJerseyCircleSub : {})
                                        ]}>
                                          <Text style={[
                                            styles.allocJerseyText,
                                            inXI ? styles.allocJerseyTextXI : {}
                                          ]}>
                                            {p.jerseyNumber || p.jersey || idx + 1}
                                          </Text>
                                        </View>

                                        {/* Player Info */}
                                        <View style={{ flex: 1, minWidth: 140 }}>
                                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                            <Text style={styles.allocPlayerName}>{p.name}</Text>
                                            {inXI && (
                                              <View style={styles.allocTagXI}>
                                                <Text style={styles.allocTagXIText}>XI #{xiIndex + 1}</Text>
                                              </View>
                                            )}
                                            {inSub && (
                                              <View style={styles.allocTagSub}>
                                                <Text style={styles.allocTagSubText}>SUB</Text>
                                              </View>
                                            )}
                                            {isCap && (
                                              <View style={styles.allocTagCap}>
                                                <Text style={styles.allocTagCapText}>👑 Captain</Text>
                                              </View>
                                            )}
                                            {isWk && (
                                              <View style={styles.allocTagWk}>
                                                <Text style={styles.allocTagWkText}>🧤 Wicket Keeper</Text>
                                              </View>
                                            )}
                                          </View>
                                          <Text style={styles.allocPlayerStyles}>
                                            {p.role || 'Player'} • Bat: {p.battingStyle || 'Right Hand'} • Bowl: {p.bowlingStyle || 'None'}
                                          </Text>
                                        </View>

                                        {/* Leadership Options (If in Playing XI) */}
                                        {inXI && (
                                          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                                            <TouchableOpacity
                                              style={[
                                                styles.allocLeaderBtn,
                                                isCap && styles.allocLeaderBtnActive
                                              ]}
                                              onPress={() => setAllocatedCaptainId(isCap ? '' : p.id)}
                                              activeOpacity={0.7}
                                            >
                                              <Text style={[
                                                styles.allocLeaderBtnText,
                                                isCap && styles.allocLeaderBtnTextActive
                                              ]}>
                                                {isCap ? '👑 Captain' : '(C)'}
                                              </Text>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                              style={[
                                                styles.allocLeaderBtn,
                                                isWk && styles.allocLeaderBtnWkActive
                                              ]}
                                              onPress={() => setAllocatedKeeperId(isWk ? '' : p.id)}
                                              activeOpacity={0.7}
                                            >
                                              <Text style={[
                                                styles.allocLeaderBtnText,
                                                isWk && styles.allocLeaderBtnTextActive
                                              ]}>
                                                {isWk ? '🧤 Keeper' : '(WK)'}
                                              </Text>
                                            </TouchableOpacity>
                                          </View>
                                        )}

                                        {/* Action Buttons: Playing XI / Substitute */}
                                        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                                          <TouchableOpacity
                                            style={[
                                              styles.allocBtnToggleXI,
                                              inXI && styles.allocBtnToggleXIActive
                                            ]}
                                            onPress={() => togglePlayingXI(p.id)}
                                            activeOpacity={0.8}
                                          >
                                            <Text style={[
                                              styles.allocBtnToggleXIText,
                                              inXI && styles.allocBtnToggleXITextActive
                                            ]}>
                                              {inXI ? '✓ In XI' : '+ Playing XI'}
                                            </Text>
                                          </TouchableOpacity>

                                          <TouchableOpacity
                                            style={[
                                              styles.allocBtnToggleSub,
                                              inSub && styles.allocBtnToggleSubActive
                                            ]}
                                            onPress={() => toggleSubstitute(p.id)}
                                            activeOpacity={0.8}
                                          >
                                            <Text style={[
                                              styles.allocBtnToggleSubText,
                                              inSub && styles.allocBtnToggleSubTextActive
                                            ]}>
                                              {inSub ? '✓ Sub' : '+ Sub'}
                                            </Text>
                                          </TouchableOpacity>
                                        </View>
                                      </View>
                                    );
                                  })}
                              </View>
                            </View>

                            {/* Summary & Submission Footer Card */}
                            <View style={styles.allocSubmitCard}>
                              <View style={styles.allocSubmitCardHeader}>
                                <Text style={styles.allocSubmitTitle}>Finalize & Transmit Allocation</Text>
                                <Text style={styles.allocSubmitSub}>
                                  Playing XI must have exactly 11 players. Substitutes must have 1-5 players.
                                </Text>
                              </View>

                              {/* Leadership Dropdowns */}
                              <View style={styles.allocLeadershipRow}>
                                <View style={{ flex: 1, minWidth: 200 }}>
                                  <Text style={styles.allocFormLabel}>Match Captain (C) *</Text>
                                  <View style={styles.allocSelectWrap}>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
                                      {allocatedPlayingXI.length === 0 ? (
                                        <Text style={{ fontSize: 13, color: '#94a3b8', fontStyle: 'italic', paddingVertical: 6 }}>
                                          Add players to Playing XI first to choose captain
                                        </Text>
                                      ) : (
                                        allocatedPlayingXI.map(pId => {
                                          const pl = squad.find(s => s.id === pId);
                                          const isSelected = allocatedCaptainId === pId;
                                          return (
                                            <TouchableOpacity
                                              key={`cap-${pId}`}
                                              style={[styles.allocSelectChip, isSelected && styles.allocSelectChipActive]}
                                              onPress={() => setAllocatedCaptainId(pId)}
                                            >
                                              <Text style={[styles.allocSelectChipText, isSelected && styles.allocSelectChipTextActive]}>
                                                👑 {pl?.name || pId}
                                              </Text>
                                            </TouchableOpacity>
                                          );
                                        })
                                      )}
                                    </ScrollView>
                                  </View>
                                </View>

                                <View style={{ flex: 1, minWidth: 200 }}>
                                  <Text style={styles.allocFormLabel}>Wicket Keeper (WK) *</Text>
                                  <View style={styles.allocSelectWrap}>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
                                      {allocatedPlayingXI.length === 0 ? (
                                        <Text style={{ fontSize: 13, color: '#94a3b8', fontStyle: 'italic', paddingVertical: 6 }}>
                                          Add players to Playing XI first to choose keeper
                                        </Text>
                                      ) : (
                                        allocatedPlayingXI.map(pId => {
                                          const pl = squad.find(s => s.id === pId);
                                          const isSelected = allocatedKeeperId === pId;
                                          return (
                                            <TouchableOpacity
                                              key={`wk-${pId}`}
                                              style={[styles.allocSelectChip, isSelected && styles.allocSelectChipActive]}
                                              onPress={() => setAllocatedKeeperId(pId)}
                                            >
                                              <Text style={[styles.allocSelectChipText, isSelected && styles.allocSelectChipTextActive]}>
                                                🧤 {pl?.name || pId}
                                              </Text>
                                            </TouchableOpacity>
                                          );
                                        })
                                      )}
                                    </ScrollView>
                                  </View>
                                </View>
                              </View>

                              {/* Submit Button */}
                              <TouchableOpacity
                                style={[
                                  styles.allocSubmitBtn,
                                  (allocatedPlayingXI.length !== 11 || allocatedSubstitutes.length === 0 || isSubmittingAllocation) && styles.allocSubmitBtnDisabled
                                ]}
                                onPress={handleSubmitAllocation}
                                disabled={allocatedPlayingXI.length !== 11 || allocatedSubstitutes.length === 0 || isSubmittingAllocation}
                                activeOpacity={0.85}
                              >
                                {isSubmittingAllocation ? (
                                  <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                  <Text style={styles.allocSubmitBtnText}>
                                    📋 Lock & Transmit Official Match Allocation ({allocatedPlayingXI.length} XI + {allocatedSubstitutes.length} Subs)
                                  </Text>
                                )}
                              </TouchableOpacity>

                              {allocatedPlayingXI.length !== 11 && (
                                <Text style={styles.allocSubmitHelp}>
                                  ⚠️ You must select exactly 11 players for the Playing XI before submitting (Currently: {allocatedPlayingXI.length}/11).
                                </Text>
                              )}
                            </View>
                          </View>
                        )}
                      </>
                    )}
                  </View>
                )}

                {/* ══════════════════════════════════════════════════════════ */}
                {/* 5. SCHEDULE TAB                                            */}
                {/* ══════════════════════════════════════════════════════════ */}
                {activeTab === 'schedule' && (
                  <View>
                    <View style={styles.card}>
                      <View style={styles.cardHeader}>
                        <View>
                          <Text style={styles.cardTitle}>Upcoming Match Fixtures</Text>
                          <Text style={styles.cardSubtitle}>Association scheduled matches and reporting times</Text>
                        </View>
                        <View style={styles.verifiedTag}>
                          <Text style={styles.verifiedTagText}>📅 {upcomingMatches.length} Fixtures</Text>
                        </View>
                      </View>
                    </View>

                    {upcomingMatches.length === 0 ? (
                      <View style={styles.emptyCard}>
                        <Text style={{ fontSize: 32, marginBottom: 8 }}>📅</Text>
                        <Text style={styles.emptyText}>No upcoming fixtures currently scheduled.</Text>
                        <TouchableOpacity
                          style={[styles.btnRegisterTeam, { marginTop: 14 }]}
                          onPress={() => setActiveTab('tournaments')}
                        >
                          <Text style={styles.btnRegisterTeamText}>Browse Championships to Participate</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      upcomingMatches.map((m, idx) => {
                        const mTeamAId = m.teamAId || m.team_a_id || safeTeamId(m.teamA);
                        const mNameA = m.team_a_name || safeTeamName(m.teamA);
                        const mNameB = m.team_b_name || safeTeamName(m.teamB);
                        const isTeamA = (mTeamAId && mTeamAId === teamId) || (mNameA && mNameA.toLowerCase().includes(String(teamName || '').toLowerCase()));
                        const oppName = isTeamA
                          ? (mNameB || 'Opponent Club')
                          : (mNameA || 'Opponent Club');

                        return (
                          <View key={m.id || idx} style={styles.matchCard}>
                            <View style={styles.matchCardHeader}>
                              <Text style={styles.matchCardTournament}>{m.tournament || m.tournament_name || 'District League 2026'}</Text>
                              <View style={[styles.statusPill, styles.statusPillScheduled]}>
                                <Text style={styles.statusPillText}>{m.status || 'SCHEDULED'}</Text>
                              </View>
                            </View>

                            <View style={styles.matchCardBody}>
                              <View style={styles.matchTeamSide}>
                                <Text style={styles.matchTeamTitle} numberOfLines={1}>{teamName}</Text>
                              </View>
                              <Text style={styles.matchVsSmall}>VS</Text>
                              <View style={styles.matchTeamSide}>
                                <Text style={styles.matchTeamTitle} numberOfLines={1}>{oppName}</Text>
                              </View>
                            </View>

                            <View style={styles.matchCardFooter}>
                              <Text style={styles.matchFooterText}>📍 {m.venue || 'District Stadium'}</Text>
                              <Text style={styles.matchFooterText}>📅 {m.date || 'Scheduled'} • {m.time || '09:30 AM'}</Text>
                              <Text style={styles.matchFooterText}>⚡ {m.overs || 20} Overs/side</Text>
                            </View>

                            <TouchableOpacity
                              style={styles.matchDayMapBtn}
                              onPress={() => {
                                const venueStr = m.venue || 'Kamarajar Stadium Virudhunagar';
                                const url = (m as any).venue_maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venueStr + ' Tamil Nadu')}`;
                                if (Platform.OS === 'web' && typeof window !== 'undefined') {
                                  window.open(url, '_blank');
                                } else {
                                  Linking.openURL(url).catch(() => {});
                                }
                              }}
                            >
                              <Text style={styles.matchDayMapBtnText}>🗺️ View Ground Location on Google Maps</Text>
                            </TouchableOpacity>
                          </View>
                        );
                      })
                    )}
                  </View>
                )}

                {/* ══════════════════════════════════════════════════════════ */}
                {/* 6. MATCHES TAB                                             */}
                {/* ══════════════════════════════════════════════════════════ */}
                {activeTab === 'matches' && (
                  <View>
                    {/* Match Filter Bar */}
                    <View style={styles.matchFilterBar}>
                      {(['ALL', 'LIVE', 'SCHEDULED', 'POSTPONED', 'COMPLETED'] as const).map(tabKey => (
                        <TouchableOpacity
                          key={tabKey}
                          style={[styles.filterPill, matchFilter === tabKey && styles.filterPillActive]}
                          onPress={() => setMatchFilter(tabKey)}
                        >
                          <Text style={[styles.filterPillText, matchFilter === tabKey && styles.filterPillTextActive]}>
                            {tabKey}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {/* Match Cards List */}
                    {filteredMatches.length === 0 ? (
                      <View style={styles.emptyCard}>
                        <Text style={styles.emptyText}>No {matchFilter.toLowerCase()} matches found for {teamName}.</Text>
                      </View>
                    ) : (
                      filteredMatches.map((m, idx) => {
                        const statusUpper = (m.status || 'SCHEDULED').toUpperCase();
                        const isLive = statusUpper === 'LIVE';
                        const isCompleted = statusUpper === 'COMPLETED';
                        const isPostponed = statusUpper === 'POSTPONED' || m.isPostponed;

                        return (
                          <View key={m.id || idx} style={[styles.matchCard, isPostponed && { borderLeftColor: '#f59e0b', borderLeftWidth: 4 }]}>
                            <View style={styles.matchCardHeader}>
                              <Text style={styles.matchCardTournament}>{m.tournament || m.tournament_name || 'Virudhunagar League 2026'}</Text>
                              <View style={[
                                styles.statusPill,
                                isLive ? styles.statusPillLive : isCompleted ? styles.statusPillCompleted : isPostponed ? { backgroundColor: '#fef3c7' } : styles.statusPillScheduled
                              ]}>
                                <Text style={[styles.statusPillText, isPostponed && { color: '#b45309' }]}>
                                  {isPostponed ? '⏸️ POSTPONED' : statusUpper}
                                </Text>
                              </View>
                            </View>

                            {/* Opponents & Scores */}
                            <View style={styles.matchCardBody}>
                              <View style={styles.matchTeamSide}>
                                <Text style={styles.matchTeamTitle} numberOfLines={1}>
                                  {safeTeamName(m.teamA, m.team_a_name || teamName)}
                                </Text>
                                {m.scoreA ? <Text style={styles.matchScoreText}>{m.scoreA}</Text> : null}
                              </View>
                              <Text style={styles.matchVsSmall}>VS</Text>
                              <View style={styles.matchTeamSide}>
                                <Text style={styles.matchTeamTitle} numberOfLines={1}>
                                  {safeTeamName(m.teamB, m.team_b_name || 'Strikers')}
                                </Text>
                                {m.scoreB ? <Text style={styles.matchScoreText}>{m.scoreB}</Text> : null}
                              </View>
                            </View>

                            {/* Venue & Date */}
                            <View style={styles.matchCardFooter}>
                              <Text style={styles.matchFooterText}>📍 {m.venue || 'Kamarajar Stadium'}</Text>
                              <Text style={styles.matchFooterText}>📅 {m.date || 'Today'} • {m.time || '09:30 AM'}</Text>
                            </View>

                            {isPostponed && (
                              <View style={{ backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 8, padding: 8, marginTop: 8 }}>
                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#b45309' }}>⚠️ POSTPONEMENT REASON</Text>
                                <Text style={{ fontSize: 12, color: '#92400e', marginTop: 2 }}>
                                  {m.postponementReason || m.postponement?.reason || m.result || 'Fixture postponed by administration.'}
                                </Text>
                              </View>
                            )}

                            {m.result && !isPostponed ? (
                              <View style={styles.resultBanner}>
                                <Text style={styles.resultBannerText}>🏆 {m.result}</Text>
                              </View>
                            ) : null}
                          </View>
                        );
                      })
                    )}
                  </View>
                )}

                {/* ══════════════════════════════════════════════════════════ */}
                {/* 6b. POSTPONED MATCHES TAB                                   */}
                {/* ══════════════════════════════════════════════════════════ */}
                {activeTab === 'postponed' && (
                  <View>
                    <View style={styles.sectionHeaderCard}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <View style={[styles.kpiIconWrap, { backgroundColor: '#fef3c7' }]}>
                          <Text style={{ fontSize: 20 }}>⏸️</Text>
                        </View>
                        <View>
                          <Text style={styles.sectionTitle}>Postponed Fixtures</Text>
                          <Text style={styles.sectionSubtitle}>
                            Showing official fixtures involving {teamName} that have been postponed or are awaiting rescheduling
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: '#fef3c7', borderColor: '#f59e0b', borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }]}>
                        <Text style={[styles.statusBadgeText, { color: '#b45309', fontWeight: '700', fontSize: 12 }]}>
                          {postponedMatches.length} Postponed
                        </Text>
                      </View>
                    </View>

                    {postponedMatches.length === 0 ? (
                      <View style={styles.emptyCard}>
                        <Text style={{ fontSize: 32, marginBottom: 8 }}>✅</Text>
                        <Text style={styles.emptyTitle}>No Postponed Matches</Text>
                        <Text style={styles.emptyText}>
                          All fixtures involving {teamName} are proceeding according to their official schedules.
                        </Text>
                      </View>
                    ) : (
                      postponedMatches.map((m: any, idx: number) => {
                        const mTeamAId = m.teamAId || m.team_a_id || safeTeamId(m.teamA);
                        const mNameA = m.team_a_name || safeTeamName(m.teamA);
                        const mNameB = m.team_b_name || safeTeamName(m.teamB);
                        const isTeamA =
                          (mTeamAId && mTeamAId === teamId) ||
                          (mNameA && mNameA.toLowerCase().includes(String(teamName || '').toLowerCase()));
                        const opponentName = isTeamA
                          ? (mNameB || 'Opponent Club')
                          : (mNameA || 'Opponent Club');
                        const origDate = m.originalDate || m.postponement?.original_date || m.date || m.match_date || 'TBD';
                        const origTime = m.originalTime || m.postponement?.original_time || m.time || m.match_time || '';
                        const reason = m.postponementReason || m.postponement?.reason || m.result || 'Postponed due to administrative or weather conditions';
                        const reschedDate = m.rescheduledDate || m.postponement?.rescheduled_date;
                        const reschedTime = m.rescheduledTime || m.postponement?.rescheduled_time;

                        return (
                          <View key={m.id || `postponed-${idx}`} style={[styles.matchCard, { borderLeftColor: '#f59e0b', borderLeftWidth: 4 }]}>
                            <View style={styles.matchCardHeader}>
                              <View>
                                <Text style={styles.matchTournamentName}>
                                  {m.tournament || m.tournament_name || 'Virudhunagar Premier League 2026'}
                                </Text>
                                <Text style={styles.matchFormatText}>
                                  Match #{m.id} • {m.format || 'T20'} ({m.overs || 20} Overs)
                                </Text>
                              </View>
                              <View style={[styles.statusBadge, { backgroundColor: '#fef3c7', borderColor: '#f59e0b', borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }]}>
                                <Text style={[styles.statusBadgeText, { color: '#b45309', fontWeight: '700', fontSize: 12 }]}>⏸️ POSTPONED</Text>
                              </View>
                            </View>

                            {/* Opponent & Matchup */}
                            <View style={styles.matchCardBody}>
                              <View style={styles.matchTeamSide}>
                                <Text style={styles.matchTeamTitle} numberOfLines={1}>
                                  {isTeamA ? teamName : opponentName}
                                </Text>
                                <Text style={{ fontSize: 11, color: '#64748b' }}>{isTeamA ? '(Your Club)' : 'Opponent'}</Text>
                              </View>
                              <Text style={styles.matchVsSmall}>VS</Text>
                              <View style={styles.matchTeamSide}>
                                <Text style={styles.matchTeamTitle} numberOfLines={1}>
                                  {isTeamA ? opponentName : teamName}
                                </Text>
                                <Text style={{ fontSize: 11, color: '#64748b' }}>{isTeamA ? 'Opponent' : '(Your Club)'}</Text>
                              </View>
                            </View>

                            {/* Details Grid: Opponent, Original Date, Venue */}
                            <View style={[styles.matchCardFooter, { flexDirection: 'column', gap: 6, alignItems: 'flex-start' }]}>
                              <Text style={styles.matchFooterText}>
                                🏏 <Text style={{ fontWeight: '700' }}>Opponent:</Text> {opponentName}
                              </Text>
                              <Text style={styles.matchFooterText}>
                                📅 <Text style={{ fontWeight: '700' }}>Original Scheduled Date:</Text> {origDate} {origTime ? `at ${origTime}` : ''}
                              </Text>
                              <Text style={styles.matchFooterText}>
                                📍 <Text style={{ fontWeight: '700' }}>Venue:</Text> {m.venue || 'Kamarajar District Stadium'}
                              </Text>
                            </View>

                            {/* Postponement Reason Box */}
                            <View style={{ backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 8, padding: 10, marginTop: 8 }}>
                              <Text style={{ fontSize: 11, fontWeight: '700', color: '#b45309', textTransform: 'uppercase' }}>
                                ⚠️ Postponement Reason
                              </Text>
                              <Text style={{ fontSize: 13, color: '#92400e', marginTop: 3 }}>
                                {reason}
                              </Text>
                            </View>

                            {/* Match Situation at Postponement */}
                            {Boolean(m.postponement?.postponed_score_display || m.postponedScoreDisplay || m.scoreA) && (
                              <View style={{ backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fed7aa', borderRadius: 8, padding: 10, marginTop: 8 }}>
                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#c2410c', textTransform: 'uppercase' }}>
                                  📊 Match Situation at Postponement
                                </Text>
                                <Text style={{ fontSize: 13, color: '#9a3412', fontWeight: '700', marginTop: 3 }}>
                                  {m.postponement?.postponed_score_display || m.postponedScoreDisplay || (
                                    m.scoreA ? `${safeTeamName(m.teamA, m.team_a_name || 'Team A')}: ${m.scoreA}${m.scoreB && m.scoreB !== 'Yet to bat' ? ` • ${safeTeamName(m.teamB, m.team_b_name || 'Team B')}: ${m.scoreB}` : ''}` : 'Postponed before match start (0 overs bowled)'
                                  )}
                                </Text>
                              </View>
                            )}

                            {/* Rescheduled Date Status */}
                            <View style={{ backgroundColor: reschedDate ? '#ecfdf5' : '#f8fafc', borderWidth: 1, borderColor: reschedDate ? '#a7f3d0' : '#e2e8f0', borderRadius: 8, padding: 10, marginTop: 8 }}>
                              <Text style={{ fontSize: 11, fontWeight: '700', color: reschedDate ? '#065f46' : '#64748b', textTransform: 'uppercase' }}>
                                🗓️ Rescheduling Status
                              </Text>
                              {reschedDate ? (
                                <Text style={{ fontSize: 13, color: '#047857', fontWeight: '700', marginTop: 3 }}>
                                  ✓ Rescheduled to: {reschedDate} {reschedTime ? `at ${reschedTime}` : ''}
                                </Text>
                              ) : (
                                <Text style={{ fontSize: 13, color: '#64748b', fontStyle: 'italic', marginTop: 3 }}>
                                  ⏳ Awaiting new schedule announcement by District Cricket Association.
                                </Text>
                              )}
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>
                )}

                {/* ══════════════════════════════════════════════════════════ */}
                {/* 7. SCORECARD TAB                                           */}
                {/* ══════════════════════════════════════════════════════════ */}
                {activeTab === 'scorecard' && (
                  <View>
                    <View style={styles.card}>
                      <View style={styles.cardHeader}>
                        <Text style={styles.cardTitle}>Official Match Scorecards</Text>
                        <Text style={styles.cardSubtitle}>Select a match to examine official ball-by-ball certified records</Text>
                      </View>

                      {matches.length === 0 ? (
                        <View style={styles.emptyCard}>
                          <Text style={styles.emptyText}>No matches available to display scorecards.</Text>
                        </View>
                      ) : (
                        <View style={{ gap: 10, marginTop: 10 }}>
                          {matches.map((m, idx) => (
                            <TouchableOpacity
                              key={m.id || idx}
                              style={styles.scorecardSelectCard}
                              onPress={() => handleOpenScorecard(m.id || `M${idx + 1}`)}
                            >
                              <View style={{ flex: 1 }}>
                                <Text style={styles.scorecardSelectTitle}>
                                  🏏 {safeTeamName(m.teamA, m.team_a_name || teamName)} vs {safeTeamName(m.teamB, m.team_b_name || 'Opponent')}
                                </Text>
                                <Text style={styles.scorecardSelectSub}>
                                  {m.tournament || 'District Match'} • {m.venue || 'Stadium'} • {m.date || '2026'}
                                </Text>
                              </View>
                              <View style={styles.btnInspectScorecard}>
                                <Text style={styles.btnInspectScorecardText}>View Scorecard 📊</Text>
                              </View>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                    </View>
                  </View>
                )}

                {/* ══════════════════════════════════════════════════════════ */}
                {/* 8. STATISTICS TAB                                          */}
                {/* ══════════════════════════════════════════════════════════ */}
                {activeTab === 'statistics' && (
                  <View>
                    {/* Team Overall Record */}
                    <View style={styles.card}>
                      <Text style={styles.cardTitle}>Official Team Season Record</Text>
                      <Text style={styles.cardSubtitle}>Derived directly from completed match scorecards</Text>

                      <View style={styles.statsGrid}>
                        <View style={styles.statBox}>
                          <Text style={styles.statBoxVal}>{teamStats?.matchesPlayed ?? 0}</Text>
                          <Text style={styles.statBoxLbl}>Matches</Text>
                        </View>
                        <View style={styles.statBox}>
                          <Text style={[styles.statBoxVal, { color: '#10b981' }]}>{teamStats?.matchesWon ?? 0}</Text>
                          <Text style={styles.statBoxLbl}>Won</Text>
                        </View>
                        <View style={styles.statBox}>
                          <Text style={[styles.statBoxVal, { color: '#ef4444' }]}>{teamStats?.matchesLost ?? 0}</Text>
                          <Text style={styles.statBoxLbl}>Lost</Text>
                        </View>
                        <View style={styles.statBox}>
                          <Text style={[styles.statBoxVal, { color: '#f59e0b' }]}>
                            {teamStats?.winRate !== undefined && teamStats?.winRate !== null ? `${teamStats.winRate}%` : '0%'}
                          </Text>
                          <Text style={styles.statBoxLbl}>Win Rate</Text>
                        </View>
                        <View style={styles.statBox}>
                          <Text style={[styles.statBoxVal, { color: '#d97706' }]}>{teamStats?.points ?? 0}</Text>
                          <Text style={styles.statBoxLbl}>Points</Text>
                        </View>
                        <View style={styles.statBox}>
                          <Text style={styles.statBoxVal}>{teamStats?.totalRunsScored ?? 0}</Text>
                          <Text style={styles.statBoxLbl}>Total Runs</Text>
                        </View>
                        <View style={styles.statBox}>
                          <Text style={styles.statBoxVal}>{teamStats?.totalWicketsTaken ?? 0}</Text>
                          <Text style={styles.statBoxLbl}>Wickets</Text>
                        </View>
                        <View style={styles.statBox}>
                          <Text style={[styles.statBoxVal, { color: '#38bdf8' }]}>{teamStats?.highestScore ?? 0}</Text>
                          <Text style={styles.statBoxLbl}>Highest Total</Text>
                        </View>
                        <View style={styles.statBox}>
                          <Text style={styles.statBoxVal}>{teamStats?.lowestScore ?? 0}</Text>
                          <Text style={styles.statBoxLbl}>Lowest Total</Text>
                        </View>
                      </View>
                    </View>

                    {/* Squad Top Performers */}
                    <View style={styles.card}>
                      <Text style={styles.cardTitle}>Top Squad Performers</Text>
                      <Text style={styles.cardSubtitle}>Individual player performance totals this season</Text>

                      {playerStats.length === 0 ? (
                        <View style={{ marginTop: 10 }}>
                          <View style={styles.detailRow}>
                            <Text style={styles.detailLabel}>🏏 Leading Run Scorer:</Text>
                            <Text style={styles.detailValueBold}>—</Text>
                          </View>
                          <View style={styles.detailRow}>
                            <Text style={styles.detailLabel}>⚡ Leading Wicket Taker:</Text>
                            <Text style={styles.detailValueBold}>—</Text>
                          </View>
                          <View style={styles.detailRow}>
                            <Text style={styles.detailLabel}>🌟 Best All-Rounder:</Text>
                            <Text style={styles.detailValueBold}>—</Text>
                          </View>
                          <View style={styles.detailRow}>
                            <Text style={styles.detailLabel}>🧤 Most Dismissals:</Text>
                            <Text style={styles.detailValueBold}>—</Text>
                          </View>
                          <Text style={{ fontSize: 12, color: '#64748b', marginTop: 8 }}>
                            No completed match statistics recorded yet.
                          </Text>
                        </View>
                      ) : (
                        playerStats.map((p, idx) => (
                          <View key={idx} style={styles.detailRow}>
                            <Text style={styles.detailLabel}>{p.name} ({p.role}):</Text>
                            <Text style={styles.detailValueBold}>
                              {p.runs ? `${p.runs} runs` : ''} {p.wickets ? `• ${p.wickets} wkts` : ''}
                            </Text>
                          </View>
                        ))
                      )}
                    </View>
                  </View>
                )}

                {/* ══════════════════════════════════════════════════════════ */}
                {/* 9. NOTIFICATIONS TAB                                       */}
                {/* ══════════════════════════════════════════════════════════ */}
                {activeTab === 'notifications' && (
                  <View>
                    <View style={styles.card}>
                      <View style={styles.cardHeader}>
                        <Text style={styles.cardTitle}>Official Bulletins & Notices</Text>
                        <Text style={styles.cardSubtitle}>District Cricket Association Official Communications</Text>
                      </View>

                      {notifications.length === 0 ? (
                        <View style={styles.emptyCard}>
                          <Text style={styles.emptyText}>No notifications at this time.</Text>
                        </View>
                      ) : (
                        notifications.map((notif, idx) => {
                          const isRead = notif.isRead || notif.read;
                          return (
                            <View key={notif.id || notif._id || idx} style={[styles.notifItem, isRead && { opacity: 0.75 }]}>
                              <View style={styles.notifIconCircle}>
                                <Text style={styles.notifIcon}>{notif.type === 'MATCH' ? '🏏' : '📢'}</Text>
                              </View>
                              <View style={{ flex: 1, marginLeft: 12 }}>
                                <View style={styles.notifHeaderRow}>
                                  <Text style={styles.notifTitle}>{notif.title}</Text>
                                  <Text style={styles.notifDate}>
                                    {new Date(notif.createdAt || Date.now()).toLocaleDateString()}
                                  </Text>
                                </View>
                                <Text style={styles.notifMessage}>{notif.message}</Text>
                                {notif.link ? (
                                  <TouchableOpacity
                                    style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, alignSelf: 'flex-start' }}
                                    onPress={() => {
                                      if (Platform.OS === 'web' && typeof window !== 'undefined') {
                                        window.open(notif.link, '_blank');
                                      } else {
                                        Linking.openURL(notif.link).catch(() => {});
                                      }
                                    }}
                                  >
                                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#1d4ed8' }}>📍 View Venue on Google Maps ↗</Text>
                                  </TouchableOpacity>
                                ) : null}
                                {!isRead && (
                                  <TouchableOpacity
                                    style={{ marginTop: 6, alignSelf: 'flex-start' }}
                                    onPress={() => handleMarkNotifRead(notif.id || notif._id)}
                                  >
                                    <Text style={{ color: '#f59e0b', fontSize: 11, fontWeight: 'bold' }}>
                                      ✓ Mark as Read
                                    </Text>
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

                {/* ══════════════════════════════════════════════════════════ */}
                {/* 10. PROFILE TAB (TEAM & COACH MANAGEMENT)                   */}
                {/* ══════════════════════════════════════════════════════════ */}
                {activeTab === 'profile' && (
                  <View>
                    {/* Team Crest & Official Brand Card */}
                    <View style={[styles.card, { marginBottom: 16 }]}>
                      <View style={styles.cardHeader}>
                        <View>
                          <Text style={styles.cardTitle}>Team Crest & Club Identity</Text>
                          <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                            Official team emblem stored directly in MongoDB database
                          </Text>
                        </View>
                        <TouchableOpacity style={styles.editBtnSmall} onPress={handleOpenEditProfile}>
                          <Text style={styles.editBtnSmallText}>Update Logo & Details ✏️</Text>
                        </TouchableOpacity>
                      </View>

                      <View style={styles.teamProfileHeroRow}>
                        <View style={styles.teamLogoBigFrame}>
                          {resolvePhotoUrl(profile?.photo || profile?.logo || profile?.image_path) ? (
                            <Image
                              source={{ uri: resolvePhotoUrl(profile.photo || profile.logo || profile.image_path)! }}
                              style={styles.teamLogoBigImg}
                              resizeMode="cover"
                            />
                          ) : (
                            <View style={styles.teamLogoBigPlaceholder}>
                              <Text style={styles.teamLogoBigInitial}>
                                {(teamName || 'T').charAt(0).toUpperCase()}
                              </Text>
                            </View>
                          )}
                          <TouchableOpacity
                            style={styles.logoEditBadgeBtn}
                            onPress={handleOpenEditProfile}
                            activeOpacity={0.85}
                          >
                            <Ionicons name="camera" size={13} color="#ffffff" />
                            <Text style={styles.logoEditBadgeText}>Edit</Text>
                          </TouchableOpacity>
                        </View>

                        <View style={{ flex: 1, marginLeft: 16, minWidth: 0 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                            <Text style={styles.teamProfileHeroTitle}>{teamName}</Text>
                            <View style={styles.verifiedMiniBadge}>
                              <Ionicons name="checkmark-circle" size={13} color="#15803d" />
                              <Text style={styles.verifiedMiniBadgeText}>AFFILIATED</Text>
                            </View>
                          </View>
                          <Text style={styles.teamProfileHeroSub}>
                            {division} District • Official ID: <Text style={{ color: '#0f172a', fontWeight: '700' }}>{displayTeamId}</Text>
                          </Text>
                          <Text style={styles.teamProfileHeroGround}>
                            📍 {homeGround}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Coach & Management Details */}
                    <View style={styles.card}>
                      <View style={styles.cardHeader}>
                        <Text style={styles.cardTitle}>Team Manager & Management Profile</Text>
                        <TouchableOpacity style={styles.editBtnSmall} onPress={handleOpenEditProfile}>
                          <Text style={styles.editBtnSmallText}>Edit Details ✏️</Text>
                        </TouchableOpacity>
                      </View>

                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Team Incharge Name:</Text>
                        <Text style={styles.detailValueBold}>{coachName}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Registered Team Email:</Text>
                        <Text style={styles.detailValue}>{coachEmail}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Manager Mobile / Phone:</Text>
                        <Text style={styles.detailValueBold}>{coachPhone}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Team Certification:</Text>
                        <Text style={styles.detailValue}>{certification}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Home Stadium / Ground:</Text>
                        <Text style={styles.detailValue}>{homeGround}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Appointed Captain:</Text>
                        <Text style={[styles.detailValueBold, { color: captain ? '#d97706' : '#94a3b8' }]}>
                          {captain || 'Not Assigned'}
                        </Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Appointed Vice-Captain:</Text>
                        <Text style={[styles.detailValueBold, { color: viceCaptain ? '#0f172a' : '#94a3b8' }]}>
                          {viceCaptain || 'Not Assigned'}
                        </Text>
                      </View>

                      <TouchableOpacity
                        style={styles.actionBtnFull}
                        onPress={handleOpenEditProfile}
                      >
                        <Text style={styles.actionBtnFullText}>Update Team Profile</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            </ScrollView>
          )}
        </View>
      </View>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MODAL: REGISTER & ADD NEW PLAYER (PLAYER REGISTRATION FLOW)   */}
      {/* ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={addPlayerModalVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setAddPlayerModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: '#071026' }}>
          <RegistrationScreen
            teamMode={true}
            initialRole="PLAYER"
            lockedTeamName={teamName}
            lockedTeamId={profile?.id || profile?.teamId || ''}
            onExit={() => setAddPlayerModalVisible(false)}
            onTeamSuccess={async () => {
              setAddPlayerModalVisible(false);
              setSquadPage(1);
              try {
                const squadRes = await TeamApi.getSquad();
                if (squadRes && squadRes.squad) setSquad(squadRes.squad);
                else if (Array.isArray(squadRes)) setSquad(squadRes);
              } catch (_e) {}
            }}
          />
        </View>
      </Modal>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MODAL: VIEW PLAYER OFFICIAL REGISTRATION FORM (ADMIN STYLE)   */}
      {/* ───────────────────────────────────────────────────────────── */}
      {viewingPlayer && (
        <Modal
          visible={Boolean(viewingPlayer)}
          animationType="fade"
          transparent
          onRequestClose={() => setViewingPlayer(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContainer, { maxWidth: 820, width: '96%', overflow: 'hidden', backgroundColor: '#ffffff' }]}>
              <View style={[styles.modalHeader, { backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' }]}>
                <Text style={[styles.modalHeaderTitle, { color: '#0f172a', fontSize: 16 }]}>
                  Player&apos;s Registration Form (Official Document)
                </Text>
                <TouchableOpacity onPress={() => setViewingPlayer(null)} style={styles.modalCloseBtn}>
                  <Text style={[styles.modalCloseBtnText, { color: '#475569' }]}>✕</Text>
                </TouchableOpacity>
              </View>

              <ScrollView style={{ maxHeight: 580, backgroundColor: '#ffffff' }} contentContainerStyle={{ padding: 14 }} showsVerticalScrollIndicator={true}>
                {(() => {
                  const pd = viewingPlayer.player_details || {};
                  const rawPhotoUri = viewingPlayer.photo || viewingPlayer.image_path || viewingPlayer.image || pd.photo || pd.image_path || '';
                  const photoUri = rawPhotoUri ? (String(rawPhotoUri).startsWith('data:') ? rawPhotoUri : (resolveImageUrl(rawPhotoUri) || rawPhotoUri)) : '';
                  const tick = (cond: boolean) => (cond ? '☑' : '☐');
                  const battingVal = pd.batting_style || viewingPlayer.battingStyle || viewingPlayer.batting_style || '';
                  const bowlingVal = pd.bowling_style || viewingPlayer.bowlingStyle || viewingPlayer.bowling_style || '';
                  const batterHand = String(pd.batter_hand || (String(battingVal).toLowerCase().includes('left') ? 'LH' : 'RH')).toUpperCase();
                  const batterPos = String(pd.batter_position || '').toUpperCase();
                  const bowlerHand = String(pd.bowler_hand || (String(pd.bowling_arm || bowlingVal).toLowerCase().includes('left') ? 'LH' : (String(pd.bowling_arm || bowlingVal).toLowerCase().includes('right') ? 'RH' : ''))).toUpperCase();
                  const bowlerType = String(pd.bowler_type || bowlingVal || '').toUpperCase();
                  const isKeeper = Boolean(pd.is_wicket_keeper || String(pd.role || viewingPlayer.role || '').toLowerCase().includes('keeper'));
                  const displayId = viewingPlayer.playerId || viewingPlayer.id || viewingPlayer.associationPlayerId || 'PLAYER';

                  return (
                    <View style={{ backgroundColor: '#ffffff', borderWidth: 1.5, borderColor: '#0f172a', padding: 12, borderRadius: 4 }}>
                      {/* Header */}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1.5, borderBottomColor: '#0f172a', paddingBottom: 8, marginBottom: 8 }}>
                        <Image source={require('../../../assets/logo_transparent.png')} style={{ width: 52, height: 52 }} resizeMode="contain" />
                        <View style={{ flex: 1, alignItems: 'center' }}>
                          <Text style={{ fontSize: 13.5, fontWeight: '900', color: '#0f172a', textAlign: 'center' }}>
                            CRICKET FEDERATION OF VIRUDHUNAGAR DISTRICT
                          </Text>
                          <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#334155', textAlign: 'center' }}>
                            (Registered under Tamilnadu Societies Act 1975)
                          </Text>
                          <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#0f172a', textAlign: 'center' }}>
                            Reg. No: SRG/VIRUDHUNAGAR/84/2026
                          </Text>
                        </View>
                      </View>

                      <Text style={{ fontSize: 12.5, fontWeight: '900', color: '#0f172a', textAlign: 'center', marginBottom: 8, textDecorationLine: 'underline' }}>
                        PLAYER&apos;S REGISTRATION FORM ({displayId})
                      </Text>

                      {/* Grid Rows */}
                      <View style={{ borderWidth: 1, borderColor: '#0f172a' }}>
                        {/* Club / School / College / Academy */}
                        <View style={{ flexDirection: isMobile ? 'column' : 'row', borderBottomWidth: 1, borderBottomColor: '#0f172a' }}>
                          <View style={{ flex: 1, padding: 6, borderRightWidth: isMobile ? 0 : 1, borderRightColor: '#0f172a', backgroundColor: '#f8fafc' }}>
                            <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#0f172a' }}>NAME OF CLUB / SCHOOL / COLLEGE / ACADEMY:</Text>
                          </View>
                          <View style={{ flex: 1.4, padding: 6 }}>
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f172a' }}>{pd.club_choice || teamName || 'Not specified'}</Text>
                          </View>
                        </View>

                        {/* Name, Father's Name & Photo */}
                        <View style={{ flexDirection: isMobile ? 'column' : 'row', borderBottomWidth: 1, borderBottomColor: '#0f172a' }}>
                          <View style={{ flex: 2.2, borderRightWidth: isMobile ? 0 : 1, borderRightColor: '#0f172a' }}>
                            <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#0f172a' }}>
                              <View style={{ flex: 1, padding: 6, borderRightWidth: 1, borderRightColor: '#0f172a' }}>
                                <Text style={{ fontSize: 9, fontWeight: '800', color: '#475569' }}>NAME OF THE PLAYER</Text>
                                <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0f172a', marginTop: 2 }}>{viewingPlayer.name}</Text>
                              </View>
                              <View style={{ flex: 1, padding: 6 }}>
                                <Text style={{ fontSize: 9, fontWeight: '800', color: '#475569' }}>FATHER&apos;S NAME</Text>
                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f172a', marginTop: 2 }}>{pd.father_name || 'Not specified'}</Text>
                              </View>
                            </View>
                            <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#0f172a' }}>
                              <View style={{ flex: 1, padding: 6, borderRightWidth: 1, borderRightColor: '#0f172a' }}>
                                <Text style={{ fontSize: 9, fontWeight: '800', color: '#475569' }}>DATE OF BIRTH</Text>
                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f172a', marginTop: 2 }}>{pd.date_of_birth || '—'}</Text>
                              </View>
                              <View style={{ flex: 0.6, padding: 6, borderRightWidth: 1, borderRightColor: '#0f172a' }}>
                                <Text style={{ fontSize: 9, fontWeight: '800', color: '#475569' }}>AGE</Text>
                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f172a', marginTop: 2 }}>{pd.age || '—'}</Text>
                              </View>
                              <View style={{ flex: 1.2, padding: 6 }}>
                                <Text style={{ fontSize: 9, fontWeight: '800', color: '#475569' }}>AADHAR NUMBER</Text>
                                <Text style={{ fontSize: 11, fontWeight: '800', color: '#991b1b', marginTop: 2 }}>{viewingPlayer.aadhaar || pd.aadhaar || 'Not specified'}</Text>
                              </View>
                            </View>
                            <View style={{ padding: 6 }}>
                              <Text style={{ fontSize: 9, fontWeight: '800', color: '#475569' }}>
                                ADDRESS FOR COMMUNICATION <Text style={{ fontSize: 8, fontWeight: '600' }}>(ADDRESS PROOF REQUIRED AADHAR CARD (OR) PASSPORT COPY MUST BE ATTACHED)</Text>
                              </Text>
                              <Text style={{ fontSize: 11, color: '#0f172a', marginTop: 2 }}>{pd.address || 'Not specified'}</Text>
                            </View>
                          </View>
                          {/* Passport Photo Box */}
                          <View style={{ flex: 0.8, padding: 8, alignItems: 'center', justifyContent: 'center', minHeight: 110 }}>
                            {photoUri ? (
                              <Image source={{ uri: photoUri }} style={{ width: 82, height: 98, borderWidth: 1, borderColor: '#0f172a' }} resizeMode="cover" />
                            ) : (
                              <View style={{ width: 82, height: 98, borderWidth: 1, borderStyle: 'dashed', borderColor: '#64748b', alignItems: 'center', justifyContent: 'center', padding: 4 }}>
                                <Text style={{ fontSize: 8.5, textAlign: 'center', color: '#64748b', fontWeight: '700' }}>AFFIX PASSPORT SIZE PHOTO</Text>
                              </View>
                            )}
                          </View>
                        </View>

                        {/* Working / Place of Birth / Contact */}
                        <View style={{ flexDirection: isMobile ? 'column' : 'row', borderBottomWidth: 1, borderBottomColor: '#0f172a' }}>
                          <View style={{ flex: 1.2, padding: 6, borderRightWidth: isMobile ? 0 : 1, borderRightColor: '#0f172a' }}>
                            <Text style={{ fontSize: 8.5, fontWeight: '800', color: '#475569' }}>
                              IF WORKING NAME OF THE INSTITUTION/BANK/ANY GOVT OFFICES <Text style={{ fontSize: 7.5, fontWeight: '600' }}>(TO BE SUBMITTED APPOINTMENT ORDER BY THE HEAD OF THE INSTITUTION / GAZETTED OFFICER IS REQUIRED)</Text>
                            </Text>
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f172a', marginTop: 2 }}>{pd.working_institution || '—'}</Text>
                          </View>
                          <View style={{ flex: 1, padding: 6, borderRightWidth: isMobile ? 0 : 1, borderRightColor: '#0f172a' }}>
                            <Text style={{ fontSize: 8.5, fontWeight: '800', color: '#475569' }}>
                              PLACE OF BIRTH <Text style={{ fontSize: 7.5, fontWeight: '600' }}>(BIRTH CERTIFICATE TO BE ATTACHED)</Text>
                            </Text>
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f172a', marginTop: 2 }}>{pd.place_of_birth || '—'}</Text>
                          </View>
                          <View style={{ flex: 1, padding: 6 }}>
                            <Text style={{ fontSize: 9, fontWeight: '800', color: '#475569' }}>CONTACT NUMBER</Text>
                            <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0f2452', marginTop: 2 }}>{viewingPlayer.mobile || viewingPlayer.phone || pd.phone || 'Not specified'}</Text>
                          </View>
                        </View>

                        {/* Studying / College & School Split / Email */}
                        <View style={{ flexDirection: isMobile ? 'column' : 'row', borderBottomWidth: 1, borderBottomColor: '#0f172a' }}>
                          <View style={{ flex: 1.2, padding: 6, borderRightWidth: isMobile ? 0 : 1, borderRightColor: '#0f172a' }}>
                            <Text style={{ fontSize: 8.5, fontWeight: '800', color: '#475569' }}>
                              IF STUDYING NAME OF THE SCHOOL/COLLEGE <Text style={{ fontSize: 7.5, fontWeight: '600' }}>(TO BE ATTESTED BY THE HEAD OF THE INSTITUTION OF BONAFIDE CERTIFICATE IS REQUIRED)</Text>
                            </Text>
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f172a', marginTop: 2 }}>{pd.studying_institution || '—'}</Text>
                          </View>
                          <View style={{ flex: 1, flexDirection: 'row', borderRightWidth: isMobile ? 0 : 1, borderRightColor: '#0f172a' }}>
                            <View style={{ flex: 1, borderRightWidth: 1, borderRightColor: '#0f172a' }}>
                              <Text style={{ fontSize: 8.5, fontWeight: '900', color: '#0f172a', textAlign: 'center', borderBottomWidth: 1, borderBottomColor: '#0f172a', paddingVertical: 3, backgroundColor: '#f8fafc' }}>COLLEGE</Text>
                              <Text style={{ fontSize: 7.5, fontWeight: '800', color: '#475569', textAlign: 'center', borderBottomWidth: 1, borderBottomColor: '#0f172a', paddingVertical: 2 }}>BRANCH &amp; YEAR &amp; SEC</Text>
                              <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#0f172a', padding: 5, textAlign: 'center' }}>{pd.branch_year_sec || '—'}</Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 8.5, fontWeight: '900', color: '#0f172a', textAlign: 'center', borderBottomWidth: 1, borderBottomColor: '#0f172a', paddingVertical: 3, backgroundColor: '#f8fafc' }}>SCHOOL</Text>
                              <Text style={{ fontSize: 7.5, fontWeight: '800', color: '#475569', textAlign: 'center', borderBottomWidth: 1, borderBottomColor: '#0f172a', paddingVertical: 2 }}>CLASS &amp; SECTION</Text>
                              <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#0f172a', padding: 5, textAlign: 'center' }}>{pd.class_section || '—'}</Text>
                            </View>
                          </View>
                          <View style={{ flex: 1, padding: 6 }}>
                            <Text style={{ fontSize: 9, fontWeight: '800', color: '#475569' }}>E-MAIL ID</Text>
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#0369a1', marginTop: 2 }}>{viewingPlayer.email || '—'}</Text>
                          </View>
                        </View>

                        {/* Proficiency */}
                        <View style={{ flexDirection: isMobile ? 'column' : 'row' }}>
                          <View style={{ flex: 0.9, padding: 6, borderRightWidth: isMobile ? 0 : 1, borderRightColor: '#0f172a', justifyContent: 'center' }}>
                            <Text style={{ fontSize: 10, fontWeight: '800', color: '#0f172a' }}>PROFICIENCY</Text>
                            <Text style={{ fontSize: 9, color: '#64748b' }}>({pd.role || viewingPlayer.role || 'Player'} • {pd.category || 'Senior'})</Text>
                          </View>
                          <View style={{ flex: 1.7, padding: 6, borderRightWidth: isMobile ? 0 : 1, borderRightColor: '#0f172a', gap: 6 }}>
                            <View style={{ flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', gap: 6 }}>
                              <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#0f172a' }}>
                                BATTER: {tick(batterHand === 'RH')} RH  {tick(batterHand === 'LH')} LH
                              </Text>
                              <Text style={{ fontSize: 10, color: '#334155', textAlign: isMobile ? 'left' : 'right' }}>
                                {tick(batterPos === 'OPEN')} OPEN  {tick(batterPos === 'TOP_ORDER')} TOP ORDER  {tick(batterPos === 'MIDDLE_ORDER')} MIDDLE ORDER
                              </Text>
                            </View>
                            <View style={{ flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', gap: 6 }}>
                              <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#0f172a' }}>
                                BOWLER: {tick(bowlerHand === 'RH')} RH  {tick(bowlerHand === 'LH')} LH
                              </Text>
                              <Text style={{ fontSize: 10, color: '#334155', textAlign: isMobile ? 'left' : 'right', flexShrink: 1 }}>
                                {tick(bowlerType.includes('MEDIUM') || bowlerType.includes('FAST'))} MEDIUM  {tick(bowlerType.includes('OFF'))} OFF SPIN  {tick(bowlerType.includes('LEG'))} LEG SPINNER  {tick(bowlerType.includes('ORTHODOX'))} ORTHODOX  {tick(bowlerType.includes('CHINAMAN'))} CHINAMAN
                              </Text>
                            </View>
                          </View>
                          <View style={{ flex: 0.65, padding: 6, justifyContent: 'center', alignItems: 'center' }}>
                            <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#0f172a', textAlign: 'center' }}>WICKET KEEPER</Text>
                            <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#0f172a', marginTop: 4 }}>
                              {tick(isKeeper)} YES   {tick(!isKeeper)} NO
                            </Text>
                          </View>
                        </View>
                      </View>

                      {/* Declaration */}
                      <View style={{ marginTop: 10, gap: 4 }}>
                        <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#0f172a' }}>DECLARATION:</Text>
                        <Text style={{ fontSize: 9.5, color: '#334155', lineHeight: 14 }}>
                          THIS IS TO DECLARE THAT Mr/Ms/Mrs. <Text style={{ fontWeight: '800', textDecorationLine: 'underline' }}>{viewingPlayer.name}</Text> IS A BONA FIDE RESIDENT WITHIN THE REVENUE DISTRICT OF VIRUDHUNAGAR. AND THAT THE PARTICULARS FURNISHED ABOVE ARE TRUE TO THE BEST OF MY KNOWLEDGE.
                        </Text>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, flexWrap: 'wrap', gap: 6 }}>
                          <Text style={{ fontSize: 10, fontWeight: '700', color: '#0f172a' }}>
                            PLACE: {pd.declaration_place || pd.taluk || 'Virudhunagar'}   •   DATE: {pd.declaration_date || (viewingPlayer.created_at ? new Date(viewingPlayer.created_at).toLocaleDateString('en-GB') : '—')}
                          </Text>
                          <Text style={{ fontSize: 10, fontWeight: '900', color: '#166534' }}>
                            VERIFIED BY CFVD ({viewingPlayer.status || 'ACTIVE'})
                          </Text>
                        </View>
                      </View>

                      {/* Uploaded Player Documents Gallery */}
                      {(() => {
                        const toDisplayUri = (raw: any) => {
                          if (!raw || typeof raw !== 'string') return '';
                          return raw.startsWith('data:') ? raw : (resolveImageUrl(raw) || raw);
                        };
                        const docs = [
                          { key: 'passport', label: 'Passport Photo', uri: toDisplayUri(photoUri) },
                          { key: 'aadhaar', label: 'Aadhaar Card', uri: toDisplayUri(pd.aadhaar_card_image || viewingPlayer.aadhaar_card_image) },
                          { key: 'bonafide', label: 'Bonafide Certificate', uri: toDisplayUri(pd.bonafide_certificate_image || viewingPlayer.bonafide_certificate_image) },
                          { key: 'offer', label: 'Offer Letter', uri: toDisplayUri(pd.offer_letter_image || viewingPlayer.offer_letter_image) }
                        ].filter((d) => Boolean(d.uri));

                        return (
                          <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#cbd5e1', gap: 8 }}>
                            <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0f2452' }}>
                              🗂️ Uploaded Documents ({docs.length})
                            </Text>
                            {docs.length === 0 ? (
                              <Text style={{ fontSize: 11, color: '#64748b' }}>
                                No documents uploaded for this player yet.
                              </Text>
                            ) : (
                              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                                {docs.map((doc) => (
                                  <TouchableOpacity
                                    key={doc.key}
                                    activeOpacity={0.8}
                                    onPress={() => setPreviewPlayerDoc({ title: `${viewingPlayer.name} — ${doc.label}`, uri: doc.uri })}
                                    style={{
                                      width: 125,
                                      backgroundColor: '#f8fafc',
                                      borderWidth: 1,
                                      borderColor: '#cbd5e1',
                                      borderRadius: 8,
                                      padding: 6,
                                      alignItems: 'center',
                                      gap: 4
                                    }}
                                  >
                                    <Image
                                      source={{ uri: doc.uri }}
                                      style={{ width: 110, height: 80, borderRadius: 6, backgroundColor: '#e2e8f0' }}
                                      resizeMode="cover"
                                    />
                                    <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#0f172a', textAlign: 'center' }} numberOfLines={1}>
                                      {doc.label}
                                    </Text>
                                    <Text style={{ fontSize: 9.5, fontWeight: '700', color: '#2563eb' }}>Tap to View</Text>
                                  </TouchableOpacity>
                                ))}
                              </View>
                            )}
                          </View>
                        );
                      })()}
                    </View>
                  );
                })()}
              </ScrollView>

              <View style={{ padding: 14, backgroundColor: '#f8fafc', borderTopWidth: 1, borderTopColor: '#e2e8f0', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalBtnCancel, { minWidth: 110 }]}
                  onPress={() => setViewingPlayer(null)}
                >
                  <Text style={styles.modalBtnCancelText}>Close</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* Fullscreen Document Preview Modal for Player Registration Form */}
      {previewPlayerDoc && (
        <Modal
          visible={Boolean(previewPlayerDoc)}
          transparent
          animationType="fade"
          onRequestClose={() => setPreviewPlayerDoc(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContainer, { maxWidth: 640, width: '94%', overflow: 'hidden', backgroundColor: '#ffffff' }]}>
              <View style={[styles.modalHeader, { backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' }]}>
                <Text style={[styles.modalHeaderTitle, { color: '#0f172a' }]}>{previewPlayerDoc.title}</Text>
                <TouchableOpacity onPress={() => setPreviewPlayerDoc(null)} style={styles.modalCloseBtn}>
                  <Text style={[styles.modalCloseBtnText, { color: '#475569' }]}>✕</Text>
                </TouchableOpacity>
              </View>
              <View style={{ padding: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f8fafc' }}>
                <Image
                  source={{ uri: previewPlayerDoc.uri }}
                  style={{ width: '100%', height: 420, borderRadius: 8 }}
                  resizeMode="contain"
                />
              </View>
              <View style={{ padding: 12, backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: '#e2e8f0', alignItems: 'flex-end' }}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalBtnCancel, { minWidth: 100 }]}
                  onPress={() => setPreviewPlayerDoc(null)}
                >
                  <Text style={styles.modalBtnCancelText}>Close</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MODAL: EDIT PLAYER                                               */}
      {/* ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={editPlayerModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setEditPlayerModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { maxHeight: '92%', width: '95%', maxWidth: 500 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeaderTitle}>✏️ Edit Player</Text>
              <TouchableOpacity onPress={() => setEditPlayerModalVisible(false)} style={styles.modalCloseBtn}>
                <Text style={styles.modalCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ padding: 18, backgroundColor: '#ffffff' }}>
              {renderPlayerFormFields('edit')}

              {/* Feedback */}
              {playerFormFeedback ? (
                <View style={[styles.feedbackBanner, playerFormFeedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError]}>
                  <Text style={styles.feedbackText}>{playerFormFeedback.message}</Text>
                </View>
              ) : null}
              <View style={styles.playerActionRow}>
                <TouchableOpacity
                  style={[styles.playerSaveBtn, { flex: 2, marginTop: 0, marginBottom: 0 }, isSavingPlayer && { opacity: 0.5 }]}
                  onPress={handleUpdatePlayer}
                  disabled={isSavingPlayer}
                >
                  <Text style={styles.playerSaveBtnText}>{isSavingPlayer ? 'Saving...' : '💾 Save Changes'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.playerDeleteBtn, isSavingPlayer && { opacity: 0.5 }]}
                  onPress={() => handleDeletePlayer()}
                  disabled={isSavingPlayer}
                >
                  <Text style={styles.playerDeleteBtnText}>🗑️ Remove</Text>
                </TouchableOpacity>
              </View>
              <View style={{ height: 24 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Global Option Picker Modal for Mobile */}
      {pickerModalState && (
        <Modal
          visible={pickerModalState.visible}
          transparent
          animationType="fade"
          onRequestClose={() => setPickerModalState(null)}
        >
          <TouchableOpacity
            style={styles.pickerModalBackdrop}
            activeOpacity={1}
            onPress={() => setPickerModalState(null)}
          >
            <View style={styles.pickerModalCard} onStartShouldSetResponder={() => true}>
              <View style={styles.pickerModalHeader}>
                <Text style={styles.pickerModalTitle}>{pickerModalState.title}</Text>
                <TouchableOpacity onPress={() => setPickerModalState(null)}>
                  <Text style={styles.modalCloseBtn}>✕</Text>
                </TouchableOpacity>
              </View>
              <ScrollView style={{ maxHeight: 350 }} showsVerticalScrollIndicator={false}>
                {pickerModalState.options.map((opt) => {
                  const isSelected = opt === pickerModalState.selectedValue;
                  return (
                    <TouchableOpacity
                      key={opt}
                      style={[styles.pickerModalItem, isSelected && styles.pickerModalItemSelected]}
                      onPress={() => {
                        pickerModalState.onSelect(opt);
                        setPickerModalState(null);
                      }}
                    >
                      <Text style={[styles.pickerModalItemText, isSelected && styles.pickerModalItemTextSelected]}>
                        {opt}
                      </Text>
                      {isSelected && <Text style={{ color: '#16a34a', fontWeight: 'bold' }}>✓</Text>}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          </TouchableOpacity>
        </Modal>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MODAL 1: EDIT TEAM & COACH PROFILE                            */}
      {/* ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={isEditProfileVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsEditProfileVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalHeaderTitle}>Edit Team Profile</Text>
                <Text style={styles.modalHeaderSub}>Update permitted manager and captaincy information</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setIsEditProfileVisible(false)}
              >
                <Text style={styles.modalCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalFormScroll}>
              {profileFeedback && (
                <View style={[
                  styles.feedbackBanner,
                  profileFeedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError
                ]}>
                  <Text style={styles.feedbackText}>{profileFeedback.message}</Text>
                </View>
              )}

              {/* Team Logo / Crest Picker (Direct DB Storage) */}
              <View style={styles.logoPickerSection}>
                <Text style={styles.inputLabel}>Team Emblem / Club Logo (Stored directly in Database)</Text>
                <View style={styles.logoPickerRow}>
                  <View style={styles.logoPreviewFrame}>
                    {editPhoto ? (
                      <Image
                        source={{ uri: editPhoto }}
                        style={styles.logoPreviewImg}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.logoPreviewPlaceholder}>
                        <Text style={styles.logoPreviewInitial}>
                          {(teamName || 'T').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={{ flex: 1, gap: 8 }}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                      <TouchableOpacity
                        style={[styles.btnPickLogo, isLogoLocked && { opacity: 0.55, backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' }]}
                        onPress={handleRequestPickLogo}
                        activeOpacity={0.8}
                      >
                        <Ionicons
                          name={isLogoLocked ? 'lock-closed-outline' : 'images-outline'}
                          size={14}
                          color={isLogoLocked ? '#64748b' : '#1e40af'}
                          style={{ marginRight: 5 }}
                        />
                        <Text style={[styles.btnPickLogoText, isLogoLocked && { color: '#64748b' }]}>
                          {isLogoLocked ? 'Logo Locked (1/Month)' : 'Choose Image'}
                        </Text>
                      </TouchableOpacity>
                      {editPhoto ? (
                        <TouchableOpacity
                          onPress={handleDeleteTeamLogo}
                          disabled={isDeletingLogo}
                          activeOpacity={0.8}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 10,
                            paddingVertical: 7,
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: '#fecaca',
                            backgroundColor: '#fef2f2'
                          }}
                        >
                          <Ionicons name="trash-outline" size={13} color="#dc2626" />
                          <Text style={{ color: '#dc2626', fontSize: 12, fontWeight: '700' }}>
                            {isDeletingLogo ? 'Deleting...' : 'Delete Logo'}
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>

                    {editPhoto && !isLogoLocked ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                        <TouchableOpacity
                          onPress={() => openCropModal(editPhoto)}
                          activeOpacity={0.8}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                        >
                          <Ionicons name="crop-outline" size={13} color="#b45309" />
                          <Text style={{ color: '#b45309', fontSize: 12, fontWeight: '700' }}>Crop & Adjust</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}

                    {isLogoLocked ? (
                      <Text style={{ color: '#b45309', fontSize: 11.5, fontWeight: '600' }}>
                        {nextLogoDateLabel
                          ? `Monthly limit: next logo change allowed on ${nextLogoDateLabel}. You can delete your current logo anytime.`
                          : 'Monthly limit: you can change your logo once a month. You can delete your current logo anytime.'}
                      </Text>
                    ) : !editPhoto ? (
                      <Text style={{ color: '#64748b', fontSize: 11.5 }}>
                        Upload official emblem to store directly in DB (Allowed once per month)
                      </Text>
                    ) : null}
                  </View>
                </View>
              </View>

              {/* Locked Field: Team Name */}
              <View style={styles.inputGroup} pointerEvents="none">
                <Text style={styles.inputLabel}>🔒 Registered Team Name (Fixed by Association)</Text>
                <TextInput
                  style={[styles.inputField, styles.inputFieldDisabled]}
                  value={teamName}
                  editable={false}
                  selectTextOnFocus={false}
                />
              </View>

              {/* Locked Field: Team ID */}
              <View style={styles.inputGroup} pointerEvents="none">
                <Text style={styles.inputLabel}>🔒 Official Team ID (Fixed)</Text>
                <TextInput
                  style={[styles.inputField, styles.inputFieldDisabled]}
                  value={displayTeamId}
                  editable={false}
                  selectTextOnFocus={false}
                />
              </View>

              {/* Editable Field: Team Incharge Name */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Team Incharge Name *</Text>
                <TextInput
                  style={styles.inputField}
                  value={editCoachName}
                  onChangeText={setEditCoachName}
                  placeholder="Enter Team Incharge Name"
                  placeholderTextColor="#64748b"
                />
              </View>

              {/* Editable Field: Coach Mobile (10-digit numbers only) */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Manager Mobile / Contact Phone * (10 Digits)</Text>
                <TextInput
                  style={styles.inputField}
                  value={editCoachPhone}
                  onChangeText={(text) => setEditCoachPhone(text.replace(/\D/g, '').slice(0, 10))}
                  placeholder="Enter 10-digit mobile number"
                  placeholderTextColor="#64748b"
                  keyboardType="number-pad"
                  maxLength={10}
                />
              </View>

              {/* Save & Cancel Actions */}
              <View style={styles.modalActionRow}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalBtnCancel]}
                  onPress={() => setIsEditProfileVisible(false)}
                  disabled={isSavingProfile}
                >
                  <Text style={styles.modalBtnCancelText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalBtnSave]}
                  onPress={handleSaveProfile}
                  disabled={isSavingProfile}
                >
                  {isSavingProfile ? (
                    <ActivityIndicator size="small" color="#0f172a" />
                  ) : (
                    <Text style={styles.modalBtnSaveText}>Save Changes</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MODAL: MONTHLY TEAM LOGO CHANGE NOTE POPUP                   */}
      {/* ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={showLogoNoteModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowLogoNoteModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { maxWidth: 420, padding: 20 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#fef3c7', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="information-circle" size={22} color="#b45309" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f172a' }}>Note: Monthly Logo Limit</Text>
                <Text style={{ fontSize: 12, color: '#64748b' }}>Please read before uploading</Text>
              </View>
            </View>

            <View style={{ backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 10, padding: 12, marginBottom: 18 }}>
              <Text style={{ fontSize: 13.5, color: '#78350f', lineHeight: 20 }}>
                {`You can change your team logo only once a month. If you upload and save a new logo today, your next logo change will be allowed on ${getPreviewNextMonthLabel()}. Please choose carefully.\n\n(Note: Only saving a new photo counts. You can still delete your logo anytime.)`}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setShowLogoNoteModal(false)}
              >
                <Text style={styles.modalBtnCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSave]}
                onPress={() => {
                  setShowLogoNoteModal(false);
                  handlePickPhoto();
                }}
              >
                <Text style={styles.modalBtnSaveText}>Continue</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MODAL: TEAM LOGO INTERACTIVE CROP MODAL                      */}
      {/* ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={isCropModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={handleCloseCropModal}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.cropModalContainer, { maxWidth: 440, padding: 0, overflow: 'hidden' }]}>
            {/* Header */}
            <View style={styles.cropModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.cropIconBadge}>
                  <Ionicons name="crop-outline" size={17} color="#b45309" />
                </View>
                <View>
                  <Text style={styles.cropModalTitle}>Crop Team Emblem</Text>
                  <Text style={styles.cropModalSubTitle}>Pan, zoom &amp; fit crest inside circular frame</Text>
                </View>
              </View>
              <TouchableOpacity onPress={handleCloseCropModal} style={{ padding: 4 }} activeOpacity={0.7}>
                <CloseIcon size={18} color="#64748b" />
              </TouchableOpacity>
            </View>

            {/* Viewport Frame */}
            <View style={styles.cropViewportWrapper}>
              <View
                style={[
                  styles.cropContainer,
                  Platform.OS === 'web' && ({
                    cursor: isCropDragging ? 'grabbing' : 'grab',
                    userSelect: 'none'
                  } as any)
                ]}
                {...(Platform.OS !== 'web' ? panResponder.panHandlers : {})}
                {...(Platform.OS === 'web'
                  ? {
                      onMouseDown: (e: any) => {
                        e.preventDefault();
                        setIsCropDragging(true);
                        webDragStartRef.current = {
                          clientX: e.clientX,
                          clientY: e.clientY,
                          panX: cropPanRef.current.x,
                          panY: cropPanRef.current.y
                        };
                      },
                      onMouseMove: (e: any) => {
                        if (!webDragStartRef.current) return;
                        const dx = e.clientX - webDragStartRef.current.clientX;
                        const dy = e.clientY - webDragStartRef.current.clientY;
                        setCropPan({
                          x: Math.round(webDragStartRef.current.panX + dx),
                          y: Math.round(webDragStartRef.current.panY + dy)
                        });
                      },
                      onMouseUp: () => {
                        webDragStartRef.current = null;
                        setIsCropDragging(false);
                      },
                      onMouseLeave: () => {
                        webDragStartRef.current = null;
                        setIsCropDragging(false);
                      }
                    }
                  : {})}
              >
                {rawImageToCrop ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: 130 + cropPan.x,
                      top: 130 + cropPan.y,
                      transform: [
                        { scale: cropZoom },
                        { rotate: `${cropRotation}deg` }
                      ]
                    }}
                  >
                    <Image
                      source={{ uri: rawImageToCrop }}
                      style={{
                        width: (imageNaturalDimensions.width || 300) * (240 / Math.max(1, Math.min(imageNaturalDimensions.width || 300, imageNaturalDimensions.height || 300))),
                        height: (imageNaturalDimensions.height || 300) * (240 / Math.max(1, Math.min(imageNaturalDimensions.width || 300, imageNaturalDimensions.height || 300))),
                        marginLeft: -((imageNaturalDimensions.width || 300) * (240 / Math.max(1, Math.min(imageNaturalDimensions.width || 300, imageNaturalDimensions.height || 300)))) / 2,
                        marginTop: -((imageNaturalDimensions.height || 300) * (240 / Math.max(1, Math.min(imageNaturalDimensions.width || 300, imageNaturalDimensions.height || 300)))) / 2
                      }}
                      resizeMode="cover"
                      {...(Platform.OS === 'web' ? ({ draggable: false } as any) : {})}
                    />
                  </View>
                ) : null}

                {/* Dark Outer Cutout Mask */}
                <View style={styles.cropOverlayDarkCutout} pointerEvents="none" />

                {/* Circular Boundary with Dashed Amber Border */}
                <View style={styles.cropCircleBorder} pointerEvents="none">
                  <View style={styles.cropGridH1} />
                  <View style={styles.cropGridH2} />
                  <View style={styles.cropGridV1} />
                  <View style={styles.cropGridV2} />
                </View>

                {/* Drag Hint Badge */}
                <View style={styles.cropDragHintBadge} pointerEvents="none">
                  <Ionicons name="move-outline" size={12} color="#ffffff" />
                  <Text style={styles.cropDragHintText}>Drag emblem to adjust position</Text>
                </View>
              </View>
            </View>

            {/* Interactive Control Panel */}
            <View style={styles.cropControlsContainer}>
              {/* Row 1: Zoom Controls, Rotate & Reset */}
              <View style={styles.cropControlRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.cropControlLabel}>Zoom</Text>
                  <View style={styles.cropZoomButtonGroup}>
                    <TouchableOpacity
                      style={styles.cropMiniBtn}
                      onPress={() => setCropZoom(z => Math.max(0.5, parseFloat((z - 0.15).toFixed(2))))}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="remove-outline" size={15} color="#334155" />
                    </TouchableOpacity>
                    <Text style={styles.cropZoomValueText}>{Math.round(cropZoom * 100)}%</Text>
                    <TouchableOpacity
                      style={styles.cropMiniBtn}
                      onPress={() => setCropZoom(z => Math.min(3.0, parseFloat((z + 0.15).toFixed(2))))}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="add-outline" size={15} color="#334155" />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TouchableOpacity
                    style={styles.cropToolBtn}
                    onPress={() => setCropRotation(r => (r + 90) % 360)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="refresh-outline" size={13} color="#b45309" />
                    <Text style={styles.cropToolBtnText}>Rotate</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.cropToolBtn}
                    onPress={handleResetCrop}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.cropToolBtnText}>Reset</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* Footer Actions */}
            <View style={styles.cropModalFooter}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={handleCloseCropModal}
                activeOpacity={0.8}
              >
                <Text style={styles.modalBtnCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSave, isCropping && { opacity: 0.6 }]}
                onPress={handleApplyCrop}
                disabled={isCropping}
                activeOpacity={0.8}
              >
                {isCropping ? (
                  <ActivityIndicator size="small" color="#0f172a" />
                ) : (
                  <Text style={styles.modalBtnSaveText}>Apply &amp; Use Emblem</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MODAL 2: READ-ONLY OFFICIAL SCORECARD                         */}
      {/* ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={Boolean(selectedScorecardMatchId)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedScorecardMatchId(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { maxWidth: 700 }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalHeaderTitle}>Official Match Scorecard</Text>
                <Text style={styles.modalHeaderSub}>
                  {scorecardData?.teamA && scorecardData?.teamB
                    ? `${safeTeamName(scorecardData.teamA)} vs ${safeTeamName(scorecardData.teamB)} • #${selectedScorecardMatchId}`
                    : `Match #${selectedScorecardMatchId}`}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {selectedScorecardMatchId && (
                  <TouchableOpacity
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 8,
                      backgroundColor: '#fef3c7',
                      borderWidth: 1,
                      borderColor: '#fde68a'
                    }}
                    onPress={() => handleOpenScorecard(selectedScorecardMatchId, false)}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#92400e' }}>↻ Refresh</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setSelectedScorecardMatchId(null)}
                >
                  <Text style={styles.modalCloseBtnText}>✕</Text>
                </TouchableOpacity>
              </View>
            </View>

            {isLoadingScorecard ? (
              <View style={styles.scorecardLoading}>
                <ActivityIndicator size="large" color="#f59e0b" />
                <Text style={styles.scorecardLoadingText}>Retrieving Official Match Inning Records...</Text>
              </View>
            ) : scorecardData ? (
              <ScrollView style={styles.scorecardModalScroll}>
                {/* Status & Result Highlight */}
                {(() => {
                  const st = (scorecardData.status || scorecardData.match?.status || 'Upcoming').toUpperCase();
                  const isLive = st === 'LIVE';
                  const isCompleted = st === 'COMPLETED';
                  return (
                    <View style={[
                      styles.scorecardResultCard,
                      isLive && { backgroundColor: '#fef2f2', borderColor: '#fecaca' },
                      !isLive && !isCompleted && { backgroundColor: '#fffbeb', borderColor: '#fde68a' }
                    ]}>
                      <Text style={[
                        styles.scorecardResultText,
                        isLive && { color: '#dc2626' },
                        !isLive && !isCompleted && { color: '#92400e' }
                      ]}>
                        {isLive ? '🔴 LIVE: ' : isCompleted ? '🏆 ' : '⏳ '}
                        {scorecardData.result || (isLive ? 'Match in progress' : 'Match scheduled — not started yet')}
                      </Text>
                      {Boolean(scorecardData.playerOfTheMatch || scorecardData.match?.playerOfTheMatch || scorecardData.player_of_match) && (
                        <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#b45309', marginTop: 6 }}>
                          ⭐ Man of the Match: {scorecardData.playerOfTheMatch || scorecardData.match?.playerOfTheMatch || scorecardData.player_of_match}
                        </Text>
                      )}
                    </View>
                  );
                })()}

                {/* Innings Tabs */}
                {scorecardData.innings && scorecardData.innings.length > 1 && (
                  <View style={styles.inningsTabBar}>
                    {scorecardData.innings.map((inn: any, i: number) => (
                      <TouchableOpacity
                        key={i}
                        style={[
                          styles.inningsTabBtn,
                          activeInningsTab === i && styles.inningsTabBtnActive
                        ]}
                        onPress={() => setActiveInningsTab(i)}
                      >
                        <Text style={[
                          styles.inningsTabBtnText,
                          activeInningsTab === i && styles.inningsTabBtnTextActive
                        ]}>
                          {inn.battingTeam || inn.teamName || `Innings ${i + 1}`} ({inn.totalRuns ?? inn.runs ?? 0}/{inn.wickets ?? 0})
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* Active Innings Batting & Bowling Cards */}
                {(() => {
                  const currentInnings = scorecardData.innings?.[activeInningsTab] || scorecardData.innings?.[0];
                  if (!currentInnings) {
                    const st = (scorecardData.status || scorecardData.match?.status || 'Upcoming').toUpperCase();
                    return (
                      <View style={styles.emptyCard}>
                        <Text style={styles.emptyText}>
                          {st === 'LIVE'
                            ? '🏏 Match is live! Waiting for the opening delivery from the official scorer.'
                            : '⏳ Toss & live scoring have not started yet. Live scores will appear here automatically once the match begins.'}
                        </Text>
                      </View>
                    );
                  }

                  const batters = currentInnings.batting || currentInnings.batters || [];
                  const bowlers = currentInnings.bowling || currentInnings.bowlers || [];

                  return (
                    <View>
                      {/* Live Innings Score Summary Banner */}
                      <View style={{
                        backgroundColor: '#0f172a',
                        borderRadius: 12,
                        padding: 14,
                        marginBottom: 14,
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8
                      }}>
                        <View>
                          <Text style={{ color: '#f8fafc', fontSize: 15, fontWeight: '900' }}>
                            {currentInnings.battingTeam || currentInnings.teamName || 'Batting Team'}
                          </Text>
                          {currentInnings.extras?.breakdown ? (
                            <Text style={{ color: '#94a3b8', fontSize: 11.5, marginTop: 2 }}>
                              Extras: {currentInnings.extras.total || 0} ({currentInnings.extras.breakdown})
                            </Text>
                          ) : null}
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={{ color: '#fbbf24', fontSize: 20, fontWeight: '900' }}>
                            {currentInnings.totalRuns ?? currentInnings.runs ?? 0}/{currentInnings.wickets ?? 0}
                            <Text style={{ color: '#cbd5e1', fontSize: 13, fontWeight: '700' }}>
                              {' '}({currentInnings.overs || '0.0'}/{currentInnings.totalOvers || 20} Ov)
                            </Text>
                          </Text>
                          {currentInnings.currentBowler?.name ? (
                            <Text style={{ color: '#38bdf8', fontSize: 11.5, fontWeight: '700', marginTop: 2 }}>
                              Bowling: {currentInnings.currentBowler.name}
                            </Text>
                          ) : null}
                        </View>
                      </View>

                      <View style={styles.inningsContentCard}>
                        <Text style={styles.sectionHeader}>Batting Card</Text>
                        <View style={styles.scorecardTable}>
                          <View style={styles.tableHeaderRow}>
                            <Text style={[styles.tableHeaderCell, { flex: 3 }]}>Batter</Text>
                            <Text style={[styles.tableHeaderCell, { flex: 1, textAlign: 'center' }]}>R</Text>
                            <Text style={[styles.tableHeaderCell, { flex: 1, textAlign: 'center' }]}>B</Text>
                            <Text style={[styles.tableHeaderCell, { flex: 1, textAlign: 'center' }]}>4s</Text>
                            <Text style={[styles.tableHeaderCell, { flex: 1, textAlign: 'center' }]}>6s</Text>
                            <Text style={[styles.tableHeaderCell, { flex: 1.5, textAlign: 'center' }]}>SR</Text>
                          </View>

                          {batters.map((b: any, bi: number) => (
                            <View key={bi} style={styles.tableDataRow}>
                              <View style={{ flex: 3 }}>
                                <Text style={styles.tableDataName}>{b.name || b.playerName}</Text>
                                <Text style={styles.tableDataDismissal}>{b.dismissal || b.howOut || 'not out'}</Text>
                              </View>
                              <Text style={[styles.tableDataCellBold, { flex: 1, textAlign: 'center' }]}>{b.runs ?? 0}</Text>
                              <Text style={[styles.tableDataCell, { flex: 1, textAlign: 'center' }]}>{b.balls ?? 0}</Text>
                              <Text style={[styles.tableDataCell, { flex: 1, textAlign: 'center' }]}>{b.fours ?? 0}</Text>
                              <Text style={[styles.tableDataCell, { flex: 1, textAlign: 'center' }]}>{b.sixes ?? 0}</Text>
                              <Text style={[styles.tableDataCell, { flex: 1.5, textAlign: 'center' }]}>
                                {b.strikeRate ? Number(b.strikeRate).toFixed(1) : b.balls ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0'}
                              </Text>
                            </View>
                          ))}
                        </View>
                      </View>

                      {/* Bowling Table */}
                      <View style={[styles.inningsContentCard, { marginTop: 14 }]}>
                        <Text style={styles.sectionHeader}>Bowling Card</Text>
                        <View style={styles.scorecardTable}>
                          <View style={styles.tableHeaderRow}>
                            <Text style={[styles.tableHeaderCell, { flex: 3 }]}>Bowler</Text>
                            <Text style={[styles.tableHeaderCell, { flex: 1, textAlign: 'center' }]}>O</Text>
                            <Text style={[styles.tableHeaderCell, { flex: 1, textAlign: 'center' }]}>M</Text>
                            <Text style={[styles.tableHeaderCell, { flex: 1, textAlign: 'center' }]}>R</Text>
                            <Text style={[styles.tableHeaderCell, { flex: 1, textAlign: 'center' }]}>W</Text>
                            <Text style={[styles.tableHeaderCell, { flex: 1.5, textAlign: 'center' }]}>ECO</Text>
                          </View>

                          {bowlers.map((bw: any, bwi: number) => (
                            <View key={bwi} style={styles.tableDataRow}>
                              <Text style={[styles.tableDataName, { flex: 3 }]}>{bw.name || bw.playerName}</Text>
                              <Text style={[styles.tableDataCell, { flex: 1, textAlign: 'center' }]}>{bw.overs ?? 0}</Text>
                              <Text style={[styles.tableDataCell, { flex: 1, textAlign: 'center' }]}>{bw.maidens ?? 0}</Text>
                              <Text style={[styles.tableDataCell, { flex: 1, textAlign: 'center' }]}>{bw.runs ?? 0}</Text>
                              <Text style={[styles.tableDataCellBold, { flex: 1, textAlign: 'center', color: '#f59e0b' }]}>{bw.wickets ?? 0}</Text>
                              <Text style={[styles.tableDataCell, { flex: 1.5, textAlign: 'center' }]}>
                                {bw.economy !== undefined && bw.economy !== null ? Number(bw.economy).toFixed(2) : '0.00'}
                              </Text>
                            </View>
                          ))}
                        </View>
                      </View>
                    </View>
                  );
                })()}
              </ScrollView>
            ) : (
              <View style={styles.scorecardLoading}>
                <Text style={{ color: '#94a3b8' }}>Scorecard details could not be found.</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MODAL 3: REGISTER TEAM FOR TOURNAMENT                          */}
      {/* ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={isRegisterModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsRegisterModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { maxWidth: 540 }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalHeaderTitle}>🏆 Apply for Championship</Text>
                <Text style={styles.modalHeaderSub}>
                  {selectedTournamentForReg?.name || 'Tournament'} ({selectedTournamentForReg?.season || '2026'})
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setIsRegisterModalOpen(false)}
              >
                <Text style={styles.modalCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: 20 }}>
              <View style={styles.prefilledAlertBox}>
                <Text style={styles.prefilledAlertTitle}>ℹ️ Auto-Populated Registered Team Details</Text>
                <Text style={styles.prefilledAlertText}>
                  Your existing logged-in club and manager credentials will be used for this official association registration.
                </Text>
              </View>

              <View style={styles.regFieldGroup}>
                <Text style={styles.fieldLabel}>Club / Team Name</Text>
                <Text style={styles.fieldReadonlyVal}>{profile?.teamName || profile?.name || 'My Club CC'}</Text>
              </View>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={[styles.regFieldGroup, { flex: 1 }]}>
                  <Text style={styles.fieldLabel}>Team Manager</Text>
                  <Text style={styles.fieldReadonlyVal}>{profile?.coachName || profile?.coach?.name || 'Manager'}</Text>
                </View>
                <View style={[styles.regFieldGroup, { flex: 1 }]}>
                  <Text style={styles.fieldLabel}>Taluk / District</Text>
                  <Text style={styles.fieldReadonlyVal}>{profile?.taluk || 'Virudhunagar'}</Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={[styles.regFieldGroup, { flex: 1 }]}>
                  <Text style={styles.fieldLabel}>Manager Email</Text>
                  <Text style={styles.fieldReadonlyVal}>{profile?.coachEmail || profile?.coach?.email || 'N/A'}</Text>
                </View>
                <View style={[styles.regFieldGroup, { flex: 1 }]}>
                  <Text style={styles.fieldLabel}>Manager Mobile</Text>
                  <Text style={styles.fieldReadonlyVal}>{profile?.coachPhone || profile?.coach_phone || 'N/A'}</Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={[styles.regFieldGroup, { flex: 1 }]}>
                  <Text style={styles.fieldLabel}>Team Captain</Text>
                  <Text style={styles.fieldReadonlyVal}>{profile?.captain || 'Appointed Captain'}</Text>
                </View>
                <View style={[styles.regFieldGroup, { flex: 1 }]}>
                  <Text style={styles.fieldLabel}>Official Squad Count</Text>
                  <Text style={styles.fieldReadonlyVal}>{squad.length || 15} Registered Players</Text>
                </View>
              </View>

              <View style={styles.regFieldGroup}>
                <Text style={styles.fieldLabel}>Special Notes / Requests (Optional)</Text>
                <TextInput
                  style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                  multiline
                  placeholder="Any jersey color clashes, ground preferences, or special notes for Apex Council..."
                  placeholderTextColor="#64748b"
                  value={regNotes}
                  onChangeText={setRegNotes}
                />
              </View>

              <View style={{ flexDirection: 'row', gap: 12, marginTop: 14 }}>
                <TouchableOpacity
                  style={[styles.actionBtn, { flex: 1, backgroundColor: '#334155', paddingVertical: 12, borderRadius: 8, alignItems: 'center' }]}
                  onPress={() => setIsRegisterModalOpen(false)}
                  disabled={isSubmittingReg}
                >
                  <Text style={{ color: '#ffffff', fontWeight: '700' }}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.btnRegisterTeam, { flex: 2, paddingVertical: 12, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }]}
                  onPress={handleConfirmRegistration}
                  disabled={isSubmittingReg}
                >
                  {isSubmittingReg ? (
                    <ActivityIndicator size="small" color="#0f172a" />
                  ) : (
                    <Text style={[styles.btnRegisterTeamText, { fontSize: 14 }]}>Confirm Registration</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MODAL 4: CONFIRM LOGOUT                                       */}
      {/* ───────────────────────────────────────────────────────────── */}
      <Modal
        visible={logoutModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLogoutModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.logoutModalCard}>
            <View style={styles.logoutModalIconCircle}>
              <LogoutIcon size={24} color="#dc2626" />
            </View>
            <Text style={styles.logoutModalTitle}>Confirm Logout</Text>
            <Text style={styles.logoutModalSub}>
              Are you sure you want to exit the Official Team Portal? All registered player records and updates are safely saved.
            </Text>
            <View style={styles.logoutModalActions}>
              <TouchableOpacity
                style={styles.btnLogoutCancel}
                onPress={() => setLogoutModalOpen(false)}
              >
                <Text style={styles.btnLogoutCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnLogoutConfirm}
                onPress={async () => {
                  setLogoutModalOpen(false);
                  try {
                    await ScorerApi.logout();
                  } catch (_e) {}
                  if (Platform.OS === 'web' && typeof window !== 'undefined') {
                    window.location.href = '/';
                    return;
                  }
                  if (onExit) onExit();
                }}
              >
                <Text style={styles.btnLogoutConfirmText}>Yes, Logout</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// STYLES: Matches PlayerDashboardScreen & Cricket Association Design System
// ─────────────────────────────────────────────────────────────────────────────
const styles: any = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: '#071026',
    ...(Platform.OS === 'web'
      ? ({ height: '100vh', width: '100vw', overflow: 'hidden' } as any)
      : { height: '100%', width: '100%' })
  },

  // 1. TOP HEADER BAR
  topHeaderBar: {
    width: '100%',
    backgroundColor: '#071026',
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(212, 175, 55, 0.4)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexShrink: 0,
    zIndex: 100
  },
  mobileHamburgerBtn: {
    padding: 8,
    marginRight: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.3)'
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0
  },
  brandLogo: {
    width: 40,
    height: 40
  },
  brandTitleMain: {
    color: '#f59e0b',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.8
  },
  brandTitleSub: {
    color: '#d4af37',
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  refreshPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f8fafc',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  refreshPillBtnText: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '700'
  },
  coachBadgeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.35)'
  },
  coachAvatarCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#d4af37',
    alignItems: 'center',
    justifyContent: 'center'
  },
  coachAvatarText: {
    color: '#071026',
    fontSize: 14,
    fontWeight: '900'
  },
  coachHeaderName: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '800'
  },
  coachHeaderRole: {
    color: '#fde68a',
    fontSize: 10,
    fontWeight: '600'
  },
  exitBtnPill: {
    backgroundColor: '#dc2626',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8
  },
  exitBtnPillText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800'
  },

  // 2. MAIN LAYOUT (Sidebar + Main Column)
  layoutRoot: {
    flex: 1,
    flexDirection: 'row',
    minHeight: 0,
    minWidth: 0,
    backgroundColor: '#f6f2e9',
    ...(Platform.OS === 'web'
      ? ({ overflow: 'hidden', height: '100%' } as any)
      : { overflow: 'hidden' })
  },
  mainColumn: {
    flex: 1,
    flexDirection: 'column',
    minHeight: 0,
    minWidth: 0,
    backgroundColor: '#f6f2e9',
    ...(Platform.OS === 'web'
      ? ({ overflow: 'hidden', height: '100%', display: 'flex' } as any)
      : { overflow: 'hidden' })
  },
  rightContentScrollView: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    backgroundColor: '#f6f2e9',
    ...(Platform.OS === 'web'
      ? ({
          overflowY: 'auto',
          overflowX: 'hidden',
          flex: 1,
          minHeight: 0
        } as any)
      : {})
  },
  scrollContentContainer: {
    paddingVertical: 18,
    paddingHorizontal: 20,
    paddingBottom: 100,
    width: '100%',
    flexGrow: 1
  },
  contentConstrained: {
    maxWidth: 1200,
    width: '100%',
    marginHorizontal: 'auto'
  },

  // Page Header Banner
  pageHeaderBanner: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 18,
    paddingVertical: 14,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    elevation: 2
  },
  pageHeaderTitle: {
    color: '#0f172a',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.3
  },
  pageHeaderSubtitle: {
    color: '#64748b',
    fontSize: 11.5,
    marginTop: 2
  },
  pageHeaderRightPill: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20
  },
  pageHeaderRightPillText: {
    color: '#92400e',
    fontSize: 11.5,
    fontWeight: '800'
  },

  // KPI Highlight Row
  kpiCardsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
    flexWrap: 'wrap'
  },
  kpiCard: {
    flex: 1,
    minWidth: 140,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    elevation: 2
  },
  kpiCardBlue: { borderLeftWidth: 4, borderLeftColor: '#2563eb' },
  kpiCardOrange: { borderLeftWidth: 4, borderLeftColor: '#ea580c' },
  kpiCardEmerald: { borderLeftWidth: 4, borderLeftColor: '#16a34a' },
  kpiCardGold: { borderLeftWidth: 4, borderLeftColor: '#d97706' },
  kpiIconWrapBlue: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#dbeafe',
    justifyContent: 'center',
    alignItems: 'center'
  },
  kpiIconWrapOrange: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#ffedd5',
    justifyContent: 'center',
    alignItems: 'center'
  },
  kpiIconWrapEmerald: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#dcfce7',
    justifyContent: 'center',
    alignItems: 'center'
  },
  kpiIconWrapGold: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#fef3c7',
    justifyContent: 'center',
    alignItems: 'center'
  },
  kpiInfo: {
    flex: 1
  },
  kpiVal: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a'
  },
  kpiLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 1
  },

  // Match Day Alert Banner (Yellow & White Theme)
  matchDayAlertBanner: {
    backgroundColor: '#fffbeb',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: '#f59e0b',
    shadowColor: '#d97706',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    elevation: 3
  },
  matchDayAlertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8
  },
  matchDayBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#fca5a5'
  },
  matchDayBadgeDot: {
    fontSize: 8,
    marginRight: 4
  },
  matchDayBadgeText: {
    color: '#dc2626',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5
  },
  matchDayDateText: {
    color: '#b45309',
    fontSize: 12,
    fontWeight: '800'
  },
  matchDayTitleText: {
    color: '#0f172a',
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 4
  },
  matchDayMetaText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 12
  },
  matchDayActionsRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap'
  },
  matchDayMapBtn: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#f59e0b'
  },
  matchDayMapBtnText: {
    color: '#b45309',
    fontSize: 11.5,
    fontWeight: '700'
  },
  matchDaySquadBtn: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8
  },
  matchDaySquadBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800'
  },

  // Hero Card
  heroCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 18,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    elevation: 2
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  heroShieldCircle: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#fef3c7',
    borderWidth: 2,
    borderColor: '#d4af37',
    alignItems: 'center',
    justifyContent: 'center'
  },
  heroShieldBig: {
    fontSize: 22
  },
  heroTeamName: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a'
  },
  heroDivision: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 1
  },
  heroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6
  },
  goldBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#fde68a'
  },
  goldBadgeText: {
    color: '#92400e',
    fontSize: 10,
    fontWeight: '800'
  },
  certBadge: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#a7f3d0'
  },
  certBadgeText: {
    color: '#065f46',
    fontSize: 10,
    fontWeight: '800'
  },
  approvalStamp: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#86efac'
  },
  approvalStampText: {
    color: '#16a34a',
    fontSize: 11,
    fontWeight: '900'
  },
  heroDivider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 14
  },
  heroStatsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  heroStatCol: {
    alignItems: 'center',
    flex: 1
  },
  heroStatValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a'
  },
  heroStatLabel: {
    fontSize: 10.5,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2
  },

  // Action Shortcuts Row
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
    flexWrap: 'wrap'
  },
  actionBtn: {
    flex: 1,
    minWidth: 120,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    elevation: 1
  },
  actionBtnIcon: {
    fontSize: 20,
    marginBottom: 4
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155'
  },

  // Cards
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    elevation: 2
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    flexWrap: 'wrap',
    gap: 8
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a'
  },
  cardSubtitle: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 1
  },
  cardMeta: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '600'
  },
  liveTag: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#fca5a5'
  },
  liveTagText: {
    color: '#dc2626',
    fontSize: 10,
    fontWeight: '800'
  },
  matchVersusText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 8
  },
  matchMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 12
  },
  matchMetaItem: {
    fontSize: 11.5,
    color: '#475569',
    fontWeight: '600'
  },
  scorecardTriggerBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#d97706',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6
  },
  scorecardTriggerBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '700'
  },
  noticeTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 4
  },
  noticeBody: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 18
  },

  // Detail Rows
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  detailLabel: {
    fontSize: 12.5,
    color: '#64748b',
    fontWeight: '600'
  },
  detailValue: {
    fontSize: 13,
    color: '#1e293b',
    fontWeight: '600'
  },
  detailValueBold: {
    fontSize: 13,
    color: '#0f172a',
    fontWeight: '800'
  },
  verifiedTag: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#86efac'
  },
  verifiedTagText: {
    color: '#16a34a',
    fontSize: 10,
    fontWeight: '800'
  },
  editBtnSmall: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  editBtnSmallText: {
    fontSize: 11.5,
    color: '#0f172a',
    fontWeight: '700'
  },
  actionBtnFull: {
    backgroundColor: '#d4af37',
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 14
  },
  actionBtnFullText: {
    color: '#020612',
    fontSize: 13,
    fontWeight: '800'
  },
  securityNote: {
    fontSize: 12,
    color: '#64748b',
    lineHeight: 18,
    marginTop: 6
  },

  // Squad Tab
  roleChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12
  },
  roleChip: {
    backgroundColor: '#f8fafc',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  roleChipText: {
    fontSize: 11.5,
    color: '#475569',
    fontWeight: '700'
  },
  searchBarBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 12,
    height: 40
  },
  searchBarInput: {
    flex: 1,
    fontSize: 13,
    color: '#0f172a'
  },
  squadPlayerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  squadJerseyCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#d97706',
    alignItems: 'center',
    justifyContent: 'center'
  },
  squadJerseyText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800'
  },
  squadPlayerName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0f172a'
  },
  squadPlayerMeta: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1
  },
  squadPlayerEmail: {
    fontSize: 10.5,
    color: '#94a3b8'
  },
  captainBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#fde68a'
  },
  captainBadgeText: {
    color: '#92400e',
    fontSize: 9,
    fontWeight: '900'
  },
  vcBadge: {
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#bae6fd'
  },
  vcBadgeText: {
    color: '#0369a1',
    fontSize: 9,
    fontWeight: '900'
  },
  verifiedMiniBadge: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4
  },
  verifiedMiniBadgeText: {
    color: '#16a34a',
    fontSize: 11,
    fontWeight: '900'
  },

  // Tournaments Tab
  tournamentSubTabsBar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16
  },
  tournamentSubTabBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center'
  },
  tournamentSubTabBtnActive: {
    backgroundColor: '#d97706',
    borderColor: '#d97706'
  },
  tournamentSubTabBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569'
  },
  tournamentSubTabBtnTextActive: {
    color: '#ffffff',
    fontWeight: '800'
  },
  tourCardCoach: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    elevation: 2
  },
  tourCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12
  },
  tourCardName: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a'
  },
  tourCardVenue: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2
  },
  tourStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6
  },
  tourStatusBadgeOpen: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac'
  },
  tourStatusBadgeClosed: {
    backgroundColor: '#fee2e2',
    borderWidth: 1,
    borderColor: '#fca5a5'
  },
  tourStatusBadgeText: {
    fontSize: 10,
    fontWeight: '800'
  },
  tourStatusBadgeTextOpen: {
    color: '#16a34a'
  },
  tourStatusBadgeTextClosed: {
    color: '#dc2626'
  },
  tourMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 10,
    marginTop: 12
  },
  tourMetaCol: {
    alignItems: 'center'
  },
  tourMetaLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#94a3b8'
  },
  tourMetaVal: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 2
  },
  btnRegisterTeam: {
    backgroundColor: '#d4af37',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center'
  },
  btnRegisterTeamText: {
    color: '#020612',
    fontSize: 12.5,
    fontWeight: '800'
  },
  approvedStatusNotice: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 8,
    padding: 10,
    alignItems: 'center'
  },
  approvedStatusNoticeText: {
    color: '#065f46',
    fontSize: 12,
    fontWeight: '800'
  },
  pendingStatusNotice: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 8,
    padding: 10,
    alignItems: 'center'
  },
  pendingStatusNoticeText: {
    color: '#92400e',
    fontSize: 12,
    fontWeight: '800'
  },
  rejectedStatusNotice: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 8,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  rejectedStatusNoticeText: {
    color: '#991b1b',
    fontSize: 12,
    fontWeight: '800'
  },
  rejectionReasonSnippet: {
    color: '#b91c1c',
    fontSize: 11,
    marginTop: 2,
    fontStyle: 'italic'
  },
  btnReapply: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6
  },
  btnReapplyText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800'
  },
  disabledRegNotice: {
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    padding: 9,
    alignItems: 'center'
  },
  disabledRegNoticeText: {
    color: '#64748b',
    fontSize: 11.5,
    fontWeight: '600'
  },

  // My Applications
  myAppCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    elevation: 2
  },
  myAppHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10
  },
  myAppTourName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a'
  },
  myAppMetaDate: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2
  },
  appStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6
  },
  appStatusApproved: { backgroundColor: '#dcfce7', borderWidth: 1, borderColor: '#86efac' },
  appStatusPending: { backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fde68a' },
  appStatusRejected: { backgroundColor: '#fee2e2', borderWidth: 1, borderColor: '#fca5a5' },
  appStatusPillText: { fontSize: 10, fontWeight: '800' },
  appStatusTextApproved: { color: '#16a34a' },
  appStatusTextPending: { color: '#92400e' },
  appStatusTextRejected: { color: '#dc2626' },
  myAppRosterRow: {
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 10,
    gap: 3
  },
  myAppRosterText: {
    fontSize: 11.5,
    color: '#475569'
  },
  statusDescriptionBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  statusDescriptionText: {
    fontSize: 11.5,
    color: '#64748b',
    lineHeight: 16
  },

  // Matches Tab
  matchFilterBar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
    flexWrap: 'wrap'
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  filterPillActive: {
    backgroundColor: '#d97706',
    borderColor: '#d97706'
  },
  filterPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569'
  },
  filterPillTextActive: {
    color: '#ffffff'
  },
  matchCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    elevation: 2
  },
  matchCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10
  },
  matchCardTournament: {
    fontSize: 12,
    fontWeight: '800',
    color: '#d97706'
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4
  },
  statusPillLive: { backgroundColor: '#fee2e2', borderWidth: 1, borderColor: '#fca5a5' },
  statusPillCompleted: { backgroundColor: '#dcfce7', borderWidth: 1, borderColor: '#86efac' },
  statusPillScheduled: { backgroundColor: '#e0f2fe', borderWidth: 1, borderColor: '#bae6fd' },
  statusPillText: { fontSize: 9.5, fontWeight: '800', color: '#0f172a' },
  matchCardBody: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8
  },
  matchTeamSide: {
    flex: 1,
    alignItems: 'center'
  },
  matchTeamTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center'
  },
  matchScoreText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0a2540',
    marginTop: 2
  },
  matchVsSmall: {
    fontSize: 11,
    fontWeight: '900',
    color: '#94a3b8',
    paddingHorizontal: 12
  },
  matchCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 10,
    marginTop: 8,
    flexWrap: 'wrap',
    gap: 8
  },
  matchFooterText: {
    fontSize: 11,
    color: '#64748b'
  },
  resultBanner: {
    backgroundColor: '#ecfdf5',
    padding: 8,
    borderRadius: 6,
    marginTop: 10
  },
  resultBannerText: {
    color: '#065f46',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center'
  },
  viewScorecardBtn: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingVertical: 8,
    alignItems: 'center',
    marginTop: 10
  },
  viewScorecardBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0f172a'
  },

  // Scorecard Section
  scorecardSelectCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10
  },
  scorecardSelectTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a'
  },
  scorecardSelectSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2
  },
  btnInspectScorecard: {
    backgroundColor: '#d97706',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6
  },
  btnInspectScorecardText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700'
  },

  // Stats Grid
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12
  },
  statBox: {
    flex: 1,
    minWidth: 100,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center'
  },
  statBoxVal: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a'
  },
  statBoxLbl: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2
  },

  // Notifications
  notifItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  notifIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center'
  },
  notifIcon: {
    fontSize: 16
  },
  notifHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  notifTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
    flex: 1
  },
  notifDate: {
    fontSize: 10.5,
    color: '#94a3b8'
  },
  notifMessage: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2
  },

  // Feedback & Loading
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40
  },
  loadingText: {
    color: '#64748b',
    fontSize: 13,
    marginTop: 10,
    fontWeight: '600'
  },
  errorBannerBox: {
    backgroundColor: '#fee2e2',
    borderWidth: 1,
    borderColor: '#ef4444',
    padding: 12,
    borderRadius: 8,
    marginBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  errorBannerText: {
    color: '#b91c1c',
    fontSize: 12.5,
    fontWeight: '600'
  },
  retryBtnText: {
    color: '#dc2626',
    fontWeight: '800',
    textDecorationLine: 'underline'
  },
  emptyCard: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center'
  },
  emptyText: {
    color: '#64748b',
    fontSize: 13,
    fontWeight: '600'
  },

  // Modals Generic
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(7, 16, 38, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  modalContainer: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    maxHeight: '90%',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    elevation: 8
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#f8fafc'
  },
  modalHeaderTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a'
  },
  modalHeaderSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1
  },
  modalCloseBtn: {
    padding: 6
  },
  modalCloseBtnText: {
    fontSize: 16,
    color: '#64748b',
    fontWeight: 'bold'
  },
  modalFormScroll: {
    padding: 18
  },
  inputGroup: {
    marginBottom: 14
  },
  inputLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 4
  },
  inputField: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0f172a'
  },
  inputFieldDisabled: {
    backgroundColor: '#f1f5f9',
    color: '#64748b'
  },
  modalActionRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  modalBtnCancel: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  modalBtnCancelText: {
    color: '#475569',
    fontSize: 12.5,
    fontWeight: '700'
  },
  modalBtnSave: {
    backgroundColor: '#d4af37'
  },
  modalBtnSaveText: {
    color: '#020612',
    fontSize: 12.5,
    fontWeight: '800'
  },
  feedbackBanner: {
    padding: 10,
    borderRadius: 6,
    marginBottom: 12
  },
  feedbackSuccess: { backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0' },
  feedbackError: { backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca' },
  feedbackText: { fontSize: 12, fontWeight: '700', color: '#065f46' },

  // Pre-filled modal styles
  prefilledAlertBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 8,
    padding: 10,
    marginBottom: 14
  },
  prefilledAlertTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#166534',
    marginBottom: 2
  },
  prefilledAlertText: {
    fontSize: 11,
    color: '#15803d'
  },
  regFieldGroup: {
    marginBottom: 10
  },
  fieldLabel: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 3
  },
  fieldReadonlyVal: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0f172a',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 9,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  input: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    padding: 10,
    color: '#0f172a',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    fontSize: 12.5
  },

  // Scorecard modal details
  scorecardModalScroll: {
    padding: 16
  },
  scorecardLoading: {
    padding: 30,
    alignItems: 'center'
  },
  scorecardLoadingText: {
    marginTop: 8,
    color: '#64748b',
    fontSize: 12
  },
  scorecardResultCard: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12
  },
  scorecardResultText: {
    color: '#92400e',
    fontSize: 12.5,
    fontWeight: '800',
    textAlign: 'center'
  },
  inningsTabBar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12
  },
  inningsTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
    alignItems: 'center'
  },
  inningsTabBtnActive: {
    backgroundColor: '#d97706'
  },
  inningsTabBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569'
  },
  inningsTabBtnTextActive: {
    color: '#ffffff'
  },
  inningsContentCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 8
  },
  scorecardTable: {
    gap: 4
  },
  tableHeaderRow: {
    flexDirection: 'row',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#cbd5e1'
  },
  tableHeaderCell: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748b'
  },
  tableDataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  tableDataName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a'
  },
  tableDataDismissal: {
    fontSize: 10,
    color: '#94a3b8'
  },
  tableDataCell: {
    fontSize: 11.5,
    color: '#334155'
  },
  tableDataCellBold: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0f172a'
  },

  // Logout Modal
  logoutModalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    elevation: 10
  },
  logoutModalIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12
  },
  logoutModalTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0f172a',
    marginBottom: 6
  },
  logoutModalSub: {
    fontSize: 12.5,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20
  },
  logoutModalActions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%'
  },
  btnLogoutCancel: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center'
  },
  btnLogoutCancelText: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '700'
  },
  btnLogoutConfirm: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#dc2626',
    alignItems: 'center'
  },
  btnLogoutConfirmText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800'
  },

  // ── Squad Player Add & Edit Styles (Registration-aligned) ─────────────
  addPlayerBtn: {
    backgroundColor: '#d97706',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  addPlayerBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700'
  },
  editPlayerBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    marginLeft: 6
  },
  editPlayerBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#16a34a'
  },
  deletePlayerBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    marginLeft: 4
  },
  deletePlayerBtnText: {
    fontSize: 13,
    color: '#ef4444'
  },
  playerActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    marginBottom: 8
  },
  playerDeleteBtn: {
    backgroundColor: '#ef4444',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    flex: 1
  },
  playerDeleteBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800'
  },
  playerSaveBtn: {
    backgroundColor: '#d97706',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8
  },
  playerSaveBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800'
  },
  playerFormLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
    marginTop: 12,
    marginBottom: 4
  },
  playerFormInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0f172a'
  },
  selectWrapperWeb: {
    position: 'relative',
    width: '100%'
  },
  selectChevronWeb: {
    position: 'absolute',
    right: 14,
    top: 10,
    justifyContent: 'center',
    alignItems: 'center'
  },
  dropdownSelectBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  dropdownSelectText: {
    fontSize: 13,
    color: '#0f172a',
    fontWeight: '500',
    flex: 1
  },
  dropdownSelectChevron: {
    color: '#64748b',
    fontSize: 13,
    marginLeft: 6
  },
  dynamicBowlingBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
    marginBottom: 4
  },
  dynamicBowlingTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#166534',
    marginBottom: 4
  },
  pickerModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  pickerModalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 10
  },
  pickerModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingBottom: 12,
    marginBottom: 8
  },
  pickerModalTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a'
  },
  pickerModalItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 4
  },
  pickerModalItemSelected: {
    backgroundColor: '#f0fdf4'
  },
  pickerModalItemText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500'
  },
  pickerModalItemTextSelected: {
    color: '#16a34a',
    fontWeight: '800'
  },

  // ── Allocation Tab Styles ──────────────────────────────────────────────
  allocFixtureSelectorCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2
  },
  allocSectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: 0.3,
    marginBottom: 8
  },
  allocMatchPill: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    padding: 12,
    minWidth: 220,
    maxWidth: 280
  },
  allocMatchPillSelected: {
    backgroundColor: '#eff6ff',
    borderColor: '#2563eb'
  },
  allocMatchPillDone: {
    borderColor: '#86efac'
  },
  allocMatchPillTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4
  },
  allocMatchPillOpp: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a'
  },
  allocMatchPillTour: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    marginBottom: 4
  },
  allocMatchPillDate: {
    fontSize: 11,
    color: '#475569',
    marginBottom: 2
  },
  allocMatchPillVenue: {
    fontSize: 11,
    color: '#64748b'
  },
  allocBadgeSmall: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 12
  },
  allocBadgePending: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#f59e0b'
  },
  allocBadgePendingText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#b45309'
  },
  allocBadgeDone: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#16a34a'
  },
  allocBadgeDoneText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#166534'
  },
  allocWorkspaceCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    overflow: 'hidden'
  },
  allocWorkspaceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#fafafa',
    flexWrap: 'wrap',
    gap: 12
  },
  allocWorkspaceTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#071026'
  },
  allocWorkspaceMeta: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4
  },
  allocWorkspaceQuickActions: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center'
  },
  allocBtnQuickFill: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8
  },
  allocBtnQuickFillText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800'
  },
  allocBtnReset: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  allocBtnResetText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700'
  },
  allocCountersBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 12,
    gap: 8,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0'
  },
  allocCounterBox: {
    flex: 1,
    minWidth: 105,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center'
  },
  allocCounterBoxValid: {
    borderColor: '#86efac',
    backgroundColor: '#f0fdf4'
  },
  allocCounterBoxIncomplete: {
    borderColor: '#fde68a',
    backgroundColor: '#fffbeb'
  },
  allocCounterLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
    marginBottom: 2
  },
  allocCounterVal: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a'
  },
  allocCounterHint: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 2
  },
  allocSearchFilterBar: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'center'
  },
  allocSearchInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0f172a'
  },
  allocFilterPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  allocRolePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  allocRolePillActive: {
    backgroundColor: '#071026',
    borderColor: '#071026'
  },
  allocRolePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569'
  },
  allocRolePillTextActive: {
    color: '#ffffff'
  },
  allocPlayerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 12,
    flexWrap: 'wrap'
  },
  allocPlayerRowXI: {
    borderColor: '#86efac',
    backgroundColor: '#f0fdf4'
  },
  allocPlayerRowSub: {
    borderColor: '#bfdbfe',
    backgroundColor: '#eff6ff'
  },
  allocJerseyCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center'
  },
  allocJerseyCircleXI: {
    backgroundColor: '#16a34a',
    borderColor: '#15803d'
  },
  allocJerseyCircleSub: {
    backgroundColor: '#2563eb',
    borderColor: '#1d4ed8'
  },
  allocJerseyText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#334155'
  },
  allocJerseyTextXI: {
    color: '#ffffff'
  },
  allocPlayerName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a'
  },
  allocPlayerStyles: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2
  },
  allocTagXI: {
    backgroundColor: '#16a34a',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10
  },
  allocTagXIText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ffffff'
  },
  allocTagSub: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10
  },
  allocTagSubText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ffffff'
  },
  allocTagCap: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#f59e0b',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10
  },
  allocTagCapText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400e'
  },
  allocTagWk: {
    backgroundColor: '#e0f2fe',
    borderWidth: 1,
    borderColor: '#0284c7',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10
  },
  allocTagWkText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0369a1'
  },
  allocLeaderBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  allocLeaderBtnActive: {
    backgroundColor: '#fef3c7',
    borderColor: '#f59e0b'
  },
  allocLeaderBtnWkActive: {
    backgroundColor: '#e0f2fe',
    borderColor: '#0284c7'
  },
  allocLeaderBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569'
  },
  allocLeaderBtnTextActive: {
    color: '#92400e'
  },
  allocBtnToggleXI: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#f0fdf4',
    borderWidth: 1.5,
    borderColor: '#16a34a'
  },
  allocBtnToggleXIActive: {
    backgroundColor: '#16a34a',
    borderColor: '#15803d'
  },
  allocBtnToggleXIText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#16a34a'
  },
  allocBtnToggleXITextActive: {
    color: '#ffffff'
  },
  allocBtnToggleSub: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#eff6ff',
    borderWidth: 1.5,
    borderColor: '#2563eb'
  },
  allocBtnToggleSubActive: {
    backgroundColor: '#2563eb',
    borderColor: '#1d4ed8'
  },
  allocBtnToggleSubText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2563eb'
  },
  allocBtnToggleSubTextActive: {
    color: '#ffffff'
  },
  allocSubmitCard: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    gap: 12
  },
  allocSubmitCardHeader: {
    marginBottom: 4
  },
  allocSubmitTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0f172a'
  },
  allocSubmitSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2
  },
  allocLeadershipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12
  },
  allocFormLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 4
  },
  allocSelectWrap: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  allocSelectChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  allocSelectChipActive: {
    backgroundColor: '#071026',
    borderColor: '#071026'
  },
  allocSelectChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155'
  },
  allocSelectChipTextActive: {
    color: '#ffffff'
  },
  allocSubmitBtn: {
    backgroundColor: '#071026',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center'
  },
  allocSubmitBtnDisabled: {
    backgroundColor: '#94a3b8',
    opacity: 0.7
  },
  allocSubmitBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.3
  },
  allocSubmitHelp: {
    fontSize: 12,
    color: '#b45309',
    textAlign: 'center',
    fontWeight: '600'
  },

  // ── Team Crest, Emblem & Logo Styles ───────────────────
  teamProfileHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 8
  },
  teamLogoBigFrame: {
    position: 'relative',
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#071026',
    borderWidth: 3,
    borderColor: '#d4af37',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  teamLogoBigImg: {
    width: 74,
    height: 74,
    borderRadius: 37
  },
  teamLogoBigPlaceholder: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: '#071026',
    alignItems: 'center',
    justifyContent: 'center'
  },
  teamLogoBigInitial: {
    color: '#f59e0b',
    fontSize: 32,
    fontWeight: '900'
  },
  logoEditBadgeBtn: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    left: 0,
    height: 22,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3
  },
  logoEditBadgeText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '700'
  },
  teamProfileHeroTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a'
  },
  teamProfileHeroSub: {
    fontSize: 12.5,
    color: '#64748b',
    marginTop: 3
  },
  teamProfileHeroGround: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4
  },
  logoPickerSection: {
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  logoPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 8
  },
  logoPreviewFrame: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#071026',
    borderWidth: 2,
    borderColor: '#d4af37',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  logoPreviewImg: {
    width: 64,
    height: 64,
    borderRadius: 32
  },
  logoPreviewPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center'
  },
  logoPreviewInitial: {
    color: '#f59e0b',
    fontSize: 26,
    fontWeight: '900'
  },
  btnPickLogo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8
  },
  btnPickLogoText: {
    color: '#1e40af',
    fontSize: 12,
    fontWeight: '700'
  },
  btnCameraLogo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8
  },
  btnCameraLogoText: {
    color: '#065f46',
    fontSize: 12,
    fontWeight: '700'
  },
  // Crop Modal Styles
  cropModalContainer: {
    width: '95%',
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 10
  },
  cropModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  cropIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center'
  },
  cropModalTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a'
  },
  cropModalSubTitle: {
    fontSize: 11,
    color: '#64748b'
  },
  cropViewportWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    backgroundColor: '#020617'
  },
  cropContainer: {
    width: 260,
    height: 260,
    backgroundColor: '#0f172a',
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative'
  },
  cropOverlayDarkCutout: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.45)'
  },
  cropCircleBorder: {
    position: 'absolute',
    width: 240,
    height: 240,
    left: 10,
    top: 10,
    borderRadius: 120,
    borderWidth: 2,
    borderColor: '#f59e0b',
    borderStyle: 'dashed',
    overflow: 'hidden'
  },
  cropGridH1: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 80,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)'
  },
  cropGridH2: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 160,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)'
  },
  cropGridV1: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 80,
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)'
  },
  cropGridV2: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 160,
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)'
  },
  cropDragHintBadge: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10
  },
  cropDragHintText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '600'
  },
  cropControlsContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#f8fafc',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    gap: 10
  },
  cropControlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  cropControlLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569'
  },
  cropZoomButtonGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  cropMiniBtn: {
    padding: 3
  },
  cropZoomValueText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
    minWidth: 40,
    textAlign: 'center'
  },
  cropToolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6
  },
  cropToolBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155'
  },
  cropModalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#ffffff'
  },
  squadAvatarPhotoFrame: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#071026',
    borderWidth: 1.5,
    borderColor: '#d4af37',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  squadAvatarPhotoImg: {
    width: 44,
    height: 44,
    borderRadius: 22
  }
});
