/**
 * mobile_frontend/screens/Home.tsx
 *
 * Pure React Native Home Screen for Cricket Federation of Virudhunagar District (CFVD).
 * Recreates the complete visual design, structure, colors, gradients, typography,
 * sections, cards, tables, and interactivity of bundled.html WITHOUT any <iframe> or WebView.
 */

import React, { useState, useRef, useEffect } from 'react';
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
  Dimensions,
  Animated,
  ActivityIndicator,
  Alert,
  Linking,
  useWindowDimensions,
  ViewStyle,
  DimensionValue,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { io } from 'socket.io-client';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppNavigation } from '../src/navigation/AppNavigator';
import { ScorerApi, PlayerApi, getCurrentUser, setCurrentUser, setAuthToken, logoutAndClearAllSessions, SOCKET_URL, API_URL, resolveImageUrl } from '../src/services/api';
import { HomePopupConfig, resolveHomePopupImageSource } from '../src/utils/homePopupAssets';
import { getStoredAdminToken, getStoredAdminUser } from '../src/admin/services/adminApi';
import { MatchHighlightsBanner } from '../src/components/common/MatchHighlightsBanner';
import {
  bsColors,
  bsButtons,
  bsAlert,
} from '../src/styles/bootstrapTheme';
import UmpireSignalOverlay, { UmpireSignalEvent, UmpireSignalsGalleryModal } from '../src/components/common/UmpireSignalOverlay';
import Header from '../src/layouts/Header';
import BroadcastLiveBallAction from '../src/components/common/BroadcastLiveBallAction';
import { VPLEventBanner, VPLSoundControls } from '../src/components/common/VPLEventBanner';
import { mapBallToEvents, normalizeExtraType, normalizeDismissal } from '../src/utils/vplEventMapper';
import VideoPreloader from '../src/components/common/VideoPreloader';
import BootstrapPagination from '../src/components/common/BootstrapPagination';
import ChampionshipTreeRoadmap from '../src/components/portal/ChampionshipTreeRoadmap';
import { PORTAL_COLORS, WEB_FOCUS_RING_CSS } from '../src/theme/portalTheme';
import {
  HomeHeroSection,
  HomeLiveTickerBar,
  HomeMatchCentreSection,
  HomeTournamentsSection,
  HomePointsTableSection,
  HomeRecordsSection,
  HomeAcademySection,
  HomeFacilitiesSection,
  HomeCommitteeSection,
  HomeFooter,
} from './home/HomeSections';
import {
  Ionicons,
  MaterialCommunityIcons,
  FontAwesome5,
} from '@expo/vector-icons';

// ─── ASSET REFERENCES ──────────────────────────────────────────────────────────
const IMG_LOGO = require('../assets/logo_transparent.png');
const IMG_WATERMARK = require('../assets/watermark.png');
const IMG_STADIUM = require('../assets/stadium.jpg');
const IMG_BATSMAN = require('../assets/batsman.jpg');
const IMG_CHAMPIONS = require('../assets/champions.jpg');

// ─── DATA DEFINITIONS ─────────────────────────────────────────────────────────
import {
  TABLE_DATA,
  PERF_DATA,
  StandingsRow,
  DistrictPlayer,
  CollegeItem,
  INITIAL_COLLEGES,
  OFFICIALS_ROSTER,
} from './home/HomeStaticData';
import { styles } from './home/HomeStyles';

