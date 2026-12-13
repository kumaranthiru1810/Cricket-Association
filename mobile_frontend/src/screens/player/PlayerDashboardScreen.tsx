/**
 * src/screens/player/PlayerDashboardScreen.tsx
 *
 * Official Player Management Portal for Cricket Association of Virudhunagar District.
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
  PanResponder
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import CricketLoader from '../../components/common/CricketLoader';
import {
  validateName,
  validatePhone,
  validateAadhaar,
  validateClubOrAcademyName,
  validateAddress,
  validateStudyingInstitution,
  validateStudyBranchOrClass,
  validateWorkingInstitution,
  sanitizeSpaceCollapsedInput,
  normalizeSpaces,
  sanitizeAddressInput,
  normalizeAddress,
  preventLeadingSpaceKey,
  preventNonDigitKey,
  preventInvalidNameKey,
  processNameInput,
  preventInvalidTalukKey,
  processTalukInput,
  formatPhone,
  formatAadhaar
} from '../../utils/validation';
import { Ionicons, MaterialIcons, FontAwesome5, FontAwesome } from '@expo/vector-icons';
import { CalendarPickerModal } from '../../components/common/CFVDDatePickerModal';

const EDIT_PLAYER_ROLES = ['Batsman', 'Bowler', 'All-Rounder', 'Wicket Keeper', 'Captain', 'Vice Captain'];
const EDIT_AGE_CATEGORIES = ['Senior Men', "Women's Senior", 'Under-23', 'Under-19', 'Under-16', 'Under-14', 'Under-12'];
const EDIT_BATTING_STYLES = ['Right-Handed Batsman', 'Left-Handed Batsman'];
const EDIT_BOWLING_STYLES = [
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
const EDIT_TALUKS = [
  'Virudhunagar', 'Sivakasi', 'Rajapalayam', 'Srivilliputhur',
  'Aruppukottai', 'Sattur', 'Kariapatti', 'Tiruchuli', 'Vembakottai'
];
import { PlayerApi, ScorerApi, getCurrentUser, setCurrentUser, setAuthToken, getAuthToken, SOCKET_URL, resolveImageUrl } from '../../services/api';
import { PlayerOverviewTab } from '../../components/player/overview/PlayerOverviewTab';
import { OVERVIEW_COLORS, OVERVIEW_FONTS, getOverviewMockData, OverviewMockScenario } from '../../components/player/overview/overviewTheme';
import { PassportPhotoCropperModal } from '../../components/common/PassportPhotoCropperModal';
import {
  RefreshIcon,
  MenuIcon,
  CloseIcon,
  LogoutIcon,
  SearchIcon,
  EditIcon,
  EyeIcon,
  CheckIcon,
  BellIcon,
  AwardIcon,
  StatisticsIcon,
  CricketBatIcon,
  UsersIcon,
  DashboardIcon,
  ShieldIcon,
  ChevronRightIcon
} from '../../admin/components/Icons';
import PlayerSidebar, { PlayerTabType as TabType, getPlayerNavItems } from './PlayerSidebar';
import MatchHighlightsBanner from '../../components/common/MatchHighlightsBanner';

// Asset references
const IMG_LOGO = require('../../../assets/logo_transparent.png');
const IMG_WATERMARK = require('../../../assets/watermark.png');
const IMG_STADIUM = require('../../../assets/stadium.jpg');

export interface PlayerDashboardProps {
  onExit?: () => void;
  initialParams?: any;
}

export default function PlayerDashboardScreen({ onExit, initialParams }: PlayerDashboardProps) {
  const [activeTab, setActiveTab] = useState<TabType>(() => {
    if (initialParams?.initialTab || initialParams?.tab) {
      return (initialParams.initialTab || initialParams.tab) as TabType;
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const validTabs = ['overview', 'profile', 'team', 'matches', 'statistics', 'achievements', 'notifications'];
        const seg = window.location.pathname.toLowerCase().replace(/^\/player\/?/, '').split('/')[0];
        if (seg && validTabs.includes(seg)) {
          return seg as TabType;
        }
        const q = new URL(window.location.href).searchParams.get('tab') as TabType;
        if (q && validTabs.includes(q)) {
          return q;
        }
        const saved = localStorage.getItem('cfvd_player_active_tab') as TabType;
        if (saved && validTabs.includes(saved)) {
          return saved;
        }
      } catch (e) {}
    }
    return 'overview';
  });

  useEffect(() => {
    const targetTab = (initialParams?.tab || initialParams?.initialTab) as TabType;
    if (targetTab && targetTab !== activeTab) {
      setActiveTab(targetTab);
    }
  }, [initialParams?.tab, initialParams?.initialTab]);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        localStorage.setItem('cfvd_player_active_tab', activeTab);
        const url = new URL(window.location.href);
        const targetPath = activeTab === 'overview' ? '/player' : `/player/${activeTab}`;
        let changed = false;
        if (url.searchParams.has('tab')) {
          url.searchParams.delete('tab');
          changed = true;
        }
        if (url.pathname !== targetPath) {
          url.pathname = targetPath;
          changed = true;
        }
        if (changed) {
          window.history.replaceState({ appScreen: 'Player', tab: activeTab }, '', url.toString());
        }
      } catch (e) {}
    }
  }, [activeTab]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Core Data States from MongoDB
  const [profile, setProfile] = useState<any>(null);
  const [teamInfo, setTeamInfo] = useState<any>(null);
  const [squad, setSquad] = useState<any[]>([]);
  const [matches, setMatches] = useState<any[]>([]);
  const [statistics, setStatistics] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);

  // Player Performance & Career Ratings (Association Benchmarked)
  const [careerRatings, setCareerRatings] = useState<any>(null);
  const [playerForm, setPlayerForm] = useState<any>(null);
  const [matchRatings, setMatchRatings] = useState<any[]>([]);
  const [districtBenchmarks, setDistrictBenchmarks] = useState<any>(null);
  const [overviewLoading, setOverviewLoading] = useState({
    profile: true,
    career: true,
    matches: true,
    stats: true,
    district: true,
  });
  const [overviewErrors, setOverviewErrors] = useState<{
    career: string | null;
    matches: string | null;
    stats: string | null;
    district: string | null;
  }>({
    career: null,
    matches: null,
    stats: null,
    district: null,
  });
  const [formMatchLimit, setFormMatchLimit] = useState<5 | 10>(5);
  const [isLoadingRatings, setIsLoadingRatings] = useState<boolean>(false);
  const [showHowRatingsWork, setShowHowRatingsWork] = useState<boolean>(false);
  const [expandedFormMatchId, setExpandedFormMatchId] = useState<string | null>(null);
  const [showPhotoRejectedModal, setShowPhotoRejectedModal] = useState<boolean>(false);
  const [photoReuploadModalOpen, setPhotoReuploadModalOpen] = useState<boolean>(false);
  const [showReuploadCropper, setShowReuploadCropper] = useState<boolean>(false);
  const [reuploadPhotoUri, setReuploadPhotoUri] = useState<string | null>(null);
  const [reuploadFileName, setReuploadFileName] = useState<string>('');
  const [reuploadError, setReuploadError] = useState<string | null>(null);
  const [reuploadSuccess, setReuploadSuccess] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState<boolean>(false);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [matchFilter, setMatchFilter] = useState<'ALL' | 'SCHEDULED' | 'LIVE' | 'COMPLETED'>('ALL');
  const [patchCategoryFilter, setPatchCategoryFilter] = useState<'ALL' | 'UNLOCKED' | 'BATTING' | 'BOWLING' | 'POINTS'>('ALL');

  // Scorecard Modal State
  const [selectedScorecardMatchId, setSelectedScorecardMatchId] = useState<string | null>(null);
  const [scorecardData, setScorecardData] = useState<any>(null);
  const [isLoadingScorecard, setIsLoadingScorecard] = useState<boolean>(false);
  const [activeInningsTab, setActiveInningsTab] = useState<number>(0);

  // Edit Profile Modal State
  const [isEditProfileVisible, setIsEditProfileVisible] = useState<boolean>(false);
  const [editName, setEditName] = useState<string>('');
  const [editAadhaar, setEditAadhaar] = useState<string>('');
  const [editClub, setEditClub] = useState<string>('');
  const [editFatherName, setEditFatherName] = useState<string>('');
  const [editDob, setEditDob] = useState<string>('');
  const [showEditDobPicker, setShowEditDobPicker] = useState<boolean>(false);
  const [editAge, setEditAge] = useState<string>('');
  const [editPlaceOfBirth, setEditPlaceOfBirth] = useState<string>('');
  const [editAddress, setEditAddress] = useState<string>('');
  const [editCategory, setEditCategory] = useState<string>('Senior Men');
  const [editPlayingRole, setEditPlayingRole] = useState<string>('Batsman');
  const [editOccupationType, setEditOccupationType] = useState<string>('STUDYING');
  const [editWorkingInst, setEditWorkingInst] = useState<string>('');
  const [editStudyingInst, setEditStudyingInst] = useState<string>('');
  const [editStudyLevel, setEditStudyLevel] = useState<string>('COLLEGE');
  const [editBranchYearSec, setEditBranchYearSec] = useState<string>('');
  const [editClassSection, setEditClassSection] = useState<string>('');
  const [editBatterHand, setEditBatterHand] = useState<string>('RH');
  const [editBatterPos, setEditBatterPos] = useState<string>('TOP_ORDER');
  const [editBowlerHand, setEditBowlerHand] = useState<string>('');
  const [editBowlerType, setEditBowlerType] = useState<string>('');
  const [editIsKeeper, setEditIsKeeper] = useState<boolean>(false);
  const [editBattingStyle, setEditBattingStyle] = useState<string>('Right Hand Bat');
  const [editBowlingStyle, setEditBowlingStyle] = useState<string>('Right Arm Medium');
  const [editJerseyNumber, setEditJerseyNumber] = useState<string>('10');
  const [editMobile, setEditMobile] = useState<string>('');
  const [editTaluk, setEditTaluk] = useState<string>('Virudhunagar');
  const [editPhoto, setEditPhoto] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const [profileFeedback, setProfileFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [editFieldErrors, setEditFieldErrors] = useState<Record<string, string | undefined>>({});

  // Photo Crop Modal State
  const [isCropModalVisible, setIsCropModalVisible] = useState<boolean>(false);
  const [rawImageToCrop, setRawImageToCrop] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState<number>(1);
  const [cropPan, setCropPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [cropRotation, setCropRotation] = useState<number>(0);
  const [imageNaturalDimensions, setImageNaturalDimensions] = useState<{ width: number; height: number }>({ width: 300, height: 300 });
  const [isCropping, setIsCropping] = useState<boolean>(false);

  const cropPanRef = React.useRef(cropPan);
  cropPanRef.current = cropPan;
  const startPanRef = React.useRef<{ x: number; y: number }>({ x: 0, y: 0 });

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

  // Logout modal state
  const [logoutModalOpen, setLogoutModalOpen] = useState<boolean>(false);
  const [selectedSquadPlayer, setSelectedSquadPlayer] = useState<any>(null);

  // Responsive sidebar & header states
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;
  const isTabletOrMobile = width < 1024;
  const isMobileS = width <= 375;
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);

  const getDevMockScenarioFromUrl = (): OverviewMockScenario | null => {
    if (!__DEV__ || Platform.OS !== 'web' || typeof window === 'undefined') return null;
    try {
      const val = new URLSearchParams(window.location.search).get('mock');
      const allowed: OverviewMockScenario[] = [
        'no_matches',
        'one_match',
        'three_matches',
        'twelve_matches',
        'flagged_row',
        'api_error',
        'slow_api',
        'photo_rejected',
        'photo_under_review',
        'photo_approved',
        'district_below',
        'district_above',
      ];
      return val && allowed.includes(val as OverviewMockScenario) ? (val as OverviewMockScenario) : null;
    } catch {
      return null;
    }
  };

  // Load all Player Data from MongoDB
  const loadPlayerData = async () => {
    const devScenario = getDevMockScenarioFromUrl();
    if (devScenario) {
      const mock = getOverviewMockData(devScenario);
      if (mock) {
        setErrorMessage(null);
        setProfile(mock.profile);
        setMatches(mock.matches);
        setStatistics(mock.statistics);
        setCareerRatings(mock.careerRatings);
        setMatchRatings(mock.matchRatings);
        setDistrictBenchmarks(mock.districtBenchmarks);
        setOverviewErrors({
          career: mock.simulateError ? 'Simulated career ratings error' : null,
          matches: null,
          stats: null,
          district: null,
        });
        setOverviewLoading({
          profile: Boolean(mock.simulateSlow),
          career: Boolean(mock.simulateSlow),
          matches: Boolean(mock.simulateSlow),
          stats: Boolean(mock.simulateSlow),
          district: Boolean(mock.simulateSlow),
        });
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }
    }

    try {
      setErrorMessage(null);
      setIsLoading(true);
      setOverviewLoading({ profile: true, career: true, matches: true, stats: true, district: true });
      setOverviewErrors({ career: null, matches: null, stats: null, district: null });

      // Run all API calls in parallel for speed
      const [
        profileRes,
        teamRes,
        matchesRes,
        statsRes,
        notifRes,
        careerRes,
        formRes,
        ratingsRes,
        districtRes,
      ] = await Promise.allSettled([
        PlayerApi.getProfile(),
        PlayerApi.getTeam(),
        PlayerApi.getMatches(),
        PlayerApi.getStatistics(),
        PlayerApi.getNotifications(),
        PlayerApi.getCareerRatings(),
        PlayerApi.getPlayerForm(undefined, formMatchLimit),
        PlayerApi.getPlayerRatings(),
        PlayerApi.getDistrictBenchmarks('ALL'),
      ]);

      // Profile
      if (profileRes.status === 'fulfilled' && profileRes.value?.profile) {
        const p = profileRes.value.profile;
        setProfile(p);
        setEditBattingStyle(p.battingStyle || 'Right Hand Bat');
        setEditBowlingStyle(p.bowlingStyle || 'Right Arm Medium');
        setEditJerseyNumber(String(p.jerseyNumber ?? ''));
        setEditMobile(p.mobile || '');
        setEditTaluk(p.taluk || '');
        setEditPhoto(p.photo || null);
        // Inline warning banners on Overview & My Profile handle REJECTED state without repeated popups
        setShowPhotoRejectedModal(false);
      } else if (profileRes.status === 'rejected') {
        console.warn('Profile fetch failed:', profileRes.reason?.message);
      }

      // Team & Squad
      if (teamRes.status === 'fulfilled' && teamRes.value) {
        setTeamInfo(teamRes.value.team || null);
        setSquad(teamRes.value.squad || []);
      } else {
        console.warn('Team fetch note:', teamRes.status === 'rejected' ? teamRes.reason?.message : 'No data');
      }

      // Matches
      if (matchesRes.status === 'fulfilled' && matchesRes.value?.matches) {
        setMatches(matchesRes.value.matches);
      } else if (matchesRes.status === 'rejected') {
        setOverviewErrors(prev => ({ ...prev, matches: matchesRes.reason?.message || 'Failed to load matches' }));
      }

      // Statistics
      if (statsRes.status === 'fulfilled' && statsRes.value?.statistics) {
        setStatistics(statsRes.value.statistics);
      } else if (statsRes.status === 'rejected') {
        setOverviewErrors(prev => ({ ...prev, stats: statsRes.reason?.message || 'Failed to load statistics' }));
      }

      // Notifications
      if (notifRes.status === 'fulfilled' && notifRes.value?.notifications) {
        setNotifications(notifRes.value.notifications);
      } else {
        console.warn('Notifications fetch note:', notifRes.status === 'rejected' ? notifRes.reason?.message : 'No data');
      }

      // Career Ratings, Match Ratings & Form
      if (careerRes.status === 'fulfilled' && careerRes.value?.career) {
        setCareerRatings(careerRes.value.career);
      } else if (careerRes.status === 'rejected') {
        setOverviewErrors(prev => ({ ...prev, career: careerRes.reason?.message || 'Failed to load career ratings' }));
      }

      if (formRes.status === 'fulfilled' && formRes.value?.form) {
        setPlayerForm(formRes.value.form);
      }

      if (ratingsRes.status === 'fulfilled') {
        setMatchRatings(ratingsRes.value?.ratings || ratingsRes.value?.data || []);
      } else if (ratingsRes.status === 'rejected') {
        setOverviewErrors(prev => ({ ...prev, career: prev.career || ratingsRes.reason?.message || 'Failed to load match ratings' }));
      }

      if (districtRes.status === 'fulfilled') {
        setDistrictBenchmarks(districtRes.value || null);
      } else if (districtRes.status === 'rejected') {
        setOverviewErrors(prev => ({ ...prev, district: districtRes.reason?.message || 'Failed to load district benchmarks' }));
      }

    } catch (err: any) {
      console.error('Failed to load player data:', err);
      setErrorMessage(err?.message || 'Failed to load player data. Please check connection.');
    } finally {
      setOverviewLoading({ profile: false, career: false, matches: false, stats: false, district: false });
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const retryCareerCard = async () => {
    setOverviewLoading(prev => ({ ...prev, career: true }));
    setOverviewErrors(prev => ({ ...prev, career: null }));
    try {
      const [c, r] = await Promise.all([PlayerApi.getCareerRatings(), PlayerApi.getPlayerRatings()]);
      if (c?.career) setCareerRatings(c.career);
      setMatchRatings(r?.ratings || r?.data || []);
    } catch (e: any) {
      setOverviewErrors(prev => ({ ...prev, career: e?.message || 'Failed to load career ratings' }));
    } finally {
      setOverviewLoading(prev => ({ ...prev, career: false }));
    }
  };

  const retryMatchesCard = async () => {
    setOverviewLoading(prev => ({ ...prev, matches: true }));
    setOverviewErrors(prev => ({ ...prev, matches: null }));
    try {
      const res = await PlayerApi.getMatches();
      if (res?.matches) setMatches(res.matches);
    } catch (e: any) {
      setOverviewErrors(prev => ({ ...prev, matches: e?.message || 'Failed to load matches' }));
    } finally {
      setOverviewLoading(prev => ({ ...prev, matches: false }));
    }
  };

  const retryStatsCard = async () => {
    setOverviewLoading(prev => ({ ...prev, stats: true }));
    setOverviewErrors(prev => ({ ...prev, stats: null }));
    try {
      const res = await PlayerApi.getStatistics();
      if (res?.statistics) setStatistics(res.statistics);
    } catch (e: any) {
      setOverviewErrors(prev => ({ ...prev, stats: e?.message || 'Failed to load statistics' }));
    } finally {
      setOverviewLoading(prev => ({ ...prev, stats: false }));
    }
  };

  const retryDistrictCard = async () => {
    setOverviewLoading(prev => ({ ...prev, district: true }));
    setOverviewErrors(prev => ({ ...prev, district: null }));
    try {
      const res = await PlayerApi.getDistrictBenchmarks('ALL');
      setDistrictBenchmarks(res || null);
    } catch (e: any) {
      setOverviewErrors(prev => ({ ...prev, district: e?.message || 'Failed to load district benchmarks' }));
    } finally {
      setOverviewLoading(prev => ({ ...prev, district: false }));
    }
  };

  const handleToggleFormLimit = async (limit: 5 | 10) => {
    setFormMatchLimit(limit);
    try {
      setIsLoadingRatings(true);
      const res = await PlayerApi.getPlayerForm(undefined, limit);
      if (res?.form) setPlayerForm(res.form);
    } catch (e) {
      console.warn('Failed to switch form limit:', e);
    } finally {
      setIsLoadingRatings(false);
    }
  };

  // Web: prevent body scrolling, load Inter + Space Grotesk fonts, and set page title
  useEffect(() => {
    if (Platform.OS === 'web') {
      document.title = 'Cricket Association of Virudhunagar District — Player Portal';
      if (!document.getElementById('cavd-overview-fonts')) {
        const link = document.createElement('link');
        link.id = 'cavd-overview-fonts';
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap';
        document.head.appendChild(link);
      }
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
      document.documentElement.style.height = '100%';
      document.body.style.height = '100%';
      return () => {
        document.body.style.overflow = prev;
        document.documentElement.style.overflow = '';
        document.documentElement.style.height = '';
        document.body.style.height = '';
      };
    }
  }, []);

  useEffect(() => {
    if (getDevMockScenarioFromUrl()) {
      loadPlayerData();
      return;
    }
    const user = getCurrentUser();
    const token = getAuthToken();
    if (!user || !token) {
      try {
        router.replace('/login');
        return;
      } catch {
        if (onExit) onExit();
        return;
      }
    }
    const role = (user.role || '').toUpperCase();
    if (role !== 'PLAYER' && role !== 'ADMIN') {
      try {
        router.replace('/login');
        return;
      } catch {
        if (onExit) onExit();
        return;
      }
    }
    loadPlayerData();
  }, [onExit]);

  // Periodic Live Match Polling (auto-updates score every 3 seconds for active matches)
  useEffect(() => {
    const hasLiveMatch = matches.some((m: any) => m.status === 'LIVE' || m.status === 'INNINGS_BREAK');
    if (!hasLiveMatch && !selectedScorecardMatchId) return;

    const timer = setInterval(() => {
      PlayerApi.getMatches()
        .then((res: any) => {
          if (res?.matches) setMatches(res.matches);
        })
        .catch(() => {});

      if (selectedScorecardMatchId) {
        PlayerApi.getScorecard(selectedScorecardMatchId)
          .then((res: any) => {
            const raw = res?.scorecard || res?.data || res;
            if (raw) {
              const norm = {
                ...raw,
                tournamentName: raw.tournament || raw.tournamentName || raw.match?.tournament || '',
                teamA: { name: raw.teamA?.name || raw.teamA || raw.match?.teamA || 'Team A' },
                teamB: { name: raw.teamB?.name || raw.teamB || raw.match?.teamB || 'Team B' },
                venue: raw.venue || raw.match?.venue || '',
                result: raw.result || raw.match?.result,
                innings: (raw.innings || []).map((inn: any) => ({
                  ...inn,
                  teamName: inn.teamName || inn.battingTeam || (inn.inningsNumber === 1 ? '1st Innings' : '2nd Innings'),
                  totalRuns: inn.totalRuns ?? inn.runs ?? 0,
                  totalWickets: inn.totalWickets ?? inn.wickets ?? 0,
                  overs: inn.overs ?? '0.0',
                  batting: (inn.batters || inn.batting || []).map((b: any) => ({
                    batterName: b.batterName || b.name || 'Batter',
                    runs: b.runs ?? 0,
                    balls: b.balls ?? 0,
                    fours: b.fours ?? 0,
                    sixes: b.sixes ?? 0,
                    strikeRate: b.strikeRate ? (typeof b.strikeRate === 'number' ? b.strikeRate.toFixed(1) : b.strikeRate) : ((b.runs / (b.balls || 1)) * 100).toFixed(1),
                    dismissal: b.dismissal || b.dismissalText || (b.isOut ? 'out' : 'not out')
                  }))
                }))
              };
              setScorecardData(norm);
            }
          })
          .catch(() => {});
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [matches, selectedScorecardMatchId]);

  // Resolve full URI for profile photo (handles data URLs, absolute URLs, and relative upload paths)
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

        // Move origin to center of output canvas with pan offset
        ctx.translate(
          OUTPUT_SIZE / 2 + cropPan.x * ratio,
          OUTPUT_SIZE / 2 + cropPan.y * ratio
        );

        // Apply rotation
        ctx.rotate((cropRotation * Math.PI) / 180);

        // Apply zoom and draw centered
        const drawW = img.naturalWidth * baseScale * cropZoom * ratio;
        const drawH = img.naturalHeight * baseScale * cropZoom * ratio;
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

        const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.88);
        setEditPhoto(croppedDataUrl);
        setIsCropModalVisible(false);
        setRawImageToCrop(null);
        setProfileFeedback({
          message: 'Profile photo cropped successfully! Click "Save Changes" to save.',
          type: 'success'
        });
      } else {
        // Native fallback
        setEditPhoto(rawImageToCrop);
        setIsCropModalVisible(false);
        setRawImageToCrop(null);
        setProfileFeedback({
          message: 'Profile photo selected! Click "Save Changes" to save.',
          type: 'success'
        });
      }
    } catch (err: any) {
      console.error('Error cropping image:', err);
      Alert.alert('Crop Error', 'Failed to crop profile photo. Please try again.');
    } finally {
      setIsCropping(false);
    }
  };

  const handleOpenPhotoReupload = () => {
    setReuploadPhotoUri(null);
    setReuploadFileName('');
    setReuploadError(null);
    setReuploadSuccess(null);
    setPhotoReuploadModalOpen(true);
  };

  const handlePickReuploadPhoto = async () => {
    setReuploadError(null);
    setReuploadSuccess(null);
    const MAX_BYTES = 5 * 1024 * 1024;
    if (Platform.OS === 'web') {
      setPhotoReuploadModalOpen(false);
      setShowReuploadCropper(true);
      return;
    }
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      setReuploadError('Permission required to access your photo library.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 5],
      quality: 0.9,
      base64: true
    });
    if (!result.canceled && result.assets?.[0]) {
      const asset = result.assets[0];
      const uriStr = String(asset.uri || '').toLowerCase();
      if (uriStr && !/\.(jpe?g|png)$/i.test(uriStr) && !asset.base64) {
        setReuploadError('Invalid file type. Only JPG, JPEG, and PNG images are allowed.');
        return;
      }
      const b64 = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
      if (asset.fileSize && asset.fileSize > MAX_BYTES) {
        setReuploadError('File size exceeds 5 MB. Please choose a smaller image.');
        return;
      }
      setReuploadPhotoUri(b64);
      setReuploadFileName(asset.fileName || 'passport_photo.jpg');
    }
  };

  const handleSubmitReuploadPhoto = async () => {
    if (isUploadingPhoto) return;
    if (!reuploadPhotoUri) {
      setReuploadError('Please select a JPG, JPEG, or PNG photo to submit.');
      return;
    }
    setReuploadError(null);
    setReuploadSuccess(null);
    setIsUploadingPhoto(true);
    try {
      const res = await PlayerApi.updateProfile({
        photo: reuploadPhotoUri,
        image_path: reuploadPhotoUri
      });
      if (res && res.profile) {
        setProfile(res.profile);
        setEditPhoto(res.profile.photo || res.profile.image_path || null);
      }
      setReuploadSuccess('Your replacement photo has been submitted for Admin verification (PENDING REVIEW).');
      setTimeout(() => {
        setPhotoReuploadModalOpen(false);
        setReuploadPhotoUri(null);
        setReuploadSuccess(null);
      }, 1500);
    } catch (err: any) {
      setReuploadError(err?.message || 'Failed to upload replacement photo. Please try again.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const isAdminCancelledForEdit = [
    profile?.photo_verification_status,
    profile?.photo_status,
    profile?.approval_status,
    profile?.status
  ].some((s) => String(s || '').toUpperCase() === 'REJECTED');

  const handleOpenEditProfile = () => {
    if (!isAdminCancelledForEdit) return;
    const cu = getCurrentUser();
    const pd = profile?.player_details || cu?.player_details || {};
    const fallbackPhoto = profile?.photo || profile?.image_path || cu?.photo || cu?.image_path || null;
    setEditName(profile?.name || cu?.name || playerName || '');
    setEditAadhaar(profile?.aadhaar || pd?.aadhaar || pd?.aadhaar_number || cu?.aadhaar || '');
    setEditClub(pd?.club_choice || '');
    setEditFatherName(pd?.father_name || '');
    setEditDob(pd?.date_of_birth || '');
    setEditAge(pd?.age ? String(pd.age) : '');
    setEditPlaceOfBirth(pd?.place_of_birth || '');
    setEditAddress(pd?.address || '');
    setEditCategory(pd?.category || 'Senior Men');
    setEditPlayingRole(pd?.role || pd?.playing_role || profile?.role || 'Batsman');
    setEditOccupationType(pd?.occupation_type || (pd?.working_institution ? 'WORKING' : 'STUDYING'));
    setEditWorkingInst(pd?.working_institution || '');
    setEditStudyingInst(pd?.studying_institution || '');
    setEditStudyLevel(pd?.study_level || (pd?.class_section ? 'SCHOOL' : 'COLLEGE'));
    setEditBranchYearSec(pd?.branch_year_sec || '');
    setEditClassSection(pd?.class_section || '');
    setEditBatterHand(pd?.batter_hand || 'RH');
    setEditBatterPos(pd?.batter_position || 'TOP_ORDER');
    setEditBowlerHand(pd?.bowler_hand || '');
    setEditBowlerType(pd?.bowler_type || '');
    setEditIsKeeper(Boolean(pd?.is_wicket_keeper));
    if (profile) {
      const rawBat = String(profile.battingStyle || pd?.batting_style || '').trim();
      const rawBowl = String(profile.bowlingStyle || pd?.bowling_style || '').trim();
      setEditBattingStyle(EDIT_BATTING_STYLES.includes(rawBat) ? rawBat : (rawBat.toLowerCase().includes('left') ? 'Left-Handed Batsman' : 'Right-Handed Batsman'));
      setEditBowlingStyle(EDIT_BOWLING_STYLES.includes(rawBowl) ? rawBowl : 'Right-Arm Medium Pace');
      setEditJerseyNumber(profile.jerseyNumber !== undefined && profile.jerseyNumber !== null ? String(profile.jerseyNumber) : '');
      setEditMobile(profile.mobile || pd?.phone || cu?.mobile || '');
      const rawTaluk = String(profile.taluk || pd?.taluk || '').trim();
      setEditTaluk(EDIT_TALUKS.includes(rawTaluk) ? rawTaluk : 'Virudhunagar');
      setEditPhoto(fallbackPhoto);
    } else if (fallbackPhoto) {
      setEditPhoto(fallbackPhoto);
    }
    setEditFieldErrors({});
    setProfileFeedback(null);
    setIsEditProfileVisible(true);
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
      Alert.alert('Camera Permission Required', 'Please allow camera access to take a profile photo.');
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
      Alert.alert('Permission Required', 'Please allow photo library access to upload a profile photo.');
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

  const handleSaveProfile = async () => {
    setProfileFeedback(null);
    const errs: Record<string, string | undefined> = {};

    const nameCheck = validateName(editName, 'Player Full Name');
    if (!nameCheck.isValid) errs.name = nameCheck.error || 'Please enter a valid player name.';

    const cleanAadhaar = editAadhaar.replace(/\D/g, '');
    if (cleanAadhaar) {
      const aadhaarCheck = validateAadhaar(cleanAadhaar);
      if (!aadhaarCheck.isValid) errs.aadhaar = aadhaarCheck.error || 'Please enter a valid 12-digit Aadhaar number.';
    }

    if (editClub.trim()) {
      const clubCheck = validateClubOrAcademyName(editClub);
      if (!clubCheck.isValid) errs.club = clubCheck.error || 'Please enter a valid club / academy name.';
    }

    if (editFatherName.trim()) {
      const fatherCheck = validateName(editFatherName, "Father's Name");
      if (!fatherCheck.isValid) errs.fatherName = fatherCheck.error || 'Please enter a valid father name.';
    }

    if (editDob.trim()) {
      const dobMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(editDob.trim());
      if (!dobMatch) {
        errs.dob = 'Date of Birth must be in DD/MM/YYYY format.';
      } else {
        const d = Number(dobMatch[1]);
        const m = Number(dobMatch[2]);
        const y = Number(dobMatch[3]);
        const dt = new Date(y, m - 1, d);
        if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d || y < 1940 || y > new Date().getFullYear() - 5) {
          errs.dob = 'Please enter a valid Date of Birth.';
        }
      }
    }

    if (editAge.trim()) {
      const ageNum = Number(editAge.trim());
      if (isNaN(ageNum) || ageNum < 5 || ageNum > 80) {
        errs.age = 'Age must be a valid number between 5 and 80.';
      }
    }

    if (editPlaceOfBirth.trim()) {
      const pobCheck = processTalukInput(editPlaceOfBirth, 'Place of birth');
      if (pobCheck.error) errs.placeOfBirth = pobCheck.error;
    }

    if (editAddress.trim()) {
      const addrCheck = validateAddress(editAddress);
      if (!addrCheck.isValid) errs.address = addrCheck.error || 'Please enter a valid residential address.';
    }

    if (editOccupationType === 'WORKING' && editWorkingInst.trim()) {
      const workCheck = validateWorkingInstitution(editWorkingInst);
      if (!workCheck.isValid) errs.workingInst = workCheck.error || 'Please enter a valid working institution.';
    }

    if (editOccupationType === 'STUDYING') {
      if (editStudyingInst.trim()) {
        const studyCheck = validateStudyingInstitution(editStudyingInst);
        if (!studyCheck.isValid) errs.studyingInst = studyCheck.error || 'Please enter a valid institution name.';
      }
      const studyVal = editStudyLevel === 'COLLEGE' ? editBranchYearSec : editClassSection;
      if (studyVal.trim()) {
        const branchCheck = validateStudyBranchOrClass(studyVal, editStudyLevel);
        if (!branchCheck.isValid) errs.studyBranch = branchCheck.error || 'Please enter valid branch/class details.';
      }
    }

    if (editJerseyNumber.trim()) {
      const jNum = Number(editJerseyNumber.trim());
      if (isNaN(jNum) || jNum < 0 || jNum > 999) {
        errs.jerseyNumber = 'Jersey Number must be between 0 and 999.';
      }
    }

    const cleanMob = editMobile.replace(/\D/g, '');
    if (cleanMob) {
      const phoneCheck = validatePhone(cleanMob, 'Mobile Number');
      if (!phoneCheck.isValid) errs.mobile = phoneCheck.error || 'Please enter a valid 10-digit mobile number.';
    }

    if (Object.keys(errs).length > 0) {
      setEditFieldErrors(errs);
      setProfileFeedback({ message: Object.values(errs).find(Boolean) || 'Please fix the highlighted fields.', type: 'error' });
      return;
    }
    setEditFieldErrors({});

    setIsSavingProfile(true);

    try {
      const jerseyNum = parseInt(editJerseyNumber, 10);
      const updates = {
        name: editName.trim() || undefined,
        aadhaar: editAadhaar.replace(/\D/g, '') || undefined,
        battingStyle: editBattingStyle.trim(),
        bowlingStyle: editBowlingStyle.trim(),
        jerseyNumber: isNaN(jerseyNum) ? undefined : jerseyNum,
        mobile: editMobile.replace(/\D/g, ''),
        taluk: editTaluk.trim(),
        photo: editPhoto,
        image_path: editPhoto,
        player_details: {
          club_choice: editClub.trim(),
          father_name: editFatherName.trim(),
          date_of_birth: editDob.trim(),
          age: editAge.trim(),
          place_of_birth: editPlaceOfBirth.trim(),
          address: editAddress.trim(),
          category: editCategory.trim(),
          role: editPlayingRole.trim(),
          playing_role: editPlayingRole.trim(),
          occupation_type: editOccupationType,
          working_institution: editOccupationType === 'WORKING' ? editWorkingInst.trim() : '',
          studying_institution: editOccupationType === 'STUDYING' ? editStudyingInst.trim() : '',
          study_level: editOccupationType === 'STUDYING' ? editStudyLevel : '',
          branch_year_sec: editOccupationType === 'STUDYING' && editStudyLevel === 'COLLEGE' ? editBranchYearSec.trim() : '',
          class_section: editOccupationType === 'STUDYING' && editStudyLevel === 'SCHOOL' ? editClassSection.trim() : '',
          batter_hand: editBatterHand,
          batter_position: editBatterPos,
          bowler_hand: editBowlerHand,
          bowler_type: editBowlerType,
          is_wicket_keeper: editIsKeeper,
          taluk: editTaluk.trim()
        }
      };

      const res = await PlayerApi.updateProfile(updates);
      if (res && res.profile) {
        setProfile(res.profile);
        setEditPhoto(res.profile.photo || res.profile.image_path || null);
        setProfileFeedback({ message: 'Profile and photo updated successfully!', type: 'success' });
        setTimeout(() => {
          setIsEditProfileVisible(false);
          setProfileFeedback(null);
        }, 1200);
      }
    } catch (err: any) {
      setProfileFeedback({ message: err?.message || 'Failed to update profile.', type: 'error' });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleOpenScorecard = async (matchId: string) => {
    setSelectedScorecardMatchId(matchId);
    setIsLoadingScorecard(true);
    setScorecardData(null);
    setActiveInningsTab(0);

    try {
      const res = await PlayerApi.getScorecard(matchId);
      const raw = res?.scorecard || res?.data || res;
      if (raw) {
        const norm = {
          ...raw,
          tournamentName: raw.tournament || raw.tournamentName || raw.match?.tournament || '',
          teamA: { name: raw.teamA?.name || raw.teamA || raw.match?.teamA || 'Team A' },
          teamB: { name: raw.teamB?.name || raw.teamB || raw.match?.teamB || 'Team B' },
          venue: raw.venue || raw.match?.venue || '',
          result: raw.result || raw.match?.result,
          innings: (raw.innings || []).map((inn: any) => ({
            ...inn,
            teamName: inn.teamName || inn.battingTeam || (inn.inningsNumber === 1 ? '1st Innings' : '2nd Innings'),
            totalRuns: inn.totalRuns ?? inn.runs ?? 0,
            totalWickets: inn.totalWickets ?? inn.wickets ?? 0,
            overs: inn.overs ?? '0.0',
            batting: (inn.batters || inn.batting || []).map((b: any) => ({
              batterName: b.batterName || b.name || 'Batter',
              runs: b.runs ?? 0,
              balls: b.balls ?? 0,
              fours: b.fours ?? 0,
              sixes: b.sixes ?? 0,
              strikeRate: b.strikeRate ? (typeof b.strikeRate === 'number' ? b.strikeRate.toFixed(1) : b.strikeRate) : ((b.runs / (b.balls || 1)) * 100).toFixed(1),
              dismissal: b.dismissal || b.dismissalText || (b.isOut ? 'out' : 'not out')
            }))
          }))
        };
        setScorecardData(norm);
      }
    } catch (err: any) {
      Alert.alert('Scorecard Notice', err?.message || 'Could not retrieve detailed match scorecard.');
    } finally {
      setIsLoadingScorecard(false);
    }
  };

  const handleLogout = async () => {
    try {
      await ScorerApi.logout();
    } catch (_e) {}
    setAuthToken(null);
    setCurrentUser(null);
    setLogoutModalOpen(false);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.href = '/';
      return;
    }
    if (onExit) onExit();
  };

  // ── Derived display values: all from DB, no hardcoded fallbacks ──
  const playerName    = profile?.name || initialParams?.user?.name || initialParams?.playerName || '';
  const playerEmail   = profile?.email || initialParams?.user?.email || '';
  const playerRole    = profile?.role || '';
  const playerTeam    = profile?.teamName || teamInfo?.name || '';
  const approvalStatus = (profile?.status || 'PENDING').toUpperCase();
  const playerId      = profile?.id || '';

  // Stats: real DB values, fallback to 0 (not fake numbers)
  const matchesPlayed = statistics?.batting?.matches  ?? matches.length;
  const runsScored    = statistics?.batting?.runs     ?? 0;
  const wicketsTaken  = statistics?.bowling?.wickets  ?? 0;
  const battingAvg    = statistics?.batting?.average  ?? '0.00';
  const catchesTaken  = statistics?.fielding?.catches ?? 0;
  const strikeRate    = statistics?.batting?.strikeRate ?? '0.00';
  const economy       = statistics?.bowling?.economy   ?? '0.00';
  const highScore     = statistics?.batting?.highScore ?? 0;
  const bestBowling   = statistics?.bowling?.bestFigures ?? '-';
  const fiftiesCount  = statistics?.batting?.fifties   ?? 0;
  const centuriesCount = statistics?.batting?.centuries ?? 0;

  // Performance Points & Patches derived from real MongoDB match & player stats
  const performancePoints = statistics?.performancePoints ?? profile?.performancePoints ?? 0;
  const playerTier = statistics?.tier ?? profile?.tier ?? 'BRONZE';
  const playerTierTitle = statistics?.tierTitle ?? profile?.tierTitle ?? 'District Contender';
  const nextTierPoints = statistics?.nextTierPoints ?? profile?.nextTierPoints ?? 100;
  const patchesList: any[] = (statistics?.patches && statistics.patches.length > 0)
    ? statistics.patches
    : (profile?.patches || []);
  const unlockedPatchesCount = statistics?.unlockedPatchesCount ?? profile?.unlockedPatchesCount ?? patchesList.filter(p => p.unlocked).length;

  const displayedPatches = useMemo(() => {
    if (patchCategoryFilter === 'ALL') return patchesList;
    if (patchCategoryFilter === 'UNLOCKED') return patchesList.filter((p: any) => p.unlocked);
    return patchesList.filter((p: any) => p.category === patchCategoryFilter);
  }, [patchesList, patchCategoryFilter]);

  const filteredMatches = useMemo(() => {
    return matches.filter(m => {
      const statusUpper = (m.status || 'SCHEDULED').toUpperCase();
      let matchesCategory = true;
      if (matchFilter === 'LIVE') matchesCategory = statusUpper === 'LIVE' || statusUpper === 'INNINGS_BREAK';
      else if (matchFilter === 'SCHEDULED') matchesCategory = statusUpper === 'SCHEDULED' || statusUpper === 'UPCOMING';
      else if (matchFilter === 'COMPLETED') matchesCategory = statusUpper === 'COMPLETED' || statusUpper === 'FINISHED';

      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (m.teamA?.name || m.team_a_name || '').toLowerCase().includes(q) ||
        (m.teamB?.name || m.team_b_name || '').toLowerCase().includes(q) ||
        (m.venue || '').toLowerCase().includes(q) ||
        (m.tournament || m.tournament_name || '').toLowerCase().includes(q);

      return matchesCategory && matchesSearch;
    });
  }, [matches, matchFilter, searchQuery]);

  // Incoming (scheduled or live) matches from database strictly for this particular player
  const incomingMatches = useMemo(() => {
    const myIncoming = matches.filter(m => {
      const statusUpper = (m.status || '').toUpperCase();
      return (
        statusUpper === 'SCHEDULED' ||
        statusUpper === 'UPCOMING' ||
        statusUpper === 'LIVE' ||
        statusUpper === 'INNINGS_BREAK'
      );
    });

    return myIncoming.sort((a, b) => {
      const aLive = (a.status || '').toUpperCase() === 'LIVE' || (a.status || '').toUpperCase() === 'INNINGS_BREAK';
      const bLive = (b.status || '').toUpperCase() === 'LIVE' || (b.status || '').toUpperCase() === 'INNINGS_BREAK';
      if (aLive && !bLive) return -1;
      if (!aLive && bLive) return 1;
      return (a.date || '').localeCompare(b.date || '');
    });
  }, [matches]);


  const navItems = useMemo(
    () =>
      getPlayerNavItems({
        squadCount: squad.length,
        matchesCount: matches.length,
        achievementsCount: unlockedPatchesCount,
        notificationsCount: notifications.length
      }),
    [squad.length, matches.length, unlockedPatchesCount, notifications.length]
  );

  return (
    <View style={styles.rootContainer}>
      <StatusBar style="dark" />

      <View style={styles.layoutRoot}>
        <PlayerSidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          playerName={playerName}
          playerRole={playerRole}
          playerPhoto={resolvePhotoUrl(profile?.photo || profile?.image_path) || null}
          jerseyNumber={profile?.jerseyNumber ?? ''}
          squadCount={squad.length}
          matchesCount={matches.length}
          achievementsCount={unlockedPatchesCount}
          notificationsCount={notifications.length}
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

        <View style={styles.mainColumn}>
          <View style={[
            styles.topHeaderBar,
            isMobileS && { paddingHorizontal: width < 340 ? 8 : 10, paddingVertical: 8, gap: 6 }
          ]}>
            <View style={[styles.brandRow, { flexShrink: 1, minWidth: 0 }]}>
              {!isDesktop && (
                <TouchableOpacity
                  style={[styles.mobileHamburgerBtn, isMobileS && { padding: 6, marginRight: 6 }]}
                  onPress={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
                  activeOpacity={0.7}
                  accessibilityLabel="Toggle Menu"
                >
                  <MenuIcon size={isMobileS ? 17 : 20} color={OVERVIEW_COLORS.ink} />
                </TouchableOpacity>
              )}
              <Image
                source={IMG_LOGO}
                style={[styles.brandLogo, isMobileS && { width: width < 340 ? 28 : 32, height: width < 340 ? 28 : 32 }]}
                resizeMode="contain"
              />
              <View style={{ marginLeft: isMobileS ? 6 : 10, flexShrink: 1, minWidth: 0 }}>
                <Text
                  style={[
                    styles.brandTitleMain,
                    isMobileS && { fontSize: width < 340 ? 10.5 : 11.5, letterSpacing: 0.2 }
                  ]}
                  numberOfLines={1}
                >
                  {width < 350 ? 'CRICKET ASSOC.' : 'CRICKET ASSOCIATION'}
                </Text>
                <Text
                  style={[
                    styles.brandTitleSub,
                    isMobileS && { fontSize: 8.5, letterSpacing: 0.2 }
                  ]}
                  numberOfLines={1}
                >
                  {width < 360 ? 'Player Portal' : 'Official Player Portal'}
                </Text>
              </View>
            </View>

            <View style={[styles.headerRightActions, isMobileS && { gap: 6 }]}>
              {isTabletOrMobile ? (
                <>
                  <TouchableOpacity
                    style={styles.headerAvatarBtn}
                    onPress={() => setActiveTab('profile')}
                    activeOpacity={0.8}
                    accessibilityLabel="Player Profile"
                  >
                    {resolvePhotoUrl(profile?.photo || profile?.image_path || profile?.avatar || getCurrentUser()?.photo || getCurrentUser()?.image_path) ? (
                      <Image
                        source={{ uri: resolvePhotoUrl(profile?.photo || profile?.image_path || profile?.avatar || getCurrentUser()?.photo || getCurrentUser()?.image_path)! }}
                        style={[styles.headerAvatarCircle, isMobileS && { width: 32, height: 32, borderRadius: 16 }]}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={[styles.headerAvatarCircle, isMobileS && { width: 32, height: 32, borderRadius: 16 }]}>
                        <Text style={[styles.headerAvatarText, isMobileS && { fontSize: 13.5 }]}>
                          {playerName ? playerName.charAt(0).toUpperCase() : 'P'}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.exitBtnIconOnly, isMobileS && { width: 32, height: 32, borderRadius: 16 }]}
                    onPress={() => setLogoutModalOpen(true)}
                    activeOpacity={0.8}
                    accessibilityLabel="Logout Player Portal"
                  >
                    <LogoutIcon size={isMobileS ? 15 : 18} color={OVERVIEW_COLORS.red} />
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.userBadgePill}
                    onPress={() => setActiveTab('profile')}
                    activeOpacity={0.8}
                    accessibilityLabel="View Profile"
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Ionicons name="person-outline" size={12} color={OVERVIEW_COLORS.ink} />
                    <Text style={styles.userBadgePillText} numberOfLines={1}>{playerName || 'Player'}</Text>
                  </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.exitBtnPill}
                    onPress={() => setLogoutModalOpen(true)}
                    activeOpacity={0.8}
                    accessibilityLabel="Logout Player Portal"
                  >
                    <LogoutIcon size={14} color={OVERVIEW_COLORS.red} style={{ marginRight: 6 }} />
                    <Text style={styles.exitBtnPillText}>Logout</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>

          <ScrollView
            style={[
              styles.rightContentScrollView,
              activeTab === 'overview' && { backgroundColor: OVERVIEW_COLORS.pageBg },
            ]}
            contentContainerStyle={[
              styles.scrollContentContainer,
              activeTab === 'overview' && { padding: isDesktop ? 16 : 12 },
              !isDesktop && { paddingBottom: 84 },
              isMobileS && { paddingHorizontal: 10, paddingVertical: 12 },
            ]}
            showsVerticalScrollIndicator={true}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.contentConstrained}>

            {errorMessage && (
              <View style={styles.errorBannerBox}>
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
                <TouchableOpacity onPress={loadPlayerData}>
                  <Text style={styles.retryBtnText}>Retry Connection</Text>
                </TouchableOpacity>
              </View>
            )}

            {activeTab !== 'overview' && (
              <View style={styles.contentSectionHeader}>
                <View style={styles.contentSectionHeaderLeft}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {navItems.find(i => i.key === activeTab)?.icon('#000000')}
                    <Text style={styles.contentSectionHeaderTitle}>
                      {navItems.find(i => i.key === activeTab)?.label}
                    </Text>
                  </View>
                  <Text style={styles.contentSectionHeaderSub}>
                    Cricket Association of Virudhunagar District — Official Player Portal
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.refreshPillBtn}
                  onPress={loadPlayerData}
                  disabled={isLoading}
                  activeOpacity={0.8}
                >
                  <RefreshIcon size={14} color="#334155" style={{ marginRight: 6 }} />
                  <Text style={styles.refreshPillBtnText}>Refresh Data</Text>
                </TouchableOpacity>
              </View>
            )}

            {isLoading && activeTab !== 'overview' ? (
              <CricketLoader fullScreen={false} />
            ) : null}
          {activeTab === 'overview' && (
            <PlayerOverviewTab
              profile={profile}
              photoUrl={resolvePhotoUrl(profile?.photo || profile?.image_path || profile?.avatar || getCurrentUser()?.photo || getCurrentUser()?.image_path)}
              careerRatings={careerRatings}
              matchRatings={matchRatings}
              matches={matches}
              statistics={statistics}
              districtBenchmarks={districtBenchmarks}
              loading={overviewLoading}
              errors={overviewErrors}
              onRetryCareer={retryCareerCard}
              onRetryMatches={retryMatchesCard}
              onRetryStats={retryStatsCard}
              onRetryDistrict={retryDistrictCard}
              onUploadPhoto={handleOpenPhotoReupload}
              onOpenHowRatingsWork={() => setShowHowRatingsWork(true)}
              onSelectTab={(tab) => setActiveTab(tab)}
            />
          )}
          {!isLoading && activeTab === 'profile' && (
            <View>
              <View style={styles.whiteItemCard}>
                <View style={styles.itemCardHeaderRow}>
                  <View style={{ flex: 1, minWidth: 180, flexShrink: 1, maxWidth: '100%' }}>
                    <Text style={styles.cardHeaderTitle}>Official Player Dossier</Text>
                    <Text style={styles.cardHeaderSubtitle}>Registered credentials certified under Cricket Association of Virudhunagar District</Text>
                  </View>
                  {isAdminCancelledForEdit ? (
                    <TouchableOpacity
                      style={styles.btnActionEdit}
                      onPress={handleOpenEditProfile}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <EditIcon size={12} color="#b45309" />
                        <Text style={styles.btnActionEditText}>Edit Profile</Text>
                      </View>
                    </TouchableOpacity>
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#f1f5f9', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, borderWidth: 1, borderColor: '#cbd5e1' }}>
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#475569' }}>
                        🔒 Profile Fixed
                      </Text>
                    </View>
                  )}
                </View>

                {/* Profile Photo & Player Identity Showcase */}
                <View style={styles.profileAvatarCardRow}>
                  <View style={styles.profileAvatarLargeFrame}>
                    {resolvePhotoUrl(profile?.photo || profile?.image_path || getCurrentUser()?.photo || getCurrentUser()?.image_path) ? (
                      <Image
                        source={{ uri: resolvePhotoUrl(profile?.photo || profile?.image_path || getCurrentUser()?.photo || getCurrentUser()?.image_path)! }}
                        style={styles.profileAvatarLargeImg}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.profileAvatarLargePlaceholder}>
                        <Text style={styles.profileAvatarLargeText}>
                          {playerName ? playerName.charAt(0).toUpperCase() : 'P'}
                        </Text>
                      </View>
                    )}
                    <TouchableOpacity
                      style={styles.avatarEditPillBadge}
                      onPress={handleOpenEditProfile}
                      activeOpacity={0.85}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="camera-outline" size={12} color="#ffffff" />
                        <Text style={styles.avatarEditPillText}>Change</Text>
                      </View>
                    </TouchableOpacity>
                  </View>
                  {(() => {
                    const pStatus = String(profile?.photo_verification_status || profile?.player_details?.photo_verification_status || '').toUpperCase();
                    const pReason = profile?.photo_verification_reason || profile?.player_details?.photo_verification_reason || '';
                    if (!pStatus || pStatus === 'NONE') return null;
                    const isRejected = pStatus === 'REJECTED';
                    const isVerified = pStatus === 'VERIFIED';
                    return (
                      <View style={{
                        marginTop: 8,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        borderRadius: 10,
                        borderWidth: 1.5,
                        borderColor: isRejected ? '#ef4444' : (isVerified ? '#16a34a' : '#f97316'),
                        backgroundColor: isRejected ? '#fef2f2' : (isVerified ? '#f0fdf4' : '#fff7ed'),
                        gap: 6,
                        maxWidth: 340
                      }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {isRejected && (
                            <View style={{ backgroundColor: '#dc2626', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                              <Text style={{ color: '#fff', fontSize: 9.5, fontWeight: '800' }}>ACTION REQUIRED</Text>
                            </View>
                          )}
                          <View style={{
                            backgroundColor: isRejected ? '#fee2e2' : (isVerified ? '#dcfce7' : '#ffedd5'),
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                            borderRadius: 999
                          }}>
                            <Text style={{
                              fontSize: 10.5,
                              fontWeight: '800',
                              color: isRejected ? '#b91c1c' : (isVerified ? '#15803d' : '#c2410c')
                            }}>
                              {isVerified ? 'APPROVED' : (isRejected ? 'REJECTED' : 'PENDING REVIEW')}
                            </Text>
                          </View>
                        </View>
                        {pReason ? (
                          <Text style={{ fontSize: 11.5, color: '#334155', lineHeight: 16 }}>
                            {isRejected ? `Rejection Reason: ${pReason}` : pReason}
                          </Text>
                        ) : null}
                        {isRejected && (
                          <TouchableOpacity
                            onPress={handleOpenPhotoReupload}
                            activeOpacity={0.85}
                            style={{ alignSelf: 'flex-start', backgroundColor: '#dc2626', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, marginTop: 2 }}
                          >
                            <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#ffffff' }}>
                              📸 Upload New Photo
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    );
                  })()}

                  <View style={{ flex: 1, minWidth: 0, justifyContent: 'center' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Text style={styles.profileAvatarName}>{profile?.name || playerName}</Text>
                      <View style={styles.jerseyPillBadge}>
                        <Text style={styles.jerseyPillText}>#{profile?.jerseyNumber ?? '-'}</Text>
                      </View>
                    </View>
                    <Text style={styles.profileAvatarSub}>{playerRole || 'Player'}{playerTeam ? ` • ${playerTeam}` : ''}</Text>
                    <Text style={styles.profileAvatarFedId}>
                      Association ID: {profile?.associationPlayerId || playerId}
                    </Text>
                  </View>
                </View>

                <View style={styles.profileDetailsGrid}>
                  <View style={styles.profileRowItem}>
                    <Text style={styles.profileKey}>Full Name</Text>
                    <Text style={styles.profileVal}>{profile?.name || playerName}</Text>
                  </View>
                  <View style={styles.profileRowItem}>
                    <Text style={styles.profileKey}>Registered Email</Text>
                    <Text style={styles.profileVal}>{playerEmail}</Text>
                  </View>
                  <View style={styles.profileRowItem}>
                    <Text style={styles.profileKey}>Contact Mobile</Text>
                    <Text style={styles.profileVal}>{profile?.mobile || '-'}</Text>
                  </View>
                  <View style={styles.profileRowItem}>
                    <Text style={styles.profileKey}>Association Player ID</Text>
                    <Text style={[styles.profileVal, { color: '#92400e', fontWeight: '800' }]}>
                      {profile?.associationPlayerId || playerId}
                    </Text>
                  </View>
                  <View style={styles.profileRowItem}>
                    <Text style={styles.profileKey}>Registration Status</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <CheckIcon size={12} color="#16a34a" />
                      <Text style={[styles.profileVal, { color: '#16a34a', fontWeight: '800' }]}>{approvalStatus}</Text>
                    </View>
                  </View>
                  <View style={styles.profileRowItem}>
                    <Text style={styles.profileKey}>Club / Team</Text>
                    <Text style={[styles.profileVal, { color: '#b45309', fontWeight: '800' }]}>{playerTeam || 'Not Assigned'}</Text>
                  </View>
                  <View style={styles.profileRowItem}>
                    <Text style={styles.profileKey}>Jersey Number</Text>
                    <Text style={styles.profileVal}>#{profile?.jerseyNumber ?? '-'}</Text>
                  </View>
                  <View style={styles.profileRowItem}>
                    <Text style={styles.profileKey}>Batting Style</Text>
                    <Text style={styles.profileVal}>{profile?.battingStyle || '-'}</Text>
                  </View>
                  <View style={styles.profileRowItem}>
                    <Text style={styles.profileKey}>Bowling Style</Text>
                    <Text style={styles.profileVal}>{profile?.bowlingStyle || '-'}</Text>
                  </View>
                  <View style={styles.profileRowItem}>
                    <Text style={styles.profileKey}>Taluk / Jurisdiction</Text>
                    <Text style={styles.profileVal}>{profile?.taluk || '-'}</Text>
                  </View>
                </View>
              </View>

              {/* ── Official Achievement Patches & Performance Points Summary Card ── */}
              <View style={[styles.whiteItemCard, { marginTop: 14, borderLeftColor: '#d4af37', borderLeftWidth: 4 }]}>
                <View style={styles.patchesCardHeader}>
                  <View style={{ flexShrink: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <AwardIcon size={16} color="#1e293b" />
                        <Text style={styles.cardHeaderTitle}>Official Achievement Patches</Text>
                      </View>
                      <View style={styles.tierBadgeGold}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                          <Ionicons name="star" size={10} color="#b45309" />
                          <Text style={styles.tierBadgeGoldText}>{performancePoints} PTS • {playerTierTitle}</Text>
                        </View>
                      </View>
                    </View>
                    <Text style={[styles.cardHeaderSubtitle, { marginTop: 4 }]}>
                      {unlockedPatchesCount} of {patchesList.length} Milestone Patches Unlocked under Association Standards
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.btnActionView}
                    onPress={() => setActiveTab('achievements')}
                    activeOpacity={0.8}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Ionicons name="trophy-outline" size={13} color="#b45309" />
                      <Text style={styles.btnActionViewText}>View All Patches →</Text>
                    </View>
                  </TouchableOpacity>
                </View>

                {/* Performance Points Rating & Tier Progress Banner */}
                <View style={styles.pointsBanner}>
                  <View style={styles.pointsBannerTopRow}>
                    <View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <Ionicons name="star" size={16} color="#d4af37" />
                        <Text style={styles.pointsBigText}>{performancePoints} PTS</Text>
                      </View>
                      <Text style={styles.pointsSubText}>Association Performance Rating</Text>
                    </View>
                    <View style={styles.tierBadgeGold}>
                      <Text style={styles.tierBadgeGoldText}>
                          {playerTier === 'DIAMOND' ? <Ionicons name="diamond" size={11} color="#b45309" /> : playerTier === 'GOLD' ? <Ionicons name="medal" size={11} color="#b45309" /> : playerTier === 'SILVER' ? <Ionicons name="ribbon" size={11} color="#94a3b8" /> : <Ionicons name="ribbon-outline" size={11} color="#b08050" />}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.progressBarBg}>
                    <View
                      style={[
                        styles.progressBarFill,
                        { width: `${Math.min(100, Math.round((performancePoints / nextTierPoints) * 100))}%` }
                      ]}
                    />
                  </View>
                  <View style={styles.pointsProgressSubRow}>
                    <Text style={styles.pointsProgressSubText}>
                      Tier Target: {performancePoints} / {nextTierPoints} PTS
                    </Text>
                    <Text style={[styles.pointsProgressSubText, { color: '#fbbf24', fontWeight: '800' }]}>
                      {Math.min(100, Math.round((performancePoints / nextTierPoints) * 100))}% to Next Tier
                    </Text>
                  </View>
                </View>
              </View>

              <View style={[styles.whiteItemCard, { marginTop: 14 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Ionicons name="lock-closed-outline" size={16} color="#1e293b" /><Text style={styles.cardHeaderTitle}>Authentication &amp; Role Clearance</Text></View>
                <Text style={styles.securityExplanation}>
                  Your account is protected under Cricket Association of Virudhunagar District Player Role clearance.
                  As an authenticated Player, you can view your squad roster, fixtures, live scorecards, and performance statistics.
                  Role clearances, team ownership, and match scoring rights are governed exclusively by district administrators and BCCI-certified scorers.
                </Text>
              </View>
            </View>
          )}

          {!isLoading && activeTab === 'team' && (
            <View>
              <View style={styles.whiteItemCard}>
                <View style={styles.itemCardHeaderRow}>
                  <View style={{ flex: 1, minWidth: 180, flexShrink: 1, maxWidth: '100%' }}>
                    <Text style={styles.cardHeaderTitle}>{teamInfo?.name || playerTeam || 'No Squad Assigned'}</Text>
                    <Text style={styles.cardHeaderSubtitle}>
                      {teamInfo?.coachName ? `Coach: ${teamInfo.coachName}${teamInfo?.coachEmail ? ` (${teamInfo.coachEmail})` : ''}` : (teamInfo?.name ? 'Official Registered Team' : 'No squad assigned yet')}
                    </Text>
                  </View>
                  <View style={styles.badgeConfirmed}>
                    <Text style={styles.badgeConfirmedText}>Affiliated Club</Text>
                  </View>
                </View>

                <View style={styles.teamStatsRow}>
                  <View style={styles.teamStatBox}>
                    <Text style={styles.teamStatNum}>{squad.length}</Text>
                    <Text style={styles.teamStatLbl}>Squad Players</Text>
                  </View>
                  <View style={styles.teamStatBox}>
                    <Text style={styles.teamStatNum}>{teamInfo?.stats?.matches ?? 0}</Text>
                    <Text style={styles.teamStatLbl}>Matches</Text>
                  </View>
                  <View style={styles.teamStatBox}>
                    <Text style={styles.teamStatNum}>{teamInfo?.stats?.won ?? 0}</Text>
                    <Text style={styles.teamStatLbl}>Won</Text>
                  </View>
                  <View style={styles.teamStatBox}>
                    <Text style={[styles.teamStatNum, { color: '#d97706' }]}>{teamInfo?.stats?.points ?? 0}</Text>
                    <Text style={styles.teamStatLbl}>Points</Text>
                  </View>
                </View>
              </View>

              <View style={[styles.whiteItemCard, { marginTop: 14 }]}>
                <Text style={styles.cardHeaderTitle}>{squad.length > 0 ? `${squad.length}-Member Squad Roster` : 'Squad Roster'}</Text>
                <Text style={styles.cardHeaderSubtitle}>{teamInfo?.name ? `Official roster for ${teamInfo.name}` : 'Squad roster from database'}</Text>

                <View style={{ marginTop: 12 }}>
                  {squad.length === 0 ? (
                    <View style={[styles.emptyCardBox, { paddingVertical: 28 }]}>
                      <UsersIcon size={32} color="#94a3b8" />
                      <Text style={[styles.emptyCardTitle, { marginTop: 8 }]}>No Squad Members Found</Text>
                      <Text style={styles.emptyCardSub}>No team squad members have been registered in the database for your club yet.</Text>
                    </View>
                  ) : (
                    squad.map((pl, idx) => {
                    const isCurrentPlayer =
                      pl.email?.toLowerCase() === playerEmail.toLowerCase() ||
                      pl.name?.toLowerCase() === playerName.toLowerCase();

                    const rawPhoto = isCurrentPlayer
                      ? (profile?.photo || profile?.image_path || pl.photo || pl.image_path)
                      : (pl.photo || pl.image_path);
                    const photoUri = resolvePhotoUrl(rawPhoto);

                    return (
                      <TouchableOpacity
                        key={pl.id || idx}
                        style={[styles.squadRowItem, isCurrentPlayer && styles.squadRowActive]}
                        onPress={() => setSelectedSquadPlayer({ ...pl, resolvedPhoto: photoUri })}
                        activeOpacity={0.75}
                      >
                        {/* Player Avatar Circle (Displays Profile Photo if uploaded) */}
                        <View style={styles.squadAvatarContainer}>
                          {photoUri ? (
                            <Image
                              source={{ uri: photoUri }}
                              style={styles.squadPhotoImg}
                              resizeMode="cover"
                            />
                          ) : (
                            <View style={styles.squadAvatarFallback}>
                              <Text style={styles.squadAvatarInitial}>
                                {pl.name ? pl.name.charAt(0).toUpperCase() : 'P'}
                              </Text>
                            </View>
                          )}
                          <View style={styles.squadJerseyMiniBadge}>
                            <Text style={styles.squadJerseyMiniText}>
                              #{pl.jerseyNumber ?? (idx + 1)}
                            </Text>
                          </View>
                        </View>

                        <View style={{ flex: 1, marginLeft: 14 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                            <Text style={[styles.squadMemberName, isCurrentPlayer && { color: '#b45309' }]}>
                              {pl.name}
                            </Text>
                            {(pl.playerId || pl.id) ? (
                              <View style={{ backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 5 }}>
                                <Text style={{ fontSize: 10, fontWeight: '700', color: '#1d4ed8' }}>{pl.playerId || pl.id}</Text>
                              </View>
                            ) : null}
                            {isCurrentPlayer && (
                              <View style={styles.youPillBadge}>
                                <Text style={styles.youPillBadgeText}>YOU</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.squadMemberRole}>
                            {pl.role || 'Player'}{pl.battingStyle ? ` • ${pl.battingStyle}` : ''}
                          </Text>
                        </View>
                        <View style={styles.verifiedCheckPill}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <CheckIcon size={11} color="#16a34a" />
                          <Text style={styles.verifiedCheckText}>Approved</Text>
                        </View>
                        </View>
                      </TouchableOpacity>
                    );
                  }))}
                </View>
              </View>
            </View>
          )}

          {!isLoading && activeTab === 'matches' && (
            <View>
              <View style={styles.toolbarCard}>
                <View style={styles.searchBox}>
                  <Text style={styles.searchIcon}>🔍</Text>
                  <TextInput
                    style={styles.searchInput}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Search opponent team, venue or tournament..."
                    placeholderTextColor="#94a3b8"
                  />
                </View>

                <View style={styles.filterPillsGroup}>
                  {(['ALL', 'SCHEDULED', 'LIVE', 'COMPLETED'] as const).map(tab => (
                    <TouchableOpacity
                      key={tab}
                      style={[styles.filterPill, matchFilter === tab && styles.filterPillActive]}
                      onPress={() => setMatchFilter(tab)}
                    >
                      <Text style={[styles.filterPillText, matchFilter === tab && styles.filterPillTextActive]}>
                        {tab}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {filteredMatches.length === 0 ? (
                <View style={styles.emptyCardBox}>
                  <View style={{ marginBottom: 8 }}><CricketBatIcon size={32} color="#94a3b8" /></View>
                  <Text style={styles.emptyCardTitle}>No Matches Found</Text>
                  <Text style={styles.emptyCardSub}>No tournament fixtures found matching current criteria.</Text>
                </View>
              ) : (
                filteredMatches.map(m => {
                  const statusUpper = (m.status || 'SCHEDULED').toUpperCase();
                  const isLive = statusUpper === 'LIVE' || statusUpper === 'INNINGS_BREAK';
                  const isCompleted = statusUpper === 'COMPLETED';

                  return (
                    <View
                      key={m.id}
                      style={[
                        styles.whiteItemCard,
                        { marginBottom: 12 },
                        isLive && { borderLeftColor: '#ef4444' },
                        isCompleted && { borderLeftColor: '#10b981' }
                      ]}
                    >
                      <View style={styles.itemCardHeaderRow}>
                        <View style={{ flex: 1, minWidth: 160, flexShrink: 1, maxWidth: '100%' }}>
                          <Text style={styles.matchCardTournament}>{m.tournament || 'Tournament Fixture'}</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}><Ionicons name="location-outline" size={11} color="#94a3b8" /><Text style={styles.matchCardLocation}>{m.venue || 'Venue TBA'}</Text><Ionicons name="calendar-outline" size={11} color="#94a3b8" /><Text style={styles.matchCardLocation}>{m.date || 'TBA'}{m.time ? ` • ${m.time}` : ''}</Text></View>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {m.isPlayerSelectedInPlayingXI && (
                            <View style={[styles.badgeBase, { backgroundColor: '#dcfce7', borderColor: '#86efac', borderWidth: 1 }]}>
                              <Text style={[styles.badgeBaseText, { color: '#166534', fontWeight: '800' }]}>⭐ Playing XI</Text>
                            </View>
                          )}
                          {m.isPlayerSelectedAsSubstitute && (
                            <View style={[styles.badgeBase, { backgroundColor: '#dbeafe', borderColor: '#93c5fd', borderWidth: 1 }]}>
                              <Text style={[styles.badgeBaseText, { color: '#1d4ed8', fontWeight: '800' }]}>🔄 Substitute</Text>
                            </View>
                          )}
                          {!isLive && !isCompleted && (
                            (m.schedule_confirmation_status === 'CONFIRMED' || m.is_schedule_confirmed) ? (
                              <View style={[styles.badgeBase, { backgroundColor: '#dcfce7', borderColor: '#86efac', borderWidth: 1 }]}>
                                <Text style={[styles.badgeBaseText, { color: '#166534', fontWeight: '700' }]}>✓ Confirmed</Text>
                              </View>
                            ) : (
                              <View style={[styles.badgeBase, { backgroundColor: '#fef3c7', borderColor: '#fde68a', borderWidth: 1 }]}>
                                <Text style={[styles.badgeBaseText, { color: '#b45309', fontWeight: '700' }]}>⏳ Allocation Pending</Text>
                              </View>
                            )
                          )}
                          <View style={[styles.badgeBase, isLive ? styles.badgeLive : isCompleted ? styles.badgeCompleted : styles.badgeScheduled]}>
                            <Text style={[styles.badgeBaseText, isLive ? styles.badgeLiveText : isCompleted ? styles.badgeCompletedText : styles.badgeScheduledText]}>
                              {statusUpper}
                            </Text>
                          </View>
                        </View>
                      </View>

                      {(() => {
                        const isTeamAUser = Boolean(
                          (m.teamA?.id && profile?.teamId && m.teamA?.id === profile?.teamId) ||
                          (playerTeam && (m.teamA?.name || '').toLowerCase().includes(playerTeam.toLowerCase()))
                        );
                        const isTeamBUser = Boolean(
                          (m.teamB?.id && profile?.teamId && m.teamB?.id === profile?.teamId) ||
                          (playerTeam && (m.teamB?.name || '').toLowerCase().includes(playerTeam.toLowerCase()))
                        );

                        return (
                          <View style={styles.matchTeamsRow}>
                            <View style={styles.matchTeamSide}>
                              {isTeamAUser && (
                                <View style={[styles.youPillBadge, { marginBottom: 4, alignSelf: 'center' }]}>
                                  <Text style={styles.youPillBadgeText}>YOUR SQUAD</Text>
                                </View>
                              )}
                              <Text
                                style={[
                                  styles.matchTeamTitle,
                                  isTeamAUser && { color: '#b45309' },
                                  isMobileS && { fontSize: 13 }
                                ]}
                                numberOfLines={2}
                              >
                                {m.teamA?.name || m.team_a_name || 'TBA'}
                              </Text>
                              <Text style={styles.matchScoreText}>{m.scoreA || 'Yet to bat'}</Text>
                            </View>
                            <View style={styles.vsCircle}>
                              <Text style={styles.vsCircleText}>VS</Text>
                            </View>
                            <View style={styles.matchTeamSide}>
                              {isTeamBUser && (
                                <View style={[styles.youPillBadge, { marginBottom: 4, alignSelf: 'center' }]}>
                                  <Text style={styles.youPillBadgeText}>YOUR SQUAD</Text>
                                </View>
                              )}
                              <Text
                                style={[
                                  styles.matchTeamTitle,
                                  isTeamBUser && { color: '#b45309' },
                                  isMobileS && { fontSize: 13 }
                                ]}
                                numberOfLines={2}
                              >
                                {m.teamB?.name || m.team_b_name || 'TBA'}
                              </Text>
                              <Text style={styles.matchScoreText}>{m.scoreB || 'Yet to bat'}</Text>
                            </View>
                          </View>
                        );
                      })()}

                      {m.result && (
                        <View style={styles.resultBannerBox}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Ionicons name="trophy-outline" size={13} color="#b45309" /><Text style={styles.resultBannerText}>{m.result}</Text></View>
                        </View>
                      )}

                      {/* Map & Action Row */}
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                        {m.venue ? (
                          <TouchableOpacity
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6 }}
                            onPress={() => {
                              const url = (m as any).venue_maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((m.venue || '') + ' Virudhunagar Tamil Nadu')}`;
                              if (Platform.OS === 'web' && typeof window !== 'undefined') {
                                window.open(url, '_blank');
                              } else {
                                Linking.openURL(url).catch(() => {});
                              }
                            }}
                            activeOpacity={0.8}
                          >
                            <Ionicons name="map-outline" size={13} color="#2563eb" />
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#2563eb' }}>View on Maps ↗</Text>
                          </TouchableOpacity>
                        ) : null}
                        <TouchableOpacity
                          style={styles.btnActionView}
                          onPress={() => handleOpenScorecard(m.id)}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.btnActionViewText}>View Certified Scorecard (Read-Only) →</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          )}

          {!isLoading && activeTab === 'statistics' && (
            <View>
              <View style={styles.whiteItemCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><CricketBatIcon size={16} color="#1e293b" /><Text style={styles.cardHeaderTitle}>Batting Record</Text></View>
                <Text style={styles.cardHeaderSubtitle}>Derived from official scorer match logs</Text>

                <View style={styles.statsGridRow}>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{matchesPlayed}</Text>
                    <Text style={styles.statMetricLabel}>Matches</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{statistics?.batting?.innings ?? 0}</Text>
                    <Text style={styles.statMetricLabel}>Innings</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={[styles.statMetricValue, { color: '#b45309' }]}>{runsScored}</Text>
                    <Text style={styles.statMetricLabel}>Runs</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{statistics?.batting?.highestScore ?? highScore}</Text>
                    <Text style={styles.statMetricLabel}>High Score</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{battingAvg}</Text>
                    <Text style={styles.statMetricLabel}>Average</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{strikeRate}</Text>
                    <Text style={styles.statMetricLabel}>Strike Rate</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{statistics?.batting?.fours ?? 0}</Text>
                    <Text style={styles.statMetricLabel}>4s</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{statistics?.batting?.sixes ?? 0}</Text>
                    <Text style={styles.statMetricLabel}>6s</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{fiftiesCount}</Text>
                    <Text style={styles.statMetricLabel}>50s</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{centuriesCount}</Text>
                    <Text style={styles.statMetricLabel}>100s</Text>
                  </View>
                </View>
              </View>

              <View style={[styles.whiteItemCard, { marginTop: 14 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Ionicons name="radio-button-on-outline" size={16} color="#1e293b" /><Text style={styles.cardHeaderTitle}>Bowling Record</Text></View>
                <Text style={styles.cardHeaderSubtitle}>Live over-by-over analysis</Text>

                <View style={styles.statsGridRow}>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{matchesPlayed}</Text>
                    <Text style={styles.statMetricLabel}>Matches</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{statistics?.bowling?.overs ?? 0}</Text>
                    <Text style={styles.statMetricLabel}>Overs</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{statistics?.bowling?.runsConceded ?? 0}</Text>
                    <Text style={styles.statMetricLabel}>Runs</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={[styles.statMetricValue, { color: '#0284c7' }]}>{wicketsTaken}</Text>
                    <Text style={styles.statMetricLabel}>Wickets</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{economy}</Text>
                    <Text style={styles.statMetricLabel}>Economy</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{bestBowling}</Text>
                    <Text style={styles.statMetricLabel}>Best Figures</Text>
                  </View>
                </View>
              </View>

              <View style={[styles.whiteItemCard, { marginTop: 14 }]}>
                <Text style={styles.cardHeaderTitle}>🧤 Fielding Record</Text>
                <Text style={styles.cardHeaderSubtitle}>Catches, dismissals, and ground fielding</Text>

                <View style={styles.statsGridRow}>
                  <View style={styles.statMetricCard}>
                    <Text style={[styles.statMetricValue, { color: '#16a34a' }]}>{catchesTaken}</Text>
                    <Text style={styles.statMetricLabel}>Catches</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{statistics?.fielding?.runOuts ?? 0}</Text>
                    <Text style={styles.statMetricLabel}>Run-Outs</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{statistics?.fielding?.stumpings ?? 0}</Text>
                    <Text style={styles.statMetricLabel}>Stumpings</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={styles.statMetricValue}>{statistics?.fielding?.directHits ?? 0}</Text>
                    <Text style={styles.statMetricLabel}>Direct Hits</Text>
                  </View>
                </View>
              </View>
            </View>
          )}

          {!isLoading && activeTab === 'achievements' && (
            <View>
              {/* Top Banner: Rating & Tier Progress */}
              <View style={[styles.whiteItemCard, { borderLeftColor: '#d4af37', borderLeftWidth: 4, marginBottom: 14 }]}>
                <View style={styles.patchesCardHeader}>
                  <View style={{ flexShrink: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Ionicons name="trophy-outline" size={16} color="#1e293b" /><Text style={styles.cardHeaderTitle}>Official Player Achievements &amp; Patches</Text></View>
                      <View style={styles.tierBadgeGold}>
                        <Text style={styles.tierBadgeGoldText}>
                          {playerTier === 'DIAMOND' ? <Ionicons name="diamond" size={11} color="#b45309" /> : playerTier === 'GOLD' ? <Ionicons name="medal" size={11} color="#b45309" /> : playerTier === 'SILVER' ? <Ionicons name="ribbon" size={11} color="#94a3b8" /> : <Ionicons name="ribbon-outline" size={11} color="#b08050" />}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.cardHeaderSubtitle, { marginTop: 4 }]}>
                      Certified match milestones, performance points, and earned award patches under Cricket Association of Virudhunagar District Standards
                    </Text>
                  </View>
                  <View style={styles.badgeConfirmed}>
                    <Text style={styles.badgeConfirmedText}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><CheckIcon size={11} color="#16a34a" /><Text style={styles.badgeConfirmedText}>{unlockedPatchesCount} of {patchesList.length} Unlocked</Text></View>
                    </Text>
                  </View>
                </View>

                {/* Rating Points Banner */}
                <View style={styles.pointsBanner}>
                  <View style={styles.pointsBannerTopRow}>
                    <View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <Ionicons name="star" size={16} color="#d4af37" />
                        <Text style={styles.pointsBigText}>{performancePoints} PTS</Text>
                      </View>
                      <Text style={styles.pointsSubText}>Association Performance Rating Points</Text>
                    </View>
                    <View style={styles.tierBadgeGold}>
                      <Text style={styles.tierBadgeGoldText}>
                          {playerTier === 'DIAMOND' ? <Ionicons name="diamond" size={11} color="#b45309" /> : playerTier === 'GOLD' ? <Ionicons name="medal" size={11} color="#b45309" /> : playerTier === 'SILVER' ? <Ionicons name="ribbon" size={11} color="#94a3b8" /> : <Ionicons name="ribbon-outline" size={11} color="#b08050" />}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.progressBarBg}>
                    <View
                      style={[
                        styles.progressBarFill,
                        { width: `${Math.min(100, Math.round((performancePoints / nextTierPoints) * 100))}%` }
                      ]}
                    />
                  </View>
                  <View style={styles.pointsProgressSubRow}>
                    <Text style={styles.pointsProgressSubText}>
                      Next Tier Target: {performancePoints} / {nextTierPoints} PTS
                    </Text>
                    <Text style={[styles.pointsProgressSubText, { color: '#fbbf24', fontWeight: '800' }]}>
                      {Math.min(100, Math.round((performancePoints / nextTierPoints) * 100))}%
                    </Text>
                  </View>
                </View>

                {/* Metric Summary Counters */}
                <View style={styles.statsGridRow}>
                  <View style={styles.statMetricCard}>
                    <Text style={[styles.statMetricValue, { color: '#16a34a' }]}>{unlockedPatchesCount}</Text>
                    <Text style={styles.statMetricLabel}>Patches Earned</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={[styles.statMetricValue, { color: '#64748b' }]}>{patchesList.length - unlockedPatchesCount}</Text>
                    <Text style={styles.statMetricLabel}>In Progress</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={[styles.statMetricValue, { color: '#d97706' }]}>{runsScored}</Text>
                    <Text style={styles.statMetricLabel}>Total Runs</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={[styles.statMetricValue, { color: '#0284c7' }]}>{wicketsTaken}</Text>
                    <Text style={styles.statMetricLabel}>Total Wickets</Text>
                  </View>
                  <View style={styles.statMetricCard}>
                    <Text style={[styles.statMetricValue, { color: '#8b5cf6' }]}>{catchesTaken}</Text>
                    <Text style={styles.statMetricLabel}>Catches</Text>
                  </View>
                </View>
              </View>

              {/* Filter Pills for Patches */}
              <View style={[styles.toolbarCard, { marginBottom: 14 }]}>
                <View style={styles.filterPillsGroup}>
                  {(['ALL', 'UNLOCKED', 'BATTING', 'BOWLING', 'POINTS'] as const).map(f => {
                    const count = f === 'ALL'
                      ? patchesList.length
                      : f === 'UNLOCKED'
                      ? unlockedPatchesCount
                      : patchesList.filter((p: any) => p.category === f).length;

                    return (
                      <TouchableOpacity
                        key={f}
                        style={[styles.filterPill, patchCategoryFilter === f && styles.filterPillActive]}
                        onPress={() => setPatchCategoryFilter(f)}
                      >
                        <Text style={[styles.filterPillText, patchCategoryFilter === f && styles.filterPillTextActive]}>
                          {f} ({count})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Patches Grid */}
              <View style={styles.patchesGrid}>
                {displayedPatches.map((patch: any) => {
                  const isUnlocked = Boolean(patch.unlocked);
                  const pct = Math.min(100, Math.round(((patch.current || 0) / (patch.target || 1)) * 100));

                  return (
                    <View
                      key={patch.id}
                      style={[
                        styles.patchItemCard,
                        { width: isMobileS || width < 680 ? '100%' : '48.5%' },
                        isUnlocked && styles.patchItemUnlocked
                      ]}
                    >
                      <View style={styles.patchHeaderRow}>
                        <View style={[styles.patchIconBox, isUnlocked && styles.patchIconBoxUnlocked]}>
                          {patch.icon ? <Text style={{ fontSize: 20 }}>{patch.icon}</Text> : <AwardIcon size={22} color={isUnlocked ? '#b45309' : '#94a3b8'} />}
                        </View>
                        <View style={[styles.patchBadgePill, isUnlocked ? styles.patchBadgePillUnlocked : styles.patchBadgePillLocked]}>
                          <Text style={isUnlocked ? styles.patchBadgePillUnlockedText : styles.patchBadgePillLockedText}>
                            {isUnlocked ? (<View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><CheckIcon size={10} color="#065f46" /><Text style={isUnlocked ? styles.patchBadgePillUnlockedText : styles.patchBadgePillLockedText}>UNLOCKED</Text></View>) : <Text style={styles.patchBadgePillLockedText}>IN PROGRESS</Text>}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 }}>
                        <Text style={[styles.patchTitle, isUnlocked && { color: '#b45309' }]}>
                          {patch.title}
                        </Text>
                        <View style={[styles.patchTierPill, { borderColor: patch.badgeColor || '#d97706' }]}>
                          <Text style={[styles.patchTierPillText, { color: patch.badgeColor || '#d97706' }]}>
                            {patch.tier || 'BADGE'}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.patchCriteria}>{patch.criteriaText}</Text>

                      {isUnlocked ? (
                        <View style={styles.achievedBox}>
                          <Text style={styles.achievedBoxText}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Ionicons name="trophy-outline" size={12} color="#b45309" /><Text style={styles.achievedBoxText}>Milestone Achieved • Record: {patch.current} {patch.category === 'BOWLING' ? 'Wickets' : patch.category === 'FIELDING' ? 'Catches' : patch.category === 'POINTS' ? 'PTS' : 'Runs'}</Text></View>
                          </Text>
                        </View>
                      ) : (
                        <View style={{ marginTop: 6 }}>
                          <View style={styles.patchProgressBarBg}>
                            <View style={[styles.patchProgressBarFill, { width: `${pct}%` }]} />
                          </View>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text style={styles.patchProgressText}>
                              Progress: {patch.current || 0} / {patch.target} {patch.category === 'BOWLING' ? 'Wickets' : patch.category === 'FIELDING' ? 'Catches' : patch.category === 'POINTS' ? 'PTS' : 'Runs'}
                            </Text>
                            <Text style={[styles.patchProgressText, { color: '#64748b', fontWeight: '800' }]}>{pct}%</Text>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>

              {/* Certified Association Recognition Seal Box */}
              <View style={[styles.whiteItemCard, { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 14 }]}>
                <View style={styles.sealCircleBox}>
                  <Text style={{ fontSize: 28 }}>🛡️</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0f172a' }}>
                    Certified Tamil Nadu District Cricket Recognition
                  </Text>
                  <Text style={{ fontSize: 11.5, color: '#64748b', marginTop: 2, lineHeight: 16 }}>
                    All earned patches and performance ratings are computed automatically from verified umpire and BCCI-accredited match scorer scorecards.
                  </Text>
                </View>
              </View>
            </View>
          )}

          {!isLoading && activeTab === 'notifications' && (
            <View>
              <View style={styles.whiteItemCard}>
                <Text style={styles.cardHeaderTitle}>Association Bulletins & Alerts</Text>
                <Text style={styles.cardHeaderSubtitle}>Official notifications published by Cricket Association of Virudhunagar District</Text>

                <View style={{ marginTop: 12 }}>
                  {notifications.length === 0 ? (
                    <Text style={styles.emptyCardSub}>No notices published at this time.</Text>
                  ) : (
                    notifications.map(n => (
                      <View key={n.id} style={styles.notifRowItem}>
                        <View style={styles.notifIconWrap}>
                          <Text style={{ fontSize: 16 }}>📢</Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: 12 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text style={styles.notifItemTitle}>{n.title}</Text>
                            <Text style={styles.notifItemDate}>
                              {new Date(n.createdAt || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </Text>
                          </View>
                          <Text style={styles.notifItemMessage}>{n.message}</Text>
                          {n.link ? (
                            <TouchableOpacity
                              style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, alignSelf: 'flex-start' }}
                              onPress={() => {
                                if (Platform.OS === 'web' && typeof window !== 'undefined') {
                                  window.open(n.link, '_blank');
                                } else {
                                  Linking.openURL(n.link).catch(() => {});
                                }
                              }}
                              activeOpacity={0.8}
                            >
                              <Ionicons name="map-outline" size={12} color="#2563eb" />
                              <Text style={{ fontSize: 11, fontWeight: '700', color: '#2563eb' }}>Open Venue in Google Maps ↗</Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      </View>
                    ))
                  )}
                </View>
              </View>
            </View>
          )}

            </View>
          </ScrollView>

          {!isDesktop && (
            <View
              style={{
                position: 'absolute',
                left: 14,
                right: 14,
                bottom: Platform.OS === 'ios' ? 20 : 12,
                zIndex: 50,
                flexDirection: 'row',
                backgroundColor: '#FFFFFF',
                borderRadius: 24,
                borderWidth: 1,
                borderColor: '#E9E4D2',
                paddingVertical: 6,
                paddingHorizontal: 8,
                ...(Platform.OS === 'web'
                  ? ({ boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)' } as any)
                  : {
                      shadowColor: '#0f172a',
                      shadowOffset: { width: 0, height: 6 },
                      shadowOpacity: 0.16,
                      shadowRadius: 12,
                      elevation: 10,
                    }),
              }}
            >
              {(
                [
                  { key: 'overview', label: 'Overview', icon: 'grid-outline', activeIcon: 'grid' },
                  { key: 'matches', label: 'Matches', icon: 'calendar-outline', activeIcon: 'calendar' },
                  { key: 'statistics', label: 'Stats', icon: 'bar-chart-outline', activeIcon: 'bar-chart' },
                  { key: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
                ] as const
              ).map((item) => {
                const isActive = activeTab === item.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    onPress={() => setActiveTab(item.key)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 2,
                      borderRadius: 16,
                      backgroundColor: isActive ? 'rgba(212, 175, 55, 0.16)' : 'transparent',
                    }}
                  >
                    <Ionicons
                      name={(isActive ? item.activeIcon : item.icon) as any}
                      size={20}
                      color={isActive ? OVERVIEW_COLORS.accentDarkText : OVERVIEW_COLORS.grey}
                    />
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: isActive ? '700' : '500',
                        color: isActive ? OVERVIEW_COLORS.accentDarkText : OVERVIEW_COLORS.grey,
                      }}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </View>

      {/* How Ratings Work Modal */}
      <Modal
        visible={showHowRatingsWork}
        transparent
        animationType="fade"
        onRequestClose={() => setShowHowRatingsWork(false)}
      >
        <View style={[styles.modalBackdrop, { paddingHorizontal: 16 }]}>
          <View style={[styles.modalCardContainer, { width: '100%', maxWidth: 480, overflow: 'hidden' }]}>
            <View style={[styles.modalHeaderRow, { backgroundColor: '#FBFAF5', borderBottomColor: '#E9E4D2', paddingHorizontal: 16, paddingVertical: 14 }]}>
              <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                <Text style={[styles.modalMainTitle, { color: '#171717', fontSize: 16 }]}>
                  How Career Ratings Are Built
                </Text>
                <Text style={{ fontSize: 12, color: '#5B5B5B', marginTop: 2 }}>
                  Simple guide to your 0–10 match & career score
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowHowRatingsWork(false)}
                accessibilityLabel="Close rating info"
                style={{ padding: 4 }}
              >
                <CloseIcon size={18} color="#171717" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: '75%' as any }} contentContainerStyle={{ padding: 16, gap: 12 }}>
              <View style={{ backgroundColor: '#FBFAF5', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#E9E4D2' }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#171717', marginBottom: 4 }}>
                  1. Match Score (0 to 10)
                </Text>
                <Text style={{ fontSize: 12.5, color: '#475569', lineHeight: 18 }}>
                  After every completed match, you get a score out of 10 based on your Batting, Bowling, Fielding, and Match Impact.
                </Text>
              </View>

              <View style={{ backgroundColor: '#FBFAF5', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#E9E4D2' }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#171717', marginBottom: 4 }}>
                  2. Recent Form Counts More
                </Text>
                <Text style={{ fontSize: 12.5, color: '#475569', lineHeight: 18 }}>
                  Your Career Rating averages your match scores, with your latest matches having a bit more weight than older ones.
                </Text>
              </View>

              <View style={{ backgroundColor: '#FBFAF5', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#E9E4D2' }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#171717', marginBottom: 4 }}>
                  3. Fair Start for New Players
                </Text>
                <Text style={{ fontSize: 12.5, color: '#475569', lineHeight: 18 }}>
                  In your first few matches, your rating stays balanced near the district average so one good or bad game does not push it too high or too low.
                </Text>
              </View>

              <View style={{ backgroundColor: '#FFFBEB', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#FDE68A' }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#92400E', marginBottom: 4 }}>
                  4. Match Confidence Levels
                </Text>
                <Text style={{ fontSize: 12.5, color: '#78350F', lineHeight: 19 }}>
                  • 1–4 matches: Provisional (early estimate){'\n'}
                  • 5–9 matches: Developing (getting clearer){'\n'}
                  • 10+ matches: Established (true career rating)
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setShowHowRatingsWork(false)}
                style={{
                  alignSelf: 'flex-end',
                  backgroundColor: OVERVIEW_COLORS.accent,
                  paddingHorizontal: 20,
                  paddingVertical: 10,
                  borderRadius: 8,
                  minHeight: 42,
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#171717' }}>Got it</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Dedicated Photo Re-upload Modal */}
      <Modal
        visible={photoReuploadModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!isUploadingPhoto) setPhotoReuploadModalOpen(false); }}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCardContainer, { maxWidth: 460 }]}>
            <View style={[styles.modalHeaderRow, { backgroundColor: '#fff7ed', borderBottomColor: '#fed7aa' }]}>
              <View>
                <Text style={[styles.modalMainTitle, { color: '#9a3412', fontSize: 15 }]}>
                  Upload New Passport Photo
                </Text>
                <Text style={{ fontSize: 11.5, color: '#7c2d12', marginTop: 2 }}>
                  Accepted formats: JPG, JPEG, PNG (Max 5 MB)
                </Text>
              </View>
              <TouchableOpacity
                disabled={isUploadingPhoto}
                onPress={() => setPhotoReuploadModalOpen(false)}
                accessibilityLabel="Close upload modal"
              >
                <CloseIcon size={18} color="#9a3412" />
              </TouchableOpacity>
            </View>
            <View style={{ padding: 18, gap: 14 }}>
              {(profile?.photo_verification_reason || profile?.player_details?.photo_verification_reason) ? (
                <View style={{ backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', borderRadius: 8, padding: 10 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#991b1b', marginBottom: 2 }}>Admin Rejection Reason:</Text>
                  <Text style={{ fontSize: 12, color: '#7f1d1d' }}>
                    {profile?.photo_verification_reason || profile?.player_details?.photo_verification_reason}
                  </Text>
                </View>
              ) : null}

              <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8, backgroundColor: '#f8fafc', borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0' }}>
                {reuploadPhotoUri ? (
                  <>
                    <Image
                      source={{ uri: reuploadPhotoUri }}
                      style={{ width: 120, height: 145, borderRadius: 10, borderWidth: 2, borderColor: '#cbd5e1' }}
                      resizeMode="cover"
                    />
                    <Text style={{ fontSize: 11.5, color: '#475569', fontWeight: '600' }} numberOfLines={1}>
                      {reuploadFileName || 'Selected photo ready'}
                    </Text>
                  </>
                ) : (
                  <Text style={{ fontSize: 12.5, color: '#64748b', paddingVertical: 20 }}>
                    No new photo selected yet
                  </Text>
                )}
                <TouchableOpacity
                  disabled={isUploadingPhoto}
                  onPress={handlePickReuploadPhoto}
                  style={{ backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#1d4ed8' }}>
                    {reuploadPhotoUri ? 'Choose Different Photo' : 'Select JPG / JPEG / PNG Photo'}
                  </Text>
                </TouchableOpacity>
              </View>

              {reuploadError ? (
                <View style={{ backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fca5a5', borderRadius: 8, padding: 10 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#b91c1c' }}>{reuploadError}</Text>
                </View>
              ) : null}

              {reuploadSuccess ? (
                <View style={{ backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#86efac', borderRadius: 8, padding: 10 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#15803d' }}>{reuploadSuccess}</Text>
                </View>
              ) : null}

              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                <TouchableOpacity
                  disabled={isUploadingPhoto}
                  onPress={() => setPhotoReuploadModalOpen(false)}
                  style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1' }}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#475569' }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={isUploadingPhoto || !reuploadPhotoUri}
                  onPress={handleSubmitReuploadPhoto}
                  style={{
                    backgroundColor: (isUploadingPhoto || !reuploadPhotoUri) ? '#94a3b8' : '#ea580c',
                    paddingHorizontal: 16,
                    paddingVertical: 9,
                    borderRadius: 8,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  {isUploadingPhoto && <ActivityIndicator size="small" color="#ffffff" />}
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#ffffff' }}>
                    {isUploadingPhoto ? 'Submitting...' : 'Submit for Verification'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <PassportPhotoCropperModal
        visible={showReuploadCropper}
        onClose={() => {
          setShowReuploadCropper(false);
          setPhotoReuploadModalOpen(true);
        }}
        onConfirm={(res) => {
          setShowReuploadCropper(false);
          setPhotoReuploadModalOpen(true);
          if (!res.valid || !res.dataUri) {
            if (res.error) setReuploadError(res.error);
            return;
          }
          setReuploadError(null);
          setReuploadPhotoUri(res.dataUri);
          setReuploadFileName(
            res.clientFaceAnalysis?.supported && res.clientFaceAnalysis.faceCount === 1
              ? `Cropped portrait (${res.width}×${res.height}px) • 1 human face detected`
              : `Cropped portrait (${res.width}×${res.height}px) • Ready for verification`
          );
        }}
      />

      {/* Edit Profile Modal */}
      {/* Photo Rejected Notification Popup (shown on every login while photo is REJECTED) */}
      <Modal
        visible={showPhotoRejectedModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPhotoRejectedModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCardContainer, { maxWidth: 440 }]}>
            <View style={[styles.modalHeaderRow, { backgroundColor: '#fef2f2', borderBottomColor: '#fecaca' }]}>
              <Text style={[styles.modalMainTitle, { color: '#991b1b', fontSize: 15 }]}>
                ⚠️ Change Your Photo for Admin Verification
              </Text>
              <TouchableOpacity
                onPress={() => setShowPhotoRejectedModal(false)}
                accessibilityLabel="Close photo alert"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <CloseIcon size={18} color="#991b1b" />
              </TouchableOpacity>
            </View>
            <View style={{ padding: 18, gap: 12 }}>
              <Text style={{ fontSize: 13.5, color: '#334155', lineHeight: 20 }}>
                Your passport profile photo was rejected by the Administrator. Please upload a clear passport-size portrait photo so your account can be verified.
              </Text>
              {(profile?.photo_verification_reason || profile?.player_details?.photo_verification_reason) ? (
                <View style={{ backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 8, padding: 10 }}>
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#92400e', marginBottom: 2 }}>Admin Reason:</Text>
                  <Text style={{ fontSize: 12.5, color: '#78350f' }}>
                    {profile?.photo_verification_reason || profile?.player_details?.photo_verification_reason}
                  </Text>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
                <TouchableOpacity
                  onPress={() => setShowPhotoRejectedModal(false)}
                  style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1' }}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#475569' }}>Later</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setShowPhotoRejectedModal(false);
                    handleOpenEditProfile();
                  }}
                  style={{ backgroundColor: '#dc2626', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 8 }}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#fff' }}>📸 Change Photo Now</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={isEditProfileVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsEditProfileVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCardContainer, { maxWidth: isDesktop ? 680 : '96%', maxHeight: '90%' }]}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalMainTitle}>Edit Player Profile</Text>
                <Text style={styles.modalSubTitle}>Update your equipment style and mobile contact</Text>
              </View>
              <TouchableOpacity onPress={() => setIsEditProfileVisible(false)}>
                  <CloseIcon size={18} color="#64748b" />
              </TouchableOpacity>
            </View>

            {profileFeedback && (
              <View style={[styles.feedbackBannerBox, profileFeedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError]}>
                <Text style={styles.feedbackBannerText}>{profileFeedback.message}</Text>
              </View>
            )}

            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 18, paddingVertical: 14, paddingBottom: 24 }}>
              {/* Profile Photo Picker */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Player Profile Photo</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <View style={styles.photoPreviewCircle}>
                    {resolvePhotoUrl(editPhoto || profile?.photo || profile?.image_path || getCurrentUser()?.photo || getCurrentUser()?.image_path) ? (
                      <Image
                        source={{ uri: resolvePhotoUrl(editPhoto || profile?.photo || profile?.image_path || getCurrentUser()?.photo || getCurrentUser()?.image_path)! }}
                        style={{ width: 68, height: 68, borderRadius: 34 }}
                        resizeMode="cover"
                      />
                    ) : (
                      <Text style={styles.photoPreviewInitial}>
                        {playerName ? playerName.charAt(0).toUpperCase() : 'P'}
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1, gap: 8 }}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      <TouchableOpacity style={styles.btnPickPhoto} onPress={handlePickPhoto} activeOpacity={0.8}>
                        <Ionicons name="images-outline" size={14} color="#1e40af" style={{ marginRight: 5 }} />
                        <Text style={styles.btnPickPhotoText}>Choose from Gallery</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.btnCameraPhoto} onPress={handleTakePhoto} activeOpacity={0.8}>
                        <Ionicons name="camera-outline" size={14} color="#065f46" style={{ marginRight: 5 }} />
                        <Text style={styles.btnCameraPhotoText}>Take Photo</Text>
                      </TouchableOpacity>
                    </View>
                    {editPhoto ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                        <TouchableOpacity
                          onPress={() => openCropModal(editPhoto)}
                          activeOpacity={0.8}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                        >
                          <Ionicons name="crop-outline" size={13} color="#b45309" />
                          <Text style={{ color: '#b45309', fontSize: 12, fontWeight: '700' }}>Crop / Adjust</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => setEditPhoto(null)}
                          activeOpacity={0.8}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                        >
                          <Ionicons name="trash-outline" size={13} color="#dc2626" />
                          <Text style={{ color: '#dc2626', fontSize: 12, fontWeight: '700' }}>Remove Photo</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <Text style={{ color: '#64748b', fontSize: 11.5 }}>
                        Upload photo from gallery or camera to crop &amp; adjust
                      </Text>
                    )}
                  </View>
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Registered Email (Locked)</Text>
                <TextInput
                  style={[styles.formInput, { backgroundColor: '#f1f5f9', color: '#64748b' }]}
                  value={profile?.email || playerEmail || ''}
                  editable={false}
                />
                <Text style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                  Email &amp; Password cannot be changed here. To change your password, use Forgot Password on the Login screen.
                </Text>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Player Full Name *</Text>
                <TextInput
                  style={[styles.formInput, editFieldErrors.name && styles.formInputError]}
                  value={editName}
                  onChangeText={(val) => {
                    const { value, error } = processNameInput(val, 'Player Full Name');
                    setEditName(value);
                    setEditFieldErrors((prev) => ({ ...prev, name: error }));
                  }}
                  onBlur={() => {
                    const normalized = normalizeSpaces(editName).toUpperCase();
                    if (normalized !== editName) setEditName(normalized);
                    const res = validateName(normalized, 'Player Full Name');
                    setEditFieldErrors((prev) => ({ ...prev, name: res.isValid ? undefined : res.error }));
                  }}
                  onKeyPress={(e) => preventInvalidNameKey(e, editName)}
                  placeholder="Full Name"
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="characters"
                />
                {editFieldErrors.name ? (
                  <Text style={styles.editFieldErrorText}>⚠️ {editFieldErrors.name}</Text>
                ) : null}
              </View>

              <View style={styles.formGroup}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.formLabel}>Aadhaar Number (12 Digits)</Text>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: editAadhaar.replace(/\D/g, '').length === 12 ? '#16a34a' : '#64748b' }}>
                    {editAadhaar.replace(/\D/g, '').length === 12 ? '✓ 12/12 Digits' : `(${editAadhaar.replace(/\D/g, '').length}/12)`}
                  </Text>
                </View>
                <TextInput
                  style={[styles.formInput, editFieldErrors.aadhaar && styles.formInputError]}
                  value={editAadhaar}
                  onKeyPress={preventNonDigitKey}
                  onChangeText={(t) => {
                    const cleaned = formatAadhaar(t).replace(/\D/g, '').slice(0, 12);
                    setEditAadhaar(cleaned);
                    if (/[^0-9\s]/.test(t)) {
                      setEditFieldErrors((prev) => ({ ...prev, aadhaar: 'Aadhaar number must contain digits only (0-9).' }));
                    } else if (cleaned.length === 12) {
                      const res = validateAadhaar(cleaned);
                      setEditFieldErrors((prev) => ({ ...prev, aadhaar: res.isValid ? undefined : res.error }));
                    } else {
                      setEditFieldErrors((prev) => ({ ...prev, aadhaar: undefined }));
                    }
                  }}
                  onBlur={() => {
                    if (editAadhaar.trim()) {
                      const res = validateAadhaar(editAadhaar);
                      setEditFieldErrors((prev) => ({ ...prev, aadhaar: res.isValid ? undefined : res.error }));
                    }
                  }}
                  keyboardType="number-pad"
                  maxLength={12}
                  placeholder="12-digit Aadhaar"
                  placeholderTextColor="#94a3b8"
                />
                {editFieldErrors.aadhaar ? (
                  <Text style={styles.editFieldErrorText}>⚠️ {editFieldErrors.aadhaar}</Text>
                ) : null}
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Name of Club / School / College / Academy</Text>
                <TextInput
                  style={[styles.formInput, editFieldErrors.club && styles.formInputError]}
                  value={editClub}
                  onChangeText={(val) => {
                    const sanitized = sanitizeSpaceCollapsedInput(val).toUpperCase();
                    setEditClub(sanitized);
                    if (sanitized.trim()) {
                      const res = validateClubOrAcademyName(sanitized);
                      setEditFieldErrors((prev) => ({ ...prev, club: res.isValid ? undefined : res.error }));
                    } else {
                      setEditFieldErrors((prev) => ({ ...prev, club: undefined }));
                    }
                  }}
                  onBlur={() => {
                    const normalized = normalizeSpaces(editClub).toUpperCase();
                    if (normalized !== editClub) setEditClub(normalized);
                    if (normalized.trim()) {
                      const res = validateClubOrAcademyName(normalized);
                      setEditFieldErrors((prev) => ({ ...prev, club: res.isValid ? undefined : res.error }));
                    }
                  }}
                  onKeyPress={(e) => preventLeadingSpaceKey(e, editClub)}
                  placeholder="Club / School / College / Academy"
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="characters"
                />
                {editFieldErrors.club ? (
                  <Text style={styles.editFieldErrorText}>⚠️ {editFieldErrors.club}</Text>
                ) : null}
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Father&apos;s Name</Text>
                <TextInput
                  style={[styles.formInput, editFieldErrors.fatherName && styles.formInputError]}
                  value={editFatherName}
                  onChangeText={(val) => {
                    const { value, error } = processNameInput(val, "Father's Name", false);
                    setEditFatherName(value);
                    setEditFieldErrors((prev) => ({ ...prev, fatherName: error }));
                  }}
                  onBlur={() => {
                    const normalized = normalizeSpaces(editFatherName).toUpperCase();
                    if (normalized !== editFatherName) setEditFatherName(normalized);
                    if (normalized.trim()) {
                      const res = validateName(normalized, "Father's Name");
                      setEditFieldErrors((prev) => ({ ...prev, fatherName: res.isValid ? undefined : res.error }));
                    }
                  }}
                  onKeyPress={(e) => preventInvalidNameKey(e, editFatherName)}
                  placeholder="Father's Name"
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="characters"
                />
                {editFieldErrors.fatherName ? (
                  <Text style={styles.editFieldErrorText}>⚠️ {editFieldErrors.fatherName}</Text>
                ) : null}
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={styles.formLabel}>Date of Birth (DD/MM/YYYY)</Text>
                  <TouchableOpacity
                    onPress={() => setShowEditDobPicker(true)}
                    activeOpacity={0.8}
                    style={[
                      styles.formInput,
                      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
                      editFieldErrors.dob && styles.formInputError
                    ]}
                  >
                    <Text style={{ fontSize: 13.5, color: editDob ? '#0f172a' : '#94a3b8', fontWeight: editDob ? '700' : '400' }}>
                      {editDob || 'Select Date of Birth'}
                    </Text>
                    <FontAwesome name="calendar" size={15} color="#0f2452" />
                  </TouchableOpacity>
                  {editFieldErrors.dob ? (
                    <Text style={styles.editFieldErrorText}>⚠️ {editFieldErrors.dob}</Text>
                  ) : null}
                </View>
                <View style={[styles.formGroup, { flex: 0.6 }]}>
                  <Text style={styles.formLabel}>Age (Auto)</Text>
                  <TextInput
                    style={[styles.formInput, { backgroundColor: '#f1f5f9', color: '#0f2452', fontWeight: '700' }, editFieldErrors.age && styles.formInputError]}
                    value={editAge}
                    editable={false}
                    selectTextOnFocus={false}
                    placeholder="Auto"
                    placeholderTextColor="#94a3b8"
                  />
                  {editFieldErrors.age ? (
                    <Text style={styles.editFieldErrorText}>⚠️ {editFieldErrors.age}</Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Place of Birth</Text>
                <TextInput
                  style={[styles.formInput, editFieldErrors.placeOfBirth && styles.formInputError]}
                  value={editPlaceOfBirth}
                  onChangeText={(val) => {
                    const { value, error } = processTalukInput(val, 'Place of birth');
                    setEditPlaceOfBirth(value);
                    setEditFieldErrors((prev) => ({ ...prev, placeOfBirth: error }));
                  }}
                  onBlur={() => {
                    const normalized = normalizeSpaces(editPlaceOfBirth).toUpperCase();
                    if (normalized !== editPlaceOfBirth) setEditPlaceOfBirth(normalized);
                    if (normalized.trim()) {
                      const res = processTalukInput(normalized, 'Place of birth');
                      setEditFieldErrors((prev) => ({ ...prev, placeOfBirth: res.error }));
                    } else {
                      setEditFieldErrors((prev) => ({ ...prev, placeOfBirth: undefined }));
                    }
                  }}
                  onKeyPress={(e) => preventInvalidTalukKey(e, editPlaceOfBirth)}
                  placeholder="Place of Birth"
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="characters"
                />
                {editFieldErrors.placeOfBirth ? (
                  <Text style={styles.editFieldErrorText}>⚠️ {editFieldErrors.placeOfBirth}</Text>
                ) : null}
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Address for Communication</Text>
                <TextInput
                  style={[styles.formInput, { minHeight: 56 }, editFieldErrors.address && styles.formInputError]}
                  multiline
                  value={editAddress}
                  onChangeText={(val) => {
                    const sanitized = sanitizeAddressInput(val);
                    setEditAddress(sanitized);
                    if (sanitized.trim()) {
                      const res = validateAddress(sanitized);
                      setEditFieldErrors((prev) => ({ ...prev, address: res.isValid ? undefined : res.error }));
                    } else {
                      setEditFieldErrors((prev) => ({ ...prev, address: undefined }));
                    }
                  }}
                  onBlur={() => {
                    const normalized = normalizeAddress(editAddress);
                    if (normalized !== editAddress) setEditAddress(normalized);
                    if (normalized.trim()) {
                      const res = validateAddress(normalized);
                      setEditFieldErrors((prev) => ({ ...prev, address: res.isValid ? undefined : res.error }));
                    }
                  }}
                  onKeyPress={(e) => preventLeadingSpaceKey(e, editAddress)}
                  placeholder="Full residential address"
                  placeholderTextColor="#94a3b8"
                />
                {editFieldErrors.address ? (
                  <Text style={styles.editFieldErrorText}>⚠️ {editFieldErrors.address}</Text>
                ) : null}
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Playing Role</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {EDIT_PLAYER_ROLES.map((r) => (
                    <TouchableOpacity
                      key={r}
                      onPress={() => setEditPlayingRole(r)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: editPlayingRole === r ? '#0f2452' : '#cbd5e1',
                        backgroundColor: editPlayingRole === r ? '#0f2452' : '#fff'
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: editPlayingRole === r ? '#fff' : '#334155' }}>
                        {r}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Age Category</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {EDIT_AGE_CATEGORIES.map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      onPress={() => setEditCategory(cat)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: editCategory === cat ? '#0f2452' : '#cbd5e1',
                        backgroundColor: editCategory === cat ? '#0f2452' : '#fff'
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: editCategory === cat ? '#fff' : '#334155' }}>
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Current Status (Studying / Working)</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {['STUDYING', 'WORKING', 'NONE'].map((occ) => (
                    <TouchableOpacity
                      key={occ}
                      onPress={() => setEditOccupationType(occ)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: editOccupationType === occ ? '#0f2452' : '#cbd5e1',
                        backgroundColor: editOccupationType === occ ? '#0f2452' : '#fff'
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: editOccupationType === occ ? '#fff' : '#334155' }}>
                        {occ}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {editOccupationType === 'WORKING' && (
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Working Institution / Bank / Govt Office</Text>
                  <TextInput
                    style={[styles.formInput, editFieldErrors.workingInst && styles.formInputError]}
                    value={editWorkingInst}
                    onChangeText={(val) => {
                      const sanitized = sanitizeSpaceCollapsedInput(val);
                      setEditWorkingInst(sanitized);
                      if (sanitized.trim()) {
                        const res = validateWorkingInstitution(sanitized);
                        setEditFieldErrors((prev) => ({ ...prev, workingInst: res.isValid ? undefined : res.error }));
                      } else {
                        setEditFieldErrors((prev) => ({ ...prev, workingInst: undefined }));
                      }
                    }}
                    onBlur={() => {
                      const normalized = normalizeSpaces(editWorkingInst);
                      if (normalized !== editWorkingInst) setEditWorkingInst(normalized);
                    }}
                    onKeyPress={(e) => preventLeadingSpaceKey(e, editWorkingInst)}
                    placeholder="Institution Name"
                    placeholderTextColor="#94a3b8"
                  />
                  {editFieldErrors.workingInst ? (
                    <Text style={styles.editFieldErrorText}>⚠️ {editFieldErrors.workingInst}</Text>
                  ) : null}
                </View>
              )}

              {editOccupationType === 'STUDYING' && (
                <>
                  <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                    {['COLLEGE', 'SCHOOL'].map((lvl) => (
                      <TouchableOpacity
                        key={lvl}
                        onPress={() => setEditStudyLevel(lvl)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 6,
                          borderWidth: 1,
                          borderColor: editStudyLevel === lvl ? '#0f2452' : '#cbd5e1',
                          backgroundColor: editStudyLevel === lvl ? '#0f2452' : '#fff'
                        }}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: editStudyLevel === lvl ? '#fff' : '#334155' }}>
                          {lvl}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View style={styles.formGroup}>
                    <Text style={styles.formLabel}>{editStudyLevel === 'COLLEGE' ? 'College Name' : 'School Name'}</Text>
                    <TextInput
                      style={[styles.formInput, editFieldErrors.studyingInst && styles.formInputError]}
                      value={editStudyingInst}
                      onChangeText={(val) => {
                        const sanitized = sanitizeSpaceCollapsedInput(val);
                        setEditStudyingInst(sanitized);
                        if (sanitized.trim()) {
                          const res = validateStudyingInstitution(sanitized);
                          setEditFieldErrors((prev) => ({ ...prev, studyingInst: res.isValid ? undefined : res.error }));
                        } else {
                          setEditFieldErrors((prev) => ({ ...prev, studyingInst: undefined }));
                        }
                      }}
                      onBlur={() => {
                        const normalized = normalizeSpaces(editStudyingInst);
                        if (normalized !== editStudyingInst) setEditStudyingInst(normalized);
                      }}
                      onKeyPress={(e) => preventLeadingSpaceKey(e, editStudyingInst)}
                      placeholder="School / College Name"
                      placeholderTextColor="#94a3b8"
                    />
                    {editFieldErrors.studyingInst ? (
                      <Text style={styles.editFieldErrorText}>⚠️ {editFieldErrors.studyingInst}</Text>
                    ) : null}
                  </View>
                  <View style={styles.formGroup}>
                    <Text style={styles.formLabel}>{editStudyLevel === 'COLLEGE' ? 'Branch & Year & Sec' : 'Class & Section'}</Text>
                    <TextInput
                      style={[styles.formInput, editFieldErrors.studyBranch && styles.formInputError]}
                      value={editStudyLevel === 'COLLEGE' ? editBranchYearSec : editClassSection}
                      onChangeText={(val) => {
                        const sanitized = sanitizeSpaceCollapsedInput(val);
                        if (editStudyLevel === 'COLLEGE') setEditBranchYearSec(sanitized);
                        else setEditClassSection(sanitized);
                        if (sanitized.trim()) {
                          const res = validateStudyBranchOrClass(sanitized, editStudyLevel);
                          setEditFieldErrors((prev) => ({ ...prev, studyBranch: res.isValid ? undefined : res.error }));
                        } else {
                          setEditFieldErrors((prev) => ({ ...prev, studyBranch: undefined }));
                        }
                      }}
                      placeholder={editStudyLevel === 'COLLEGE' ? 'e.g. B.Sc CS / II Yr / A' : 'e.g. 10th / B'}
                      placeholderTextColor="#94a3b8"
                    />
                    {editFieldErrors.studyBranch ? (
                      <Text style={styles.editFieldErrorText}>⚠️ {editFieldErrors.studyBranch}</Text>
                    ) : null}
                  </View>
                </>
              )}

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Batting Style</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {EDIT_BATTING_STYLES.map((bs) => (
                    <TouchableOpacity
                      key={bs}
                      onPress={() => {
                        setEditBattingStyle(bs);
                        setEditBatterHand(bs.toLowerCase().includes('left') ? 'LH' : 'RH');
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: editBattingStyle === bs ? '#0f2452' : '#cbd5e1',
                        backgroundColor: editBattingStyle === bs ? '#0f2452' : '#fff'
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: editBattingStyle === bs ? '#fff' : '#334155' }}>
                        {bs}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Batting Position</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[
                    { key: 'OPEN', label: 'Opener' },
                    { key: 'TOP_ORDER', label: 'Top Order' },
                    { key: 'MIDDLE_ORDER', label: 'Middle Order' }
                  ].map((pos) => (
                    <TouchableOpacity
                      key={pos.key}
                      onPress={() => setEditBatterPos(pos.key)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: editBatterPos === pos.key ? '#0f2452' : '#cbd5e1',
                        backgroundColor: editBatterPos === pos.key ? '#0f2452' : '#fff'
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: editBatterPos === pos.key ? '#fff' : '#334155' }}>
                        {pos.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Bowling Style</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {EDIT_BOWLING_STYLES.map((bws) => (
                    <TouchableOpacity
                      key={bws}
                      onPress={() => {
                        setEditBowlingStyle(bws);
                        setEditBowlerHand(bws.toLowerCase().includes('left') ? 'LH' : 'RH');
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: editBowlingStyle === bws ? '#0f2452' : '#cbd5e1',
                        backgroundColor: editBowlingStyle === bws ? '#0f2452' : '#fff'
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: editBowlingStyle === bws ? '#fff' : '#334155' }}>
                        {bws}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Wicket Keeper</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[
                    { val: true, label: 'YES' },
                    { val: false, label: 'NO' }
                  ].map((wk) => (
                    <TouchableOpacity
                      key={wk.label}
                      onPress={() => setEditIsKeeper(wk.val)}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 6,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: editIsKeeper === wk.val ? '#0f2452' : '#cbd5e1',
                        backgroundColor: editIsKeeper === wk.val ? '#0f2452' : '#fff'
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: editIsKeeper === wk.val ? '#fff' : '#334155' }}>
                        {wk.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Preferred Jersey Number (0–999)</Text>
                <TextInput
                  style={[styles.formInput, editFieldErrors.jerseyNumber && styles.formInputError]}
                  value={editJerseyNumber}
                  onKeyPress={preventNonDigitKey}
                  onChangeText={(t) => {
                    const clean = t.replace(/\D/g, '').slice(0, 3);
                    setEditJerseyNumber(clean);
                    if (/[^0-9]/.test(t)) {
                      setEditFieldErrors((prev) => ({ ...prev, jerseyNumber: 'Jersey number must contain digits only.' }));
                    } else {
                      setEditFieldErrors((prev) => ({ ...prev, jerseyNumber: undefined }));
                    }
                  }}
                  keyboardType="number-pad"
                  maxLength={3}
                  placeholder="e.g. 7, 10, 18"
                  placeholderTextColor="#94a3b8"
                />
                {editFieldErrors.jerseyNumber ? (
                  <Text style={styles.editFieldErrorText}>⚠️ {editFieldErrors.jerseyNumber}</Text>
                ) : null}
              </View>

              <View style={styles.formGroup}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.formLabel}>Mobile Number (10 Digits)</Text>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: editMobile.replace(/\D/g, '').length === 10 ? '#16a34a' : '#64748b' }}>
                    {editMobile.replace(/\D/g, '').length === 10 ? '✓ 10/10 Digits' : `(${editMobile.replace(/\D/g, '').length}/10)`}
                  </Text>
                </View>
                <TextInput
                  style={[styles.formInput, editFieldErrors.mobile && styles.formInputError]}
                  value={editMobile}
                  onKeyPress={preventNonDigitKey}
                  onChangeText={(t) => {
                    const cleaned = formatPhone(t);
                    setEditMobile(cleaned);
                    if (cleaned.length > 0 && !/^[6-9]/.test(cleaned)) {
                      setEditFieldErrors((prev) => ({ ...prev, mobile: 'Indian mobile number must start with 6, 7, 8, or 9.' }));
                    } else if (cleaned.length === 10) {
                      const res = validatePhone(cleaned, 'Mobile Number');
                      setEditFieldErrors((prev) => ({ ...prev, mobile: res.isValid ? undefined : res.error }));
                    } else if (/[^0-9]/.test(t)) {
                      setEditFieldErrors((prev) => ({ ...prev, mobile: 'Mobile number must contain digits only (0-9).' }));
                    } else {
                      setEditFieldErrors((prev) => ({ ...prev, mobile: undefined }));
                    }
                  }}
                  onBlur={() => {
                    if (editMobile.trim()) {
                      const res = validatePhone(editMobile, 'Mobile Number');
                      setEditFieldErrors((prev) => ({ ...prev, mobile: res.isValid ? undefined : res.error }));
                    }
                  }}
                  keyboardType="phone-pad"
                  maxLength={10}
                  placeholder="e.g. 9876543210"
                  placeholderTextColor="#94a3b8"
                />
                {editFieldErrors.mobile ? (
                  <Text style={styles.editFieldErrorText}>⚠️ {editFieldErrors.mobile}</Text>
                ) : null}
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Taluk / Jurisdiction</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {EDIT_TALUKS.map((tk) => (
                    <TouchableOpacity
                      key={tk}
                      onPress={() => setEditTaluk(tk)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: editTaluk === tk ? '#0f2452' : '#cbd5e1',
                        backgroundColor: editTaluk === tk ? '#0f2452' : '#fff'
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: editTaluk === tk ? '#fff' : '#334155' }}>
                        {tk}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalActionButtonsRow}>
              <TouchableOpacity
                style={styles.btnModalCancel}
                onPress={() => setIsEditProfileVisible(false)}
              >
                <Text style={styles.btnModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnModalSave}
                onPress={handleSaveProfile}
                disabled={isSavingProfile}
              >
                {isSavingProfile ? (
                  <ActivityIndicator color="#020612" size="small" />
                ) : (
                  <Text style={styles.btnModalSaveText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <CalendarPickerModal
        visible={showEditDobPicker}
        title="Select Date of Birth (Min Age 5+)"
        value={editDob}
        showToday={false}
        maxDate={new Date(new Date().getFullYear() - 5, new Date().getMonth(), new Date().getDate())}
        onClose={() => setShowEditDobPicker(false)}
        onSelect={(ddmmyyyy) => {
          setEditDob(ddmmyyyy);
          const m = ddmmyyyy.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
          if (m) {
            const birth = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
            const now = new Date();
            let age = now.getFullYear() - birth.getFullYear();
            const mDiff = now.getMonth() - birth.getMonth();
            if (mDiff < 0 || (mDiff === 0 && now.getDate() < birth.getDate())) age--;
            setEditAge(age >= 0 ? String(age) : '');
          }
          setEditFieldErrors((prev) => ({ ...prev, dob: undefined, age: undefined }));
        }}
      />

      {/* Read-Only Scorecard Modal */}
      <Modal
        visible={!!selectedScorecardMatchId}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setSelectedScorecardMatchId(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCardContainer, { maxHeight: '90%' }]}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalMainTitle}>Certified Match Scorecard</Text>
                <Text style={styles.modalSubTitle}><Ionicons name="lock-closed-outline" size={12} color="#64748b" /> Official Digital Score Record • Read-Only</Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedScorecardMatchId(null)}>
                  <CloseIcon size={18} color="#64748b" />
              </TouchableOpacity>
            </View>

            {isLoadingScorecard ? (
              <View style={{ padding: 40, alignItems: 'center' }}>
                <ActivityIndicator color="#d4af37" size="large" />
                <Text style={{ marginTop: 10, color: '#64748b' }}>Retrieving live match scorecard...</Text>
              </View>
            ) : (
              <ScrollView style={{ padding: 16 }}>
                <View style={styles.scorecardMatchBanner}>
                  <Text style={styles.scorecardBannerTournament}>
                    {scorecardData?.tournamentName || 'Tournament Match'}
                  </Text>
                  <Text style={styles.scorecardBannerTeams}>
                    {scorecardData?.teamA?.name || 'Team A'} vs {scorecardData?.teamB?.name || 'Team B'}
                  </Text>
                  <Text style={styles.scorecardBannerVenue}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Ionicons name="location-outline" size={12} color="#94a3b8" /><Text style={styles.scorecardBannerVenue}>{scorecardData?.venue || 'Venue TBA'}</Text></View>
                  </Text>
                  {scorecardData?.result && (
                    <Text style={styles.scorecardBannerResultText}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Ionicons name="trophy-outline" size={14} color="#b45309" /><Text style={styles.scorecardBannerResultText}>{scorecardData.result}</Text></View>
                    </Text>
                  )}
                </View>

                <View style={styles.inningsTabBar}>
                  <TouchableOpacity
                    style={[styles.inningsTabBtn, activeInningsTab === 0 && styles.inningsTabBtnActive]}
                    onPress={() => setActiveInningsTab(0)}
                  >
                    <Text style={[styles.inningsTabBtnText, activeInningsTab === 0 && styles.inningsTabBtnTextActive]}>
                      Innings 1 ({scorecardData?.innings?.[0]?.teamName || 'Team A'})
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.inningsTabBtn, activeInningsTab === 1 && styles.inningsTabBtnActive]}
                    onPress={() => setActiveInningsTab(1)}
                  >
                    <Text style={[styles.inningsTabBtnText, activeInningsTab === 1 && styles.inningsTabBtnTextActive]}>
                      Innings 2 ({scorecardData?.innings?.[1]?.teamName || 'Team B'})
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.inningsContentBox}>
                  <Text style={styles.inningsHeaderTitle}>
                    {scorecardData?.innings?.[activeInningsTab]?.teamName || (activeInningsTab === 0 ? 'Team A' : 'Team B')} - Score: {scorecardData?.innings?.[activeInningsTab]?.totalRuns ?? 0}/{scorecardData?.innings?.[activeInningsTab]?.totalWickets ?? 0} ({scorecardData?.innings?.[activeInningsTab]?.overs ?? '0.0'} Ov)
                  </Text>

                  <View style={styles.tableBox}>
                    <View style={styles.tableHeaderRow}>
                      <Text style={[styles.tableHeadCell, { flex: 2 }]}>Batter</Text>
                      <Text style={styles.tableHeadCell}>R</Text>
                      <Text style={styles.tableHeadCell}>B</Text>
                      <Text style={styles.tableHeadCell}>4s</Text>
                      <Text style={styles.tableHeadCell}>6s</Text>
                      <Text style={styles.tableHeadCell}>SR</Text>
                    </View>
                    {(!scorecardData?.innings?.[activeInningsTab]?.batting || scorecardData.innings[activeInningsTab].batting.length === 0) ? (
                      <View style={{ padding: 20, alignItems: 'center' }}>
                        <Text style={{ color: '#64748b', fontSize: 13 }}>No batting scorecard available for this innings yet.</Text>
                      </View>
                    ) : (
                      scorecardData.innings[activeInningsTab].batting.map((b: any, idx: number) => (
                        <View key={idx} style={styles.tableBodyRow}>
                          <View style={{ flex: 2 }}>
                            <Text style={styles.batterNameText}>{b.batterName}</Text>
                            <Text style={styles.dismissalText}>{b.dismissal || 'not out'}</Text>
                          </View>
                          <Text style={[styles.tableBodyCell, { fontWeight: '800', color: '#0f172a' }]}>{b.runs}</Text>
                          <Text style={styles.tableBodyCell}>{b.balls}</Text>
                          <Text style={styles.tableBodyCell}>{b.fours}</Text>
                          <Text style={styles.tableBodyCell}>{b.sixes}</Text>
                          <Text style={styles.tableBodyCell}>{b.strikeRate || ((b.runs / (b.balls || 1)) * 100).toFixed(1)}</Text>
                        </View>
                      ))
                    )}
                  </View>
                </View>
              </ScrollView>
            )}

            <View style={styles.modalActionButtonsRow}>
              <TouchableOpacity
                style={styles.btnModalCancel}
                onPress={() => setSelectedScorecardMatchId(null)}
              >
                <Text style={styles.btnModalCancelText}>Close Scorecard</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Logout Confirmation Modal */}
      <Modal
        visible={logoutModalOpen}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setLogoutModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCardContainer, { maxWidth: 400 }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalMainTitle}>Confirm Logout</Text>
              <TouchableOpacity onPress={() => setLogoutModalOpen(false)}>
                  <CloseIcon size={18} color="#64748b" />
              </TouchableOpacity>
            </View>
            <View style={{ padding: 18 }}>
              <Text style={{ color: '#334155', fontSize: 14, lineHeight: 20 }}>
                Are you sure you want to end your player session? You can log back in at any time with your credentials.
              </Text>
            </View>
            <View style={styles.modalActionButtonsRow}>
              <TouchableOpacity
                style={styles.btnModalCancel}
                onPress={() => setLogoutModalOpen(false)}
              >
                <Text style={styles.btnModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnModalSave, { backgroundColor: '#ef4444' }]}
                onPress={handleLogout}
              >
                <Text style={[styles.btnModalSaveText, { color: '#ffffff' }]}>Log Out</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Squad Player Detail Modal with Full Photo Preview */}
      <Modal
        visible={!!selectedSquadPlayer}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setSelectedSquadPlayer(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCardContainer, { maxWidth: 420 }]}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalMainTitle}>Squad Player Profile</Text>
                <Text style={styles.modalSubTitle}>{teamInfo?.name || playerTeam}</Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedSquadPlayer(null)}>
                  <CloseIcon size={18} color="#64748b" />
              </TouchableOpacity>
            </View>

            {selectedSquadPlayer && (
              <View style={{ padding: 20, alignItems: 'center' }}>
                <View style={styles.squadModalAvatarFrame}>
                  {selectedSquadPlayer.resolvedPhoto ? (
                    <Image
                      source={{ uri: selectedSquadPlayer.resolvedPhoto }}
                      style={styles.squadModalAvatarImg}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.squadModalAvatarPlaceholder}>
                      <Text style={styles.squadModalAvatarInitial}>
                        {selectedSquadPlayer.name ? selectedSquadPlayer.name.charAt(0).toUpperCase() : 'P'}
                      </Text>
                    </View>
                  )}
                  <View style={styles.squadModalJerseyBadge}>
                    <Text style={styles.squadModalJerseyText}>#{selectedSquadPlayer.jerseyNumber ?? '-'}</Text>
                  </View>
                </View>

                <Text style={styles.squadModalPlayerName}>{selectedSquadPlayer.name}</Text>
                <Text style={styles.squadModalPlayerRole}>
                  {selectedSquadPlayer.role || 'Player'}{selectedSquadPlayer.battingStyle ? ` • ${selectedSquadPlayer.battingStyle}` : ''}
                </Text>

                <View style={styles.squadModalDetailsCard}>
                  <View style={styles.squadModalDetailRow}>
                    <Text style={styles.squadModalDetailLabel}>Jersey Number</Text>
                    <Text style={styles.squadModalDetailVal}>#{selectedSquadPlayer.jerseyNumber ?? '-'}</Text>
                  </View>
                  <View style={styles.squadModalDetailRow}>
                    <Text style={styles.squadModalDetailLabel}>Playing Role</Text>
                    <Text style={styles.squadModalDetailVal}>{selectedSquadPlayer.role || '-'}</Text>
                  </View>
                  <View style={styles.squadModalDetailRow}>
                    <Text style={styles.squadModalDetailLabel}>Batting Style</Text>
                    <Text style={styles.squadModalDetailVal}>{selectedSquadPlayer.battingStyle || '-'}</Text>
                  </View>
                  <View style={styles.squadModalDetailRow}>
                    <Text style={styles.squadModalDetailLabel}>Bowling Style</Text>
                    <Text style={styles.squadModalDetailVal}>{selectedSquadPlayer.bowlingStyle || '-'}</Text>
                  </View>
                  {selectedSquadPlayer.email ? (
                    <View style={styles.squadModalDetailRow}>
                      <Text style={styles.squadModalDetailLabel}>Email</Text>
                      <Text style={styles.squadModalDetailVal}>{selectedSquadPlayer.email}</Text>
                    </View>
                  ) : null}
                  <View style={[styles.squadModalDetailRow, { borderBottomWidth: 0 }]}>
                    <Text style={styles.squadModalDetailLabel}>Status</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><CheckIcon size={12} color="#16a34a" /><Text style={[styles.squadModalDetailVal, { color: '#16a34a' }]}>Verified &amp; Approved</Text></View>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.squadModalCloseBtn}
                  onPress={() => setSelectedSquadPlayer(null)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.squadModalCloseBtnText}>Close</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Profile Photo Interactive Crop Modal */}
      <Modal
        visible={isCropModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={handleCloseCropModal}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCardContainer, { maxWidth: 440, padding: 0, overflow: 'hidden' }]}>
            {/* Header */}
            <View style={styles.cropModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.cropIconBadge}>
                  <Ionicons name="crop-outline" size={17} color="#b45309" />
                </View>
                <View>
                  <Text style={styles.modalMainTitle}>Crop Profile Photo</Text>
                  <Text style={styles.modalSubTitle}>Pan, zoom &amp; fit photo inside circular frame</Text>
                </View>
              </View>
              <TouchableOpacity onPress={handleCloseCropModal} style={{ padding: 4 }} activeOpacity={0.7}>
                <CloseIcon size={18} color="#64748b" />
              </TouchableOpacity>
            </View>

            {/* Viewport Frame */}
            <View style={styles.cropViewportWrapper}>
              <View
                style={styles.cropContainer}
                {...(Platform.OS !== 'web' ? panResponder.panHandlers : {})}
              >
                {/* Scaled & Positioned Image */}
                {rawImageToCrop ? (
                  <View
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
                    />
                  </View>
                ) : null}

                {/* Dark Outer Cutout Mask */}
                <View style={styles.cropOverlayDarkCutout} pointerEvents="none" />

                {/* Circular Boundary with Dashed Amber Border & Alignment Grids */}
                <View style={styles.cropCircleBorder} pointerEvents="none">
                  <View style={styles.cropGridH1} />
                  <View style={styles.cropGridH2} />
                  <View style={styles.cropGridV1} />
                  <View style={styles.cropGridV2} />
                </View>

                {/* Drag Hint Badge */}
                <View style={styles.cropDragHintBadge} pointerEvents="none">
                  <Ionicons name="move-outline" size={12} color="#ffffff" />
                  <Text style={styles.cropDragHintText}>Drag photo to adjust position</Text>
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

              {/* Row 2: Precision Nudge Buttons */}
              <View style={styles.cropNudgeRow}>
                <Text style={styles.cropControlLabel}>Nudge</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TouchableOpacity
                    style={styles.cropMiniBtn}
                    onPress={() => setCropPan(p => ({ ...p, x: p.x - 15 }))}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="arrow-back-outline" size={14} color="#334155" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.cropMiniBtn}
                    onPress={() => setCropPan(p => ({ ...p, y: p.y - 15 }))}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="arrow-up-outline" size={14} color="#334155" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.cropMiniBtn}
                    onPress={() => setCropPan(p => ({ ...p, y: p.y + 15 }))}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="arrow-down-outline" size={14} color="#334155" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.cropMiniBtn}
                    onPress={() => setCropPan(p => ({ ...p, x: p.x + 15 }))}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="arrow-forward-outline" size={14} color="#334155" />
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* Bottom Actions */}
            <View style={styles.cropModalFooter}>
              <TouchableOpacity
                style={styles.btnModalCancel}
                onPress={handleCloseCropModal}
                activeOpacity={0.8}
              >
                <Text style={styles.btnModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnCropApply}
                onPress={handleApplyCrop}
                disabled={isCropping}
                activeOpacity={0.85}
              >
                {isCropping ? (
                  <ActivityIndicator size="small" color="#020612" />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <CheckIcon size={14} color="#020612" />
                    <Text style={styles.btnCropApplyText}>Apply &amp; Save Photo</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// STYLES: Pure Light Theme with scroll fix applied
// ─────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  // FIX 1: rootContainer — position:fixed on web traps the full viewport, no page scroll
  rootContainer: {
    flex: 1,
    backgroundColor: '#f6f2e9',
    ...(Platform.OS === 'web'
      ? ({
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        } as any)
      : { height: '100%', width: '100%', overflow: 'hidden' })
  },

  // 1. TOP HEADER BAR — white/cream Overview shell, 1px #E9E4D2 border
  topHeaderBar: {
    width: '100%',
    backgroundColor: OVERVIEW_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: OVERVIEW_COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexWrap: 'nowrap',
    gap: 8,
    zIndex: 100,
    flexShrink: 0
  },
  mobileHamburgerBtn: {
    padding: 8,
    marginRight: 8,
    borderRadius: 8,
    backgroundColor: OVERVIEW_COLORS.pageBg,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border
  },
  mobileHamburgerText: {
    color: OVERVIEW_COLORS.ink,
    fontSize: 18,
    fontWeight: '700'
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1
  },
  brandLogo: {
    width: 44,
    height: 44
  },
  brandTitleMain: {
    color: OVERVIEW_COLORS.ink,
    fontSize: 14,
    fontWeight: '700',
    fontFamily: OVERVIEW_FONTS.heading,
    letterSpacing: 0.5
  },
  brandTitleSub: {
    color: OVERVIEW_COLORS.grey,
    fontSize: 10.5,
    fontWeight: '600',
    fontFamily: OVERVIEW_FONTS.body,
    letterSpacing: 0.3
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  userBadgePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: OVERVIEW_COLORS.pageBg,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border
  },
  userBadgePillText: {
    color: OVERVIEW_COLORS.ink,
    fontSize: 11.5,
    fontWeight: '600',
    fontFamily: OVERVIEW_FONTS.body
  },
  exitBtnPill: {
    backgroundColor: OVERVIEW_COLORS.surface,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8
  },
  exitBtnPillText: {
    color: OVERVIEW_COLORS.red,
    fontSize: 12,
    fontWeight: '700',
    fontFamily: OVERVIEW_FONTS.body
  },
  headerAvatarBtn: {
    borderRadius: 19
  },
  headerAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: OVERVIEW_COLORS.accentSoft,
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  headerAvatarText: {
    color: OVERVIEW_COLORS.accentDarkText,
    fontSize: 16,
    fontWeight: '700',
    fontFamily: OVERVIEW_FONTS.heading
  },
  exitBtnIconOnly: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: OVERVIEW_COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: OVERVIEW_COLORS.border
  },

  // FIX 2: layoutRoot — flex row, fills all remaining height below header area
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

  // FIX 3: mainColumn — flex column; header + scroll area stacked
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

  // FIX 4: rightContentScrollView — flex:1, ONLY this element scrolls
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
  contentSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 18,
    paddingVertical: 12,
    marginBottom: 16,
    flexWrap: 'wrap',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    elevation: 1
  },
  contentSectionHeaderLeft: {
    flex: 1,
    minWidth: 180
  },
  contentSectionHeaderTitle: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '900'
  },
  contentSectionHeaderSub: {
    color: '#64748b',
    fontSize: 11.5,
    marginTop: 2
  },
  refreshPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  refreshPillBtnText: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '700'
  },

  errorBannerBox: {
    backgroundColor: '#fee2e2',
    borderColor: '#ef4444',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  errorBannerText: {
    color: '#b91c1c',
    fontSize: 13,
    fontWeight: '600'
  },
  retryBtnText: {
    color: '#dc2626',
    fontWeight: '800',
    textDecorationLine: 'underline'
  },

  loadingContainer: {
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

  highlightCardsRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 16,
    flexWrap: 'wrap'
  },
  navyStatCard: {
    flex: 1,
    minWidth: 260,
    backgroundColor: '#0a1432',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(254, 215, 102, 0.45)',
    padding: 20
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
    fontWeight: '800'
  },
  statCardSubtitle: {
    color: 'rgba(180, 196, 230, 0.75)',
    fontSize: 12,
    lineHeight: 18,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(254, 215, 102, 0.15)',
    paddingBottom: 12,
    marginBottom: 14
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
    fontSize: 13,
    fontWeight: '600'
  },
  pillCount: {
    fontSize: 20,
    fontWeight: '900'
  },

  donutCardAlign: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  donutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14
  },
  donutWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 10
  },
  donutOuterRing: {
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center'
  },
  donutHole: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: '#071026',
    borderWidth: 2,
    borderColor: 'rgba(59, 130, 246, 0.3)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  donutNumber: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: '900',
    lineHeight: 34
  },
  donutUnitLabel: {
    color: 'rgba(147, 197, 253, 0.9)',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: 2
  },
  donutLegendRow: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 16,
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

  toolbarCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12
  },
  searchBox: {
    flex: 1,
    minWidth: 160,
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
    marginRight: 6
  },
  searchInput: {
    flex: 1,
    height: 38,
    color: '#0f172a',
    fontSize: 13
  },
  filterPillsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap'
  },
  filterStatusLabel: {
    color: '#64748b',
    fontSize: 12.5,
    fontWeight: '600',
    marginRight: 4
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  filterPillActive: {
    backgroundColor: '#0a1432',
    borderColor: '#d4af37'
  },
  filterPillText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '600'
  },
  filterPillTextActive: {
    color: '#f59e0b',
    fontWeight: '800'
  },

  whiteItemCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderLeftWidth: 4,
    borderLeftColor: '#10b981',
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.05,
    elevation: 2
  },
  cardApprovedBorder: {
    borderLeftColor: '#10b981'
  },
  itemCardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12
  },
  itemTitleGroup: {
    flex: 1,
    minWidth: 180
  },
  itemTitleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap'
  },
  itemNameText: {
    color: '#0f172a',
    fontSize: 18,
    fontWeight: '900'
  },
  badgeConfirmed: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 3
  },
  badgeConfirmedText: {
    color: '#15803d',
    fontSize: 11,
    fontWeight: '800'
  },
  badgeBlue: {
    backgroundColor: '#dbeafe',
    borderWidth: 1,
    borderColor: '#93c5fd',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 3
  },
  badgeBlueText: {
    color: '#1d4ed8',
    fontSize: 11,
    fontWeight: '800'
  },
  badgeGold: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 3
  },
  badgeGoldText: {
    color: '#b45309',
    fontSize: 11,
    fontWeight: '800'
  },
  itemIdGradeText: {
    color: '#b45309',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center'
  },
  btnActionView: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#f59e0b',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6
  },
  btnActionViewText: {
    color: '#b45309',
    fontSize: 12,
    fontWeight: '700'
  },
  btnActionEdit: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#3b82f6',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6
  },
  btnActionEditText: {
    color: '#1d4ed8',
    fontSize: 12,
    fontWeight: '700'
  },
  metaDetailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9'
  },
  metaCol: {
    flex: 1,
    minWidth: 140
  },
  metaLabel: {
    color: '#64748b',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 3
  },
  metaValue: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '700'
  },

  matchTeamsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 12,
    marginVertical: 10
  },
  matchTeamSide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
    paddingHorizontal: 4
  },
  matchTeamTitle: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
    maxWidth: '100%'
  },
  matchScoreText: {
    color: '#b45309',
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'center'
  },
  vsCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#071026',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 4,
    flexShrink: 0
  },
  vsCircleText: {
    color: '#f59e0b',
    fontSize: 10,
    fontWeight: '900'
  },
  matchCardTournament: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '800'
  },
  matchCardLocation: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 2
  },
  badgeBase: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1
  },
  badgeBaseText: {
    fontSize: 11,
    fontWeight: '800'
  },
  badgeScheduled: {
    backgroundColor: '#eff6ff',
    borderColor: '#93c5fd'
  },
  badgeScheduledText: {
    color: '#2563eb',
    fontSize: 11,
    fontWeight: '800'
  },
  badgeLive: {
    backgroundColor: '#fef2f2',
    borderColor: '#fca5a5'
  },
  badgeLiveText: {
    color: '#dc2626',
    fontSize: 11,
    fontWeight: '800'
  },
  badgeCompleted: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0'
  },
  badgeCompletedText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '800'
  },
  resultBannerBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    padding: 8,
    borderRadius: 6,
    marginBottom: 10,
    alignItems: 'center'
  },
  resultBannerText: {
    color: '#15803d',
    fontSize: 12,
    fontWeight: '700'
  },

  noticeTitleBold: {
    color: '#0f172a',
    fontSize: 14.5,
    fontWeight: '800',
    marginTop: 6,
    marginBottom: 4
  },
  noticeBodyText: {
    color: '#475569',
    fontSize: 13,
    lineHeight: 18
  },

  cardHeaderTitle: {
    color: '#0f172a',
    fontSize: 17,
    fontWeight: '800',
    flexShrink: 1
  },
  cardHeaderSubtitle: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 2,
    flexShrink: 1
  },
  profileDetailsGrid: {
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9'
  },
  profileRowItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    gap: 8
  },
  profileKey: {
    color: '#64748b',
    fontSize: 12.5,
    fontWeight: '600',
    width: 110,
    flexShrink: 0
  },
  profileVal: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
    ...(Platform.OS === 'web' ? ({ wordBreak: 'break-all' } as any) : {})
  },
  securityExplanation: {
    color: '#475569',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8
  },

  teamStatsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
    flexWrap: 'wrap'
  },
  teamStatBox: {
    flex: 1,
    minWidth: 80,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
    alignItems: 'center'
  },
  teamStatNum: {
    color: '#0f172a',
    fontSize: 18,
    fontWeight: '900'
  },
  teamStatLbl: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 2,
    fontWeight: '600'
  },
  squadRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  squadRowActive: {
    backgroundColor: '#fffbeb',
    borderRadius: 6
  },
  squadJerseyCircle: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#071026',
    alignItems: 'center',
    justifyContent: 'center'
  },
  squadJerseyNum: {
    color: '#f59e0b',
    fontSize: 12,
    fontWeight: '800'
  },
  squadMemberName: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '700'
  },
  youPillBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4
  },
  youPillBadgeText: {
    color: '#b45309',
    fontSize: 9.5,
    fontWeight: '900'
  },
  squadMemberRole: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 2
  },
  verifiedCheckPill: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6
  },
  verifiedCheckText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '700'
  },

  statsGridRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14
  },
  statMetricCard: {
    flex: 1,
    minWidth: 100,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
    alignItems: 'center'
  },
  statMetricValue: {
    color: '#0f172a',
    fontSize: 20,
    fontWeight: '900'
  },
  statMetricLabel: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3
  },

  notifRowItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  notifIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#fffbeb',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#fde68a'
  },
  notifItemTitle: {
    color: '#0f172a',
    fontSize: 13.5,
    fontWeight: '800'
  },
  notifItemDate: {
    color: '#64748b',
    fontSize: 11
  },
  notifItemMessage: {
    color: '#475569',
    fontSize: 12.5,
    marginTop: 4,
    lineHeight: 18
  },

  emptyCardBox: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 36,
    alignItems: 'center'
  },
  emptyCardTitle: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4
  },
  emptyCardSub: {
    color: '#64748b',
    fontSize: 13
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 18, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  modalCardContainer: {
    width: '100%',
    maxWidth: 580,
    maxHeight: '92%',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    elevation: 6
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0'
  },
  modalMainTitle: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '800'
  },
  modalSubTitle: {
    color: '#64748b',
    fontSize: 11.5,
    marginTop: 2
  },
  formGroup: {
    marginBottom: 14
  },
  formLabel: {
    color: '#334155',
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 6
  },
  formInput: {
    height: 42,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 12,
    fontSize: 13,
    color: '#0f172a'
  },
  formInputError: {
    borderColor: '#ef4444',
    borderWidth: 1.5,
    backgroundColor: '#fff5f5'
  },
  editFieldErrorText: {
    color: '#dc2626',
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 4
  },
  modalActionButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    padding: 14,
    backgroundColor: '#f8fafc',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0'
  },
  btnModalCancel: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff'
  },
  btnModalCancelText: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '700'
  },
  btnModalSave: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#d4af37'
  },
  btnModalSaveText: {
    color: '#081225',
    fontSize: 13,
    fontWeight: '800'
  },
  feedbackBannerBox: {
    padding: 10,
    marginHorizontal: 18,
    marginTop: 10,
    borderRadius: 6
  },
  feedbackSuccess: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac'
  },
  feedbackError: {
    backgroundColor: '#fee2e2',
    borderWidth: 1,
    borderColor: '#fca5a5'
  },
  feedbackBannerText: {
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
    color: '#0f172a'
  },

  scorecardMatchBanner: {
    backgroundColor: '#f8fafc',
    padding: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
    alignItems: 'center'
  },
  scorecardBannerTournament: {
    color: '#b45309',
    fontSize: 11.5,
    fontWeight: '800'
  },
  scorecardBannerTeams: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '900',
    marginVertical: 4
  },
  scorecardBannerVenue: {
    color: '#64748b',
    fontSize: 12
  },
  scorecardBannerResultText: {
    color: '#15803d',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 6
  },
  inningsTabBar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12
  },
  inningsTabBtn: {
    flex: 1,
    backgroundColor: '#f8fafc',
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  inningsTabBtnActive: {
    backgroundColor: '#0a1432',
    borderColor: '#d4af37'
  },
  inningsTabBtnText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700'
  },
  inningsTabBtnTextActive: {
    color: '#f59e0b',
    fontWeight: '800'
  },
  inningsContentBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12
  },
  inningsHeaderTitle: {
    color: '#0f172a',
    fontSize: 13.5,
    fontWeight: '800',
    marginBottom: 10
  },
  tableBox: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    backgroundColor: '#ffffff'
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0'
  },
  tableHeadCell: {
    flex: 1,
    color: '#475569',
    fontSize: 11,
    fontWeight: '800'
  },
  tableBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  batterNameText: {
    color: '#0f172a',
    fontSize: 12.5,
    fontWeight: '700'
  },
  dismissalText: {
    color: '#64748b',
    fontSize: 10.5
  },
  tableBodyCell: {
    flex: 1,
    color: '#334155',
    fontSize: 12
  },

  // Achievement Patches & Performance Points Styles
  patchesCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    flexWrap: 'wrap',
    gap: 8
  },
  tierBadgeGoldSmall: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderColor: '#f59e0b',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 14
  },
  tierBadgeGoldSmallText: {
    color: '#b45309',
    fontSize: 11,
    fontWeight: '800'
  },
  pointsBanner: {
    backgroundColor: '#0a1432',
    borderRadius: 10,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.4)'
  },
  pointsBannerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10
  },
  pointsBigText: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 0.5
  },
  pointsSubText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2
  },
  tierBadgeGold: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderColor: '#f59e0b',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20
  },
  tierBadgeGoldText: {
    color: '#fde68a',
    fontSize: 11.5,
    fontWeight: '800'
  },
  progressBarBg: {
    height: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 6
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#f59e0b',
    borderRadius: 4
  },
  pointsProgressSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  pointsProgressSubText: {
    color: '#94a3b8',
    fontSize: 10.5,
    fontWeight: '600'
  },
  patchesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  patchItemCard: {
    width: '48.5%',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12
  },
  patchItemUnlocked: {
    backgroundColor: '#fefce8',
    borderColor: '#f59e0b'
  },
  patchHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8
  },
  patchIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  patchIconBoxUnlocked: {
    backgroundColor: '#fef3c7',
    borderColor: '#f59e0b'
  },
  patchBadgePill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10
  },
  patchBadgePillUnlocked: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac'
  },
  patchBadgePillUnlockedText: {
    color: '#166534',
    fontSize: 9.5,
    fontWeight: '800'
  },
  patchBadgePillLocked: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  patchBadgePillLockedText: {
    color: '#64748b',
    fontSize: 9.5,
    fontWeight: '700'
  },
  patchTitle: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 3
  },
  patchCriteria: {
    color: '#64748b',
    fontSize: 11,
    lineHeight: 15,
    marginBottom: 8
  },
  patchProgressBarBg: {
    height: 5,
    backgroundColor: '#e2e8f0',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 4
  },
  patchProgressBarFill: {
    height: '100%',
    backgroundColor: '#3b82f6',
    borderRadius: 3
  },
  patchProgressText: {
    color: '#475569',
    fontSize: 10,
    fontWeight: '700'
  },
  patchTierPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1
  },
  patchTierPillText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3
  },
  achievedBox: {
    backgroundColor: 'rgba(22, 163, 74, 0.08)',
    borderRadius: 6,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: 'rgba(22, 163, 74, 0.25)',
    marginTop: 6
  },
  achievedBoxText: {
    fontSize: 10.5,
    color: '#15803d',
    fontWeight: '800'
  },
  sealCircleBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#f59e0b'
  },

  // MODULE 4: CAREER PERFORMANCE & MATCH FORM RATINGS STYLES
  ratingsCardContainer: {
    backgroundColor: '#0c1840',
    borderRadius: 14,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(212, 175, 55, 0.4)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4
  },
  ratingsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    marginBottom: 16,
    flexWrap: 'wrap',
    gap: 10
  },
  ratingsCardTitle: {
    color: '#f59e0b',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.6
  },
  ratingsCardSubtitle: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2
  },
  confidenceBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1
  },
  confidenceEstablished: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: '#10b981'
  },
  confidenceDeveloping: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderColor: '#f59e0b'
  },
  confidenceProvisional: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderColor: '#38bdf8'
  },
  confidenceBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#f8fafc',
    letterSpacing: 0.5
  },
  ratingsGridRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginBottom: 16
  },
  overallRatingHeroCard: {
    flex: 1,
    minWidth: 180,
    backgroundColor: '#071026',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.3)',
    justifyContent: 'center',
    alignItems: 'center'
  },
  overallRatingLabel: {
    color: '#d4af37',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8
  },
  overallRatingValue: {
    color: '#fde047',
    fontSize: 36,
    fontWeight: '900',
    textShadowColor: 'rgba(245, 158, 11, 0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8
  },
  overallRatingMax: {
    color: '#94a3b8',
    fontSize: 16,
    fontWeight: '700'
  },
  overallRatingMatches: {
    color: '#64748b',
    fontSize: 10.5,
    fontWeight: '600',
    textAlign: 'center'
  },
  formatRatingCol: {
    flex: 1.2,
    minWidth: 200,
    gap: 8,
    justifyContent: 'center'
  },
  formatRatingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)'
  },
  formatBadgeT20: {
    backgroundColor: '#3b82f6',
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 6
  },
  formatBadgeODI: {
    backgroundColor: '#10b981',
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 6
  },
  formatBadgeMD: {
    backgroundColor: '#8b5cf6',
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 6
  },
  formatMatchesText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600'
  },
  formatScoreText: {
    color: '#fbbf24',
    fontSize: 13,
    fontWeight: '800'
  },
  disciplineCol: {
    flex: 1.2,
    minWidth: 200,
    gap: 8,
    justifyContent: 'center'
  },
  disciplineItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)'
  },
  disciplineLabel: {
    color: '#cbd5e1',
    fontSize: 11,
    fontWeight: '700'
  },
  disciplineScore: {
    color: '#fde047',
    fontSize: 12.5,
    fontWeight: '800'
  },
  formSectionBox: {
    backgroundColor: '#071026',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)'
  },
  formHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    flexWrap: 'wrap',
    gap: 8
  },
  formTitle: {
    color: '#e2e8f0',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginRight: 10
  },
  trendPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12
  },
  trendImproving: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)'
  },
  trendDeclining: {
    backgroundColor: 'rgba(239, 68, 68, 0.18)'
  },
  trendSteady: {
    backgroundColor: 'rgba(148, 163, 184, 0.15)'
  },
  trendText: {
    color: '#38bdf8',
    fontSize: 10,
    fontWeight: '800'
  },
  formToggleGroup: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 8,
    padding: 2
  },
  formToggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6
  },
  formToggleBtnActive: {
    backgroundColor: '#f59e0b'
  },
  formToggleText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700'
  },
  formToggleTextActive: {
    color: '#0e184e',
    fontWeight: '900'
  },
  formMatchesScroll: {
    flexDirection: 'row'
  },
  formMatchCard: {
    width: 145,
    backgroundColor: '#0f172a',
    borderRadius: 10,
    padding: 10,
    marginRight: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)'
  },
  formMatchCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4
  },
  formMatchTournament: {
    color: '#cbd5e1',
    fontSize: 11,
    fontWeight: '700',
    flex: 1
  },
  formMatchRating: {
    color: '#f59e0b',
    fontSize: 11,
    fontWeight: '800',
    marginLeft: 4
  },
  formMatchDate: {
    color: '#64748b',
    fontSize: 9.5,
    fontWeight: '600',
    marginBottom: 8
  },
  formChipsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 6
  },
  scoreChip: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6
  },
  chipGold: {
    backgroundColor: 'rgba(234, 179, 8, 0.25)',
    borderWidth: 1,
    borderColor: '#eab308'
  },
  chipGreen: {
    backgroundColor: 'rgba(34, 197, 94, 0.2)',
    borderWidth: 1,
    borderColor: '#22c55e'
  },
  chipRed: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1,
    borderColor: '#ef4444'
  },
  chipNeutral: {
    backgroundColor: 'rgba(148, 163, 184, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.3)'
  },
  scoreChipText: {
    color: '#f8fafc',
    fontSize: 10,
    fontWeight: '800'
  },
  formFieldingText: {
    color: '#a5b4fc',
    fontSize: 9.5,
    fontWeight: '600',
    marginBottom: 6
  },
  formTapScorecardText: {
    color: '#38bdf8',
    fontSize: 9.5,
    fontWeight: '700',
    textAlign: 'right'
  },
  noFormBox: {
    padding: 16,
    alignItems: 'center'
  },
  noFormDataText: {
    color: '#64748b',
    fontSize: 11,
    fontStyle: 'italic',
    textAlign: 'center'
  },
  photoPreviewCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#071026',
    borderWidth: 2,
    borderColor: '#d4af37',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  photoPreviewInitial: {
    color: '#f59e0b',
    fontSize: 24,
    fontWeight: '900'
  },
  btnPickPhoto: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#3b82f6',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center'
  },
  btnPickPhotoText: {
    color: '#1d4ed8',
    fontSize: 12,
    fontWeight: '700'
  },
  btnCameraPhoto: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#10b981',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center'
  },
  btnCameraPhotoText: {
    color: '#065f46',
    fontSize: 12,
    fontWeight: '700'
  },
  profileAvatarCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  profileAvatarLargeFrame: {
    position: 'relative',
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: '#071026',
    borderWidth: 2.5,
    borderColor: '#d4af37',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible'
  },
  profileAvatarLargeImg: {
    width: 69,
    height: 69,
    borderRadius: 34.5
  },
  profileAvatarLargePlaceholder: {
    width: 69,
    height: 69,
    borderRadius: 34.5,
    backgroundColor: '#071026',
    alignItems: 'center',
    justifyContent: 'center'
  },
  profileAvatarLargeText: {
    color: '#f59e0b',
    fontSize: 28,
    fontWeight: '900'
  },
  avatarEditPillBadge: {
    position: 'absolute',
    bottom: -6,
    alignSelf: 'center',
    backgroundColor: '#020612',
    borderWidth: 1,
    borderColor: '#d4af37',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2
  },
  avatarEditPillText: {
    color: '#f59e0b',
    fontSize: 10,
    fontWeight: '700'
  },
  profileAvatarName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a'
  },
  jerseyPillBadge: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#93c5fd',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12
  },
  jerseyPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1d4ed8'
  },
  profileAvatarSub: {
    fontSize: 13,
    color: '#475569',
    marginTop: 2,
    fontWeight: '600'
  },
  profileAvatarFedId: {
    fontSize: 11.5,
    color: '#94a3b8',
    marginTop: 2,
    fontWeight: '500'
  },
  squadAvatarContainer: {
    position: 'relative',
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center'
  },
  squadPhotoImg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#d4af37',
    backgroundColor: '#071026'
  },
  squadAvatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#071026',
    borderWidth: 1.5,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center'
  },
  squadAvatarInitial: {
    color: '#f59e0b',
    fontSize: 16,
    fontWeight: '800'
  },
  squadJerseyMiniBadge: {
    position: 'absolute',
    bottom: -3,
    right: -4,
    backgroundColor: '#020612',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    minWidth: 18,
    alignItems: 'center',
    justifyContent: 'center'
  },
  squadJerseyMiniText: {
    color: '#f59e0b',
    fontSize: 9,
    fontWeight: '900'
  },
  hasPhotoIndicatorBadge: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4
  },
  hasPhotoIndicatorText: {
    color: '#059669',
    fontSize: 9,
    fontWeight: '800'
  },
  squadModalAvatarFrame: {
    position: 'relative',
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 3,
    borderColor: '#d4af37',
    backgroundColor: '#071026',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12
  },
  squadModalAvatarImg: {
    width: 104,
    height: 104,
    borderRadius: 52
  },
  squadModalAvatarPlaceholder: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: '#071026',
    alignItems: 'center',
    justifyContent: 'center'
  },
  squadModalAvatarInitial: {
    color: '#f59e0b',
    fontSize: 44,
    fontWeight: '900'
  },
  squadModalJerseyBadge: {
    position: 'absolute',
    bottom: -2,
    alignSelf: 'center',
    backgroundColor: '#020612',
    borderWidth: 1.5,
    borderColor: '#f5c43d',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  squadModalJerseyText: {
    color: '#f5c43d',
    fontSize: 11,
    fontWeight: '900'
  },
  squadModalPlayerName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 2
  },
  squadModalPlayerRole: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
    marginBottom: 16
  },
  squadModalDetailsCard: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 16
  },
  squadModalDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0'
  },
  squadModalDetailLabel: {
    fontSize: 12.5,
    color: '#64748b',
    fontWeight: '600'
  },
  squadModalDetailVal: {
    fontSize: 13,
    color: '#0f172a',
    fontWeight: '700'
  },
  squadModalCloseBtn: {
    backgroundColor: '#071026',
    paddingVertical: 10,
    paddingHorizontal: 32,
    borderRadius: 8,
    width: '100%',
    alignItems: 'center'
  },
  squadModalCloseBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700'
  },
  // Photo Crop Modal Styles
  cropModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    backgroundColor: '#ffffff'
  },
  cropIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#fde68a'
  },
  cropViewportWrapper: {
    backgroundColor: '#071026',
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center'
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
    left: -90,
    top: -90,
    width: 440,
    height: 440,
    borderRadius: 220,
    borderWidth: 100,
    borderColor: 'rgba(7, 16, 38, 0.72)'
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
    borderStyle: 'dashed'
  },
  cropGridH1: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '33.3%',
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)'
  },
  cropGridH2: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '66.6%',
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)'
  },
  cropGridV1: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '33.3%',
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)'
  },
  cropGridV2: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '66.6%',
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)'
  },
  cropDragHintBadge: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)'
  },
  cropDragHintText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: '600'
  },
  cropControlsContainer: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    gap: 12
  },
  cropControlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  cropNudgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f8fafc'
  },
  cropControlLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.5
  },
  cropZoomButtonGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden'
  },
  cropZoomValueText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0f172a',
    paddingHorizontal: 10,
    minWidth: 46,
    textAlign: 'center'
  },
  cropMiniBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  cropToolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#fef3c7',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#fde68a'
  },
  cropToolBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#b45309'
  },
  cropModalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: '#f8fafc',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0'
  },
  btnCropApply: {
    backgroundColor: '#d4af37',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    shadowColor: '#d4af37',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 2
  },
  btnCropApplyText: {
    color: '#020612',
    fontSize: 13,
    fontWeight: '800'
  }
});