export default function HomeScreen() {
  const { navigate } = useAppNavigation();

  // Authentication Session State (JWT Bearer / Cookie)
  const [sessionUser, setSessionUser] = useState<any>(() => getCurrentUser());
  const [showIntroVideo, setShowIntroVideo] = useState<boolean>(false);
  const [headerCompacted, setHeaderCompacted] = useState<boolean>(false);

  // Inject shared Space Grotesk / Inter fonts, focus-visible ring & motion keyframes on web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const id = 'cfvd-portal-theme-css';
    if (document.getElementById(id)) return;
    const styleEl = document.createElement('style');
    styleEl.id = id;
    styleEl.textContent = WEB_FOCUS_RING_CSS;
    document.head.appendChild(styleEl);
  }, []);

  useEffect(() => {
    // 1. Check local session cache
    const cached = getCurrentUser();
    if (cached) {
      setSessionUser(cached);

      // 2. Validate session with backend /api/auth/me (validates Bearer token or HttpOnly Cookie)
      ScorerApi.getMe()
        .then((res: any) => {
          if (res && res.success && res.user) {
            const portalRole = cached?.portalRole && cached.portalRole !== 'ADMIN'
              ? cached.portalRole
              : res.user.role;
            const mergedUser = {
              ...res.user,
              role: portalRole,
              ...(cached?.portalRole ? { portalRole: cached.portalRole } : {})
            };
            setCurrentUser(mergedUser);
            setSessionUser(mergedUser);
          }
        })
        .catch(() => {
          // Unauthenticated or expired session
        });
    }
  }, []);

  const handleLogout = async () => {
    try {
      await logoutAndClearAllSessions();
    } catch (_e) { }
    setAuthToken(null);
    setCurrentUser(null);
    setSessionUser(null);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.href = '/';
    }
  };

  const handleNavigateToUserPortal = () => {
    if (!sessionUser) return;
    const role = (sessionUser.role || '').toUpperCase();
    if (role === 'ADMIN') {
      navigate('Admin', { user: sessionUser });
    } else if (role === 'SCORER') {
      navigate('Scorer', { user: sessionUser });
    } else if (role === 'UMPIRE') {
      navigate('Umpire', { user: sessionUser });
    } else if (role === 'PLAYER') {
      navigate('Player', { user: sessionUser, playerName: sessionUser.name });
    } else if (role === 'COACH' || role === 'TEAM') {
      navigate('Team', { user: sessionUser, teamName: sessionUser.teamName });
    } else {
      navigate('Login');
    }
  };

  // ─── ADMIN DEVELOPER EASTER EGG (STEALTH LOGO BALLS PATTERN) ────────────
  // Pattern: LEFT -> RIGHT -> LEFT -> RIGHT -> CENTER (Strictly 5 taps in order)
  const secretTapHistory = useRef<string[]>([]);
  const secretTimeoutRef = useRef<any>(null);
  const [emblemSequenceConfig, setEmblemSequenceConfig] = useState<{
    enabled: boolean;
    sequence: Array<'LEFT' | 'RIGHT' | 'CENTER'>;
  }>({
    enabled: true,
    sequence: ['LEFT', 'RIGHT', 'LEFT', 'RIGHT', 'CENTER']
  });

  useEffect(() => {
    let mounted = true;
    fetch(`${API_URL}/portal/emblem-sequence`)
      .then(r => r.json())
      .then(data => {
        if (mounted && data?.success && data.config) {
          setEmblemSequenceConfig({
            enabled: Boolean(data.config.enabled),
            sequence: Array.isArray(data.config.sequence) ? data.config.sequence : []
          });
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handleSecretBallTap = (ball: 'LEFT' | 'RIGHT' | 'CENTER') => {
    if (!emblemSequenceConfig.enabled || emblemSequenceConfig.sequence.length === 0) {
      return;
    }

    if (secretTimeoutRef.current) {
      clearTimeout(secretTimeoutRef.current);
    }

    const EXPECTED_SEQUENCE = emblemSequenceConfig.sequence;
    const currentStep = secretTapHistory.current.length;
    const expected = EXPECTED_SEQUENCE[currentStep];

    if (ball === expected) {
      const nextHistory = [...secretTapHistory.current, ball];
      secretTapHistory.current = nextHistory;

      // When all taps in the configured sequence match perfectly:
      if (nextHistory.length === EXPECTED_SEQUENCE.length) {
        secretTapHistory.current = [];
        // Check if user has an active authenticated admin session on this device/mobile
        const existingToken = getStoredAdminToken();
        const existingAdminUser = getStoredAdminUser();
        const activeUser = getCurrentUser();
        const isAdmin =
          (existingAdminUser && (existingAdminUser.role || '').toUpperCase() === 'ADMIN') ||
          (activeUser && (activeUser.role || '').toUpperCase() === 'ADMIN');

        if (existingToken && isAdmin) {
          // Already logged in previously on this device
          try {
            router.push('/admin');
          } catch {
            navigate('Admin', { user: existingAdminUser || activeUser });
          }
        } else {
          // First time or not authenticated -> MUST go to Admin Login to enter credentials
          try {
            router.push('/admin-login');
          } catch {
            try {
              router.push('/admin/login');
            } catch {
              navigate('AdminLogin');
            }
          }
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            try {
              window.location.href = '/admin-login';
            } catch {}
          }
        }
        return;
      }

      // If user pauses or stops before reaching 5, reset sequence after 4.5s
      secretTimeoutRef.current = setTimeout(() => {
        secretTapHistory.current = [];
      }, 4500);
    } else {
      // Wrong tap or out of sequence -> reset immediately!
      secretTapHistory.current = [];
      // If the wrong tap happened to be 'LEFT', it starts a fresh attempt at step 1
      if (ball === 'LEFT') {
        secretTapHistory.current = ['LEFT'];
        secretTimeoutRef.current = setTimeout(() => {
          secretTapHistory.current = [];
        }, 4500);
      }
    }
  };

  // Dynamic Responsive Breakpoints (Updates automatically on all devices & orientations)
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isMobile = windowWidth < 768;
  const isTablet = windowWidth >= 768 && windowWidth < 1024;
  const isDesktop = windowWidth >= 1024;
  const isSmallMobile = windowWidth < 480;
  const isTinyMobile = windowWidth < 380;

  // Bootstrap 5 Official Media Query Breakpoints (xs < 576, sm 576-767, md 768-991, lg 992-1199, xl 1200-1399, xxl >= 1400)
  const isXs = windowWidth < 576;
  const isSm = windowWidth >= 576 && windowWidth < 768;
  const isMd = windowWidth >= 768 && windowWidth < 992;
  const isLg = windowWidth >= 992 && windowWidth < 1200;
  const isXl = windowWidth >= 1200 && windowWidth < 1400;
  const isXxl = windowWidth >= 1400;

  // Bootstrap 5 Responsive Container Max-Width & Gutter Padding
  const containerResponsiveStyle: ViewStyle = {
    width: '100%',
    maxWidth: (isXxl ? 1320 : (isXl ? 1140 : (isLg ? 960 : (isMd ? 720 : '100%')))) as DimensionValue,
    alignSelf: 'center',
    paddingHorizontal: isXs ? 12 : (isSm ? 16 : 24)
  };

  // Animations
  const pulseAnim = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulseAnim, { toValue: 0.4, duration: 800, useNativeDriver: Platform.OS !== 'web' })
      ])
    ).start();
  }, [pulseAnim]);

  // Home Portal Dynamic Popup State
  const [homePopupConfig, setHomePopupConfig] = useState<HomePopupConfig | null>(null);
  const [showHomePopup, setShowHomePopup] = useState<boolean>(false);
  const [committeeConfig, setCommitteeConfig] = useState<any>(null);

  // Contact Secretariat / Inquiry Form State
  const [inquiryFullName, setInquiryFullName] = useState('');
  const [inquiryTopic, setInquiryTopic] = useState('');
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [inquiryErrors, setInquiryErrors] = useState<{ fullName?: string; topic?: string; message?: string }>({});
  const [inquirySubmitting, setInquirySubmitting] = useState(false);
  const [inquiryStatus, setInquiryStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleTransmitInquiry = async () => {
    const trimmedName = inquiryFullName.trim();
    const trimmedTopic = inquiryTopic.trim();
    const trimmedMessage = inquiryMessage.trim();

    const errors: { fullName?: string; topic?: string; message?: string } = {};

    if (!trimmedName) {
      errors.fullName = 'Full Name is required.';
    } else if (trimmedName.length < 2 || trimmedName.length > 100) {
      errors.fullName = 'Full Name must be between 2 and 100 characters.';
    } else if (!/[a-zA-Z\u0B80-\u0BFF]/.test(trimmedName)) {
      errors.fullName = 'Please enter a valid name.';
    }

    if (!trimmedTopic) {
      errors.topic = 'Inquiry Topic is required.';
    } else if (trimmedTopic.length < 3 || trimmedTopic.length > 150) {
      errors.topic = 'Inquiry Topic must be between 3 and 150 characters.';
    }

    if (!trimmedMessage) {
      errors.message = 'Message is required.';
    } else if (trimmedMessage.length < 10 || trimmedMessage.length > 2000) {
      errors.message = 'Message must be between 10 and 2000 characters.';
    }

    setInquiryErrors(errors);
    setInquiryStatus(null);

    if (Object.keys(errors).length > 0) {
      return;
    }

    setInquirySubmitting(true);
    try {
      const res = await ScorerApi.submitInquiry({
        fullName: trimmedName,
        topic: trimmedTopic,
        message: trimmedMessage
      });
      if (res && res.success) {
        setInquiryFullName('');
        setInquiryTopic('');
        setInquiryMessage('');
        setInquiryErrors({});
        const okMsg = res.message || 'Thank you! Your communication has been transmitted to the CFVD Secretariat.';
        setInquiryStatus({ type: 'success', text: okMsg });
        if (Platform.OS !== 'web') {
          Alert.alert('Inquiry Transmitted', okMsg);
        }
      } else {
        const errMsg = res?.error || res?.message || 'Unable to submit your inquiry. Please try again.';
        setInquiryStatus({ type: 'error', text: errMsg });
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Network error while transmitting inquiry. Please try again.';
      setInquiryStatus({ type: 'error', text: errMsg });
    } finally {
      setInquirySubmitting(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    fetch(`${API_URL}/portal/home-popup`)
      .then(r => r.json())
      .then(data => {
        if (mounted && data?.success && data.popup?.enabled) {
          setHomePopupConfig(data.popup);
          setShowHomePopup(true);
        }
      })
      .catch(() => {});

    fetch(`${API_URL}/portal/committee-members`)
      .then(r => r.json())
      .then(data => {
        if (mounted && data?.success && data.config?.enabled) {
          setCommitteeConfig(data.config);
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  // Section Scroll Reference
  const mainScrollRef = useRef<any>(null);
  const [sectionPositions, setSectionPositions] = useState<Record<string, number>>({});

  const scrollToSection = (secName: string) => {
    setMobileNavOpen(false);

    const posKeyMap: Record<string, string> = {
      standings: 'pointsTable',
      playerRatings: 'stats',
      clubs: 'about',
      rules: 'about',
      heritage: 'about',
      contactUs: 'contact',
      secretariat: 'contact',
    };
    const resolvedKey = posKeyMap[secName] || secName;

    // 1. First attempt: Use measured React Native layout position
    const recordedY = sectionPositions[resolvedKey] ?? sectionPositions[secName];
    if (typeof recordedY === 'number' && recordedY > 0) {
      try {
        mainScrollRef.current?.scrollTo({ y: Math.max(0, recordedY - 10), animated: true });
      } catch (_e) {}
    }

    // 2. On Web: ensure DOM scroll happens smoothly on the actual scrollable container
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const idMap: Record<string, string> = {
        matchCentre: 'cfvd-section-match-centre',
        pointsTable: 'cfvd-section-points-table',
        standings: 'cfvd-section-points-table',
        tournaments: 'cfvd-section-tournaments',
        stats: 'cfvd-section-stats',
        playerRatings: 'cfvd-section-stats',
        players: 'cfvd-section-players',
        about: 'cfvd-section-about',
        grounds: 'cfvd-section-grounds',
        news: 'cfvd-section-news',
        contact: 'cfvd-section-contact',
      };

      const targetId = idMap[secName] || idMap[resolvedKey] || secName;
      const el = document.getElementById(targetId);

      if (el) {
        // Native browser scrollIntoView respects scrollMarginTop
        try {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch (_err) {}

        // Find scrollable ancestor element (ScrollView in web)
        let scrollParent: HTMLElement | null = null;
        let curr: HTMLElement | null = el.parentElement;
        while (curr && curr !== document.body && curr !== document.documentElement) {
          const computed = window.getComputedStyle(curr);
          if (computed.overflowY === 'auto' || computed.overflowY === 'scroll') {
            scrollParent = curr;
            break;
          }
          curr = curr.parentElement;
        }

        const scrollNode =
          scrollParent ||
          (mainScrollRef.current as any)?.getScrollableNode?.() ||
          (mainScrollRef.current as any)?._nativeRef;

        if (scrollNode && typeof scrollNode.getBoundingClientRect === 'function' && scrollNode !== document.documentElement && scrollNode !== document.body) {
          const scrollRect = scrollNode.getBoundingClientRect();
          const elRect = el.getBoundingClientRect();
          const computedTargetY = scrollNode.scrollTop + (elRect.top - scrollRect.top);
          scrollNode.scrollTo({ top: Math.max(0, computedTargetY - 15), behavior: 'smooth' });
          return;
        }

        // Window scroll fallback
        if (typeof window !== 'undefined' && document.documentElement.scrollHeight > window.innerHeight) {
          const winTargetY = window.scrollY + el.getBoundingClientRect().top - 95;
          window.scrollTo({ top: Math.max(0, winTargetY), behavior: 'smooth' });
        }
        return;
      }
    }

    // 3. Fallback for native mobile
    if (typeof recordedY === 'number') {
      mainScrollRef.current?.scrollTo({ y: Math.max(0, recordedY - 10), animated: true });
    }
  };

  // State: Mobile Nav Menu
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // State: Match Centre Filter & Pagination
  const [matchFilter, setMatchFilter] = useState<'all' | 'live' | 'upcoming' | 'postponed' | 'results'>('all');
  const [matchPage, setMatchPage] = useState<number>(1);
  const MATCHES_PER_PAGE = 6;

  // State: Tournaments Pagination
  const [tournamentPage, setTournamentPage] = useState<number>(1);
  const TOURNAMENTS_PER_PAGE = 4;

  // State: Standings Points Table Pagination & Search
  const [standingsPage, setStandingsPage] = useState<number>(1);
  const [standingsSearchQuery, setStandingsSearchQuery] = useState<string>('');
  const STANDINGS_PER_PAGE = 8;

  // State: Performance Records Pagination & Search (Reusable 8 items per page)
  const [perfRatingsPage, setPerfRatingsPage] = useState<number>(1);
  const [perfBattingPage, setPerfBattingPage] = useState<number>(1);
  const [perfBowlingPage, setPerfBowlingPage] = useState<number>(1);
  const [perfFieldingPage, setPerfFieldingPage] = useState<number>(1);
  const [perfSearchQuery, setPerfSearchQuery] = useState<string>('');
  const [activeDropdown, setActiveDropdown] = useState<{
    title: string;
    options: { id: string; label: string }[];
    selectedId: string;
    onSelect: (id: string) => void;
  } | null>(null);
  const PERF_PER_PAGE = 8;

  const renderSelectBox = (
    prefix: string,
    selectedId: string,
    options: { id: string; label: string }[],
    onSelect: (id: string) => void,
    minW = 160
  ) => {
    const activeOpt = options.find(o => o.id === selectedId) || options[0];
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setActiveDropdown({ title: prefix, options, selectedId, onSelect })}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#ffffff',
          borderColor: '#cbd5e1',
          borderWidth: 1,
          borderRadius: 8,
          height: 38,
          paddingHorizontal: 12,
          minWidth: isMobile ? '48%' : minW,
          flex: isMobile ? 1 : undefined,
          gap: 8,
          shadowColor: '#0f172a',
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.04,
          shadowRadius: 2,
          elevation: 1
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748b', marginRight: 5 }}>
            {prefix}:
          </Text>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0e184e', flexShrink: 1 }} numberOfLines={1}>
            {activeOpt?.label || 'Select'}
          </Text>
        </View>
        <Ionicons name="chevron-down" size={14} color="#475569" />
      </TouchableOpacity>
    );
  };

  // State: Player Milestone Hall of Fame Pagination (Reusable 8 items per page)
  const [milestonePage, setMilestonePage] = useState<number>(1);
  const MILESTONE_PER_PAGE = 8;

  // State: Committee Roles Pagination
  const [committeeRolePage, setCommitteeRolePage] = useState<number>(1);
  const COMMITTEE_ROLES_PER_PAGE = 6;

  // Dynamic Real Match State from MongoDB
  const [publicMatches, setPublicMatches] = useState<any[]>([]);
  const [isLoadingMatches, setIsLoadingMatches] = useState<boolean>(true);
  const [matchesError, setMatchesError] = useState<string | null>(null);
  const hasLoadedMatchesOnceRef = useRef<boolean>(false);
  const [activeScorecardMatchData, setActiveScorecardMatchData] = useState<any>(null);
  const [realScorecardData, setRealScorecardData] = useState<any>(null);
  const [isLoadingScorecard, setIsLoadingScorecard] = useState<boolean>(false);

  // Dynamic MongoDB Portal Data (Standings, Performance, Directory, Tournaments)
  const [portalTournaments, setPortalTournaments] = useState<any[]>([]);
  const [portalPointsTable, setPortalPointsTable] = useState<any[]>([]);
  const [tournamentPointsTable, setTournamentPointsTable] = useState<any[]>([]);
  const [isLoadingPointsTable, setIsLoadingPointsTable] = useState<boolean>(false);
  const [portalTopBatsmen, setPortalTopBatsmen] = useState<any[]>([]);
  const [portalTopBowlers, setPortalTopBowlers] = useState<any[]>([]);
  const [portalTopFielders, setPortalTopFielders] = useState<any[]>([]);
  const [portalAllPlayers, setPortalAllPlayers] = useState<any[]>([]);

  const loadTournamentStandings = async (tournamentId: string) => {
    if (!tournamentId) return;
    try {
      setIsLoadingPointsTable(true);
      const res = await ScorerApi.getTournamentPointsTable(tournamentId);
      const rows = res?.points_table || res?.data || [];
      if (Array.isArray(rows)) {
        setTournamentPointsTable(rows);
      } else {
        setTournamentPointsTable([]);
      }
    } catch (err: any) {
      console.warn('Failed to load tournament points table:', err.message);
      setTournamentPointsTable([]);
    } finally {
      setIsLoadingPointsTable(false);
    }
  };

  const loadPortalData = async () => {
    try {
      const res = await ScorerApi.getPortalHome();
      if (res && res.success && res.data) {
        let fetchedTournaments = Array.isArray(res.data.tournaments) ? res.data.tournaments : [];
        if (fetchedTournaments.length === 0) {
          try {
            const tRes = await ScorerApi.getTournaments();
            fetchedTournaments = tRes?.tournaments || tRes?.data || [];
          } catch (_e) {}
        }
        if (Array.isArray(fetchedTournaments) && fetchedTournaments.length > 0) {
          setPortalTournaments(fetchedTournaments);
          setPointsTableKey(prev => {
            const exists = fetchedTournaments.some((t: any) => t.id === prev);
            const targetId = exists ? prev : fetchedTournaments[0].id;
            loadTournamentStandings(targetId);
            return targetId;
          });
        }
        if (Array.isArray(res.data.pointsTable) && res.data.pointsTable.length > 0) {
          setPortalPointsTable(res.data.pointsTable);
        }
        if (Array.isArray(res.data.topBatsmen) && res.data.topBatsmen.length > 0) {
          setPortalTopBatsmen(res.data.topBatsmen);
        }
        if (Array.isArray(res.data.topBowlers) && res.data.topBowlers.length > 0) {
          setPortalTopBowlers(res.data.topBowlers);
        }
        if (Array.isArray(res.data.topFielders) && res.data.topFielders.length > 0) {
          setPortalTopFielders(res.data.topFielders);
        }
        if (Array.isArray(res.data.allPlayers)) {
          setPortalAllPlayers(res.data.allPlayers);
        }
      }
    } catch (err: any) {
      console.warn('Failed to load portal data from MongoDB:', err.message);
    }
  };

  const loadPublicMatches = async (isInitial = false) => {
    // Silent background refresh (AJAX style) - only show loading on very first initial load before data is cached
    if (isInitial && !hasLoadedMatchesOnceRef.current) {
      setIsLoadingMatches(true);
    }
    try {
      const res = await ScorerApi.getPublicMatches();
      const data = res?.data || res?.matches || (Array.isArray(res) ? res : []);
      if (Array.isArray(data)) {
        setPublicMatches(data);
        setMatchesError(null);
        hasLoadedMatchesOnceRef.current = true;
      }
    } catch (err: any) {
      console.warn('Failed to load public matches from API:', err.message);
      // Only set error message if we don't already have matches cached
      if (!hasLoadedMatchesOnceRef.current) {
        setMatchesError(err.message || 'Unable to connect to match database');
      }
    } finally {
      setIsLoadingMatches(false);
    }
  };

  // State: Ratings Leaderboard (Module 5)
  const [ratingCategory, setRatingCategory] = useState<'overall' | 'batting' | 'bowling'>('overall');
  const [ratingFormat, setRatingFormat] = useState<'ALL' | 'T20' | 'ONE_DAY' | 'MULTI_DAY'>('ALL');
  const [ratingLeaders, setRatingLeaders] = useState<any[]>([]);
  const [isLoadingLeaders, setIsLoadingLeaders] = useState<boolean>(false);

  const loadRatingsLeaderboard = async (category = ratingCategory, format = ratingFormat) => {
    try {
      setIsLoadingLeaders(true);
      const res = await PlayerApi.getRatingsLeaderboard({
        category,
        format,
        limit: 10
      });
      if (res && res.success && Array.isArray(res.leaders)) {
        setRatingLeaders(res.leaders);
      }
    } catch (e: any) {
      console.warn('Ratings leaderboard fetch error:', e.message);
    } finally {
      setIsLoadingLeaders(false);
    }
  };

  const [liveUpdatedAt, setLiveUpdatedAt] = useState<number>(Date.now());

  useEffect(() => {
    loadPublicMatches(true);
    loadPortalData();
    loadRatingsLeaderboard();

    let socket: any = null;
    let isSocketConnected = false;

    const applyLiveDelta = (payload: any) => {
      if (!payload?.matchId) return;
      setLiveUpdatedAt(Date.now());
      setPublicMatches(prev => prev.map(m => {
        if (m.id === payload.matchId) {
          const latestDelivery = payload.lastDelivery || payload.lastEvent || m.lastDelivery;
          return {
            ...m,
            scoreA: payload.scoreA !== undefined ? payload.scoreA : (payload.battingTeamId === m.teamAId ? payload.score : m.scoreA),
            scoreB: payload.scoreB !== undefined ? payload.scoreB : (payload.battingTeamId === m.teamBId ? payload.score : m.scoreB),
            lastDelivery: latestDelivery,
            lastEvent: latestDelivery,
            currentInnings: payload.currentInnings || m.currentInnings,
            status: payload.status || m.status,
            rawStatus: payload.status || m.rawStatus,
            statusText: payload.statusText || m.statusText,
            liveText: payload.liveText || m.liveText
          };
        }
        return m;
      }));
    };

    try {
      socket = io(SOCKET_URL, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10000
      });
      socket.on('connect', () => {
        isSocketConnected = true;
        socket.emit('join:live');
      });
      socket.on('disconnect', () => {
        isSocketConnected = false;
      });
      socket.on('score:update', applyLiveDelta);
    } catch (_e) {
      isSocketConnected = false;
    }

    // Fallback polling to /api/portal/live every 7s ONLY while socket is disconnected
    const matchTimer = setInterval(async () => {
      if (isSocketConnected || socket?.connected) return;
      try {
        const liveRes = await ScorerApi.getPortalLive();
        if (liveRes?.matches && Array.isArray(liveRes.matches)) {
          setLiveUpdatedAt(liveRes.updatedAt || Date.now());
          setPublicMatches(prev => prev.map(m => {
            const lm = liveRes.matches.find((x: any) => x.matchId === m.id);
            if (!lm) return m;
            return {
              ...m,
              scoreA: lm.scoreA !== undefined ? lm.scoreA : m.scoreA,
              scoreB: lm.scoreB !== undefined ? lm.scoreB : m.scoreB,
              status: lm.status || m.status
            };
          }));
        }
      } catch (_e) {}
    }, 7000);

    const portalTimer = setInterval(() => {
      loadPortalData();
    }, 60000);

    return () => {
      clearInterval(matchTimer);
      clearInterval(portalTimer);
      if (socket) {
        socket.emit('leave:live');
        socket.off('score:update', applyLiveDelta);
        socket.disconnect();
      }
    };
  }, []);

  const handleOpenScorecard = (matchItem: any) => {
    if (!matchItem?.id) return;
    navigate('Scorecard', { matchId: matchItem.id, returnTo: 'Home' });
  };

  const handleOpenGoogleMaps = (venueMapsUrl?: string, venueName?: string) => {
    const v = (venueName || 'Kamarajar District Stadium, Virudhunagar').trim();
    let url = venueMapsUrl && venueMapsUrl.startsWith('http') ? venueMapsUrl : '';
    if (!url) {
      const query = encodeURIComponent(
        v.toLowerCase().includes('virudhunagar') || v.toLowerCase().includes('tamil nadu')
          ? v
          : `${v}, Virudhunagar, Tamil Nadu`
      );
      url = `https://www.google.com/maps/search/?api=1&query=${query}`;
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(url).catch((err) => {
        console.warn('Failed to open maps URL:', err);
        Alert.alert('Location Map', `Location: ${v}`);
      });
    }
  };

  const getTeamBadgeColor = (short: string, index: number) => {
    const palette = ['#1e3a8a', '#78350f', '#065f46', '#4c1d95', '#831843', '#0f766e', '#312e81', '#475569'];
    let hash = 0;
    const s = short || 'TEAM';
    for (let i = 0; i < s.length; i++) {
      hash = (hash << 5) - hash + s.charCodeAt(i);
    }
    return palette[Math.abs(hash + index) % palette.length];
  };

  // State: Points Table Filter
  const [pointsTableKey, setPointsTableKey] = useState<string>('div1');

  // State: Performance Stats Filter (default to ⭐ ratings)
  const [perfTab, setPerfTab] = useState<'ratings' | 'batting' | 'bowling' | 'fielding'>('ratings');

  // State: District Players
  const [playerFilter, setPlayerFilter] = useState<string>('all');
  const [playerSearchQuery, setPlayerSearchQuery] = useState<string>('');
  const [selectedPlayerModal, setSelectedPlayerModal] = useState<DistrictPlayer | null>(null);

  // State: Operations Hub
  const [activeOpTab, setActiveOpTab] = useState<string>('admin');
  const [adminSubTab, setAdminSubTab] = useState<'colleges' | 'approval'>('colleges');
  const [collegesList, setCollegesList] = useState<CollegeItem[]>(INITIAL_COLLEGES);

  // Add College Form State
  const [newColName, setNewColName] = useState('');
  const [newColTaluk, setNewColTaluk] = useState('Virudhunagar');
  const [newColHead, setNewColHead] = useState('');
  const [newColTeams, setNewColTeams] = useState('2');
  const [newColGround, setNewColGround] = useState('');

  // Live Scoring Playground State
  const [selectedOvers, setSelectedOvers] = useState<number>(20);
  const [customOvers, setCustomOvers] = useState<string>('20');
  const [tossWinner, setTossWinner] = useState('Virudhunagar Strikers');
  const [tossDecision, setTossDecision] = useState('bowl');
  const [tossAnnouncement, setTossAnnouncement] = useState(
    'Virudhunagar Strikers won the toss and elected to BOWL FIRST (20.0 Overs).'
  );

  // Modals State
  const [scorecardModalVisible, setScorecardModalVisible] = useState(false);
  const [activeScorecardMatch, setActiveScorecardMatch] = useState<string>('match-1');
  const [lightboxImage, setLightboxImage] = useState<{ uri: any; caption: string } | null>(null);
  const [activeNewsModal, setActiveNewsModal] = useState<{ title: string; date: string; content: string } | null>(null);

  // Official ICC & TNCA Umpire Signals Broadcast Overlay State
  const [activeUmpireSignal, setActiveUmpireSignal] = useState<UmpireSignalEvent | null>(null);
  const [showUmpireGallery, setShowUmpireGallery] = useState<boolean>(false);

  // Handlers
  const handleAddCollege = () => {
    if (!newColName.trim()) {
      Alert.alert('Validation Error', 'Please enter college name.');
      return;
    }
    const newCol: CollegeItem = {
      id: `col-${Date.now()}`,
      name: newColName,
      taluk: newColTaluk,
      teams: parseInt(newColTeams, 10) || 1,
      head: newColHead || 'Sports Incharge',
      ground: newColGround || 'Turf Pitch & Nets',
      phone: '+91 94430 00000'
    };
    setCollegesList([newCol, ...collegesList]);
    setNewColName('');
    setNewColHead('');
    setNewColGround('');
    Alert.alert('Success', `${newCol.name} successfully registered in Federation Admin Setup!`);
  };

  const handleRecordToss = () => {
    const text = `${tossWinner} won the toss and elected to ${tossDecision.toUpperCase()} FIRST (${selectedOvers}.0 Overs).`;
    setTossAnnouncement(text);
    Alert.alert('Toss Decision', `Toss Decision Recorded!\n\n${text}`);
  };

  // District Special Milestone Players loaded strictly from Database (MongoDB)
  const allDisplayPlayers = portalAllPlayers.filter(p => {
    // Strictly exclude any player with 0 runs and 0 wickets (e.g. unplayed roster entries)
    const runs = p.stats?.runs || 0;
    const wkts = p.stats?.wkts || 0;
    const hs = parseInt(p.stats?.hs || '0', 10);
    const hasMilestone =
      p.milestoneType ||
      hs >= 50 ||
      runs >= 50 ||
      wkts >= 3 ||
      (p.stats?.hundreds && p.stats.hundreds > 0) ||
      (p.stats?.fifties && p.stats.fifties > 0) ||
      (p.stats?.best && (p.stats.best.startsWith('3/') || p.stats.best.startsWith('4/') || p.stats.best.startsWith('5/')));
    return !!hasMilestone;
  });

  const filteredPlayers = allDisplayPlayers.filter(p => {
    const hs = parseInt(p.stats?.hs || '0', 10);
    const wkts = p.stats?.wkts || 0;
    const hundreds = p.stats?.hundreds || 0;
    const fifties = p.stats?.fifties || 0;

    let matchesCategory = true;
    if (playerFilter === 'century') {
      matchesCategory = p.milestoneType === 'century' || hundreds > 0 || hs >= 100;
    } else if (playerFilter === 'fifty') {
      matchesCategory = p.milestoneType === 'fifty' || (fifties > 0 && hundreds === 0) || (hs >= 50 && hs < 100);
    } else if (playerFilter === 'bowler') {
      matchesCategory =
        p.milestoneType === 'bowling_haul' ||
        wkts >= 3 ||
        (p.stats?.best && (p.stats.best.startsWith('3/') || p.stats.best.startsWith('4/') || p.stats.best.startsWith('5/')));
    } else if (playerFilter === 'womens') {
      matchesCategory = p.role === 'womens' || p.category === 'womens';
    }

    const q = playerSearchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.team && p.team.toLowerCase().includes(q)) ||
      (p.taluk && p.taluk.toLowerCase().includes(q)) ||
      (p.roleLabel && p.roleLabel.toLowerCase().includes(q)) ||
      (p.playingRole && p.playingRole.toLowerCase().includes(q)) ||
      (p.milestoneBadge && p.milestoneBadge.toLowerCase().includes(q)) ||
      (p.matchPerformance && p.matchPerformance.toLowerCase().includes(q)) ||
      (p.matchVs && p.matchVs.toLowerCase().includes(q));

    return matchesCategory && matchesSearch;
  });

  const filteredMatchCentre = publicMatches.filter((m) => {
    const s = String(m.status || '').toLowerCase();
    const raw = String(m.rawStatus || '').toUpperCase();
    const isPostponed = s === 'postponed' || raw === 'POSTPONED' || Boolean(m.isPostponed || m.postponement?.is_postponed);
    if (matchFilter === 'live') return !isPostponed && (s === 'live' || raw === 'LIVE' || raw === 'INNINGS_BREAK');
    if (matchFilter === 'upcoming') return !isPostponed && (s === 'scheduled' || s === 'upcoming' || raw === 'SCHEDULED');
    if (matchFilter === 'results') return s === 'completed' || raw === 'COMPLETED';
    if (matchFilter === 'postponed') return isPostponed;
    return true;
  });

  const liveMatchForStrip = publicMatches.find((m) => {
    const s = String(m.status || '').toLowerCase();
    const raw = String(m.rawStatus || '').toUpperCase();
    return (s === 'live' || raw === 'LIVE' || raw === 'INNINGS_BREAK') && !m.isPostponed;
  });
  const recentOrNextMatchForStrip = liveMatchForStrip ? null : (publicMatches[0] || null);

  const committeeMembersList: Array<{ name: string; role: string; location?: string }> = [];
  if (committeeConfig) {
    if (committeeConfig.chairmanName) committeeMembersList.push({ name: committeeConfig.chairmanName, role: 'Chairman', location: 'CFVD Executive' });
    if (committeeConfig.secretaryName) committeeMembersList.push({ name: committeeConfig.secretaryName, role: 'Secretary', location: 'CFVD Secretariat' });
    if (committeeConfig.treasurerName) committeeMembersList.push({ name: committeeConfig.treasurerName, role: 'Treasurer', location: 'CFVD Finance' });
    if (Array.isArray(committeeConfig.members)) {
      committeeConfig.members.forEach((m: any) => {
        if (m?.name) committeeMembersList.push({ name: m.name, role: m.role || 'Committee Member', location: m.location || '' });
      });
    }
  }

  return (
    <View style={[styles.rootContainer, { backgroundColor: PORTAL_COLORS.pageBg }]}>
      <StatusBar style="dark" />

      <Header
        sessionUser={sessionUser}
        onLogout={handleLogout}
        onNavigateToUserPortal={handleNavigateToUserPortal}
        scrollToSection={scrollToSection}
        onScrollToTop={() => {
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
          mainScrollRef.current?.scrollTo({ y: 0, animated: true });
        }}
        isMobile={isMobile}
        isCompacted={headerCompacted}
        mobileNavOpen={mobileNavOpen}
        setMobileNavOpen={setMobileNavOpen}
      />

      <HomeLiveTickerBar
        liveMatch={liveMatchForStrip}
        nextOrRecentMatch={recentOrNextMatchForStrip}
        onPressMatch={handleOpenScorecard}
      />
      {/* ─── LIVE / HIGHLIGHTS TICKER BAR (DIRECTLY BELOW NAVBAR) ────────────────────── */}
      {(() => {
        let todayStr = '';
        try {
          todayStr = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
          }).format(new Date());
        } catch {
          const d = new Date();
          todayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }
        const liveM = publicMatches.find(m => {
          const s = (m.status || '').toLowerCase();
          const raw = (m.rawStatus || '').toUpperCase();
          const isPostponed = s === 'postponed' || raw === 'POSTPONED' || !!m.isPostponed || !!m.postponement?.is_postponed;
          if (isPostponed) return false;
          const rawD = String(m.match_date || m.date || '').trim();
          const isoDate = rawD.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
          if (isoDate && isoDate < todayStr) return false;
          return s === 'live' || raw === 'LIVE' || raw === 'INNINGS_BREAK';
        });
        const compM = publicMatches
          .filter(m => (m.status || '').toLowerCase() === 'completed' || (m.rawStatus || '').toUpperCase() === 'COMPLETED')
          .sort((a, b) => {
            const dA = String(a.match_date || a.date || '');
            const dB = String(b.match_date || b.date || '');
            if (dA !== dB) return dB.localeCompare(dA);
            const tA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
            const tB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
            return tB - tA;
          });
        const lastCompletedMatch = compM[0] || null;

        return (
          <View style={styles.liveTickerBar}>
            <View style={styles.liveTickerInner}>
              {/* Live Ticker Badge when live match exists; Highlights Badge otherwise */}
              <View style={[styles.liveTickerBadge, !liveM && { backgroundColor: '#b45309' }]}>
                {liveM ? (
                  <View style={styles.liveTickerDot} />
                ) : (
                  <Ionicons name="trophy" size={11} color="#ffffff" style={{ marginRight: 4 }} />
                )}
                <Text style={styles.liveTickerBadgeText}>{liveM ? 'LIVE TICKER' : 'HIGHLIGHTS'}</Text>
              </View>

              {/* Marquee Updates Content */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.liveTickerScrollView}
                contentContainerStyle={styles.liveTickerScrollContent}
              >
                <TouchableOpacity
                  onPress={() => {
                    if (liveM) handleOpenScorecard(liveM);
                    else if (lastCompletedMatch) handleOpenScorecard(lastCompletedMatch);
                    else if (publicMatches[0]) handleOpenScorecard(publicMatches[0]);
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.liveTickerText}>
                    {liveM ? (
                      <Text style={styles.tickerMatchHighlight}>
                        {`LIVE: ${liveM.teamA} ${liveM.scoreA || ''} vs ${liveM.teamB}${liveM.scoreB && liveM.scoreB !== 'Yet to bat' ? ' ' + liveM.scoreB : ' (Yet to bat)'} — ${liveM.current_innings_number === 2 ? '2nd Innings in Progress' : '1st Innings in Progress'}`}
                      </Text>
                    ) : lastCompletedMatch ? (
                      <>
                        <Text style={styles.tickerPrefix}>{lastCompletedMatch.teamA} vs {lastCompletedMatch.teamB}:</Text>
                        <Text style={styles.tickerMatchHighlight}>{` ${lastCompletedMatch.scoreA || ''} vs ${lastCompletedMatch.scoreB || ''}`}</Text>
                        {` — ${lastCompletedMatch.result || lastCompletedMatch.result_summary || 'Match Concluded'}`}
                      </>
                    ) : (
                      <Text style={styles.tickerPrefix}>Official Match Highlights • Cricket Federation of Virudhunagar District</Text>
                    )}
                  </Text>
                </TouchableOpacity>
              </ScrollView>

            </View>
          </View>
        );
      })()}

      <ScrollView
        ref={mainScrollRef}
        style={styles.mainScroll}
        contentContainerStyle={[styles.mainScrollContent, { backgroundColor: PORTAL_COLORS.pageBg }]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          const nextCompacted = y > 80;
          if (nextCompacted !== headerCompacted) {
            setHeaderCompacted(nextCompacted);
          }
        }}
      >
        <HomeHeroSection
          isMobile={isMobile}
          matchesCount={publicMatches.length}
          tournamentsCount={portalTournaments.length}
          playersCount={portalAllPlayers.length}
          hasLoaded={!isLoadingMatches}
          onOpenMatchCentre={() => scrollToSection('matchCentre')}
          onOpenLiveScorecard={() => {
            const targetMatch = liveMatchForStrip || publicMatches[0];
            if (targetMatch) handleOpenScorecard(targetMatch);
            else scrollToSection('matchCentre');
          }}
          onOpenRegistration={() => navigate('Registration')}
        />

        <HomeMatchCentreSection
          isMobile={isMobile}
          loading={isLoadingMatches}
          matches={filteredMatchCentre}
          filter={matchFilter}
          onChangeFilter={(f) => {
            setMatchFilter(f);
            setMatchPage(1);
          }}
          onOpenScorecard={handleOpenScorecard}
          onLayoutSection={(y) => setSectionPositions((prev) => ({ ...prev, matchCentre: y }))}
        />

        <HomeTournamentsSection
          isMobile={isMobile}
          tournaments={portalTournaments}
          onSelectTournament={(t) => {
            setPointsTableKey(t.id);
            loadTournamentStandings(t.id);
            scrollToSection('pointsTable');
          }}
          onLayoutSection={(y) => setSectionPositions((prev) => ({ ...prev, tournaments: y }))}
        />

        <HomePointsTableSection
          isMobile={isMobile}
          tournaments={portalTournaments}
          selectedTournamentId={pointsTableKey}
          onSelectTournamentId={(id) => {
            setPointsTableKey(id);
            loadTournamentStandings(id);
          }}
          loading={isLoadingPointsTable}
          rows={tournamentPointsTable.length > 0 ? tournamentPointsTable : portalPointsTable}
          onLayoutSection={(y) => setSectionPositions((prev) => ({ ...prev, pointsTable: y }))}
        />

        <HomeRecordsSection
          isMobile={isMobile}
          topBatsmen={portalTopBatsmen}
          topBowlers={portalTopBowlers}
          topFielders={portalTopFielders}
          ratingLeaders={ratingLeaders}
          loadingLeaders={isLoadingLeaders}
          onOpenPlayer={(playerId, playerName) => navigate('PlayerDetail', { playerId, playerName })}
          onLayoutSection={(y) => setSectionPositions((prev) => ({ ...prev, stats: y }))}
        />

        <HomeAcademySection
          isMobile={isMobile}
          onOpenRegistration={() => navigate('Registration')}
          onLayoutSection={(y) => setSectionPositions((prev) => ({ ...prev, academy: y }))}
        />

        <HomeFacilitiesSection
          isMobile={isMobile}
          grounds={Array.isArray(committeeConfig?.grounds) ? committeeConfig.grounds : []}
          onLayoutSection={(y) => setSectionPositions((prev) => ({ ...prev, grounds: y }))}
        />

        <HomeCommitteeSection
          isMobile={isMobile}
          committeeMembers={committeeMembersList}
          onLayoutSection={(y) => setSectionPositions((prev) => ({ ...prev, committee: y }))}
        />

        <HomeFooter
          isMobile={isMobile}
          onScrollToSection={scrollToSection}
          onNavigate={navigate}
        />
      </ScrollView>

      {/* ─── LIVE SCORECARD MODAL ────────────────────────────────────────── */}
      <Modal
        visible={scorecardModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setScorecardModalVisible(false)}
      >
        <View style={[styles.modalBackdrop, isSmallMobile && { padding: 8 }]}>
          <View style={[styles.scorecardModalBox, isMobile && { width: '98%', maxWidth: '100%', padding: isSmallMobile ? 12 : 16, maxHeight: '95%' }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={styles.badgeGoldText}>OFFICIAL MATCH SCORECARD</Text>
                <Text style={[styles.modalTitle, isSmallMobile && { fontSize: 16 }]} numberOfLines={2}>
                  {activeScorecardMatchData
                    ? `${activeScorecardMatchData.teamA} vs ${activeScorecardMatchData.teamB}`
                    : 'Virudhunagar Strikers vs Sivakasi Super Kings'}
                </Text>
                <Text style={[styles.modalSub, isSmallMobile && { fontSize: 11 }]}>
                  {activeScorecardMatchData
                    ? `${activeScorecardMatchData.tournament || 'CFVD'} • ${activeScorecardMatchData.venue}`
                    : 'Virudhunagar Premier League Final • DSC Ground'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseCircleBtn}
                onPress={() => setScorecardModalVisible(false)}
              >
                <Ionicons name="close" size={20} color="#0f172a" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: isSmallMobile ? 420 : 520 }} showsVerticalScrollIndicator={false}>
              {/* Full Interactive Scorecard & Wagon Wheel CTA */}
              <TouchableOpacity
                style={styles.openFullScorecardCta}
                onPress={() => {
                  setScorecardModalVisible(false);
                  const targetMatch = realScorecardData?.match || activeScorecardMatchData || publicMatches[0] || { id: 'M001' };
                  handleOpenScorecard(targetMatch);
                }}
                activeOpacity={0.8}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="bar-chart-outline" size={15} color="#ffffff" style={{ marginRight: 6 }} />
                  <Text style={styles.openFullScorecardCtaText}>
                    View Full Interactive Wagon Wheel & Pro Scorecard
                  </Text>
                  <Ionicons name="arrow-forward" size={13} color="#ffffff" style={{ marginLeft: 6 }} />
                </View>
              </TouchableOpacity>

              {/* Toss & Match Summary Banner */}
              <View style={styles.scorecardTossBanner}>
                <Text style={styles.scorecardTossText}>
                  {realScorecardData?.match?.result || activeScorecardMatchData?.result
                    ? `Result: ${realScorecardData?.match?.result || activeScorecardMatchData?.result}`
                    : realScorecardData?.match?.toss_winner_name
                      ? `Toss: ${realScorecardData.match.toss_winner_name} won the toss and elected to ${realScorecardData.match.toss_decision || 'bat'}`
                      : activeScorecardMatchData
                        ? `Scheduled Match: ${activeScorecardMatchData.teamA} vs ${activeScorecardMatchData.teamB} (${activeScorecardMatchData.format || 'T20'})`
                        : 'Toss: Sivakasi Super Kings won the toss and elected to bat first (20.0 Overs).'}
                </Text>
              </View>

              {isLoadingScorecard && (
                <View style={{ paddingVertical: 20, alignItems: 'center' }}>
                  <ActivityIndicator size="small" color="#0f2452" />
                  <Text style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>Loading scorecard details...</Text>
                </View>
              )}

              {/* Active Break Banner in Scorecard */}
              {activeScorecardMatchData?.currentBreak && (
                <View style={[
                  styles.cardBreakBanner,
                  activeScorecardMatchData.currentBreak.type?.toLowerCase().includes('rain') && styles.cardRainBanner,
                  { marginBottom: 14, flexDirection: 'row', alignItems: 'center' }
                ]}>
                  <View style={{ marginRight: 8 }}>
                    {activeScorecardMatchData.currentBreak.type?.toLowerCase().includes('rain') ? (
                      <Ionicons name="rainy-outline" size={18} color="#0284c7" />
                    ) : (
                      <Ionicons name="cafe-outline" size={18} color="#d97706" />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[
                      styles.cardBreakText,
                      activeScorecardMatchData.currentBreak.type?.toLowerCase().includes('rain') && styles.cardRainText
                    ]}>
                      {activeScorecardMatchData.currentBreak.type?.toLowerCase().includes('rain')
                        ? 'MATCH DELAYED DUE TO RAIN'
                        : `${activeScorecardMatchData.currentBreak.type?.toUpperCase()} IN PROGRESS`}
                      {activeScorecardMatchData.currentBreak.duration ? ` (${activeScorecardMatchData.currentBreak.duration} MINS)` : ''}
                    </Text>
                    <Text style={styles.cardBreakSubText}>
                      {activeScorecardMatchData.currentBreak.startTime && activeScorecardMatchData.currentBreak.endTime
                        ? `${activeScorecardMatchData.currentBreak.startTime} - ${activeScorecardMatchData.currentBreak.endTime}`
                        : ''}
                      {activeScorecardMatchData.currentBreak.comments ? ` • ${activeScorecardMatchData.currentBreak.comments}` : ''}
                    </Text>
                  </View>
                </View>
              )}

              {/* Real Inning if available in MongoDB */}
              {realScorecardData?.innings && realScorecardData.innings.length > 0 ? (
                realScorecardData.innings.map((inn: any, idx: number) => {
                  const runsVal = inn.totalRuns ?? inn.runs ?? 0;
                  const oversParts = (inn.overs || '0').toString().split('.');
                  const ovNum = parseInt(oversParts[0], 10) || 0;
                  const bNum = parseInt(oversParts[1], 10) || 0;
                  const oversFloat = ovNum + (bNum / 6);
                  const crrVal = oversFloat > 0 ? (runsVal / oversFloat).toFixed(2) : '0.00';

                  return (
                    <View key={inn.id || idx} style={{ marginBottom: 20 }}>
                      <View style={styles.inningsHeaderRow}>
                        <Text style={[styles.inningsTitle, idx > 0 && { marginTop: 14 }]}>
                          {inn.inningsNumber === 1 ? '1st Innings' : '2nd Innings'}: {inn.battingTeam}
                        </Text>
                        <Text style={styles.inningsScoreBadge}>
                          {inn.score || `${inn.totalRuns || 0}/${inn.wickets || 0} (${inn.overs || '0.0'} Ov)`}
                        </Text>
                      </View>

                      {/* Batters Table */}
                      {inn.batters && inn.batters.length > 0 ? (
                        <View>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tableScrollWrapper}>
                            <View style={styles.scoreTable}>
                              <View style={styles.scoreTableHeader}>
                                <Text style={[styles.scoreTh, { width: 140 }]}>Batter</Text>
                                <Text style={[styles.scoreTh, { width: 130 }]}>Dismissal</Text>
                                <Text style={[styles.scoreTh, { width: 40, textAlign: 'center' }]}>R</Text>
                                <Text style={[styles.scoreTh, { width: 40, textAlign: 'center' }]}>B</Text>
                                <Text style={[styles.scoreTh, { width: 35, textAlign: 'center' }]}>4s</Text>
                                <Text style={[styles.scoreTh, { width: 35, textAlign: 'center' }]}>6s</Text>
                                <Text style={[styles.scoreTh, { width: 55, textAlign: 'right' }]}>SR</Text>
                              </View>
                              {inn.batters.map((b: any, bIdx: number) => (
                                <View key={b.id || bIdx} style={[styles.scoreTableRow, bIdx % 2 === 1 && styles.scoreTableRowAlt]}>
                                  <Text style={[styles.scoreTd, { width: 140, fontWeight: '700', color: '#0f172a' }]}>{b.name}</Text>
                                  <Text style={[styles.scoreTd, { width: 130, color: '#64748b' }]}>{b.dismissalText || (b.isOut ? 'out' : 'not out')}</Text>
                                  <Text style={[styles.scoreTd, { width: 40, textAlign: 'center', fontWeight: '800', color: '#b45309' }]}>
                                    {b.runs}
                                  </Text>
                                  <Text style={[styles.scoreTd, { width: 40, textAlign: 'center', color: '#334155' }]}>{b.balls}</Text>
                                  <Text style={[styles.scoreTd, { width: 35, textAlign: 'center', color: '#334155' }]}>{b.fours || 0}</Text>
                                  <Text style={[styles.scoreTd, { width: 35, textAlign: 'center', color: '#334155' }]}>{b.sixes || 0}</Text>
                                  <Text style={[styles.scoreTd, { width: 55, textAlign: 'right', fontWeight: '600', color: '#0f172a' }]}>{b.strikeRate || '0.0'}</Text>
                                </View>
                              ))}
                            </View>
                          </ScrollView>

                          {/* Extras & Total Summary Bar */}
                          <View style={styles.scorecardSummaryBox}>
                            <View style={styles.scorecardSummaryRow}>
                              <Text style={styles.scorecardSummaryLabel}>Extras</Text>
                              <Text style={styles.scorecardSummaryVal}>
                                {inn.extras?.total || 0} ({inn.extras?.breakdown || 'wd 0, nb 0, b 0, lb 0'})
                              </Text>
                            </View>
                            <View style={[styles.scorecardSummaryRow, { borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 6, marginTop: 4 }]}>
                              <Text style={[styles.scorecardSummaryLabel, { fontWeight: '900', color: '#0f172a' }]}>TOTAL</Text>
                              <Text style={[styles.scorecardSummaryVal, { fontWeight: '900', color: '#b45309', fontSize: 13 }]}>
                                {inn.totalRuns || inn.score}/{inn.wickets || 0} ({inn.overs || '0.0'} Ov, CRR: {crrVal})
                              </Text>
                            </View>
                          </View>
                        </View>
                      ) : (
                        <View style={{ padding: 12, backgroundColor: '#f8fafc', borderRadius: 6 }}>
                          <Text style={{ color: '#475569', fontSize: 12 }}>Score: {inn.score || 'Innings in preparation'}</Text>
                        </View>
                      )}

                      {/* Overs Status & Active Bowler Banner in Home Scorecard */}
                      <View style={styles.homeOversBar}>
                        <View style={{ flex: 1, minWidth: 110 }}>
                          <Text style={styles.homeOversLabel}>CURRENT OVER</Text>
                          <Text style={styles.homeOversValue}>
                            Over {inn.currentOverNumber || (Math.floor(parseFloat(inn.overs || '0')) + 1)} ({inn.overs || '0.0'} / {inn.totalOvers || 20} Ov)
                          </Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 110 }}>
                          <Text style={styles.homeOversLabel}>OVERS REMAINING</Text>
                          <Text style={[styles.homeOversValue, { color: '#b45309' }]}>
                            {inn.oversRemaining ? `${inn.oversRemaining} Ov Left` : '0.0 Ov'}
                            {inn.ballsRemaining !== undefined ? ` (${inn.ballsRemaining} balls)` : ''}
                          </Text>
                        </View>
                        {inn.currentBowler && (
                          <View style={{ flex: 1, minWidth: 110 }}>
                            <Text style={styles.homeOversLabel}>CURRENT BOWLER</Text>
                            <Text style={[styles.homeOversValue, { color: '#005960' }]}>
                              {inn.currentBowler.name} (Active)
                            </Text>
                          </View>
                        )}
                      </View>

                      {/* Suspended Bowlers Warning */}
                      {Array.isArray(inn.suspendedBowlers) && inn.suspendedBowlers.length > 0 && (
                        <View style={[styles.homeSuspendedBanner, { flexDirection: 'row', alignItems: 'center' }]}>
                          <Ionicons name="hand-left-outline" size={14} color="#dc2626" style={{ marginRight: 6 }} />
                          <Text style={[styles.homeSuspendedText, { flex: 1 }]}>
                            Umpire Suspension (2 No-Balls): {inn.suspendedBowlers.map((b: any) => b.name).join(', ')} is suspended from bowling
                          </Text>
                        </View>
                      )}

                      {/* Bowling Figures Table */}
                      {inn.bowlers && inn.bowlers.length > 0 && (
                        <View style={{ marginTop: 14 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                              <Ionicons name="disc-outline" size={14} color="#0e184e" style={{ marginRight: 5 }} />
                              <Text style={styles.scorecardTableSubtitle}>BOWLING FIGURES</Text>
                            </View>
                            {inn.currentBowler && (
                              <View style={styles.homeActiveBowlerPill}>
                                <Text style={styles.homeActiveBowlerPillText}>Active: {inn.currentBowler.name}</Text>
                              </View>
                            )}
                          </View>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tableScrollWrapper}>
                            <View style={styles.scoreTable}>
                              <View style={styles.scoreTableHeader}>
                                <Text style={[styles.scoreTh, { width: 170 }]}>Bowler</Text>
                                <Text style={[styles.scoreTh, { width: 45, textAlign: 'center' }]}>O</Text>
                                <Text style={[styles.scoreTh, { width: 40, textAlign: 'center' }]}>M</Text>
                                <Text style={[styles.scoreTh, { width: 45, textAlign: 'center' }]}>R</Text>
                                <Text style={[styles.scoreTh, { width: 45, textAlign: 'center' }]}>W</Text>
                                <Text style={[styles.scoreTh, { width: 60, textAlign: 'right' }]}>ECON</Text>
                              </View>
                              {inn.bowlers.map((bw: any, bwIdx: number) => {
                                const isCurrent = !!(
                                  bw.isCurrentBowler ||
                                  (inn.currentBowler && (bw.playerId === inn.currentBowler.id || bw.name === inn.currentBowler.name))
                                );
                                const isSuspended = !!(
                                  bw.isSuspended ||
                                  (inn.suspendedBowlers || []).some((s: any) => s.id === bw.playerId || s.name === bw.name)
                                );

                                const subRecord = (inn.substitutions || []).find((s: any) =>
                                  s.oldBowlerId === bw.playerId || s.oldBowlerName === bw.name ||
                                  s.newBowlerId === bw.playerId || s.newBowlerName === bw.name
                                );

                                let badgeText = bw.subNote || '';
                                if (!badgeText) {
                                  if (isSuspended) {
                                    badgeText = 'Suspended (2 No-Balls)';
                                  } else if (subRecord) {
                                    if (subRecord.oldBowlerName === bw.name || subRecord.oldBowlerId === bw.playerId) {
                                      badgeText = subRecord.situation ? `Sub: ${subRecord.situation}` : 'Mid-Over Substituted';
                                    } else if (subRecord.isMidOver) {
                                      badgeText = 'Shared Over (Sub In)';
                                    }
                                  } else if (bw.overs && !bw.overs.endsWith('.0') && !isCurrent) {
                                    badgeText = `Mid-Over Sub (${bw.overs} ov)`;
                                  }
                                }

                                return (
                                  <View
                                    key={bw.id || bwIdx}
                                    style={[
                                      styles.scoreTableRow,
                                      bwIdx % 2 === 1 && styles.scoreTableRowAlt,
                                      isCurrent && { backgroundColor: '#f0fdfa' },
                                      isSuspended && { backgroundColor: '#fff1f2' }
                                    ]}
                                  >
                                    <View style={{ width: 170, paddingRight: 6 }}>
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                                        <Text style={[styles.scoreTd, { fontWeight: '700', color: isCurrent ? '#005960' : '#0f172a' }]}>
                                          {bw.name}
                                        </Text>
                                        {isCurrent && (
                                          <View style={styles.homeBowlingBadge}>
                                            <Text style={styles.homeBowlingBadgeText}>Bowling</Text>
                                          </View>
                                        )}
                                      </View>
                                      {isSuspended ? (
                                        <View style={styles.homeSuspendedPill}>
                                          <Text style={styles.homeSuspendedPillText}>Suspended (2 No-Balls)</Text>
                                        </View>
                                      ) : (bw.isQuotaFull || parseFloat(bw.overs || '0') >= (bw.maxQuota || 4.0)) ? (
                                        <View style={styles.homeQuotaPill}>
                                          <Text style={styles.homeQuotaPillText}>Quota Full ({bw.overs}/{bw.maxQuota || 4}.0 Ov)</Text>
                                        </View>
                                      ) : badgeText ? (
                                        <View style={styles.homeSubPill}>
                                          <Text style={styles.homeSubPillText}>{badgeText}</Text>
                                        </View>
                                      ) : null}
                                    </View>
                                    <Text style={[styles.scoreTd, { width: 45, textAlign: 'center', color: isCurrent ? '#005960' : '#334155', fontWeight: isCurrent ? '800' : 'normal' }]}>
                                      {bw.overs}
                                    </Text>
                                    <Text style={[styles.scoreTd, { width: 40, textAlign: 'center', color: '#334155' }]}>{bw.maidens || 0}</Text>
                                    <Text style={[styles.scoreTd, { width: 45, textAlign: 'center', color: '#334155' }]}>{bw.runs}</Text>
                                    <Text style={[styles.scoreTd, { width: 45, textAlign: 'center', fontWeight: '800', color: '#dc2626' }]}>{bw.wickets}</Text>
                                    <Text style={[styles.scoreTd, { width: 60, textAlign: 'right', fontWeight: '600', color: '#0f172a' }]}>
                                      {typeof bw.economy === 'number' ? bw.economy.toFixed(2) : bw.economy}
                                    </Text>
                                  </View>
                                );
                              })}
                            </View>
                          </ScrollView>
                        </View>
                      )}

                      {/* Fall of Wickets */}
                      {Array.isArray(inn.fallOfWickets) && inn.fallOfWickets.length > 0 && (
                        <View style={{ marginTop: 14 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                            <Ionicons name="flash-outline" size={14} color="#0e184e" style={{ marginRight: 5 }} />
                            <Text style={styles.scorecardTableSubtitle}>FALL OF WICKETS</Text>
                          </View>
                          <View style={styles.scorecardFowWrapper}>
                            {inn.fallOfWickets.map((f: any, fIdx: number) => (
                              <View key={fIdx} style={styles.scorecardFowChip}>
                                <Text style={styles.scorecardFowScore}>{f.score || '0'}/{f.wicket || (fIdx + 1)}</Text>
                                <Text style={styles.scorecardFowBatter}>({f.batter || 'Batter'}, {f.over || '0.0'} ov)</Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })
              ) : (
                <>
                  {/* Innings 1: SSK */}
                  <View style={styles.inningsHeaderRow}>
                    <Text style={styles.inningsTitle}>
                      {activeScorecardMatchData
                        ? `1st Innings: ${activeScorecardMatchData.teamA}`
                        : '1st Innings: Sivakasi Super Kings'}
                    </Text>
                    <Text style={styles.inningsScoreBadge}>
                      {activeScorecardMatchData?.scoreA || '162/8 (20.0 Ov)'}
                    </Text>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tableScrollWrapper}>
                    <View style={styles.scoreTable}>
                      <View style={styles.scoreTableHeader}>
                        <Text style={[styles.scoreTh, { width: 140 }]}>Batter</Text>
                        <Text style={[styles.scoreTh, { width: 130 }]}>Dismissal</Text>
                        <Text style={[styles.scoreTh, { width: 40, textAlign: 'center' }]}>R</Text>
                        <Text style={[styles.scoreTh, { width: 40, textAlign: 'center' }]}>B</Text>
                        <Text style={[styles.scoreTh, { width: 35, textAlign: 'center' }]}>4s</Text>
                        <Text style={[styles.scoreTh, { width: 35, textAlign: 'center' }]}>6s</Text>
                        <Text style={[styles.scoreTh, { width: 55, textAlign: 'right' }]}>SR</Text>
                      </View>
                      {[
                        { name: 'M. Anandhan', dis: 'c Balaji b Praveen', r: 52, b: 38, f: 5, s: 2, sr: '136.8' },
                        { name: 'C. Rajesh', dis: 'b Manikandan', r: 18, b: 15, f: 2, s: 0, sr: '120.0' },
                        { name: 'S. Karthik Raja (C/WK)', dis: 'c Muthukumar b Praveen', r: 41, b: 28, f: 4, s: 1, sr: '146.4' },
                        { name: 'D. Aravind', dis: 'run out (Saravanan)', r: 14, b: 12, f: 1, s: 0, sr: '116.7' },
                        { name: 'M. Vignesh', dis: 'not out', r: 22, b: 15, f: 2, s: 1, sr: '146.7' }
                      ].map((row, i) => (
                        <View key={i} style={[styles.scoreTableRow, i % 2 === 1 && styles.scoreTableRowAlt]}>
                          <Text style={[styles.scoreTd, { width: 140, fontWeight: '700', color: '#0f172a' }]}>{row.name}</Text>
                          <Text style={[styles.scoreTd, { width: 130, color: '#64748b' }]}>{row.dis}</Text>
                          <Text style={[styles.scoreTd, { width: 40, textAlign: 'center', fontWeight: '800', color: '#b45309' }]}>
                            {row.r}
                          </Text>
                          <Text style={[styles.scoreTd, { width: 40, textAlign: 'center', color: '#334155' }]}>{row.b}</Text>
                          <Text style={[styles.scoreTd, { width: 35, textAlign: 'center', color: '#334155' }]}>{row.f}</Text>
                          <Text style={[styles.scoreTd, { width: 35, textAlign: 'center', color: '#334155' }]}>{row.s}</Text>
                          <Text style={[styles.scoreTd, { width: 55, textAlign: 'right', fontWeight: '600', color: '#0f172a' }]}>{row.sr}</Text>
                        </View>
                      ))}
                    </View>
                  </ScrollView>

                  {/* Innings 2: VS */}
                  <View style={[styles.inningsHeaderRow, { marginTop: 18 }]}>
                    <Text style={styles.inningsTitle}>
                      {activeScorecardMatchData
                        ? `2nd Innings: ${activeScorecardMatchData.teamB}`
                        : '2nd Innings: Virudhunagar Strikers'}
                    </Text>
                    <Text style={styles.inningsScoreBadge}>
                      {activeScorecardMatchData?.scoreB || '164/5 (18.2 Ov)'}
                    </Text>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tableScrollWrapper}>
                    <View style={styles.scoreTable}>
                      <View style={styles.scoreTableHeader}>
                        <Text style={[styles.scoreTh, { width: 140 }]}>Batter</Text>
                        <Text style={[styles.scoreTh, { width: 130 }]}>Dismissal</Text>
                        <Text style={[styles.scoreTh, { width: 40, textAlign: 'center' }]}>R</Text>
                        <Text style={[styles.scoreTh, { width: 40, textAlign: 'center' }]}>B</Text>
                        <Text style={[styles.scoreTh, { width: 35, textAlign: 'center' }]}>4s</Text>
                        <Text style={[styles.scoreTh, { width: 35, textAlign: 'center' }]}>6s</Text>
                        <Text style={[styles.scoreTh, { width: 55, textAlign: 'right' }]}>SR</Text>
                      </View>
                      {[
                        { name: 'R. Saravanan', dis: 'c Karthik b Vignesh', r: 68, b: 42, f: 7, s: 3, sr: '161.9' },
                        { name: 'P. Muthukumar', dis: 'b Aravind', r: 34, b: 26, f: 3, s: 1, sr: '130.8' },
                        { name: 'S. Balaji (WK)', dis: 'lbw b Vignesh', r: 12, b: 10, f: 1, s: 0, sr: '120.0' },
                        { name: 'T. Manikandan (C)', dis: 'not out', r: 28, b: 18, f: 3, s: 1, sr: '155.6' },
                        { name: 'K. Ganesan', dis: 'not out', r: 14, b: 8, f: 1, s: 1, sr: '175.0' }
                      ].map((row, i) => (
                        <View key={i} style={[styles.scoreTableRow, i % 2 === 1 && styles.scoreTableRowAlt]}>
                          <Text style={[styles.scoreTd, { width: 140, fontWeight: '700', color: '#0f172a' }]}>{row.name}</Text>
                          <Text style={[styles.scoreTd, { width: 130, color: '#64748b' }]}>{row.dis}</Text>
                          <Text style={[styles.scoreTd, { width: 40, textAlign: 'center', fontWeight: '800', color: '#b45309' }]}>
                            {row.r}
                          </Text>
                          <Text style={[styles.scoreTd, { width: 40, textAlign: 'center', color: '#334155' }]}>{row.b}</Text>
                          <Text style={[styles.scoreTd, { width: 35, textAlign: 'center', color: '#334155' }]}>{row.f}</Text>
                          <Text style={[styles.scoreTd, { width: 35, textAlign: 'center', color: '#334155' }]}>{row.s}</Text>
                          <Text style={[styles.scoreTd, { width: 55, textAlign: 'right', fontWeight: '600', color: '#0f172a' }]}>{row.sr}</Text>
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                </>
              )}

            </ScrollView>

            <TouchableOpacity style={styles.btnActionPrimary} onPress={() => setScorecardModalVisible(false)}>
              <Text style={styles.btnActionPrimaryText}>Close Scorecard</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── PLAYER PROFILE MODAL ────────────────────────────────────────── */}
      <Modal
        visible={!!selectedPlayerModal}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedPlayerModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.playerModalBox, isMobile && { width: '96%', maxHeight: '92%', padding: 16 }]}>
            {selectedPlayerModal && (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
                {/* Header with Avatar & Close Button */}
                <View style={styles.modalHeaderRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
                    {resolveImageUrl(selectedPlayerModal.photo || (selectedPlayerModal as any).image || (selectedPlayerModal as any).image_path) ? (
                      <Image
                        source={{ uri: resolveImageUrl(selectedPlayerModal.photo || (selectedPlayerModal as any).image || (selectedPlayerModal as any).image_path)! }}
                        style={[styles.playerAvatar, { width: 50, height: 50, borderRadius: 25, resizeMode: 'cover', overflow: 'hidden' }]}
                      />
                    ) : (
                      <LinearGradient
                        colors={selectedPlayerModal.avatarColor || ['#1e3a8a', '#3b82f6']}
                        style={[styles.playerAvatar, { width: 50, height: 50, borderRadius: 25 }]}
                      >
                        <Text style={[styles.playerAvatarText, { fontSize: 18 }]}>
                          {selectedPlayerModal.name
                            .split(' ')
                            .map((w: string) => w[0])
                            .join('')
                            .slice(0, 2)}
                        </Text>
                      </LinearGradient>
                    )}
                    <View style={{ marginLeft: 12, flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={styles.playerIdTag}>{selectedPlayerModal.id}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Ionicons name="checkmark-circle" size={11} color="#059669" style={{ marginRight: 3 }} />
                          <Text style={styles.playerVerifiedTag}>Official Record</Text>
                        </View>
                      </View>
                      <Text style={[styles.modalTitle, { fontSize: 17 }]}>{selectedPlayerModal.name}</Text>
                      <Text style={styles.modalSub}>
                        {selectedPlayerModal.categoryLabel || "Senior Men's Division"}
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={styles.modalCloseCircleBtn}
                    onPress={() => setSelectedPlayerModal(null)}
                  >
                    <Ionicons name="close" size={20} color="#0f172a" />
                  </TouchableOpacity>
                </View>

                {/* Featured Milestone Highlight Card in Modal */}
                <View style={{
                  backgroundColor: '#fffdf5',
                  borderColor: '#fde68a',
                  borderWidth: 1.5,
                  borderRadius: 12,
                  padding: 14,
                  marginBottom: 14,
                  marginTop: 4
                }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Ionicons name="trophy" size={13} color="#b45309" style={{ marginRight: 5 }} />
                      <Text style={{ color: '#b45309', fontWeight: '900', fontSize: 12.5, letterSpacing: 0.5 }}>
                        {(selectedPlayerModal.milestoneBadge || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim() || 'OFFICIAL DISTRICT MATCH RECORD'}
                      </Text>
                    </View>
                    <View style={{ backgroundColor: '#fef3c7', borderColor: '#fde68a', borderWidth: 1, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 }}>
                      <Text style={{ color: '#92400e', fontSize: 10.5, fontWeight: '800' }}>
                        MILESTONE
                      </Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                    <Ionicons name="flash" size={18} color="#b45309" style={{ marginRight: 6 }} />
                    <Text style={{ color: '#0f172a', fontWeight: '900', fontSize: 18 }}>
                      {selectedPlayerModal.matchPerformance || `${selectedPlayerModal.stats?.hs || '0'} Runs Milestone`}
                    </Text>
                  </View>

                  {selectedPlayerModal.matchVs && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                      <Ionicons name="location-outline" size={13} color="#64748b" style={{ marginRight: 4 }} />
                      <Text style={{ color: '#334155', fontSize: 13, fontWeight: '600' }}>
                        {selectedPlayerModal.matchVs}
                      </Text>
                    </View>
                  )}

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 4, paddingTop: 8, borderTopColor: '#fef3c7', borderTopWidth: 1 }}>
                    {selectedPlayerModal.stats?.sr && (
                      <Text style={{ color: '#475569', fontSize: 12 }}>
                        <Text style={{ fontWeight: '700', color: '#0f172a' }}>Strike Rate: </Text>
                        {selectedPlayerModal.stats.sr}
                      </Text>
                    )}
                    {selectedPlayerModal.stats?.econ && (
                      <Text style={{ color: '#475569', fontSize: 12 }}>
                        <Text style={{ fontWeight: '700', color: '#0f172a' }}>Economy: </Text>
                        {selectedPlayerModal.stats.econ}
                      </Text>
                    )}
                    {selectedPlayerModal.stats?.best && (
                      <Text style={{ color: '#475569', fontSize: 12 }}>
                        <Text style={{ fontWeight: '700', color: '#0f172a' }}>Best Spell: </Text>
                        {selectedPlayerModal.stats.best}
                      </Text>
                    )}
                  </View>
                </View>

                {/* Player Affiliation & Profile Logistics */}
                <Text style={[styles.inningsTitle, { marginBottom: 8, fontSize: 13.5 }]}>Player & Affiliation Details</Text>
                <View style={[styles.playerModalMetaBox, { marginBottom: 14 }]}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    <View style={{ width: '48%', minWidth: 135 }}>
                      <Text style={{ fontSize: 10.5, color: '#64748b', fontWeight: '700' }}>TEAM</Text>
                      <Text style={{ fontSize: 13, color: '#0f172a', fontWeight: '800', marginTop: 1 }}>
                        {selectedPlayerModal.team}
                      </Text>
                    </View>
                    <View style={{ width: '48%', minWidth: 135 }}>
                      <Text style={{ fontSize: 10.5, color: '#64748b', fontWeight: '700' }}>TALUK CENTER</Text>
                      <Text style={{ fontSize: 13, color: '#0f172a', fontWeight: '800', marginTop: 1 }}>
                        {selectedPlayerModal.taluk} District Center
                      </Text>
                    </View>
                    <View style={{ width: '48%', minWidth: 135, marginTop: 4 }}>
                      <Text style={{ fontSize: 10.5, color: '#64748b', fontWeight: '700' }}>BATTING STYLE</Text>
                      <Text style={{ fontSize: 12.5, color: '#334155', fontWeight: '700', marginTop: 1 }}>
                        {selectedPlayerModal.battingStyle || 'Right Hand Bat'}
                      </Text>
                    </View>
                    <View style={{ width: '48%', minWidth: 135, marginTop: 4 }}>
                      <Text style={{ fontSize: 10.5, color: '#64748b', fontWeight: '700' }}>BOWLING STYLE</Text>
                      <Text style={{ fontSize: 12.5, color: '#334155', fontWeight: '700', marginTop: 1 }}>
                        {selectedPlayerModal.bowlingStyle || 'Right Arm Medium'}
                      </Text>
                    </View>
                    <View style={{ width: '48%', minWidth: 135, marginTop: 4 }}>
                      <Text style={{ fontSize: 10.5, color: '#64748b', fontWeight: '700' }}>PLAYING ROLE</Text>
                      <Text style={{ fontSize: 12.5, color: '#334155', fontWeight: '700', marginTop: 1 }}>
                        {selectedPlayerModal.roleLabel || selectedPlayerModal.playingRole || 'Player'}
                      </Text>
                    </View>
                    <View style={{ width: '48%', minWidth: 135, marginTop: 4 }}>
                      <Text style={{ fontSize: 10.5, color: '#64748b', fontWeight: '700' }}>REGISTRATION</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 1 }}>
                        <Ionicons name="checkmark-circle" size={12} color="#15803d" style={{ marginRight: 4 }} />
                        <Text style={{ fontSize: 12.5, color: '#15803d', fontWeight: '800' }}>
                          Verified District Panel
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                {/* Season & Career Statistics */}
                <Text style={[styles.inningsTitle, { marginBottom: 8, fontSize: 13.5 }]}>Career Statistics Overview</Text>
                <View style={[styles.playerModalStatsRow, { marginBottom: 14 }]}>
                  <View style={styles.pmsItem}>
                    <Text style={styles.pmsVal}>{selectedPlayerModal.stats?.mat || 0}</Text>
                    <Text style={styles.pmsLabel}>Matches</Text>
                  </View>
                  <View style={styles.pmsItem}>
                    <Text style={styles.pmsVal}>{selectedPlayerModal.stats?.runs || 0}</Text>
                    <Text style={styles.pmsLabel}>Runs</Text>
                  </View>
                  <View style={styles.pmsItem}>
                    <Text style={styles.pmsVal}>{selectedPlayerModal.stats?.hs || '-'}</Text>
                    <Text style={styles.pmsLabel}>HS</Text>
                  </View>
                  <View style={styles.pmsItem}>
                    <Text style={styles.pmsVal}>{selectedPlayerModal.stats?.avg || '-'}</Text>
                    <Text style={styles.pmsLabel}>Avg</Text>
                  </View>
                  <View style={styles.pmsItem}>
                    <Text style={styles.pmsVal}>{selectedPlayerModal.stats?.wkts || 0}</Text>
                    <Text style={styles.pmsLabel}>Wickets</Text>
                  </View>
                  <View style={styles.pmsItem}>
                    <Text style={styles.pmsVal}>{selectedPlayerModal.stats?.catches || 0}</Text>
                    <Text style={styles.pmsLabel}>Catches</Text>
                  </View>
                </View>

                {/* Player Biography */}
                {selectedPlayerModal.bio ? (
                  <View style={{ marginBottom: 16 }}>
                    <Text style={[styles.inningsTitle, { marginBottom: 6, fontSize: 13.5 }]}>Performance Narrative</Text>
                    <View style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0', borderWidth: 1, borderRadius: 10, padding: 12 }}>
                      <Text style={{ color: '#475569', fontSize: 12.5, lineHeight: 19 }}>
                        {selectedPlayerModal.bio}
                      </Text>
                    </View>
                  </View>
                ) : null}

                {/* Close Profile Button */}
                <TouchableOpacity
                  style={[styles.btnGoldSm, { marginTop: 4, paddingVertical: 12 }]}
                  onPress={() => setSelectedPlayerModal(null)}
                >
                  <Text style={[styles.btnGoldSmText, { fontSize: 14 }]}>Close Record Details</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* ─── LIGHTBOX IMAGE MODAL ────────────────────────────────────────── */}
      <Modal visible={!!lightboxImage} transparent animationType="fade" onRequestClose={() => setLightboxImage(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.lightboxBox}>
            <TouchableOpacity style={styles.lightboxCloseBtn} onPress={() => setLightboxImage(null)}>
              <Ionicons name="close" size={24} color="#ffffff" />
            </TouchableOpacity>
            {lightboxImage && (
              <View style={{ alignItems: 'center' }}>
                <Image source={lightboxImage.uri} style={styles.lightboxImg} resizeMode="contain" />
                <Text style={styles.lightboxCaption}>{lightboxImage.caption}</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* ─── NEWS CIRCULAR MODAL ─────────────────────────────────────────── */}
      <Modal visible={!!activeNewsModal} transparent animationType="fade" onRequestClose={() => setActiveNewsModal(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.newsModalBox}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.badgeGoldText}>OFFICIAL FEDERATION CIRCULAR</Text>
                <Text style={styles.modalTitle}>{activeNewsModal?.title}</Text>
                <Text style={styles.modalSub}>{activeNewsModal?.date}</Text>
              </View>
              <TouchableOpacity onPress={() => setActiveNewsModal(null)}>
                <Ionicons name="close" size={20} color="#0f172a" />
              </TouchableOpacity>
            </View>
            <Text style={styles.newsModalContent}>{activeNewsModal?.content}</Text>
            <TouchableOpacity style={styles.btnGoldSm} onPress={() => setActiveNewsModal(null)}>
              <Text style={styles.btnGoldSmText}>Close Circular</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Official ICC & TNCA Broadcast Umpire Signal Overlay */}
      <UmpireSignalOverlay
        event={activeUmpireSignal}
        onDismiss={() => setActiveUmpireSignal(null)}
      />

      {/* Umpire Signals Showcase Gallery Modal */}
      <UmpireSignalsGalleryModal
        visible={showUmpireGallery}
        onClose={() => setShowUmpireGallery(false)}
        onSelectSignal={(sigType) => {
          setActiveUmpireSignal({
            type: sigType,
            overText: 'CFVD League Live Showcase • Kamarajar Stadium'
          });
        }}
      />

      {/* Full-Screen Video Preloader / Intro Player */}
      {showIntroVideo && (
        <VideoPreloader onComplete={() => setShowIntroVideo(false)} />
      )}

      {/* Dynamic Admin-Controlled Home Portal Popup */}
      {homePopupConfig && (
        <Modal
          visible={showHomePopup}
          transparent
          animationType="fade"
          onRequestClose={() => setShowHomePopup(false)}
        >
          <View style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 16
          }}>
            <View style={{
              width: '100%',
              maxWidth: 460,
              backgroundColor: '#ffffff',
              borderRadius: 18,
              overflow: 'hidden',
              borderWidth: 1.5,
              borderColor: '#fde68a',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 12 },
              shadowOpacity: 0.25,
              shadowRadius: 24,
              elevation: 14
            }}>
              <View style={{ position: 'relative' }}>
                <Image
                  source={resolveHomePopupImageSource(homePopupConfig.imageKey, homePopupConfig.customImageUrl)}
                  style={{ width: '100%', height: 160 }}
                  resizeMode="cover"
                />
                <View style={{
                  position: 'absolute',
                  top: 12,
                  left: 12,
                  backgroundColor: '#d97706',
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 6
                }}>
                  <Text style={{ color: '#ffffff', fontSize: 10.5, fontWeight: '800' }}>
                    🏏 {homePopupConfig.badgeText || 'OFFICIAL CFVD NOTICE'}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowHomePopup(false)}
                  activeOpacity={0.8}
                  style={{
                    position: 'absolute',
                    top: 10,
                    right: 10,
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor: 'rgba(15, 23, 42, 0.72)',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <Text style={{ color: '#ffffff', fontSize: 14, fontWeight: '800' }}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={{ padding: 18 }}>
                <Text style={{ fontSize: 17, fontWeight: '900', color: '#0f172a', lineHeight: 23 }}>
                  {homePopupConfig.title}
                </Text>
                {Boolean(homePopupConfig.message) && (
                  <Text style={{ fontSize: 13.5, color: '#475569', marginTop: 8, lineHeight: 20 }}>
                    {homePopupConfig.message}
                  </Text>
                )}
                {Boolean(homePopupConfig.highlightText) && (
                  <View style={{
                    backgroundColor: '#fffbeb',
                    borderWidth: 1,
                    borderColor: '#fde68a',
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                    marginTop: 12
                  }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#92400e', lineHeight: 17 }}>
                      ⚖️ {homePopupConfig.highlightText}
                    </Text>
                  </View>
                )}

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                  <TouchableOpacity
                    onPress={() => {
                      setShowHomePopup(false);
                      const dest = homePopupConfig.buttonDestination;
                      if (dest === 'register') {
                        router.push('/register');
                      } else if (dest === 'rules') {
                        scrollToSection('rules');
                      } else if (dest === 'tournaments') {
                        scrollToSection('tournaments');
                      } else {
                        scrollToSection('matchCentre');
                      }
                    }}
                    activeOpacity={0.85}
                    style={{
                      flex: 1,
                      backgroundColor: '#d97706',
                      borderRadius: 10,
                      paddingVertical: 12,
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Text style={{ color: '#ffffff', fontSize: 13.5, fontWeight: '800' }}>
                      {homePopupConfig.buttonText || 'View Details →'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setShowHomePopup(false)}
                    activeOpacity={0.8}
                    style={{
                      paddingHorizontal: 16,
                      paddingVertical: 12,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: '#cbd5e1',
                      backgroundColor: '#f8fafc',
                      justifyContent: 'center'
                    }}
                  >
                    <Text style={{ color: '#475569', fontSize: 13, fontWeight: '700' }}>Close</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        </Modal>
      )}
      {/* Reusable Select Options Dropdown Modal */}
      <Modal
        visible={!!activeDropdown}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveDropdown(null)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setActiveDropdown(null)}
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 20
          }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 360,
              backgroundColor: '#ffffff',
              borderRadius: 12,
              borderWidth: 1,
              borderColor: '#e2e8f0',
              overflow: 'hidden',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 10 },
              shadowOpacity: 0.2,
              shadowRadius: 20,
              elevation: 12
            }}
          >
            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              paddingVertical: 12,
              backgroundColor: '#f8fafc',
              borderBottomWidth: 1,
              borderBottomColor: '#e2e8f0'
            }}>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0e184e' }}>
                Select {activeDropdown?.title}
              </Text>
              <TouchableOpacity onPress={() => setActiveDropdown(null)}>
                <Ionicons name="close" size={18} color="#64748b" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 320 }}>
              {(activeDropdown?.options || []).map((opt) => {
                const isSelected = opt.id === activeDropdown?.selectedId;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    onPress={() => {
                      const cb = activeDropdown?.onSelect;
                      setActiveDropdown(null);
                      if (cb) cb(opt.id);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 16,
                      paddingVertical: 12,
                      borderBottomWidth: 1,
                      borderBottomColor: '#f1f5f9',
                      backgroundColor: isSelected ? '#fffbeb' : '#ffffff'
                    }}
                  >
                    <Text style={{
                      fontSize: 13,
                      fontWeight: isSelected ? '800' : '600',
                      color: isSelected ? '#b45309' : '#1e293b',
                      flex: 1
                    }}>
                      {opt.label}
                    </Text>
                    {isSelected && <Ionicons name="checkmark-circle" size={17} color="#d97706" />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}
