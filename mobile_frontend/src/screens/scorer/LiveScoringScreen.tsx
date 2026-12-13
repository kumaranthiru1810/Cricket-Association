
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  useWindowDimensions,
  Modal,
  Platform,
  TextInput,
  ActivityIndicator,
  Image
} from 'react-native';
import { router } from 'expo-router';
import { useScorerNavigation } from '../../navigation/ScorerNavigationContext';

const milestoneBatsmanImage = require('../../../assets/milestone_batsman.png');
const centuryBatsmanImage = require('../../../assets/century_batsman.jpg');
import SharedFooter from '../../components/scorer/SharedFooter';
import { ScorerApi, getCurrentUser } from '../../services/api';
import { ClockPickerModal, calculateDurationMinutes, parseTimeString } from '../../components/common/ClockPickerModal';
import CricketRulesModal, { CricketRuleType } from '../../components/scorer/CricketRulesModal';
const CricketConfetti = React.lazy(() => import('../../components/common/CricketConfetti'));
const CricketFigurine3D = React.lazy(() => import('../../components/common/CricketFigurine3D'));
import InteractiveWagonWheelModal, { ShotDirectionResult } from '../../components/analytics/InteractiveWagonWheelModal';
import UmpireSignalOverlay, { UmpireSignalEvent, UmpireSignalsGalleryModal, UmpireSignalType } from '../../components/common/UmpireSignalOverlay';
import FieldingEventOverlay, { FieldingEventData, FieldingEventType } from '../../components/common/FieldingEventOverlay';
import BroadcastLiveBallAction from '../../components/common/BroadcastLiveBallAction';
import CalculationSettingsManagement from '../../admin/components/CalculationSettingsManagement';
import DynamicDlsWorkflowPanel from '../../components/scorer/DynamicDlsWorkflowPanel';
import { DeliveryInspectionModal } from '../../components/scorer/DeliveryInspectionModal';
import CricketLoader from '../../components/common/CricketLoader';

const IMG_LOGO = require('../../../assets/logo_transparent.png');
const IMG_CHAMPIONS = require('../../../assets/cricket_champions.png');
const IMG_END_INNINGS = require('../../../assets/cricket_end_innings.png');
const IMG_MAN_OF_THE_MATCH = require('../../../assets/man_of_the_match.png');
const catchMilestoneImage = require('../../../assets/catch_milestone.jpg');
const bestBowlerImage = require('../../../assets/best_bowler.png');
const runOutMilestoneImage = require('../../../assets/run_out_milestone.png');
const keeperDismissalImage = require('../../../assets/keeper_dismissal.png');
const overthrowImage = require('../../../assets/overthrow.jpg');
const deadBallImage = require('../../../assets/popups/popup_deadball.jpg');
const doubleCenturyImage = require('../../../assets/double_century_200.jpg');
const team50Image = require('../../../assets/team_50.jpg');
const team100Image = require('../../../assets/team_100.jpg');

const STANDARD_BREAK_OPTIONS = [
  { label: 'Tea break', icon: '☕', sub: 'Afternoon tea interval' },
  { label: 'Lunch', icon: '🍽️', sub: 'Lunch interval' },
  { label: 'Drinks', icon: '🥤', sub: 'Drinks break' },
  { label: 'Rain break', icon: '🌧️', sub: 'Weather interruption' },
  { label: 'Bad light', icon: '⛅', sub: 'Low visibility interruption' },
  { label: 'Innings break', icon: '🏏', sub: 'Change of innings' },
  { label: 'Player Injury', icon: '🩹', sub: 'Physio / medical attention' },
  { label: 'Ground Inspection', icon: '🌱', sub: 'Umpires inspection' },
  { label: 'Sight Screen Delay', icon: '🛑', sub: 'Sight screen adjustment' },
  { label: 'Ball Lost / Damage', icon: '⚾', sub: 'Ball replacement' },
  { label: 'Other / Custom Break', icon: '✏️', sub: 'Type custom break reason below' }
];

export const RECENT_OVER_THEMES = [
  {
    name: 'amber',
    badgeBg: '#fef3c7',
    badgeBorder: '#f59e0b',
    badgeText: '#b45309',
    chipBg: '#fffdf5',
    chipBorder: '#f59e0b',
    subText: '#d97706',
    dotText: '#78350f',
  },
  {
    name: 'cyan',
    badgeBg: '#e0f2fe',
    badgeBorder: '#0284c7',
    badgeText: '#0369a1',
    chipBg: '#f0f9ff',
    chipBorder: '#38bdf8',
    subText: '#0284c7',
    dotText: '#0c4a6e',
  },
  {
    name: 'emerald',
    badgeBg: '#d1fae5',
    badgeBorder: '#059669',
    badgeText: '#047857',
    chipBg: '#f0fdf4',
    chipBorder: '#34d399',
    subText: '#059669',
    dotText: '#064e3b',
  },
  {
    name: 'purple',
    badgeBg: '#ede9fe',
    badgeBorder: '#7c3aed',
    badgeText: '#6d28d9',
    chipBg: '#faf5ff',
    chipBorder: '#a855f7',
    subText: '#7c3aed',
    dotText: '#4c1d95',
  },
];

const STANDARD_PENALTY_REASONS = [
  'Ball hit helmet in field of play (5 Penalty Runs)',
  'Player entering without permission touches ball in play',
  'Fielding the ball wilfully fielding it otherwise',
  "Changing ball's condition unlawfully",
  "Batter's attempt to distract striker / bowler",
  'Deliberate distraction or obstruction of batsman',
  'Time wasting by fielding side',
  'Fielder damaging the pitch',
  'Batter damaging the pitch (Deliberate)',
  'Unfair play / Unsportsmanlike conduct',
  'Dissent towards umpire decision'
];

const STANDARD_POSTPONE_REASONS = [
  '🌧️ Heavy Rain / Downpour',
  '⚠️ Wet Outfield / Unfit Pitch',
  '🌑 Bad Light / Low Visibility',
  '⚡ Floodlight / Power Failure',
  '🛡️ Ground Security / Safety',
  '🤝 Captains Mutual Agreement',
  '🚨 Medical / Force Majeure',
  '⏳ Playing Conditions Unplayable'
];


const BALL_TYPE_OPTIONS = [
  'Good Length',
  'Yorker',
  'Bouncer',
  'Slow Bouncer',
  'In-Swinger',
  'Out-Swinger',
  'Off Cutter',
  'Leg Cutter',
  'Slower Ball',
  'Full Toss',
  'Short Pitch'
];

const SHOT_TYPE_OPTIONS = [
  'Defensive',
  'Forward Defence',
  'Backfoot Defence',
  'Cover Drive',
  'Straight Drive',
  'On Drive',
  'Square Cut',
  'Late Cut',
  'Pull',
  'Hook',
  'Sweep',
  'Reverse Sweep',
  'Flick',
  'Glance',
  'Upper Cut',
  'Lofted Shot',
  'Left Alone',
  'No Shot'
];

export const FIELDING_ACTIONS = [
  { label: 'Clean Collect', icon: '⚡', desc: 'Clean ball gathering & pickup' },
  { label: 'Pick and Throw', icon: '🎯', desc: 'Sharp pick up and return throw' },
  { label: 'Relay Throw', icon: '🔄', desc: 'Outfield relay to keeper/bowler' },
  { label: 'Direct Hit', icon: '💥', desc: 'Direct hit on the stumps' },
  { label: 'Boundary Save (4 Runs Saved)', icon: '🛡️', desc: 'Spectacular sliding boundary stop' },
  { label: 'Slide and Miss', icon: '🏃', desc: 'Attempted slide but missed ball' },
  { label: 'Misfield', icon: '⚠️', desc: 'Fumble or misjudged collection' },
  { label: 'Dropped Catch', icon: '❌', desc: 'Spilled catching opportunity' },
  { label: 'Overthrow Conceded', icon: '🚨', desc: 'Errant throw allowing extra runs' }
];

export const DEFAULT_CFVD_UMPIRES_LIST = [
  { id: 'UMP-101', name: 'K. Sundaram', qualification: 'TNCA State Panel Lead Umpire' },
  { id: 'UMP-102', name: 'P. Velmurugan', qualification: 'TNCA Certified Senior Arbiter' },
  { id: 'UMP-201', name: 'K. Marimuthu', qualification: 'BCCI Level 1 Certified Arbiter' },
  { id: 'UMP-202', name: 'M. Ramanathan', qualification: 'CFVD Senior Match Arbiter' },
  { id: 'UMP-203', name: 'S. Dhanushkodi', qualification: 'District Panel Lead Umpire' },
  { id: 'UMP-204', name: 'R. Senthil Kumar', qualification: 'Certified Match Official' }
];

const LiveDrawerClock = React.memo(({ textStyle }: { textStyle: any }) => {
  const [timeStr, setTimeStr] = useState<string>('');
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }));
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);
  return <Text style={textStyle}>{timeStr || '11:34:00 am'}</Text>;
});
LiveDrawerClock.displayName = 'LiveDrawerClock';

const BOWLER_ROLE_PRIORITY: Record<string, number> = {
  BOWLER: 0,
  ALL_ROUNDER: 1,
  ALLROUNDER: 1,
  WICKET_KEEPER: 2,
  WICKETKEEPER: 2,
  WK: 2,
  BATTER: 3,
  BATSMAN: 3,
};

const getBowlerRolePriority = (role?: string): number => {
  const normalized = (role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  return BOWLER_ROLE_PRIORITY[normalized] ?? 4;
};

const sortBowlersByRole = (players: any[]): any[] =>
  [...players].sort((a, b) => getBowlerRolePriority(a.role) - getBowlerRolePriority(b.role));

export default function LiveScoringScreen() {
  const { navigate, params, onExit } = useScorerNavigation();
  const { width } = useWindowDimensions();
  const isDesktop = width > 768;
  const matchId = params?.matchId ||
    (Platform.OS === 'web' && typeof window !== 'undefined'
      ? (new URL(window.location.href).searchParams.get('matchId') || localStorage.getItem('cfvd_last_scorer_match_id'))
      : null) ||
    'M002';
  const styles = useMemo(() => getStyles(isDesktop), [isDesktop]);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        localStorage.setItem('cfvd_last_scorer_screen', 'LiveScoring');
        if (matchId) {
          localStorage.setItem('cfvd_last_scorer_match_id', matchId);
          const currentUrl = new URL(window.location.href);
          let changed = false;
          if (currentUrl.searchParams.has('scorerScreen')) {
            currentUrl.searchParams.delete('scorerScreen');
            changed = true;
          }
          if (currentUrl.pathname !== '/scorer/live') {
            currentUrl.pathname = '/scorer/live';
            changed = true;
          }
          if (currentUrl.searchParams.get('matchId') !== matchId) {
            currentUrl.searchParams.set('matchId', matchId);
            changed = true;
          }
          if (changed) {
            window.history.replaceState({ appScreen: 'Scorer', scorerScreen: 'LiveScoring', matchId }, '', currentUrl.toString());
          }
        }
      } catch (e) { }
    }
  }, [matchId]);

  const currentUser = getCurrentUser();
  const [profileUser, setProfileUser] = useState<any>(currentUser);

  useEffect(() => {
    ScorerApi.getMe()
      .then((res: any) => {
        const u = res?.user || res?.data;
        if (u) {
          setProfileUser(u);
        }
      })
      .catch(() => { });

    let isMounted = true;
    ScorerApi.getOfficials()
      .then((res: any) => {
        if (!isMounted || !res || !Array.isArray(res.officials)) return;
        const umps = res.officials.filter((o: any) =>
          o.role === 'UMPIRE' ||
          (o.id && String(o.id).toUpperCase().startsWith('UMP')) ||
          (o.specialization && String(o.specialization).toLowerCase().includes('umpire')) ||
          (o.qualification && String(o.qualification).toLowerCase().includes('umpire'))
        );
        if (umps.length > 0) {
          const combined = [...umps];
          const seen = new Set(umps.map((u: any) => (u.name || u.umpireName || '').toLowerCase().trim()));
          DEFAULT_CFVD_UMPIRES_LIST.forEach((def) => {
            if (!seen.has(def.name.toLowerCase().trim())) {
              combined.push(def);
            }
          });
          setRegisteredUmpiresList(combined);
        }
      })
      .catch(() => { });
    return () => { isMounted = false; };
  }, []);

  const activeUser = profileUser || currentUser;
  const scorerEmail = activeUser?.email || 'palaniselvi2004@gmail.com';
  const scorerName = (
    activeUser?.name ||
    activeUser?.full_name ||
    (activeUser?.email ? activeUser.email.split('@')[0] : '') ||
    'S. Ramesh'
  ).trim();

  const scorerCertLevel = (
    activeUser?.certificationLevel ||
    activeUser?.scorer_details?.certification_level ||
    activeUser?.scorer_details?.certificationLevel ||
    'District Certified'
  ).trim();

  const scorerInitials = scorerName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w: string) => w[0]?.toUpperCase() || '')
    .join('') || 'SC';

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);

  // Loading States (Only initial load shows full-screen spinner; background refreshes are seamless)
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [apiError, setApiError] = useState<string | null>(null);

  // Real Persistent Match & Innings State from MongoDB
  const [matchInfo, setMatchInfo] = useState<any>(null);
  const [runs, setRuns] = useState<number>(0);
  const [wickets, setWickets] = useState<number>(0);
  const [balls, setBalls] = useState<number>(0);
  const ballsRef = useRef<number>(0);
  const [matchStatus, setMatchStatus] = useState<string>('LIVE');
  const matchStatusRef = useRef<string>('LIVE');
  useEffect(() => {
    matchStatusRef.current = matchStatus;
  }, [matchStatus]);
  const [isInningsBreak, setIsInningsBreak] = useState<boolean>(false);
  const [isMatchEnded, setIsMatchEnded] = useState<boolean>(false);
  const [confettiActive, setConfettiActive] = useState<boolean>(true);
  const [targetRuns, setTargetRuns] = useState<number | null>(null);
  const [allInningsList, setAllInningsList] = useState<any[]>([]);

  const playVictoryFanfare = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          ctx.resume();
        }
        const notes = [
          { freq: 261.63, start: 0, dur: 0.15 }, // C4
          { freq: 329.63, start: 0.15, dur: 0.15 }, // E4
          { freq: 392.00, start: 0.30, dur: 0.18 }, // G4
          { freq: 523.25, start: 0.48, dur: 0.55 }, // C5 High
        ];
        notes.forEach(({ freq, start, dur }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
          gain.gain.setValueAtTime(0.001, ctx.currentTime + start);
          gain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + start + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + start);
          osc.stop(ctx.currentTime + start + dur);
        });
      } catch (_e) { }
    }
  };

  // Striker, Non-Striker & Bowler
  const [striker, setStriker] = useState<any>(null);
  const [nonStriker, setNonStriker] = useState<any>(null);
  const [bowler, setBowler] = useState<any>(null);

  // Over Status & Next Bowler Modal
  const [isOverComplete, setIsOverComplete] = useState<boolean>(false);
  const isOverCompleteRef = useRef<boolean>(false);
  const liveStateSeqRef = useRef<number>(0);
  const lastEndOverAtRef = useRef<number>(0);
  const [previousBowlerId, setPreviousBowlerId] = useState<string | null>(null);
  const [bowlingSquad, setBowlingSquad] = useState<any[]>([]);
  const [showBowlerModal, setShowBowlerModal] = useState<boolean>(false);
  const [selectedNextBowlerId, setSelectedNextBowlerId] = useState<string>('');
  const [nextBowlerSearch, setNextBowlerSearch] = useState<string>('');
  const [customNextBowlerMode, setCustomNextBowlerMode] = useState<boolean>(false);
  const [customNextBowlerName, setCustomNextBowlerName] = useState<string>('');
  const [potmModalOpen, setPotmModalOpen] = useState<boolean>(false);
  const [potmCandidates, setPotmCandidates] = useState<Array<{ id: string; name: string; teamName: string; role: string; rating: number | null }>>([]);
  const [selectedPotmId, setSelectedPotmId] = useState<string>('');
  const [isLoadingPotm, setIsLoadingPotm] = useState<boolean>(false);
  const [isSavingPotm, setIsSavingPotm] = useState<boolean>(false);
  const [isSubmittingBowler, setIsSubmittingBowler] = useState<boolean>(false);
  const [bowlerErrorMessage, setBowlerErrorMessage] = useState<string | null>(null);

  // Delivery Submission State
  const [isSubmittingDelivery, setIsSubmittingDelivery] = useState<boolean>(false);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [syncStatus, setSyncStatus] = useState<'synced' | 'syncing' | 'offline'>('synced');
  const buttonTapTimeRef = useRef<Record<string, number>>({});
  const deliveryQueueRef = useRef<Array<{ id: string; payload: any; snapshot: any; meta: any }>>([]);
  const isFlushingQueueRef = useRef<boolean>(false);
  const flushPromiseRef = useRef<Promise<void> | null>(null);
  const [isUndoing, setIsUndoing] = useState<boolean>(false);
  const [isUndoingDelivery, setIsUndoingDelivery] = useState<boolean>(false);
  const [isStartingNextInnings, setIsStartingNextInnings] = useState<boolean>(false);

  // Comprehensive Wicket & Dismissal State
  const [showWicketModal, setShowWicketModal] = useState<boolean>(false);
  const [wicketStep, setWicketStep] = useState<1 | 2>(1);
  const [battingSquad, setBattingSquad] = useState<any[]>([]);
  const [battingSubstitutes, setBattingSubstitutes] = useState<any[]>([]);
  const [dismissedBatters, setDismissedBatters] = useState<string[]>([]);
  const [selectedNextBatterId, setSelectedNextBatterId] = useState<string>('');
  const [isBatterDropdownOpen, setIsBatterDropdownOpen] = useState<boolean>(false);
  const [batterSearchQuery, setBatterSearchQuery] = useState<string>('');
  const [customBatterName, setCustomBatterName] = useState<string>('');
  const [wicketType, setWicketType] = useState<string>('BOWLED');
  const [dismissedTarget, setDismissedTarget] = useState<'striker' | 'nonStriker'>('striker');
  const [selectedFielderId, setSelectedFielderId] = useState<string>('');
  const [customFielderName, setCustomFielderName] = useState<string>('');
  const [isFielderDropdownOpen, setIsFielderDropdownOpen] = useState<boolean>(false);
  const [fielderSearchQuery, setFielderSearchQuery] = useState<string>('');
  const [runsOnWicket, setRunsOnWicket] = useState<number>(0);
  const [retiredReason, setRetiredReason] = useState<string>('');
  const [lastDismissal, setLastDismissal] = useState<any>(null);

  // Custom Runs & Extra Runs Input Modal State
  const [showCustomModal, setShowCustomModal] = useState<boolean>(false);
  const [customRunsInput, setCustomRunsInput] = useState<string>('5');
  const [customCategory, setCustomCategory] = useState<string>('normal');
  const [customRunsReason, setCustomRunsReason] = useState<string>('');

  // End Innings Modal
  const [showEndModal, setShowEndModal] = useState<boolean>(false);

  // Smart Cricket Rule & Umpire Assistant Modal
  const [showCricketRulesModal, setShowCricketRulesModal] = useState<boolean>(false);
  const [activeCricketRule, setActiveCricketRule] = useState<CricketRuleType | null>('FREE_HIT');
  const [cricketRuleContext, setCricketRuleContext] = useState<any>({});
  const [isFreeHitActive, setIsFreeHitActive] = useState<boolean>(false);
  const [consecutiveWidesCount, setConsecutiveWidesCount] = useState<number>(0);

  // Wi-Fi / Connectivity Status (New Feature from Manual)
  const [isOnline, setIsOnline] = useState<boolean>(true);

  // Scorer Side Options Drawer
  const [showSideDrawer, setShowSideDrawer] = useState<boolean>(false);

  // 1. Breaks Modal State
  const [showBreaksModal, setShowBreaksModal] = useState<boolean>(false);
  const [currentBreak, setCurrentBreak] = useState<any>(null);
  const [breaksList, setBreaksList] = useState<any[]>([]);
  const [breakType, setBreakType] = useState<string>('Tea break');
  const [isBreakTypeDropdownOpen, setIsBreakTypeDropdownOpen] = useState<boolean>(false);
  const [customBreakTypeInput, setCustomBreakTypeInput] = useState<string>('');
  const [breakStartTime, setBreakStartTime] = useState<string>('11:35 am');
  const [breakEndTime, setBreakEndTime] = useState<string>('11:40 am');
  const [breakDuration, setBreakDuration] = useState<string>('5');
  const [isDurationAutoCalculated, setIsDurationAutoCalculated] = useState<boolean>(true);
  const [excludeBatsmanTime, setExcludeBatsmanTime] = useState<boolean>(false);
  const [isSubmittingBreak, setIsSubmittingBreak] = useState<boolean>(false);
  const [showResumeConfirmModal, setShowResumeConfirmModal] = useState<boolean>(false);

  // Resume play from active break
  const handleResumePlay = async () => {
    try {
      await ScorerApi.endBreak(matchId);
      setCurrentBreak(null);
      await loadLiveState(false);
      const msg = 'Play resumed successfully.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Play Resumed', msg);
    } catch (err: any) {
      const msg = err.message || 'Failed to resume play.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    }
  };

  // Clock Picker Modal State
  const [clockPickerVisible, setClockPickerVisible] = useState<boolean>(false);
  const [clockPickerTarget, setClockPickerTarget] = useState<'BREAK_START' | 'BREAK_END' | 'RESCHEDULE_TIME'>('BREAK_START');

  const getCurrentTimeFormatted = () => {
    const now = new Date();
    let h = now.getHours();
    const m = now.getMinutes();
    const p = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    return `${h}:${String(m).padStart(2, '0')} ${p}`;
  };

  const isTimeInPastToday = (timeStr: string): boolean => {
    if (!timeStr) return false;
    try {
      const parsed = parseTimeString(timeStr);
      const now = new Date();
      let h24 = parsed.hour;
      if (parsed.period === 'PM' && h24 < 12) h24 += 12;
      if (parsed.period === 'AM' && h24 === 12) h24 = 0;
      const selectedMinutes = h24 * 60 + parsed.minute;
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      return selectedMinutes < currentMinutes;
    } catch (_e) {
      return false;
    }
  };

  const handleRescheduledDateChange = (val: string) => {
    const today = new Date().toISOString().split('T')[0];
    if (val && val < today) {
      const msg = 'Past dates cannot be selected. Please choose today or a future date.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Invalid Date', msg);
      setRescheduledDateInput(today);
      return;
    }
    setRescheduledDateInput(val);
    if (val === today && rescheduledTimeInput && isTimeInPastToday(rescheduledTimeInput)) {
      setRescheduledTimeInput('');
    }
  };

  const handleRescheduledTimeChange = (val: string) => {
    setRescheduledTimeInput(val);
  };

  // Open Breaks modal with current time and default duration
  const handleOpenBreaksModal = () => {
    const now = new Date();
    let h = now.getHours();
    const m = now.getMinutes();
    const p = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    const startFormatted = `${h}:${String(m).padStart(2, '0')} ${p}`;

    const endTotal = ((h % 12 + (p === 'pm' ? 12 : 0)) * 60 + m + 15) % 1440;
    let endH = Math.floor(endTotal / 60);
    const endM = endTotal % 60;
    const endP = endH >= 12 ? 'pm' : 'am';
    endH = endH % 12 || 12;
    const endFormatted = `${endH}:${String(endM).padStart(2, '0')} ${endP}`;

    setBreakStartTime(startFormatted);
    setBreakEndTime(endFormatted);
    setBreakDuration('15');
    setIsDurationAutoCalculated(true);
    setShowBreaksModal(true);
  };

  const handleBreakStartTimeChange = (val: string) => {
    setBreakStartTime(val);
    const mins = calculateDurationMinutes(val, breakEndTime);
    if (mins !== null) {
      setBreakDuration(String(mins));
      setIsDurationAutoCalculated(true);
    }
  };

  const handleBreakEndTimeChange = (val: string) => {
    setBreakEndTime(val);
    const mins = calculateDurationMinutes(breakStartTime, val);
    if (mins !== null) {
      setBreakDuration(String(mins));
      setIsDurationAutoCalculated(true);
    }
  };

  const handleClockPickerSelect = (formattedTime: string) => {
    if (clockPickerTarget === 'BREAK_START') {
      setBreakStartTime(formattedTime);
      const mins = calculateDurationMinutes(formattedTime, breakEndTime);
      if (mins !== null) {
        setBreakDuration(String(mins));
        setIsDurationAutoCalculated(true);
      }
    } else if (clockPickerTarget === 'BREAK_END') {
      setBreakEndTime(formattedTime);
      const mins = calculateDurationMinutes(breakStartTime, formattedTime);
      if (mins !== null) {
        setBreakDuration(String(mins));
        setIsDurationAutoCalculated(true);
      }
    } else if (clockPickerTarget === 'RESCHEDULE_TIME') {
      const today = new Date().toISOString().split('T')[0];
      const checkDate = rescheduledDateInput || today;
      if (checkDate === today && isTimeInPastToday(formattedTime)) {
        const msg = 'The selected time has already passed today. Please select a future time.';
        Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Invalid Time', msg);
        return;
      }
      setRescheduledTimeInput(formattedTime);
    }
    setClockPickerVisible(false);
  };



  // 4. Declare Innings Modal State
  const [showDeclareModal, setShowDeclareModal] = useState<boolean>(false);
  const [isSubmittingDeclare, setIsSubmittingDeclare] = useState<boolean>(false);

  // 5. Match Events Menu & Sub-modals
  const [showMatchEventsModal, setShowMatchEventsModal] = useState<boolean>(false);

  // 5a. Match Start / End Time
  const [showMatchTimesModal, setShowMatchTimesModal] = useState<boolean>(false);
  const [matchStartDate, setMatchStartDate] = useState<string>('2026-10-06');
  const [matchStartTimeInput, setMatchStartTimeInput] = useState<string>('09:30 AM');
  const [matchEndTimeInput, setMatchEndTimeInput] = useState<string>('01:00 PM');
  const [isSubmittingMatchTimes, setIsSubmittingMatchTimes] = useState<boolean>(false);

  // 5b. Penalty Points
  const [showPenaltyModal, setShowPenaltyModal] = useState<boolean>(false);
  const [penaltyType, setPenaltyType] = useState<string>('Batting Penalty');
  const [penaltyReason, setPenaltyReason] = useState<string>("Ball hit helmet in field of play (5 Penalty Runs)");
  const [penaltyPointsInput, setPenaltyPointsInput] = useState<string>('5');
  const [isSubmittingPenalty, setIsSubmittingPenalty] = useState<boolean>(false);
  const [penaltyTargetTeam, setPenaltyTargetTeam] = useState<'A' | 'B'>('A');
  const [customPenaltyReason, setCustomPenaltyReason] = useState<string>('');
  const [isPenaltyReasonDropdownOpen, setIsPenaltyReasonDropdownOpen] = useState<boolean>(false);

  // 5c. Other Wickets
  const [showOtherWicketModal, setShowOtherWicketModal] = useState<boolean>(false);
  const [otherWicketType, setOtherWicketType] = useState<string>('RETIRED_HURT');
  const [otherWicketPlayerId, setOtherWicketPlayerId] = useState<string>('');
  const [otherWicketComments, setOtherWicketComments] = useState<string>('Retired hurt due to injury');
  const [otherWicketReplacementId, setOtherWicketReplacementId] = useState<string>('');
  const [isSubmittingOtherWicket, setIsSubmittingOtherWicket] = useState<boolean>(false);

  // 5d. Change Ball
  const [showChangeBallModal, setShowChangeBallModal] = useState<boolean>(false);
  const [ballTypeChoice, setBallTypeChoice] = useState<string>('New Ball');
  const [ballChangeOver, setBallChangeOver] = useState<string>('10.0');
  const [ballChangeComments, setBallChangeComments] = useState<string>('Ball lost out of ground');
  const [isSubmittingBallChange, setIsSubmittingBallChange] = useState<boolean>(false);

  // 6. Change Team Modal State (Before 1st ball)
  const [showChangeTeamModal, setShowChangeTeamModal] = useState<boolean>(false);
  const [changeTeamBattingTeamId, setChangeTeamBattingTeamId] = useState<string>('');
  const [changeTeamStrikerId, setChangeTeamStrikerId] = useState<string>('');
  const [changeTeamNonStrikerId, setChangeTeamNonStrikerId] = useState<string>('');
  const [changeTeamBowlerId, setChangeTeamBowlerId] = useState<string>('');
  const [isSubmittingChangeTeam, setIsSubmittingChangeTeam] = useState<boolean>(false);

  // 6b. Postpone Match State
  const [showPostponeModal, setShowPostponeModal] = useState<boolean>(false);
  const [postponeReason, setPostponeReason] = useState<string>('🌧️ Heavy Rain / Downpour');
  const [isPostponeReasonDropdownOpen, setIsPostponeReasonDropdownOpen] = useState<boolean>(false);
  const [postponeCustomReason, setPostponeCustomReason] = useState<string>('');
  const [postponeNotes, setPostponeNotes] = useState<string>('');
  const [rescheduledDateInput, setRescheduledDateInput] = useState<string>('');
  const [rescheduledTimeInput, setRescheduledTimeInput] = useState<string>('');
  const [isSubmittingPostpone, setIsSubmittingPostpone] = useState<boolean>(false);

  // --- PRIMARY ENGINE FUNCTIONALITY STATES (from manual) ---
  const [isBallInProgress, setIsBallInProgress] = useState<boolean>(false);
  const [bowlingMode, setBowlingMode] = useState<'OVER_THE_WICKET' | 'AROUND_THE_WICKET'>('OVER_THE_WICKET');

  // Ball Type & Shot Type
  const [selectedBallType, setSelectedBallType] = useState<string>('Good Length');
  const [isBallTypeDropdownOpen, setIsBallTypeDropdownOpen] = useState<boolean>(false);
  const [showBallTypeModal, setShowBallTypeModal] = useState<boolean>(false);
  const [selectedShotType, setSelectedShotType] = useState<string>('Defensive');
  const [isShotTypeDropdownOpen, setIsShotTypeDropdownOpen] = useState<boolean>(false);
  const [showShotTypeModal, setShowShotTypeModal] = useState<boolean>(false);

  // Auxiliary Features
  const [isMarkedForEdit, setIsMarkedForEdit] = useState<boolean>(false);
  const [showRemarksModal, setShowRemarksModal] = useState<boolean>(false);
  const [deliveryRemarks, setDeliveryRemarks] = useState<string>('');
  const [showPitchMapModal, setShowPitchMapModal] = useState<boolean>(false);
  const [selectedPitchLength, setSelectedPitchLength] = useState<string>('Good Length');

  // Keypad Popups
  const [showMoreRunsModal, setShowMoreRunsModal] = useState<boolean>(false);
  const [moreRunsSelected, setMoreRunsSelected] = useState<number>(5);
  const [moreRunsReasonKey, setMoreRunsReasonKey] = useState<string>('');
  const [moreRunsReason, setMoreRunsReason] = useState<string>('');
  const [customMoreRunsReason, setCustomMoreRunsReason] = useState<string>('');
  const [isMoreRunsReasonDropdownOpen, setIsMoreRunsReasonDropdownOpen] = useState<boolean>(false);

  // Bowler Substitution Dedicated Modal
  const [showBowlerSubstitutedModal, setShowBowlerSubstitutedModal] = useState<boolean>(false);
  const [bowlerSubstitutedData, setBowlerSubstitutedData] = useState<{
    oldBowlerName: string;
    newBowlerName: string;
    reason: string;
    ballsBowledByOldBowler: number;
    oversBowledByOldBowler: string;
    remainingBallsInOver: number;
    currentOverNumber: number;
    ballToBowlNext: number;
  } | null>(null);

  const [showOverThrowModal, setShowOverThrowModal] = useState<boolean>(false);
  const [customOverthrowInput, setCustomOverthrowInput] = useState<string>('');
  const [selectedOverthrowFielders, setSelectedOverthrowFielders] = useState<string[]>([]);
  const [isOverthrowFielderDropdownOpen, setIsOverthrowFielderDropdownOpen] = useState<boolean>(false);
  const [showExtrasModal, setShowExtrasModal] = useState<boolean>(false);
  const [extrasModalStep, setExtrasModalStep] = useState<'MAIN' | 'NO_BALL' | 'WIDE'>('MAIN');
  const [selectedNoBallType, setSelectedNoBallType] = useState<string>('NO_BALL');
  const [noBallRuns, setNoBallRuns] = useState<number>(0);
  const [selectedWideType, setSelectedWideType] = useState<string>('WIDE');
  const [wideRuns, setWideRuns] = useState<number>(0);
  const [showDeadBallModal, setShowDeadBallModal] = useState<boolean>(false);
  const [deadBallReason, setDeadBallReason] = useState<string>('Umpire intervention / Play stopped');
  const [showFieldingModal, setShowFieldingModal] = useState<boolean>(false);
  const [selectedFieldingAction, setSelectedFieldingAction] = useState<string>('Clean Collect');
  const [isFielderModalDropdownOpen, setIsFielderModalDropdownOpen] = useState<boolean>(false);
  const [fielderModalSearchQuery, setFielderModalSearchQuery] = useState<string>('');
  const [customFielderModalName, setCustomFielderModalName] = useState<string>('');
  const [isFieldingActionDropdownOpen, setIsFieldingActionDropdownOpen] = useState<boolean>(false);
  const [customFieldingActionText, setCustomFieldingActionText] = useState<string>('');
  const [fieldingTargetBatter, setFieldingTargetBatter] = useState<'STRIKER' | 'NON_STRIKER'>('STRIKER');
  const [showWagonWheelModal, setShowWagonWheelModal] = useState<boolean>(false);
  const [selectedWagonSector, setSelectedWagonSector] = useState<string>('Cover');
  const [pendingBoundaryRun, setPendingBoundaryRun] = useState<number | null>(null);
  const [autoPromptWagonWheel, setAutoPromptWagonWheel] = useState<boolean>(true);
  const lastScoreTapTimeRef = useRef<number>(0);
  const isRecordingRef = useRef<boolean>(false);

  // 7. Umpire Assessment Modal State (Prepopulated from Match Schedule & Customizable by Scorer)
  const [showUmpireModal, setShowUmpireModal] = useState<boolean>(false);
  const [scheduledUmpire1, setScheduledUmpire1] = useState<string>('');
  const [scheduledUmpire2, setScheduledUmpire2] = useState<string>('');
  const [umpire1Name, setUmpire1Name] = useState<string>('');
  const [umpire1Rating, setUmpire1Rating] = useState<string>('8');
  const [umpire2Name, setUmpire2Name] = useState<string>('');
  const [umpire2Rating, setUmpire2Rating] = useState<string>('8');
  const [isUmpire1DropdownOpen, setIsUmpire1DropdownOpen] = useState<boolean>(false);
  const [isUmpire2DropdownOpen, setIsUmpire2DropdownOpen] = useState<boolean>(false);
  const [isCustomUmpire1, setIsCustomUmpire1] = useState<boolean>(false);
  const [isCustomUmpire2, setIsCustomUmpire2] = useState<boolean>(false);
  const [umpire1Search, setUmpire1Search] = useState<string>('');
  const [umpire2Search, setUmpire2Search] = useState<string>('');
  const [registeredUmpiresList, setRegisteredUmpiresList] = useState<any[]>(DEFAULT_CFVD_UMPIRES_LIST);
  const [pitchReportInput, setPitchReportInput] = useState<string>('Good sporting track with true bounce');
  const [umpireCommentsInput, setUmpireCommentsInput] = useState<string>('Fair match without disputes');
  const [isSubmittingUmpire, setIsSubmittingUmpire] = useState<boolean>(false);

  // 8. Edit Mode Flag & Retroactive Direct Ball Edit
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [recentDeliveries, setRecentDeliveries] = useState<any[]>([]);
  const [editingDelivery, setEditingDelivery] = useState<any | null>(null);
  const [showEditDeliveryModal, setShowEditDeliveryModal] = useState<boolean>(false);
  const [editRunsInput, setEditRunsInput] = useState<number>(0);
  const [editExtraType, setEditExtraType] = useState<'NONE' | 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE'>('NONE');
  const [editWicket, setEditWicket] = useState<boolean>(false);
  const [editWicketType, setEditWicketType] = useState<string>('BOWLED');
  const [editShotZone, setEditShotZone] = useState<string>('Cover');
  const [editFielderName, setEditFielderName] = useState<string>('');
  const [editDismissedPlayer, setEditDismissedPlayer] = useState<'STRIKER' | 'NON_STRIKER'>('STRIKER');
  const [isSubmittingEditDelivery, setIsSubmittingEditDelivery] = useState<boolean>(false);
  const [offlineQueueCount, setOfflineQueueCount] = useState<number>(0);
  const [inspectingDelivery, setInspectingDelivery] = useState<any | null>(null);

  // 9. Revised Overs & Revised Target Modal State
  const [showRevisedOversModal, setShowRevisedOversModal] = useState<boolean>(false);
  const [revisedOversInput, setRevisedOversInput] = useState<string>('20');
  const [revisedTargetInput, setRevisedTargetInput] = useState<string>('');
  const [revisedCommentsInput, setRevisedCommentsInput] = useState<string>('');
  const [isSubmittingRevised, setIsSubmittingRevised] = useState<boolean>(false);

  // 10. Playing XI Edit Modal State
  const [showPlayingXIModal, setShowPlayingXIModal] = useState<boolean>(false);
  const [playingXIStep, setPlayingXIStep] = useState<1 | 2 | 3>(1);
  const [playingXITeam, setPlayingXITeam] = useState<'A' | 'B'>('A');
  const [selectedPlayingXI, setSelectedPlayingXI] = useState<string[]>([]);
  const [isSubmittingPlayingXI, setIsSubmittingPlayingXI] = useState<boolean>(false);

  // 11. End Match & Super Over Modal State
  const [showEndMatchModal, setShowEndMatchModal] = useState<boolean>(false);
  const [endMatchResult, setEndMatchResult] = useState<'WIN' | 'TIE' | 'NO_RESULT' | 'ABANDONED'>('WIN');
  const [winnerTeamId, setWinnerTeamId] = useState<string>('');
  const [isWalkover, setIsWalkover] = useState<boolean>(false);
  const [bonusPointWinner, setBonusPointWinner] = useState<boolean | undefined>(undefined);
  const [bonusPointLoserPenalty, setBonusPointLoserPenalty] = useState<boolean>(false);
  const [tournamentRules, setTournamentRules] = useState<any>({
    powerplay_overs: 5,
    max_outside_powerplay: 2,
    max_outside_post_powerplay: 5,
    max_on_side_fielders: 5,
    max_on_side_behind_crease: 2,
    free_hit_on_all_noballs: true,
    points_win: 4,
    points_loss: 0,
    points_tie: 2,
    points_bonus_win: 1,
    points_bonus_loss: -1,
    points_walkover_win: 4,
    points_walkover_loss: -1
  });
  const [isSuperOverSelected, setIsSuperOverSelected] = useState<boolean>(false);
  const [superOverBattingTeam, setSuperOverBattingTeam] = useState<string>('');
  const [playerOfMatchInput, setPlayerOfMatchInput] = useState<string>('');
  const [isSubmittingEndMatch, setIsSubmittingEndMatch] = useState<boolean>(false);

  // 12. Exit Screen Modal State
  const [showExitModal, setShowExitModal] = useState<boolean>(false);

  // 13. Cricket Milestones Celebration State (50s, 100s, 5-Wickets, Catches, Run Outs, Keeper Outs, MOTM)
  interface MilestoneCelebration {
    type: 'BATTER_50' | 'BATTER_100' | 'BATTER_150' | 'BATTER_200' | 'BOWLER_3W' | 'BOWLER_5W' | 'HAT_TRICK' | 'TOP_CATCHES' | 'RUN_OUT' | 'KEEPER_OUT' | 'MAN_OF_THE_MATCH' | 'TEAM_50' | 'TEAM_100' | 'TEAM_150' | 'TEAM_200';
    title: string;
    badge: string;
    subtitle: string;
    playerName: string;
    teamName: string;
    scoreText: string;
    ballsText: string;
    strikeRateText?: string;
    fours?: number;
    sixes?: number;
    imageKey?: 'BATSMAN_SHOT' | 'BATSMAN_CENTURY' | 'BOWLER' | 'CATCH' | 'RUN_OUT' | 'KEEPER' | 'MOTM';
  }
  const [activeMilestone, setActiveMilestone] = useState<MilestoneCelebration | null>(null);
  const [showMilestoneModal, setShowMilestoneModal] = useState<boolean>(false);
  const shownMilestonesRef = useRef<Set<string>>(new Set());
  const shownRulesRef = useRef<Set<string>>(new Set());
  const initialDeliveryIdRef = useRef<string | null>(null);
  const hasRecordedNewBallRef = useRef<boolean>(false);

  // Broadcast Umpire Signal Overlay & Hand Signals Gallery State
  const [activeUmpireSignal, setActiveUmpireSignal] = useState<UmpireSignalEvent | null>(null);
  const [showUmpireGallery, setShowUmpireGallery] = useState<boolean>(false);

  // Broadcast Fielding Event Animation Overlay State
  const [activeFieldingEvent, setActiveFieldingEvent] = useState<FieldingEventData | null>(null);

  // DLS & VJD Live Chasing Predictor Modal State
  const [showDlsModal, setShowDlsModal] = useState<boolean>(false);
  const [dlsModalMinimized, setDlsModalMinimized] = useState<boolean>(false);
  const [dlsModalMaximized, setDlsModalMaximized] = useState<boolean>(false);
  const [dlsLiveTelemetry, setDlsLiveTelemetry] = useState<any>(null);
  const [dlsCheckpoint10Alert, setDlsCheckpoint10Alert] = useState<boolean>(false);

  // Manual Batter Change & Strike Swap Modal State
  const [showChangeBatterModal, setShowChangeBatterModal] = useState<boolean>(false);
  const [changeBatterTarget, setChangeBatterTarget] = useState<'striker' | 'nonStriker'>('striker');
  const [selectedChangeBatterId, setSelectedChangeBatterId] = useState<string>('');
  const [customChangeBatterName, setCustomChangeBatterName] = useState<string>('');
  const [isChangeBatterDropdownOpen, setIsChangeBatterDropdownOpen] = useState<boolean>(false);
  const [changeBatterSearch, setChangeBatterSearch] = useState<string>('');
  const [isUpdatingBatter, setIsUpdatingBatter] = useState<boolean>(false);
  const [changeBatterReason, setChangeBatterReason] = useState<'REGULAR' | 'INJURY'>('REGULAR');
  const [batterSituation, setBatterSituation] = useState<string>('');

  // Manual Bowler Change & Substitution Modal State
  const [showChangeBowlerModal, setShowChangeBowlerModal] = useState<boolean>(false);
  const [selectedChangeBowlerId, setSelectedChangeBowlerId] = useState<string>('');
  const [customChangeBowlerName, setCustomChangeBowlerName] = useState<string>('');
  const [isChangeBowlerDropdownOpen, setIsChangeBowlerDropdownOpen] = useState<boolean>(false);
  const [changeBowlerSearch, setChangeBowlerSearch] = useState<string>('');
  const [isUpdatingBowler, setIsUpdatingBowler] = useState<boolean>(false);
  const [changeBowlerReason, setChangeBowlerReason] = useState<'INJURY' | 'TACTICAL' | 'NO_BALL_SUSPENSION'>('TACTICAL');
  const [isSuspendingCurrentBowler, setIsSuspendingCurrentBowler] = useState<boolean>(false);
  const [bowlerSituation, setBowlerSituation] = useState<string>('Bowler Injured');
  const [isSituationDropdownOpen, setIsSituationDropdownOpen] = useState<boolean>(false);
  const BOWLER_SITUATIONS = [
    { id: 'INJURY', label: '🤕 Bowler Injured', text: 'Bowler Injured' },
    { id: 'CRAMPS', label: '⚠️ Cramps / Fatigue', text: 'Cramps / Fatigue' },
    { id: 'SUSPENDED', label: '🚫 Umpire Suspended (2 Dangerous No-Balls)', text: 'Umpire Suspended (2 No-Balls)' },
    { id: 'MEDICAL', label: '🚑 Medical Treatment Required', text: 'Medical Treatment' },
    { id: 'TACTICAL', label: '🔄 Captain / Tactical Call', text: 'Tactical Change' },
    { id: 'ROTATION', label: '⏱️ Bowling Rotation / Rest', text: 'Bowling Rotation' },
    { id: 'CUSTOM', label: '✏️ Other Reason (Type Below)', text: '' }
  ];

  // 2 No-Balls Dangerous Bowling Alert (MCC Law 41.7)
  const [noBallAlert, setNoBallAlert] = useState<{ bowlerId: string; bowlerName: string; count: number } | null>(null);
  const [dismissedNoBallBowlers, setDismissedNoBallBowlers] = useState<string[]>([]);

  // AI Commentary & Fielding
  const [selectedFieldPosition, setSelectedFieldPosition] = useState<string>('Cover');
  const [aiCommentary, setAiCommentary] = useState<string>('');

  const fieldingPositions = [
    'Point',
    'Cover',
    'Mid-Off',
    'Mid-On',
    'Midwicket',
    'Slips',
    'Third Man',
    'Fine Leg'
  ];

  const getOvers = (b: number) => {
    const ov = Math.floor(b / 6);
    const extraBalls = b % 6;
    return `${ov}.${extraBalls}`;
  };

  useEffect(() => {
    loadLiveState(true);

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      (window as any).__OPEN_MODAL__ = (modalName: string, param?: string) => {
        if (modalName === 'wicket') {
          setShowWicketModal(true);
        } else if (modalName === 'bowler') {
          setChangeBowlerReason('TACTICAL');
          setShowChangeBowlerModal(true);
        } else if (modalName === 'injury') {
          setChangeBowlerReason('INJURY');
          setBowlerSituation('Bowler Injured');
          setIsSituationDropdownOpen(true);
          setShowChangeBowlerModal(true);
        } else if (modalName === 'overthrow') {
          setShowOverThrowModal(true);
        } else if (modalName === 'extras') {
          setShowExtrasModal(true);
        } else if (modalName === 'umpire') {
          setShowUmpireModal(true);
        } else if (modalName === 'edit') {
          setIsEditMode(true);
        } else if (modalName === 'rules') {
          if (param) setActiveCricketRule(param as any);
          setShowCricketRulesModal(true);
        } else if (modalName === 'milestone') {
          (window as any).__TRIGGER_MILESTONE__(param || '50');
        } else if (modalName === 'closeAll') {
          setShowWicketModal(false);
          setShowChangeBowlerModal(false);
          setShowOverThrowModal(false);
          setShowExtrasModal(false);
          setShowUmpireModal(false);
          setShowCricketRulesModal(false);
          setShowMilestoneModal(false);
        }
      };

      (window as any).__TRIGGER_MILESTONE__ = (type: string = '50') => {
        if (type === '200') {
          triggerMilestone({
            type: 'BATTER_200',
            title: 'DOUBLE CENTURY (200*)!',
            badge: '💎 200 RUNS DOUBLE TON 💎',
            subtitle: 'Colossal achievement! An immortal double hundred etched in history.',
            playerName: striker?.name || 'N. Jagadeesan',
            teamName: matchInfo?.battingTeam || 'Virudhunagar Spartans',
            scoreText: '202*',
            ballsText: '112 Balls',
            strikeRateText: '180.4',
            fours: 22,
            sixes: 8
          });
        } else if (type === '100') {
          triggerMilestone({
            type: 'BATTER_100',
            title: 'MAGNIFICENT CENTURY!',
            badge: '👑 100 RUNS CENTURY 👑',
            subtitle: 'Outstanding masterclass ton! Raises the bat to a standing ovation.',
            playerName: striker?.name || 'N. Jagadeesan',
            teamName: matchInfo?.battingTeam || 'Virudhunagar Spartans',
            scoreText: '100*',
            ballsText: '58 Balls',
            strikeRateText: '172.4',
            fours: 11,
            sixes: 4
          });
        } else if (type === '150') {
          triggerMilestone({
            type: 'BATTER_150',
            title: 'COLOSSAL 150* RUNS!',
            badge: '🔥 150 RUNS MILESTONE 🔥',
            subtitle: 'Unbelievable power-hitting and determination!',
            playerName: striker?.name || 'N. Jagadeesan',
            teamName: matchInfo?.battingTeam || 'Virudhunagar Spartans',
            scoreText: '150*',
            ballsText: '84 Balls',
            strikeRateText: '178.6',
            fours: 16,
            sixes: 6
          });
        } else if (type === '5w' || type === 'bowler') {
          triggerMilestone({
            type: 'BOWLER_5W',
            imageKey: 'BOWLER',
            title: 'FIVE-WICKET HAUL (FIFER)!',
            badge: '🔥 5-WICKET HAUL 🔥',
            subtitle: 'Spectacular bowling spell! Dismantles the batting lineup.',
            playerName: bowler?.name || 'S. Sandeep Warrier',
            teamName: matchInfo?.bowlingTeam || 'Rajapalayam Royals',
            scoreText: '5/18',
            ballsText: '3.4 Overs',
            strikeRateText: 'ER: 4.9'
          });
        } else if (type === 'catch') {
          triggerMilestone({
            type: 'TOP_CATCHES',
            imageKey: 'CATCH',
            title: 'OUTSTANDING CATCH!',
            badge: '🦅 SPECTACULAR CATCH 🦅',
            subtitle: 'Sensational athleticism! Full-length diving catch near the boundary.',
            playerName: 'M. Siddharth',
            teamName: matchInfo?.bowlingTeam || 'Rajapalayam Royals',
            scoreText: 'WICKET',
            ballsText: 'Super Catch'
          });
        } else if (type === 'runout') {
          triggerMilestone({
            type: 'RUN_OUT',
            imageKey: 'RUN_OUT',
            title: 'DIRECT HIT RUN OUT!',
            badge: '🎯 SPECTACULAR RUN OUT 🎯',
            subtitle: 'Incredible direct-hit throw! Batter caught short of the crease.',
            playerName: 'R. Sanjay',
            teamName: 'Direct Hit Dismissal',
            scoreText: 'RUN OUT',
            ballsText: 'Bullseye Throw'
          });
        } else if (type === 'keeper') {
          triggerMilestone({
            type: 'KEEPER_OUT',
            imageKey: 'KEEPER',
            title: 'LIGHTNING STUMPING!',
            badge: '🧤 WICKETKEEPER STUMPING 🧤',
            subtitle: 'Flawless glovework! Feet out of the crease, bails dislodged in 0.12 seconds.',
            playerName: 'Dinesh Karthik',
            teamName: matchInfo?.bowlingTeam || 'Rajapalayam Royals',
            scoreText: 'STUMPED',
            ballsText: 'Lightning Gloves'
          });
        } else if (type === 'motm') {
          triggerMilestone({
            type: 'MAN_OF_THE_MATCH',
            imageKey: 'MOTM',
            title: 'MAN OF THE MATCH!',
            badge: '🏆 OFFICIAL PLAYER OF THE MATCH 🏆',
            subtitle: 'Spectacular match-winning all-round performance on the big stage!',
            playerName: matchInfo?.playerOfTheMatch || 'To be announced',
            teamName: matchInfo?.battingTeam || 'Virudhunagar Spartans',
            scoreText: '86* (48b)',
            ballsText: 'Match Winner',
            strikeRateText: 'SR: 179.2',
            fours: 8,
            sixes: 4
          });
        } else {
          triggerMilestone({
            type: 'BATTER_50',
            title: 'HALF-CENTURY!',
            badge: '⭐ 50 RUNS MILESTONE ⭐',
            subtitle: 'Splendid half-century under pressure! A crucial innings for the team.',
            playerName: striker?.name || 'N. Jagadeesan',
            teamName: matchInfo?.battingTeam || 'Virudhunagar Spartans',
            scoreText: '52*',
            ballsText: '31 Balls',
            strikeRateText: '167.7',
            fours: 6,
            sixes: 3
          });
        }
      };
    }

    // Socket.IO real-time score updates
    const socket = ScorerApi.connectSocket(matchId, (payload) => {
      if (payload && payload.score) {
        const parts = payload.score.split('/');
        if (parts.length === 2) {
          setRuns(parseInt(parts[0], 10) || 0);
          setWickets(parseInt(parts[1], 10) || 0);
        }
      }
      if (payload && payload.isOverComplete !== undefined) {
        const isRecentEndOver = Boolean(payload.isOverComplete) && (Date.now() - lastEndOverAtRef.current < 4000);
        if (!isRecentEndOver) {
          const overDone = Boolean(payload.isOverComplete);
          isOverCompleteRef.current = overDone;
          setIsOverComplete(overDone);
          if (overDone && matchStatusRef.current === 'LIVE') {
            setShowBowlerModal(true);
          }
        }
      }
      if (payload?.action === 'BREAK_ENDED' || payload?.currentBreak === null) {
        setCurrentBreak(null);
      } else if (payload?.action === 'BREAK_ADDED' && payload?.currentBreak) {
        setCurrentBreak(payload.currentBreak);
      }
      if (payload?.dlsLive) {
        setDlsLiveTelemetry(payload.dlsLive);
      }
      if (payload?.checkpoint10Alert) {
        setDlsCheckpoint10Alert(true);
      }
    });

    // Full sync every 60s & reconnect flush
    const pollInterval = setInterval(() => {
      if (!socket || !socket.connected) {
        handleSyncOfflineQueue();
      }
      if (deliveryQueueRef.current.length === 0) {
        loadLiveState(false).catch(() => { });
      }
    }, 60000);

    if (socket) {
      socket.on('connect', () => {
        if (deliveryQueueRef.current.length > 0) {
          flushDeliveryQueue();
        } else {
          loadLiveState(false).catch(() => { });
        }
      });
    }

    return () => {
      clearInterval(pollInterval);
      ScorerApi.disconnectSocket();
    };
  }, [matchId]);

  // Real-time Network Connectivity Listener (Wi-Fi symbol green/red)
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function' && typeof window.navigator !== 'undefined') {
      setIsOnline(window.navigator.onLine);
      const handleOnline = () => setIsOnline(true);
      const handleOffline = () => setIsOnline(false);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      return () => {
        if (typeof window.removeEventListener === 'function') {
          window.removeEventListener('online', handleOnline);
          window.removeEventListener('offline', handleOffline);
        }
      };
    }
  }, []);

  const getWinnerInfo = () => {
    const summary = (matchInfo.resultSummary || '').trim();
    let winnerName = '';
    let winMargin = '';

    if (summary.includes(' won by ')) {
      const parts = summary.split(' won by ');
      winnerName = parts[0].trim();
      winMargin = `Won by ${parts[1].trim()}`;
    } else if (summary.includes(' won the match')) {
      const parts = summary.split(' won the match');
      winnerName = parts[0].trim();
      winMargin = 'Won the match';
    } else if (summary.toLowerCase().includes('won')) {
      winnerName = summary;
      winMargin = 'Match Champions';
    } else if (summary) {
      winnerName = summary;
      winMargin = 'Match Concluded';
    } else {
      winnerName = matchInfo.teamA || 'Match Completed';
      winMargin = 'All Innings Finished';
    }

    return { winnerName, winMargin, fullSummary: summary || `${winnerName} ${winMargin}` };
  };

  const triggerMilestone = (m: MilestoneCelebration) => {
    setActiveMilestone(m);
    setShowMilestoneModal(true);
  };

  const checkMilestones = (d: any, isInitial: boolean) => {
    if (!d) return;

    const innId = d.innings?.id || 'inn1';
    const tRuns = d.innings?.totalRuns ?? 0;
    const sRuns = d.striker?.runs;
    const sId = d.striker?.id || d.striker?.name || 's1';
    const nsRuns = d.nonStriker?.runs;
    const nsId = d.nonStriker?.id || d.nonStriker?.name || 'ns1';
    const bWkts = d.bowler?.wickets;
    const bId = d.bowler?.id || d.bowler?.name || 'b1';

    // ── STEP 1: DYNAMIC BIDIRECTIONAL PRUNING (Handles Undo Ball & Retroactive Edits) ──
    // If scores dropped below milestone thresholds (via Undo or Edit), delete those milestone keys
    // so that when the team or batter reaches the milestone again, the 3D celebration triggers reliably!
    if (tRuns < 50) {
      shownMilestonesRef.current.delete(`team_50_${innId}`);
      shownMilestonesRef.current.delete(`team_100_${innId}`);
      shownMilestonesRef.current.delete(`team_150_${innId}`);
      shownMilestonesRef.current.delete(`team_200_${innId}`);
    } else if (tRuns < 100) {
      shownMilestonesRef.current.delete(`team_100_${innId}`);
      shownMilestonesRef.current.delete(`team_150_${innId}`);
      shownMilestonesRef.current.delete(`team_200_${innId}`);
    } else if (tRuns < 150) {
      shownMilestonesRef.current.delete(`team_150_${innId}`);
      shownMilestonesRef.current.delete(`team_200_${innId}`);
    } else if (tRuns < 200) {
      shownMilestonesRef.current.delete(`team_200_${innId}`);
    }

    if (sRuns !== undefined) {
      if (sRuns < 50) {
        shownMilestonesRef.current.delete(`50_${sId}_${innId}`);
        shownMilestonesRef.current.delete(`100_${sId}_${innId}`);
        shownMilestonesRef.current.delete(`150_${sId}_${innId}`);
        shownMilestonesRef.current.delete(`200_${sId}_${innId}`);
      } else if (sRuns < 100) {
        shownMilestonesRef.current.delete(`100_${sId}_${innId}`);
        shownMilestonesRef.current.delete(`150_${sId}_${innId}`);
        shownMilestonesRef.current.delete(`200_${sId}_${innId}`);
      } else if (sRuns < 150) {
        shownMilestonesRef.current.delete(`150_${sId}_${innId}`);
        shownMilestonesRef.current.delete(`200_${sId}_${innId}`);
      } else if (sRuns < 200) {
        shownMilestonesRef.current.delete(`200_${sId}_${innId}`);
      }
    }

    if (nsRuns !== undefined) {
      if (nsRuns < 50) {
        shownMilestonesRef.current.delete(`50_${nsId}_${innId}`);
        shownMilestonesRef.current.delete(`100_${nsId}_${innId}`);
        shownMilestonesRef.current.delete(`150_${nsId}_${innId}`);
      } else if (nsRuns < 100) {
        shownMilestonesRef.current.delete(`100_${nsId}_${innId}`);
        shownMilestonesRef.current.delete(`150_${nsId}_${innId}`);
      } else if (nsRuns < 150) {
        shownMilestonesRef.current.delete(`150_${nsId}_${innId}`);
      }
    }

    if (bWkts !== undefined) {
      if (bWkts < 3) {
        shownMilestonesRef.current.delete(`3w_${bId}_${innId}`);
        shownMilestonesRef.current.delete(`5w_${bId}_${innId}`);
      } else if (bWkts < 5) {
        shownMilestonesRef.current.delete(`5w_${bId}_${innId}`);
      }
    }

    // On initial page mount, we only seed the passed milestones so an existing match does not suddenly pop up on initial refresh
    if (isInitial) {
      if (tRuns >= 50) shownMilestonesRef.current.add(`team_50_${innId}`);
      if (tRuns >= 100) shownMilestonesRef.current.add(`team_100_${innId}`);
      if (tRuns >= 150) shownMilestonesRef.current.add(`team_150_${innId}`);
      if (tRuns >= 200) shownMilestonesRef.current.add(`team_200_${innId}`);
      if (sRuns !== undefined) {
        if (sRuns >= 50) shownMilestonesRef.current.add(`50_${sId}_${innId}`);
        if (sRuns >= 100) shownMilestonesRef.current.add(`100_${sId}_${innId}`);
        if (sRuns >= 150) shownMilestonesRef.current.add(`150_${sId}_${innId}`);
        if (sRuns >= 200) shownMilestonesRef.current.add(`200_${sId}_${innId}`);
      }
      if (nsRuns !== undefined) {
        if (nsRuns >= 50) shownMilestonesRef.current.add(`50_${nsId}_${innId}`);
        if (nsRuns >= 100) shownMilestonesRef.current.add(`100_${nsId}_${innId}`);
      }
      if (bWkts !== undefined) {
        if (bWkts >= 3) shownMilestonesRef.current.add(`3w_${bId}_${innId}`);
        if (bWkts >= 5) shownMilestonesRef.current.add(`5w_${bId}_${innId}`);
      }
      return;
    }

    // 1. Striker Milestone (50, 100, 150, 200)
    if (d.striker && d.striker.runs !== undefined) {
      const sRuns = d.striker.runs;
      const sBalls = d.striker.balls || 0;
      const sName = d.striker.name || 'Batter';
      const sId = d.striker.id || sName;
      const team = d.innings?.battingTeam || matchInfo?.battingTeam || 'Batting Team';
      const sr = sBalls > 0 ? ((sRuns / sBalls) * 100).toFixed(1) : '0.0';

      if (sRuns >= 50 && sRuns < 100) {
        const k50 = `50_${sId}_${innId}`;
        if (!shownMilestonesRef.current.has(k50)) {
          shownMilestonesRef.current.add(k50);
          triggerMilestone({
            type: 'BATTER_50',
            title: 'HALF-CENTURY!',
            badge: '⭐ 50 RUNS MILESTONE ⭐',
            subtitle: 'Splendid half-century under pressure! A crucial innings for the team.',
            playerName: sName,
            teamName: team,
            scoreText: `${sRuns}*`,
            ballsText: `${sBalls} Balls`,
            strikeRateText: sr,
            fours: d.striker.fours || 0,
            sixes: d.striker.sixes || 0
          });
          return;
        }
      } else if (sRuns >= 100 && sRuns < 150) {
        const k100 = `100_${sId}_${innId}`;
        if (!shownMilestonesRef.current.has(k100)) {
          shownMilestonesRef.current.add(k100);
          triggerMilestone({
            type: 'BATTER_100',
            title: 'MAGNIFICENT CENTURY!',
            badge: '👑 100 RUNS CENTURY 👑',
            subtitle: 'Outstanding masterclass ton! Raises the bat to a standing ovation.',
            playerName: sName,
            teamName: team,
            scoreText: `${sRuns}*`,
            ballsText: `${sBalls} Balls`,
            strikeRateText: sr,
            fours: d.striker.fours || 0,
            sixes: d.striker.sixes || 0
          });
          return;
        }
      } else if (sRuns >= 150 && sRuns < 200) {
        const k150 = `150_${sId}_${innId}`;
        if (!shownMilestonesRef.current.has(k150)) {
          shownMilestonesRef.current.add(k150);
          triggerMilestone({
            type: 'BATTER_150',
            title: 'COLOSSAL 150* RUNS!',
            badge: '🔥 150 RUNS MILESTONE 🔥',
            subtitle: 'Unbelievable power-hitting and determination!',
            playerName: sName,
            teamName: team,
            scoreText: `${sRuns}*`,
            ballsText: `${sBalls} Balls`,
            strikeRateText: sr,
            fours: d.striker.fours || 0,
            sixes: d.striker.sixes || 0
          });
          return;
        }
      } else if (sRuns >= 200) {
        const k200 = `200_${sId}_${innId}`;
        if (!shownMilestonesRef.current.has(k200)) {
          shownMilestonesRef.current.add(k200);
          triggerMilestone({
            type: 'BATTER_200',
            title: 'HISTORIC DOUBLE TON (200*)!',
            badge: '💎 200 RUNS DOUBLE CENTURY 💎',
            subtitle: 'A historic monumental innings for the ages!',
            playerName: sName,
            teamName: team,
            scoreText: `${sRuns}*`,
            ballsText: `${sBalls} Balls`,
            strikeRateText: sr,
            fours: d.striker.fours || 0,
            sixes: d.striker.sixes || 0
          });
          return;
        }
      }
    }

    // 2. Non-Striker Milestone
    if (d.nonStriker && d.nonStriker.runs !== undefined) {
      const nsRuns = d.nonStriker.runs;
      const nsBalls = d.nonStriker.balls || 0;
      const nsName = d.nonStriker.name || 'Batter';
      const nsId = d.nonStriker.id || nsName;
      const team = d.innings?.battingTeam || matchInfo?.battingTeam || 'Batting Team';
      const sr = nsBalls > 0 ? ((nsRuns / nsBalls) * 100).toFixed(1) : '0.0';

      if (nsRuns >= 50 && nsRuns < 100) {
        const k50 = `50_${nsId}_${innId}`;
        if (!shownMilestonesRef.current.has(k50)) {
          shownMilestonesRef.current.add(k50);
          triggerMilestone({
            type: 'BATTER_50',
            title: 'HALF-CENTURY!',
            badge: '⭐ 50 RUNS MILESTONE ⭐',
            subtitle: 'Splendid half-century under pressure!',
            playerName: nsName,
            teamName: team,
            scoreText: `${nsRuns}*`,
            ballsText: `${nsBalls} Balls`,
            strikeRateText: sr,
            fours: d.nonStriker.fours || 0,
            sixes: d.nonStriker.sixes || 0
          });
          return;
        }
      } else if (nsRuns >= 100 && nsRuns < 150) {
        const k100 = `100_${nsId}_${innId}`;
        if (!shownMilestonesRef.current.has(k100)) {
          shownMilestonesRef.current.add(k100);
          triggerMilestone({
            type: 'BATTER_100',
            title: 'MAGNIFICENT CENTURY!',
            badge: '👑 100 RUNS CENTURY 👑',
            subtitle: 'Sensational ton! Raises the bat to great acclaim.',
            playerName: nsName,
            teamName: team,
            scoreText: `${nsRuns}*`,
            ballsText: `${nsBalls} Balls`,
            strikeRateText: sr,
            fours: d.nonStriker.fours || 0,
            sixes: d.nonStriker.sixes || 0
          });
          return;
        }
      }
    }

    // 3. Bowler Milestones (3 Wickets, 5 Wickets / Fifer)
    if (d.bowler && d.bowler.wickets !== undefined) {
      const bWkts = d.bowler.wickets;
      const bName = d.bowler.name || 'Bowler';
      const bId = d.bowler.id || bName;
      const bOvers = d.bowler.overs || '0.0';
      const bRuns = d.bowler.runs || 0;
      const bowlingTeam = d.innings?.bowlingTeam || matchInfo?.bowlingTeam || 'Bowling Team';

      if (bWkts >= 5) {
        const k5w = `5w_${bId}_${innId}`;
        if (!shownMilestonesRef.current.has(k5w)) {
          shownMilestonesRef.current.add(k5w);
          triggerMilestone({
            type: 'BOWLER_5W',
            imageKey: 'BOWLER',
            title: 'FIVE-WICKET HAUL (FIFER)!',
            badge: '🔥 5-WICKET HAUL 🔥',
            subtitle: 'Spectacular bowling spell! Dismantles the batting lineup.',
            playerName: bName,
            teamName: bowlingTeam,
            scoreText: `${bWkts}/${bRuns}`,
            ballsText: `${bOvers} Overs`,
            strikeRateText: `ER: ${d.bowler.economy || '0.0'}`
          });
          return;
        }
      } else if (bWkts === 3) {
        const k3w = `3w_${bId}_${innId}`;
        if (!shownMilestonesRef.current.has(k3w)) {
          shownMilestonesRef.current.add(k3w);
          triggerMilestone({
            type: 'BOWLER_3W',
            imageKey: 'BOWLER',
            title: 'THREE WICKETS HAUL!',
            badge: '🎯 3 WICKETS HAUL 🎯',
            subtitle: 'Crucial bowling breakthroughs that turned the game!',
            playerName: bName,
            teamName: bowlingTeam,
            scoreText: `${bWkts}/${bRuns}`,
            ballsText: `${bOvers} Overs`,
            strikeRateText: `ER: ${d.bowler.economy || '0.0'}`
          });
          return;
        }
      }
    }

    // 4. Team Milestones (50, 100, 150, 200 Team Runs)
    if (d.innings && d.innings.totalRuns !== undefined) {
      const tRuns = d.innings.totalRuns;
      const team = d.innings.battingTeam || matchInfo?.battingTeam || 'Batting Team';
      const teamOvers = d.innings.overs || '0.0';

      const thresholds = [
        { run: 200, badge: '🚀 TEAM 200 RUNS UP! 🚀', title: 'TEAM 200 UP!' },
        { run: 150, badge: '⚡ TEAM 150 RUNS UP! ⚡', title: 'TEAM 150 UP!' },
        { run: 100, badge: '💯 TEAM 100 RUNS UP! 💯', title: 'TEAM 100 UP!' },
        { run: 50, badge: '🏏 TEAM 50 RUNS UP! 🏏', title: 'TEAM 50 UP!' }
      ];

      for (const th of thresholds) {
        if (tRuns >= th.run) {
          const kt = `team_${th.run}_${innId}`;
          if (!shownMilestonesRef.current.has(kt)) {
            shownMilestonesRef.current.add(kt);
            triggerMilestone({
              type: ('TEAM_' + th.run) as any,
              title: th.title,
              badge: th.badge,
              subtitle: `Sensational collective batting! ${team} crosses the ${th.run}-run mark.`,
              playerName: team,
              teamName: `Overs: ${teamOvers} | Score: ${tRuns}/${d.innings.wickets || 0}`,
              scoreText: `${tRuns}/${d.innings.wickets || 0}`,
              ballsText: `${teamOvers} Ov`,
              strikeRateText: `CRR: ${d.innings.runRate || '0.0'}`
            });
            break;
          }
        }
      }
    }
  };

  const loadLiveState = async (isInitial = false) => {
    liveStateSeqRef.current += 1;
    const reqSeq = liveStateSeqRef.current;
    try {
      if (isInitial) {
        setIsInitialLoading(true);
      }
      setApiError(null);
      const res = await ScorerApi.getLiveState(matchId);
      if (reqSeq !== liveStateSeqRef.current) {
        return;
      }
      if (!res || !res.data) {
        throw new Error('Failed to retrieve live match state from MongoDB.');
      }
      if (!isInitial && (deliveryQueueRef.current.length > 0 || isFlushingQueueRef.current)) {
        return;
      }

      const d = res.data;
      if (!d.match) {
        throw new Error('Match record not found in MongoDB database.');
      }
      const curMatchStatus = d.match?.status || 'LIVE';
      matchStatusRef.current = curMatchStatus;
      setMatchStatus(curMatchStatus);

      const curBreak = d.match?.currentBreak || null;
      setCurrentBreak(curBreak);

      const isBreak = curMatchStatus === 'INNINGS_BREAK';
      const targetVal = d.match?.revisedTarget || d.innings?.target || d.match?.targetRuns || 0;
      const isTargetReached = (d.innings?.inningsNumber === 2 && targetVal > 0 && (d.innings?.runs || 0) >= targetVal);
      const hasWinSummary = Boolean(d.match?.resultSummary && !d.match?.resultSummary.toLowerCase().includes('delayed') && (d.match?.resultSummary.toLowerCase().includes('won') || d.match?.resultSummary.toLowerCase().includes('tied')));
      const isCompleted = curMatchStatus === 'COMPLETED' || isTargetReached || hasWinSummary;
      setIsInningsBreak(isBreak);
      setIsMatchEnded(Boolean(isCompleted));

      if (d.tournamentRules) {
        setTournamentRules(d.tournamentRules);
      }

      if (d.match) {
        const teamAName = d.match.teamA || d.innings?.battingTeam || 'Team A';
        const teamBName = d.match.teamB || d.innings?.bowlingTeam || 'Team B';
        setMatchInfo({
          id: d.match.id,
          teamA: teamAName,
          teamB: teamBName,
          battingTeam: d.innings?.battingTeam || teamAName,
          bowlingTeam: d.innings?.bowlingTeam || teamBName,
          teamAId: d.match.teamAId,
          teamBId: d.match.teamBId,
          overs: d.match.revisedOvers || d.match.overs || 20,
          originalOvers: d.match.originalOvers || d.match.overs || 20,
          revisedOvers: d.match.revisedOvers || null,
          revisedTarget: d.match.revisedTarget || null,
          revisedComments: d.match.revisedComments || '',
          isSuperOver: Boolean(d.match.isSuperOver),
          tournament: d.match.tournament || 'Virudhunagar Premier League 2026',
          venue: d.match.venue || 'Kamarajar District Stadium',
          status: curMatchStatus,
          resultSummary: d.match.resultSummary || d.match.result,
          targetRuns: d.match.revisedTarget || d.innings?.target || d.match.targetRuns,
          currentInningsNumber: d.innings?.inningsNumber || 1,
          teamAPlayingXI: d.match.teamAPlayingXI || [],
          teamBPlayingXI: d.match.teamBPlayingXI || []
        });

        if (d.match.revisedOvers) {
          setRevisedOversInput(String(d.match.revisedOvers));
        } else if (d.match.overs) {
          setRevisedOversInput(String(d.match.overs));
        }
        if (d.match.revisedTarget) {
          setRevisedTargetInput(String(d.match.revisedTarget));
        }
        if (d.match.teamAId && !winnerTeamId) {
          setWinnerTeamId(d.match.teamAId);
        }
        if (d.match.teamAId && !superOverBattingTeam) {
          setSuperOverBattingTeam(d.match.teamAId);
        }
        // Sync Scheduled Umpires from Admin Match Schedule & Existing Assessment
        const schUmp1 = d.match.umpire1_name || d.match.umpire1 || d.match.umpire1Name || '';
        const schUmp2 = d.match.umpire2_name || d.match.umpire2 || d.match.umpire2Name || '';
        if (schUmp1) setScheduledUmpire1(schUmp1);
        if (schUmp2) setScheduledUmpire2(schUmp2);

        if (d.match.umpire_assessment) {
          const uAss1 = d.match.umpire_assessment.umpire1 || schUmp1;
          const uAss2 = d.match.umpire_assessment.umpire2 || schUmp2;
          if (uAss1) setUmpire1Name(uAss1);
          if (d.match.umpire_assessment.rating1) setUmpire1Rating(String(d.match.umpire_assessment.rating1));
          if (uAss2) setUmpire2Name(uAss2);
          if (d.match.umpire_assessment.rating2) setUmpire2Rating(String(d.match.umpire_assessment.rating2));
          if (d.match.umpire_assessment.pitchReport) setPitchReportInput(d.match.umpire_assessment.pitchReport);
          if (d.match.umpire_assessment.comments) setUmpireCommentsInput(d.match.umpire_assessment.comments);
        } else {
          // By default, umpires assigned by Admin when scheduling the match appear here
          if (schUmp1) setUmpire1Name(schUmp1);
          else if (!umpire1Name) setUmpire1Name('Thiru. K. Sundaram');
          if (schUmp2) setUmpire2Name(schUmp2);
          else if (!umpire2Name) setUmpire2Name('Thiru. P. Velmurugan');
        }
      }

      if (d.innings) {
        setRuns(d.innings.totalRuns ?? 0);
        setWickets(d.innings.wickets ?? 0);
        const serverBalls = d.innings.ballsTotal ?? 0;
        ballsRef.current = serverBalls;
        setBalls(serverBalls);
        setTargetRuns(d.innings.target ?? null);
        setIsFreeHitActive(Boolean(d.innings.isFreeHit || d.innings.is_free_hit));

        const overDone = !!d.innings.isOverComplete;
        isOverCompleteRef.current = overDone;
        setIsOverComplete(overDone);
        setPreviousBowlerId(d.innings.previousBowlerId || null);

        // DO NOT show Next Bowler popup if innings or match has ended (Requirement 2)
        if (overDone && curMatchStatus === 'LIVE' && !isBreak && !isCompleted && !d.innings.is_completed) {
          setShowBowlerModal(true);
        } else {
          setShowBowlerModal(false);
        }
      }

      if (d.allInnings && Array.isArray(d.allInnings)) {
        setAllInningsList(d.allInnings);
      }

      if (d.striker) {
        setStriker({
          id: d.striker.id,
          name: d.striker.name,
          runs: d.striker.runs || 0,
          balls: d.striker.balls || 0,
          fours: d.striker.fours || 0,
          sixes: d.striker.sixes || 0
        });
      } else {
        setStriker(null);
      }

      if (d.nonStriker) {
        setNonStriker({
          id: d.nonStriker.id,
          name: d.nonStriker.name,
          runs: d.nonStriker.runs || 0,
          balls: d.nonStriker.balls || 0,
          fours: d.nonStriker.fours || 0,
          sixes: d.nonStriker.sixes || 0
        });
      } else {
        setNonStriker(null);
      }

      if (d.bowler) {
        setBowler({
          id: d.bowler.id,
          name: d.bowler.name,
          overs: d.bowler.overs || 0,
          runs: d.bowler.runs || 0,
          wickets: d.bowler.wickets || 0,
          maidens: d.bowler.maidens || 0,
          economy: d.bowler.economy || 0
        });
      } else {
        setBowler(null);
      }

      if (d.battingSquad && Array.isArray(d.battingSquad)) {
        setBattingSquad(d.battingSquad);
        const outFromServer = new Set<string>(Array.isArray(d.dismissedBatters) ? d.dismissedBatters : []);
        d.battingSquad.forEach((p: any) => {
          if (p?.is_out && p?.id) outFromServer.add(p.id);
        });
        setDismissedBatters(Array.from(outFromServer));
      }

      if (d.battingSubstitutes && Array.isArray(d.battingSubstitutes)) {
        setBattingSubstitutes(d.battingSubstitutes);
      } else {
        setBattingSubstitutes([]);
      }

      if (d.bowlingSquad && Array.isArray(d.bowlingSquad)) {
        setBowlingSquad(d.bowlingSquad);
        const prevId = d.innings?.previousBowlerId;
        const allowChain = Boolean(d.tournamentRules?.allow_chain_over);
        const eligible = sortBowlersByRole(d.bowlingSquad).filter((b: any) => !b.isQuotaFull && (allowChain || (b.id !== prevId && !b.isPreviousBowler)));
        if (eligible.length > 0) {
          setSelectedNextBowlerId((prev) => (prev ? prev : eligible[0].id));
        }
      }

      if (d.lastDelivery && d.lastDelivery.commentary) {
        setAiCommentary(d.lastDelivery.commentary);
      }
      setLastDismissal(d.lastDismissal || null);
      if (d.recentDeliveries && Array.isArray(d.recentDeliveries)) {
        setRecentDeliveries(d.recentDeliveries);
        if (isInitial && d.recentDeliveries.length > 0) {
          initialDeliveryIdRef.current = String(d.recentDeliveries[0].id || `${d.recentDeliveries[0].ball || '0'}`);
          hasRecordedNewBallRef.current = false;
        }
      }
      if (ScorerApi.getOfflineQueueCount) {
        setOfflineQueueCount(ScorerApi.getOfflineQueueCount());
      }
      // Automatic Milestone Celebration Popup (50s, 100s, 5-Wickets, etc.)
      checkMilestones(d, isInitial);
      setIsInitialLoading(false);
    } catch (err: any) {
      console.error('loadLiveState error:', err);
      // Only show full-screen connection error if we don't already have match data loaded
      if (isInitial || !matchInfo) {
        setApiError(err.message || 'Unable to connect to live scoring database.');
      }
    } finally {
      if (reqSeq === liveStateSeqRef.current) {
        setIsInitialLoading(false);
      }
    }
  };

  const applyDeliveryServerDelta = (res: any, meta: any) => {
    const { run, type, newTotalBalls, tempId } = meta;
    hasRecordedNewBallRef.current = true;
    if (res.commentary) {
      setAiCommentary(res.commentary);
    }
    if (currentBreak) {
      setCurrentBreak(null);
    }
    const delId = res.deliveryId || res.data?.deliveryId;
    if (delId && tempId) {
      setRecentDeliveries(prev => (prev || []).map((d: any) => (d.id === tempId ? { ...d, id: delId } : d)));
    }
    if (res.isOverComplete || res.data?.isOverComplete) {
      isOverCompleteRef.current = true;
      setIsOverComplete(true);
      if (res.matchStatus === 'LIVE' && !res.data?.isMatchCompleted) {
        setShowBowlerModal(true);
      }
      if (deliveryQueueRef.current.length === 0) {
        loadLiveState(false).catch(() => { });
      }
    } else if (res.data?.isMatchCompleted || res.matchStatus === 'INNINGS_BREAK' || res.matchStatus === 'COMPLETED') {
      loadLiveState(false).catch(() => { });
    }

    if (res.isFreeHit || res.data?.isFreeHit || type === 'noball') {
      setIsFreeHitActive(true);
      if (type === 'noball') {
        setActiveCricketRule('FREE_HIT');
        setCricketRuleContext({
          bowlerName: bowler?.name || 'Bowler',
          strikerName: striker?.name || 'Striker',
          nonStrikerName: nonStriker?.name || 'Non-Striker'
        });
      }
    } else if (isFreeHitActive && type === 'normal') {
      setIsFreeHitActive(false);
    }

    if (type === 'wide') {
      const isConsecutive = (consecutiveWidesCount + 1 >= 2);
      setActiveUmpireSignal({
        type: isConsecutive ? 'CONSECUTIVE_WIDES' : 'WIDE',
        batterName: striker?.name,
        bowlerName: bowler?.name,
        overText: `Over ${getOvers(newTotalBalls)}`,
        extraDetails: isConsecutive
          ? `Consecutive wide balls bowled by ${bowler?.name || 'Bowler'} • Standing umpire caution issued`
          : '+1 Extra run added to team total • Ball must be re-bowled (MCC Law 22)'
      });
    } else if (type === 'noball') {
      setActiveUmpireSignal({
        type: 'NO_BALL',
        batterName: striker?.name,
        bowlerName: bowler?.name,
        overText: `Over ${getOvers(newTotalBalls)}`,
        extraDetails: '+1 Penalty run • Mandatory Free Hit awarded for next delivery (MCC Law 21)'
      });
    } else if ((type as string) === 'deadball') {
      setActiveUmpireSignal({
        type: 'DEAD_BALL',
        batterName: striker?.name,
        bowlerName: bowler?.name,
        overText: `Over ${getOvers(newTotalBalls)}`,
        extraDetails: 'Ball is dead • Delivery cancelled, ball does not count toward over (MCC Law 20)'
      });
    } else if (type === 'legbye') {
      setActiveUmpireSignal({
        type: 'LEG_BYE',
        batterName: striker?.name,
        bowlerName: bowler?.name,
        runs: run,
        overText: `Over ${getOvers(newTotalBalls)}`,
        extraDetails: `${run} Leg Bye run(s) credited to extras • Signal to official scorer (MCC Law 23)`
      });
    } else if (type === 'bye') {
      setActiveUmpireSignal({
        type: 'BYE',
        batterName: striker?.name,
        bowlerName: bowler?.name,
        runs: run,
        overText: `Over ${getOvers(newTotalBalls)}`,
        extraDetails: `${run} Bye run(s) credited to extras • Signal to official scorer (MCC Law 23)`
      });
    } else if (type === 'normal' && run === 4) {
      setActiveUmpireSignal({
        type: 'FOUR',
        batterName: striker?.name,
        bowlerName: bowler?.name,
        runs: 4,
        overText: `Over ${getOvers(newTotalBalls)}`,
        extraDetails: `${striker?.name || 'Batter'} hits boundary four along the ground (MCC Law 19)`
      });
    } else if (type === 'normal' && run === 6) {
      setActiveUmpireSignal({
        type: 'SIX',
        batterName: striker?.name,
        bowlerName: bowler?.name,
        runs: 6,
        overText: `Over ${getOvers(newTotalBalls)}`,
        extraDetails: `${striker?.name || 'Batter'} smashes massive six over the boundary rope (MCC Law 19)`
      });
    } else {
      setActiveUmpireSignal(null);
    }

    if (type === 'wide') {
      const nextWides = consecutiveWidesCount + 1;
      setConsecutiveWidesCount(nextWides);
      if (nextWides >= 2) {
        setActiveCricketRule('CONSECUTIVE_WIDES');
        setCricketRuleContext({
          bowlerName: bowler?.name || 'Bowler',
          count: nextWides,
          overNumber: Math.floor(balls / 6) + 1
        });
      }
    } else if (type === 'normal') {
      setConsecutiveWidesCount(0);
    }

    const cwWarn = res?.consecutiveWidesWarning || res?.data?.consecutiveWidesWarning;
    if (cwWarn) {
      setActiveCricketRule('CONSECUTIVE_WIDES');
      setCricketRuleContext({
        bowlerName: cwWarn.bowlerName || bowler?.name || 'Bowler',
        count: cwWarn.count || 2,
        overNumber: cwWarn.overNumber
      });
    }

    const bqWarn = res?.bowlerQuotaWarning || res?.data?.bowlerQuotaWarning;
    if (bqWarn) {
      setActiveCricketRule('OVER_QUOTA');
      setCricketRuleContext({
        bowlerName: bqWarn.bowlerName || bowler?.name || 'Bowler',
        oversBowled: bqWarn.overs,
        maxQuota: bqWarn.maxQuota
      });
    }
  };

  const flushDeliveryQueue = async () => {
    if (isFlushingQueueRef.current) {
      return flushPromiseRef.current || Promise.resolve();
    }
    isFlushingQueueRef.current = true;
    setSyncStatus('syncing');

    const runFlush = async () => {
      try {
        while (deliveryQueueRef.current.length > 0) {
          const item = deliveryQueueRef.current[0];
          let attempt = 0;
          let sent = false;

          while (attempt < 3 && !sent) {
            try {
              const res = await ScorerApi.recordDelivery(matchId, item.payload);
              if (!res || !res.success) {
                const errObj: any = new Error(res?.message || 'Failed to record delivery.');
                errObj.status = res?.status || 400;
                throw errObj;
              }
              deliveryQueueRef.current.shift();
              setPendingSyncCount(deliveryQueueRef.current.length);
              applyDeliveryServerDelta(res, item.meta);
              sent = true;
            } catch (err: any) {
              const isNetworkErr = !err?.status && (err?.offlineQueued || String(err?.message || '').toLowerCase().includes('fetch') || String(err?.message || '').toLowerCase().includes('network'));
              if (isNetworkErr && attempt < 2) {
                attempt += 1;
                await new Promise(r => setTimeout(r, 500 * Math.pow(2, attempt - 1)));
                continue;
              }
              if (isNetworkErr || err?.offlineQueued) {
                setSyncStatus('offline');
                return;
              }
              // Drop the rejected item and any stale queued items behind it, then resync from server
              deliveryQueueRef.current = [];
              setPendingSyncCount(0);
              isFlushingQueueRef.current = false;
              await loadLiveState(false).catch(() => { });
              const errMsg = String(err?.message || '');
              const isStaleConflict = err?.status === 409 || errMsg.toLowerCase().includes('stale delivery state');
              if (isStaleConflict) {
                setSyncStatus('synced');
              } else {
                const msg = errMsg || 'Server rejected delivery. Reconciled with server state.';
                Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Delivery Sync', msg);
              }
              sent = true;
              return;
            }
          }
        }
        setSyncStatus('synced');
      } finally {
        isFlushingQueueRef.current = false;
        flushPromiseRef.current = null;
      }
    };

    const p = runFlush();
    flushPromiseRef.current = p;
    return p;
  };

  const waitForDeliveryQueueDrain = async () => {
    if (flushPromiseRef.current) {
      await flushPromiseRef.current;
    }
    if (deliveryQueueRef.current.length > 0) {
      await flushDeliveryQueue();
    }
  };

  const handleScore = async (run: number, type: 'normal' | 'wide' | 'noball' | 'bye' | 'legbye', customOpts: any = {}) => {
    const btnKey = `${type}:${run}:${customOpts.extraType || ''}`;
    const now = Date.now();
    if (now - (buttonTapTimeRef.current[btnKey] || 0) < 150) {
      return;
    }
    buttonTapTimeRef.current[btnKey] = now;

    if (isOverCompleteRef.current || isOverComplete || showBowlerModal) {
      const msg = 'Over is complete! Please select the next bowler before scoring.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Over Complete', msg);
      setShowBowlerModal(true);
      return;
    }

    if (matchStatus !== 'LIVE' || isInningsBreak || isMatchEnded) {
      const msg = `Match is not currently LIVE (${matchStatus}). Live scoring is paused.`;
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Match State', msg);
      return;
    }

    if (!isBallInProgress) {
      const msg = 'Please click "START OVER ▶" before scoring runs or deliveries.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Start Over Required', msg);
      return;
    }

    // Auto-prompt Wagon Wheel for boundaries (4s and 6s) ONLY IF enabled by user (otherwise instant scoring)
    if (autoPromptWagonWheel && (run === 4 || run === 6) && type === 'normal' && !customOpts.wagonSector) {
      setPendingBoundaryRun(run);
      setShowWagonWheelModal(true);
      return;
    }

    const extraTypeMap: Record<string, string> = {
      normal: 'NONE',
      wide: 'WIDE',
      noball: 'NO_BALL',
      bye: 'BYE',
      legbye: 'LEG_BYE'
    };

    let runsBatter = 0;
    let runsExtras = 0;

    if (customOpts.extraType === 'PENALTY') {
      runsBatter = 0;
      runsExtras = Number(customOpts.runsExtras ?? (run > 0 ? run : 5));
    } else if (type === 'normal') {
      runsBatter = run;
      runsExtras = 0;
    } else if (type === 'wide') {
      runsBatter = 0;
      runsExtras = typeof customOpts.runsExtras === 'number' ? customOpts.runsExtras : (1 + run);
    } else if (type === 'noball') {
      if (customOpts.isByeOrLegBye) {
        runsBatter = 0;
        runsExtras = 1 + run;
      } else {
        runsBatter = run;
        runsExtras = 1;
      }
    } else if (type === 'bye') {
      runsBatter = 0;
      runsExtras = run > 0 ? run : 1;
    } else if (type === 'legbye') {
      runsBatter = 0;
      runsExtras = run > 0 ? run : 1;
    }

    const finalFieldingPos =
      customOpts.wagonSector && customOpts.wagonSector !== 'Unspecified'
        ? customOpts.wagonSector
        : customOpts.wagonSector === 'Unspecified'
          ? undefined
          : (selectedWagonSector || selectedFieldPosition);

    const currentBalls = ballsRef.current;
    const clientDeliveryId = `cdel-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const payload = {
      clientDeliveryId,
      expectedOver: Math.floor(currentBalls / 6),
      expectedBall: currentBalls % 6,
      strikerId: striker?.id,
      nonStrikerId: nonStriker?.id,
      bowlerId: bowler?.id,
      runsBatter,
      runsExtras,
      extraType: customOpts.extraType || extraTypeMap[type] || 'NONE',
      noBallReason: customOpts.noBallReason || undefined,
      wicket: false,
      fieldingPosition: finalFieldingPos,
      shotType: selectedShotType,
      ballType: selectedBallType,
      bowlingMode,
      isMarkedForEdit,
      shotAngle: customOpts.shotAngle ?? undefined,
      shotDistance: customOpts.shotDistance ?? undefined,
      shotZone: customOpts.shotZone ?? finalFieldingPos ?? undefined,
      shotX: customOpts.shotX ?? undefined,
      shotY: customOpts.shotY ?? undefined,
      fielderId: selectedFielderId || undefined,
      fielderName: customOpts.fielderName || undefined,
      isOverthrow: customOpts.isOverthrow ?? undefined,
      overthrowFielders: customOpts.overthrowFielders ?? undefined,
      fieldingAction: selectedFieldingAction || (customOpts.isOverthrow ? 'Overthrow' : undefined),
      remarks: customOpts.remarks || deliveryRemarks || undefined
    };

    // =========================================================================
    // LIGHTNING-FAST OPTIMISTIC UI ENGINE: INSTANT STATE UPDATE (< 1ms)
    // =========================================================================
    const snapshot = {
      runs,
      wickets,
      balls: currentBalls,
      striker: striker ? { ...striker } : null,
      nonStriker: nonStriker ? { ...nonStriker } : null,
      bowler: bowler ? { ...bowler } : null,
      recentDeliveries: [...(recentDeliveries || [])],
      isOverComplete: isOverCompleteRef.current
    };

    const isLegal = type !== 'wide' && type !== 'noball' && customOpts.extraType !== 'PENALTY';
    const totalDelRuns = runsBatter + runsExtras;

    // 1. Instant update to total team runs
    setRuns(prev => prev + totalDelRuns);

    // 2. Instant update to legal balls (sync ref immediately to prevent duplicate expectedBall on rapid taps)
    const newTotalBalls = isLegal ? currentBalls + 1 : currentBalls;
    if (isLegal) {
      ballsRef.current = newTotalBalls;
      setBalls(newTotalBalls);
    }

    // 3. Instant Striker update
    let nextStrikerObj = striker ? { ...striker } : null;
    let nextNonStrikerObj = nonStriker ? { ...nonStriker } : null;

    if (nextStrikerObj) {
      nextStrikerObj.runs = (nextStrikerObj.runs || 0) + runsBatter;
      if (isLegal) {
        nextStrikerObj.balls = (nextStrikerObj.balls || 0) + 1;
      }
      if (runsBatter === 4) {
        nextStrikerObj.fours = (nextStrikerObj.fours || 0) + 1;
      }
      if (runsBatter === 6) {
        nextStrikerObj.sixes = (nextStrikerObj.sixes || 0) + 1;
      }
    }

    // 4. Instant Bowler update
    if (bowler) {
      const bowlerRunsConceded = (type === 'bye' || type === 'legbye') ? 0 : totalDelRuns;
      let newBowlerOvers = bowler.overs;
      if (isLegal) {
        const curOv = parseFloat(String(bowler.overs || '0'));
        const compOv = Math.floor(curOv);
        const curBalls = Math.round((curOv - compOv) * 10);
        const totalBowlerBalls = compOv * 6 + curBalls + 1;
        newBowlerOvers = `${Math.floor(totalBowlerBalls / 6)}.${totalBowlerBalls % 6}`;
      }
      setBowler((prev: any) => prev ? {
        ...prev,
        runs: (prev.runs || 0) + bowlerRunsConceded,
        overs: newBowlerOvers
      } : prev);
    }

    // 5. Instant Strike Rotation (Odd runs swap ends, End of Over 6 legal balls swaps ends)
    const isOverDone = isLegal && (newTotalBalls % 6 === 0) && newTotalBalls > 0;
    const isOdd = runsBatter % 2 !== 0;

    let updatedStriker = nextStrikerObj;
    let updatedNonStriker = nextNonStrikerObj;

    if (isOdd) {
      const temp = updatedStriker;
      updatedStriker = updatedNonStriker;
      updatedNonStriker = temp;
    }
    if (isOverDone) {
      const temp = updatedStriker;
      updatedStriker = updatedNonStriker;
      updatedNonStriker = temp;
      setIsBallInProgress(false);
    }

    setStriker(updatedStriker);
    setNonStriker(updatedNonStriker);

    // 6. Instant Recent Deliveries Chip
    const ovNum = Math.floor(currentBalls / 6);
    const bNum = isLegal ? ((currentBalls % 6) + 1) : (currentBalls % 6);
    let ballLabel = String(run);
    if (type === 'wide') ballLabel = run > 0 ? `${1 + run}Wd` : 'Wd';
    else if (type === 'noball') ballLabel = run > 0 ? `${1 + run}Nb` : 'Nb';
    else if (type === 'bye') ballLabel = `${run}B`;
    else if (type === 'legbye') ballLabel = `${run}Lb`;

    const optimisticDel = {
      id: `temp-${Date.now()}`,
      overNumber: ovNum + 1,
      ball: `${ovNum + 1}.${bNum}`,
      runs: totalDelRuns,
      runsBatter,
      runsExtras,
      extra: type !== 'normal',
      extraType: customOpts.extraType || extraTypeMap[type] || 'NONE',
      noBallReason: customOpts.noBallReason || undefined,
      wicket: false,
      text: ballLabel
    };
    setRecentDeliveries(prev => [optimisticDel, ...(prev || [])]);

    // =========================================================================
    // ORDERED SEQUENTIAL QUEUE SYNC: NEVER BLOCKS NEXT BALL TAP
    // =========================================================================
    if (isOverDone) {
      isOverCompleteRef.current = true;
      setIsOverComplete(true);
    }
    deliveryQueueRef.current.push({
      id: clientDeliveryId,
      payload,
      snapshot,
      meta: { run, type, newTotalBalls, tempId: optimisticDel.id }
    });
    setPendingSyncCount(deliveryQueueRef.current.length);
    setSyncStatus('syncing');
    flushDeliveryQueue();
  };

  const handleWagonWheelConfirm = async (result: ShotDirectionResult) => {
    setSelectedWagonSector(result.zone);
    setShowWagonWheelModal(false);
    if (pendingBoundaryRun !== null) {
      const r = pendingBoundaryRun;
      setPendingBoundaryRun(null);
      await handleScore(r, 'normal', {
        wagonSector: result.zone,
        shotZone: result.zone,
        shotAngle: result.angle,
        shotDistance: result.distance,
        shotX: result.x,
        shotY: result.y
      });
    }
  };

  const handleWagonWheelSelect = async (sector: string) => {
    setSelectedWagonSector(sector);
    setShowWagonWheelModal(false);
    if (pendingBoundaryRun !== null) {
      const r = pendingBoundaryRun;
      setPendingBoundaryRun(null);
      await handleScore(r, 'normal', { wagonSector: sector });
    }
  };

  const handleWagonWheelSkip = async () => {
    setShowWagonWheelModal(false);
    if (pendingBoundaryRun !== null) {
      const r = pendingBoundaryRun;
      setPendingBoundaryRun(null);
      await handleScore(r, 'normal', { wagonSector: 'Unspecified' });
    }
  };

  const handleMoreRunsSelect = (r: number) => {
    setMoreRunsSelected(r);
  };

  const handleAwardMoreRuns = async () => {
    const customTrimmed = customMoreRunsReason.trim();
    let finalReason = '';
    if (customTrimmed) {
      finalReason = customTrimmed;
    } else if (moreRunsReasonKey === 'WIDE') {
      finalReason = `Wide + ${moreRunsSelected - 1} (Overthrow/Boundary)`;
    } else if (moreRunsReasonKey === 'NO_BALL') {
      finalReason = `No Ball + ${moreRunsSelected - 1} (Bat Boundary)`;
    } else if (moreRunsReasonKey === 'OVERTHROW') {
      finalReason = `${moreRunsSelected} Overthrow Runs (All Extras)`;
    } else if (moreRunsReasonKey === 'RUNNING') {
      finalReason = `${moreRunsSelected} Running Runs (Between Wickets)`;
    } else if (moreRunsReasonKey === 'PENALTY') {
      finalReason = `Penalty 5 Runs (Law 28 - Helmet Hit)`;
    } else if (moreRunsReasonKey === 'FIELDING_VIOLATION_NB') {
      const ppOv = Number(tournamentRules?.powerplay_overs ?? 5);
      const curOv = Math.floor((balls || 0) / 6) + 1;
      const inPP = curOv <= ppOv;
      const maxOut = inPP ? (tournamentRules?.max_outside_powerplay ?? 2) : (tournamentRules?.max_outside_post_powerplay ?? 5);
      finalReason = `Rule 8 Fielding Violation (${inPP ? `Powerplay Ov ${curOv}/${ppOv}: Max ${maxOut} outside` : `Post-PP: Max ${maxOut} outside`}, Max ${tournamentRules?.max_on_side_fielders ?? 5} leg-side, Max ${tournamentRules?.max_on_side_behind_crease ?? 2} behind crease) — No Ball + Free Hit`;
    } else if (moreRunsReasonKey === 'RULE_PENALTY_RUNS') {
      finalReason = `Rule Violation Penalty (+${moreRunsSelected} Runs • Law 41 Unfair Play / Time Wasting)`;
    } else if (moreRunsReasonKey === 'OFFICIAL_WARNING') {
      finalReason = `Official Umpire Warning (Rule Violation • 0 Runs)`;
    } else if (moreRunsReason) {
      finalReason = moreRunsReason;
    }

    if (!finalReason) {
      const msg = 'Please select or type a delivery reason before awarding more runs.';
      if (Platform.OS === 'web') {
        window.alert(msg);
      } else {
        Alert.alert('Reason Required', msg);
      }
      return;
    }

    setShowMoreRunsModal(false);
    const totalR = moreRunsSelected;

    if (moreRunsReasonKey === 'OFFICIAL_WARNING') {
      setAiCommentary(`⚠️ OFFICIAL UMPIRE WARNING: ${finalReason}`);
      const warnMsg = 'Official Umpire Warning recorded (0 runs, no wicket/ball penalty).';
      Platform.OS === 'web' ? window.alert(warnMsg) : Alert.alert('Warning Logged', warnMsg);
    } else if (moreRunsReasonKey === 'FIELDING_VIOLATION_NB') {
      await handleScore(0, 'noball', {
        extraType: 'NO_BALL',
        noBallReason: 'FIELDING_RESTRICTION',
        remarks: finalReason
      });
    } else if (moreRunsReasonKey === 'WIDE' || finalReason.toLowerCase().includes('wide')) {
      await handleScore(Math.max(0, totalR - 1), 'wide', {
        runsExtras: totalR,
        extraType: 'WIDE',
        remarks: finalReason
      });
    } else if (moreRunsReasonKey === 'NO_BALL' || finalReason.toLowerCase().includes('no ball') || finalReason.toLowerCase().includes('noball')) {
      await handleScore(Math.max(0, totalR - 1), 'noball', {
        extraType: 'NO_BALL',
        remarks: finalReason
      });
    } else if (moreRunsReasonKey === 'OVERTHROW') {
      await handleScore(totalR, 'bye', {
        extraType: 'BYE',
        isOverthrow: true,
        remarks: finalReason
      });
    } else if (moreRunsReasonKey === 'PENALTY') {
      await handleScore(0, 'normal', {
        runsExtras: 5,
        extraType: 'PENALTY',
        remarks: finalReason
      });
    } else if (moreRunsReasonKey === 'RULE_PENALTY_RUNS' || finalReason.toLowerCase().includes('penalty')) {
      await handleScore(0, 'normal', {
        runsExtras: totalR,
        extraType: 'PENALTY',
        remarks: finalReason
      });
    } else {
      await handleScore(totalR, 'normal', {
        remarks: finalReason
      });
    }
    setMoreRunsReasonKey('');
    setMoreRunsReason('');
    setCustomMoreRunsReason('');
  };

  const toggleOverthrowFielder = (playerName: string) => {
    setSelectedOverthrowFielders((prev) =>
      prev.includes(playerName) ? prev.filter((p) => p !== playerName) : [...prev, playerName]
    );
  };

  const handleOverThrowSelect = async (r: number) => {
    setShowOverThrowModal(false);
    setCustomOverthrowInput('');
    setIsOverthrowFielderDropdownOpen(false);

    const fldNames = selectedOverthrowFielders.length > 0
      ? selectedOverthrowFielders.join(', ')
      : (bowler?.name || 'Fielding Side');

    // Trigger instant broadcast animation with Overthrow illustration
    setActiveFieldingEvent({
      type: 'OVERTHROW',
      fielderName: fldNames,
      teamName: matchInfo?.bowlingTeam || 'Bowling Team',
      title: `OVERTHROW: +${r} EXTRA RUNS! ⚡`,
      badge: `+${r} RUNS CONCEDED`,
      stats: `MCC Law 19.8 • ${r} Extra Run${r > 1 ? 's' : ''}`,
      details: `Stray throw by ${fldNames} missed stumps and keeper, allowing batters to complete ${r} overthrow run${r > 1 ? 's' : ''}!`,
      durationMs: 3500
    });

    await handleScore(r, 'normal', {
      remarks: `Overthrow: +${r} runs (throw by ${fldNames})`,
      isOverthrow: true,
      overthrowFielders: selectedOverthrowFielders,
      fielderName: fldNames
    });

    setSelectedOverthrowFielders([]);
  };

  const handleExtrasSelect = async (extraTypeKey: string) => {
    if (extraTypeKey === 'NO_BALL_MENU') {
      setSelectedNoBallType('NO_BALL');
      setNoBallRuns(0);
      setExtrasModalStep('NO_BALL');
      return;
    }
    if (extraTypeKey === 'WIDE_MENU') {
      setSelectedWideType('WIDE');
      setWideRuns(0);
      setExtrasModalStep('WIDE');
      return;
    }
    setShowExtrasModal(false);
    setExtrasModalStep('MAIN');
    if (extraTypeKey === 'MORE_RUNS') {
      setMoreRunsReasonKey('');
      setMoreRunsReason('');
      setCustomMoreRunsReason('');
      setShowMoreRunsModal(true);
    } else if (extraTypeKey === 'DEAD_BALL') {
      setShowDeadBallModal(true);
    } else if (extraTypeKey === 'BYE') {
      await handleScore(1, 'bye');
    } else if (extraTypeKey === 'LEG_BYE') {
      await handleScore(1, 'legbye');
    } else if (extraTypeKey === 'PENALTY') {
      setShowPenaltyModal(true);
    }
  };

  const handleConfirmWideExtra = async () => {
    const r = Math.max(0, Number(wideRuns) || 0);
    setShowExtrasModal(false);
    setExtrasModalStep('MAIN');
    if (selectedWideType === 'WIDE_NO_BALL') {
      await handleScore(1 + r, 'noball', {
        isByeOrLegBye: true,
        noBallReason: 'WIDE_NO_BALL',
        remarks: r > 0 ? `Wide + No Ball + ${r} runs` : 'Wide + No Ball'
      });
    } else if (selectedWideType === 'WIDE_OVERTHROW') {
      await handleScore(r, 'wide', {
        isOverthrow: true,
        remarks: `Wide + ${r} Overthrow runs`
      });
    } else if (selectedWideType === 'WIDE_BOUNDARY') {
      await handleScore(r, 'wide', {
        remarks: `Wide + ${r} Boundary runs`
      });
    } else if (selectedWideType === 'WIDE_BYE') {
      await handleScore(r, 'wide', {
        remarks: `Wide + ${r} Running/Bye runs`
      });
    } else {
      await handleScore(r, 'wide', {
        remarks: r > 0 ? `Wide + ${r} runs` : 'Wide ball'
      });
    }
  };

  const handleConfirmNoBallExtra = async () => {
    const r = Math.max(0, Number(noBallRuns) || 0);
    setShowExtrasModal(false);
    setExtrasModalStep('MAIN');
    if (selectedNoBallType === 'NO_BALL_BEAMER') {
      await handleScore(r, 'noball', { noBallReason: 'BEAMER', isDangerousDelivery: true, remarks: 'Dangerous waist-high full toss (Law 41.7)' });
    } else if (selectedNoBallType === 'NO_BALL_BOUNCER') {
      await handleScore(r, 'noball', { noBallReason: 'BOUNCER', remarks: 'Bouncer limit exceeded (Law 41.6)' });
    } else if (selectedNoBallType === 'NO_BALL_BYE') {
      await handleScore(r, 'noball', { isByeOrLegBye: true, remarks: `No Ball + ${r} Bye (Law 21.18)` });
    } else if (selectedNoBallType === 'NO_BALL_LEG_BYE') {
      await handleScore(r, 'noball', { isByeOrLegBye: true, remarks: `No Ball + ${r} Leg Bye (Law 21.18)` });
    } else if (selectedNoBallType === 'NO_BALL_RUNS') {
      await handleScore(r, 'noball', { remarks: `No Ball + ${r} Runs Off Bat` });
    } else {
      await handleScore(r, 'noball', { remarks: r > 0 ? `Front-foot crease overstep + ${r} bat runs` : 'Front-foot crease overstep' });
    }
  };

  const handleFieldingActionSelect = async (action: string) => {
    const finalAction = (customFieldingActionText && customFieldingActionText.trim()) ? customFieldingActionText.trim() : action;
    setSelectedFieldingAction(finalAction);
    setShowFieldingModal(false);
    setIsFielderModalDropdownOpen(false);
    setIsFieldingActionDropdownOpen(false);

    const fieldersList = (activeFieldingSquad && activeFieldingSquad.length > 0) ? activeFieldingSquad : (bowlingSquad || []);
    let fielderId = selectedFielderId;
    if (!fielderId && fieldersList.length > 0) {
      fielderId = fieldersList[0].id;
      setSelectedFielderId(fielderId);
    }
    const fielderObj = fieldersList.find((f: any) => f.id === fielderId);
    const fielderName = customFielderModalName.trim() || (fielderObj ? fielderObj.name : 'Active Fielder');

    // Map to FieldingEventType for instant broadcast animation
    let fType: FieldingEventType = 'CLEAN_COLLECT';
    let impactBadge = 'CLEAN COLLECT';
    let impactScore = 1;
    const lower = finalAction.toLowerCase();
    if (lower.includes('direct hit')) {
      fType = 'DIRECT_HIT';
      impactBadge = 'DIRECT HIT';
      impactScore = 3;
    } else if (lower.includes('boundary save') || lower.includes('slide') || lower.includes('4 runs')) {
      fType = 'BOUNDARY_SAVE';
      impactBadge = '4 RUNS SAVED';
      impactScore = 4;
    } else if (lower.includes('pick and throw') || lower.includes('pick & throw')) {
      fType = 'PICK_AND_THROW';
      impactBadge = 'SHARP PICK & THROW';
      impactScore = 2;
    } else if (lower.includes('relay')) {
      fType = 'RELAY_THROW';
      impactBadge = 'RELAY THROW';
      impactScore = 2;
    } else if (lower.includes('dropped catch') || lower.includes('misfield') || lower.includes('fumble')) {
      fType = 'MISFIELD';
      impactBadge = 'MISFIELD';
      impactScore = -1;
    } else if (lower.includes('overthrow')) {
      fType = 'OVERTHROW';
      impactBadge = 'OVERTHROW CONCEDED';
      impactScore = -2;
    }

    const targetBatterName = fieldingTargetBatter === 'NON_STRIKER'
      ? (nonStriker?.name || 'Non-Striker')
      : (striker?.name || 'Striker');
    const currentBowlerName = bowler?.name || 'Current Bowler';
    const overBallLabel = `Over ${Math.floor(balls / 6)}.${balls % 6}`;

    setActiveFieldingEvent({
      type: fType,
      fielderName: fielderName,
      teamName: currentBowlingTeam || matchInfo?.bowlingTeam || 'Fielding Side',
      details: `${fielderName} (${currentBowlingTeam}) • ${finalAction} • ${overBallLabel} • Batter: ${targetBatterName} (b. ${currentBowlerName})`,
      badge: impactBadge,
      impactScore: impactScore
    });

    // Reset custom input
    setCustomFieldingActionText('');

    // Background sync: attach to commentary & match events
    try {
      await ScorerApi.getFieldingCommentary(matchId, {
        fieldingPosition: selectedFieldPosition || 'Cover',
        fielderId: fielderId || undefined,
        fielderName: fielderName
      });
    } catch (err) {
      // Non-blocking background sync
    }
  };

  const handleWicketClick = () => {
    if (isOverComplete || showBowlerModal) {
      const msg = 'Over is complete! Please select next bowler first.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Over Complete', msg);
      setShowBowlerModal(true);
      return;
    }
    if (wickets >= 10 || isMatchEnded || isInningsBreak) {
      const msg = 'Innings Completed! All 10 wickets are down.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Innings End', msg);
      return;
    }

    // Special Cricket Rule: Free Hit Immunity check (MCC Law 21.19)
    if (isFreeHitActive) {
      const msg = '⚡ FREE HIT ACTIVE! Batter CANNOT be dismissed Bowled, Caught, LBW, or Stumped (MCC Law 21.19). Only RUN OUT is allowed.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Free Hit Immunity', msg);
      setWicketType('RUN_OUT');
    } else {
      setWicketType('BOWLED');
    }

    // Initialize rich wicket state
    setWicketStep(1);
    setDismissedTarget('striker');
    setSelectedFielderId('');
    setCustomFielderName('');
    setIsFielderDropdownOpen(false);
    setIsBatterDropdownOpen(false);
    setFielderSearchQuery('');
    setRunsOnWicket(0);
    setBatterSearchQuery('');
    setCustomBatterName('');
    setSelectedNextBatterId(''); // Mandatory: do not pre-select, must be chosen by scorer
    setRetiredReason('');

    setShowWicketModal(true);
  };

  const confirmNextBatter = async () => {
    if (wickets >= 10 || isInningsBreak || isMatchEnded) {
      setShowWicketModal(false);
      return;
    }
    if (isSubmittingDelivery) return;

    const outBatter = dismissedTarget === 'striker' ? striker : nonStriker;
    const isRetiredHurt = wicketType === 'RETIRED_HURT';
    const isRetiredWicket = wicketType === 'RETIRED_HURT' || wicketType === 'RETIRED_OUT';
    const isTenthWicket = !isRetiredHurt && wickets + 1 >= 10;

    if (isRetiredWicket && !retiredReason.trim()) {
      const msg = `Please select or enter a reason for ${isRetiredHurt ? 'Retired Hurt' : 'Retired Out'}.`;
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Reason Required', msg);
      return;
    }

    let nextBatterId = selectedNextBatterId;
    let nextBatterName = customBatterName.trim();

    if (!isTenthWicket) {
      if (nextBatterName) {
        if (!nextBatterId) {
          nextBatterId = `PLY-MANUAL-${Date.now()}`;
        }
      } else if (nextBatterId) {
        const found = battingSquad.find((p) => p.id === nextBatterId) || battingSubstitutes.find((p) => p.id === nextBatterId);
        if (found) nextBatterName = found.name;
      }

      if (!nextBatterId && !nextBatterName) {
        const msg = 'Please select or enter the incoming batsman.';
        Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Required', msg);
        return;
      }
    }

    // Resolve fielder name if applicable
    let resolvedFielderName = customFielderName.trim();
    if (!resolvedFielderName && selectedFielderId) {
      const f = bowlingSquad.find(p => p.id === selectedFielderId);
      if (f) resolvedFielderName = f.name;
    }

    if (['CAUGHT', 'CAUGHT_BEHIND', 'RUN_OUT', 'STUMPED'].includes(wicketType)) {
      if (!resolvedFielderName && !selectedFielderId) {
        const msg = `Please select or enter the fielder who made the ${wicketType === 'RUN_OUT' ? 'run out' : wicketType.toLowerCase().replace(/_/g, ' ')}.`;
        Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Fielder Required', msg);
        return;
      }
    }

    setIsSubmittingDelivery(true);
    setShowWicketModal(false);

    await waitForDeliveryQueueDrain();

    if (outBatter?.id && !isRetiredHurt) {
      setDismissedBatters((prev) => [...prev, outBatter.id]);
    }

    const payload = {
      strikerId: striker?.id,
      nonStrikerId: nonStriker?.id,
      bowlerId: bowler?.id,
      runsBatter: runsOnWicket,
      runsExtras: 0,
      extraType: 'NONE',
      wicket: !isRetiredHurt,
      wicketType: wicketType,
      dismissedPlayerId: outBatter?.id,
      replacementBatterId: isTenthWicket ? null : nextBatterId,
      replacementBatterName: isTenthWicket ? null : nextBatterName,
      fielderId: selectedFielderId || null,
      fielderName: resolvedFielderName || null,
      fieldingPosition: selectedFieldPosition,
      ...(isRetiredWicket && retiredReason.trim() ? { reason: retiredReason.trim() } : {})
    };

    try {
      const res = await ScorerApi.recordDelivery(matchId, payload);
      hasRecordedNewBallRef.current = true;
      if (res && res.commentary) {
        setAiCommentary(res.commentary);
      }
      if (res?.dlsLive) setDlsLiveTelemetry(res.dlsLive);
      if (res?.checkpoint10Alert) setDlsCheckpoint10Alert(true);
      setCustomBatterName('');
      await loadLiveState(false);

      // Trigger Official Broadcast Umpire Signal (OUT - Index Finger Raised)
      setActiveUmpireSignal({
        type: 'OUT',
        title: `OUT! (${wicketType.replace('_', ' ')})`,
        batterName: outBatter?.name || 'Batter',
        bowlerName: bowler?.name || 'Bowler',
        dismissalType: wicketType.replace('_', ' '),
        overText: `Over ${getOvers(balls + 1)}`,
        extraDetails: `Appeal upheld by standing umpire: ${outBatter?.name || 'Batter'} dismissed ${wicketType.replace('_', ' ')} (MCC Law 31)`
      });

      // Trigger Dismissal Celebrations (Run Out, Keeper Stumped/Caught Behind, Diving Catch)
      if (wicketType === 'RUN_OUT') {
        triggerMilestone({
          type: 'RUN_OUT',
          imageKey: 'RUN_OUT',
          title: 'DIRECT HIT RUN OUT!',
          badge: '🎯 SPECTACULAR RUN OUT 🎯',
          subtitle: `Incredible direct-hit throw by ${resolvedFielderName || 'Fielder'}! ${outBatter?.name || 'Batter'} is caught short of the crease.`,
          playerName: resolvedFielderName || 'Fielder',
          teamName: `${outBatter?.name || 'Batter'} dismissed`,
          scoreText: 'RUN OUT',
          ballsText: `Ov ${getOvers(balls + 1)}`
        });
      } else if (wicketType === 'STUMPED') {
        triggerMilestone({
          type: 'KEEPER_OUT',
          imageKey: 'KEEPER',
          title: 'LIGHTNING STUMPING!',
          badge: '🧤 WICKETKEEPER STUMPING 🧤',
          subtitle: `Flawless glovework by ${resolvedFielderName || 'Wicketkeeper'}! Feet out of the crease, bails dislodged in a flash.`,
          playerName: resolvedFielderName || 'Wicketkeeper',
          teamName: `${outBatter?.name || 'Batter'} st ${resolvedFielderName || 'Keeper'} b ${bowler?.name || 'Bowler'}`,
          scoreText: 'STUMPED',
          ballsText: `Ov ${getOvers(balls + 1)}`
        });
      } else if (wicketType === 'CAUGHT_BEHIND') {
        triggerMilestone({
          type: 'KEEPER_OUT',
          imageKey: 'KEEPER',
          title: 'CAUGHT BEHIND!',
          badge: '🧤 WICKETKEEPER CATCH 🧤',
          subtitle: `Snicked to the keeper! Superb reflex catch taken by ${resolvedFielderName || 'Wicketkeeper'}.`,
          playerName: resolvedFielderName || 'Wicketkeeper',
          teamName: `${outBatter?.name || 'Batter'} c ${resolvedFielderName || 'Keeper'} b ${bowler?.name || 'Bowler'}`,
          scoreText: 'CAUGHT BEHIND',
          ballsText: `Ov ${getOvers(balls + 1)}`
        });
      } else if (wicketType === 'CAUGHT') {
        triggerMilestone({
          type: 'TOP_CATCHES',
          imageKey: 'CATCH',
          title: 'OUTSTANDING CATCH!',
          badge: '🦅 SPECTACULAR CATCH 🦅',
          subtitle: `Sensational athleticism! Full-length diving catch by ${resolvedFielderName || 'Fielder'} under pressure.`,
          playerName: resolvedFielderName || 'Fielder',
          teamName: `${outBatter?.name || 'Batter'} c ${resolvedFielderName || 'Fielder'} b ${bowler?.name || 'Bowler'}`,
          scoreText: 'WICKET',
          ballsText: `Ov ${getOvers(balls + 1)}`
        });
      }

      if (res.isOverComplete || res.data?.isOverComplete) {
        isOverCompleteRef.current = true;
        setIsOverComplete(true);
        if (res.matchStatus === 'LIVE' && !res.data?.isMatchCompleted) {
          setShowBowlerModal(true);
        }
      }
    } catch (err: any) {
      console.error('Wicket delivery error:', err);
      const msg = err.message || 'Error recording wicket. Score was not changed.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      isRecordingRef.current = false;
      setIsSubmittingDelivery(false);
    }
  };

  // Custom Runs & Extras Submission Handler
  const handleCustomRunsSubmit = async () => {
    const runNum = parseInt(customRunsInput, 10);
    if (isNaN(runNum) || runNum < 0) {
      const msg = 'Please enter a valid non-negative number of runs.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Invalid Runs', msg);
      return;
    }

    const reasonText = customRunsReason.trim();
    setShowCustomModal(false);

    if (customCategory === 'normal') {
      await handleCustomDeliveryDirect({
        runsBatter: runNum,
        runsExtras: 0,
        extraType: 'NONE',
        reason: reasonText
      });
    } else if (customCategory === 'wide') {
      await handleCustomDeliveryDirect({
        runsBatter: 0,
        runsExtras: runNum,
        extraType: 'WIDE',
        reason: reasonText
      });
    } else if (customCategory === 'noball' || customCategory === 'noball_bat') {
      await handleCustomDeliveryDirect({
        runsBatter: runNum,
        runsExtras: 1,
        extraType: 'NO_BALL',
        reason: reasonText || 'No Ball + Runs (Off Bat)'
      });
    } else if (customCategory === 'noball_extra') {
      await handleCustomDeliveryDirect({
        runsBatter: 0,
        runsExtras: runNum,
        extraType: 'NO_BALL',
        reason: reasonText
      });
    } else if (customCategory === 'bye') {
      await handleCustomDeliveryDirect({
        runsBatter: 0,
        runsExtras: runNum,
        extraType: 'BYE',
        reason: reasonText
      });
    } else if (customCategory === 'legbye') {
      await handleCustomDeliveryDirect({
        runsBatter: 0,
        runsExtras: runNum,
        extraType: 'LEG_BYE',
        reason: reasonText
      });
    } else if (customCategory === 'penalty') {
      await handleCustomDeliveryDirect({
        runsBatter: 0,
        runsExtras: runNum,
        extraType: 'BYE',
        reason: reasonText || 'Penalty Runs'
      });
    }
    setCustomRunsReason('');
  };

  const handleCustomDeliveryDirect = async ({
    runsBatter,
    runsExtras,
    extraType,
    reason
  }: {
    runsBatter: number;
    runsExtras: number;
    extraType: string;
    reason?: string;
  }) => {
    if (isOverCompleteRef.current || isOverComplete || showBowlerModal) {
      setShowBowlerModal(true);
      return;
    }
    if (matchStatus !== 'LIVE' || isInningsBreak || isMatchEnded) return;
    if (isSubmittingDelivery) return;

    setIsSubmittingDelivery(true);
    await waitForDeliveryQueueDrain();

    const payload = {
      strikerId: striker?.id,
      nonStrikerId: nonStriker?.id,
      bowlerId: bowler?.id,
      runsBatter,
      runsExtras,
      extraType,
      wicket: false,
      fieldingPosition: selectedFieldPosition,
      reason
    };

    try {
      const res = await ScorerApi.recordDelivery(matchId, payload);
      hasRecordedNewBallRef.current = true;
      if (res && res.commentary) {
        setAiCommentary(res.commentary);
      }
      if (res?.dlsLive) setDlsLiveTelemetry(res.dlsLive);
      if (res?.checkpoint10Alert) setDlsCheckpoint10Alert(true);
      await loadLiveState(false);
      if (res.isOverComplete || res.data?.isOverComplete) {
        isOverCompleteRef.current = true;
        setIsOverComplete(true);
        if (res.matchStatus === 'LIVE' && !res.data?.isMatchCompleted) {
          setShowBowlerModal(true);
        }
      }
    } catch (err: any) {
      console.error('Custom delivery error:', err);
      const msg = err.message || 'Error recording custom delivery.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      isRecordingRef.current = false;
      setIsSubmittingDelivery(false);
    }
  };

  const handleOpenPotmModal = async () => {
    setPotmModalOpen(true);
    setIsLoadingPotm(true);
    try {
      const res = await ScorerApi.getPotmCandidates(matchId);
      const list = Array.isArray(res?.candidates) ? res.candidates : [];
      setPotmCandidates(list);
      setSelectedPotmId(res?.potmPlayerId || res?.suggestedPlayerId || list[0]?.id || '');
    } catch (_e) {
      setPotmCandidates([]);
    } finally {
      setIsLoadingPotm(false);
    }
  };

  const handleSavePotm = async () => {
    if (!selectedPotmId || isSavingPotm) return;
    setIsSavingPotm(true);
    try {
      const res = await ScorerApi.setPotm(matchId, selectedPotmId);
      if (res?.success) {
        setMatchInfo((prev: any) => prev ? { ...prev, potmPlayerId: res.potmPlayerId, playerOfTheMatch: res.potmPlayerName } : prev);
        setPotmModalOpen(false);
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to save Player of the Match.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSavingPotm(false);
    }
  };

  const confirmNextBowler = async () => {
    const resolvedBowlerId = customNextBowlerMode
      ? customNextBowlerName.trim()
      : selectedNextBowlerId;
    if (!resolvedBowlerId || isSubmittingBowler) return;

    // Guard: Do not allow bowler change if match is not live
    if (matchStatus !== 'LIVE') {
      setBowlerErrorMessage(`Match is not LIVE (current status: ${matchStatus}). Cannot change bowler.`);
      return;
    }

    setIsSubmittingBowler(true);
    setBowlerErrorMessage(null);

    try {
      await waitForDeliveryQueueDrain();
      liveStateSeqRef.current += 1;
      lastEndOverAtRef.current = Date.now();
      const res = await ScorerApi.endOver(matchId, resolvedBowlerId);
      if (!res || !res.success) {
        throw new Error(res?.message || 'Failed to appoint next bowler.');
      }

      // Optimistically update bowler to avoid visual lag
      const selectedB = bowlingSquad.find((b) => b.id === resolvedBowlerId);
      if (selectedB) {
        setBowler((prev: any) => ({
          ...prev,
          id: selectedB.id,
          name: selectedB.name,
          overs: selectedB.overs || 0,
          runs: selectedB.runs || 0,
          wickets: selectedB.wickets || 0,
          economy: selectedB.economy || 0
        }));
      } else {
        setBowler((prev: any) => ({
          ...prev,
          id: resolvedBowlerId,
          name: resolvedBowlerId,
          overs: 0,
          runs: 0,
          wickets: 0,
          economy: 0
        }));
      }

      isOverCompleteRef.current = false;
      setIsOverComplete(false);
      setShowBowlerModal(false);
      setNextBowlerSearch('');
      setCustomNextBowlerMode(false);
      setCustomNextBowlerName('');

      // Seamless background update without full page refresh
      await loadLiveState(false);
    } catch (err: any) {
      console.error('confirmNextBowler error:', err);
      setBowlerErrorMessage(err.message || 'Server rejected bowler selection.');
    } finally {
      setIsSubmittingBowler(false);
    }
  };

  const undoLastBall = async () => {
    if (isUndoing) return;
    setIsUndoing(true);
    try {
      await waitForDeliveryQueueDrain();
      const res = await ScorerApi.undoDelivery(matchId);
      await loadLiveState(false);
    } catch (err: any) {
      console.error('undoDelivery error:', err);
      const msg = err.message || 'Failed to undo last ball.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Undo Failed', msg);
    } finally {
      setIsUndoing(false);
    }
  };

  const handleStartNextInnings = async () => {
    if (isStartingNextInnings) return;
    setIsStartingNextInnings(true);
    try {
      // Transition from INNINGS_BREAK to LIVE for second innings
      await ScorerApi.startNextInnings(matchId);
      setRecentDeliveries([]);
      setLastDismissal(null);
      setAiCommentary('');
      await loadLiveState(false);
    } catch (err: any) {
      const msg = err.message || 'Failed to start 2nd innings.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsStartingNextInnings(false);
    }
  };

  const handleSwapStrike = async () => {
    if (isInningsBreak || isMatchEnded || matchStatus === 'COMPLETED' || matchStatus === 'POSTPONED') {
      const msg = matchStatus === 'POSTPONED' ? 'Match is postponed. Resume match to swap strike.' : 'Cannot swap strike right now.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Unavailable', msg);
      return;
    }
    const prevStriker = striker;
    const prevNonStriker = nonStriker;
    if (prevStriker && prevNonStriker) {
      setStriker(prevNonStriker);
      setNonStriker(prevStriker);
    }
    try {
      await waitForDeliveryQueueDrain();
      await ScorerApi.swapStrike(matchId);
      await loadLiveState(false);
    } catch (err: any) {
      if (prevStriker && prevNonStriker) {
        setStriker(prevStriker);
        setNonStriker(prevNonStriker);
      }
      const msg = err.message || 'Failed to swap strike.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    }
  };

  const handleOpenChangeBatter = (target: 'striker' | 'nonStriker') => {
    setChangeBatterTarget(target);
    setSelectedChangeBatterId('');
    setCustomChangeBatterName('');
    setIsChangeBatterDropdownOpen(false);
    setChangeBatterSearch('');
    setChangeBatterReason('REGULAR');
    setBatterSituation('');
    setShowChangeBatterModal(true);
  };

  const handleOpenInjuryBatterChange = (target: 'striker' | 'nonStriker' = 'striker') => {
    setChangeBatterTarget(target);
    setSelectedChangeBatterId('');
    setCustomChangeBatterName('');
    setIsChangeBatterDropdownOpen(false);
    setChangeBatterSearch('');
    setChangeBatterReason('INJURY');
    setBatterSituation('Batter Injured (Retired Hurt)');
    setShowChangeBatterModal(true);
  };

  const handleSubmitChangeBatter = async () => {
    if (isUpdatingBatter) return;
    let batterId = selectedChangeBatterId;
    let batterName = customChangeBatterName.trim();

    if (!batterId && !batterName) {
      const msg = 'Please select a player or enter a name.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Required', msg);
      return;
    }

    if (!batterName && batterId) {
      const f = battingSquad.find(p => p.id === batterId) || battingSubstitutes.find(p => p.id === batterId);
      if (f) batterName = f.name;
    }

    setIsUpdatingBatter(true);
    try {
      await ScorerApi.changeBatter(matchId, {
        target: changeBatterTarget,
        newBatterId: batterId,
        newBatterName: batterName,
        reason: changeBatterReason,
        situation: batterSituation.trim() || (changeBatterReason === 'INJURY' ? 'Batter Injured (Retired Hurt)' : 'Regular Change')
      });
      setShowChangeBatterModal(false);
      await loadLiveState(false);
    } catch (err: any) {
      const msg = err.message || 'Failed to change batter.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsUpdatingBatter(false);
    }
  };

  const handleOpenChangeBowler = () => {
    setSelectedChangeBowlerId('');
    setCustomChangeBowlerName('');
    setIsChangeBowlerDropdownOpen(false);
    setChangeBowlerSearch('');
    const isMid = balls % 6 > 0;
    setChangeBowlerReason(isMid ? 'INJURY' : 'TACTICAL');
    setBowlerSituation(isMid ? 'Bowler Injured' : 'Tactical Change');
    setIsSituationDropdownOpen(false);
    setIsSuspendingCurrentBowler(false);
    setShowChangeBowlerModal(true);
  };

  const handleOpenInjuryBowlerChange = () => {
    setSelectedChangeBowlerId('');
    setCustomChangeBowlerName('');
    setIsChangeBowlerDropdownOpen(false);
    setChangeBowlerSearch('');
    setChangeBowlerReason('INJURY');
    setBowlerSituation('Bowler Injured');
    setIsSituationDropdownOpen(false);
    setIsSuspendingCurrentBowler(false);
    setShowChangeBowlerModal(true);
  };

  const handleSubmitChangeBowler = async () => {
    if (isUpdatingBowler) return;
    let bwlId = selectedChangeBowlerId;
    let bwlName = customChangeBowlerName.trim();

    if (!bwlId && !bwlName) {
      const msg = 'Please select a bowler from the squad or enter a bowler name.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Selection Required', msg);
      return;
    }

    if (!bwlName && bwlId) {
      const f = bowlingSquad.find(p => p.id === bwlId);
      if (f) bwlName = f.name;
    }

    const allowChain = Boolean(tournamentRules?.allow_chain_over);
    const isPrevOverSelected = !allowChain && Boolean(previousBowlerId) && bwlId === previousBowlerId;
    if (isPrevOverSelected) {
      const msg = 'Bowler who bowled the previous over cannot bowl consecutive overs (Chain Over is disabled for this tournament).';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Ineligible Bowler', msg);
      return;
    }

    const oldBwlName = bowler?.name || 'Previous Bowler';
    const oldBwlBalls = Number(bowler?.balls || 0);
    const oldBwlOvers = `${Math.floor(oldBwlBalls / 6)}.${oldBwlBalls % 6}`;
    const ballsInCurrentOver = balls % 6;
    const remainingBalls = ballsInCurrentOver > 0 ? (6 - ballsInCurrentOver) : 6;
    const nextBallNum = ballsInCurrentOver + 1;
    const currOverNum = Math.floor(balls / 6) + 1;
    const reasonTag = bowlerSituation.trim() || changeBowlerReason || 'Bowler Injured';

    setIsUpdatingBowler(true);
    try {
      const res = await ScorerApi.changeBowler(matchId, {
        newBowlerId: bwlId,
        newBowlerName: bwlName,
        reason: changeBowlerReason,
        situation: bowlerSituation.trim() || changeBowlerReason,
        suspendCurrentBowler: isSuspendingCurrentBowler
      });
      if (res && res.bowler) {
        setBowler(res.bowler);
      } else if (bwlName) {
        setBowler((prev: any) => ({ ...prev, name: bwlName, id: bwlId || prev?.id }));
      }
      setShowChangeBowlerModal(false);
      await loadLiveState(false);

      setBowlerSubstitutedData({
        oldBowlerName: oldBwlName,
        newBowlerName: bwlName || 'New Bowler',
        reason: reasonTag,
        ballsBowledByOldBowler: ballsInCurrentOver,
        oversBowledByOldBowler: oldBwlOvers,
        remainingBallsInOver: remainingBalls,
        currentOverNumber: currOverNum,
        ballToBowlNext: nextBallNum
      });
      setShowBowlerSubstitutedModal(true);
    } catch (err: any) {
      const msg = err.message || 'Failed to change bowler.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsUpdatingBowler(false);
    }
  };

  const handleSelectFieldPosition = async (pos: string) => {
    setSelectedFieldPosition(pos);
    try {
      const res = await ScorerApi.getFieldingCommentary(matchId, {
        fieldingPosition: pos
      });
      if (res && res.commentary) {
        setAiCommentary(res.commentary);
      }
      if (res?.dlsLive) setDlsLiveTelemetry(res.dlsLive);
      if (res?.checkpoint10Alert) setDlsCheckpoint10Alert(true);
    } catch (e: any) {
      setAiCommentary(`Fielder stationed at ${pos} is covering the scoring zone.`);
    }
  };

  const confirmEndInnings = async () => {
    setShowEndModal(true);
  };

  const handleEndInningsSubmit = async () => {
    setShowEndModal(false);
    try {
      await ScorerApi.endInnings(matchId);
      await loadLiveState(false);
    } catch (err: any) {
      console.warn('End innings API note:', err.message);
    }
    navigate('Scorecard', { matchId });
  };

  // --- REVISED OVERS & TARGET HANDLER ---
  const handleRevisedOversSubmit = async () => {
    const oversNum = parseInt(revisedOversInput, 10);
    const targetNum = revisedTargetInput.trim() ? parseInt(revisedTargetInput, 10) : undefined;
    if (isNaN(oversNum) || oversNum <= 0) {
      const msg = 'Please enter a valid number of overs.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Invalid Overs', msg);
      return;
    }

    setIsSubmittingRevised(true);
    try {
      await ScorerApi.setRevisedOvers(matchId, {
        totalOvers: oversNum,
        revisedTarget: targetNum,
        comments: revisedCommentsInput.trim()
      });
      setShowRevisedOversModal(false);
      await loadLiveState(false);
      const okMsg = 'Revised overs and match details updated successfully!';
      Platform.OS === 'web' ? window.alert(okMsg) : Alert.alert('Success', okMsg);
    } catch (err: any) {
      const msg = err.message || 'Failed to update revised overs.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingRevised(false);
    }
  };

  // --- PLAYING XI EDIT WORKFLOW HANDLERS ---
  const openPlayingXIModal = () => {
    setPlayingXIStep(1);
    setPlayingXITeam('A');
    const existing = (matchInfo?.teamAPlayingXI && matchInfo.teamAPlayingXI.length > 0)
      ? matchInfo.teamAPlayingXI
      : battingSquad.map((p: any) => p.id);
    setSelectedPlayingXI(existing.slice(0, 11));
    setShowPlayingXIModal(true);
  };

  const handlePlayingXITeamProceed = () => {
    const isTeamA = playingXITeam === 'A';
    const targetSquad = isTeamA ? battingSquad : bowlingSquad;
    const existingXI = isTeamA
      ? (matchInfo?.teamAPlayingXI?.length ? matchInfo.teamAPlayingXI : targetSquad.map(p => p.id))
      : (matchInfo?.teamBPlayingXI?.length ? matchInfo.teamBPlayingXI : targetSquad.map(p => p.id));
    setSelectedPlayingXI(existingXI.slice(0, 11));
    setPlayingXIStep(2);
  };

  const handlePlayingXIToggle = (playerId: string, isLocked: boolean) => {
    if (isLocked) {
      const lockMsg = 'This player has already batted or bowled in this match and cannot be replaced.';
      Platform.OS === 'web' ? window.alert(lockMsg) : Alert.alert('Player Locked', lockMsg);
      return;
    }
    if (selectedPlayingXI.includes(playerId)) {
      setSelectedPlayingXI(prev => prev.filter(id => id !== playerId));
    } else {
      if (selectedPlayingXI.length >= 11) {
        const fullMsg = 'Maximum 11 players can be selected in Playing XI.';
        Platform.OS === 'web' ? window.alert(fullMsg) : Alert.alert('Limit Reached', fullMsg);
        return;
      }
      setSelectedPlayingXI(prev => [...prev, playerId]);
    }
  };

  const handlePlayingXISubmit = async () => {
    if (selectedPlayingXI.length !== 11) {
      const countMsg = `Please select exactly 11 players (currently selected: ${selectedPlayingXI.length}).`;
      Platform.OS === 'web' ? window.alert(countMsg) : Alert.alert('Selection Incomplete', countMsg);
      return;
    }
    setIsSubmittingPlayingXI(true);
    try {
      const targetTeamId = playingXITeam === 'A' ? matchInfo?.teamAId : matchInfo?.teamBId;
      await ScorerApi.editPlayingXI(matchId, {
        teamId: targetTeamId,
        playingXI: selectedPlayingXI
      });
      setShowPlayingXIModal(false);
      await loadLiveState(false);
      const succMsg = 'Playing XI updated successfully!';
      Platform.OS === 'web' ? window.alert(succMsg) : Alert.alert('Success', succMsg);
    } catch (err: any) {
      const msg = err.message || 'Failed to update Playing XI.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingPlayingXI(false);
    }
  };

  // --- END MATCH & SUPER OVER HANDLERS ---
  const handleStartSuperOver = async () => {
    setIsSubmittingEndMatch(true);
    try {
      const battingId = superOverBattingTeam || matchInfo?.teamAId;
      const bowlingId = battingId === matchInfo?.teamAId ? matchInfo?.teamBId : matchInfo?.teamAId;
      await ScorerApi.startSuperOver(matchId, {
        battingTeamId: battingId,
        bowlingTeamId: bowlingId
      });
      setShowEndMatchModal(false);
      await loadLiveState(false);
      const soMsg = 'T20 Super Over initiated! 1 Over per side.';
      Platform.OS === 'web' ? window.alert(soMsg) : Alert.alert('Super Over Started', soMsg);
    } catch (err: any) {
      const msg = err.message || 'Failed to start Super Over.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingEndMatch(false);
    }
  };

  const handleEndMatchSubmit = async () => {
    if (isSubmittingEndMatch || matchInfo?.status === 'COMPLETED') return;
    if (endMatchResult === 'TIE' && isSuperOverSelected) {
      return handleStartSuperOver();
    }
    setIsSubmittingEndMatch(true);
    try {
      let summary = '';
      let resolvedWinnerId = 'TIE';
      if (endMatchResult === 'WIN') {
        const wTeamName = winnerTeamId === matchInfo?.teamAId ? matchInfo?.teamA : matchInfo?.teamB;
        summary = isWalkover ? `${wTeamName} won by Walkover` : `${wTeamName} won the match`;
        resolvedWinnerId = winnerTeamId;
      } else if (endMatchResult === 'NO_RESULT') {
        summary = 'No Result';
        resolvedWinnerId = 'NO_RESULT';
      } else if (endMatchResult === 'ABANDONED') {
        summary = 'Match Abandoned';
        resolvedWinnerId = 'ABANDONED';
      } else {
        summary = 'Match Tied';
        resolvedWinnerId = 'TIE';
      }
      const forfeitedId = isWalkover && endMatchResult === 'WIN'
        ? (winnerTeamId === matchInfo?.teamAId ? matchInfo?.teamBId : matchInfo?.teamAId)
        : null;
      const endRes = await ScorerApi.endMatch(matchId, {
        resultType: endMatchResult,
        resultText: summary,
        playerOfMatch: playerOfMatchInput.trim(),
        winnerId: resolvedWinnerId,
        isWalkover: endMatchResult === 'WIN' ? isWalkover : false,
        walkoverForfeitedTeamId: forfeitedId,
        bonusPointWinner: endMatchResult === 'WIN' && !isWalkover ? bonusPointWinner : false,
        bonusPointLoserPenalty: endMatchResult === 'WIN' && !isWalkover ? bonusPointLoserPenalty : false
      });
      setShowEndMatchModal(false);
      await loadLiveState(false);
      const prog = endRes?.tournamentProgression || endRes?.data?.tournamentProgression;
      if (prog?.unresolved_ties?.length) {
        const tieMsg = 'Match completed & standings updated. Unresolved qualification tie flagged for Admin resolution.';
        Platform.OS === 'web' ? window.alert(tieMsg) : Alert.alert('Match Completed', tieMsg);
      } else if (prog?.advanced && prog?.created_count) {
        const advMsg = `Match completed & standings updated. ${prog.created_count} next-round fixture(s) generated automatically.`;
        Platform.OS === 'web' ? window.alert(advMsg) : Alert.alert('Tournament Advanced', advMsg);
      }
      navigate('Scorecard', { matchId });
    } catch (err: any) {
      const msg = err.message || 'Failed to end match.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingEndMatch(false);
    }
  };

  // --- 1. BREAKS HANDLER ---
  const handleAddBreakSubmit = async () => {
    setIsSubmittingBreak(true);
    try {
      const finalBreakType = customBreakTypeInput.trim() || breakType || 'Tea break';
      const breakPayload = {
        type: finalBreakType,
        startTime: breakStartTime || new Date().toLocaleTimeString(),
        endTime: breakEndTime || '',
        duration: breakDuration || '5',
        comments: finalBreakType,
        excludeBatsmanTime
      };
      await ScorerApi.addBreak(matchId, breakPayload);
      setCurrentBreak(breakPayload);
      setShowBreaksModal(false);
      await loadLiveState(false);
      const msg = `Break (${finalBreakType}) recorded successfully.`;
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Success', msg);
    } catch (err: any) {
      const msg = err.message || 'Failed to save break.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingBreak(false);
    }
  };

  // --- 4. DECLARE INNINGS HANDLER ---
  const handleDeclareInningsSubmit = async () => {
    setIsSubmittingDeclare(true);
    try {
      await ScorerApi.declareInnings(matchId);
      setShowDeclareModal(false);
      await loadLiveState(false);
      const msg = 'Innings declared successfully.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Declared', msg);
    } catch (err: any) {
      const msg = err.message || 'Failed to declare innings.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingDeclare(false);
    }
  };

  // --- 5. MATCH TIMES HANDLER ---
  const handleUpdateMatchTimesSubmit = async () => {
    setIsSubmittingMatchTimes(true);
    try {
      await ScorerApi.updateMatchTimes(matchId, {
        date: matchStartDate,
        startTime: matchStartTimeInput,
        endTime: matchEndTimeInput
      });
      setShowMatchTimesModal(false);
      await loadLiveState(false);
      const msg = 'Match start and end times updated successfully.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Success', msg);
    } catch (err: any) {
      const msg = err.message || 'Failed to update match times.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingMatchTimes(false);
    }
  };

  // --- 6. PENALTY POINTS HANDLER ---
  const handleAddPenaltySubmit = async () => {
    setIsSubmittingPenalty(true);
    try {
      const pts = parseInt(penaltyPointsInput, 10) || 5;
      const targetTeamName = penaltyTargetTeam === 'B'
        ? (matchInfo?.teamB || 'Team B')
        : (matchInfo?.teamA || 'Team A');
      const targetTeamId = (penaltyTargetTeam === 'B'
        ? matchInfo?.teamBId
        : matchInfo?.teamAId) || undefined;

      const finalReason = customPenaltyReason.trim()
        ? customPenaltyReason.trim()
        : penaltyReason;

      await ScorerApi.addPenalty(matchId, {
        points: pts,
        type: penaltyType,
        reason: finalReason,
        targetTeamName,
        targetTeamId
      });
      setShowPenaltyModal(false);
      setCustomPenaltyReason('');
      setIsPenaltyReasonDropdownOpen(false);
      await loadLiveState(false);
      const msg = `${pts} Penalty points awarded against ${targetTeamName}.\n\nOfficial notice has been delivered to ${targetTeamName}'s Team Inbox & Dashboard.`;
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Penalty Awarded', msg);
    } catch (err: any) {
      const msg = err.message || 'Failed to award penalty.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingPenalty(false);
    }
  };

  // --- 7. OTHER WICKETS HANDLER ---
  const handleRecordOtherWicketSubmit = async () => {
    if (!otherWicketPlayerId) {
      const msg = 'Please select the player for other wicket.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Player Required', msg);
      return;
    }
    setIsSubmittingOtherWicket(true);
    try {
      await ScorerApi.recordOtherWicket(matchId, {
        playerId: otherWicketPlayerId,
        wicketType: otherWicketType,
        comments: otherWicketComments,
        replacementBatterId: otherWicketReplacementId
      });
      setShowOtherWicketModal(false);
      await loadLiveState(false);
      const msg = `${otherWicketType.replace(/_/g, ' ')} recorded successfully.`;
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Success', msg);
    } catch (err: any) {
      const msg = err.message || 'Failed to record other wicket.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingOtherWicket(false);
    }
  };

  // --- 8. CHANGE BALL HANDLER ---
  const handleRecordBallChangeSubmit = async () => {
    setIsSubmittingBallChange(true);
    try {
      await ScorerApi.recordBallChange(matchId, {
        ballType: ballTypeChoice,
        over: ballChangeOver,
        time: new Date().toLocaleTimeString(),
        comments: ballChangeComments
      });
      setShowChangeBallModal(false);
      await loadLiveState(false);
      const msg = `Ball change to ${ballTypeChoice} recorded successfully.`;
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Success', msg);
    } catch (err: any) {
      const msg = err.message || 'Failed to record ball change.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingBallChange(false);
    }
  };

  // --- 8b. POSTPONE / RESUME MATCH HANDLERS ---
  const handlePostponeMatch = async () => {
    const finalReason = postponeCustomReason.trim() ? postponeCustomReason.trim() : postponeReason;
    if (!finalReason) {
      const msg = 'Please choose or enter a reason for postponement.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Reason Required', msg);
      return;
    }

    const today = new Date().toISOString().split('T')[0];
    if (rescheduledDateInput) {
      if (rescheduledDateInput < today) {
        const msg = 'Reschedule date cannot be in the past. Please select today or a future date.';
        Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Invalid Date', msg);
        return;
      }
      if (rescheduledDateInput === today && rescheduledTimeInput && isTimeInPastToday(rescheduledTimeInput)) {
        const msg = 'Reschedule time has already passed for today. Please select a future time.';
        Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Invalid Time', msg);
        return;
      }
    }

    // Determine current match situation at postponement
    const oversCompleted = Math.floor(balls / 6);
    const ballsInOver = balls % 6;
    const oversStr = `${oversCompleted}.${ballsInOver}`;
    const totalMatchOvers = matchInfo?.overs || 20;
    const currentInnNum = matchInfo?.currentInningsNumber || 1;
    const currentBattingTeam = (currentInnNum === 2)
      ? (matchInfo?.teamB?.name || matchInfo?.teamBName || 'Team B')
      : (matchInfo?.teamA?.name || matchInfo?.teamAName || 'Team A');

    const hasPlayStarted = balls > 0 || runs > 0 || wickets > 0 || (allInningsList && allInningsList.length > 1);

    const postponedStage = hasPlayStarted ? 'IN_PLAY' : 'BEFORE_START';
    const scoreDisplay = hasPlayStarted
      ? `${currentBattingTeam}: ${runs}/${wickets} (${oversStr}/${totalMatchOvers} Ov) - Innings ${currentInnNum}`
      : 'Postponed before match start (0 overs bowled / Toss pending)';

    setIsSubmittingPostpone(true);
    try {
      await ScorerApi.postponeMatch(matchId, {
        reason: finalReason,
        notes: postponeNotes.trim(),
        rescheduledDate: rescheduledDateInput.trim(),
        rescheduledTime: rescheduledTimeInput.trim(),
        postponedStage,
        postponedScoreDisplay: scoreDisplay,
        runsAtPostpone: runs,
        wicketsAtPostpone: wickets,
        oversAtPostpone: oversStr,
        battingTeamAtPostpone: currentBattingTeam,
        inningsAtPostpone: currentInnNum
      });
      setShowPostponeModal(false);
      setIsPostponeReasonDropdownOpen(false);
      setPostponeCustomReason('');
      setPostponeNotes('');
      setRescheduledDateInput('');
      setRescheduledTimeInput('');
      await loadLiveState(false);
      const msg = `Match has been successfully POSTPONED.\n\nReason: ${finalReason}\nSituation: ${scoreDisplay}\n\nScoring is now frozen. You or another official can resume the match at any time using "Resume Match".`;
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Match Postponed', msg);
    } catch (err: any) {
      const msg = err.message || 'Failed to postpone match.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingPostpone(false);
    }
  };

  const handleResumeMatch = async () => {
    const executeResume = async () => {
      try {
        await ScorerApi.resumeMatch(matchId);
        await loadLiveState(false);
        const msg = 'Match has been successfully RESUMED to LIVE status. Scoring controls are now active.';
        Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Match Resumed', msg);
      } catch (err: any) {
        const msg = err.message || 'Failed to resume match.';
        Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm('Are you sure you want to resume this postponed match to LIVE status? Scoring will be enabled immediately.')) {
        await executeResume();
      }
    } else {
      Alert.alert(
        'Resume Match to LIVE',
        'Are you sure you want to resume this postponed match? Delivery entry and live match actions will be re-enabled.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Resume Match', onPress: () => { executeResume(); } }
        ]
      );
    }
  };

  // --- 9. UMPIRE ASSESSMENT HANDLER ---
  const handleSaveUmpireAssessmentSubmit = async () => {
    setIsSubmittingUmpire(true);
    try {
      const finalU1 = (umpire1Name && umpire1Name.trim()) ? umpire1Name.trim() : (scheduledUmpire1 || 'Official Umpire 1');
      const finalU2 = (umpire2Name && umpire2Name.trim()) ? umpire2Name.trim() : (scheduledUmpire2 || 'Official Umpire 2');

      await ScorerApi.saveUmpireAssessment(matchId, {
        umpire1: finalU1,
        rating1: parseInt(umpire1Rating, 10) || 8,
        umpire2: finalU2,
        rating2: parseInt(umpire2Rating, 10) || 8,
        pitchReport: pitchReportInput,
        comments: umpireCommentsInput
      });
      setShowUmpireModal(false);
      setIsUmpire1DropdownOpen(false);
      setIsUmpire2DropdownOpen(false);
      await loadLiveState(false);
      const msg = `Umpire assessment recorded successfully for ${finalU1} and ${finalU2}.`;
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Success', msg);
    } catch (err: any) {
      const msg = err.message || 'Failed to save umpire assessment.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingUmpire(false);
    }
  };

  // --- 9b. CHANGE TEAM SUBMIT (Before First Ball) ---
  const handleChangeTeamSubmit = async () => {
    if (balls > 0) {
      const msg = 'Change team is applicable only before the first ball of the match is started in the Scoring App.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Not Allowed', msg);
      return;
    }
    const bTeamId = changeTeamBattingTeamId || matchInfo.battingTeamId || matchInfo.teamAId;
    if (!changeTeamStrikerId || !changeTeamNonStrikerId || !changeTeamBowlerId) {
      const msg = 'Please choose Striker, Non-Striker, and Bowler to proceed.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Required Fields', msg);
      return;
    }
    if (changeTeamStrikerId === changeTeamNonStrikerId) {
      const msg = 'Striker and Non-Striker cannot be the same player.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Invalid Selection', msg);
      return;
    }

    setIsSubmittingChangeTeam(true);
    try {
      await ScorerApi.changeTeamBeforeStart(matchId, {
        battingTeamId: bTeamId,
        strikerId: changeTeamStrikerId,
        nonStrikerId: changeTeamNonStrikerId,
        bowlerId: changeTeamBowlerId
      });
      setShowChangeTeamModal(false);
      await loadLiveState(false);
      const msg = 'Teams and opening batsmen & bowler updated successfully!';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Success', msg);
    } catch (err: any) {
      const msg = err.message || 'Failed to change team.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingChangeTeam(false);
    }
  };

  // --- 10. UNDO LAST DELIVERY HANDLER (Edit Mode) ---
  const handleUndoLastDelivery = async () => {
    const lastDel = recentDeliveries && recentDeliveries.length > 0 ? recentDeliveries[0] : null;
    setIsUndoingDelivery(true);
    try {
      setShowMilestoneModal(false);
      setActiveMilestone(null);
      hasRecordedNewBallRef.current = false;
      const res = await ScorerApi.undoDelivery(matchId);
      await loadLiveState(false);

      if (recentDeliveries && recentDeliveries.length > 1) {
        initialDeliveryIdRef.current = String(recentDeliveries[1].id || `${recentDeliveries[1].ball || '0'}`);
      } else {
        initialDeliveryIdRef.current = null;
      }

      // Identify the reversed ball details (Ball number, runs, extras, wickets)
      const ballNum = res?.reversedDelivery?.ball || lastDel?.ball || (lastDel?.overNumber !== undefined ? `${lastDel.overNumber}.${lastDel.ballNumber}` : 'Last Ball');
      const totalRuns = res?.reversedDelivery?.totalRuns !== undefined
        ? res.reversedDelivery.totalRuns
        : (lastDel ? (Number(lastDel.runsBatter || lastDel.runs || 0) + Number(lastDel.runsExtras || 0)) : 0);
      const isWicket = res?.reversedDelivery?.wicket !== undefined ? res.reversedDelivery.wicket : Boolean(lastDel?.wicket);
      const wktType = res?.reversedDelivery?.wicketType || lastDel?.wicketType || (lastDel?.wicket?.type ? lastDel.wicket.type : 'Wicket');
      const extra = res?.reversedDelivery?.extraType || lastDel?.extraType || (lastDel?.extra ? lastDel.extra : null);

      let actionDesc = `${totalRuns} run${totalRuns !== 1 ? 's' : ''}`;
      if (extra && extra !== 'NONE') {
        actionDesc += ` (${extra})`;
      }
      if (isWicket) {
        actionDesc += ` + WICKET (${wktType})`;
      }

      const msg = `Ball ${ballNum} Successfully Undone!\n\nReversed: ${actionDesc}\nMatch score, overs & player statistics restored.`;
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Undo Delivery Success', msg);
    } catch (err: any) {
      const msg = err.message || 'Failed to undo last delivery.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsUndoingDelivery(false);
    }
  };

  // --- RETROACTIVE DIRECT DELIVERY EDIT HANDLERS (Edit Mode) ---
  const handleOpenEditDelivery = (del: any) => {
    setEditingDelivery(del);
    setEditRunsInput(typeof del.runsBatter === 'number' ? del.runsBatter : (typeof del.runs === 'number' ? del.runs : 0));
    setEditExtraType(del.extraType || (del.extra ? del.extra : 'NONE'));
    setEditWicket(Boolean(del.wicket));
    setEditWicketType(del.wicketType || 'BOWLED');
    setEditShotZone(del.shotZone || del.shot_zone || 'Cover');
    setEditFielderName(del.fielderName || del.fielder_name || '');
    setEditDismissedPlayer(del.dismissedPlayerId && del.dismissedPlayerId === del.nonStrikerId ? 'NON_STRIKER' : 'STRIKER');
    setShowEditDeliveryModal(true);
  };

  const handleSaveDeliveryEdit = async () => {
    if (!editingDelivery) return;
    setIsSubmittingEditDelivery(true);
    try {
      let rBat = 0;
      let rExt = 0;
      if (editExtraType === 'WIDE') {
        rBat = 0;
        rExt = editRunsInput > 0 ? editRunsInput : 1;
      } else if (editExtraType === 'NO_BALL') {
        rBat = editRunsInput;
        rExt = 1;
      } else if (editExtraType === 'BYE' || editExtraType === 'LEG_BYE') {
        rBat = 0;
        rExt = editRunsInput;
      } else {
        rBat = editRunsInput;
        rExt = 0;
      }

      const dismissedId = editWicket ? (
        editDismissedPlayer === 'NON_STRIKER'
          ? (editingDelivery.nonStrikerId || nonStriker?.id)
          : (editingDelivery.strikerId || striker?.id)
      ) : null;

      const payload = {
        runsBatter: rBat,
        runsExtras: rExt,
        extraType: editExtraType,
        wicket: editWicket,
        wicketType: editWicket ? editWicketType : null,
        shotZone: editShotZone,
        fielderName: editFielderName.trim() || null,
        dismissedPlayerId: dismissedId
      };
      await ScorerApi.editDelivery(matchId, editingDelivery.id, payload);

      const isWkt = Boolean(payload.wicket);
      const isWd = payload.extraType === 'WIDE';
      const isNb = payload.extraType === 'NO_BALL';
      const textVal = isWkt ? 'W' : (isWd ? 'WD' : (isNb ? 'NB' : (payload.runsBatter + (payload.runsExtras || 0))));

      const updatedDel = {
        ...editingDelivery,
        runs: payload.runsBatter,
        runsBatter: payload.runsBatter,
        runsExtras: payload.runsExtras,
        totalRuns: payload.runsBatter + (payload.runsExtras || 0),
        wicket: isWkt,
        wicketType: payload.wicket ? payload.wicketType : null,
        wicket_type: payload.wicket ? payload.wicketType : null,
        extraType: payload.extraType,
        extra_type: payload.extraType,
        extra: payload.extraType !== 'NONE' ? payload.extraType : null,
        shotZone: payload.shotZone,
        shot_zone: payload.shotZone,
        fielderName: payload.fielderName,
        dismissedPlayerId: payload.dismissedPlayerId,
        text: textVal
      };

      setRecentDeliveries(prev => prev.map(item => (item.id === editingDelivery.id ? updatedDel : item)));
      setShowEditDeliveryModal(false);
      setEditingDelivery(null);
      await loadLiveState(false);
      setInspectingDelivery(updatedDel);
    } catch (err: any) {
      const msg = err.message || 'Failed to update delivery.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Error', msg);
    } finally {
      setIsSubmittingEditDelivery(false);
    }
  };

  const handleSyncOfflineQueue = async () => {
    try {
      const res = await ScorerApi.syncOfflineDeliveries();
      if (ScorerApi.getOfflineQueueCount) {
        setOfflineQueueCount(ScorerApi.getOfflineQueueCount());
      }
      await loadLiveState(false);
      const msg = `Synced ${res.synced} deliveries from offline queue! Remaining: ${res.remaining}`;
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Offline Sync', msg);
    } catch (err: any) {
      const msg = err.message || 'Error syncing offline deliveries.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Sync Error', msg);
    }
  };

  // Initial Full Screen Loading (Only on first load)
  if (isInitialLoading) {
    return <CricketLoader />;
  }

  // Error Screen with Retry
  if (apiError || !matchInfo) {
    return (
      <View style={[styles.container, styles.centerBox]}>
        <View style={styles.errorCard}>
          <Text style={styles.errorTitle}>⚠️ Live Scoring Connection Failed</Text>
          <Text style={styles.errorMessage}>{apiError || 'Match record not found in MongoDB database.'}</Text>
          <View style={styles.errorBtnRow}>
            <TouchableOpacity style={styles.retryBtn} onPress={() => loadLiveState(true)}>
              <Text style={styles.retryBtnText}>Retry Connection</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.backDashboardBtn} onPress={() => navigate('Dashboard')}>
              <Text style={styles.backDashboardBtnText}>Back to Dashboard</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  // Unique, deduplicated available incoming batters (plain computation, no hook call after early returns)
  const seenBatterNames = new Set<string>();
  const seenBatterIds = new Set<string>();
  const strikerName = (striker?.name || '').trim().toLowerCase();
  const nonStrikerName = (nonStriker?.name || '').trim().toLowerCase();

  const rawAvailableList: any[] = [];
  (battingSquad || []).forEach((p) => {
    if (!p || !p.name) return;
    const cleanName = p.name.trim().toLowerCase();
    // Exclude current striker and non-striker
    if (p.id === striker?.id || p.id === nonStriker?.id) return;
    if (cleanName === strikerName || cleanName === nonStrikerName) return;
    // Exclude already dismissed batters
    if (p.is_out || dismissedBatters.includes(p.id) || dismissedBatters.includes(cleanName)) return;
    // Deduplicate: each player appears exactly once
    if (seenBatterNames.has(cleanName) || seenBatterIds.has(p.id)) return;
    seenBatterNames.add(cleanName);
    seenBatterIds.add(p.id);
    rawAvailableList.push(p);
  });

  const availableSquad = batterSearchQuery.trim()
    ? rawAvailableList.filter((p) => {
      const q = batterSearchQuery.trim().toLowerCase();
      return p.name.toLowerCase().includes(q) || (p.role && p.role.toLowerCase().includes(q));
    })
    : rawAvailableList;

  const rawAvailableSubsList: any[] = [];
  (battingSubstitutes || []).forEach((p) => {
    if (!p || !p.name) return;
    const cleanName = p.name.trim().toLowerCase();
    if (p.id === striker?.id || p.id === nonStriker?.id) return;
    if (cleanName === strikerName || cleanName === nonStrikerName) return;
    if (p.is_out || dismissedBatters.includes(p.id) || dismissedBatters.includes(cleanName)) return;
    if (seenBatterNames.has(cleanName) || seenBatterIds.has(p.id)) return;
    seenBatterNames.add(cleanName);
    seenBatterIds.add(p.id);
    rawAvailableSubsList.push({ ...p, is_substitute: true });
  });

  const availableSubstitutes = batterSearchQuery.trim()
    ? rawAvailableSubsList.filter((p) => {
      const q = batterSearchQuery.trim().toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        (p.role && p.role.toLowerCase().includes(q)) ||
        'substitute'.includes(q)
      );
    })
    : rawAvailableSubsList;

  const allAvailableBatters = [...rawAvailableList, ...rawAvailableSubsList];
  const selectedBatterObj = allAvailableBatters.find((p) => p.id === selectedNextBatterId);

  const batterChangePool = changeBatterReason === 'INJURY' ? allAvailableBatters : rawAvailableList;
  const changeBatterAvailableSquad = changeBatterSearch.trim()
    ? batterChangePool.filter((p) => {
      const q = changeBatterSearch.trim().toLowerCase();
      return p.name.toLowerCase().includes(q) || (p.role && p.role.toLowerCase().includes(q));
    })
    : batterChangePool;

  const selectedChangeBatterObj = allAvailableBatters.find((p) => p.id === selectedChangeBatterId);

  const filteredChangeBowlerSquad = sortBowlersByRole(
    changeBowlerSearch.trim()
      ? (bowlingSquad || []).filter((p) => {
        const q = changeBowlerSearch.trim().toLowerCase();
        return p.name.toLowerCase().includes(q) || (p.role && p.role.toLowerCase().includes(q));
      })
      : (bowlingSquad || [])
  );

  const selectedChangeBowlerObj = (bowlingSquad || []).find((p) => p.id === selectedChangeBowlerId);

  const currentInningsNum = matchInfo?.currentInningsNumber || 1;
  const currentBattingTeam = (currentInningsNum === 2)
    ? (matchInfo?.teamB || 'Team B')
    : (matchInfo?.battingTeam || matchInfo?.teamA || 'Team A');

  const currentBowlingTeam = (currentInningsNum === 2)
    ? (matchInfo?.teamA || 'Team A')
    : (matchInfo?.bowlingTeam || matchInfo?.teamB || 'Team B');

  // Dynamically resolve active fielding squad based on current innings (Swaps automatically in 2nd innings)
  const activeFieldingSquad = (() => {
    const isSecondInn = currentInningsNum === 2;

    // In 2nd innings, bowling team is Team A. In 1st innings, bowling team is Team B.
    const fallbackList = isSecondInn
      ? (matchInfo?.teamAPlayingXI?.length ? matchInfo.teamAPlayingXI : (matchInfo?.teamAPlayers || []))
      : (matchInfo?.teamBPlayingXI?.length ? matchInfo.teamBPlayingXI : (matchInfo?.teamBPlayers || []));

    let squad: any[] = (bowlingSquad && bowlingSquad.length > 0) ? [...bowlingSquad] : [];

    if (squad.length === 0 && fallbackList.length > 0) {
      squad = fallbackList.map((p: any, idx: number) => {
        if (typeof p === 'string') return { id: p, name: p, role: 'FIELDER' };
        return {
          id: p.id || `fld-${idx}`,
          name: p.name || p.player_name || `Player ${idx + 1}`,
          role: p.role || 'FIELDER'
        };
      });
    }

    // Deduplicate
    const seen = new Set<string>();
    const result: any[] = [];
    squad.forEach((p: any) => {
      if (!p || !p.name) return;
      const key = (p.name || '').trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(p);
      }
    });

    return result;
  })();

  // Unique, deduplicated fielding squad (for fielder dropdown)
  const rawFielderList = activeFieldingSquad;

  const filteredFielders = fielderSearchQuery.trim()
    ? rawFielderList.filter((f) => {
      const q = fielderSearchQuery.trim().toLowerCase();
      return f.name.toLowerCase().includes(q) || (f.role && f.role.toLowerCase().includes(q));
    })
    : rawFielderList;

  const selectedFielderObj = rawFielderList.find((f) => f.id === selectedFielderId);

  return (
    <View style={styles.container}>
      {/* 1. SCORER SLIDE MENU DRAWER (Exact 11 Items from Manual) */}
      <Modal
        visible={showSideDrawer}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSideDrawer(false)}
      >
        <View style={styles.drawerOverlay}>
          <TouchableOpacity
            style={styles.drawerBackdrop}
            activeOpacity={1}
            onPress={() => setShowSideDrawer(false)}
          />
          <View style={styles.drawerContainer}>
            <View style={styles.drawerHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <View style={styles.sidebarAvatar}>
                  <Text style={styles.sidebarAvatarText}>{scorerInitials}</Text>
                </View>
                <View style={{ marginLeft: 10, flex: 1 }}>
                  <Text style={styles.drawerTitle} numberOfLines={1}>{scorerName}</Text>
                  <Text style={styles.drawerSubtitle} numberOfLines={1}>OFFICIAL SCORER</Text>
                  <View style={[styles.sidebarOfficialPill, { marginTop: 2 }]}>
                    <Text style={styles.sidebarOfficialPillText} numberOfLines={1}>{scorerCertLevel.toUpperCase()}</Text>
                  </View>
                </View>
              </View>
              <TouchableOpacity
                style={styles.drawerCloseBtn}
                onPress={() => setShowSideDrawer(false)}
                activeOpacity={0.7}
              >
                <Text style={styles.drawerCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.drawerMenuScroll} showsVerticalScrollIndicator={false}>
              {/* 0. Return to Matches Dashboard */}
              <TouchableOpacity
                style={[styles.drawerMenuItem, { backgroundColor: '#ecfdf5', borderColor: '#10b981' }]}
                onPress={() => {
                  setShowSideDrawer(false);
                  navigate('Dashboard');
                }}
                activeOpacity={0.7}
              >
                <View style={[styles.drawerMenuIconBox, { backgroundColor: '#059669', borderColor: '#047857' }]}>
                  <Text style={[styles.drawerMenuIconText, { color: '#ffffff' }]}>🏠</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={[styles.drawerMenuLabel, { color: '#047857', fontWeight: 'bold' }]}>
                    All Matches (Dashboard)
                  </Text>
                  <Text style={styles.drawerMenuDesc}>Return to Scorer Match Portal</Text>
                </View>
                <Text style={[styles.drawerMenuChevron, { color: '#059669' }]}>›</Text>
              </TouchableOpacity>

              {/* 0a. Live Scoring (Active) */}
              <TouchableOpacity
                style={[styles.drawerMenuItem, { backgroundColor: '#fef3c7', borderColor: '#d97706' }]}
                onPress={() => setShowSideDrawer(false)}
                activeOpacity={0.7}
              >
                <View style={[styles.drawerMenuIconBox, { backgroundColor: '#d97706', borderColor: '#b45309' }]}>
                  <Text style={[styles.drawerMenuIconText, { color: '#ffffff' }]}>📊</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={[styles.drawerMenuLabel, { color: '#b45309', fontWeight: 'bold' }]}>Live Scoring (Active)</Text>
                  <Text style={styles.drawerMenuDesc}>Current match scoring view</Text>
                </View>
                <View style={styles.sidebarBadgeYellow}>
                  <Text style={styles.sidebarBadgeYellowText}>LIVE</Text>
                </View>
              </TouchableOpacity>

              {/* 0b. View Scorecard */}
              <TouchableOpacity
                style={styles.drawerMenuItem}
                onPress={() => {
                  setShowSideDrawer(false);
                  navigate('Scorecard', { matchId });
                }}
                activeOpacity={0.7}
              >
                <View style={[styles.drawerMenuIconBox, { backgroundColor: '#dbeafe', borderColor: '#93c5fd' }]}>
                  <Text style={styles.drawerMenuIconText}>📋</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={styles.drawerMenuLabel}>Match Scorecard</Text>
                  <Text style={styles.drawerMenuDesc}>Complete batting & bowling stats</Text>
                </View>
                <Text style={styles.drawerMenuChevron}>›</Text>
              </TouchableOpacity>

              {/* 0c. 3D Milestone Showcase */}
              <TouchableOpacity
                style={styles.drawerMenuItem}
                onPress={() => {
                  setShowSideDrawer(false);
                  navigate('MilestoneGallery');
                }}
                activeOpacity={0.7}
              >
                <View style={[styles.drawerMenuIconBox, { backgroundColor: '#fef3c7', borderColor: '#fde68a' }]}>
                  <Text style={styles.drawerMenuIconText}>🏆</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={[styles.drawerMenuLabel, { color: '#b45309' }]}>3D Milestones Showcase</Text>
                  <Text style={styles.drawerMenuDesc}>Inspect all 11 cricket milestone statuettes</Text>
                </View>
                <Text style={styles.drawerMenuChevron}>›</Text>
              </TouchableOpacity>

              {/* 1. Breaks */}
              <TouchableOpacity
                style={styles.drawerMenuItem}
                onPress={() => { setShowSideDrawer(false); handleOpenBreaksModal(); }}
                activeOpacity={0.7}
              >
                <View style={[styles.drawerMenuIconBox, { backgroundColor: '#fef3c7', borderColor: '#fde68a' }]}>
                  <Text style={styles.drawerMenuIconText}>☕</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={styles.drawerMenuLabel}>Breaks</Text>
                  <Text style={styles.drawerMenuDesc}>Tea / Lunch / Drinks Interval</Text>
                </View>
                <Text style={styles.drawerMenuChevron}>›</Text>
              </TouchableOpacity>



              {/* 4. End Innings */}
              <TouchableOpacity
                style={styles.drawerMenuItem}
                onPress={() => { setShowSideDrawer(false); setShowEndModal(true); }}
                activeOpacity={0.7}
              >
                <View style={[styles.drawerMenuIconBox, { backgroundColor: '#fee2e2', borderColor: '#fecaca' }]}>
                  <Text style={styles.drawerMenuIconText}>🏏</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={styles.drawerMenuLabel}>End Match</Text>
                  <Text style={styles.drawerMenuDesc}>All Out / Innings Complete</Text>
                </View>
                <Text style={styles.drawerMenuChevron}>›</Text>
              </TouchableOpacity>

              {/* 5. End Match */}
              <TouchableOpacity
                style={styles.drawerMenuItem}
                onPress={() => { setShowSideDrawer(false); setShowEndMatchModal(true); }}
                activeOpacity={0.7}
              >
                <View style={[styles.drawerMenuIconBox, { backgroundColor: '#fef08a', borderColor: '#fde047' }]}>
                  <Text style={styles.drawerMenuIconText}>🏆</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={styles.drawerMenuLabel}>End Match</Text>
                  <Text style={styles.drawerMenuDesc}>Match Result / Conclusion</Text>
                </View>
                <Text style={styles.drawerMenuChevron}>›</Text>
              </TouchableOpacity>

              {/* 6. Declare Innings */}
              <TouchableOpacity
                style={styles.drawerMenuItem}
                onPress={() => { setShowSideDrawer(false); setShowDeclareModal(true); }}
                activeOpacity={0.7}
              >
                <View style={[styles.drawerMenuIconBox, { backgroundColor: '#f3e8ff', borderColor: '#e9d5ff' }]}>
                  <Text style={styles.drawerMenuIconText}>📢</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={styles.drawerMenuLabel}>Declare Innings</Text>
                  <Text style={styles.drawerMenuDesc}>Declare Batting Innings</Text>
                </View>
                <Text style={styles.drawerMenuChevron}>›</Text>
              </TouchableOpacity>

              {/* 7. Match Events */}
              <TouchableOpacity
                style={[styles.drawerMenuItem, { borderColor: '#d97706', backgroundColor: '#fffbeb' }]}
                onPress={() => { setShowSideDrawer(false); setShowMatchEventsModal(true); }}
                activeOpacity={0.7}
              >
                <View style={[styles.drawerMenuIconBox, { backgroundColor: '#fef3c7', borderColor: '#fcd34d' }]}>
                  <Text style={styles.drawerMenuIconText}>⚡</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={[styles.drawerMenuLabel, { color: '#b45309' }]}>Match Events</Text>
                  <Text style={styles.drawerMenuDesc}>Penalties & Event Stops</Text>
                </View>
                <Text style={[styles.drawerMenuChevron, { color: '#b45309' }]}>›</Text>
              </TouchableOpacity>

              {/* 7b. Postpone / Resume Match */}
              <TouchableOpacity
                style={[
                  styles.drawerMenuItem,
                  matchStatus === 'POSTPONED'
                    ? { borderColor: '#16a34a', backgroundColor: '#f0fdf4' }
                    : { borderColor: '#f59e0b', backgroundColor: '#fffbeb' }
                ]}
                onPress={() => {
                  setShowSideDrawer(false);
                  if (matchStatus === 'POSTPONED') {
                    handleResumeMatch();
                  } else {
                    setShowPostponeModal(true);
                  }
                }}
                activeOpacity={0.7}
              >
                <View style={[
                  styles.drawerMenuIconBox,
                  matchStatus === 'POSTPONED'
                    ? { backgroundColor: '#dcfce7', borderColor: '#86efac' }
                    : { backgroundColor: '#fef3c7', borderColor: '#fcd34d' }
                ]}>
                  <Text style={styles.drawerMenuIconText}>{matchStatus === 'POSTPONED' ? '▶️' : '⏸️'}</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={[
                    styles.drawerMenuLabel,
                    matchStatus === 'POSTPONED' ? { color: '#15803d' } : { color: '#b45309' }
                  ]}>
                    {matchStatus === 'POSTPONED' ? 'Resume Match' : 'Postpone Match'}
                  </Text>
                  <Text style={styles.drawerMenuDesc}>
                    {matchStatus === 'POSTPONED' ? 'Resume match to LIVE status' : 'Freeze & postpone fixture'}
                  </Text>
                </View>
                <Text style={[
                  styles.drawerMenuChevron,
                  matchStatus === 'POSTPONED' ? { color: '#15803d' } : { color: '#b45309' }
                ]}>›</Text>
              </TouchableOpacity>

              {/* 8. Change Team */}
              <TouchableOpacity
                style={styles.drawerMenuItem}
                onPress={() => {
                  setShowSideDrawer(false);
                  setChangeTeamBattingTeamId(matchInfo.battingTeamId || matchInfo.teamAId);
                  setChangeTeamStrikerId(striker?.id || '');
                  setChangeTeamNonStrikerId(nonStriker?.id || '');
                  setChangeTeamBowlerId(bowler?.id || '');
                  setShowChangeTeamModal(true);
                }}
                activeOpacity={0.7}
              >
                <View style={[styles.drawerMenuIconBox, { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }]}>
                  <Text style={styles.drawerMenuIconText}>🔄</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={styles.drawerMenuLabel}>Change Team</Text>
                  <Text style={styles.drawerMenuDesc}>Swap Batting & Bowling Teams</Text>
                </View>
                <Text style={styles.drawerMenuChevron}>›</Text>
              </TouchableOpacity>

              {/* 9. Umpire Assesment */}
              <TouchableOpacity
                style={styles.drawerMenuItem}
                onPress={() => { setShowSideDrawer(false); setShowUmpireModal(true); }}
                activeOpacity={0.7}
              >
                <View style={[styles.drawerMenuIconBox, { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' }]}>
                  <Text style={styles.drawerMenuIconText}>⚖️</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={styles.drawerMenuLabel}>Umpire Assesment</Text>
                  <Text style={styles.drawerMenuDesc}>Umpire Review & Decision</Text>
                </View>
                <Text style={styles.drawerMenuChevron}>›</Text>
              </TouchableOpacity>

              {/* 10. Edit Mode */}
              <TouchableOpacity
                style={[
                  styles.drawerMenuItem,
                  isEditMode && { backgroundColor: '#fef3c7', borderColor: '#d97706' }
                ]}
                onPress={() => {
                  const nextMode = !isEditMode;
                  setIsEditMode(nextMode);
                  setShowSideDrawer(false);
                  const msg = nextMode ? 'Edit Mode Activated: Delivery undo & ball edits enabled.' : 'Edit Mode Deactivated.';
                  Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Edit Mode', msg);
                }}
                activeOpacity={0.7}
              >
                <View style={[styles.drawerMenuIconBox, { backgroundColor: '#fff7ed', borderColor: '#fed7aa' }]}>
                  <Text style={styles.drawerMenuIconText}>✏️</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={[styles.drawerMenuLabel, isEditMode && { color: '#b45309' }]}>
                    {isEditMode ? '✓ Edit Mode (Active)' : 'Edit Mode'}
                  </Text>
                  <Text style={styles.drawerMenuDesc}>Undo & Correct Deliveries</Text>
                </View>
                <Text style={styles.drawerMenuChevron}>›</Text>
              </TouchableOpacity>

              {/* 11. Exit Screen */}
              <TouchableOpacity
                style={[styles.drawerMenuItem, styles.drawerExitMenuItem]}
                onPress={() => {
                  setShowSideDrawer(false);
                  setShowExitModal(true);
                }}
                activeOpacity={0.7}
              >
                <View style={[styles.drawerMenuIconBox, { backgroundColor: '#fee2e2', borderColor: '#fca5a5' }]}>
                  <Text style={styles.drawerMenuIconText}>🚪</Text>
                </View>
                <View style={styles.drawerMenuTextBox}>
                  <Text style={[styles.drawerMenuLabel, { color: '#dc2626' }]}>Exit Screen</Text>
                  <Text style={[styles.drawerMenuDesc, { color: '#ef4444' }]}>Close Scorer Console</Text>
                </View>
                <Text style={[styles.drawerMenuChevron, { color: '#dc2626' }]}>›</Text>
              </TouchableOpacity>
            </ScrollView>

            {/* Live Digital Clock at bottom of Slide Menu (Matches Screenshot) */}
            <View style={styles.drawerClockBox}>
              <LiveDrawerClock textStyle={styles.drawerClockText} />
            </View>
          </View>
        </View>
      </Modal>

      {/* RESUME PLAY CONFIRMATION MODAL */}
      <Modal
        visible={showResumeConfirmModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowResumeConfirmModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 440, padding: 20 }]}>
            <View style={{ alignItems: 'center', marginBottom: 12 }}>
              <View style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: currentBreak?.type?.toLowerCase().includes('rain') ? '#e0f2fe' : '#dcfce7',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 8
              }}>
                <Text style={{ fontSize: 28 }}>
                  {currentBreak?.type?.toLowerCase().includes('rain') ? '🌤️' : '▶️'}
                </Text>
              </View>
              <Text style={{ fontSize: 18, fontWeight: '900', color: '#0f172a', textAlign: 'center' }}>
                {currentBreak?.type?.toLowerCase().includes('rain') ? 'Rain Stopped & Restart Match?' : 'Resume Match Play?'}
              </Text>
              <Text style={{ fontSize: 12.5, color: '#64748b', textAlign: 'center', marginTop: 4, lineHeight: 18 }}>
                {currentBreak?.type?.toLowerCase().includes('rain')
                  ? 'Have ground covers been removed and umpires called players back onto the field to resume play?'
                  : `Are both teams and officials ready to conclude the ${currentBreak?.type || 'break'} and resume live scoring?`}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  paddingVertical: 11,
                  borderRadius: 8,
                  backgroundColor: '#f1f5f9',
                  alignItems: 'center'
                }}
                onPress={() => setShowResumeConfirmModal(false)}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#475569' }}>
                  {currentBreak?.type?.toLowerCase().includes('rain') ? 'Still Raining / Wait' : 'Stay on Break'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  flex: 1,
                  paddingVertical: 11,
                  borderRadius: 8,
                  backgroundColor: '#16a34a',
                  alignItems: 'center'
                }}
                onPress={async () => {
                  setShowResumeConfirmModal(false);
                  await handleResumePlay();
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#ffffff' }}>
                  ▶ Restart Match Now
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 2. BREAKS MODAL (Matches Manual Image 3) */}
      <Modal
        visible={showBreaksModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowBreaksModal(false);
          setIsBreakTypeDropdownOpen(false);
        }}
      >
        <ScrollView
          contentContainerStyle={styles.modalScrollOverlay}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={true}
        >
          <View style={[styles.modalContent, { maxWidth: 460 }]}>
            <View style={styles.revisedModalHeader}>
              <Text style={styles.revisedModalTitle}>BREAKS</Text>
              <TouchableOpacity
                style={styles.redCloseBtn}
                onPress={() => {
                  setShowBreaksModal(false);
                  setIsBreakTypeDropdownOpen(false);
                }}
              >
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.revisedModalInfo}>
              Update the break start & end time and appropriate comments as per match event. Duration for the break will be displayed based on start and end time.
            </Text>

            <View style={{ marginTop: 10, zIndex: 10 }}>
              <Text style={styles.fieldSubLabel}>BREAK TYPE / EVENT:</Text>

              {/* Dropdown Trigger */}
              <TouchableOpacity
                style={[
                  styles.fielderDropdownTrigger,
                  isBreakTypeDropdownOpen && styles.fielderDropdownTriggerOpen,
                  { borderColor: '#005960', backgroundColor: '#f0fdf4' }
                ]}
                onPress={() => setIsBreakTypeDropdownOpen(!isBreakTypeDropdownOpen)}
                activeOpacity={0.7}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                  <Text style={{ fontSize: 16, marginRight: 8 }}>
                    {STANDARD_BREAK_OPTIONS.find((o) => o.label === breakType)?.icon || '☕'}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fielderDropdownTriggerText, { color: '#005960', fontWeight: 'bold' }]}>
                      {breakType || 'Select Break Type'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.fielderDropdownArrow, { color: '#005960' }]}>
                  {isBreakTypeDropdownOpen ? '▲' : '▼'}
                </Text>
              </TouchableOpacity>

              {/* Dropdown Menu List */}
              {isBreakTypeDropdownOpen && (
                <View style={[styles.fielderDropdownMenu, { borderColor: '#005960', maxHeight: 210, zIndex: 20 }]}>
                  <ScrollView style={{ maxHeight: 190 }} nestedScrollEnabled showsVerticalScrollIndicator={true}>
                    {STANDARD_BREAK_OPTIONS.map((opt) => {
                      const isSelected = breakType === opt.label && !customBreakTypeInput.trim();
                      return (
                        <TouchableOpacity
                          key={opt.label}
                          style={[
                            styles.fielderDropdownItem,
                            isSelected && { backgroundColor: '#e6f4f1' },
                            { paddingVertical: 8, paddingHorizontal: 10, borderBottomWidth: 0.5, borderBottomColor: '#f1f5f9' }
                          ]}
                          onPress={() => {
                            setBreakType(opt.label);
                            if (opt.label === 'Other / Custom Break') {
                              // keep custom input
                            } else {
                              setCustomBreakTypeInput('');
                            }
                            setIsBreakTypeDropdownOpen(false);
                          }}
                          activeOpacity={0.7}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                            <Text style={{ fontSize: 16, marginRight: 8 }}>{opt.icon}</Text>
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 13, fontWeight: isSelected ? 'bold' : '600', color: isSelected ? '#005960' : '#1e293b' }}>
                                {opt.label}
                              </Text>
                              <Text style={{ fontSize: 10, color: '#64748b' }}>{opt.sub}</Text>
                            </View>
                          </View>
                          {isSelected && <Text style={{ color: '#005960', fontWeight: 'bold', fontSize: 14 }}>✓</Text>}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

              {/* Custom Break Name Type Input (athula illathya option na type pananum) */}
              <View style={{ marginTop: 10 }}>
                <Text style={[styles.fieldSubLabel, { color: '#b45309' }]}>
                  OR TYPE CUSTOM BREAK:
                </Text>
                <TextInput
                  style={[
                    styles.customNameInput,
                    customBreakTypeInput.trim().length > 0 && { borderColor: '#005960', backgroundColor: '#f0fdf4' }
                  ]}
                  placeholder="Type custom break reason (e.g. Sightscreen adjustment, Crowd delay...)"
                  placeholderTextColor="#94a3b8"
                  value={customBreakTypeInput}
                  onChangeText={(val) => {
                    setCustomBreakTypeInput(val);
                    if (val.trim()) {
                      setBreakType(val);
                    }
                  }}
                />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldSubLabel}>STARTS AT:</Text>
                <View style={styles.timeInputContainer}>
                  <TextInput
                    style={[styles.customNameInput, { paddingRight: 74 }]}
                    placeholder="e.g. 11:35 am"
                    placeholderTextColor="#94a3b8"
                    value={breakStartTime}
                    onChangeText={handleBreakStartTimeChange}
                  />
                  <TouchableOpacity
                    style={styles.fieldClockBtn}
                    onPress={() => {
                      setClockPickerTarget('BREAK_START');
                      setClockPickerVisible(true);
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={{ fontSize: 13 }}>🕒</Text>
                    <Text style={styles.fieldClockBtnText}>Clock</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldSubLabel}>ENDS AT:</Text>
                <View style={styles.timeInputContainer}>
                  <TextInput
                    style={[styles.customNameInput, { paddingRight: 74 }]}
                    placeholder="e.g. 11:40 am"
                    placeholderTextColor="#94a3b8"
                    value={breakEndTime}
                    onChangeText={handleBreakEndTimeChange}
                  />
                  <TouchableOpacity
                    style={styles.fieldClockBtn}
                    onPress={() => {
                      setClockPickerTarget('BREAK_END');
                      setClockPickerVisible(true);
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={{ fontSize: 13 }}>🕒</Text>
                    <Text style={styles.fieldClockBtnText}>Clock</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            <View style={{ marginTop: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                <Text style={styles.fieldSubLabel}>DURATION (IN MINS):</Text>
                {isDurationAutoCalculated && Boolean(breakDuration) ? (
                  <View style={styles.autoCalcBadge}>
                    <Text style={styles.autoCalcBadgeText}>⚡ AUTO-CALCULATED ({breakDuration} MINS)</Text>
                  </View>
                ) : null}
              </View>
              <TextInput
                style={styles.customNameInput}
                keyboardType="numeric"
                placeholder="e.g. 5"
                placeholderTextColor="#94a3b8"
                value={breakDuration}
                onChangeText={(val) => {
                  setBreakDuration(val);
                  setIsDurationAutoCalculated(false);
                }}
              />
            </View>

            <View style={{ marginTop: 10, marginBottom: 14 }}>
              <Text style={styles.fieldSubLabel}>EXCLUDE BREAK TIME IN BATSMEN MINUTES?</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <TouchableOpacity
                  style={[styles.superOverChoiceBtn, excludeBatsmanTime && styles.superOverChoiceBtnActive]}
                  onPress={() => setExcludeBatsmanTime(true)}
                >
                  <Text style={[styles.superOverChoiceText, excludeBatsmanTime && styles.superOverChoiceTextActive]}>Yes</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.superOverChoiceBtn, !excludeBatsmanTime && styles.superOverChoiceBtnActive]}
                  onPress={() => setExcludeBatsmanTime(false)}
                >
                  <Text style={[styles.superOverChoiceText, !excludeBatsmanTime && styles.superOverChoiceTextActive]}>No</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => {
                  setShowBreaksModal(false);
                  setIsBreakTypeDropdownOpen(false);
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: '#d97706' }]}
                disabled={isSubmittingBreak}
                onPress={handleAddBreakSubmit}
              >
                {isSubmittingBreak ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.modalConfirmText}>DONE</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </Modal>


      {/* CLOCK PICKER MODAL (For Breaks, Sessions & Rescheduling) */}
      <ClockPickerModal
        visible={clockPickerVisible}
        title={
          clockPickerTarget === 'RESCHEDULE_TIME'
            ? 'Select Reschedule Time'
            : clockPickerTarget === 'BREAK_START'
              ? 'Select Break Start Time'
              : 'Select Break End Time'
        }
        initialTime={
          clockPickerTarget === 'RESCHEDULE_TIME'
            ? (rescheduledTimeInput || undefined)
            : clockPickerTarget === 'BREAK_START'
              ? breakStartTime
              : breakEndTime
        }
        referenceStartTime={
          clockPickerTarget === 'BREAK_END'
            ? breakStartTime
            : (clockPickerTarget === 'RESCHEDULE_TIME' && (!rescheduledDateInput || rescheduledDateInput === new Date().toISOString().split('T')[0])
              ? getCurrentTimeFormatted()
              : undefined)
        }
        selectedDate={clockPickerTarget === 'RESCHEDULE_TIME' ? rescheduledDateInput : new Date().toISOString().split('T')[0]}
        disablePast={true}
        onClose={() => setClockPickerVisible(false)}
        onSelectTime={handleClockPickerSelect}
      />


      {/* 5. DECLARE INNINGS MODAL (Matches Manual Image 4) */}
      <Modal
        visible={showDeclareModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDeclareModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 380 }]}>
            <View style={styles.revisedModalHeader}>
              <Text style={styles.revisedModalTitle}>Alert</Text>
              <TouchableOpacity style={styles.redCloseBtn} onPress={() => setShowDeclareModal(false)}>
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalMessage, { marginVertical: 16 }]}>
              Are you sure to declare this innings?
            </Text>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowDeclareModal(false)}>
                <Text style={styles.modalCancelText}>NO</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: '#0284c7' }]}
                disabled={isSubmittingDeclare}
                onPress={handleDeclareInningsSubmit}
              >
                {isSubmittingDeclare ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.modalConfirmText}>YES</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 6. MATCH EVENTS MENU MODAL (Matches Manual Image 4 & 5) */}
      <Modal
        visible={showMatchEventsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMatchEventsModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 440 }]}>
            <View style={styles.revisedModalHeader}>
              <Text style={styles.revisedModalTitle}>MATCH EVENTS</Text>
              <TouchableOpacity style={styles.redCloseBtn} onPress={() => setShowMatchEventsModal(false)}>
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.revisedModalInfo}>
              This Match Events option contains all match-level controls as per cricket rules.
            </Text>

            <View style={{ marginTop: 12 }}>
              {[
                { label: 'Match Start / End Time', icon: '⏱️', action: () => { setShowMatchEventsModal(false); setShowMatchTimesModal(true); } },
                { label: 'Penalty Points (5 Points)', icon: '⚠️', action: () => { setShowMatchEventsModal(false); setShowPenaltyModal(true); } },
                { label: 'Other Wickets (Retired Hurt/Out, Timed Out)', icon: '🏏', action: () => { setShowMatchEventsModal(false); setShowOtherWicketModal(true); } },
                { label: 'Change Ball (New / Old Ball)', icon: '⚾', action: () => { setShowMatchEventsModal(false); setShowChangeBallModal(true); } },
                { label: 'Playing XI Edit', icon: '👥', action: () => { setShowMatchEventsModal(false); openPlayingXIModal(); } },
                { label: 'Fielding Action / Highlight', icon: '🧤', action: () => { setShowMatchEventsModal(false); setShowFieldingModal(true); } },
                { label: 'Revised Overs & Target (Rain / DLS)', icon: '🌧️', action: () => { setShowMatchEventsModal(false); setShowRevisedOversModal(true); } },
                {
                  label: matchStatus === 'POSTPONED' ? 'Resume Match to Live' : 'Postpone Match (Weather / Pitch / Light)',
                  icon: matchStatus === 'POSTPONED' ? '▶️' : '⏸️',
                  action: () => {
                    setShowMatchEventsModal(false);
                    if (matchStatus === 'POSTPONED') {
                      handleResumeMatch();
                    } else {
                      setShowPostponeModal(true);
                    }
                  }
                }
              ].map((ev, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={styles.drawerMenuItem}
                  onPress={ev.action}
                  activeOpacity={0.7}
                >
                  <Text style={{ fontSize: 16, marginRight: 10 }}>{ev.icon}</Text>
                  <Text style={[styles.drawerMenuLabel, { flex: 1 }]}>{ev.label}</Text>
                  <Text style={styles.drawerMenuChevron}>›</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* 7. MATCH START / END TIME MODAL (Matches Manual Image 5) */}
      <Modal
        visible={showMatchTimesModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMatchTimesModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 420 }]}>
            <View style={styles.revisedModalHeader}>
              <Text style={styles.revisedModalTitle}>MATCH START / END TIME</Text>
              <TouchableOpacity style={styles.redCloseBtn} onPress={() => setShowMatchTimesModal(false)}>
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.revisedModalInfo}>
              Click match start/end time to update the exact match times and click submit to save.
            </Text>

            <View style={{ marginTop: 12 }}>
              <Text style={styles.fieldSubLabel}>DATE:</Text>
              <TextInput
                style={styles.customNameInput}
                value={matchStartDate}
                onChangeText={setMatchStartDate}
              />
            </View>

            <View style={{ marginTop: 10 }}>
              <Text style={styles.fieldSubLabel}>START TIME:</Text>
              <TextInput
                style={styles.customNameInput}
                value={matchStartTimeInput}
                onChangeText={setMatchStartTimeInput}
              />
            </View>

            <View style={{ marginTop: 10, marginBottom: 16 }}>
              <Text style={styles.fieldSubLabel}>END TIME:</Text>
              <TextInput
                style={styles.customNameInput}
                placeholder="e.g. 01:00 PM"
                placeholderTextColor="#94a3b8"
                value={matchEndTimeInput}
                onChangeText={setMatchEndTimeInput}
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowMatchTimesModal(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: '#d97706' }]}
                disabled={isSubmittingMatchTimes}
                onPress={handleUpdateMatchTimesSubmit}
              >
                {isSubmittingMatchTimes ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.modalConfirmText}>SUBMIT</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 8. PENALTY POINTS MODAL (Enhanced with Team Selector, Dropdown & Inbox Dispatch) */}
      <Modal
        visible={showPenaltyModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowPenaltyModal(false);
          setIsPenaltyReasonDropdownOpen(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 500 }]}>
            <View style={styles.revisedModalHeader}>
              <View>
                <Text style={styles.revisedModalTitle}>PENALTY POINTS</Text>
                <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                  Official Match Referee & Scorer Penalty Decision
                </Text>
              </View>
              <TouchableOpacity
                style={styles.redCloseBtn}
                onPress={() => {
                  setShowPenaltyModal(false);
                  setIsPenaltyReasonDropdownOpen(false);
                }}
              >
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* 1. SELECT TARGET TEAM (Batting or Bowling) */}
            {(() => {
              const isSecondInnings = matchInfo?.currentInningsNumber === 2;
              const teamARole = isSecondInnings ? 'Bowling' : 'Batting';
              const teamBRole = isSecondInnings ? 'Batting' : 'Bowling';
              const teamAName = matchInfo?.teamA || 'Team A';
              const teamBName = matchInfo?.teamB || 'Team B';
              const selectedTeamDisplayName = penaltyTargetTeam === 'B' ? teamBName : teamAName;

              return (
                <View style={{ marginTop: 8 }}>
                  <Text style={styles.fieldSubLabel}>CHOOSE TEAM INCURRING PENALTY:</Text>
                  <View style={styles.penaltyTeamRow}>
                    <TouchableOpacity
                      style={[
                        styles.penaltyTeamCard,
                        penaltyTargetTeam === 'A' && styles.penaltyTeamCardActive
                      ]}
                      onPress={() => {
                        setPenaltyTargetTeam('A');
                        setPenaltyType(teamARole === 'Batting' ? 'Batting Penalty' : 'Bowling Penalty');
                      }}
                      activeOpacity={0.75}
                    >
                      <Text style={[
                        styles.penaltyTeamRoleBadge,
                        penaltyTargetTeam === 'A' && styles.penaltyTeamRoleBadgeActive
                      ]}>
                        {teamARole.toUpperCase()} TEAM
                      </Text>
                      <Text
                        style={[
                          styles.penaltyTeamName,
                          penaltyTargetTeam === 'A' && styles.penaltyTeamNameActive
                        ]}
                        numberOfLines={1}
                      >
                        {teamAName}
                      </Text>
                      {penaltyTargetTeam === 'A' && (
                        <View style={{ marginTop: 4, backgroundColor: '#d97706', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10 }}>
                          <Text style={{ color: '#fff', fontSize: 10, fontWeight: 'bold' }}>SELECTED ✓</Text>
                        </View>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.penaltyTeamCard,
                        penaltyTargetTeam === 'B' && styles.penaltyTeamCardActive
                      ]}
                      onPress={() => {
                        setPenaltyTargetTeam('B');
                        setPenaltyType(teamBRole === 'Batting' ? 'Batting Penalty' : 'Bowling Penalty');
                      }}
                      activeOpacity={0.75}
                    >
                      <Text style={[
                        styles.penaltyTeamRoleBadge,
                        penaltyTargetTeam === 'B' && styles.penaltyTeamRoleBadgeActive
                      ]}>
                        {teamBRole.toUpperCase()} TEAM
                      </Text>
                      <Text
                        style={[
                          styles.penaltyTeamName,
                          penaltyTargetTeam === 'B' && styles.penaltyTeamNameActive
                        ]}
                        numberOfLines={1}
                      >
                        {teamBName}
                      </Text>
                      {penaltyTargetTeam === 'B' && (
                        <View style={{ marginTop: 4, backgroundColor: '#d97706', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10 }}>
                          <Text style={{ color: '#fff', fontSize: 10, fontWeight: 'bold' }}>SELECTED ✓</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  </View>

                  {/* 2. POINTS & PENALTY CATEGORY */}
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldSubLabel}>POINTS:</Text>
                      <TextInput
                        style={[styles.customNameInput, { fontWeight: 'bold', fontSize: 16 }]}
                        keyboardType="numeric"
                        value={penaltyPointsInput}
                        onChangeText={setPenaltyPointsInput}
                      />
                    </View>
                    <View style={{ flex: 2 }}>
                      <Text style={styles.fieldSubLabel}>PENALTY CATEGORY:</Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {['Batting Penalty', 'Bowling Penalty'].map((pt) => (
                          <TouchableOpacity
                            key={pt}
                            style={[styles.quickReasonChip, penaltyType === pt && styles.quickReasonChipActive]}
                            onPress={() => setPenaltyType(pt)}
                          >
                            <Text style={[styles.quickReasonChipText, penaltyType === pt && styles.quickReasonChipTextActive]}>{pt}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  </View>

                  {/* 3. TYPE CUSTOM REASON (FIRST OPTION FOR UNLISTED REASONS) */}
                  <View style={{ marginTop: 12 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.fieldSubLabel}>✍️ TYPE CUSTOM REASON (IF NOT IN DROPDOWN):</Text>
                      {customPenaltyReason.trim().length > 0 && (
                        <TouchableOpacity onPress={() => setCustomPenaltyReason('')}>
                          <Text style={{ fontSize: 11, color: '#ef4444', fontWeight: 'bold' }}>Clear</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    <TextInput
                      style={[
                        styles.customNameInput,
                        {
                          marginTop: 4,
                          fontSize: 13,
                          borderColor: customPenaltyReason.trim() ? '#d97706' : '#cbd5e1',
                          backgroundColor: customPenaltyReason.trim() ? '#fffbeb' : '#ffffff'
                        }
                      ]}
                      placeholder="Type custom penalty reason here..."
                      placeholderTextColor="#94a3b8"
                      value={customPenaltyReason}
                      onChangeText={(text) => {
                        setCustomPenaltyReason(text);
                        if (text.trim() && isPenaltyReasonDropdownOpen) {
                          setIsPenaltyReasonDropdownOpen(false);
                        }
                      }}
                    />
                    {customPenaltyReason.trim().length > 0 && (
                      <Text style={{ fontSize: 10, color: '#d97706', fontWeight: '700', marginTop: 2 }}>
                        * Custom reason will be applied and delivered to team inbox.
                      </Text>
                    )}
                  </View>

                  {/* 4. CHOOSE FROM DROPDOWN */}
                  <View style={{ marginTop: 10, position: 'relative', zIndex: 50 }}>
                    <Text style={styles.fieldSubLabel}>OR CHOOSE PENALTY TYPE / REASON (DROPDOWN):</Text>
                    <TouchableOpacity
                      style={[
                        styles.penaltyDropdownTrigger,
                        isPenaltyReasonDropdownOpen && styles.penaltyDropdownTriggerActive
                      ]}
                      onPress={() => setIsPenaltyReasonDropdownOpen(!isPenaltyReasonDropdownOpen)}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.penaltyDropdownText} numberOfLines={1}>
                        {customPenaltyReason.trim() ? `[Custom]: ${customPenaltyReason}` : penaltyReason}
                      </Text>
                      <Text style={styles.penaltyDropdownArrow}>
                        {isPenaltyReasonDropdownOpen ? '▲' : '▼'}
                      </Text>
                    </TouchableOpacity>

                    {isPenaltyReasonDropdownOpen && (
                      <View style={styles.penaltyDropdownMenu}>
                        <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled showsVerticalScrollIndicator={true}>
                          {STANDARD_PENALTY_REASONS.map((reasonText) => {
                            const isSelected = !customPenaltyReason.trim() && penaltyReason === reasonText;
                            return (
                              <TouchableOpacity
                                key={reasonText}
                                style={[
                                  styles.penaltyDropdownItem,
                                  isSelected && styles.penaltyDropdownItemActive
                                ]}
                                onPress={() => {
                                  setPenaltyReason(reasonText);
                                  setCustomPenaltyReason('');
                                  setIsPenaltyReasonDropdownOpen(false);
                                }}
                                activeOpacity={0.7}
                              >
                                <Text style={[
                                  styles.penaltyDropdownItemText,
                                  isSelected && styles.penaltyDropdownItemTextActive
                                ]}>
                                  {reasonText}
                                </Text>
                                {isSelected && <Text style={{ color: '#d97706', fontWeight: 'bold' }}>✓</Text>}
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </View>
                    )}
                  </View>

                  {/* 5. TEAM INBOX DELIVERY NOTICE */}
                  <View style={styles.penaltyInboxNoticeBox}>
                    <Text style={styles.penaltyInboxNoticeTitle}>
                      📬 Team Inbox & Login Dispatch:
                    </Text>
                    <Text style={styles.penaltyInboxNoticeText}>
                      This official penalty notice will be automatically routed to <Text style={{ fontWeight: 'bold' }}>{selectedTeamDisplayName}</Text>'s Team Login Inbox & Dashboard notices.
                    </Text>
                  </View>

                  {/* Actions */}
                  <View style={styles.modalActions}>
                    <TouchableOpacity
                      style={styles.modalCancelBtn}
                      onPress={() => {
                        setShowPenaltyModal(false);
                        setIsPenaltyReasonDropdownOpen(false);
                      }}
                    >
                      <Text style={styles.modalCancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalConfirmBtn, { backgroundColor: '#d97706' }]}
                      disabled={isSubmittingPenalty}
                      onPress={handleAddPenaltySubmit}
                    >
                      {isSubmittingPenalty ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <Text style={styles.modalConfirmText}>SUBMIT & DISPATCH ✉️</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })()}
          </View>
        </View>
      </Modal>

      {/* 9. OTHER WICKETS MODAL (Matches Manual Image 5) */}
      <Modal
        visible={showOtherWicketModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowOtherWicketModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 460 }]}>
            <View style={styles.revisedModalHeader}>
              <Text style={styles.revisedModalTitle}>OTHER WICKETS</Text>
              <TouchableOpacity style={styles.redCloseBtn} onPress={() => setShowOtherWicketModal(false)}>
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.revisedModalInfo}>
              Click other wicket and choose wicket type, player name, give comment and submit to save.
            </Text>

            <View style={{ marginTop: 10 }}>
              <Text style={styles.fieldSubLabel}>OTHER WICKET TYPE:</Text>
              <View style={styles.categoryGrid}>
                {['Absent Hurt', 'Timed Out', 'Mankading', 'Retired out', 'Retired Hurt'].map((ow) => {
                  const val = ow.toUpperCase().replace(/ /g, '_');
                  return (
                    <TouchableOpacity
                      key={ow}
                      style={[styles.quickReasonChip, otherWicketType === val && styles.quickReasonChipActive, { marginBottom: 4 }]}
                      onPress={() => setOtherWicketType(val)}
                    >
                      <Text style={[styles.quickReasonChipText, otherWicketType === val && styles.quickReasonChipTextActive]}>{ow}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={{ marginTop: 10 }}>
              <Text style={styles.fieldSubLabel}>SELECT BATTER:</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {striker && (
                  <TouchableOpacity
                    style={[styles.choiceChip, otherWicketPlayerId === striker.id && styles.choiceChipActive]}
                    onPress={() => setOtherWicketPlayerId(striker.id)}
                  >
                    <Text style={[styles.choiceChipText, otherWicketPlayerId === striker.id && styles.choiceChipTextActive]}>
                      Striker: {striker.name}
                    </Text>
                  </TouchableOpacity>
                )}
                {nonStriker && (
                  <TouchableOpacity
                    style={[styles.choiceChip, otherWicketPlayerId === nonStriker.id && styles.choiceChipActive]}
                    onPress={() => setOtherWicketPlayerId(nonStriker.id)}
                  >
                    <Text style={[styles.choiceChipText, otherWicketPlayerId === nonStriker.id && styles.choiceChipTextActive]}>
                      Non-Striker: {nonStriker.name}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <View style={{ marginTop: 10, marginBottom: 16 }}>
              <Text style={styles.fieldSubLabel}>COMMENTS / NOTE:</Text>
              <TextInput
                style={styles.customNameInput}
                value={otherWicketComments}
                onChangeText={setOtherWicketComments}
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowOtherWicketModal(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: '#d97706' }]}
                disabled={isSubmittingOtherWicket}
                onPress={handleRecordOtherWicketSubmit}
              >
                {isSubmittingOtherWicket ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.modalConfirmText}>SUBMIT</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 10. CHANGE BALL MODAL (Matches Manual Image 5) */}
      <Modal
        visible={showChangeBallModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowChangeBallModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 420 }]}>
            <View style={styles.revisedModalHeader}>
              <Text style={styles.revisedModalTitle}>BALL CHANGES</Text>
              <TouchableOpacity style={styles.redCloseBtn} onPress={() => setShowChangeBallModal(false)}>
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.revisedModalInfo}>
              Click on Change Ball option and update the relevant information accordingly and click submit to save details.
            </Text>

            <View style={{ marginTop: 12 }}>
              <Text style={styles.fieldSubLabel}>BALL TYPE:</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                {['New Ball', 'Old Ball', 'Semi-New Ball'].map((bt) => (
                  <TouchableOpacity
                    key={bt}
                    style={[styles.choiceChip, ballTypeChoice === bt && styles.choiceChipActive]}
                    onPress={() => setBallTypeChoice(bt)}
                  >
                    <Text style={[styles.choiceChipText, ballTypeChoice === bt && styles.choiceChipTextActive]}>{bt}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={{ marginTop: 10 }}>
              <Text style={styles.fieldSubLabel}>AT OVER:</Text>
              <TextInput
                style={styles.customNameInput}
                value={ballChangeOver}
                onChangeText={setBallChangeOver}
              />
            </View>

            <View style={{ marginTop: 10, marginBottom: 16 }}>
              <Text style={styles.fieldSubLabel}>COMMENTS / REASON:</Text>
              <TextInput
                style={styles.customNameInput}
                value={ballChangeComments}
                onChangeText={setBallChangeComments}
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowChangeBallModal(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: '#d97706' }]}
                disabled={isSubmittingBallChange}
                onPress={handleRecordBallChangeSubmit}
              >
                {isSubmittingBallChange ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.modalConfirmText}>DONE</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 11. CHANGE TEAM MODAL (Matches Manual Image 1 Slide 1 & 2) */}
      <Modal
        visible={showChangeTeamModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowChangeTeamModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 500, maxHeight: '90%' }]}>
            <View style={styles.revisedModalHeader}>
              <Text style={styles.revisedModalTitle}>CHANGE TEAM</Text>
              <TouchableOpacity style={styles.redCloseBtn} onPress={() => setShowChangeTeamModal(false)}>
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.revisedModalInfo}>
              "Change Team" : If the user made any mistake in the toss section, they can revert their selection by using change team option.
              {'\n\n'}Note: This is applicable only before the first ball of the match is started in the Scoring App.
            </Text>

            {balls > 0 ? (
              <View style={[styles.errorAlertBox, { marginTop: 14 }]}>
                <Text style={styles.errorAlertText}>
                  ⚠️ First ball of the match has already been bowled ({getOvers(balls)} ov). Teams and opening players cannot be altered once scoring has commenced.
                </Text>
                <TouchableOpacity
                  style={[styles.modalConfirmBtn, { backgroundColor: '#64748b', marginTop: 14, width: '100%' }]}
                  onPress={() => setShowChangeTeamModal(false)}
                >
                  <Text style={[styles.modalConfirmText, { textAlign: 'center' }]}>Close</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <ScrollView style={{ marginTop: 10, maxHeight: 420 }} showsVerticalScrollIndicator={false}>
                {/* 1. Choose Batting Team */}
                <Text style={styles.fieldSubLabel}>SELECT BATTING TEAM:</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4, marginBottom: 12 }}>
                  <TouchableOpacity
                    style={[
                      styles.choiceChip,
                      (!changeTeamBattingTeamId || changeTeamBattingTeamId === matchInfo.teamAId) && styles.choiceChipActive
                    ]}
                    onPress={() => {
                      setChangeTeamBattingTeamId(matchInfo.teamAId);
                      const tAPlayers = matchInfo.teamAPlayers || battingSquad || [];
                      const tBPlayers = matchInfo.teamBPlayers || bowlingSquad || [];
                      if (tAPlayers[0]) setChangeTeamStrikerId(tAPlayers[0].id);
                      if (tAPlayers[1]) setChangeTeamNonStrikerId(tAPlayers[1].id);
                      if (tBPlayers[0]) setChangeTeamBowlerId(tBPlayers[0].id);
                    }}
                  >
                    <Text style={[
                      styles.choiceChipText,
                      (!changeTeamBattingTeamId || changeTeamBattingTeamId === matchInfo.teamAId) && styles.choiceChipTextActive
                    ]}>
                      {matchInfo.teamA} (Team A)
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.choiceChip,
                      changeTeamBattingTeamId === matchInfo.teamBId && styles.choiceChipActive
                    ]}
                    onPress={() => {
                      setChangeTeamBattingTeamId(matchInfo.teamBId);
                      const tAPlayers = matchInfo.teamAPlayers || battingSquad || [];
                      const tBPlayers = matchInfo.teamBPlayers || bowlingSquad || [];
                      if (tBPlayers[0]) setChangeTeamStrikerId(tBPlayers[0].id);
                      if (tBPlayers[1]) setChangeTeamNonStrikerId(tBPlayers[1].id);
                      if (tAPlayers[0]) setChangeTeamBowlerId(tAPlayers[0].id);
                    }}
                  >
                    <Text style={[
                      styles.choiceChipText,
                      changeTeamBattingTeamId === matchInfo.teamBId && styles.choiceChipTextActive
                    ]}>
                      {matchInfo.teamB} (Team B)
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* 2. Choose Striker */}
                {(() => {
                  const isTeamA = !changeTeamBattingTeamId || changeTeamBattingTeamId === matchInfo.teamAId;
                  const batList = isTeamA ? (matchInfo.teamAPlayers || battingSquad || []) : (matchInfo.teamBPlayers || bowlingSquad || []);
                  const bowlList = isTeamA ? (matchInfo.teamBPlayers || bowlingSquad || []) : (matchInfo.teamAPlayers || battingSquad || []);

                  return (
                    <View>
                      <Text style={styles.fieldSubLabel}>OPENING STRIKER (*):</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12, marginTop: 4 }}>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          {batList.map((p: any) => (
                            <TouchableOpacity
                              key={`striker-${p.id}`}
                              style={[
                                styles.quickReasonChip,
                                changeTeamStrikerId === p.id && styles.quickReasonChipActive
                              ]}
                              onPress={() => setChangeTeamStrikerId(p.id)}
                            >
                              <Text style={[
                                styles.quickReasonChipText,
                                changeTeamStrikerId === p.id && styles.quickReasonChipTextActive
                              ]}>
                                * {p.name}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </ScrollView>

                      <Text style={styles.fieldSubLabel}>OPENING NON-STRIKER:</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12, marginTop: 4 }}>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          {batList
                            .filter((p: any) => p.id !== changeTeamStrikerId)
                            .map((p: any) => (
                              <TouchableOpacity
                                key={`nonstriker-${p.id}`}
                                style={[
                                  styles.quickReasonChip,
                                  changeTeamNonStrikerId === p.id && styles.quickReasonChipActive
                                ]}
                                onPress={() => setChangeTeamNonStrikerId(p.id)}
                              >
                                <Text style={[
                                  styles.quickReasonChipText,
                                  changeTeamNonStrikerId === p.id && styles.quickReasonChipTextActive
                                ]}>
                                  {p.name}
                                </Text>
                              </TouchableOpacity>
                            ))}
                        </View>
                      </ScrollView>

                      <Text style={styles.fieldSubLabel}>OPENING BOWLER (OPPOSING TEAM):</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14, marginTop: 4 }}>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          {bowlList.map((p: any) => (
                            <TouchableOpacity
                              key={`bowler-${p.id}`}
                              style={[
                                styles.quickReasonChip,
                                changeTeamBowlerId === p.id && { backgroundColor: '#1e3a8a', borderColor: '#3b82f6' }
                              ]}
                              onPress={() => setChangeTeamBowlerId(p.id)}
                            >
                              <Text style={[
                                styles.quickReasonChipText,
                                changeTeamBowlerId === p.id && { color: '#93c5fd', fontWeight: 'bold' }
                              ]}>
                                🎯 {p.name}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </ScrollView>
                    </View>
                  );
                })()}

                <View style={styles.modalActions}>
                  <TouchableOpacity
                    style={styles.modalCancelBtn}
                    onPress={() => setShowChangeTeamModal(false)}
                  >
                    <Text style={styles.modalCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalConfirmBtn, { backgroundColor: '#d97706' }]}
                    disabled={isSubmittingChangeTeam}
                    onPress={handleChangeTeamSubmit}
                  >
                    {isSubmittingChangeTeam ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.modalConfirmText}>SUBMIT</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* 12. UMPIRE ASSESSMENT MODAL */}
      <Modal
        visible={showUmpireModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowUmpireModal(false);
          setIsUmpire1DropdownOpen(false);
          setIsUmpire2DropdownOpen(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 480, maxHeight: '92%' }]}>
            <View style={styles.revisedModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Text style={{ fontSize: 20 }}>⚖️</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.revisedModalTitle}>UMPIRE ASSESSMENT</Text>
                  <Text style={{ fontSize: 11, color: '#f59e0b', fontWeight: '800' }}>
                    Official Match Arbiter Rating & Pitch Assessment
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.redCloseBtn}
                onPress={() => {
                  setShowUmpireModal(false);
                  setIsUmpire1DropdownOpen(false);
                  setIsUmpire2DropdownOpen(false);
                }}
              >
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 500 }}>
              <View style={{ backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', borderRadius: 8, padding: 8, marginTop: 6 }}>
                <Text style={{ fontSize: 11, color: '#1e40af', lineHeight: 16 }}>
                  💡 <Text style={{ fontWeight: '800' }}>Official Assignment:</Text> Umpires default to the official match schedule. If absent, the scorer can reassign another certified official or enter a custom umpire.
                </Text>
              </View>

              {/* 1. UMPIRE 1 (LEAD UMPIRE) */}
              <View style={{ marginTop: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.fieldSubLabel}>⚖️ UMPIRE 1 (LEAD UMPIRE):</Text>
                  {Boolean(scheduledUmpire1) && (
                    <View style={{ backgroundColor: '#fef3c7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: '#fde68a' }}>
                      <Text style={{ fontSize: 9.5, color: '#92400e', fontWeight: '800' }}>
                        📋 SCHEDULED: {scheduledUmpire1}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Dropdown Button */}
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: 10,
                    backgroundColor: '#f8fafc',
                    borderWidth: 1.5,
                    borderColor: isUmpire1DropdownOpen ? '#3b82f6' : '#cbd5e1',
                    borderRadius: 8,
                    marginTop: 4
                  }}
                  onPress={() => {
                    setIsUmpire1DropdownOpen(!isUmpire1DropdownOpen);
                    setIsUmpire2DropdownOpen(false);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <Text style={{ fontSize: 14 }}>⚖️</Text>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: '#0f172a' }} numberOfLines={1}>
                      {umpire1Name || scheduledUmpire1 || 'Select Field Umpire 1...'}
                    </Text>
                    {Boolean(scheduledUmpire1 && umpire1Name === scheduledUmpire1) && (
                      <View style={{ backgroundColor: '#ecfdf5', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 3 }}>
                        <Text style={{ fontSize: 9.5, color: '#059669', fontWeight: '800' }}>Default</Text>
                      </View>
                    )}
                    {Boolean(isCustomUmpire1) && (
                      <View style={{ backgroundColor: '#fffbeb', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 3 }}>
                        <Text style={{ fontSize: 9.5, color: '#d97706', fontWeight: '800' }}>Custom</Text>
                      </View>
                    )}
                  </View>
                  <Text style={{ fontSize: 12, color: '#64748b' }}>{isUmpire1DropdownOpen ? '▲' : '▼'}</Text>
                </TouchableOpacity>

                {/* Dropdown Popover */}
                {isUmpire1DropdownOpen && (
                  <View style={{
                    backgroundColor: '#ffffff',
                    borderWidth: 1.5,
                    borderColor: '#3b82f6',
                    borderRadius: 8,
                    marginTop: 4,
                    padding: 8,
                    maxHeight: 220,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.12,
                    shadowRadius: 6,
                    elevation: 5
                  }}>
                    <TextInput
                      style={{
                        backgroundColor: '#f1f5f9',
                        borderRadius: 6,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        fontSize: 12,
                        color: '#0f172a',
                        marginBottom: 6
                      }}
                      placeholder="🔍 Search umpire name..."
                      placeholderTextColor="#94a3b8"
                      value={umpire1Search}
                      onChangeText={setUmpire1Search}
                    />

                    <ScrollView nestedScrollEnabled style={{ maxHeight: 160 }}>
                      {/* Option 1: Scheduled by Admin */}
                      {Boolean(scheduledUmpire1) && (
                        <TouchableOpacity
                          style={{
                            paddingVertical: 7,
                            paddingHorizontal: 8,
                            borderRadius: 6,
                            backgroundColor: umpire1Name === scheduledUmpire1 ? '#eff6ff' : 'transparent',
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 2
                          }}
                          onPress={() => {
                            setUmpire1Name(scheduledUmpire1);
                            setIsCustomUmpire1(false);
                            setIsUmpire1DropdownOpen(false);
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                            <Text style={{ fontSize: 12 }}>⭐</Text>
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#1e3a8a' }}>
                                {scheduledUmpire1}
                              </Text>
                              <Text style={{ fontSize: 10, color: '#b45309', fontWeight: '700' }}>Admin Scheduled Default</Text>
                            </View>
                          </View>
                          {umpire1Name === scheduledUmpire1 && <Text style={{ color: '#2563eb', fontWeight: '900', fontSize: 12 }}>✓</Text>}
                        </TouchableOpacity>
                      )}

                      {/* Registered Officials */}
                      {registeredUmpiresList
                        .filter(u => {
                          const name = u.name || u.umpireName || '';
                          return !umpire1Search.trim() || name.toLowerCase().includes(umpire1Search.trim().toLowerCase());
                        })
                        .map(u => {
                          const uName = u.name || u.umpireName || '';
                          const isSel = umpire1Name === uName;
                          return (
                            <TouchableOpacity
                              key={`u1-opt-${u.id || uName}`}
                              style={{
                                paddingVertical: 7,
                                paddingHorizontal: 8,
                                borderRadius: 6,
                                backgroundColor: isSel ? '#eff6ff' : 'transparent',
                                flexDirection: 'row',
                                justifyContent: 'space-between',
                                alignItems: 'center'
                              }}
                              onPress={() => {
                                setUmpire1Name(uName);
                                setIsCustomUmpire1(false);
                                setIsUmpire1DropdownOpen(false);
                              }}
                            >
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                                <Text style={{ fontSize: 12 }}>⚖️</Text>
                                <View style={{ flex: 1 }}>
                                  <Text style={{ fontSize: 12.5, fontWeight: isSel ? '800' : '600', color: isSel ? '#1d4ed8' : '#1e293b' }}>
                                    {uName}
                                  </Text>
                                  {Boolean(u.qualification || u.specialization) && (
                                    <Text style={{ fontSize: 10, color: '#64748b' }}>
                                      {u.qualification || u.specialization}
                                    </Text>
                                  )}
                                </View>
                              </View>
                              {isSel && <Text style={{ color: '#2563eb', fontWeight: '900', fontSize: 12 }}>✓</Text>}
                            </TouchableOpacity>
                          );
                        })}

                      {/* Option: Custom Umpire */}
                      <TouchableOpacity
                        style={{
                          paddingVertical: 8,
                          paddingHorizontal: 8,
                          borderRadius: 6,
                          backgroundColor: isCustomUmpire1 ? '#fef3c7' : '#f8fafc',
                          borderTopWidth: 1,
                          borderTopColor: '#e2e8f0',
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginTop: 4
                        }}
                        onPress={() => {
                          setIsCustomUmpire1(true);
                          setIsUmpire1DropdownOpen(false);
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={{ fontSize: 12 }}>✏️</Text>
                          <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#b45309' }}>
                            Custom / Non-Panel Umpire
                          </Text>
                        </View>
                        {isCustomUmpire1 && <Text style={{ color: '#d97706', fontWeight: '900', fontSize: 12 }}>✓</Text>}
                      </TouchableOpacity>
                    </ScrollView>
                  </View>
                )}

                {/* Custom Umpire 1 Input Field */}
                {isCustomUmpire1 && (
                  <View style={{ marginTop: 6 }}>
                    <Text style={{ fontSize: 10.5, color: '#b45309', fontWeight: '800', marginBottom: 2 }}>
                      ✏️ TYPE CUSTOM UMPIRE 1 NAME:
                    </Text>
                    <TextInput
                      style={[styles.customNameInput, { borderColor: '#f59e0b', backgroundColor: '#fffbeb', paddingVertical: 7 }]}
                      placeholder="Enter custom umpire name..."
                      placeholderTextColor="#94a3b8"
                      value={umpire1Name}
                      onChangeText={setUmpire1Name}
                    />
                  </View>
                )}

                {/* Rating 1 Row */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569' }}>
                    RATING (1-10): <Text style={{ color: '#d97706', fontWeight: '900' }}>{umpire1Rating}/10</Text>
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    {['10', '9', '8', '7', '6'].map((r) => (
                      <TouchableOpacity
                        key={`u1-r-${r}`}
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 4,
                          backgroundColor: umpire1Rating === r ? '#d97706' : '#f1f5f9',
                          borderWidth: 1,
                          borderColor: umpire1Rating === r ? '#b45309' : '#cbd5e1'
                        }}
                        onPress={() => setUmpire1Rating(r)}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '800', color: umpire1Rating === r ? '#ffffff' : '#334155' }}>
                          {r}★
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>

              {/* 2. UMPIRE 2 (SQUARE LEG UMPIRE) */}
              <View style={{ marginTop: 14 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.fieldSubLabel}>⚖️ UMPIRE 2 (SQUARE LEG):</Text>
                  {Boolean(scheduledUmpire2) && (
                    <View style={{ backgroundColor: '#fef3c7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: '#fde68a' }}>
                      <Text style={{ fontSize: 9.5, color: '#92400e', fontWeight: '800' }}>
                        📋 SCHEDULED: {scheduledUmpire2}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Dropdown Button */}
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: 10,
                    backgroundColor: '#f8fafc',
                    borderWidth: 1.5,
                    borderColor: isUmpire2DropdownOpen ? '#3b82f6' : '#cbd5e1',
                    borderRadius: 8,
                    marginTop: 4
                  }}
                  onPress={() => {
                    setIsUmpire2DropdownOpen(!isUmpire2DropdownOpen);
                    setIsUmpire1DropdownOpen(false);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <Text style={{ fontSize: 14 }}>⚖️</Text>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: '#0f172a' }} numberOfLines={1}>
                      {umpire2Name || scheduledUmpire2 || 'Select Field Umpire 2...'}
                    </Text>
                    {Boolean(scheduledUmpire2 && umpire2Name === scheduledUmpire2) && (
                      <View style={{ backgroundColor: '#ecfdf5', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 3 }}>
                        <Text style={{ fontSize: 9.5, color: '#059669', fontWeight: '800' }}>Default</Text>
                      </View>
                    )}
                    {Boolean(isCustomUmpire2) && (
                      <View style={{ backgroundColor: '#fffbeb', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 3 }}>
                        <Text style={{ fontSize: 9.5, color: '#d97706', fontWeight: '800' }}>Custom</Text>
                      </View>
                    )}
                  </View>
                  <Text style={{ fontSize: 12, color: '#64748b' }}>{isUmpire2DropdownOpen ? '▲' : '▼'}</Text>
                </TouchableOpacity>

                {/* Dropdown Popover */}
                {isUmpire2DropdownOpen && (
                  <View style={{
                    backgroundColor: '#ffffff',
                    borderWidth: 1.5,
                    borderColor: '#3b82f6',
                    borderRadius: 8,
                    marginTop: 4,
                    padding: 8,
                    maxHeight: 220,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.12,
                    shadowRadius: 6,
                    elevation: 5
                  }}>
                    <TextInput
                      style={{
                        backgroundColor: '#f1f5f9',
                        borderRadius: 6,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        fontSize: 12,
                        color: '#0f172a',
                        marginBottom: 6
                      }}
                      placeholder="🔍 Search umpire name..."
                      placeholderTextColor="#94a3b8"
                      value={umpire2Search}
                      onChangeText={setUmpire2Search}
                    />

                    <ScrollView nestedScrollEnabled style={{ maxHeight: 160 }}>
                      {/* Option 1: Scheduled by Admin */}
                      {Boolean(scheduledUmpire2) && (
                        <TouchableOpacity
                          style={{
                            paddingVertical: 7,
                            paddingHorizontal: 8,
                            borderRadius: 6,
                            backgroundColor: umpire2Name === scheduledUmpire2 ? '#eff6ff' : 'transparent',
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 2
                          }}
                          onPress={() => {
                            setUmpire2Name(scheduledUmpire2);
                            setIsCustomUmpire2(false);
                            setIsUmpire2DropdownOpen(false);
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                            <Text style={{ fontSize: 12 }}>⭐</Text>
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#1e3a8a' }}>
                                {scheduledUmpire2}
                              </Text>
                              <Text style={{ fontSize: 10, color: '#b45309', fontWeight: '700' }}>Admin Scheduled Default</Text>
                            </View>
                          </View>
                          {umpire2Name === scheduledUmpire2 && <Text style={{ color: '#2563eb', fontWeight: '900', fontSize: 12 }}>✓</Text>}
                        </TouchableOpacity>
                      )}

                      {/* Registered Officials */}
                      {registeredUmpiresList
                        .filter(u => {
                          const name = u.name || u.umpireName || '';
                          return !umpire2Search.trim() || name.toLowerCase().includes(umpire2Search.trim().toLowerCase());
                        })
                        .map(u => {
                          const uName = u.name || u.umpireName || '';
                          const isSel = umpire2Name === uName;
                          return (
                            <TouchableOpacity
                              key={`u2-opt-${u.id || uName}`}
                              style={{
                                paddingVertical: 7,
                                paddingHorizontal: 8,
                                borderRadius: 6,
                                backgroundColor: isSel ? '#eff6ff' : 'transparent',
                                flexDirection: 'row',
                                justifyContent: 'space-between',
                                alignItems: 'center'
                              }}
                              onPress={() => {
                                setUmpire2Name(uName);
                                setIsCustomUmpire2(false);
                                setIsUmpire2DropdownOpen(false);
                              }}
                            >
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                                <Text style={{ fontSize: 12 }}>⚖️</Text>
                                <View style={{ flex: 1 }}>
                                  <Text style={{ fontSize: 12.5, fontWeight: isSel ? '800' : '600', color: isSel ? '#1d4ed8' : '#1e293b' }}>
                                    {uName}
                                  </Text>
                                  {Boolean(u.qualification || u.specialization) && (
                                    <Text style={{ fontSize: 10, color: '#64748b' }}>
                                      {u.qualification || u.specialization}
                                    </Text>
                                  )}
                                </View>
                              </View>
                              {isSel && <Text style={{ color: '#2563eb', fontWeight: '900', fontSize: 12 }}>✓</Text>}
                            </TouchableOpacity>
                          );
                        })}

                      {/* Option: Custom Umpire */}
                      <TouchableOpacity
                        style={{
                          paddingVertical: 8,
                          paddingHorizontal: 8,
                          borderRadius: 6,
                          backgroundColor: isCustomUmpire2 ? '#fef3c7' : '#f8fafc',
                          borderTopWidth: 1,
                          borderTopColor: '#e2e8f0',
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginTop: 4
                        }}
                        onPress={() => {
                          setIsCustomUmpire2(true);
                          setIsUmpire2DropdownOpen(false);
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={{ fontSize: 12 }}>✏️</Text>
                          <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#b45309' }}>
                            Custom / Non-Panel Umpire
                          </Text>
                        </View>
                        {isCustomUmpire2 && <Text style={{ color: '#d97706', fontWeight: '900', fontSize: 12 }}>✓</Text>}
                      </TouchableOpacity>
                    </ScrollView>
                  </View>
                )}

                {/* Custom Umpire 2 Input Field */}
                {isCustomUmpire2 && (
                  <View style={{ marginTop: 6 }}>
                    <Text style={{ fontSize: 10.5, color: '#b45309', fontWeight: '800', marginBottom: 2 }}>
                      ✏️ TYPE CUSTOM UMPIRE 2 NAME:
                    </Text>
                    <TextInput
                      style={[styles.customNameInput, { borderColor: '#f59e0b', backgroundColor: '#fffbeb', paddingVertical: 7 }]}
                      placeholder="Enter custom umpire name..."
                      placeholderTextColor="#94a3b8"
                      value={umpire2Name}
                      onChangeText={setUmpire2Name}
                    />
                  </View>
                )}

                {/* Rating 2 Row */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569' }}>
                    RATING (1-10): <Text style={{ color: '#d97706', fontWeight: '900' }}>{umpire2Rating}/10</Text>
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    {['10', '9', '8', '7', '6'].map((r) => (
                      <TouchableOpacity
                        key={`u2-r-${r}`}
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 4,
                          backgroundColor: umpire2Rating === r ? '#d97706' : '#f1f5f9',
                          borderWidth: 1,
                          borderColor: umpire2Rating === r ? '#b45309' : '#cbd5e1'
                        }}
                        onPress={() => setUmpire2Rating(r)}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '800', color: umpire2Rating === r ? '#ffffff' : '#334155' }}>
                          {r}★
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>

              {/* 3. PITCH REPORT */}
              <View style={{ marginTop: 14 }}>
                <Text style={styles.fieldSubLabel}>🏏 PITCH ASSESSMENT REPORT:</Text>
                <TextInput
                  style={[styles.customNameInput, { marginTop: 4 }]}
                  value={pitchReportInput}
                  onChangeText={setPitchReportInput}
                  placeholder="Pitch condition & behavior..."
                />
                {/* Pitch Quick Chips */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                  {[
                    'Good sporting track with true bounce',
                    'Batting paradise / Fast outfield',
                    'Turning track / Assist for spinners',
                    'Seam friendly / Uneven bounce'
                  ].map((chip) => (
                    <TouchableOpacity
                      key={chip}
                      style={{
                        backgroundColor: pitchReportInput === chip ? '#e0f2fe' : '#f1f5f9',
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 5,
                        borderWidth: 1,
                        borderColor: pitchReportInput === chip ? '#0284c7' : '#cbd5e1'
                      }}
                      onPress={() => setPitchReportInput(chip)}
                    >
                      <Text style={{ fontSize: 10.5, color: pitchReportInput === chip ? '#0369a1' : '#475569', fontWeight: '700' }}>
                        {chip}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* 4. ADDITIONAL COMMENTS */}
              <View style={{ marginTop: 12, marginBottom: 12 }}>
                <Text style={styles.fieldSubLabel}>📝 MATCH NOTES & CONDUCT:</Text>
                <TextInput
                  style={[styles.customNameInput, { marginTop: 4 }]}
                  value={umpireCommentsInput}
                  onChangeText={setUmpireCommentsInput}
                  placeholder="Official observations..."
                />
                {/* Notes Quick Chips */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                  {[
                    'Fair match without disputes',
                    'Disciplined and calm game',
                    'Umpire decisions accepted respectfully'
                  ].map((chip) => (
                    <TouchableOpacity
                      key={chip}
                      style={{
                        backgroundColor: umpireCommentsInput === chip ? '#e0f2fe' : '#f1f5f9',
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 5,
                        borderWidth: 1,
                        borderColor: umpireCommentsInput === chip ? '#0284c7' : '#cbd5e1'
                      }}
                      onPress={() => setUmpireCommentsInput(chip)}
                    >
                      <Text style={{ fontSize: 10.5, color: umpireCommentsInput === chip ? '#0369a1' : '#475569', fontWeight: '700' }}>
                        {chip}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => {
                  setShowUmpireModal(false);
                  setIsUmpire1DropdownOpen(false);
                  setIsUmpire2DropdownOpen(false);
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: '#d97706' }]}
                disabled={isSubmittingUmpire}
                onPress={handleSaveUmpireAssessmentSubmit}
              >
                {isSubmittingUmpire ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.modalConfirmText}>✓ SUBMIT UMPIRE ASSESSMENT</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* REVISED OVERS & TARGET MODAL */}
      <Modal
        visible={showRevisedOversModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRevisedOversModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 460 }]}>
            <View style={styles.revisedModalHeader}>
              <Text style={styles.revisedModalTitle}>
                {matchInfo.currentInningsNumber === 2 ? 'REVISED TARGET & OVERS' : 'REVISED OVERS'}
              </Text>
              <TouchableOpacity
                style={styles.redCloseBtn}
                onPress={() => setShowRevisedOversModal(false)}
              >
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.revisedModalInfo}>
              Click revised overs and fill the fields accordingly and click submit to save the details.
              {matchInfo.currentInningsNumber === 2 ? (
                '\n\n"Revised Target" Option will be available during second innings only. User can update the same many times and same will be replicated in both scoring engine and report brief scores accordingly.'
              ) : ''}
            </Text>

            {/* Quick Switch to DLS & VJD Calculator */}
            <TouchableOpacity
              style={{
                backgroundColor: '#0891b2',
                borderRadius: 8,
                paddingVertical: 10,
                paddingHorizontal: 12,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                marginTop: 10,
                marginBottom: 4,
              }}
              onPress={() => {
                setShowRevisedOversModal(false);
                setShowDlsModal(true);
              }}
              activeOpacity={0.8}
            >
              <Text style={{ fontSize: 16 }}>🧮</Text>
              <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 12.5 }}>
                OPEN DLS & VJD CALCULATOR (AUTO CALCULATE)
              </Text>
            </TouchableOpacity>

            <View style={{ marginTop: 12 }}>
              <Text style={styles.fieldSubLabel}>NUMBER OF OVERS:</Text>
              <TextInput
                style={styles.customNameInput}
                keyboardType="numeric"
                placeholder="e.g. 15"
                placeholderTextColor="#94a3b8"
                value={revisedOversInput}
                onChangeText={setRevisedOversInput}
              />
            </View>

            {matchInfo.currentInningsNumber === 2 && (
              <View style={{ marginTop: 10 }}>
                <Text style={styles.fieldSubLabel}>REVISED TARGET (RUNS):</Text>
                <TextInput
                  style={styles.customNameInput}
                  keyboardType="numeric"
                  placeholder="e.g. 120"
                  placeholderTextColor="#94a3b8"
                  value={revisedTargetInput}
                  onChangeText={setRevisedTargetInput}
                />
              </View>
            )}

            <View style={{ marginTop: 10, marginBottom: 16 }}>
              <Text style={styles.fieldSubLabel}>COMMENTS / REASON:</Text>
              <TextInput
                style={[styles.customNameInput, { height: 60, textAlignVertical: 'top' }]}
                multiline
                placeholder="e.g. Rain interruption reduced match to 15 overs (DLS target)"
                placeholderTextColor="#94a3b8"
                value={revisedCommentsInput}
                onChangeText={setRevisedCommentsInput}
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowRevisedOversModal(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: '#d97706' }]}
                disabled={isSubmittingRevised}
                onPress={handleRevisedOversSubmit}
              >
                {isSubmittingRevised ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.modalConfirmText}>SAVE</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 2b. POSTPONE MATCH MODAL */}
      <Modal
        visible={showPostponeModal && !(clockPickerVisible && clockPickerTarget === 'RESCHEDULE_TIME')}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setIsPostponeReasonDropdownOpen(false);
          setShowPostponeModal(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 520 }]}>
            <View style={styles.revisedModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 20 }}>⏸️</Text>
                <Text style={styles.revisedModalTitle}>POSTPONE MATCH</Text>
              </View>
              <TouchableOpacity
                style={styles.redCloseBtn}
                onPress={() => {
                  setIsPostponeReasonDropdownOpen(false);
                  setShowPostponeModal(false);
                }}
              >
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.revisedModalInfo}>
              As official scorer, you can postpone this match fixture due to weather, pitch hazards, bad light, or safety concerns. Scoring will be frozen and public scorecards updated live.
            </Text>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false} nestedScrollEnabled>
              {/* Primary Pre-set Reason Dropdown */}
              <View style={{ marginTop: 12, position: 'relative', zIndex: 60 }}>
                <Text style={styles.fieldSubLabel}>PRIMARY POSTPONEMENT REASON:</Text>
                <TouchableOpacity
                  style={[
                    styles.penaltyDropdownTrigger,
                    isPostponeReasonDropdownOpen && styles.penaltyDropdownTriggerActive
                  ]}
                  onPress={() => setIsPostponeReasonDropdownOpen(!isPostponeReasonDropdownOpen)}
                  activeOpacity={0.75}
                >
                  <Text style={styles.penaltyDropdownText} numberOfLines={1}>
                    {postponeReason || 'Select Postponement Reason...'}
                  </Text>
                  <Text style={styles.penaltyDropdownArrow}>
                    {isPostponeReasonDropdownOpen ? '▲' : '▼'}
                  </Text>
                </TouchableOpacity>

                {isPostponeReasonDropdownOpen && (
                  <View style={styles.penaltyDropdownMenu}>
                    <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled showsVerticalScrollIndicator={true}>
                      {STANDARD_POSTPONE_REASONS.map((reasonText) => {
                        const isSelected = postponeReason === reasonText;
                        return (
                          <TouchableOpacity
                            key={reasonText}
                            style={[
                              styles.penaltyDropdownItem,
                              isSelected && styles.penaltyDropdownItemActive
                            ]}
                            onPress={() => {
                              setPostponeReason(reasonText);
                              setIsPostponeReasonDropdownOpen(false);
                            }}
                            activeOpacity={0.7}
                          >
                            <Text style={[
                              styles.penaltyDropdownItemText,
                              isSelected && styles.penaltyDropdownItemTextActive
                            ]}>
                              {reasonText}
                            </Text>
                            {isSelected && <Text style={{ color: '#d97706', fontWeight: 'bold' }}>✓</Text>}
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                )}
              </View>

              {/* Custom / Detailed Reason */}
              <Text style={[styles.fieldSubLabel, { marginTop: 12 }]}>CUSTOM / ADDITIONAL REASON (OPTIONAL):</Text>
              <TextInput
                style={[styles.customNameInput, { height: 42 }]}
                placeholder="Or specify custom reason (e.g. Tropical storm alert)"
                placeholderTextColor="#9ca3af"
                value={postponeCustomReason}
                onChangeText={setPostponeCustomReason}
              />

              {/* Current Match Situation Summary */}
              <View style={{ marginTop: 10, padding: 10, backgroundColor: '#fef3c7', borderRadius: 8, borderWidth: 1, borderColor: '#fde68a' }}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#92400e', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  📊 Current Match Situation:
                </Text>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#78350f', marginTop: 2 }}>
                  {balls > 0 || runs > 0 || wickets > 0 || (allInningsList && allInningsList.length > 1)
                    ? `In Play: ${runs}/${wickets} in ${Math.floor(balls / 6)}.${balls % 6} Overs (${matchInfo?.overs || 20} Ov match)`
                    : 'Match Not Started (0 Overs Bowled / Toss Pending)'}
                </Text>
              </View>

              {/* Optional Reschedule Date & Time */}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldSubLabel}>RESCHEDULE DATE (OPTIONAL):</Text>
                  {Platform.OS === 'web' ? (
                    <input
                      type="date"
                      min={new Date().toISOString().split('T')[0]}
                      value={rescheduledDateInput}
                      onChange={(e: any) => handleRescheduledDateChange(e.target.value)}
                      style={{
                        width: '100%',
                        height: 40,
                        backgroundColor: '#ffffff',
                        border: '1px solid #cbd5e1',
                        borderRadius: 8,
                        padding: '0 12px',
                        fontSize: 13,
                        color: '#0f172a',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                  ) : (
                    <TextInput
                      style={[styles.customNameInput, { height: 40 }]}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor="#9ca3af"
                      value={rescheduledDateInput}
                      onChangeText={handleRescheduledDateChange}
                    />
                  )}
                  <Text style={{ fontSize: 10.5, color: '#64748b', marginTop: 3 }}>
                    * Today or future date only
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldSubLabel}>RESCHEDULE TIME (OPTIONAL):</Text>
                  <View style={styles.timeInputContainer}>
                    <TextInput
                      style={[styles.customNameInput, { height: 40, paddingRight: 74 }]}
                      placeholder="e.g. 04:30 pm"
                      placeholderTextColor="#9ca3af"
                      value={rescheduledTimeInput}
                      onChangeText={handleRescheduledTimeChange}
                    />
                    <TouchableOpacity
                      style={styles.fieldClockBtn}
                      onPress={() => {
                        setClockPickerTarget('RESCHEDULE_TIME');
                        setClockPickerVisible(true);
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={{ fontSize: 13 }}>🕒</Text>
                      <Text style={styles.fieldClockBtnText}>Clock</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={{ fontSize: 10.5, color: '#64748b', marginTop: 3 }}>
                    * Future time only
                  </Text>
                </View>
              </View>

              {/* Internal Notes */}
              <Text style={[styles.fieldSubLabel, { marginTop: 10 }]}>OFFICIAL SCORER / MATCH NOTES:</Text>
              <TextInput
                style={[styles.customNameInput, { height: 60, textAlignVertical: 'top' }]}
                placeholder="Details of umpires consultation, playing conditions, inspection time..."
                placeholderTextColor="#9ca3af"
                multiline
                numberOfLines={3}
                value={postponeNotes}
                onChangeText={setPostponeNotes}
              />
            </ScrollView>

            {/* Modal Actions */}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { flex: 1 }]}
                onPress={() => {
                  setIsPostponeReasonDropdownOpen(false);
                  setShowPostponeModal(false);
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.modalCancelText}>CANCEL</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modalConfirmBtn,
                  { flex: 1.5, backgroundColor: '#d97706' },
                  isSubmittingPostpone && { opacity: 0.7 }
                ]}
                onPress={handlePostponeMatch}
                disabled={isSubmittingPostpone}
                activeOpacity={0.8}
              >
                {isSubmittingPostpone ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.modalConfirmText}>CONFIRM POSTPONE</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 3. PLAYING XI EDIT MODAL (Step 1, Step 2, Step 3) */}
      <Modal
        visible={showPlayingXIModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPlayingXIModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 520, maxHeight: '90%' }]}>
            {/* Step 1: Select Team */}
            {playingXIStep === 1 && (
              <View>
                <View style={styles.revisedModalHeader}>
                  <Text style={styles.revisedModalTitle}>PLAYING XI EDIT</Text>
                  <TouchableOpacity
                    style={styles.redCloseBtn}
                    onPress={() => setShowPlayingXIModal(false)}
                  >
                    <Text style={styles.redCloseBtnText}>✕</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.revisedModalInfo}>
                  Select team to edit playing XI. Note: This option is applicable only for players who have not batted/bowled a single delivery.
                </Text>

                <View style={{ marginTop: 16, marginBottom: 20 }}>
                  <Text style={styles.fieldSubLabel}>SELECT TEAM:</Text>
                  <TouchableOpacity
                    style={[
                      styles.teamSelectCard,
                      playingXITeam === 'A' && styles.teamSelectCardActive
                    ]}
                    onPress={() => setPlayingXITeam('A')}
                  >
                    <Text style={[styles.teamSelectCardText, playingXITeam === 'A' && styles.teamSelectCardTextActive]}>
                      {matchInfo.teamA}
                    </Text>
                    {playingXITeam === 'A' && <Text style={styles.teamSelectCheck}>✓</Text>}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.teamSelectCard,
                      playingXITeam === 'B' && styles.teamSelectCardActive,
                      { marginTop: 8 }
                    ]}
                    onPress={() => setPlayingXITeam('B')}
                  >
                    <Text style={[styles.teamSelectCardText, playingXITeam === 'B' && styles.teamSelectCardTextActive]}>
                      {matchInfo.teamB}
                    </Text>
                    {playingXITeam === 'B' && <Text style={styles.teamSelectCheck}>✓</Text>}
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[styles.modalConfirmBtn, { backgroundColor: '#d97706', width: '100%' }]}
                  onPress={handlePlayingXITeamProceed}
                >
                  <Text style={[styles.modalConfirmText, { textAlign: 'center' }]}>PROCEED</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Step 2: Squad Selection with Checkboxes */}
            {playingXIStep === 2 && (
              <View style={{ flex: 1 }}>
                <View style={styles.revisedModalHeader}>
                  <View>
                    <Text style={styles.revisedModalTitle}>SELECT PLAYERS</Text>
                    <Text style={styles.drawerSubtitle}>{playingXITeam === 'A' ? matchInfo.teamA : matchInfo.teamB}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.redCloseBtn}
                    onPress={() => setPlayingXIStep(1)}
                  >
                    <Text style={styles.redCloseBtnText}>←</Text>
                  </TouchableOpacity>
                </View>
                <Text style={[styles.revisedModalInfo, { fontSize: 11 }]}>
                  🔒 Players who have already batted or bowled cannot be replaced. Uncheck available player to replace with bench member.
                </Text>

                <ScrollView style={{ maxHeight: 320, marginTop: 10 }}>
                  {(playingXITeam === 'A' ? battingSquad : bowlingSquad).map((p: any) => {
                    const isSelected = selectedPlayingXI.includes(p.id);
                    // Check if player is locked (striker, nonStriker, dismissed, or bowler with overs)
                    const isBatted = p.id === striker?.id || p.id === nonStriker?.id || dismissedBatters.includes(p.id);
                    const isBowled = bowler?.id === p.id || (p.overs && parseFloat(p.overs) > 0);
                    const isLocked = isBatted || isBowled;

                    return (
                      <TouchableOpacity
                        key={p.id}
                        style={[
                          styles.playerCheckRow,
                          isSelected && styles.playerCheckRowSelected,
                          isLocked && styles.playerCheckRowLocked
                        ]}
                        onPress={() => handlePlayingXIToggle(p.id, isLocked)}
                        activeOpacity={0.7}
                      >
                        <View style={[styles.checkboxBox, isSelected && styles.checkboxBoxChecked]}>
                          {isSelected && <Text style={styles.checkboxTick}>✓</Text>}
                        </View>
                        <View style={{ flex: 1, marginLeft: 10 }}>
                          <Text style={[styles.playerNameText, isSelected && styles.playerNameTextSelected]}>
                            {p.name}
                          </Text>
                          <Text style={styles.playerRoleSub}>{p.role || 'BATTER'} {p.jersey_number ? `• #${p.jersey_number}` : ''}</Text>
                        </View>
                        {isLocked && (
                          <View style={styles.lockedBadge}>
                            <Text style={styles.lockedBadgeText}>🔒 In Play</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <View style={styles.squadBottomBar}>
                  <View style={[styles.playerCountBadge, selectedPlayingXI.length === 11 ? styles.countBadgeGreen : styles.countBadgeRed]}>
                    <Text style={styles.playerCountText}>{selectedPlayingXI.length} Players Selected</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      style={styles.modalCancelBtn}
                      onPress={() => setPlayingXIStep(1)}
                    >
                      <Text style={styles.modalCancelText}>✕</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalConfirmBtn, { backgroundColor: '#0284c7' }]}
                      disabled={selectedPlayingXI.length !== 11}
                      onPress={() => setPlayingXIStep(3)}
                    >
                      <Text style={styles.modalConfirmText}>Next: Order ✓</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                  <TouchableOpacity
                    onPress={() => {
                      setIsWalkover(w => !w);
                      if (!isWalkover) {
                        setBonusPointWinner(undefined);
                        setBonusPointLoserPenalty(false);
                      }
                    }}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: isWalkover ? '#dc2626' : '#cbd5e1',
                      backgroundColor: isWalkover ? '#fef2f2' : '#f8fafc'
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: isWalkover ? '#991b1b' : '#334155' }}>
                      {isWalkover
                        ? `✅ Walkover (+${tournamentRules?.points_walkover_win ?? 4} / ${tournamentRules?.points_walkover_loss ?? -1})`
                        : 'Walkover Win'}
                    </Text>
                  </TouchableOpacity>
                  {!isWalkover && (
                    <>
                      <TouchableOpacity
                        onPress={() => setBonusPointWinner(b => b === undefined ? true : (b ? false : undefined))}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 7,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: bonusPointWinner === true ? '#059669' : bonusPointWinner === false ? '#dc2626' : '#0284c7',
                          backgroundColor: bonusPointWinner === true ? '#ecfdf5' : bonusPointWinner === false ? '#fef2f2' : '#f0f9ff'
                        }}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: bonusPointWinner === true ? '#065f46' : bonusPointWinner === false ? '#991b1b' : '#0369a1' }}>
                          {bonusPointWinner === true
                            ? `✅ Bonus Win (+${tournamentRules?.points_bonus_win ?? 1})`
                            : bonusPointWinner === false
                              ? `❌ Bonus Win (Off)`
                              : `⚡ Bonus Win (+${tournamentRules?.points_bonus_win ?? 1} Auto 1.25x RR)`}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setBonusPointLoserPenalty(b => !b)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 7,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: bonusPointLoserPenalty ? '#d97706' : '#cbd5e1',
                          backgroundColor: bonusPointLoserPenalty ? '#fffbeb' : '#f8fafc'
                        }}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: bonusPointLoserPenalty ? '#92400e' : '#334155' }}>
                          {bonusPointLoserPenalty ? `✅ Loser Penalty (${tournamentRules?.points_bonus_loss ?? -1})` : `Loser Penalty (${tournamentRules?.points_bonus_loss ?? -1})`}
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </View>
            )}

            {/* Step 3: Players Order Screen */}
            {playingXIStep === 3 && (
              <View style={{ flex: 1 }}>
                <View style={styles.revisedModalHeader}>
                  <View>
                    <Text style={styles.revisedModalTitle}>PLAYERS ORDER</Text>
                    <Text style={styles.drawerSubtitle}>{playingXITeam === 'A' ? matchInfo.teamA : matchInfo.teamB}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.redCloseBtn}
                    onPress={() => setPlayingXIStep(2)}
                  >
                    <Text style={styles.redCloseBtnText}>←</Text>
                  </TouchableOpacity>
                </View>
                <Text style={[styles.revisedModalInfo, { fontSize: 11 }]}>
                  Review playing XI batting lineup. Click tick symbol to save the changes.
                </Text>

                <ScrollView style={{ maxHeight: 320, marginTop: 10 }}>
                  {selectedPlayingXI.map((pid, idx) => {
                    const allPlayers = [...battingSquad, ...bowlingSquad];
                    const pObj = allPlayers.find(p => p.id === pid) || { name: pid, role: 'BATTER' };
                    const isKeeper = pObj.role === 'WICKET_KEEPER' || idx === 1;
                    const isCaptain = idx === 3;

                    return (
                      <View key={pid} style={styles.orderPlayerRow}>
                        <Text style={styles.orderNumber}>{idx + 1}</Text>
                        <View style={{ flex: 1, marginLeft: 10 }}>
                          <Text style={styles.orderPlayerName}>{pObj.name}</Text>
                          <Text style={styles.playerRoleSub}>{pObj.role || 'BATTER'}</Text>
                        </View>
                        {isCaptain && (
                          <View style={[styles.roleBadge, { backgroundColor: '#fef3c7', borderColor: '#fcd34d' }]}>
                            <Text style={[styles.roleBadgeText, { color: '#b45309' }]}>CAPTAIN</Text>
                          </View>
                        )}
                        {isKeeper && (
                          <View style={[styles.roleBadge, { backgroundColor: '#e0f2fe', borderColor: '#7dd3fc', marginLeft: 4 }]}>
                            <Text style={[styles.roleBadgeText, { color: '#0369a1' }]}>WICKET KEEPER</Text>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </ScrollView>

                <View style={[styles.modalActions, { marginTop: 14 }]}>
                  <TouchableOpacity
                    style={styles.modalCancelBtn}
                    onPress={() => setPlayingXIStep(2)}
                  >
                    <Text style={styles.modalCancelText}>Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalConfirmBtn, { backgroundColor: '#0284c7' }]}
                    disabled={isSubmittingPlayingXI}
                    onPress={handlePlayingXISubmit}
                  >
                    {isSubmittingPlayingXI ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.modalConfirmText}>Save Playing XI ✓</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* 4. END MATCH & SUPER OVER MODAL */}
      <Modal
        visible={showEndMatchModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEndMatchModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 460 }]}>
            <View style={styles.revisedModalHeader}>
              <Text style={styles.revisedModalTitle}>END MATCH</Text>
              <TouchableOpacity
                style={styles.redCloseBtn}
                onPress={() => setShowEndMatchModal(false)}
              >
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.revisedModalInfo}>
              Declare match result or conduct T20 Super Over if scores are tied.
            </Text>

            <View style={{ marginTop: 12 }}>
              <Text style={styles.fieldSubLabel}>RESULT:</Text>
              <View style={styles.categoryGrid}>
                {[
                  { key: 'WIN', label: 'Match Won', desc: 'Select winning team' },
                  { key: 'TIE', label: 'Match Tied', desc: 'Tie / Super Over option' },
                  { key: 'NO_RESULT', label: 'No Result', desc: 'Weather / incomplete' },
                  { key: 'ABANDONED', label: 'Abandoned', desc: 'Match abandoned' }
                ].map((res) => (
                  <TouchableOpacity
                    key={res.key}
                    style={[styles.categoryOption, endMatchResult === res.key && styles.categoryOptionActive]}
                    onPress={() => setEndMatchResult(res.key as any)}
                  >
                    <Text style={[styles.categoryOptionText, endMatchResult === res.key && styles.categoryOptionTextActive]}>
                      {res.label}
                    </Text>
                    <Text style={styles.categoryOptionDesc}>{res.desc}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {endMatchResult === 'WIN' && (
              <View style={{ marginTop: 10 }}>
                <Text style={styles.fieldSubLabel}>WINNER TEAM:</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[
                      styles.choiceChip,
                      winnerTeamId === matchInfo.teamAId && styles.choiceChipActive
                    ]}
                    onPress={() => setWinnerTeamId(matchInfo.teamAId)}
                  >
                    <Text style={[styles.choiceChipText, winnerTeamId === matchInfo.teamAId && styles.choiceChipTextActive]}>
                      {matchInfo.teamA}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.choiceChip,
                      winnerTeamId === matchInfo.teamBId && styles.choiceChipActive
                    ]}
                    onPress={() => setWinnerTeamId(matchInfo.teamBId)}
                  >
                    <Text style={[styles.choiceChipText, winnerTeamId === matchInfo.teamBId && styles.choiceChipTextActive]}>
                      {matchInfo.teamB}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* T20 SUPER OVER SECTION (From Manual) */}
            {endMatchResult === 'TIE' && (
              <View style={styles.superOverCard}>
                <Text style={styles.superOverCardTitle}>⚡ T20 MATCH – SUPER OVER</Text>
                <Text style={styles.superOverCardSub}>
                  In T20 format Super over can be done. Give Result as tie — if super over click yes and select batting team and continue.
                </Text>

                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 12 }}>
                  <Text style={styles.fieldSubLabel}>Super over:</Text>
                  <TouchableOpacity
                    style={[styles.superOverChoiceBtn, isSuperOverSelected && styles.superOverChoiceBtnActive]}
                    onPress={() => setIsSuperOverSelected(true)}
                  >
                    <Text style={[styles.superOverChoiceText, isSuperOverSelected && styles.superOverChoiceTextActive]}>Yes</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.superOverChoiceBtn, !isSuperOverSelected && styles.superOverChoiceBtnActive]}
                    onPress={() => setIsSuperOverSelected(false)}
                  >
                    <Text style={[styles.superOverChoiceText, !isSuperOverSelected && styles.superOverChoiceTextActive]}>No</Text>
                  </TouchableOpacity>
                </View>

                {isSuperOverSelected && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={styles.fieldSubLabel}>SELECT BATTING TEAM (SUPER OVER):</Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                      <TouchableOpacity
                        style={[
                          styles.choiceChip,
                          superOverBattingTeam === matchInfo.teamAId && styles.choiceChipActive
                        ]}
                        onPress={() => setSuperOverBattingTeam(matchInfo.teamAId)}
                      >
                        <Text style={[styles.choiceChipText, superOverBattingTeam === matchInfo.teamAId && styles.choiceChipTextActive]}>
                          {matchInfo.teamA}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.choiceChip,
                          superOverBattingTeam === matchInfo.teamBId && styles.choiceChipActive
                        ]}
                        onPress={() => setSuperOverBattingTeam(matchInfo.teamBId)}
                      >
                        <Text style={[styles.choiceChipText, superOverBattingTeam === matchInfo.teamBId && styles.choiceChipTextActive]}>
                          {matchInfo.teamB}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            )}

            <View style={{ marginTop: 10, marginBottom: 16 }}>
              <Text style={styles.fieldSubLabel}>PLAYER OF THE MATCH (OPTIONAL):</Text>
              <TextInput
                style={styles.customNameInput}
                placeholder="e.g. Suresh Kumar"
                placeholderTextColor="#94a3b8"
                value={playerOfMatchInput}
                onChangeText={setPlayerOfMatchInput}
              />
            </View>

            {/* Result Summary Preview Before Submission */}
            <View style={{ marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A' }}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#92400E' }}>
                RESULT SUMMARY PREVIEW
              </Text>
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0F172A', marginTop: 2 }}>
                {endMatchResult === 'WIN'
                  ? `${winnerTeamId === matchInfo?.teamAId ? matchInfo?.teamA : matchInfo?.teamB} ${isWalkover ? 'won by Walkover' : 'won the match'}`
                  : endMatchResult === 'NO_RESULT'
                    ? 'No Result (Points shared per tournament rules)'
                    : endMatchResult === 'ABANDONED'
                      ? 'Match Abandoned (Points shared per tournament rules)'
                      : isSuperOverSelected
                        ? 'Match Tied — Proceeding to Super Over'
                        : 'Match Tied'}
              </Text>
              {matchInfo?.status === 'COMPLETED' && (
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#DC2626', marginTop: 4 }}>
                  ✓ Official result already submitted.
                </Text>
              )}
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowEndMatchModal(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalConfirmBtn,
                  {
                    backgroundColor: isSuperOverSelected && endMatchResult === 'TIE' ? '#059669' : '#dc2626',
                    opacity: isSubmittingEndMatch || matchInfo?.status === 'COMPLETED' ? 0.5 : 1
                  }
                ]}
                disabled={isSubmittingEndMatch || matchInfo?.status === 'COMPLETED'}
                onPress={handleEndMatchSubmit}
              >
                {isSubmittingEndMatch ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.modalConfirmText}>
                    {matchInfo?.status === 'COMPLETED'
                      ? 'Result Submitted'
                      : isSuperOverSelected && endMatchResult === 'TIE'
                        ? 'Start Super Over ▶'
                        : 'End Match'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 5. EXIT SCREEN CONFIRMATION MODAL */}
      <Modal
        visible={showExitModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowExitModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 420 }]}>
            <View style={styles.revisedModalHeader}>
              <Text style={styles.revisedModalTitle}>EXIT SCREEN</Text>
              <TouchableOpacity
                style={styles.redCloseBtn}
                onPress={() => setShowExitModal(false)}
              >
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={[styles.revisedModalInfo, { marginVertical: 14 }]}>
              Click "Exit Screen" menu to exit from the scoring engine and give yes to exit. All recorded scores and deliveries are safely preserved in the database.
            </Text>

            <View style={[styles.modalActions, { flexWrap: 'wrap', gap: 8 }]}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowExitModal(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: '#1e3a8a' }]}
                onPress={() => {
                  setShowExitModal(false);
                  navigate('Dashboard');
                }}
              >
                <Text style={styles.modalConfirmText}>📋 Match List</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: '#dc2626' }]}
                onPress={() => {
                  setShowExitModal(false);
                  if (Platform.OS === 'web' && typeof window !== 'undefined') {
                    try {
                      localStorage.setItem('cfvd_last_app_screen', 'Home');
                      localStorage.removeItem('cfvd_last_scorer_match_id');
                      localStorage.removeItem('cfvd_last_scorer_screen');
                      window.location.href = '/';
                      return;
                    } catch (_e) { }
                  }
                  if (typeof onExit === 'function') {
                    onExit('Home');
                  }
                  try {
                    router.replace('/');
                  } catch (_e) {
                    try { router.push('/'); } catch (_e2) { }
                  }
                }}
              >
                <Text style={styles.modalConfirmText}>🌐 Exit to Website</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 6. END INNINGS MODAL */}
      {(() => {
        const currentBattingTeam = (matchInfo?.currentInningsNumber === 2)
          ? (matchInfo?.teamB || 'Team B')
          : (matchInfo?.battingTeam || matchInfo?.teamA || 'Team A');

        const currentBowlingTeam = (matchInfo?.currentInningsNumber === 2)
          ? (matchInfo?.teamA || 'Team A')
          : (matchInfo?.bowlingTeam || matchInfo?.teamB || 'Team B');

        const targetToChase = (runs || 0) + 1;
        const currentRunRate = balls > 0 ? (runs / (balls / 6)).toFixed(2) : '0.00';
        const totalMatchOvers = matchInfo?.revisedOvers || matchInfo?.overs || 20;
        const requiredRunRate = totalMatchOvers > 0 ? (targetToChase / totalMatchOvers).toFixed(2) : '0.00';

        return (
          <Modal visible={showEndModal} transparent animationType="fade" onRequestClose={() => setShowEndModal(false)}>
            <View style={styles.modalOverlay}>
              <View style={styles.endInningsModalCard}>
                {/* Header with Title & Close button */}
                <View style={styles.endInningsHeader}>
                  <View>
                    <View style={styles.endInningsBadge}>
                      <Text style={styles.endInningsBadgeText}>CFVD OFFICIAL MATCH SCORING</Text>
                    </View>
                    <Text style={styles.endInningsTitle}>End Match</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.endInningsCloseBtn}
                    onPress={() => setShowEndModal(false)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.endInningsCloseBtnText}>✕</Text>
                  </TouchableOpacity>
                </View>

                {/* Centered Cricket Artwork Image Banner */}
                <View style={styles.endInningsArtworkContainer}>
                  <Image
                    source={IMG_END_INNINGS}
                    style={styles.endInningsImage}
                    resizeMode="contain"
                  />
                  <View style={styles.endInningsInningsTag}>
                    <Text style={styles.endInningsInningsTagText}>
                      {matchInfo?.currentInningsNumber === 2 ? '2ND INNINGS CONCLUSION' : '1ST INNINGS CONCLUSION'}
                    </Text>
                  </View>
                </View>

                {/* Team and Concluded Innings Score Details */}
                <View style={styles.endInningsTeamCard}>
                  <View style={styles.endInningsTeamRow}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.endInningsTeamRole}>BATTING TEAM</Text>
                      <Text style={styles.endInningsTeamName} numberOfLines={1}>
                        {currentBattingTeam}
                      </Text>
                    </View>
                    <View style={styles.endInningsScoreBadge}>
                      <Text style={styles.endInningsScoreNumber}>{runs}/{wickets}</Text>
                      <Text style={styles.endInningsOversText}>({getOvers(balls)} Ov)</Text>
                    </View>
                  </View>

                  {/* Run Rate & Opponent Details */}
                  <View style={styles.endInningsStatsGrid}>
                    <View style={styles.endInningsStatCol}>
                      <Text style={styles.endInningsStatLabel}>Run Rate</Text>
                      <Text style={styles.endInningsStatValue}>{currentRunRate} RPO</Text>
                    </View>
                    <View style={styles.endInningsStatDivider} />
                    <View style={styles.endInningsStatCol}>
                      <Text style={styles.endInningsStatLabel}>Bowling / Opponent</Text>
                      <Text style={styles.endInningsStatValue} numberOfLines={1}>{currentBowlingTeam}</Text>
                    </View>
                    {matchInfo?.currentInningsNumber !== 2 && (
                      <>
                        <View style={styles.endInningsStatDivider} />
                        <View style={styles.endInningsStatCol}>
                          <Text style={styles.endInningsStatLabel}>Target for Chase</Text>
                          <Text style={[styles.endInningsStatValue, { color: '#b45309', fontWeight: 'bold' }]}>
                            {targetToChase} Runs ({requiredRunRate} RRR)
                          </Text>
                        </View>
                      </>
                    )}
                  </View>
                </View>

                {/* Confirmation Box */}
                <View style={styles.endInningsConfirmBox}>
                  <Text style={styles.endInningsConfirmQuestion}>Are you sure you want to end this match?</Text>
                  <Text style={styles.endInningsConfirmSub}>
                    This will conclude the current match/innings and transition to the Summary / Scorecard.
                  </Text>
                </View>

                {/* Action Buttons */}
                <View style={styles.endInningsActionsRow}>
                  <TouchableOpacity
                    style={styles.endInningsCancelBtn}
                    onPress={() => setShowEndModal(false)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.endInningsCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.endInningsConfirmSubmitBtn}
                    onPress={handleEndInningsSubmit}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.endInningsConfirmSubmitText}>End Match ✓</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        );
      })()}


      {/* 15. MORE RUNS MODAL (Enhanced with Reason Selector & Custom Input) */}
      <Modal
        visible={showMoreRunsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMoreRunsModal(false)}
      >
        <View style={[styles.modalOverlay, { paddingVertical: 16, paddingHorizontal: 12 }]}>
          <View style={[styles.modalContent, { maxWidth: 440, width: '94%', maxHeight: '90%', borderRadius: 16, borderWidth: 1.5, borderColor: '#3b82f6', padding: 0, overflow: 'hidden' }]}>
            <View style={[styles.revisedModalHeader, { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, marginBottom: 0, borderBottomWidth: 1, borderBottomColor: '#e2e8f0', backgroundColor: '#f8fafc' }]}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 8 }}>
                <Text style={{ fontSize: 18 }}>🏃</Text>
                <Text style={[styles.revisedModalTitle, { color: '#1e40af', flexShrink: 1 }]} numberOfLines={1}>MORE RUNS OFF DELIVERY</Text>
              </View>
              <TouchableOpacity
                style={styles.redCloseBtn}
                onPress={() => {
                  setMoreRunsReasonKey('');
                  setMoreRunsReason('');
                  setCustomMoreRunsReason('');
                  setShowMoreRunsModal(false);
                }}
              >
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ flexShrink: 1 }}
              contentContainerStyle={{ padding: 16, paddingTop: 12 }}
              showsVerticalScrollIndicator={true}
              keyboardShouldPersistTaps="handled"
            >

              <Text style={{ fontSize: 12, color: '#64748b', marginBottom: 8, fontWeight: '500' }}>
                Select run value, delivery reason, or apply a Tournament Rule Violation penalty:
              </Text>

              {/* Active Tournament Rule Context Banner */}
              {(() => {
                const ppOv = Number(tournamentRules?.powerplay_overs ?? 5);
                const curOv = Math.floor((balls || 0) / 6) + 1;
                const inPP = curOv <= ppOv;
                const maxOut = inPP
                  ? Number(tournamentRules?.max_outside_powerplay ?? 2)
                  : Number(tournamentRules?.max_outside_post_powerplay ?? 5);
                return (
                  <View style={{
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 8,
                    backgroundColor: inPP ? '#fef3c7' : '#f1f5f9',
                    borderWidth: 1,
                    borderColor: inPP ? '#f59e0b' : '#cbd5e1',
                    marginBottom: 10
                  }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: inPP ? '#92400e' : '#334155' }}>
                      {inPP ? `⚡ Powerplay Active (Ov ${curOv}/${ppOv})` : `🛡️ Post-Powerplay (Ov ${curOv})`} • Max {maxOut} Outside • Max {tournamentRules?.max_on_side_fielders ?? 5} Leg-Side • Max {tournamentRules?.max_on_side_behind_crease ?? 2} Behind Crease
                    </Text>
                  </View>
                );
              })()}

              {/* Quick Run Selection Buttons */}
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#1e293b', textTransform: 'uppercase', marginBottom: 6 }}>
                1. SELECT RUNS TO AWARD:
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                {[5, 7, 8, 9, 10, 11].map((r) => {
                  const isSelected = moreRunsSelected === r;
                  return (
                    <TouchableOpacity
                      key={`more-${r}`}
                      style={{
                        width: 54,
                        height: 42,
                        borderRadius: 8,
                        backgroundColor: isSelected ? '#2563eb' : '#f1f5f9',
                        borderWidth: 1.5,
                        borderColor: isSelected ? '#1d4ed8' : '#cbd5e1',
                        justifyContent: 'center',
                        alignItems: 'center'
                      }}
                      onPress={() => handleMoreRunsSelect(r)}
                    >
                      <Text style={{ fontSize: 17, fontWeight: '900', color: isSelected ? '#ffffff' : '#1e293b' }}>{r}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Reason Selection Options */}
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#1e293b', textTransform: 'uppercase', marginBottom: 6 }}>
                2. SELECT DELIVERY REASON:
              </Text>
              <View style={{ gap: 6, marginBottom: 12 }}>
                {[
                  { key: 'WIDE', label: `Wide + ${moreRunsSelected - 1} (Overthrow/Boundary)` },
                  { key: 'NO_BALL', label: `No Ball + ${moreRunsSelected - 1} (Bat Boundary)` },
                  { key: 'OVERTHROW', label: `${moreRunsSelected} Overthrow Runs (All Extras)` },
                  { key: 'RUNNING', label: `${moreRunsSelected} Running Runs (Between Wickets)` },
                  { key: 'PENALTY', label: `Penalty 5 Runs (Law 28 - Helmet Hit)` },
                  { key: 'FIELDING_VIOLATION_NB', label: `🚫 Rule 8 Fielding Violation → No-Ball (+1 Run${tournamentRules?.free_hit_on_all_noballs !== false ? ' + Free Hit' : ''})` },
                  { key: 'RULE_PENALTY_RUNS', label: `⚖️ Rule Break → +${moreRunsSelected} Penalty Runs (Law 41 / Unfair Play)` },
                  { key: 'OFFICIAL_WARNING', label: `⚠️ Rule Break → Official Umpire Warning (0 Runs)` }
                ].map((reasonItem) => {
                  const isSelected = moreRunsReasonKey === reasonItem.key;
                  return (
                    <TouchableOpacity
                      key={`reason-opt-${reasonItem.key}`}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingVertical: 7,
                        paddingHorizontal: 10,
                        borderRadius: 8,
                        backgroundColor: isSelected ? '#eff6ff' : '#f8fafc',
                        borderWidth: 1.2,
                        borderColor: isSelected ? '#3b82f6' : '#e2e8f0'
                      }}
                      onPress={() => {
                        setMoreRunsReasonKey(reasonItem.key);
                        setMoreRunsReason(reasonItem.label);
                        setCustomMoreRunsReason('');
                      }}
                    >
                      <View style={{
                        width: 16,
                        height: 16,
                        borderRadius: 8,
                        borderWidth: 1.5,
                        borderColor: isSelected ? '#2563eb' : '#94a3b8',
                        backgroundColor: isSelected ? '#2563eb' : '#ffffff',
                        marginRight: 8,
                        justifyContent: 'center',
                        alignItems: 'center'
                      }}>
                        {isSelected && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#ffffff' }} />}
                      </View>
                      <Text style={{ fontSize: 12, fontWeight: isSelected ? '800' : '600', color: isSelected ? '#1d4ed8' : '#334155' }}>
                        {reasonItem.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Custom Reason Input (Last entry) */}
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>
                ✍️ OR TYPE CUSTOM REASON:
              </Text>
              <TextInput
                style={{
                  backgroundColor: '#ffffff',
                  borderWidth: 1.2,
                  borderColor: customMoreRunsReason.trim() ? '#2563eb' : '#cbd5e1',
                  borderRadius: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  fontSize: 12.5,
                  color: '#0f172a',
                  marginBottom: 14
                }}
                placeholder="e.g. Overthrow + boundary 4, short run, misfield..."
                placeholderTextColor="#94a3b8"
                value={customMoreRunsReason}
                onChangeText={(text) => {
                  setCustomMoreRunsReason(text);
                  if (text.trim()) {
                    setMoreRunsReasonKey('');
                    setMoreRunsReason('');
                  }
                }}
              />

              {/* Confirm Submit Button - Strictly Disabled until Reason is chosen or typed */}
              {(() => {
                const hasReason = Boolean(customMoreRunsReason.trim() || moreRunsReasonKey || moreRunsReason);
                return (
                  <View>
                    <TouchableOpacity
                      disabled={!hasReason}
                      style={{
                        backgroundColor: hasReason ? '#2563eb' : '#94a3b8',
                        borderRadius: 10,
                        paddingVertical: 12,
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: hasReason ? 1 : 0.65
                      }}
                      onPress={handleAwardMoreRuns}
                      activeOpacity={hasReason ? 0.85 : 1}
                    >
                      <Text style={{ color: '#ffffff', fontSize: 13.5, fontWeight: '900', letterSpacing: 0.5 }}>
                        {!hasReason
                          ? `Select or Type a Reason to Award ${moreRunsSelected} Runs`
                          : moreRunsReasonKey === 'PENALTY'
                            ? 'Award 5 Penalty Runs ✓'
                            : moreRunsReasonKey === 'FIELDING_VIOLATION_NB'
                              ? 'Award No-Ball (+1 Run) ✓'
                              : moreRunsReasonKey === 'OFFICIAL_WARNING'
                                ? 'Log Official Warning (0 Runs) ✓'
                                : `Award ${moreRunsSelected} Runs ✓`}
                      </Text>
                    </TouchableOpacity>
                    {!hasReason && (
                      <Text style={{ fontSize: 11, color: '#ef4444', textAlign: 'center', marginTop: 6, fontWeight: '600' }}>
                        * Please select a reason above or type a custom reason to enable run awarding.
                      </Text>
                    )}
                  </View>
                );
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* BOWLER SUBSTITUTED DEDICATED VISUAL MODAL (MCC LAW 2.3 & 17.8) */}
      <Modal
        visible={showBowlerSubstitutedModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowBowlerSubstitutedModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 440, width: '92%', padding: 0, overflow: 'hidden', borderRadius: 16, borderWidth: 1.5, borderColor: '#f59e0b' }]}>
            {/* 16:9 Banner Image */}
            <View style={{ width: '100%', height: 180, position: 'relative', backgroundColor: '#0f172a' }}>
              <Image
                source={require('../../../assets/popups/popup_bowled.jpg')}
                style={{ width: '100%', height: '100%' }}
                resizeMode="cover"
              />
              <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)' }} />

              {/* Top Left Badge */}
              <View style={{ position: 'absolute', top: 12, left: 12, backgroundColor: '#dc2626', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: '#fca5a5' }}>
                <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '900', letterSpacing: 0.5 }}>MCC LAW 2.3 & 17.8</Text>
              </View>

              {/* Close Button */}
              <TouchableOpacity
                style={{ position: 'absolute', top: 10, right: 10, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' }}
                onPress={() => setShowBowlerSubstitutedModal(false)}
              >
                <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: 'bold' }}>✕</Text>
              </TouchableOpacity>

              {/* Banner Floating Title */}
              <View style={{ position: 'absolute', bottom: 12, left: 14, right: 14 }}>
                <View style={{ backgroundColor: '#f59e0b', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4, alignSelf: 'flex-start', marginBottom: 4 }}>
                  <Text style={{ color: '#1e293b', fontSize: 10, fontWeight: '900' }}>⚡ {bowlerSubstitutedData?.reason || 'BOWLER INJURED'}</Text>
                </View>
                <Text style={{ color: '#ffffff', fontSize: 18, fontWeight: '900', textShadowColor: '#000', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 }}>
                  BOWLER SUBSTITUTED
                </Text>
              </View>
            </View>

            {/* Modal Body with Old Bowler & New Bowler Cards */}
            <View style={{ padding: 16 }}>
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                {/* Old Bowler Card */}
                <View style={{ flex: 1, backgroundColor: '#fef2f2', borderColor: '#fecaca', borderWidth: 1, borderRadius: 10, padding: 10 }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#b91c1c', marginBottom: 4 }}>OUTGOING BOWLER</Text>
                  <Text style={{ fontSize: 13, fontWeight: '900', color: '#1e293b', marginBottom: 6 }} numberOfLines={1}>
                    {bowlerSubstitutedData?.oldBowlerName}
                  </Text>
                  <View style={{ gap: 2 }}>
                    <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '600' }}>
                      Ov Bowled: <Text style={{ fontWeight: '800', color: '#0f172a' }}>{bowlerSubstitutedData?.oversBowledByOldBowler} Ov</Text>
                    </Text>
                    <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '600' }}>
                      Over {bowlerSubstitutedData?.currentOverNumber}: <Text style={{ fontWeight: '800', color: '#dc2626' }}>{bowlerSubstitutedData?.ballsBowledByOldBowler} balls bowled</Text>
                    </Text>
                  </View>
                </View>

                {/* New Bowler Card */}
                <View style={{ flex: 1, backgroundColor: '#f0fdf4', borderColor: '#bbf7d0', borderWidth: 1, borderRadius: 10, padding: 10 }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#15803d', marginBottom: 4 }}>INCOMING BOWLER</Text>
                  <Text style={{ fontSize: 13, fontWeight: '900', color: '#1e293b', marginBottom: 6 }} numberOfLines={1}>
                    {bowlerSubstitutedData?.newBowlerName}
                  </Text>
                  <View style={{ gap: 2 }}>
                    <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '600' }}>
                      Next Ball: <Text style={{ fontWeight: '800', color: '#16a34a' }}>Ball {bowlerSubstitutedData?.ballToBowlNext} of Ov {bowlerSubstitutedData?.currentOverNumber}</Text>
                    </Text>
                    <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '600' }}>
                      Remaining: <Text style={{ fontWeight: '800', color: '#0f172a' }}>{bowlerSubstitutedData?.remainingBallsInOver} balls to bowl</Text>
                    </Text>
                  </View>
                </View>
              </View>

              {/* Cricket Rule Explanatory Banner */}
              <View style={{ backgroundColor: '#fffbeb', borderColor: '#fef3c7', borderWidth: 1, borderRadius: 8, padding: 9, marginBottom: 14 }}>
                <Text style={{ fontSize: 11, color: '#92400e', lineHeight: 15, fontWeight: '500' }}>
                  ⚖️ <Text style={{ fontWeight: '800' }}>Law 2.3 & 17.8:</Text> If a bowler is injured/unable to bowl, the substitute completes the over. Neither bowler may bowl the next consecutive over.
                </Text>
              </View>

              {/* Confirm OK Button */}
              <TouchableOpacity
                style={{ backgroundColor: '#f59e0b', borderRadius: 10, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' }}
                onPress={() => setShowBowlerSubstitutedModal(false)}
                activeOpacity={0.85}
              >
                <Text style={{ color: '#1e293b', fontSize: 13.5, fontWeight: '900', letterSpacing: 0.5 }}>Understood / Continue Scoring ✓</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 16. OVER THROW RUNS MODAL (1 to 5 buttons + Custom Input for 6+ with Multi-Fielder Checkbox Selector) */}
      <Modal
        visible={showOverThrowModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowOverThrowModal(false);
          setCustomOverthrowInput('');
          setIsOverthrowFielderDropdownOpen(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 460, width: '94%', maxHeight: '90%', borderRadius: 16, borderWidth: 1.5, borderColor: '#f59e0b', padding: 18 }]}>
            <View style={styles.revisedModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.revisedModalTitle}>OVER THROW RUNS</Text>
                <Text style={[styles.revisedModalInfo, { marginTop: 2 }]}>
                  Select extra runs completed or conceded on fielding overthrow:
                </Text>
              </View>
              <TouchableOpacity
                style={styles.redCloseBtn}
                onPress={() => {
                  setShowOverThrowModal(false);
                  setCustomOverthrowInput('');
                  setIsOverthrowFielderDropdownOpen(false);
                }}
              >
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 10 }}>
              {/* Overthrow Broadcast Illustration Card */}
              <View style={{
                marginTop: 10,
                marginBottom: 12,
                borderRadius: 12,
                overflow: 'hidden',
                backgroundColor: '#fffbeb',
                borderWidth: 1.5,
                borderColor: '#fde68a',
                shadowColor: '#d97706',
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.15,
                shadowRadius: 6,
                elevation: 3
              }}>
                <Image
                  source={overthrowImage}
                  style={{
                    width: '100%',
                    height: 140,
                    resizeMode: 'cover'
                  }}
                />
                <View style={{
                  position: 'absolute',
                  top: 8,
                  left: 8,
                  backgroundColor: 'rgba(217, 119, 6, 0.92)',
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 6
                }}>
                  <Text style={{ color: '#ffffff', fontSize: 10, fontWeight: '900', letterSpacing: 0.5 }}>
                    ⚡ MCC LAW 19.8 • OVERTHROW
                  </Text>
                </View>
                <View style={{
                  position: 'absolute',
                  bottom: 0,
                  left: 0,
                  right: 0,
                  backgroundColor: 'rgba(15, 23, 42, 0.78)',
                  paddingVertical: 5,
                  paddingHorizontal: 10
                }}>
                  <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '700', textAlign: 'center' }}>
                    🏃 Batters sprinting extra runs on missed throw to stumps / keeper
                  </Text>
                </View>
              </View>

              {/* OVERTHROW FIELDERS MULTI-SELECT DROPDOWN */}
              <View style={{
                marginBottom: 14,
                backgroundColor: '#fffdf5',
                borderColor: '#fef08a',
                borderWidth: 1,
                borderRadius: 12,
                padding: 10
              }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#854d0e', textTransform: 'uppercase' }}>
                    🎯 FIELDER(S) INVOLVED IN OVERTHROW:
                  </Text>
                  {selectedOverthrowFielders.length > 0 && (
                    <TouchableOpacity onPress={() => setSelectedOverthrowFielders([])}>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: '#dc2626' }}>Clear all</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Dropdown Toggle Pill */}
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#ffffff',
                    borderColor: '#f59e0b',
                    borderWidth: 1.5,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 10
                  }}
                  onPress={() => setIsOverthrowFielderDropdownOpen(!isOverthrowFielderDropdownOpen)}
                  activeOpacity={0.8}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
                    <Text style={{ fontSize: 15, marginRight: 6 }}>🧤</Text>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: selectedOverthrowFielders.length > 0 ? '#92400e' : '#64748b' }} numberOfLines={1}>
                      {selectedOverthrowFielders.length === 0
                        ? 'Select fielder(s) who made the throw...'
                        : `${selectedOverthrowFielders.length} Fielder${selectedOverthrowFielders.length > 1 ? 's' : ''} Selected`}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {selectedOverthrowFielders.length > 0 && (
                      <View style={{ backgroundColor: '#d97706', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10 }}>
                        <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '900' }}>{selectedOverthrowFielders.length}</Text>
                      </View>
                    )}
                    <Text style={{ fontSize: 13, color: '#b45309', fontWeight: 'bold' }}>
                      {isOverthrowFielderDropdownOpen ? '▲' : '▼'}
                    </Text>
                  </View>
                </TouchableOpacity>

                {/* Selected Fielders Chip Badges */}
                {selectedOverthrowFielders.length > 0 && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {selectedOverthrowFielders.map((fName) => (
                      <TouchableOpacity
                        key={`ot-chip-${fName}`}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          backgroundColor: '#fef3c7',
                          borderColor: '#f59e0b',
                          borderWidth: 1,
                          borderRadius: 14,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          gap: 5
                        }}
                        onPress={() => toggleOverthrowFielder(fName)}
                        activeOpacity={0.7}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#92400e' }}>🧤 {fName}</Text>
                        <Text style={{ fontSize: 11, fontWeight: '900', color: '#dc2626' }}>✕</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* Expanded Dropdown List of Fielders with Checkboxes */}
                {isOverthrowFielderDropdownOpen && (
                  <View style={{
                    marginTop: 8,
                    maxHeight: 180,
                    backgroundColor: '#ffffff',
                    borderColor: '#fcd34d',
                    borderWidth: 1.5,
                    borderRadius: 10,
                    padding: 6,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.1,
                    shadowRadius: 4,
                    elevation: 3
                  }}>
                    <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={true}>
                      {((bowlingSquad && bowlingSquad.length > 0 ? bowlingSquad : (matchInfo?.teamBPlayers || matchInfo?.teamAPlayers || [])) as any[]).map((player: any) => {
                        const playerName = player.name || player.player_name || `Player ${player.id || ''}`;
                        const isSelected = selectedOverthrowFielders.includes(playerName);
                        return (
                          <TouchableOpacity
                            key={`ot-fld-chk-${player.id || playerName}`}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              paddingVertical: 8,
                              paddingHorizontal: 10,
                              borderRadius: 6,
                              backgroundColor: isSelected ? '#fef3c7' : 'transparent',
                              borderBottomWidth: 0.5,
                              borderBottomColor: '#f1f5f9'
                            }}
                            onPress={() => toggleOverthrowFielder(playerName)}
                            activeOpacity={0.7}
                          >
                            {/* Checkbox Icon */}
                            <View style={{
                              width: 20,
                              height: 20,
                              borderRadius: 4,
                              borderWidth: 1.8,
                              borderColor: isSelected ? '#d97706' : '#94a3b8',
                              backgroundColor: isSelected ? '#d97706' : '#ffffff',
                              justifyContent: 'center',
                              alignItems: 'center',
                              marginRight: 10
                            }}>
                              {isSelected && (
                                <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '900', lineHeight: 14 }}>✓</Text>
                              )}
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={{
                                fontSize: 13,
                                fontWeight: isSelected ? '800' : '600',
                                color: isSelected ? '#92400e' : '#1e293b'
                              }}>
                                {playerName}
                              </Text>
                              {player.role && (
                                <Text style={{ fontSize: 10, color: '#64748b' }}>
                                  {player.role}
                                </Text>
                              )}
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                )}
              </View>

              {/* Quick 1 to 5 Buttons */}
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#854d0e', textTransform: 'uppercase', marginBottom: 6 }}>
                QUICK OVERTHROW RUNS:
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
                {[1, 2, 3, 4, 5].map((r) => (
                  <TouchableOpacity
                    key={`ot-${r}`}
                    style={[
                      styles.scoreBtn,
                      {
                        backgroundColor: '#fef3c7',
                        borderColor: '#f59e0b',
                        borderWidth: 1.5,
                        flex: 1,
                        height: 50,
                        marginHorizontal: 2,
                        borderRadius: 10,
                        shadowColor: '#d97706',
                        shadowOffset: { width: 0, height: 2 },
                        shadowOpacity: 0.15,
                        shadowRadius: 3,
                        elevation: 2
                      }
                    ]}
                    onPress={() => handleOverThrowSelect(r)}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.scoreBtnText, { color: '#b45309', fontSize: 17, fontWeight: '900' }]}>+{r}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Custom Input Box for 6 or more runs */}
              <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 12 }}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: 8 }}>
                  Or Type Custom Overthrow Runs (6+ or more):
                </Text>
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <TextInput
                    style={{
                      flex: 1,
                      height: 48,
                      fontSize: 16,
                      fontWeight: 'bold',
                      textAlign: 'center',
                      backgroundColor: '#ffffff',
                      borderColor: customOverthrowInput ? '#d97706' : '#cbd5e1',
                      borderWidth: 1.5,
                      borderRadius: 8,
                      paddingHorizontal: 10,
                      color: '#0f172a'
                    }}
                    value={customOverthrowInput}
                    onChangeText={(val) => setCustomOverthrowInput(val.replace(/\D/g, ''))}
                    placeholder="Enter runs (e.g. 6)"
                    keyboardType="number-pad"
                    placeholderTextColor="#94a3b8"
                    maxLength={2}
                  />
                  <TouchableOpacity
                    style={{
                      backgroundColor: customOverthrowInput.trim() ? '#d97706' : '#cbd5e1',
                      paddingHorizontal: 18,
                      height: 48,
                      justifyContent: 'center',
                      alignItems: 'center',
                      borderRadius: 8
                    }}
                    disabled={!customOverthrowInput.trim()}
                    onPress={() => {
                      const parsed = parseInt(customOverthrowInput.trim(), 10);
                      if (!isNaN(parsed) && parsed > 0) {
                        handleOverThrowSelect(parsed);
                      }
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 13 }}>
                      Add Runs ↵
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 16B. DEAD BALL MODAL (MCC LAW 20) with Broadcast Illustration Card */}
      <Modal
        visible={showDeadBallModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDeadBallModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 440, width: '92%', borderRadius: 16, borderWidth: 1.5, borderColor: '#64748b', padding: 18 }]}>
            <View style={styles.revisedModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.revisedModalTitle, { color: '#0f172a' }]}>DEAD BALL (MCC LAW 20)</Text>
                <Text style={[styles.revisedModalInfo, { marginTop: 2, color: '#475569' }]}>
                  Umpire Declares Dead Ball • Delivery Does Not Count
                </Text>
              </View>
              <TouchableOpacity
                style={styles.redCloseBtn}
                onPress={() => setShowDeadBallModal(false)}
              >
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Dead Ball Broadcast Illustration Card */}
            <View style={{
              marginTop: 10,
              marginBottom: 12,
              borderRadius: 12,
              overflow: 'hidden',
              backgroundColor: '#f8fafc',
              borderWidth: 1.5,
              borderColor: '#cbd5e1',
              shadowColor: '#475569',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.15,
              shadowRadius: 6,
              elevation: 3
            }}>
              <Image
                source={deadBallImage}
                style={{
                  width: '100%',
                  height: 145,
                  resizeMode: 'cover'
                }}
              />
              <View style={{
                position: 'absolute',
                top: 8,
                left: 8,
                backgroundColor: 'rgba(15, 23, 42, 0.88)',
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 6
              }}>
                <Text style={{ color: '#ffffff', fontSize: 10, fontWeight: '900', letterSpacing: 0.5 }}>
                  🛑 MCC LAW 20 • DEAD BALL
                </Text>
              </View>
              <View style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                backgroundColor: 'rgba(15, 23, 42, 0.78)',
                paddingVertical: 5,
                paddingHorizontal: 10
              }}>
                <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '700', textAlign: 'center' }}>
                  🚫 Umpire crossed arms signal • Play ceased immediately
                </Text>
              </View>
            </View>

            {/* Context Info */}
            <View style={{
              backgroundColor: '#f1f5f9',
              borderRadius: 10,
              padding: 10,
              marginBottom: 12,
              borderLeftWidth: 4,
              borderLeftColor: '#475569'
            }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: '#0f172a' }}>
                🛑 Dead Ball Called by On-Field Umpire
              </Text>
              <Text style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                Bowler: <Text style={{ fontWeight: '700' }}>{bowler?.name || 'Bowler'}</Text> • Striker: <Text style={{ fontWeight: '700' }}>{striker?.name || 'Striker'}</Text>
              </Text>
              <Text style={{ fontSize: 11, color: '#334155', marginTop: 4, fontStyle: 'italic' }}>
                Reason: {deadBallReason}
              </Text>
            </View>

            {/* Quick Reason Selection */}
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: 6 }}>
              SELECT DEAD BALL REASON:
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
              {[
                'Bowler aborted run-up',
                'Batter not ready',
                'Foreign object on pitch',
                'Player injury delay',
                'Umpire intervention'
              ].map((reason) => (
                <TouchableOpacity
                  key={`db-${reason}`}
                  style={{
                    backgroundColor: deadBallReason === reason ? '#0f172a' : '#f8fafc',
                    borderColor: deadBallReason === reason ? '#0f172a' : '#cbd5e1',
                    borderWidth: 1,
                    borderRadius: 16,
                    paddingHorizontal: 10,
                    paddingVertical: 5
                  }}
                  onPress={() => setDeadBallReason(reason)}
                  activeOpacity={0.7}
                >
                  <Text style={{
                    fontSize: 11,
                    fontWeight: deadBallReason === reason ? '800' : '600',
                    color: deadBallReason === reason ? '#ffffff' : '#334155'
                  }}>
                    {reason}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Official Rule Tip */}
            <View style={{
              backgroundColor: '#fef3c7',
              borderColor: '#fde68a',
              borderWidth: 1,
              borderRadius: 8,
              padding: 8,
              marginBottom: 14
            }}>
              <Text style={{ fontSize: 11, color: '#92400e', lineHeight: 15 }}>
                💡 <Text style={{ fontWeight: '800' }}>MCC Law 20 Rule:</Text> No runs can be scored, no wicket can fall, and this ball does NOT count toward the 6 legal balls of the over. The ball will be re-bowled.
              </Text>
            </View>

            {/* Primary Action Button */}
            <TouchableOpacity
              style={{
                backgroundColor: '#f59e0b',
                borderRadius: 10,
                paddingVertical: 13,
                alignItems: 'center',
                justifyContent: 'center',
                shadowColor: '#d97706',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.2,
                shadowRadius: 4,
                elevation: 3
              }}
              onPress={() => setShowDeadBallModal(false)}
              activeOpacity={0.8}
            >
              <Text style={{ color: '#ffffff', fontWeight: '900', fontSize: 14, letterSpacing: 0.5 }}>
                ✓ OK, RE-BOWL DELIVERY
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 17. EXTRAS MODAL (Image 2 Slide 5) */}
      <Modal
        visible={showExtrasModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowExtrasModal(false);
          setExtrasModalStep('MAIN');
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 480, width: '92%', maxHeight: '88%', padding: 18, display: 'flex', flexDirection: 'column' }]}>
            <View style={styles.revisedModalHeader}>
              <View style={{ flex: 1, marginRight: 8 }}>
                {extrasModalStep === 'NO_BALL' || extrasModalStep === 'WIDE' ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <TouchableOpacity
                      onPress={() => setExtrasModalStep('MAIN')}
                      style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1' }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '800', color: '#0f172a' }}>← Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.revisedModalTitle}>
                      {extrasModalStep === 'WIDE' ? 'WIDE (WD) + RUNS' : 'NO BALL (NB) OPTIONS'}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.revisedModalTitle}>EXTRAS & PENALTY SCORING</Text>
                )}
                <Text style={styles.revisedModalInfo}>
                  {extrasModalStep === 'WIDE'
                    ? 'Select additional runs scored with this Wide:'
                    : extrasModalStep === 'NO_BALL'
                      ? 'Select No Ball type and runs scored:'
                      : 'Select extra delivery category to record:'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.redCloseBtn}
                onPress={() => {
                  setShowExtrasModal(false);
                  setExtrasModalStep('MAIN');
                }}
              >
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView
              style={{ maxHeight: isDesktop ? 460 : 400, marginTop: 10 }}
              contentContainerStyle={{ gap: 8, paddingBottom: 12, paddingHorizontal: 2 }}
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}
            >
              {extrasModalStep === 'MAIN' ? (
                [
                  { key: 'WIDE_MENU', label: 'Wide (WD)', desc: '+1 wide run + extra runs • Tap to choose runs (e.g. 1 + 2 = 3)', icon: '↔️' },
                  { key: 'NO_BALL_MENU', label: 'No Ball (NB)', desc: '+1 penalty run + Free Hit • Tap for all No Ball options & runs', icon: '⚡' },
                  { key: 'MORE_RUNS', label: 'More Runs / Rule Penalty', desc: 'Award 5, 7, 8, 9, 10, 11+ runs, overthrows & rule penalties', icon: '🏃' },
                  { key: 'DEAD_BALL', label: 'Dead Ball (Cancel & Re-bowl)', desc: 'Umpire stops play (Law 20); ball does not count', icon: '🛑' },
                  { key: 'BYE', label: 'Bye (B)', desc: 'Runs taken without bat contact (0 bowler runs)', icon: '🏃' },
                  { key: 'LEG_BYE', label: 'Leg Bye (LB)', desc: 'Runs taken off batter pads / body (0 bowler runs)', icon: '🦵' },
                  { key: 'PENALTY', label: 'Penalty Points (5 Runs)', desc: 'Award 5 penalty runs to batting or fielding side (Law 41/42)', icon: '⚖️' }
                ].map((item) => (
                  <TouchableOpacity
                    key={item.key}
                    style={styles.extraModalItem}
                    onPress={() => handleExtrasSelect(item.key)}
                    activeOpacity={0.7}
                  >
                    <View style={{ width: 34, height: 34, borderRadius: 8, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 18 }}>{item.icon}</Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.extraModalItemTitle}>{item.label}</Text>
                      <Text style={styles.extraModalItemSub}>{item.desc}</Text>
                    </View>
                    <Text style={styles.drawerMenuChevron}>›</Text>
                  </TouchableOpacity>
                ))
              ) : extrasModalStep === 'WIDE' ? (
                <View style={{ gap: 10 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>
                    1. SELECT WIDE TYPE:
                  </Text>
                  {[
                    { key: 'WIDE', label: 'Wide (Standard)', desc: '1 Wide penalty + extra runs', defaultRuns: 0, icon: '↔️' },
                    { key: 'WIDE_NO_BALL', label: 'Wide + No Ball', desc: '1 Wide + 1 NB + extra runs (Free Hit)', defaultRuns: 0, icon: '⚡' },
                    { key: 'WIDE_BYE', label: 'Wide + Running / Bye', desc: '1 Wide + runs taken running (all extras)', defaultRuns: 1, icon: '🏃' },
                    { key: 'WIDE_BOUNDARY', label: 'Wide + Boundary (4)', desc: '1 Wide + 4 boundary runs = 5 Wides', defaultRuns: 4, icon: '🏏' },
                    { key: 'WIDE_OVERTHROW', label: 'Wide + Overthrow', desc: '1 Wide + overthrow runs conceded', defaultRuns: 1, icon: '🎯' }
                  ].map((wdItem) => {
                    const isSelected = selectedWideType === wdItem.key;
                    return (
                      <TouchableOpacity
                        key={wdItem.key}
                        style={[
                          styles.extraModalItem,
                          isSelected && { backgroundColor: '#eff6ff', borderColor: '#2563eb', borderWidth: 1.5 }
                        ]}
                        onPress={() => {
                          setSelectedWideType(wdItem.key);
                          setWideRuns(wdItem.defaultRuns);
                        }}
                        activeOpacity={0.75}
                      >
                        <View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: isSelected ? '#dbeafe' : '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ fontSize: 16 }}>{wdItem.icon}</Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: 10 }}>
                          <Text style={[styles.extraModalItemTitle, isSelected && { color: '#1d4ed8' }]}>{wdItem.label}</Text>
                          <Text style={styles.extraModalItemSub}>{wdItem.desc}</Text>
                        </View>
                        <Text style={{ fontSize: 14, fontWeight: '900', color: isSelected ? '#2563eb' : '#cbd5e1' }}>
                          {isSelected ? '●' : '○'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}

                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginTop: 4 }}>
                    2. SELECT ADDITIONAL RUNS (WITH WIDE):
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {[0, 1, 2, 3, 4, 6].map((r) => {
                      const active = wideRuns === r;
                      return (
                        <TouchableOpacity
                          key={`wd-run-${r}`}
                          onPress={() => setWideRuns(r)}
                          style={{
                            width: 52,
                            height: 44,
                            borderRadius: 8,
                            backgroundColor: active ? '#2563eb' : '#f1f5f9',
                            borderWidth: 1.5,
                            borderColor: active ? '#1d4ed8' : '#cbd5e1',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                        >
                          <Text style={{ fontSize: 16, fontWeight: '900', color: active ? '#ffffff' : '#0f172a' }}>{r}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View style={{ padding: 12, borderRadius: 8, backgroundColor: '#fefce8', borderWidth: 1, borderColor: '#fde047' }}>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: '#854d0e' }}>
                      {selectedWideType === 'WIDE_NO_BALL'
                        ? `Total Team Runs: 1 (Wide) + 1 (NB) + ${wideRuns} (Runs) = ${2 + wideRuns} Runs • Free Hit`
                        : `Total Team Runs: 1 (Wide) + ${wideRuns} (Runs) = ${1 + wideRuns} Runs`}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={handleConfirmWideExtra}
                    style={{
                      backgroundColor: '#0f766e',
                      borderRadius: 10,
                      paddingVertical: 13,
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={{ color: '#ffffff', fontSize: 14, fontWeight: '900' }}>
                      {selectedWideType === 'WIDE_NO_BALL'
                        ? `Record Wide + No Ball (+${2 + wideRuns} Runs) ✓`
                        : `Record Wide (+${1 + wideRuns} Runs) ✓`}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>
                    1. SELECT NO BALL TYPE:
                  </Text>
                  {[
                    { key: 'NO_BALL', label: 'No Ball (Crease / Overstep)', desc: '1 NB penalty + bat runs (Free Hit)', defaultRuns: 0, icon: '🦶' },
                    { key: 'NO_BALL_BEAMER', label: 'No Ball (Dangerous Beamer)', desc: 'Waist-high full toss (Law 41.7)', defaultRuns: 0, icon: '⚡' },
                    { key: 'NO_BALL_BOUNCER', label: 'No Ball (Bouncer Exceeded)', desc: '2nd bouncer above shoulder (Law 41.6)', defaultRuns: 0, icon: '🎯' },
                    { key: 'NO_BALL_BYE', label: 'No Ball + Bye', desc: '1 NB + Bye extras (0 batter runs, Free Hit)', defaultRuns: 1, icon: '🏃' },
                    { key: 'NO_BALL_LEG_BYE', label: 'No Ball + Leg Bye', desc: '1 NB + Leg Bye extras (0 batter runs, Free Hit)', defaultRuns: 1, icon: '🦵' },
                    { key: 'NO_BALL_RUNS', label: 'No Ball + Runs (Off Bat)', desc: '1 NB penalty + batter runs off bat (Free Hit)', defaultRuns: 1, icon: '🏏' }
                  ].map((nbItem) => {
                    const isSelected = selectedNoBallType === nbItem.key;
                    return (
                      <TouchableOpacity
                        key={nbItem.key}
                        style={[
                          styles.extraModalItem,
                          isSelected && { backgroundColor: '#eff6ff', borderColor: '#2563eb', borderWidth: 1.5 }
                        ]}
                        onPress={() => {
                          setSelectedNoBallType(nbItem.key);
                          setNoBallRuns(nbItem.defaultRuns);
                        }}
                        activeOpacity={0.75}
                      >
                        <View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: isSelected ? '#dbeafe' : '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ fontSize: 16 }}>{nbItem.icon}</Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: 10 }}>
                          <Text style={[styles.extraModalItemTitle, isSelected && { color: '#1d4ed8' }]}>{nbItem.label}</Text>
                          <Text style={styles.extraModalItemSub}>{nbItem.desc}</Text>
                        </View>
                        <Text style={{ fontSize: 14, fontWeight: '900', color: isSelected ? '#2563eb' : '#cbd5e1' }}>
                          {isSelected ? '●' : '○'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}

                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginTop: 4 }}>
                    2. SELECT RUNS SCORED (WITH NO BALL):
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {[0, 1, 2, 3, 4, 6].map((r) => {
                      const active = noBallRuns === r;
                      return (
                        <TouchableOpacity
                          key={`nb-run-${r}`}
                          onPress={() => setNoBallRuns(r)}
                          style={{
                            width: 48,
                            height: 40,
                            borderRadius: 8,
                            backgroundColor: active ? '#2563eb' : '#f1f5f9',
                            borderWidth: 1.5,
                            borderColor: active ? '#1d4ed8' : '#cbd5e1',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                        >
                          <Text style={{ fontSize: 15, fontWeight: '900', color: active ? '#ffffff' : '#0f172a' }}>{r}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View style={{ padding: 10, borderRadius: 8, backgroundColor: '#fefce8', borderWidth: 1, borderColor: '#fde047' }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#854d0e' }}>
                      Total Team Runs: 1 (NB) + {noBallRuns} ({selectedNoBallType === 'NO_BALL_BYE' ? 'Bye' : selectedNoBallType === 'NO_BALL_LEG_BYE' ? 'Leg Bye' : 'Bat'}) = {1 + noBallRuns} Runs • Free Hit
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={handleConfirmNoBallExtra}
                    style={{
                      backgroundColor: '#dc2626',
                      borderRadius: 10,
                      paddingVertical: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginTop: 2
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={{ color: '#ffffff', fontSize: 13.5, fontWeight: '900' }}>
                      Record No Ball (+{1 + noBallRuns} Runs) ✓
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 18. FIELDING TYPE MODAL (Image 2 Slide 1) */}
      <Modal
        visible={showFieldingModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowFieldingModal(false);
          setIsFielderModalDropdownOpen(false);
          setIsFieldingActionDropdownOpen(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 460, maxHeight: '92%' }]}>
            <View style={styles.revisedModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Text style={{ fontSize: 20 }}>🧤</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.revisedModalTitle}>FIELDING TYPE</Text>
                  <Text style={{ fontSize: 11, color: '#f59e0b', fontWeight: '800' }}>
                    🛡️ {currentBowlingTeam} ({activeFieldingSquad.length} Fielders • Innings {currentInningsNum})
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.redCloseBtn}
                onPress={() => {
                  setShowFieldingModal(false);
                  setIsFielderModalDropdownOpen(false);
                  setIsFieldingActionDropdownOpen(false);
                }}
              >
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 480 }}>
              {/* 0. LIVE OVER, BATTER & BOWLER CONTEXT */}
              <View style={{
                marginTop: 8,
                backgroundColor: '#fffbeb',
                borderWidth: 1,
                borderColor: '#fde68a',
                borderRadius: 10,
                padding: 10,
                gap: 6
              }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <Text style={{ fontSize: 11, fontWeight: '900', color: '#92400e' }}>
                    📍 OVER {Math.floor(balls / 6)}.{balls % 6} • INNINGS {currentInningsNum}
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#0369a1' }}>
                    ⚾ Bowler: {bowler?.name || 'Current Bowler'}
                  </Text>
                </View>
                <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#78350f' }}>
                  BATTER / WICKET TARGET:
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    onPress={() => setFieldingTargetBatter('STRIKER')}
                    activeOpacity={0.8}
                    style={{
                      flex: 1,
                      paddingVertical: 6,
                      paddingHorizontal: 8,
                      borderRadius: 7,
                      borderWidth: 1.5,
                      borderColor: fieldingTargetBatter === 'STRIKER' ? '#d97706' : '#e2e8f0',
                      backgroundColor: fieldingTargetBatter === 'STRIKER' ? '#fef3c7' : '#ffffff'
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0f172a' }} numberOfLines={1}>
                      🏏 {striker?.name || 'Striker'} (Striker)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setFieldingTargetBatter('NON_STRIKER')}
                    activeOpacity={0.8}
                    style={{
                      flex: 1,
                      paddingVertical: 6,
                      paddingHorizontal: 8,
                      borderRadius: 7,
                      borderWidth: 1.5,
                      borderColor: fieldingTargetBatter === 'NON_STRIKER' ? '#d97706' : '#e2e8f0',
                      backgroundColor: fieldingTargetBatter === 'NON_STRIKER' ? '#fef3c7' : '#ffffff'
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0f172a' }} numberOfLines={1}>
                      🏃 {nonStriker?.name || 'Non-Striker'} (Non-Striker)
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* 1. SELECT ACTIVE FIELDER (DROPDOWN & QUICK SELECT) */}
              <View style={{ marginTop: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.fieldSubLabel}>SELECT ACTIVE FIELDER (DROPDOWN):</Text>
                  <Text style={{ fontSize: 10, color: '#0284c7', fontWeight: '800' }}>
                    {currentBowlingTeam}
                  </Text>
                </View>

                {/* Dropdown Selector Button */}
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: 11,
                    backgroundColor: '#f8fafc',
                    borderWidth: 1.5,
                    borderColor: isFielderModalDropdownOpen ? '#3b82f6' : '#cbd5e1',
                    borderRadius: 8,
                    marginTop: 4
                  }}
                  onPress={() => {
                    setIsFielderModalDropdownOpen(!isFielderModalDropdownOpen);
                    setIsFieldingActionDropdownOpen(false);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <Text style={{ fontSize: 15 }}>🧤</Text>
                    <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0f172a' }} numberOfLines={1}>
                      {activeFieldingSquad.find(p => p.id === selectedFielderId)?.name || customFielderModalName || (activeFieldingSquad[0]?.name ? `${activeFieldingSquad[0].name} (Default)` : `Choose ${currentBowlingTeam} Fielder...`)}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13, color: '#64748b' }}>{isFielderModalDropdownOpen ? '▲' : '▼'}</Text>
                </TouchableOpacity>

                {/* Dropdown Popover List */}
                {isFielderModalDropdownOpen && (
                  <View style={{
                    backgroundColor: '#ffffff',
                    borderWidth: 1.5,
                    borderColor: '#3b82f6',
                    borderRadius: 8,
                    marginTop: 4,
                    padding: 8,
                    maxHeight: 210,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.12,
                    shadowRadius: 6,
                    elevation: 5
                  }}>
                    {/* Search Field inside Dropdown */}
                    <TextInput
                      style={{
                        backgroundColor: '#f1f5f9',
                        borderRadius: 6,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        fontSize: 12,
                        color: '#0f172a',
                        marginBottom: 6
                      }}
                      placeholder="🔍 Search fielder name..."
                      placeholderTextColor="#94a3b8"
                      value={fielderModalSearchQuery}
                      onChangeText={setFielderModalSearchQuery}
                    />

                    <ScrollView nestedScrollEnabled style={{ maxHeight: 150 }}>
                      {activeFieldingSquad
                        .filter(f => !fielderModalSearchQuery.trim() || f.name.toLowerCase().includes(fielderModalSearchQuery.trim().toLowerCase()))
                        .map(f => {
                          const isSel = selectedFielderId === f.id;
                          return (
                            <TouchableOpacity
                              key={`modal-fld-dd-${f.id}`}
                              style={{
                                paddingVertical: 8,
                                paddingHorizontal: 10,
                                borderRadius: 6,
                                backgroundColor: isSel ? '#eff6ff' : 'transparent',
                                flexDirection: 'row',
                                justifyContent: 'space-between',
                                alignItems: 'center'
                              }}
                              onPress={() => {
                                setSelectedFielderId(f.id);
                                setCustomFielderModalName('');
                                setIsFielderModalDropdownOpen(false);
                              }}
                            >
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Text style={{ fontSize: 12 }}>🧤</Text>
                                <Text style={{ fontSize: 13, fontWeight: isSel ? '800' : '600', color: isSel ? '#1d4ed8' : '#1e293b' }}>
                                  {f.name}
                                </Text>
                              </View>
                              {isSel && <Text style={{ color: '#2563eb', fontWeight: '900', fontSize: 11.5 }}>✓ Selected</Text>}
                            </TouchableOpacity>
                          );
                        })}
                      {activeFieldingSquad.length === 0 && (
                        <View style={{ padding: 10, alignItems: 'center' }}>
                          <Text style={{ fontSize: 12, color: '#94a3b8' }}>No fielders found for {currentBowlingTeam}.</Text>
                        </View>
                      )}
                    </ScrollView>
                  </View>
                )}

                {/* Quick Fielder Horizontal Chips below Dropdown */}
                <Text style={{ fontSize: 10.5, color: '#64748b', fontWeight: '700', marginTop: 8, marginBottom: 4 }}>
                  QUICK CHIPS ({currentBowlingTeam}):
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {activeFieldingSquad.map((f: any) => {
                      const isSelected = selectedFielderId ? selectedFielderId === f.id : (activeFieldingSquad[0]?.id === f.id);
                      return (
                        <TouchableOpacity
                          key={`fld-quick-${f.id}`}
                          style={[styles.quickReasonChip, isSelected && styles.quickReasonChipActive]}
                          onPress={() => {
                            setSelectedFielderId(f.id);
                            setCustomFielderModalName('');
                          }}
                        >
                          <Text style={[styles.quickReasonChipText, isSelected && styles.quickReasonChipTextActive]}>
                            🧤 {f.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>

              {/* 2. SELECT FIELDING ACTION (DROPDOWN) */}
              <View style={{ marginTop: 6 }}>
                <Text style={styles.fieldSubLabel}>FIELDING ACTION (DROPDOWN):</Text>
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: 11,
                    backgroundColor: '#f8fafc',
                    borderWidth: 1.5,
                    borderColor: isFieldingActionDropdownOpen ? '#3b82f6' : '#cbd5e1',
                    borderRadius: 8,
                    marginTop: 4
                  }}
                  onPress={() => {
                    setIsFieldingActionDropdownOpen(!isFieldingActionDropdownOpen);
                    setIsFielderModalDropdownOpen(false);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ fontSize: 15 }}>
                      {FIELDING_ACTIONS.find(a => a.label === selectedFieldingAction)?.icon || '⚡'}
                    </Text>
                    <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0f172a' }}>
                      {selectedFieldingAction || 'Select Fielding Action'}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13, color: '#64748b' }}>{isFieldingActionDropdownOpen ? '▲' : '▼'}</Text>
                </TouchableOpacity>

                {/* Action Dropdown List */}
                {isFieldingActionDropdownOpen && (
                  <View style={{
                    backgroundColor: '#ffffff',
                    borderWidth: 1.5,
                    borderColor: '#3b82f6',
                    borderRadius: 8,
                    marginTop: 4,
                    padding: 6,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.12,
                    shadowRadius: 6,
                    elevation: 5
                  }}>
                    <ScrollView nestedScrollEnabled style={{ maxHeight: 200 }}>
                      {FIELDING_ACTIONS.map(action => {
                        const isActionSel = selectedFieldingAction === action.label;
                        return (
                          <TouchableOpacity
                            key={`action-dd-${action.label}`}
                            style={{
                              paddingVertical: 8,
                              paddingHorizontal: 10,
                              borderRadius: 6,
                              backgroundColor: isActionSel ? '#eff6ff' : 'transparent',
                              flexDirection: 'row',
                              justifyContent: 'space-between',
                              alignItems: 'center'
                            }}
                            onPress={() => {
                              setSelectedFieldingAction(action.label);
                              setIsFieldingActionDropdownOpen(false);
                            }}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <Text style={{ fontSize: 14 }}>{action.icon}</Text>
                              <View>
                                <Text style={{ fontSize: 13, fontWeight: isActionSel ? '800' : '600', color: isActionSel ? '#1d4ed8' : '#1e293b' }}>
                                  {action.label}
                                </Text>
                                <Text style={{ fontSize: 10, color: '#64748b' }}>{action.desc}</Text>
                              </View>
                            </View>
                            {isActionSel && <Text style={{ color: '#2563eb', fontWeight: '900', fontSize: 12 }}>✓</Text>}
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                )}
              </View>

              {/* 3. CUSTOM TYPE / EDITABLE TEXT INPUT */}
              <View style={{ marginTop: 12 }}>
                <Text style={styles.fieldSubLabel}>✏️ CUSTOM ACTION / NOTES:</Text>
                <TextInput
                  style={{
                    backgroundColor: '#f8fafc',
                    borderWidth: 1.5,
                    borderColor: '#cbd5e1',
                    borderRadius: 8,
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                    fontSize: 12.5,
                    color: '#0f172a',
                    marginTop: 4
                  }}
                  placeholder="Type custom note (e.g. Diving stop at cover point, Bullet throw to keeper...)"
                  placeholderTextColor="#94a3b8"
                  value={customFieldingActionText}
                  onChangeText={setCustomFieldingActionText}
                />
              </View>

              {/* Action Summary Preview Box */}
              <View style={{ marginTop: 12, backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#86efac', borderRadius: 8, padding: 9 }}>
                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#166534', textTransform: 'uppercase' }}>
                  Preview:
                </Text>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#14532d', marginTop: 2 }}>
                  🧤 {activeFieldingSquad.find(p => p.id === selectedFielderId)?.name || customFielderModalName || activeFieldingSquad[0]?.name || 'Active Fielder'} ({currentBowlingTeam}) • {customFieldingActionText.trim() || selectedFieldingAction} • Over {Math.floor(balls / 6)}.{balls % 6} • vs {fieldingTargetBatter === 'NON_STRIKER' ? (nonStriker?.name || 'Non-Striker') : (striker?.name || 'Striker')} (b. {bowler?.name || 'Bowler'})
                </Text>
              </View>
            </ScrollView>

            {/* CONFIRM & SUBMIT BUTTON */}
            <TouchableOpacity
              style={{
                backgroundColor: '#15803d',
                borderRadius: 8,
                paddingVertical: 12,
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 12,
                shadowColor: '#15803d',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.2,
                shadowRadius: 4,
                elevation: 3
              }}
              onPress={() => {
                const actionToApply = customFieldingActionText.trim() || selectedFieldingAction;
                handleFieldingActionSelect(actionToApply);
              }}
              activeOpacity={0.85}
            >
              <Text style={{ color: '#ffffff', fontSize: 13.5, fontWeight: '900' }}>
                ✓ RECORD FIELDING ACTION
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 19. ADVANCED INTERACTIVE 3D WAGON WHEEL MODAL */}
      <InteractiveWagonWheelModal
        visible={showWagonWheelModal}
        runs={pendingBoundaryRun || 4}
        batterName={striker?.name || 'Striker'}
        initialBattingHand={striker?.battingHand || (striker?.batting_hand?.toUpperCase().includes('LEFT') ? 'LEFT' : 'RIGHT')}
        onConfirm={handleWagonWheelConfirm}
        onSkip={handleWagonWheelSkip}
        onClose={handleWagonWheelSkip}
      />

      {/* 20. OFFICIAL UMPIRE SIGNAL BROADCAST OVERLAY */}
      <UmpireSignalOverlay
        event={activeUmpireSignal}
        onDismiss={() => setActiveUmpireSignal(null)}
      />

      {/* 21. UMPIRE SIGNALS GALLERY MODAL */}
      <UmpireSignalsGalleryModal
        visible={showUmpireGallery}
        onClose={() => setShowUmpireGallery(false)}
        onSelectSignal={(sigType) => {
          setActiveUmpireSignal({
            type: sigType,
            batterName: striker?.name || 'K. Balaji',
            bowlerName: bowler?.name || 'Vijay',
            overText: `Over ${getOvers(balls)}`
          });
        }}
      />

      {/* 22. BROADCAST FIELDING EVENT ANIMATION OVERLAY */}
      <FieldingEventOverlay
        event={activeFieldingEvent}
        onDismiss={() => setActiveFieldingEvent(null)}
      />

      {/* 20. PITCH MAP MODAL */}
      <Modal
        visible={showPitchMapModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPitchMapModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 440 }]}>
            <View style={styles.revisedModalHeader}>
              <Text style={styles.revisedModalTitle}>PITCH MAP</Text>
              <TouchableOpacity style={styles.redCloseBtn} onPress={() => setShowPitchMapModal(false)}>
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.revisedModalInfo}>
              Delivery length pitching zone:
            </Text>
            <View style={{ marginTop: 12, gap: 8 }}>
              {[
                { name: 'Yorker', desc: 'At the base of stumps' },
                { name: 'Full Length', desc: 'Drivable slot (2-4m)' },
                { name: 'Good Length', desc: 'Indecisive zone (4-6m)' },
                { name: 'Back of Length', desc: 'Chest height (6-8m)' },
                { name: 'Short Pitch', desc: 'Shoulder/head high bouncer (8m+)' }
              ].map((pZone) => (
                <TouchableOpacity
                  key={pZone.name}
                  style={[
                    styles.extraModalItem,
                    selectedPitchLength === pZone.name && { backgroundColor: '#1e3a8a', borderColor: '#3b82f6' }
                  ]}
                  onPress={() => {
                    setSelectedPitchLength(pZone.name);
                    setShowPitchMapModal(false);
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.extraModalItemTitle, selectedPitchLength === pZone.name && { color: '#93c5fd' }]}>
                      {pZone.name}
                    </Text>
                    <Text style={styles.extraModalItemSub}>{pZone.desc}</Text>
                  </View>
                  {selectedPitchLength === pZone.name && <Text style={{ color: '#93c5fd', fontWeight: 'bold' }}>✓</Text>}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* 21. REMARKS MODAL */}
      <Modal
        visible={showRemarksModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRemarksModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 420 }]}>
            <View style={styles.revisedModalHeader}>
              <Text style={styles.revisedModalTitle}>BALL REMARKS</Text>
              <TouchableOpacity style={styles.redCloseBtn} onPress={() => setShowRemarksModal(false)}>
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.revisedModalInfo}>
              Add custom commentary or ball notes:
            </Text>
            <TextInput
              style={[styles.customNameInput, { height: 70, textAlignVertical: 'top', marginTop: 12 }]}
              multiline
              placeholder="e.g. Edged through slips, great diving effort at backward point..."
              placeholderTextColor="#94a3b8"
              value={deliveryRemarks}
              onChangeText={setDeliveryRemarks}
            />
            <View style={[styles.modalActions, { marginTop: 14 }]}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowRemarksModal(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: '#0284c7' }]}
                onPress={() => setShowRemarksModal(false)}
              >
                <Text style={styles.modalConfirmText}>Save Remarks</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          1. TOP MINIMAL FEDERATION HEADER (Matches Image 1 & 2)
          ───────────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {/* Mobile hamburger menu (hidden on desktop, matches Image 2) */}
          {!isDesktop && (
            <TouchableOpacity
              onPress={() => setShowSideDrawer(true)}
              style={styles.hamburgerBtn}
              accessibilityLabel="Open Navigation Menu"
              activeOpacity={0.7}
            >
              <Text style={styles.hamburgerIcon}>☰</Text>
            </TouchableOpacity>
          )}

          {/* Quick Back to Matches Dashboard Button */}
          <TouchableOpacity
            onPress={() => navigate('Dashboard')}
            style={styles.headerMatchesBtn}
            accessibilityLabel="Back to Matches Dashboard"
            activeOpacity={0.8}
          >
            <Text style={styles.headerMatchesBtnText}>← Matches</Text>
          </TouchableOpacity>

          <Image source={IMG_LOGO} style={styles.headerLogo} resizeMode="contain" />
          <View style={{ marginLeft: 8, flex: 1, minWidth: 0 }}>
            <Text style={styles.headerTitleMain} numberOfLines={1}>
              {isDesktop ? 'CRICKET FEDERATION OF VIRUDHUNAGAR DISTRICT' : 'CRICKET ASSOCIATION'}
            </Text>
            {isDesktop && (
              <Text style={styles.headerTitleSub} numberOfLines={1}>
                {matchInfo ? `${matchInfo.teamA} vs ${matchInfo.teamB} • Official Scorer Portal` : 'Official Scorer Portal • Career & Match Operations'}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.headerRight}>
          {/* User Email Pill: Shown on desktop only (hidden on mobile to prevent overlapping) */}
          {isDesktop && (
            <View style={styles.userBadgePill}>
              <Text style={styles.userBadgePillText} numberOfLines={1}>
                👤 {scorerEmail}
              </Text>
            </View>
          )}

          {/* Wi-Fi Indicator (Desktop only) */}
          {isDesktop && (
            <View style={[styles.wifiBadge, isOnline ? styles.wifiBadgeOnline : styles.wifiBadgeOffline]}>
              <Text style={styles.wifiIcon}>📶</Text>
              <View style={[styles.wifiDot, isOnline ? styles.wifiDotGreen : styles.wifiDotRed]} />
              <Text style={[styles.wifiText, isOnline ? styles.wifiTextGreen : styles.wifiTextRed]}>
                {isOnline ? 'Online' : 'Offline'}
              </Text>
            </View>
          )}

          {/* Compact Live Sync Indicator Pill */}
          {(pendingSyncCount > 0 || offlineQueueCount > 0 || syncStatus === 'offline') && (
            <TouchableOpacity
              style={styles.offlineQueuePill}
              onPress={() => {
                if (deliveryQueueRef.current.length > 0) flushDeliveryQueue();
                else handleSyncOfflineQueue();
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.offlineQueuePillText}>
                {syncStatus === 'offline'
                  ? `⚠️ Offline (${pendingSyncCount + offlineQueueCount})`
                  : `🔄 Syncing (${pendingSyncCount + offlineQueueCount})`}
              </Text>
            </TouchableOpacity>
          )}

          {/* Exit Scorer Button Pill (Red) */}
          <TouchableOpacity
            style={styles.headerExitBtn}
            onPress={() => setShowExitModal(true)}
            activeOpacity={0.8}
            accessibilityLabel="Exit Scorer Portal"
          >
            <Text style={styles.headerExitBtnText}>{isDesktop ? '← Exit Scorer' : 'Exit'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ─────────────────────────────────────────────────────────────
          2. APP BODY ROW (Desktop Sidebar + Main Scoring Screen)
          ───────────────────────────────────────────────────────────── */}
      <View style={styles.appBodyRow}>
        {/* Desktop Left Persistent Navigation Sidebar (Matches Image 1) */}
        {isDesktop && (
          <View style={[styles.desktopSidebar, isSidebarCollapsed && styles.desktopSidebarCollapsed]}>
            {/* Scorer Profile Card Box */}
            <View style={[styles.sidebarProfileBox, isSidebarCollapsed && { paddingHorizontal: 4, alignItems: 'center' }]}>
              <View style={styles.sidebarAvatar}>
                <Text style={styles.sidebarAvatarText}>{scorerInitials}</Text>
              </View>
              {!isSidebarCollapsed && (
                <View style={{ marginLeft: 10, flex: 1 }}>
                  <Text style={styles.sidebarName} numberOfLines={1}>{scorerName}</Text>
                  <Text style={styles.sidebarRole}>OFFICIAL SCORER</Text>
                  <View style={styles.sidebarOfficialPill}>
                    <Text style={styles.sidebarOfficialPillText} numberOfLines={1}>{scorerCertLevel.toUpperCase()}</Text>
                  </View>
                </View>
              )}
            </View>

            {/* Navigation Header Title */}
            {!isSidebarCollapsed && (
              <Text style={styles.sidebarNavSectionTitle}>NAVIGATION</Text>
            )}

            {/* Navigation Items List */}
            <ScrollView style={styles.sidebarNavScroll} showsVerticalScrollIndicator={false}>
              {/* 0. All Matches (Dashboard) */}
              <TouchableOpacity
                style={[
                  styles.sidebarNavItem,
                  isSidebarCollapsed && styles.sidebarNavItemCollapsed,
                  { backgroundColor: '#ecfdf5', borderColor: '#10b981', marginBottom: 6 }
                ]}
                onPress={() => navigate('Dashboard')}
                activeOpacity={0.7}
              >
                <Text style={styles.sidebarNavIcon}>🏠</Text>
                {!isSidebarCollapsed && (
                  <Text style={[styles.sidebarNavText, { color: '#047857', fontWeight: 'bold' }]}>
                    All Matches
                  </Text>
                )}
              </TouchableOpacity>

              {/* 1. Live Scoring (Active Tab - Gold Yellow Background, Image 1 Style) */}
              <TouchableOpacity
                style={[styles.sidebarNavItem, styles.sidebarNavItemActive, isSidebarCollapsed && styles.sidebarNavItemCollapsed]}
                activeOpacity={0.8}
              >
                <Text style={styles.sidebarNavIcon}>📊</Text>
                {!isSidebarCollapsed && (
                  <Text style={styles.sidebarNavTextActive}>Live Scoring</Text>
                )}
              </TouchableOpacity>

              {/* 2. Match Scorecard */}
              <TouchableOpacity
                style={[styles.sidebarNavItem, isSidebarCollapsed && styles.sidebarNavItemCollapsed]}
                onPress={() => navigate('Scorecard', { matchId })}
                activeOpacity={0.7}
              >
                <Text style={styles.sidebarNavIcon}>📋</Text>
                {!isSidebarCollapsed && (
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={styles.sidebarNavText}>Scorecard</Text>
                    <View style={styles.sidebarBadgeBlue}>
                      <Text style={styles.sidebarBadgeBlueText}>LIVE</Text>
                    </View>
                  </View>
                )}
              </TouchableOpacity>

              {/* 3. 3D Milestones Showcase */}
              <TouchableOpacity
                style={[styles.sidebarNavItem, isSidebarCollapsed && styles.sidebarNavItemCollapsed]}
                onPress={() => navigate('MilestoneGallery')}
                activeOpacity={0.7}
              >
                <Text style={styles.sidebarNavIcon}>🏆</Text>
                {!isSidebarCollapsed && (
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={styles.sidebarNavText}>3D Milestones</Text>
                    <View style={[styles.sidebarBadgeBlue, { backgroundColor: '#f59e0b' }]}>
                      <Text style={styles.sidebarBadgeBlueText}>NEW</Text>
                    </View>
                  </View>
                )}
              </TouchableOpacity>

              {/* 4. Breaks */}
              <TouchableOpacity
                style={[styles.sidebarNavItem, isSidebarCollapsed && styles.sidebarNavItemCollapsed]}
                onPress={() => handleOpenBreaksModal()}
                activeOpacity={0.7}
              >
                <Text style={styles.sidebarNavIcon}>☕</Text>
                {!isSidebarCollapsed && (
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={styles.sidebarNavText}>Breaks</Text>
                    {breaksList.length > 0 && (
                      <View style={styles.sidebarBadgeOrange}>
                        <Text style={styles.sidebarBadgeOrangeText}>{breaksList.length}</Text>
                      </View>
                    )}
                  </View>
                )}
              </TouchableOpacity>



              {/* 7. End Innings */}
              <TouchableOpacity
                style={[styles.sidebarNavItem, isSidebarCollapsed && styles.sidebarNavItemCollapsed]}
                onPress={() => setShowEndModal(true)}
                activeOpacity={0.7}
              >
                <Text style={styles.sidebarNavIcon}>🏁</Text>
                {!isSidebarCollapsed && <Text style={styles.sidebarNavText}>End Match</Text>}
              </TouchableOpacity>

              {/* 8. Match Events */}
              <TouchableOpacity
                style={[styles.sidebarNavItem, isSidebarCollapsed && styles.sidebarNavItemCollapsed]}
                onPress={() => setShowMatchEventsModal(true)}
                activeOpacity={0.7}
              >
                <Text style={styles.sidebarNavIcon}>⚡</Text>
                {!isSidebarCollapsed && <Text style={styles.sidebarNavText}>Match Events</Text>}
              </TouchableOpacity>

              {/* 8b. Postpone / Resume Match */}
              <TouchableOpacity
                style={[
                  styles.sidebarNavItem,
                  isSidebarCollapsed && styles.sidebarNavItemCollapsed,
                  matchStatus === 'POSTPONED' && { backgroundColor: '#fef3c7', borderColor: '#f59e0b' }
                ]}
                onPress={() => {
                  if (matchStatus === 'POSTPONED') {
                    handleResumeMatch();
                  } else {
                    setShowPostponeModal(true);
                  }
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.sidebarNavIcon}>{matchStatus === 'POSTPONED' ? '▶️' : '⏸️'}</Text>
                {!isSidebarCollapsed && (
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={[styles.sidebarNavText, matchStatus === 'POSTPONED' && { color: '#b45309', fontWeight: 'bold' }]}>
                      {matchStatus === 'POSTPONED' ? 'Resume Match' : 'Postpone Match'}
                    </Text>
                    {matchStatus === 'POSTPONED' && (
                      <View style={[styles.sidebarBadgeOrange, { backgroundColor: '#d97706' }]}>
                        <Text style={styles.sidebarBadgeOrangeText}>FROZEN</Text>
                      </View>
                    )}
                  </View>
                )}
              </TouchableOpacity>

              {/* 9. Change Team */}
              <TouchableOpacity
                style={[styles.sidebarNavItem, isSidebarCollapsed && styles.sidebarNavItemCollapsed]}
                onPress={() => {
                  setChangeTeamBattingTeamId(matchInfo.battingTeamId || matchInfo.teamAId);
                  setChangeTeamStrikerId(striker?.id || '');
                  setChangeTeamNonStrikerId(nonStriker?.id || '');
                  setChangeTeamBowlerId(bowler?.id || '');
                  setShowChangeTeamModal(true);
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.sidebarNavIcon}>🔄</Text>
                {!isSidebarCollapsed && <Text style={styles.sidebarNavText}>Change Team</Text>}
              </TouchableOpacity>

              {/* 10. Umpire Assessment */}
              <TouchableOpacity
                style={[styles.sidebarNavItem, isSidebarCollapsed && styles.sidebarNavItemCollapsed]}
                onPress={() => setShowUmpireModal(true)}
                activeOpacity={0.7}
              >
                <Text style={styles.sidebarNavIcon}>⚖️</Text>
                {!isSidebarCollapsed && <Text style={styles.sidebarNavText}>Umpire Assessment</Text>}
              </TouchableOpacity>

              {/* 11. DLS & VJD Rain Target Engine */}
              <TouchableOpacity
                style={[
                  styles.sidebarNavItem,
                  showDlsModal && styles.sidebarNavItemEditActive,
                  isSidebarCollapsed && styles.sidebarNavItemCollapsed
                ]}
                onPress={() => setShowDlsModal(true)}
                activeOpacity={0.7}
              >
                <Text style={styles.sidebarNavIcon}>🧮</Text>
                {!isSidebarCollapsed && (
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={styles.sidebarNavText}>DLS / VJD Methods</Text>
                    <View style={[styles.sidebarBadgeBlue, { backgroundColor: '#0e7490' }]}>
                      <Text style={styles.sidebarBadgeBlueText}>RAIN</Text>
                    </View>
                  </View>
                )}
              </TouchableOpacity>

              {/* 11. Edit Mode */}
              <TouchableOpacity
                style={[
                  styles.sidebarNavItem,
                  isEditMode && styles.sidebarNavItemEditActive,
                  isSidebarCollapsed && styles.sidebarNavItemCollapsed
                ]}
                onPress={() => {
                  const nextMode = !isEditMode;
                  setIsEditMode(nextMode);
                  const msg = nextMode ? 'Edit Mode Activated: Delivery undo & ball edits enabled.' : 'Edit Mode Deactivated.';
                  Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Edit Mode', msg);
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.sidebarNavIcon}>✏️</Text>
                {!isSidebarCollapsed && (
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={[styles.sidebarNavText, isEditMode && { color: '#b45309', fontWeight: 'bold' }]}>
                      {isEditMode ? 'Edit Mode (ON)' : 'Edit Mode'}
                    </Text>
                    {isEditMode && (
                      <View style={styles.sidebarBadgeYellow}>
                        <Text style={styles.sidebarBadgeYellowText}>ON</Text>
                      </View>
                    )}
                  </View>
                )}
              </TouchableOpacity>
            </ScrollView>

            {/* Sidebar Bottom Actions (Matches Image 1) */}
            <View style={styles.sidebarBottomArea}>
              <TouchableOpacity
                style={[styles.sidebarLogoutBtn, isSidebarCollapsed && { paddingHorizontal: 6, justifyContent: 'center' }]}
                onPress={() => setShowExitModal(true)}
                activeOpacity={0.7}
              >
                <Text style={styles.sidebarLogoutIcon}>↪</Text>
                {!isSidebarCollapsed && (
                  <Text style={styles.sidebarLogoutText}>Exit Scorer</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.sidebarCollapseBtn}
                onPress={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                activeOpacity={0.7}
              >
                <Text style={styles.sidebarCollapseText}>
                  {isSidebarCollapsed ? '> Expand' : '< Collapse Sidebar'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Main Content Area (Wide, Yellow/Gold Stadium Theme) */}
        <ScrollView
          style={styles.mainContentScroll}
          contentContainerStyle={[
            styles.scroll,
            !isDesktop && { paddingBottom: 100 }
          ]}
          scrollEnabled={true}
          showsVerticalScrollIndicator={true}
          bounces={true}
          nestedScrollEnabled={true}
        >
          <View style={styles.mainLayout}>
            {/* Active Match Postponed Banner */}
            {matchStatus === 'POSTPONED' && (
              <View style={styles.postponedMatchBanner}>
                <View style={styles.postponedBannerLeft}>
                  <View style={styles.postponedIconBadge}>
                    <Text style={{ fontSize: 22 }}>⏸️</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Text style={styles.postponedBannerTitle}>MATCH POSTPONED</Text>
                      <View style={styles.postponedTag}>
                        <Text style={styles.postponedTagText}>SCORING FROZEN</Text>
                      </View>
                    </View>
                    <Text style={styles.postponedBannerReason}>
                      Reason: {(matchInfo as any)?.postponement?.reason || (matchInfo as any)?.postpone_reason || 'Adverse playing conditions / Official decision'}
                    </Text>
                    {Boolean((matchInfo as any)?.postponement?.postponed_score_display) ? (
                      <Text style={[styles.postponedRescheduleNotice, { color: '#b45309', fontWeight: '700', marginTop: 2 }]}>
                        📊 Situation: {(matchInfo as any).postponement.postponed_score_display}
                      </Text>
                    ) : (
                      <Text style={[styles.postponedRescheduleNotice, { color: '#64748b', marginTop: 2 }]}>
                        📊 Situation: {balls > 0 || runs > 0 || wickets > 0 ? `Interrupted at ${runs}/${wickets} (${Math.floor(balls / 6)}.${balls % 6} Ov)` : 'Postponed before match start (0 overs bowled)'}
                      </Text>
                    )}
                    {Boolean((matchInfo as any)?.postponement?.rescheduled_date) && (
                      <Text style={styles.postponedRescheduleNotice}>
                        📅 Rescheduled: {(matchInfo as any).postponement.rescheduled_date} {(matchInfo as any).postponement.rescheduled_time ? `at ${(matchInfo as any).postponement.rescheduled_time}` : ''}
                      </Text>
                    )}
                    {Boolean((matchInfo as any)?.postponement?.notes) && (
                      <Text style={styles.postponedBannerNotes}>
                        Note: {(matchInfo as any).postponement.notes}
                      </Text>
                    )}
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.resumeMatchBtn}
                  onPress={handleResumeMatch}
                  activeOpacity={0.8}
                >
                  <Text style={{ fontSize: 16 }}>▶️</Text>
                  <Text style={styles.resumeMatchBtnText}>RESUME MATCH</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Active Break Banner (Tea / Lunch / Drinks / Rain Break) */}
            {currentBreak && !isInningsBreak && !isMatchEnded && (() => {
              const isRain = currentBreak.type?.toLowerCase().includes('rain') || currentBreak.comments?.toLowerCase().includes('rain');
              return (
                <View style={[
                  styles.activeBreakBanner,
                  isRain && styles.activeRainBanner
                ]}>
                  <View style={[
                    styles.activeBreakIconBox,
                    isRain && { backgroundColor: '#e0f2fe', borderColor: '#7dd3fc' }
                  ]}>
                    <Text style={styles.activeBreakEmoji}>
                      {isRain
                        ? '🌧️'
                        : currentBreak.type?.toLowerCase().includes('tea')
                          ? '☕'
                          : currentBreak.type?.toLowerCase().includes('lunch')
                            ? '🍽️'
                            : currentBreak.type?.toLowerCase().includes('drinks')
                              ? '🥤'
                              : '⏸️'}
                    </Text>
                  </View>
                  <View style={{ flex: 1, paddingHorizontal: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[
                        styles.activeBreakTitle,
                        isRain && { color: '#0369a1' }
                      ]}>
                        {isRain ? '🌧️ MATCH DELAYED DUE TO RAIN' : `${currentBreak.type?.toUpperCase()} IN PROGRESS`}
                      </Text>
                      <View style={[
                        styles.activeBreakLiveTag,
                        isRain && { backgroundColor: '#0284c7' }
                      ]}>
                        <Text style={styles.activeBreakLiveTagText}>
                          {isRain ? 'RAIN DELAY' : 'ON BREAK'}
                        </Text>
                      </View>
                    </View>
                    <Text style={[
                      styles.activeBreakDetails,
                      isRain && { color: '#075985' }
                    ]}>
                      {currentBreak.duration ? `Duration: ${currentBreak.duration} mins` : ''}
                      {currentBreak.startTime && currentBreak.endTime ? ` • ${currentBreak.startTime} - ${currentBreak.endTime}` : ''}
                      {isRain ? ' • Covers on the ground' : (currentBreak.comments && currentBreak.comments !== currentBreak.type ? ` (${currentBreak.comments})` : '')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.resumePlayBtn,
                      isRain && { backgroundColor: '#0284c7', borderColor: '#0369a1' }
                    ]}
                    onPress={() => setShowResumeConfirmModal(true)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.resumePlayBtnText}>
                      {isRain ? '▶ Rain Stopped (Resume)' : '▶ Resume Play'}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })()}

            {/* Innings Break Banner */}
            {isInningsBreak && (() => {
              const currentBattingTeam = (matchInfo?.currentInningsNumber === 2)
                ? (matchInfo?.teamB || 'Team B')
                : (matchInfo?.battingTeam || matchInfo?.teamA || 'Team A');
              const currentBowlingTeam = (matchInfo?.currentInningsNumber === 2)
                ? (matchInfo?.teamA || 'Team A')
                : (matchInfo?.bowlingTeam || matchInfo?.teamB || 'Team B');
              const targetToChase = (runs || 0) + 1;

              return (
                <View style={styles.inningsBreakBanner}>
                  <View style={styles.inningsBreakImgWrapper}>
                    <Image
                      source={IMG_END_INNINGS}
                      style={styles.inningsBreakThumbnail}
                      resizeMode="contain"
                    />
                  </View>
                  <View style={{ flex: 1, paddingHorizontal: 4 }}>
                    <Text style={styles.inningsBreakTitle}>⏸️ INNINGS BREAK IN PROGRESS</Text>
                    <Text style={styles.inningsBreakTeam}>
                      {currentBattingTeam}: {runs}/{wickets} ({getOvers(balls)} overs)
                    </Text>
                    <Text style={styles.inningsBreakSub}>
                      {targetRuns || targetToChase ? `Target for ${currentBowlingTeam}: ${targetRuns || targetToChase} runs.` : 'First innings has concluded.'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.startInningsBtn}
                    disabled={isStartingNextInnings}
                    onPress={handleStartNextInnings}
                  >
                    {isStartingNextInnings ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <Text style={styles.startInningsBtnText}>Start 2nd Innings ▶</Text>
                    )}
                  </TouchableOpacity>
                </View>
              );
            })()}

            {/* Match Completed Champions Celebration Card */}
            {isMatchEnded && (() => {
              const { winnerName, winMargin, fullSummary } = getWinnerInfo();
              return (
                <View style={[styles.championsCelebrationCard, { position: 'relative' }]}>
                  {/* Dynamic Falling Confetti / Colour Papers (lazy-loaded, non-blocking) */}
                  <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1 }}>
                    <React.Suspense fallback={null}>
                      <CricketConfetti active={confettiActive} count={85} />
                    </React.Suspense>
                  </View>

                  {/* Top Status Header with Fireworks Fanfare */}
                  <View style={styles.championTopHeader}>
                    <Text style={{ fontSize: 16 }}>🎆</Text>
                    <View style={styles.championPulsingDot} />
                    <Text style={styles.championTopHeaderText}>
                      👑 OFFICIAL MATCH CONCLUDED • MATCH CHAMPIONS 👑
                    </Text>
                    <View style={styles.championPulsingDot} />
                    <Text style={{ fontSize: 16 }}>🎇</Text>
                  </View>

                  {/* Main Card Content */}
                  <View style={styles.championCardBody}>
                    {/* The 3D Cricket Champions Collectible Figurine Statuette (Sketchfab 3D Style) */}
                    <View style={styles.championArtworkWrapper}>
                      <React.Suspense fallback={null}>
                        <CricketFigurine3D
                          imageSource={IMG_CHAMPIONS}
                          playerName={winnerName || 'CHAMPIONS'}
                          badgeText={winMargin || 'MATCH CHAMPIONS'}
                          milestoneTitle="MATCH WINNER"
                          height={200}
                        />
                      </React.Suspense>
                    </View>

                    {/* The Crown ('Kiritam') & Winner Details */}
                    <View style={styles.championDetailsCol}>
                      {/* Glowing Crown Badge */}
                      <View style={styles.crownContainer}>
                        <Text style={styles.crownGlow}>✨</Text>
                        <View style={styles.crownCircle}>
                          <Text style={styles.crownEmoji}>👑</Text>
                        </View>
                        <Text style={styles.crownGlow}>✨</Text>
                      </View>

                      <Text style={styles.championKiritamLabel}>OFFICIAL MATCH CHAMPION</Text>

                      {/* Team Won Name */}
                      <Text style={styles.championTeamName} numberOfLines={2}>
                        {winnerName}
                      </Text>

                      {/* Win Margin Badge */}
                      <View style={styles.winMarginChip}>
                        <Text style={styles.winMarginTrophy}>🏆</Text>
                        <Text style={styles.winMarginText}>{winMargin}</Text>
                      </View>

                      {/* Full Result Summary */}
                      <Text style={styles.championFullSummary}>
                        "{fullSummary}"
                      </Text>

                      {/* Tournament & Venue Details */}
                      <View style={styles.championTournamentRow}>
                        <Text style={styles.championTournamentText}>
                          🏏 {matchInfo.tournament || 'Virudhunagar District Cricket'} • {matchInfo.venue || 'CFVD Ground'}
                        </Text>
                      </View>

                      {/* OFFICIAL MAN OF THE MATCH PRESENTATION PODIUM */}
                      <View style={styles.motmPresentationCard}>
                        <View style={styles.motmRibbonHeader}>
                          <Text style={styles.motmRibbonText}>🏆 OFFICIAL PLAYER OF THE MATCH 🏆</Text>
                        </View>
                        <View style={styles.motmCardContentRow}>
                          <View style={styles.motmImageCircle}>
                            <Image
                              source={IMG_MAN_OF_THE_MATCH}
                              style={styles.motmImage}
                              resizeMode="contain"
                            />
                          </View>
                          <View style={styles.motmInfoCol}>
                            <Text style={styles.motmPlayerTitle}>
                              {matchInfo?.playerOfTheMatch || playerOfMatchInput || 'To be announced'}
                            </Text>
                            <Text style={styles.motmTeamSubtitle}>
                              {winnerName || matchInfo?.teamA} • Match Winning Performance
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                              <View style={styles.motmPillBadge}>
                                <Text style={styles.motmPillBadgeText}>⭐ MAN OF THE MATCH AWARD</Text>
                              </View>
                              <TouchableOpacity
                                onPress={handleOpenPotmModal}
                                activeOpacity={0.8}
                                style={{
                                  backgroundColor: '#fef3c7',
                                  borderWidth: 1,
                                  borderColor: '#f59e0b',
                                  paddingHorizontal: 10,
                                  paddingVertical: 4,
                                  borderRadius: 999
                                }}
                              >
                                <Text style={{ fontSize: 11, fontWeight: '800', color: '#92400e' }}>
                                  🏅 {matchInfo?.playerOfTheMatch ? 'Change POTM' : 'Select POTM'}
                                </Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        </View>
                      </View>

                      {/* Action buttons */}
                      <View style={styles.championActionsRow}>
                        {/* Blast Confetti / Colour Papers Button */}
                        <TouchableOpacity
                          style={styles.blastConfettiBtn}
                          onPress={() => {
                            setConfettiActive(false);
                            setTimeout(() => {
                              setConfettiActive(true);
                              playVictoryFanfare();
                            }, 50);
                          }}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.blastConfettiBtnText}>🎉 Blast Confetti (Colour Papers) 🎉</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.viewScorecardBtn}
                          onPress={() => navigate('Scorecard', { matchId, returnTo: 'LiveScoring', status: 'COMPLETED' })}
                          activeOpacity={0.85}
                        >
                          <Text style={styles.viewScorecardBtnText}>📊 View Official Scorecard ▶</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.viewScorecardBtn, { backgroundColor: '#059669', shadowColor: '#059669' }]}
                          onPress={() => navigate('Dashboard')}
                          activeOpacity={0.85}
                        >
                          <Text style={styles.viewScorecardBtnText}>🏠 Back to Scorer Dashboard</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })()}

            {/* Over Complete Banner (Only if LIVE and not in Innings Break) */}
            {isOverComplete && matchStatus === 'LIVE' && !isInningsBreak && !isMatchEnded && (
              <View style={styles.overCompleteBanner}>
                <Text style={styles.overCompleteText}>
                  ⚠️ Over Complete! Six legal deliveries bowled. Please appoint the next bowler.
                </Text>
                <TouchableOpacity style={styles.openBowlerBtn} onPress={() => setShowBowlerModal(true)}>
                  <Text style={styles.openBowlerBtnText}>Select Bowler</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* EDIT MODE STICKY BANNER */}
            {isEditMode && (
              <View style={styles.editModeBanner}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.editModeBannerTitle}>✏️ EDIT MODE ACTIVE</Text>
                  <Text style={styles.editModeBannerSub}>
                    Scorer correction mode is ON. Tap 'Undo Ball' or tap any past ball below in "Recent Deliveries" to retroactively edit runs, extras, or wickets!
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.editModeUndoBtn}
                  onPress={handleUndoLastDelivery}
                  disabled={isUndoingDelivery}
                >
                  {isUndoingDelivery ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.editModeUndoBtnText}>↺ Undo Ball</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.editModeExitBtn}
                  onPress={() => setIsEditMode(false)}
                >
                  <Text style={styles.editModeExitBtnText}>Exit Edit</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* TOP SECTION: SCOREBOARD & PLAYERS */}
            <View style={styles.topSection}>
              <View style={styles.scoreBoardCard}>
                {/* Previous Innings Overview Banner (Preserves & Displays Innings 1 score e.g. Virudhunagar Spartans 34/10) */}
                {allInningsList && allInningsList.length > 1 && (
                  <View style={styles.previousInningsBanner}>
                    <Text style={styles.previousInningsText}>
                      1st Inn: <Text style={styles.previousInningsBold}>{allInningsList[0].battingTeam} {allInningsList[0].score}</Text>
                    </Text>
                  </View>
                )}
                {(() => {
                  const isSecondInnings = Boolean((allInningsList && allInningsList.length > 1) || matchInfo?.currentInningsNumber === 2);
                  const totalMatchOvers = matchInfo?.revisedOvers || matchInfo?.overs || 20;
                  const totalMatchBalls = Math.round(totalMatchOvers * 6);
                  const remainingBalls = Math.max(0, totalMatchBalls - balls);
                  const remOvers = `${Math.floor(remainingBalls / 6)}.${remainingBalls % 6}`;
                  const crr = balls > 0 ? ((runs / balls) * 6).toFixed(2) : '0.00';
                  const runsNeeded = targetRuns ? Math.max(0, targetRuns - runs) : 0;
                  const rrr = remainingBalls > 0 && targetRuns && runsNeeded > 0
                    ? (((runsNeeded) / remainingBalls) * 6).toFixed(2)
                    : null;

                  return (
                    <>
                      <Text style={styles.battingTeam}>
                        {(matchInfo?.battingTeam || matchInfo?.teamA || 'BATTING TEAM').toUpperCase()}
                        {isSecondInnings ? ' (2ND INNINGS)' : ' (1ST INNINGS)'}
                      </Text>
                      <View style={styles.scoreRow}>
                        <Text style={styles.scoreText}>{runs}/{wickets}</Text>
                        <Text style={styles.oversText}>
                          ({getOvers(balls)} / {totalMatchOvers} Ov)
                        </Text>
                      </View>
                      <Text style={styles.rrText}>
                        CRR: {crr}
                        {matchStatus === 'COMPLETED' ? (
                          ` | ${matchInfo?.result || 'Match Completed'}`
                        ) : isSecondInnings && targetRuns ? (
                          runs >= targetRuns ? (
                            ` | Target: ${targetRuns} (Target Achieved!)`
                          ) : (
                            ` | Target: ${targetRuns} (Need ${runsNeeded} runs in ${remainingBalls} balls • RRR: ${rrr || '0.00'})`
                          )
                        ) : (
                          ` • Remaining: ${remainingBalls} balls (${remOvers} Ov)`
                        )}
                      </Text>
                    </>
                  );
                })()}
                {lastDismissal ? (
                  <View style={styles.lastWicketChip}>
                    <Text style={styles.lastWicketTag}>⚡ LAST WICKET (Ov {lastDismissal.ball}):</Text>
                    <Text style={styles.lastWicketText} numberOfLines={1}>
                      {lastDismissal.batterName} ({lastDismissal.dismissalText || lastDismissal.dismissalType})
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.playersContainer}>
                <View style={styles.playerCard}>
                  <View style={styles.battersCardHeader}>
                    <Text style={styles.playerRole}>BATTERS</Text>
                    {matchStatus !== 'COMPLETED' ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <TouchableOpacity
                          style={styles.injurySubPill}
                          onPress={() => handleOpenInjuryBatterChange('striker')}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.injurySubPillText}>🩹 Injury Sub</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.swapStrikeBtn}
                          onPress={handleSwapStrike}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.swapStrikeBtnText}>⇄ Swap Strike</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>

                  {/* Striker Row - Tappable to change player */}
                  <TouchableOpacity
                    style={[styles.playerRow, matchStatus !== 'COMPLETED' && styles.playerRowTappable]}
                    disabled={matchStatus === 'COMPLETED'}
                    onPress={() => handleOpenChangeBatter('striker')}
                    activeOpacity={0.7}
                  >
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[styles.playerName, styles.striker]} numberOfLines={1}>
                        * {striker ? striker.name : 'Striker TBA'}
                      </Text>
                      {matchStatus !== 'COMPLETED' ? (
                        <View style={styles.changeBatterBadge}>
                          <Text style={styles.changeBatterBadgeText}>Change ✎</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.playerStats}>
                      {striker ? `${striker.runs} (${striker.balls})` : '0 (0)'}
                    </Text>
                  </TouchableOpacity>

                  {/* Non-Striker Row - Tappable to change player */}
                  <TouchableOpacity
                    style={[styles.playerRow, matchStatus !== 'COMPLETED' && styles.playerRowTappable]}
                    disabled={matchStatus === 'COMPLETED'}
                    onPress={() => handleOpenChangeBatter('nonStriker')}
                    activeOpacity={0.7}
                  >
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.playerName} numberOfLines={1}>
                        {nonStriker ? nonStriker.name : 'Non-Striker TBA'}
                      </Text>
                      {matchStatus !== 'COMPLETED' ? (
                        <View style={styles.changeBatterBadge}>
                          <Text style={styles.changeBatterBadgeText}>Change ✎</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.playerStats}>
                      {nonStriker ? `${nonStriker.runs} (${nonStriker.balls})` : '0 (0)'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.playerCard}>
                  <View style={styles.battersCardHeader}>
                    <Text style={styles.playerRole}>CURRENT BOWLER</Text>
                    {matchStatus !== 'COMPLETED' ? (
                      <TouchableOpacity
                        style={styles.injurySubPill}
                        onPress={handleOpenInjuryBowlerChange}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.injurySubPillText}>🩹 Injury Sub</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    style={[styles.playerRow, matchStatus !== 'COMPLETED' && styles.playerRowTappable]}
                    disabled={matchStatus === 'COMPLETED'}
                    onPress={handleOpenChangeBowler}
                    activeOpacity={0.7}
                  >
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <Text style={styles.playerName} numberOfLines={1}>
                        🎳 {bowler ? bowler.name : 'Bowler TBA'}
                      </Text>
                      {matchStatus !== 'COMPLETED' ? (
                        <View style={styles.changeBatterBadge}>
                          <Text style={styles.changeBatterBadgeText}>Change ✎</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.playerStats}>
                      {bowler
                        ? `${bowler.overs} ov | ${bowler.runs}/${bowler.wickets} | ER: ${bowler.economy}`
                        : '0.0 ov | 0/0 | ER: 0'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* THIS OVER & RECENT DELIVERIES INTERACTIVE STRIP (CricHeroes Retroactive Ball Correction) */}
            <View style={[styles.recentDeliveriesCard, isEditMode && styles.recentDeliveriesCardEditMode]}>
              <View style={styles.recentDeliveriesHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={styles.recentDeliveriesTitle}>
                    {isEditMode ? '✏️ EDIT BALLS (CLICK ANY BALL TO MODIFY)' : '⚡ THIS OVER / RECENT DELIVERIES'}
                  </Text>
                  {isEditMode ? (
                    <View style={styles.editModeTagPill}>
                      <Text style={styles.editModeTagPillText}>DIRECT RETROACTIVE EDIT ON</Text>
                    </View>
                  ) : (
                    <Text style={styles.recentDeliveriesSub}>
                      {(() => {
                        const list = recentDeliveries || [];
                        if (list.length === 0) return '';
                        const getOv = (d: any) =>
                          typeof d?.overNumber === 'number'
                            ? d.overNumber
                            : parseInt(String(d?.ball || '1').split('.')[0], 10);
                        const latestOv = getOv(list[0]);
                        const curCount = list.filter(d => getOv(d) === latestOv).length;
                        return `(${curCount} ${curCount === 1 ? 'ball' : 'balls'} in this over)`;
                      })()}
                    </Text>
                  )}
                </View>
                {isEditMode && (
                  <Text style={styles.editModeTapHint}>
                    Tap any ball chip below to directly fix runs, extras or wickets without undoing subsequent balls.
                  </Text>
                )}
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentDeliveriesScroll}>
                {(() => {
                  const list = recentDeliveries || [];
                  if (list.length === 0) {
                    return (
                      <View style={styles.emptyRecentBallsBox}>
                        <Text style={styles.emptyRecentBallsText}>No deliveries recorded in this innings yet</Text>
                      </View>
                    );
                  }
                  const getOv = (d: any) =>
                    typeof d?.overNumber === 'number'
                      ? d.overNumber
                      : parseInt(String(d?.ball || '1').split('.')[0], 10);
                  const latestOv = getOv(list[0]);
                  const visibleDeliveries = isEditMode
                    ? list
                    : [...list.filter(d => getOv(d) === latestOv)].reverse();

                  return visibleDeliveries.map((del, idx) => {
                    const isWicket = Boolean(del.wicket);
                    const isFour = del.runs === 4 && !del.extra;
                    const isSix = del.runs === 6 && !del.extra;
                    const isExtra = Boolean(del.extra);
                    const isDot = del.runs === 0 && !isExtra && !isWicket;

                    const overIdx = getOv(del);

                    const prevDel = idx > 0 ? visibleDeliveries[idx - 1] : null;
                    const prevOverIdx = prevDel ? getOv(prevDel) : null;

                    const isNewOverSection = idx === 0 || overIdx !== prevOverIdx;
                    const theme = RECENT_OVER_THEMES[Math.abs(overIdx) % RECENT_OVER_THEMES.length];

                    // Total runs scored in this over
                    const overTotalRuns = visibleDeliveries
                      .filter(d => getOv(d) === overIdx)
                      .reduce((sum, d) => sum + (Number(d.runs) || 0) + (Number(d.runsExtras) || 0), 0);

                    return (
                      <React.Fragment key={`del-frag-${del.id || idx}`}>
                        {isNewOverSection && (
                          <View
                            style={[
                              styles.overDividerBadge,
                              idx > 0 && { marginLeft: 10 },
                              {
                                backgroundColor: theme.badgeBg,
                                borderColor: theme.badgeBorder,
                              }
                            ]}
                          >
                            <Text style={[styles.overDividerBadgeText, { color: theme.badgeText }]}>
                              Ov {Math.min(matchInfo?.revisedOvers || matchInfo?.overs || 20, Math.max(1, overIdx))}
                            </Text>
                            <Text style={[styles.overDividerRunsText, { color: theme.badgeText }]}>
                              {overTotalRuns}r
                            </Text>
                          </View>
                        )}

                        <TouchableOpacity
                          key={`del-${del.id || idx}`}
                          style={[
                            styles.ballChip,
                            {
                              backgroundColor: isWicket ? '#fef2f2' : isFour ? '#ecfdf5' : isSix ? '#eff6ff' : isExtra ? '#fffbeb' : theme.chipBg,
                              borderColor: isWicket ? '#ef4444' : isFour ? '#10b981' : isSix ? '#3b82f6' : isExtra ? '#f59e0b' : theme.chipBorder,
                            },
                            isEditMode && styles.ballChipEditMode
                          ]}
                          onPress={() => {
                            if (isEditMode) {
                              handleOpenEditDelivery(del);
                            } else {
                              setInspectingDelivery(del);
                            }
                          }}
                          activeOpacity={0.7}
                        >
                          {isEditMode && <Text style={styles.ballChipPencil}>✏️</Text>}
                          <Text
                            style={[
                              styles.ballChipText,
                              isWicket && styles.ballChipTextWicket,
                              isFour && styles.ballChipTextFour,
                              isSix && styles.ballChipTextSix,
                              isExtra && styles.ballChipTextExtra,
                              isDot && { color: theme.dotText },
                              !isWicket && !isFour && !isSix && !isExtra && !isDot && { color: theme.dotText }
                            ]}
                          >
                            {del.text}
                          </Text>
                          <Text style={[styles.ballChipOverText, { color: theme.subText }]}>
                            {(() => {
                              const parts = String(del.ball || '0.1').split('.');
                              const rawOv = typeof del.overNumber === 'number' ? del.overNumber : parseInt(parts[0] || '0', 10);
                              const displayOv = typeof del.overNumber === 'number'
                                ? Math.max(0, rawOv - 1)
                                : (String(del.id || '').startsWith('temp-') ? rawOv : Math.max(0, rawOv - 1));
                              const ballPart = parts[1] ?? '0';
                              return `${displayOv}.${ballPart}`;
                            })()}
                          </Text>
                        </TouchableOpacity>
                      </React.Fragment>
                    );
                  });
                })()}
              </ScrollView>
            </View>

            {/* BOTTOM SECTION: SCORING ENGINE CONTROLS & KEYPAD (Hidden when match is COMPLETED) */}
            {matchStatus !== 'COMPLETED' ? (
              <View style={styles.controlsSection}>
                <View style={styles.controlPanel}>
                  {/* 1. Primary Action Row: START BALL / END BALL & START OVER / END OVER */}
                  <View style={styles.primaryEngineActionBar}>
                    <TouchableOpacity
                      style={[
                        styles.enginePrimaryBtn,
                        isBallInProgress ? styles.engineEndBallBtn : styles.engineStartBallBtn,
                        (matchStatus !== 'LIVE' || isInningsBreak || isMatchEnded) && styles.btnDisabled
                      ]}
                      disabled={matchStatus !== 'LIVE' || isInningsBreak || isMatchEnded}
                      onPress={() => setIsBallInProgress(!isBallInProgress)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.enginePrimaryBtnText}>
                        {isBallInProgress ? '● OVER ACTIVE' : 'START OVER ▶'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.enginePrimaryBtn,
                        styles.engineOverBtn,
                        (matchStatus !== 'LIVE' || isInningsBreak || isMatchEnded) && styles.btnDisabled
                      ]}
                      disabled={matchStatus !== 'LIVE' || isInningsBreak || isMatchEnded}
                      onPress={() => {
                        if (isOverComplete || (balls % 6 === 0 && balls > 0)) {
                          setShowBowlerModal(true);
                        } else {
                          const msg = `Current Over: ${getOvers(balls)} (${balls % 6} legal deliveries bowled). Confirm end over?`;
                          Platform.OS === 'web'
                            ? (window.confirm(msg) && setShowBowlerModal(true))
                            : Alert.alert('End Over', msg, [
                              { text: 'Cancel', style: 'cancel' },
                              { text: 'End Over Now', onPress: () => setShowBowlerModal(true) }
                            ]);
                        }
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.enginePrimaryBtnText}>
                        {isOverComplete ? 'START OVER' : `END OVER (${getOvers(balls)})`}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* SMART RULES QUICK BAR & FREE HIT LIVE BANNER */}
                  {isFreeHitActive && (
                    <View style={styles.freeHitLiveBanner}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                        <Text style={{ fontSize: 18 }}>⚡</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.freeHitLiveTitle}>FREE HIT IN PROGRESS!</Text>
                          <Text style={styles.freeHitLiveSub}>Immunity: Bowled, Caught, LBW, Stumped • RUN OUT ONLY</Text>
                        </View>
                      </View>
                    </View>
                  )}

                  {/* Live Rule 8: Powerplay & Fielding Restrictions Pill + 1-Tap Fielding Violation No-Ball */}
                  {(() => {
                    const ppOvers = Number(tournamentRules?.powerplay_overs ?? 5);
                    const curOverNum = Math.floor((balls || 0) / 6) + 1;
                    const inPP = curOverNum <= ppOvers;
                    const maxOut = inPP
                      ? Number(tournamentRules?.max_outside_powerplay ?? 2)
                      : Number(tournamentRules?.max_outside_post_powerplay ?? 5);
                    const maxLeg = Number(tournamentRules?.max_on_side_fielders ?? 5);
                    const maxCrease = Number(tournamentRules?.max_on_side_behind_crease ?? 2);
                    const maxBowlerOv = Number(tournamentRules?.max_overs_per_bowler || 0);
                    const chainOverOn = Boolean(tournamentRules?.allow_chain_over);
                    return (
                      <View style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        paddingHorizontal: isDesktop ? 10 : 7,
                        paddingVertical: isDesktop ? 6 : 3.5,
                        marginBottom: isDesktop ? 8 : 4,
                        borderRadius: 6,
                        backgroundColor: inPP ? '#fef3c7' : '#f1f5f9',
                        borderWidth: 1,
                        borderColor: inPP ? '#f59e0b' : '#cbd5e1'
                      }}>
                        <Text
                          numberOfLines={isDesktop ? undefined : 2}
                          style={{ fontSize: isDesktop ? 11 : 9.5, lineHeight: isDesktop ? 15 : 12.5, fontWeight: '800', color: inPP ? '#92400e' : '#334155', flex: 1, minWidth: 0 }}
                        >
                          {inPP ? `⚡ PP (${curOverNum}/${ppOvers})` : `🛡️ POST-PP (Ov ${curOverNum})`} • Out:{maxOut} • Leg:{maxLeg} • Behind:{maxCrease}{maxBowlerOv > 0 ? ` • Max ${maxBowlerOv}Ov` : ''} • {chainOverOn ? 'Chain:ON' : 'Chain:OFF'}
                        </Text>
                        <TouchableOpacity
                          disabled={matchStatus !== 'LIVE' || isInningsBreak || isMatchEnded}
                          onPress={() => handleScore(0, 'noball', {
                            noBallReason: 'FIELDING_RESTRICTION',
                            remarks: 'Rule 8 Fielding Restriction Violation — No Ball + Free Hit'
                          })}
                          style={{
                            paddingHorizontal: 7,
                            paddingVertical: 3.5,
                            borderRadius: 5,
                            backgroundColor: '#dc2626',
                            flexShrink: 0,
                            opacity: (matchStatus !== 'LIVE' || isInningsBreak || isMatchEnded) ? 0.4 : 1
                          }}
                        >
                          <Text style={{ fontSize: 10, fontWeight: '800', color: '#ffffff' }}>
                            🚫 Fielding NB
                          </Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })()}

                  {/* Umpire Signals & DLS/VJD Quick Navigation Buttons */}
                  <View style={{ flexDirection: 'row', gap: isDesktop ? 8 : 4, marginBottom: isDesktop ? 10 : 6, flexWrap: 'nowrap' }}>
                    <TouchableOpacity
                      style={[styles.smartRulesNavBtn, { flex: 1, paddingVertical: isDesktop ? 7 : 5, paddingHorizontal: 4, marginVertical: 0, backgroundColor: '#0284c7', borderColor: '#0ea5e9' }]}
                      onPress={() => setShowUmpireGallery(true)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.smartRulesNavBtnText, { color: '#ffffff', fontSize: isDesktop ? 12 : 10.5 }]} numberOfLines={1}>
                        {isDesktop ? '🏁 Umpire Hand Signals' : '🏁 Signals'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.smartRulesNavBtn, { flex: 1, paddingVertical: isDesktop ? 7 : 5, paddingHorizontal: 4, marginVertical: 0, backgroundColor: '#0e7490', borderColor: '#0891b2' }]}
                      onPress={() => setShowDlsModal(true)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.smartRulesNavBtnText, { color: '#ffffff', fontSize: isDesktop ? 12 : 10.5 }]} numberOfLines={1}>
                        {isDesktop ? '🧮 DLS & VJD Methods' : '🧮 DLS / VJD'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Main Scoring Keypad Grid */}
                  <View style={styles.engineKeypadContainer}>
                    {/* Row 1: 0, 1, 2 */}
                    <View style={styles.engineKeypadRow}>
                      {[0, 1, 2].map((run) => {
                        const isDisabled =
                          isOverComplete ||
                          showBowlerModal ||
                          matchStatus !== 'LIVE' ||
                          isInningsBreak ||
                          isMatchEnded;

                        return (
                          <TouchableOpacity
                            key={`key-${run}`}
                            disabled={isDisabled}
                            delayPressIn={0}
                            style={[
                              styles.engineKeypadBtn,
                              run === 0 ? styles.scoreBtnDot : styles.scoreBtnNormal,
                              isDisabled && styles.btnDisabled
                            ]}
                            onPress={() => handleScore(run, 'normal')}
                            activeOpacity={0.6}
                          >
                            <Text
                              style={[
                                styles.engineKeypadText,
                                run === 0 ? styles.scoreBtnTextDot : styles.scoreBtnTextNormal
                              ]}
                            >
                              {run}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {/* Row 2: 3, 4, 6 */}
                    <View style={styles.engineKeypadRow}>
                      {[3, 4, 6].map((run) => {
                        const isDisabled =
                          isOverComplete ||
                          showBowlerModal ||
                          matchStatus !== 'LIVE' ||
                          isInningsBreak ||
                          isMatchEnded;

                        let bStyle = styles.scoreBtnNormal;
                        let tStyle: any = [styles.engineKeypadText, styles.scoreBtnTextNormal];
                        if (run === 4) {
                          bStyle = styles.scoreBtnFour;
                          tStyle = [styles.engineKeypadText, styles.scoreBtnTextBoundary];
                        }
                        if (run === 6) {
                          bStyle = styles.scoreBtnSix;
                          tStyle = [styles.engineKeypadText, styles.scoreBtnTextSix];
                        }

                        return (
                          <TouchableOpacity
                            key={`key-${run}`}
                            disabled={isDisabled}
                            delayPressIn={0}
                            style={[styles.engineKeypadBtn, bStyle, isDisabled && styles.btnDisabled]}
                            onPress={() => handleScore(run, 'normal')}
                            activeOpacity={0.6}
                          >
                            <Text style={tStyle}>{run}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {/* Row 3: OVER THROW, EXTRAS */}
                    <View style={styles.engineKeypadRow}>
                      <TouchableOpacity
                        style={[styles.engineKeypadBtn, styles.engineAuxKeypadBtn]}
                        onPress={() => setShowOverThrowModal(true)}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.engineAuxKeypadText}>OVER THROW</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.engineKeypadBtn, styles.engineAuxKeypadBtn, { backgroundColor: '#005960', borderColor: '#0d9488' }]}
                        onPress={() => setShowExtrasModal(true)}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.engineAuxKeypadText, { color: '#fef08a' }]}>EXTRAS</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Row 4: WICKET */}
                    <View style={styles.engineKeypadRow}>
                      <TouchableOpacity
                        disabled={
                          isOverComplete ||
                          showBowlerModal ||
                          isSubmittingDelivery ||
                          matchStatus !== 'LIVE' ||
                          isInningsBreak ||
                          isMatchEnded
                        }
                        style={[
                          styles.engineKeypadBtn,
                          styles.wicketBtn,
                          { flex: 1 },
                          (isOverComplete || isSubmittingDelivery || matchStatus !== 'LIVE' || isInningsBreak || isMatchEnded) && styles.btnDisabled
                        ]}
                        onPress={handleWicketClick}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.engineKeypadText, styles.wicketBtnText]}>🛑 WICKET</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>

                {/* Bottom Actions Bar */}
                <View style={styles.actionPanel}>
                  {isMatchEnded ? (
                    <>
                      <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: '#059669', borderColor: '#047857', flex: 1 }]}
                        onPress={() => navigate('Dashboard')}
                        activeOpacity={0.85}
                      >
                        <Text style={[styles.actionBtnText, { color: '#ffffff', fontWeight: 'bold' }]}>
                          🏠 Back to Scorer Dashboard
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.actionBtn, styles.scorecardBtn, { flex: 1 }]}
                        onPress={() => navigate('Scorecard', { matchId, returnTo: 'LiveScoring', status: 'COMPLETED' })}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.scorecardBtnText}>📊 View Full Scorecard</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      <TouchableOpacity
                        style={[styles.actionBtn, styles.undoBtn]}
                        onPress={handleUndoLastDelivery}
                        disabled={isUndoingDelivery || balls === 0 || matchStatus !== 'LIVE'}
                      >
                        {isUndoingDelivery ? (
                          <ActivityIndicator size="small" color="#FFF" />
                        ) : (
                          <Text
                            style={[
                              styles.actionBtnText,
                              { color: balls === 0 || matchStatus !== 'LIVE' ? '#94a3b8' : '#FFF' }
                            ]}
                          >
                            ↺ Undo Last Ball
                          </Text>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.actionBtn, styles.scorecardBtn]}
                        onPress={() => navigate('Scorecard', { matchId, returnTo: 'LiveScoring', status: matchStatus })}
                      >
                        <Text style={styles.scorecardBtnText}>View Full Scorecard</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.actionBtn, styles.endBtn]}
                        disabled={isInningsBreak || isMatchEnded}
                        onPress={confirmEndInnings}
                      >
                        <Text style={styles.endBtnText}>End Match</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </View>
            ) : null}
          </View>

          {isDesktop && <SharedFooter />}
        </ScrollView>
      </View>

      {/* PLAYER OF THE MATCH (POTM) SELECTION MODAL */}
      <Modal
        visible={potmModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPotmModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 480 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <View>
                <Text style={styles.bowlerModalTitle}>🏅 Player of the Match</Text>
                <Text style={{ fontSize: 12, color: '#64748b' }}>
                  Highest-rated player is pre-selected. Saving recalculates match ratings.
                </Text>
              </View>
              <TouchableOpacity onPress={() => setPotmModalOpen(false)}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: '#64748b' }}>✕</Text>
              </TouchableOpacity>
            </View>

            {isLoadingPotm ? (
              <View style={{ padding: 24, alignItems: 'center' }}>
                <ActivityIndicator size="small" color="#0f172a" />
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 300, marginBottom: 14 }}>
                {potmCandidates.map((c, idx) => {
                  const isSelected = selectedPotmId === c.id;
                  return (
                    <TouchableOpacity
                      key={c.id}
                      onPress={() => setSelectedPotmId(c.id)}
                      style={[
                        styles.bowlerOption,
                        isSelected && styles.bowlerOptionSelected
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={styles.bowlerOptionName}>{c.name}</Text>
                          {idx === 0 && c.rating !== null ? (
                            <View style={{ backgroundColor: '#fef3c7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                              <Text style={{ fontSize: 10, fontWeight: '800', color: '#92400e' }}>Suggested</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={{ fontSize: 11.5, color: '#64748b' }}>
                          {c.teamName} • {c.role}
                        </Text>
                      </View>
                      {c.rating !== null ? (
                        <View style={{ backgroundColor: '#eff6ff', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                          <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#1d4ed8' }}>⭐ {c.rating}</Text>
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <TouchableOpacity
                onPress={() => setPotmModalOpen(false)}
                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8, backgroundColor: '#f1f5f9' }}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#334155' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={!selectedPotmId || isSavingPotm}
                onPress={handleSavePotm}
                style={[styles.modalConfirmBtn, (!selectedPotmId || isSavingPotm) && styles.btnDisabled]}
              >
                <Text style={styles.modalConfirmText}>{isSavingPotm ? 'Saving...' : 'Save POTM'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* AUTOMATIC NEXT BOWLER POPUP MODAL (Only when match is LIVE) */}
      <Modal
        visible={showBowlerModal && matchStatus === 'LIVE' && !isInningsBreak && !isMatchEnded}
        transparent
        animationType="fade"
        onRequestClose={() => { }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 500 }]}>
            <View style={styles.bowlerModalHeader}>
              <View style={styles.bowlerBadgeTag}>
                <Text style={styles.bowlerBadgeTagText}>OVER COMPLETED (6 LEGAL DELIVERIES)</Text>
              </View>
              <Text style={styles.bowlerModalTitle}>Select Next Bowler</Text>
              <Text style={styles.bowlerModalSub}>
                Appoint the bowler for the next over from the bowling team's Playing XI.
              </Text>
            </View>

            {previousBowlerId && (
              <View style={styles.prevBowlerBanner}>
                <Text style={styles.prevBowlerBannerLabel}>PREVIOUS OVER BOWLER</Text>
                <Text style={styles.prevBowlerBannerName}>
                  {bowlingSquad.find((b) => b.id === previousBowlerId)?.name || bowler?.name || 'Previous Bowler'}
                </Text>
                <Text style={styles.prevBowlerBannerNote}>
                  {tournamentRules?.allow_chain_over
                    ? '🔗 Chain Over Enabled: Same bowler can bowl consecutive overs (subject to bowler quota).'
                    : 'Rule: Bowler who bowled the previous over is ineligible for consecutive overs.'}
                </Text>
              </View>
            )}

            {bowlerErrorMessage && (
              <View style={styles.errorAlertBox}>
                <Text style={styles.errorAlertText}>⚠️ {bowlerErrorMessage}</Text>
              </View>
            )}

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 8 }}>
              <Text style={[styles.selectLabel, { marginBottom: 0, flex: 1 }]}>
                CHOOSE FROM BOWLING TEAM PLAYING XI{tournamentRules?.max_overs_per_bowler ? ` (MAX ${tournamentRules.max_overs_per_bowler} OV/BOWLER)` : ''}:
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setCustomNextBowlerMode((prev) => !prev);
                  setSelectedNextBowlerId('');
                  setBowlerErrorMessage(null);
                }}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: customNextBowlerMode ? '#0f172a' : '#cbd5e1',
                  backgroundColor: customNextBowlerMode ? '#0f172a' : '#f8fafc'
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: '800', color: customNextBowlerMode ? '#ffffff' : '#334155' }}>
                  {customNextBowlerMode ? '← Squad List' : '+ Custom Bowler'}
                </Text>
              </TouchableOpacity>
            </View>

            {customNextBowlerMode ? (
              <View style={{ marginBottom: 14, gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>
                  Enter Custom Bowler Name *
                </Text>
                <TextInput
                  style={{
                    borderWidth: 1,
                    borderColor: '#cbd5e1',
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontSize: 13.5,
                    color: '#0f172a',
                    backgroundColor: '#ffffff'
                  }}
                  placeholder="Type bowler full name (e.g. Karthik)"
                  placeholderTextColor="#94a3b8"
                  value={customNextBowlerName}
                  onChangeText={(val) => {
                    setCustomNextBowlerName(val);
                    setBowlerErrorMessage(null);
                  }}
                />
              </View>
            ) : (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, backgroundColor: '#f8fafc', paddingHorizontal: 10, marginBottom: 10 }}>
                  <Text style={{ fontSize: 13, color: '#64748b', marginRight: 6 }}>🔍</Text>
                  <TextInput
                    style={{ flex: 1, paddingVertical: 8, fontSize: 13, color: '#0f172a' }}
                    placeholder="Search bowler by name or role..."
                    placeholderTextColor="#94a3b8"
                    value={nextBowlerSearch}
                    onChangeText={setNextBowlerSearch}
                  />
                  {nextBowlerSearch.length > 0 ? (
                    <TouchableOpacity onPress={() => setNextBowlerSearch('')}>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: '#64748b', paddingHorizontal: 4 }}>✕</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                <ScrollView style={{ maxHeight: 220, marginBottom: 14 }}>
                  {(() => {
                    const q = nextBowlerSearch.trim().toLowerCase();
                    const filtered = sortBowlersByRole(bowlingSquad).filter((p) => {
                      if (!q) return true;
                      return (
                        String(p.name || '').toLowerCase().includes(q) ||
                        String(p.role || '').toLowerCase().includes(q)
                      );
                    });
                    if (filtered.length === 0) {
                      return (
                        <View style={{ padding: 16, alignItems: 'center', gap: 8 }}>
                          <Text style={{ fontSize: 12.5, color: '#64748b', fontWeight: '600' }}>
                            No bowler found matching "{nextBowlerSearch.trim()}".
                          </Text>
                          <TouchableOpacity
                            onPress={() => {
                              setCustomNextBowlerMode(true);
                              setCustomNextBowlerName(nextBowlerSearch.trim());
                              setSelectedNextBowlerId('');
                            }}
                            style={{ backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
                          >
                            <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#1d4ed8' }}>
                              + Use "{nextBowlerSearch.trim()}" as Custom Bowler
                            </Text>
                          </TouchableOpacity>
                        </View>
                      );
                    }
                    return filtered.map((player) => {
                      const allowChain = Boolean(tournamentRules?.allow_chain_over);
                      const maxQuota = Number(player.maxQuota || tournamentRules?.max_overs_per_bowler || 0);
                      const completedOvers = Math.floor(parseFloat(String(player.overs || '0')));
                      const isQuotaFull = Boolean(player.isQuotaFull) || (maxQuota > 0 && completedOvers >= maxQuota);
                      const isPrev = !allowChain && (player.id === previousBowlerId || player.isPreviousBowler);
                      const isDisabled = isPrev || isQuotaFull;
                      const isSamePrevAllowed = allowChain && !isQuotaFull && player.id === previousBowlerId;
                      const isSelected = selectedNextBowlerId === player.id;
                      return (
                        <TouchableOpacity
                          key={player.id}
                          disabled={isDisabled || isSubmittingBowler}
                          style={[
                            styles.bowlerOption,
                            isSelected && styles.bowlerOptionSelected,
                            isDisabled && styles.bowlerOptionDisabled
                          ]}
                          onPress={() => {
                            if (!isDisabled) {
                              setSelectedNextBowlerId(player.id);
                              setBowlerErrorMessage(null);
                            }
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <View
                                style={[
                                  styles.radioDot,
                                  isSelected && styles.radioDotSelected,
                                  isDisabled && styles.radioDotDisabled
                                ]}
                              />
                              <Text
                                style={[
                                  styles.bowlerOptionName,
                                  isDisabled && styles.bowlerOptionNameDisabled
                                ]}
                              >
                                {player.name}
                              </Text>
                              <Text style={styles.bowlerRoleBadge}>{player.role || 'BOWLER'}</Text>
                            </View>
                            <View style={styles.bowlerStatsRow}>
                              <Text style={styles.bowlerStatsText}>
                                {player.overs > 0 || player.runs > 0 || player.wickets > 0
                                  ? `${player.overs}${maxQuota > 0 ? `/${maxQuota}` : ''} ov | ${player.runs} runs | ${player.wickets} wkts | Econ: ${player.economy}`
                                  : `Yet to bowl${maxQuota > 0 ? ` (Max ${maxQuota} ov)` : ''}`}
                              </Text>
                            </View>
                          </View>
                          {isQuotaFull ? (
                            <View style={styles.ineligibleBadge}>
                              <Text style={styles.ineligibleBadgeText}>Quota Full ({maxQuota} Ov)</Text>
                            </View>
                          ) : isPrev ? (
                            <View style={styles.ineligibleBadge}>
                              <Text style={styles.ineligibleBadgeText}>Bowled Prev Over</Text>
                            </View>
                          ) : isSamePrevAllowed ? (
                            <View style={[styles.ineligibleBadge, { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' }]}>
                              <Text style={[styles.ineligibleBadgeText, { color: '#166534' }]}>Chain Over OK</Text>
                            </View>
                          ) : null}
                        </TouchableOpacity>
                      );
                    });
                  })()}
                </ScrollView>
              </>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[
                  styles.modalConfirmBtn,
                  ((customNextBowlerMode ? !customNextBowlerName.trim() : !selectedNextBowlerId) || isSubmittingBowler) && styles.btnDisabled
                ]}
                disabled={(customNextBowlerMode ? !customNextBowlerName.trim() : !selectedNextBowlerId) || isSubmittingBowler}
                onPress={confirmNextBowler}
              >
                {isSubmittingBowler ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.modalConfirmText}>Confirm Next Bowler & Resume</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* CUSTOM RUNS & EXTRAS MODAL */}
      <Modal
        visible={showCustomModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCustomModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 500, width: '92%', maxHeight: '88%', padding: 16, display: 'flex', flexDirection: 'column' }]}>
            {/* Modal Header */}
            <View style={[styles.wicketModalHeader, { marginBottom: 8 }]}>
              <View style={styles.modalTopHeaderRow}>
                <Text style={styles.wicketModalTitle}>⚡ Custom Runs & Extras</Text>
                <TouchableOpacity
                  style={styles.redCloseBtn}
                  onPress={() => setShowCustomModal(false)}
                  activeOpacity={0.7}
                  accessibilityLabel="Close Custom Runs Modal"
                >
                  <Text style={styles.redCloseBtnText}>✕</Text>
                </TouchableOpacity>
              </View>
              <Text style={[styles.wicketModalSub, { fontSize: 11, marginTop: 2 }]}>
                Record any number of runs (e.g. 5 runs, overthrows, penalties, or custom extras).
              </Text>
            </View>

            {/* Scrollable Form Body */}
            <ScrollView
              showsVerticalScrollIndicator={true}
              style={{ flex: 1 }}
              contentContainerStyle={{ paddingBottom: 10 }}
            >
              <Text style={styles.selectLabel}>QUICK RUNS OR ENTER NUMBER:</Text>
              <View style={[styles.customRunChipsRow, { marginBottom: 6 }]}>
                {['1', '2', '3', '4', '5', '6', '7'].map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[styles.customRunChip, customRunsInput === r && styles.customRunChipActive]}
                    onPress={() => setCustomRunsInput(r)}
                  >
                    <Text style={[styles.customRunChipText, customRunsInput === r && styles.customRunChipTextActive]}>{r}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ marginTop: 4, marginBottom: 8 }}>
                <Text style={styles.fieldSubLabel}>NUMBER OF RUNS:</Text>
                <TextInput
                  style={[styles.customNameInput, { height: 38, paddingVertical: 6 }]}
                  keyboardType="numeric"
                  placeholder="e.g. 5"
                  placeholderTextColor="#94a3b8"
                  value={customRunsInput}
                  onChangeText={(val) => setCustomRunsInput(val)}
                />
              </View>

              <Text style={styles.selectLabel}>DELIVERY CATEGORY:</Text>
              <View style={[styles.categoryGrid, { gap: 6, marginBottom: 8 }]}>
                {[
                  { key: 'normal', label: 'Off Bat (Normal)', desc: 'Bat & Team' },
                  { key: 'wide', label: 'Wide + Runs', desc: 'Conceded Extra' },
                  { key: 'noball_bat', label: 'No Ball + Bat', desc: '1 Extra + Bat' },
                  { key: 'noball_extra', label: 'No Ball + Bye', desc: 'Total Extras' },
                  { key: 'bye', label: 'Byes', desc: 'Legal Extra' },
                  { key: 'legbye', label: 'Leg Byes', desc: 'Legal Extra' },
                  { key: 'penalty', label: 'Penalty Runs', desc: 'Team Total' }
                ].map((cat) => (
                  <TouchableOpacity
                    key={cat.key}
                    style={[
                      styles.categoryOption,
                      { paddingVertical: 6, paddingHorizontal: 8 },
                      customCategory === cat.key && styles.categoryOptionActive
                    ]}
                    onPress={() => setCustomCategory(cat.key)}
                  >
                    <Text style={[styles.categoryOptionText, { fontSize: 11.5 }, customCategory === cat.key && styles.categoryOptionTextActive]}>
                      {cat.label}
                    </Text>
                    <Text style={[styles.categoryOptionDesc, { fontSize: 9.5 }]}>{cat.desc}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* REASON / RUN NOTE (WHY GIVING RUNS?) */}
              <View style={{ marginTop: 2, marginBottom: 8 }}>
                <Text style={styles.selectLabel}>REASON / RUN NOTE (WHY GIVING RUNS?):</Text>
                <TextInput
                  style={[styles.customNameInput, { height: 38, paddingVertical: 6 }, customRunsReason.trim() ? styles.customNameInputActive : null]}
                  placeholder="✍️ Type reason: e.g. Overthrow, Helmet penalty, Misfield, Short run..."
                  placeholderTextColor="#94a3b8"
                  value={customRunsReason}
                  onChangeText={(val) => setCustomRunsReason(val)}
                />
                {/* Quick suggestion chips */}
                <View style={[styles.quickReasonsRow, { marginTop: 4, gap: 4 }]}>
                  {['Overthrow', 'Helmet Hit (5 Penalty)', 'Misfield', 'Short Run', 'Boundary Overthrow', 'Obstruction'].map((tag) => (
                    <TouchableOpacity
                      key={tag}
                      style={[
                        styles.quickReasonChip,
                        { paddingHorizontal: 7, paddingVertical: 3 },
                        customRunsReason === tag && styles.quickReasonChipActive
                      ]}
                      onPress={() => setCustomRunsReason(customRunsReason === tag ? '' : tag)}
                    >
                      <Text
                        style={[
                          styles.quickReasonChipText,
                          { fontSize: 10 },
                          customRunsReason === tag && styles.quickReasonChipTextActive
                        ]}
                      >
                        {tag}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={[styles.previewBox, { padding: 8, marginTop: 4 }]}>
                <Text style={[styles.previewBoxLabel, { fontSize: 9.5 }]}>RECORDING PREVIEW:</Text>
                <Text style={[styles.previewBoxText, { fontSize: 12 }]}>
                  {customRunsInput || '0'} Runs • {customCategory.toUpperCase()} vs {bowler?.name || 'Bowler'}
                  {customRunsReason.trim() ? ` • [${customRunsReason.trim()}]` : ''}
                </Text>
              </View>
            </ScrollView>

            {/* Modal Actions - Fixed at Bottom */}
            <View style={[styles.modalActions, { marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f1f5f9' }]}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowCustomModal(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleCustomRunsSubmit}
              >
                <Text style={styles.modalConfirmText}>Record Delivery</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* CHANGE / SUBSTITUTE BATTER MODAL */}
      <Modal
        visible={showChangeBatterModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowChangeBatterModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 500, maxHeight: '90%' }]}>
            <View style={styles.wicketModalHeader}>
              <View style={styles.modalTopHeaderRow}>
                <View style={[styles.wicketBadgeTag, { backgroundColor: '#fef3c7', borderColor: '#fcd34d' }]}>
                  <Text style={[styles.wicketBadgeTagText, { color: '#b45309' }]}>
                    CHANGE {changeBatterTarget === 'striker' ? 'STRIKER' : 'NON-STRIKER'}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.redCloseBtn}
                  onPress={() => setShowChangeBatterModal(false)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.redCloseBtnText}>✕</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.wicketModalTitle}>
                {changeBatterReason === 'INJURY' ? '🩹 Batter Injury Substitution' : '🏏 Change Batter at Crease'}
              </Text>
              <Text style={styles.wicketModalSub}>
                {changeBatterReason === 'INJURY'
                  ? `Replace injured ${changeBatterTarget === 'striker' ? 'striker' : 'non-striker'} (marked Retired Hurt) — dismissed players excluded.`
                  : `Assign or replace the ${changeBatterTarget === 'striker' ? 'striker' : 'non-striker'} from ${matchInfo?.battingTeam || matchInfo?.teamA || 'the batting squad'}.`}
              </Text>
            </View>

            {/* Change Type Toggle: Regular vs Injury Sub */}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              <TouchableOpacity
                onPress={() => {
                  setChangeBatterReason('REGULAR');
                  setBatterSituation('');
                }}
                style={{
                  flex: 1,
                  paddingVertical: 7,
                  paddingHorizontal: 10,
                  borderRadius: 8,
                  borderWidth: 1.5,
                  borderColor: changeBatterReason === 'REGULAR' ? '#0f172a' : '#cbd5e1',
                  backgroundColor: changeBatterReason === 'REGULAR' ? '#f1f5f9' : '#ffffff',
                  alignItems: 'center'
                }}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: changeBatterReason === 'REGULAR' ? '#0f172a' : '#64748b' }}>
                  🏏 Regular Change
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setChangeBatterReason('INJURY');
                  if (!batterSituation) setBatterSituation('Batter Injured (Retired Hurt)');
                }}
                style={{
                  flex: 1,
                  paddingVertical: 7,
                  paddingHorizontal: 10,
                  borderRadius: 8,
                  borderWidth: 1.5,
                  borderColor: changeBatterReason === 'INJURY' ? '#dc2626' : '#cbd5e1',
                  backgroundColor: changeBatterReason === 'INJURY' ? '#fef2f2' : '#ffffff',
                  alignItems: 'center'
                }}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: changeBatterReason === 'INJURY' ? '#b91c1c' : '#64748b' }}>
                  🩹 Injury Sub (Retired Hurt)
                </Text>
              </TouchableOpacity>
            </View>

            {changeBatterReason === 'INJURY' && (
              <View style={{ marginBottom: 10 }}>
                <Text style={styles.selectLabel}>INJURY REASON:</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {['Batter Injured (Retired Hurt)', 'Muscle Cramp / Strain', 'Ball Hit / Impact Injury', 'Concussion Sub'].map((reasonOpt) => {
                    const active = batterSituation === reasonOpt;
                    return (
                      <TouchableOpacity
                        key={reasonOpt}
                        onPress={() => setBatterSituation(reasonOpt)}
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 5,
                          borderRadius: 6,
                          borderWidth: 1,
                          borderColor: active ? '#dc2626' : '#cbd5e1',
                          backgroundColor: active ? '#fef2f2' : '#f8fafc'
                        }}
                      >
                        <Text style={{ fontSize: 10.5, fontWeight: '700', color: active ? '#b91c1c' : '#475569' }}>
                          {reasonOpt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Target Batter Toggle */}
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
              <TouchableOpacity
                style={[styles.outBatterBtn, changeBatterTarget === 'striker' && styles.outBatterBtnActive]}
                onPress={() => setChangeBatterTarget('striker')}
              >
                <Text style={[styles.outBatterRole, changeBatterTarget === 'striker' && styles.outBatterRoleActive]}>
                  STRIKER
                </Text>
                <Text style={[styles.outBatterName, changeBatterTarget === 'striker' && styles.outBatterNameActive]} numberOfLines={1}>
                  * {striker?.name || 'Striker'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.outBatterBtn, changeBatterTarget === 'nonStriker' && styles.outBatterBtnActive]}
                onPress={() => setChangeBatterTarget('nonStriker')}
              >
                <Text style={[styles.outBatterRole, changeBatterTarget === 'nonStriker' && styles.outBatterRoleActive]}>
                  NON-STRIKER
                </Text>
                <Text style={[styles.outBatterName, changeBatterTarget === 'nonStriker' && styles.outBatterNameActive]} numberOfLines={1}>
                  {nonStriker?.name || 'Non-Striker'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Dropdown trigger */}
            <Text style={styles.selectLabel}>
              CHOOSE FROM {(matchInfo?.battingTeam || matchInfo?.teamA || 'BATTING TEAM').toUpperCase()} SQUAD:
            </Text>
            <TouchableOpacity
              style={[
                styles.fielderDropdownTrigger,
                isChangeBatterDropdownOpen && styles.fielderDropdownTriggerOpen,
                (selectedChangeBatterObj || customChangeBatterName.trim()) && styles.fielderDropdownTriggerCustom
              ]}
              onPress={() => setIsChangeBatterDropdownOpen(!isChangeBatterDropdownOpen)}
              activeOpacity={0.7}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <Text style={styles.fielderDropdownIcon}>🏏</Text>
                <Text
                  style={[
                    styles.fielderDropdownTriggerText,
                    (selectedChangeBatterObj || customChangeBatterName.trim()) && styles.fielderDropdownTriggerTextSelected
                  ]}
                  numberOfLines={1}
                >
                  {customChangeBatterName.trim()
                    ? `Substitute: ${customChangeBatterName.trim()}`
                    : selectedChangeBatterObj
                      ? `${selectedChangeBatterObj.name} (${selectedChangeBatterObj.role || 'BATTER'})`
                      : '-- Select Squad Player --'}
                </Text>
              </View>
              <Text style={styles.fielderDropdownArrow}>{isChangeBatterDropdownOpen ? '▲' : '▼'}</Text>
            </TouchableOpacity>

            {/* Dropdown menu */}
            {isChangeBatterDropdownOpen && (
              <View style={styles.fielderDropdownMenu}>
                <View style={styles.dropdownSearchWrapper}>
                  <Text style={styles.dropdownSearchIcon}>🔍</Text>
                  <TextInput
                    style={styles.dropdownSearchInput}
                    placeholder="Search player name..."
                    placeholderTextColor="#94a3b8"
                    value={changeBatterSearch}
                    onChangeText={(txt) => setChangeBatterSearch(txt)}
                    autoCapitalize="none"
                  />
                  {changeBatterSearch.length > 0 && (
                    <TouchableOpacity onPress={() => setChangeBatterSearch('')} style={styles.searchClearBtn}>
                      <Text style={styles.searchClearBtnText}>✕</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <ScrollView
                  nestedScrollEnabled={true}
                  style={styles.fielderDropdownScroll}
                  showsVerticalScrollIndicator={true}
                  keyboardShouldPersistTaps="handled"
                >
                  {changeBatterAvailableSquad.length === 0 ? (
                    <View style={styles.dropdownEmptyBox}>
                      <Text style={styles.dropdownEmptyText}>No remaining squad players found</Text>
                    </View>
                  ) : (
                    changeBatterAvailableSquad.map((player) => {
                      const isSelected = selectedChangeBatterId === player.id && !customChangeBatterName.trim();
                      return (
                        <TouchableOpacity
                          key={player.id}
                          style={[styles.fielderDropdownItem, isSelected && styles.fielderDropdownItemSelected]}
                          onPress={() => {
                            setSelectedChangeBatterId(player.id);
                            setCustomChangeBatterName('');
                            setIsChangeBatterDropdownOpen(false);
                            setChangeBatterSearch('');
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                            <View style={[styles.radioDot, isSelected && styles.radioDotSelected]} />
                            <Text
                              style={[styles.fielderDropdownItemName, isSelected && styles.fielderDropdownItemNameSelected]}
                              numberOfLines={1}
                            >
                              {player.name}
                            </Text>
                          </View>
                          <Text style={styles.fielderDropdownItemRole}>{player.role || 'BATTER'}</Text>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            )}

            {/* Manual entry */}
            <View style={{ marginTop: 10, marginBottom: 12 }}>
              <Text style={styles.fieldSubLabel}>OR ENTER MANUAL / SUBSTITUTE BATTER NAME:</Text>
              <TextInput
                style={[styles.customNameInput, customChangeBatterName.trim() ? styles.customNameInputActive : null]}
                placeholder="✍️ Enter batsman name manually..."
                placeholderTextColor="#94a3b8"
                value={customChangeBatterName}
                onChangeText={(txt) => {
                  setCustomChangeBatterName(txt);
                  if (txt.trim()) {
                    setSelectedChangeBatterId('');
                    setIsChangeBatterDropdownOpen(false);
                  }
                }}
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowChangeBatterModal(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalConfirmBtn,
                  (!selectedChangeBatterId && !customChangeBatterName.trim()) && styles.btnDisabled
                ]}
                disabled={!selectedChangeBatterId && !customChangeBatterName.trim()}
                onPress={handleSubmitChangeBatter}
              >
                <Text style={styles.modalConfirmText}>Set as Active Batter</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* CHANGE / SUBSTITUTE BOWLER MODAL */}
      <Modal
        visible={showChangeBowlerModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowChangeBowlerModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 500, maxHeight: '90%' }]}>
            <View style={styles.wicketModalHeader}>
              <View style={styles.modalTopHeaderRow}>
                <View style={[styles.wicketBadgeTag, { backgroundColor: '#fef3c7', borderColor: '#fcd34d' }]}>
                  <Text style={[styles.wicketBadgeTagText, { color: '#b45309' }]}>
                    CHANGE CURRENT BOWLER
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.redCloseBtn}
                  onPress={() => setShowChangeBowlerModal(false)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.redCloseBtnText}>✕</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.wicketModalTitle}>🎳 Change Active Bowler</Text>
              <Text style={styles.wicketModalSub}>
                Assign or substitute the bowler bowling from {matchInfo?.teamB || 'the bowling squad'}.
              </Text>
            </View>

            {/* Current Bowler Card */}
            {bowler && (
              <View style={styles.prevBowlerBanner}>
                <Text style={styles.prevBowlerBannerLabel}>ACTIVE BOWLER AT CREASE</Text>
                <Text style={styles.prevBowlerBannerName}>{bowler.name}</Text>
                <Text style={styles.prevBowlerBannerNote}>
                  {bowler.overs} ov | {bowler.runs} runs | {bowler.wickets} wkts | ER: {bowler.economy}
                </Text>
              </View>
            )}

            {/* Mid-Over Clean Badge - Clean English notification */}
            {balls % 6 > 0 && (
              <View style={styles.midOverCleanBadge}>
                <Text style={styles.midOverCleanBadgeIcon}>⚡</Text>
                <Text style={styles.midOverCleanBadgeText}>
                  Balls Remaining: <Text style={{ fontWeight: '800', color: '#b45309' }}>{6 - (balls % 6)} Balls Remaining</Text> ({balls % 6} ball(s) bowled in this over)
                </Text>
              </View>
            )}

            {/* Substitution Situation / Reason Selector (Dropdown + Custom Typing) */}
            <View style={{ marginBottom: 12 }}>
              <Text style={styles.selectLabel}>BOWLER SITUATION / REASON:</Text>
              <TouchableOpacity
                style={[
                  styles.situationDropdownTrigger,
                  isSituationDropdownOpen && styles.situationDropdownTriggerOpen
                ]}
                onPress={() => {
                  setIsSituationDropdownOpen(!isSituationDropdownOpen);
                  setIsChangeBowlerDropdownOpen(false);
                }}
                activeOpacity={0.7}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
                  <Text style={{ fontSize: 13, marginRight: 6 }}>📋</Text>
                  <Text style={styles.situationDropdownTriggerText} numberOfLines={1}>
                    {bowlerSituation || 'Select Situation / Reason...'}
                  </Text>
                </View>
                <Text style={styles.fielderDropdownArrow}>{isSituationDropdownOpen ? '▲' : '▼'}</Text>
              </TouchableOpacity>

              {isSituationDropdownOpen && (
                <View style={styles.situationDropdownMenu}>
                  {BOWLER_SITUATIONS.map(sit => {
                    const isSelected = bowlerSituation === sit.text && sit.text !== '';
                    return (
                      <TouchableOpacity
                        key={sit.id}
                        style={[
                          styles.situationDropdownItem,
                          isSelected && styles.situationDropdownItemSelected
                        ]}
                        onPress={() => {
                          if (sit.text) {
                            setBowlerSituation(sit.text);
                          } else {
                            setBowlerSituation('');
                          }
                          setIsSituationDropdownOpen(false);

                          if (sit.id === 'SUSPENDED') {
                            setChangeBowlerReason('NO_BALL_SUSPENSION');
                            setIsSuspendingCurrentBowler(true);
                          } else if (sit.id === 'INJURY' || sit.id === 'CRAMPS' || sit.id === 'MEDICAL') {
                            setChangeBowlerReason('INJURY');
                            setIsSuspendingCurrentBowler(false);
                          } else {
                            setChangeBowlerReason('TACTICAL');
                            setIsSuspendingCurrentBowler(false);
                          }
                        }}
                        activeOpacity={0.7}
                      >
                        <Text style={[
                          styles.situationDropdownItemText,
                          isSelected && styles.situationDropdownItemTextSelected
                        ]}>
                          {sit.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {/* Editable / Custom Situation Input */}
              <View style={{ marginTop: 6 }}>
                <TextInput
                  style={styles.situationCustomInput}
                  placeholder="Or type custom reason here..."
                  placeholderTextColor="#94a3b8"
                  value={bowlerSituation}
                  onChangeText={(txt) => {
                    setBowlerSituation(txt);
                    const lower = txt.toLowerCase();
                    if (lower.includes('no-ball') || lower.includes('beamer') || lower.includes('suspend')) {
                      setChangeBowlerReason('NO_BALL_SUSPENSION');
                      setIsSuspendingCurrentBowler(true);
                    } else if (lower.includes('injur') || lower.includes('cramp') || lower.includes('blood') || lower.includes('medic')) {
                      setChangeBowlerReason('INJURY');
                      setIsSuspendingCurrentBowler(false);
                    } else {
                      setChangeBowlerReason('TACTICAL');
                      setIsSuspendingCurrentBowler(false);
                    }
                  }}
                />
              </View>
            </View>

            {/* Dropdown trigger */}
            <Text style={styles.selectLabel}>CHOOSE FROM BOWLING SQUAD:</Text>
            <TouchableOpacity
              style={[
                styles.fielderDropdownTrigger,
                isChangeBowlerDropdownOpen && styles.fielderDropdownTriggerOpen,
                (selectedChangeBowlerObj || customChangeBowlerName.trim()) && styles.fielderDropdownTriggerCustom
              ]}
              onPress={() => {
                setIsChangeBowlerDropdownOpen(!isChangeBowlerDropdownOpen);
                setIsSituationDropdownOpen(false);
              }}
              activeOpacity={0.7}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <Text style={styles.fielderDropdownIcon}>🎳</Text>
                <Text
                  style={[
                    styles.fielderDropdownTriggerText,
                    (selectedChangeBowlerObj || customChangeBowlerName.trim()) && styles.fielderDropdownTriggerTextSelected
                  ]}
                  numberOfLines={1}
                >
                  {customChangeBowlerName.trim()
                    ? `Substitute: ${customChangeBowlerName.trim()}`
                    : selectedChangeBowlerObj
                      ? `${selectedChangeBowlerObj.name} (${selectedChangeBowlerObj.role || 'BOWLER'})`
                      : '-- Select Bowler from Squad --'}
                </Text>
              </View>
              <Text style={styles.fielderDropdownArrow}>{isChangeBowlerDropdownOpen ? '▲' : '▼'}</Text>
            </TouchableOpacity>

            {/* Dropdown menu */}
            {isChangeBowlerDropdownOpen && (
              <View style={styles.fielderDropdownMenu}>
                <View style={styles.dropdownSearchWrapper}>
                  <Text style={styles.dropdownSearchIcon}>🔍</Text>
                  <TextInput
                    style={styles.dropdownSearchInput}
                    placeholder="Search bowler name..."
                    placeholderTextColor="#94a3b8"
                    value={changeBowlerSearch}
                    onChangeText={(txt) => setChangeBowlerSearch(txt)}
                    autoCapitalize="none"
                  />
                  {changeBowlerSearch.length > 0 && (
                    <TouchableOpacity onPress={() => setChangeBowlerSearch('')} style={styles.searchClearBtn}>
                      <Text style={styles.searchClearBtnText}>✕</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <ScrollView
                  nestedScrollEnabled={true}
                  style={styles.fielderDropdownScroll}
                  showsVerticalScrollIndicator={true}
                  keyboardShouldPersistTaps="handled"
                >
                  {filteredChangeBowlerSquad.length === 0 ? (
                    <View style={styles.dropdownEmptyBox}>
                      <Text style={styles.dropdownEmptyText}>No bowling squad players found</Text>
                    </View>
                  ) : (
                    filteredChangeBowlerSquad.map((player: any) => {
                      const allowChain = Boolean(tournamentRules?.allow_chain_over);
                      const isPrevOverBowler = !allowChain && Boolean(previousBowlerId) && (player.id === previousBowlerId || Boolean(player.isPreviousBowler));
                      const isChainPrevAllowed = allowChain && Boolean(previousBowlerId) && player.id === previousBowlerId;
                      const isSelected = selectedChangeBowlerId === player.id && !customChangeBowlerName.trim();
                      const isCurrent = player.id === bowler?.id;
                      return (
                        <TouchableOpacity
                          key={player.id}
                          disabled={isPrevOverBowler}
                          style={[
                            styles.fielderDropdownItem,
                            isSelected && styles.fielderDropdownItemSelected,
                            isCurrent && { backgroundColor: '#f1f5f9' },
                            isPrevOverBowler && { opacity: 0.5, backgroundColor: '#fef2f2' }
                          ]}
                          onPress={() => {
                            if (isPrevOverBowler) return;
                            setSelectedChangeBowlerId(player.id);
                            setCustomChangeBowlerName('');
                            setIsChangeBowlerDropdownOpen(false);
                            setChangeBowlerSearch('');
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                            <View
                              style={[
                                styles.radioDot,
                                isSelected && styles.radioDotSelected,
                                isPrevOverBowler && styles.radioDotDisabled
                              ]}
                            />
                            <Text
                              style={[
                                styles.fielderDropdownItemName,
                                isSelected && styles.fielderDropdownItemNameSelected,
                                isPrevOverBowler && { color: '#94a3b8' }
                              ]}
                              numberOfLines={1}
                            >
                              {player.name} {isCurrent ? '(Current)' : ''}
                            </Text>
                          </View>
                          {isPrevOverBowler ? (
                            <View style={styles.ineligibleBadge}>
                              <Text style={styles.ineligibleBadgeText}>Bowled Prev Over</Text>
                            </View>
                          ) : isChainPrevAllowed ? (
                            <View style={[styles.ineligibleBadge, { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' }]}>
                              <Text style={[styles.ineligibleBadgeText, { color: '#166534' }]}>Chain Over OK</Text>
                            </View>
                          ) : (
                            <Text style={styles.fielderDropdownItemRole}>
                              {player.overs > 0 ? `${player.overs} ov • ${player.wickets}w` : player.role || 'BOWLER'}
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            )}

            {/* Manual entry */}
            <View style={{ marginTop: 10, marginBottom: 12 }}>
              <Text style={styles.fieldSubLabel}>OR ENTER MANUAL / SUBSTITUTE BOWLER NAME:</Text>
              <TextInput
                style={[styles.customNameInput, customChangeBowlerName.trim() ? styles.customNameInputActive : null]}
                placeholder="✍️ Enter bowler name manually..."
                placeholderTextColor="#94a3b8"
                value={customChangeBowlerName}
                onChangeText={(txt) => {
                  setCustomChangeBowlerName(txt);
                  if (txt.trim()) {
                    setSelectedChangeBowlerId('');
                    setIsChangeBowlerDropdownOpen(false);
                  }
                }}
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowChangeBowlerModal(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalConfirmBtn,
                  { backgroundColor: '#005960' },
                  (!selectedChangeBowlerId && !customChangeBowlerName.trim()) && styles.btnDisabled
                ]}
                disabled={(!selectedChangeBowlerId && !customChangeBowlerName.trim()) || isUpdatingBowler}
                onPress={handleSubmitChangeBowler}
              >
                {isUpdatingBowler ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.modalConfirmText}>Set as Active Bowler</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showWicketModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowWicketModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 540, maxHeight: '92%' }]}>
            <ScrollView showsVerticalScrollIndicator={true} keyboardShouldPersistTaps="handled">
              {wicketStep === 1 ? (
                /* STEP 1: DISMISSAL METHOD & WHO GOT OUT */
                <View>
                  <View style={styles.wicketModalHeader}>
                    <View style={styles.modalTopHeaderRow}>
                      <View style={styles.wicketBadgeTag}>
                        <Text style={styles.wicketBadgeTagText}>WICKET FALLEN • STEP 1 OF 2</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.redCloseBtn}
                        onPress={() => setShowWicketModal(false)}
                        activeOpacity={0.7}
                        accessibilityLabel="Close Wicket Modal"
                      >
                        <Text style={styles.redCloseBtnText}>✕</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.wicketModalTitle}>🏏 How did the Wicket Fall?</Text>
                    <Text style={styles.wicketModalSub}>
                      Select who got out and tap the dismissal method to proceed to details.
                    </Text>
                  </View>

                  {/* 1. OUT BATSMAN SELECTION (Striker vs Non-Striker) */}
                  <Text style={styles.selectLabel}>1. WHO GOT OUT?</Text>
                  <View style={styles.outBatterToggleRow}>
                    <TouchableOpacity
                      style={[styles.outBatterBtn, dismissedTarget === 'striker' && styles.outBatterBtnActive]}
                      onPress={() => setDismissedTarget('striker')}
                    >
                      <Text style={[styles.outBatterRole, dismissedTarget === 'striker' && styles.outBatterRoleActive]}>
                        STRIKER
                      </Text>
                      <Text style={[styles.outBatterName, dismissedTarget === 'striker' && styles.outBatterNameActive]} numberOfLines={1}>
                        * {striker ? striker.name : 'Striker'}
                      </Text>
                      <Text style={styles.outBatterStats}>
                        {striker ? `${striker.runs} (${striker.balls})` : '0 (0)'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.outBatterBtn, dismissedTarget === 'nonStriker' && styles.outBatterBtnActive]}
                      onPress={() => setDismissedTarget('nonStriker')}
                    >
                      <Text style={[styles.outBatterRole, dismissedTarget === 'nonStriker' && styles.outBatterRoleActive]}>
                        NON-STRIKER
                      </Text>
                      <Text style={[styles.outBatterName, dismissedTarget === 'nonStriker' && styles.outBatterNameActive]} numberOfLines={1}>
                        {nonStriker ? nonStriker.name : 'Non-Striker'}
                      </Text>
                      <Text style={styles.outBatterStats}>
                        {nonStriker ? `${nonStriker.runs} (${nonStriker.balls})` : '0 (0)'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* 2. DISMISSAL TYPE (HOW OUT) */}
                  <Text style={styles.selectLabel}>2. HOW OUT? (TAP TO SELECT METHOD):</Text>
                  {isFreeHitActive && (
                    <View style={styles.freeHitModalNotice}>
                      <Text style={styles.freeHitModalNoticeText}>
                        ⚡ FREE HIT IN PROGRESS: Batter is immune to Bowled, Caught, LBW & Stumped. Only RUN OUT can dismiss the batter!
                      </Text>
                    </View>
                  )}
                  <View style={styles.dismissalGrid}>
                    {[
                      { key: 'BOWLED', label: 'Bowled', desc: 'b Bowler' },
                      { key: 'CAUGHT', label: 'Caught', desc: 'c Fielder b Bowler' },
                      { key: 'CAUGHT_BEHIND', label: 'Caught Behind', desc: 'c †Keeper b Bowler' },
                      { key: 'CAUGHT_AND_BOWLED', label: 'Caught & Bowled', desc: 'c & b Bowler' },
                      { key: 'LBW', label: 'LBW', desc: 'lbw b Bowler' },
                      { key: 'RUN_OUT', label: 'Run Out', desc: 'run out (Fielder)' },
                      { key: 'STUMPED', label: 'Stumped', desc: 'st †Keeper b Bowler' },
                      { key: 'HIT_WICKET', label: 'Hit Wicket', desc: 'hit wicket b Bowler' },
                      { key: 'RETIRED_HURT', label: 'Retired Hurt', desc: 'temporarily injured (not out)' },
                      { key: 'RETIRED_OUT', label: 'Retired Out', desc: 'batter retired out' },
                      { key: 'OBSTRUCTING_FIELD', label: 'Obstructing Field', desc: 'wilful interference (Law 37)' },
                      { key: 'HIT_BALL_TWICE', label: 'Hit Ball Twice', desc: 'hit ball twice (Law 34)' },
                      { key: 'TIMED_OUT', label: 'Timed Out', desc: 'exceeded time limit (Law 40)' }
                    ].map((item) => {
                      const isImmuneOnFreeHit = isFreeHitActive && !['RUN_OUT', 'RETIRED_OUT', 'RETIRED_HURT', 'OBSTRUCTING_FIELD', 'HIT_BALL_TWICE'].includes(item.key);
                      return (
                        <TouchableOpacity
                          key={item.key}
                          disabled={isImmuneOnFreeHit}
                          style={[
                            styles.dismissalChip,
                            wicketType === item.key && styles.dismissalChipActive,
                            isImmuneOnFreeHit && { opacity: 0.35, backgroundColor: '#f1f5f9' },
                            item.key === 'RETIRED_HURT' && { borderColor: '#3b82f6' }
                          ]}
                          onPress={() => {
                            if (isImmuneOnFreeHit) {
                              const msg = 'Batter is immune on Free Hit (MCC Law 21.19). Only Run Out / Obstruction is allowed.';
                              Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Free Hit Immunity', msg);
                              return;
                            }
                            setWicketType(item.key);
                            setWicketStep(2);
                          }}
                        >
                          <Text style={[styles.dismissalChipText, wicketType === item.key && styles.dismissalChipTextActive, item.key === 'RETIRED_HURT' && { color: '#1d4ed8' }]}>
                            {item.label}
                          </Text>
                          <Text style={[styles.dismissalChipSub, wicketType === item.key && styles.dismissalChipSubActive]}>
                            {isImmuneOnFreeHit ? '❌ Immune on Free Hit' : item.desc}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View style={[styles.modalActions, { marginTop: 14 }]}>
                    <TouchableOpacity
                      style={styles.modalCancelBtn}
                      onPress={() => setShowWicketModal(false)}
                    >
                      <Text style={styles.modalCancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalConfirmBtn, { backgroundColor: '#dc2626' }]}
                      onPress={() => setWicketStep(2)}
                    >
                      <Text style={styles.modalConfirmText}>Next: Details ➔</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                /* STEP 2: FIELDER (IF OUT-BY) & INCOMING BATTER (MANDATORY) */
                <View>
                  <View style={styles.wicketModalHeader}>
                    <View style={styles.modalTopHeaderRow}>
                      <View style={styles.wicketBadgeTag}>
                        <Text style={styles.wicketBadgeTagText}>WICKET FALLEN • STEP 2 OF 2</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.redCloseBtn}
                        onPress={() => setShowWicketModal(false)}
                        activeOpacity={0.7}
                        accessibilityLabel="Close Wicket Modal"
                      >
                        <Text style={styles.redCloseBtnText}>✕</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.wicketModalTitle}>🏏 Fielder & Incoming Batter</Text>
                    <Text style={styles.wicketModalSub}>
                      {['CAUGHT', 'CAUGHT_BEHIND', 'RUN_OUT', 'STUMPED'].includes(wicketType)
                        ? 'Select the fielder involved and assign the next batter.'
                        : 'Assign the incoming batter to resume play.'}
                    </Text>
                  </View>

                  {/* DISMISSAL SUMMARY WITH CHANGE BUTTON */}
                  <View style={styles.dismissalSummaryCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.dismissalSummaryLabel}>DISMISSED BATTER & METHOD</Text>
                      <Text style={styles.dismissalSummaryText}>
                        {(dismissedTarget === 'striker' ? striker?.name : nonStriker?.name) || 'Batter'}{' '}
                        <Text style={{ color: '#dc2626' }}>({wicketType.replace(/_/g, ' ')})</Text>
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.changeDismissalBtn}
                      onPress={() => setWicketStep(1)}
                    >
                      <Text style={styles.changeDismissalBtnText}>← Change</Text>
                    </TouchableOpacity>
                  </View>

                  {/* WICKETKEEPER DISMISSAL VISUAL CARD (Caught Behind / Stumped) */}
                  {(wicketType === 'STUMPED' || wicketType === 'CAUGHT_BEHIND') && (
                    <View style={styles.keeperDismissalCard}>
                      <View style={styles.keeperImageContainer}>
                        <Image
                          source={keeperDismissalImage}
                          style={styles.keeperArtwork}
                          resizeMode="contain"
                        />
                      </View>
                      <View style={styles.keeperTextCol}>
                        <View style={styles.keeperTagBadge}>
                          <Text style={styles.keeperTagBadgeText}>🧤 WICKETKEEPER DISMISSAL</Text>
                        </View>
                        <Text style={styles.keeperDismissalTitle}>
                          {wicketType === 'STUMPED' ? 'Stumped (st Keeper b Bowler)' : 'Caught Behind (c Keeper b Bowler)'}
                        </Text>
                        <Text style={styles.keeperDismissalExplanation}>
                          {wicketType === 'STUMPED'
                            ? 'Batter stepped out of crease and wicketkeeper broke the stumps.'
                            : 'Batter edged delivery and wicketkeeper caught cleanly behind.'}
                        </Text>
                      </View>
                    </View>
                  )}

                  {/* RUN OUT DISMISSAL VISUAL CARD */}
                  {wicketType === 'RUN_OUT' && (
                    <View style={styles.runOutDismissalCard}>
                      <View style={styles.runOutImageContainer}>
                        <Image
                          source={runOutMilestoneImage}
                          style={styles.runOutArtwork}
                          resizeMode="contain"
                        />
                      </View>
                      <View style={styles.runOutTextCol}>
                        <View style={[styles.keeperTagBadge, { backgroundColor: '#fee2e2', borderColor: '#ef4444' }]}>
                          <Text style={[styles.keeperTagBadgeText, { color: '#dc2626' }]}>🎯 DIRECT HIT RUN OUT</Text>
                        </View>
                        <Text style={styles.runOutDismissalTitle}>Run Out (Fielder Direct Hit / Throw)</Text>
                        <Text style={styles.runOutDismissalExplanation}>
                          Fielder hit the stumps before the batter could ground their bat behind the crease line.
                        </Text>
                      </View>
                    </View>
                  )}

                  {/* 3. FIELDER SELECTION - ONLY SHOWN FOR CAUGHT, CAUGHT_BEHIND, RUN_OUT, STUMPED */}
                  {['CAUGHT', 'CAUGHT_BEHIND', 'RUN_OUT', 'STUMPED'].includes(wicketType) && (
                    <View style={{ marginTop: 4, marginBottom: 14 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <Text style={styles.selectLabel}>
                          SELECT FIELDER (OUT BY) FROM {(matchInfo?.teamB || 'BOWLING TEAM').toUpperCase()}:
                        </Text>
                        <View style={styles.requiredBadge}>
                          <Text style={styles.requiredBadgeText}>REQUIRED</Text>
                        </View>
                      </View>

                      {/* FIELDER DROPDOWN TRIGGER */}
                      <TouchableOpacity
                        style={[
                          styles.fielderDropdownTrigger,
                          isFielderDropdownOpen && styles.fielderDropdownTriggerOpen,
                          (selectedFielderObj || customFielderName.trim()) && styles.fielderDropdownTriggerCustom
                        ]}
                        onPress={() => setIsFielderDropdownOpen(!isFielderDropdownOpen)}
                        activeOpacity={0.7}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                          <Text style={styles.fielderDropdownIcon}>🧤</Text>
                          <Text
                            style={[
                              styles.fielderDropdownTriggerText,
                              (selectedFielderObj || customFielderName.trim()) && styles.fielderDropdownTriggerTextSelected
                            ]}
                            numberOfLines={1}
                          >
                            {customFielderName.trim()
                              ? `Substitute: ${customFielderName.trim()}`
                              : selectedFielderObj
                                ? `${selectedFielderObj.name} (${selectedFielderObj.role || 'FIELD'})`
                                : '-- Choose Fielder from Dropdown --'}
                          </Text>
                        </View>
                        <Text style={styles.fielderDropdownArrow}>{isFielderDropdownOpen ? '▲' : '▼'}</Text>
                      </TouchableOpacity>

                      {/* EXPANDABLE DROPDOWN MENU */}
                      {isFielderDropdownOpen && (
                        <View style={styles.fielderDropdownMenu}>
                          <View style={styles.dropdownSearchWrapper}>
                            <Text style={styles.dropdownSearchIcon}>🔍</Text>
                            <TextInput
                              style={styles.dropdownSearchInput}
                              placeholder="Search fielder by name..."
                              placeholderTextColor="#94a3b8"
                              value={fielderSearchQuery}
                              onChangeText={(txt) => setFielderSearchQuery(txt)}
                              autoCapitalize="none"
                            />
                            {fielderSearchQuery.length > 0 && (
                              <TouchableOpacity
                                onPress={() => setFielderSearchQuery('')}
                                style={styles.searchClearBtn}
                              >
                                <Text style={styles.searchClearBtnText}>✕</Text>
                              </TouchableOpacity>
                            )}
                          </View>

                          <ScrollView
                            nestedScrollEnabled={true}
                            style={styles.fielderDropdownScroll}
                            showsVerticalScrollIndicator={true}
                            keyboardShouldPersistTaps="handled"
                          >
                            {filteredFielders.length === 0 ? (
                              <View style={styles.dropdownEmptyBox}>
                                <Text style={styles.dropdownEmptyText}>
                                  No fielders found matching "{fielderSearchQuery}"
                                </Text>
                              </View>
                            ) : (
                              filteredFielders.map((f) => {
                                const isFielderSelected = selectedFielderId === f.id && !customFielderName.trim();
                                return (
                                  <TouchableOpacity
                                    key={f.id}
                                    style={[styles.fielderDropdownItem, isFielderSelected && styles.fielderDropdownItemSelected]}
                                    onPress={() => {
                                      setSelectedFielderId(f.id);
                                      setCustomFielderName('');
                                      setIsFielderDropdownOpen(false);
                                      setFielderSearchQuery('');
                                    }}
                                  >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                                      <View style={[styles.radioDot, isFielderSelected && styles.radioDotSelected]} />
                                      <Text
                                        style={[styles.fielderDropdownItemName, isFielderSelected && styles.fielderDropdownItemNameSelected]}
                                        numberOfLines={1}
                                      >
                                        {f.name}
                                      </Text>
                                    </View>
                                    <Text style={styles.fielderDropdownItemRole}>{f.role || 'FIELD'}</Text>
                                  </TouchableOpacity>
                                );
                              })
                            )}
                          </ScrollView>
                        </View>
                      )}

                      {/* MANUAL SUBSTITUTE FIELDER INPUT */}
                      <View style={{ marginTop: 8 }}>
                        <TextInput
                          style={[
                            styles.customNameInput,
                            customFielderName.trim() ? styles.customNameInputActive : null
                          ]}
                          placeholder="✍️ Or enter substitute fielder name manually..."
                          placeholderTextColor="#94a3b8"
                          value={customFielderName}
                          onChangeText={(txt) => {
                            setCustomFielderName(txt);
                            if (txt.trim()) {
                              setSelectedFielderId('');
                            }
                          }}
                        />
                        {customFielderName.trim() ? (
                          <Text style={styles.manualConfirmedHint}>
                            ✓ Using substitute fielder: <Text style={{ fontWeight: 'bold' }}>{customFielderName.trim()}</Text>
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  )}

                  {/* 4. RUNS ON WICKET BALL (For Run Out) */}
                  {wicketType === 'RUN_OUT' && (
                    <View style={{ marginTop: 4, marginBottom: 12 }}>
                      <Text style={styles.selectLabel}>RUNS COMPLETED BEFORE RUN OUT:</Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        {[0, 1, 2, 3].map((r) => (
                          <TouchableOpacity
                            key={r}
                            style={[styles.customRunChip, runsOnWicket === r && styles.customRunChipActive]}
                            onPress={() => setRunsOnWicket(r)}
                          >
                            <Text style={[styles.customRunChipText, runsOnWicket === r && styles.customRunChipTextActive]}>
                              {r} Run{r !== 1 ? 's' : ''}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}

                  {/* 5. INCOMING BATTER SELECTION (MUST SELECT) */}
                  <View style={{ marginTop: 4, marginBottom: 12 }}>
                    {wickets + 1 >= 10 ? (
                      <View style={styles.allOutBanner}>
                        <Text style={styles.allOutBannerText}>
                          ⚠️ 10th Wicket: All Out! Innings will be completed automatically.
                        </Text>
                      </View>
                    ) : (
                      <>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <Text style={styles.selectLabel}>
                            SELECT INCOMING BATTER FROM {(matchInfo?.teamA || 'BATTING TEAM').toUpperCase()}:
                          </Text>
                          <View style={[styles.requiredBadge, { backgroundColor: !selectedNextBatterId ? '#fee2e2' : '#dcfce7', borderColor: !selectedNextBatterId ? '#fca5a5' : '#86efac' }]}>
                            <Text style={[styles.requiredBadgeText, { color: !selectedNextBatterId ? '#dc2626' : '#16a34a' }]}>
                              {!selectedNextBatterId ? '* MUST SELECT' : '✓ SELECTED'}
                            </Text>
                          </View>
                        </View>

                        {/* INCOMING BATTER DROPDOWN TRIGGER */}
                        <TouchableOpacity
                          style={[
                            styles.fielderDropdownTrigger,
                            isBatterDropdownOpen && styles.fielderDropdownTriggerOpen,
                            selectedBatterObj ? styles.fielderDropdownTriggerCustom : styles.fielderDropdownTriggerRequired
                          ]}
                          onPress={() => setIsBatterDropdownOpen(!isBatterDropdownOpen)}
                          activeOpacity={0.7}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                            <Text style={styles.fielderDropdownIcon}>{selectedBatterObj?.is_substitute ? '🔄' : '🏏'}</Text>
                            <Text
                              style={[
                                styles.fielderDropdownTriggerText,
                                selectedBatterObj
                                  ? styles.fielderDropdownTriggerTextSelected
                                  : styles.fielderDropdownTriggerTextPlaceholder
                              ]}
                              numberOfLines={1}
                            >
                              {selectedBatterObj
                                ? selectedBatterObj.is_substitute
                                  ? `${selectedBatterObj.name} (Substitute)`
                                  : `${selectedBatterObj.name} (${selectedBatterObj.role || 'BATTER'})`
                                : '-- Choose Incoming Batter from Dropdown (Must Select) * --'}
                            </Text>
                          </View>
                          <Text style={styles.fielderDropdownArrow}>{isBatterDropdownOpen ? '▲' : '▼'}</Text>
                        </TouchableOpacity>

                        {/* EXPANDABLE DROPDOWN MENU */}
                        {isBatterDropdownOpen && (
                          <View style={styles.fielderDropdownMenu}>
                            <View style={styles.dropdownSearchWrapper}>
                              <Text style={styles.dropdownSearchIcon}>🔍</Text>
                              <TextInput
                                style={styles.dropdownSearchInput}
                                placeholder="Search player name or role..."
                                placeholderTextColor="#94a3b8"
                                value={batterSearchQuery}
                                onChangeText={(txt) => setBatterSearchQuery(txt)}
                                autoCapitalize="none"
                              />
                              {batterSearchQuery.length > 0 && (
                                <TouchableOpacity
                                  onPress={() => setBatterSearchQuery('')}
                                  style={styles.searchClearBtn}
                                >
                                  <Text style={styles.searchClearBtnText}>✕</Text>
                                </TouchableOpacity>
                              )}
                            </View>

                            <ScrollView
                              nestedScrollEnabled={true}
                              style={styles.fielderDropdownScroll}
                              showsVerticalScrollIndicator={true}
                              keyboardShouldPersistTaps="handled"
                            >
                              {availableSquad.length === 0 && availableSubstitutes.length === 0 ? (
                                <View style={styles.dropdownEmptyBox}>
                                  <Text style={styles.dropdownEmptyText}>
                                    {batterSearchQuery.trim()
                                      ? `No squad or substitute players found matching "${batterSearchQuery}"`
                                      : 'No remaining squad or substitute players available.'}
                                  </Text>
                                </View>
                              ) : (
                                <>
                                  {availableSquad.length > 0 && (
                                    <>
                                      <View style={styles.dropdownSectionHeader}>
                                        <Text style={styles.dropdownSectionHeaderText}>
                                          🏏 PLAYING XI ({availableSquad.length})
                                        </Text>
                                      </View>
                                      {availableSquad.map((player) => {
                                        const isSelected = selectedNextBatterId === player.id;
                                        return (
                                          <TouchableOpacity
                                            key={player.id}
                                            style={[styles.fielderDropdownItem, isSelected && styles.fielderDropdownItemSelected]}
                                            onPress={() => {
                                              setSelectedNextBatterId(player.id);
                                              setCustomBatterName('');
                                              setIsBatterDropdownOpen(false);
                                              setBatterSearchQuery('');
                                            }}
                                          >
                                            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                                              <View style={[styles.radioDot, isSelected && styles.radioDotSelected]} />
                                              <Text
                                                style={[styles.fielderDropdownItemName, isSelected && styles.fielderDropdownItemNameSelected]}
                                                numberOfLines={1}
                                              >
                                                {player.name}
                                              </Text>
                                            </View>
                                            <Text style={styles.fielderDropdownItemRole}>{player.role || 'BATTER'}</Text>
                                          </TouchableOpacity>
                                        );
                                      })}
                                    </>
                                  )}

                                  {availableSubstitutes.length > 0 && (
                                    <>
                                      <View style={[styles.dropdownSectionHeader, styles.dropdownSectionHeaderSub]}>
                                        <Text style={[styles.dropdownSectionHeaderText, styles.dropdownSectionHeaderSubText]}>
                                          🔄 SUBSTITUTES ({availableSubstitutes.length})
                                        </Text>
                                      </View>
                                      {availableSubstitutes.map((player) => {
                                        const isSelected = selectedNextBatterId === player.id;
                                        return (
                                          <TouchableOpacity
                                            key={`sub-${player.id}`}
                                            style={[
                                              styles.fielderDropdownItem,
                                              styles.fielderDropdownItemSub,
                                              isSelected && styles.fielderDropdownItemSelected
                                            ]}
                                            onPress={() => {
                                              setSelectedNextBatterId(player.id);
                                              setCustomBatterName('');
                                              setIsBatterDropdownOpen(false);
                                              setBatterSearchQuery('');
                                            }}
                                          >
                                            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                                              <View style={[styles.radioDot, isSelected && styles.radioDotSelected]} />
                                              <Text
                                                style={[styles.fielderDropdownItemName, isSelected && styles.fielderDropdownItemNameSelected]}
                                                numberOfLines={1}
                                              >
                                                {player.name}
                                              </Text>
                                            </View>
                                            <View style={styles.subRoleBadge}>
                                              <Text style={styles.subRoleBadgeText}>
                                                SUB{player.role && player.role.toUpperCase() !== 'SUBSTITUTE' ? ` • ${player.role}` : ''}
                                              </Text>
                                            </View>
                                          </TouchableOpacity>
                                        );
                                      })}
                                    </>
                                  )}
                                </>
                              )}
                            </ScrollView>
                          </View>
                        )}
                      </>
                    )}
                  </View>

                  {/* 5B. REASON FOR RETIRED HURT / RETIRED OUT */}
                  {(wicketType === 'RETIRED_HURT' || wicketType === 'RETIRED_OUT') && (
                    <View style={{ marginBottom: 14 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <Text style={styles.selectLabel}>
                          REASON FOR {wicketType === 'RETIRED_HURT' ? 'RETIRED HURT' : 'RETIRED OUT'}:
                        </Text>
                        <Text style={{ fontSize: 10, fontWeight: '800', color: '#dc2626', backgroundColor: '#fef2f2', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                          * REQUIRED
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                        {(wicketType === 'RETIRED_HURT'
                          ? ['Muscle Cramp / Strain', 'Ball Hit / Impact Injury', 'Hamstring / Ankle Injury', 'Illness / Heat Exhaustion', 'Concussion Protocol']
                          : ['Tactical / Team Strategy', 'Batter Unable to Continue', 'Illness / Fatigue', 'Personal / Emergency']
                        ).map((preset) => {
                          const isSelected = retiredReason === preset;
                          return (
                            <TouchableOpacity
                              key={preset}
                              onPress={() => setRetiredReason(preset)}
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: isSelected ? (wicketType === 'RETIRED_HURT' ? '#2563eb' : '#dc2626') : '#cbd5e1',
                                backgroundColor: isSelected ? (wicketType === 'RETIRED_HURT' ? '#eff6ff' : '#fef2f2') : '#f8fafc',
                              }}
                            >
                              <Text style={{
                                fontSize: 11,
                                fontWeight: '700',
                                color: isSelected ? (wicketType === 'RETIRED_HURT' ? '#1d4ed8' : '#b91c1c') : '#334155',
                              }}>
                                {preset}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                      <TextInput
                        style={{
                          borderWidth: 1,
                          borderColor: '#cbd5e1',
                          borderRadius: 8,
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          fontSize: 13,
                          color: '#0f172a',
                          backgroundColor: '#ffffff',
                        }}
                        placeholder={`Type custom reason for ${wicketType === 'RETIRED_HURT' ? 'Retired Hurt' : 'Retired Out'}...`}
                        placeholderTextColor="#94a3b8"
                        value={retiredReason}
                        onChangeText={setRetiredReason}
                      />
                    </View>
                  )}

                  {/* 6. DISMISSAL PREVIEW BOX */}
                      <View style={styles.previewBox}>
                        <Text style={styles.previewBoxLabel}>SCORECARD DISMISSAL PREVIEW:</Text>
                        <Text style={styles.previewBoxText}>
                          {dismissedTarget === 'striker' ? striker?.name || 'Striker' : nonStriker?.name || 'Non-Striker'}{' '}
                          {wicketType === 'BOWLED' && `b ${bowler?.name || 'Bowler'}`}
                          {wicketType === 'CAUGHT' && `c ${customFielderName.trim() || bowlingSquad.find(f => f.id === selectedFielderId)?.name || 'Fielder'} b ${bowler?.name || 'Bowler'}`}
                          {wicketType === 'CAUGHT_BEHIND' && `c †${customFielderName.trim() || bowlingSquad.find(f => f.id === selectedFielderId)?.name || 'Keeper'} b ${bowler?.name || 'Bowler'}`}
                          {wicketType === 'CAUGHT_AND_BOWLED' && `c & b ${bowler?.name || 'Bowler'}`}
                          {wicketType === 'LBW' && `lbw b ${bowler?.name || 'Bowler'}`}
                          {wicketType === 'RUN_OUT' && `run out (${customFielderName.trim() || bowlingSquad.find(f => f.id === selectedFielderId)?.name || 'Fielder'})`}
                          {wicketType === 'STUMPED' && `st †${customFielderName.trim() || bowlingSquad.find(f => f.id === selectedFielderId)?.name || 'Keeper'} b ${bowler?.name || 'Bowler'}`}
                          {wicketType === 'HIT_WICKET' && `hit wicket b ${bowler?.name || 'Bowler'}`}
                          {wicketType === 'RETIRED_HURT' && `retired hurt (not out)${retiredReason.trim() ? ` — ${retiredReason.trim()}` : ''}`}
                          {wicketType === 'RETIRED_OUT' && `retired out${retiredReason.trim() ? ` — ${retiredReason.trim()}` : ''}`}
                          {wicketType === 'OBSTRUCTING_FIELD' && 'obstructing the field'}
                          {wicketType === 'HIT_BALL_TWICE' && 'hit the ball twice'}
                          {wicketType === 'TIMED_OUT' && 'timed out'}
                        </Text>
                        {wickets + 1 < 10 && (
                          <Text style={styles.previewNextBatterText}>
                            Incoming Batter:{' '}
                            <Text style={{ fontWeight: 'bold', color: selectedBatterObj?.name ? '#b45309' : '#dc2626' }}>
                              {selectedBatterObj?.name
                                ? `${selectedBatterObj.name}${selectedBatterObj.is_substitute ? ' (Substitute)' : ''}`
                                : '⚠️ Not selected (Required)'}
                            </Text>
                          </Text>
                        )}
                      </View>

                      {/* ACTIONS */}
                      <View style={[styles.modalActions, { marginTop: 14 }]}>
                        <TouchableOpacity
                          style={styles.modalCancelBtn}
                          onPress={() => setWicketStep(1)}
                        >
                          <Text style={styles.modalCancelText}>← Back</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.modalConfirmBtn,
                            { backgroundColor: wicketType === 'RETIRED_HURT' ? '#2563eb' : '#dc2626' },
                            ((wickets + 1 < 10 && !selectedNextBatterId) || ((wicketType === 'RETIRED_HURT' || wicketType === 'RETIRED_OUT') && !retiredReason.trim())) && styles.btnDisabled
                          ]}
                          disabled={(wickets + 1 < 10 && !selectedNextBatterId) || ((wicketType === 'RETIRED_HURT' || wicketType === 'RETIRED_OUT') && !retiredReason.trim())}
                          onPress={confirmNextBatter}
                        >
                          <Text style={styles.modalConfirmText}>
                            {wicketType === 'RETIRED_HURT' ? 'Confirm Retired Hurt (Not Out)' : 'Confirm & Record Wicket'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </ScrollView>
          </View>
        </View>
      </Modal>

      {/* DELIVERY INSPECTION & SHOT DETAILS MODAL (Ball Click Visual Breakdown) */}
      {(() => {
        if (!inspectingDelivery) return null;

        // Calculate ground-truth score at the time of this delivery
        let scoreAtBall = `${runs}/${wickets} (${getOvers(balls)} Ov)`;
        const delIndex = recentDeliveries.findIndex(d =>
          (d.id && inspectingDelivery.id && d.id === inspectingDelivery.id) ||
          (d.ball === inspectingDelivery.ball && d.overNumber === inspectingDelivery.overNumber)
        );
        if (delIndex > 0) {
          let laterRuns = 0;
          let laterWkts = 0;
          for (let i = 0; i < delIndex; i++) {
            const d = recentDeliveries[i];
            laterRuns += (Number(d.runsBatter ?? d.runs ?? 0) + Number(d.runsExtras ?? d.runs_extras ?? 0));
            if (d.wicket && d.wicketType !== 'RETIRED_HURT') laterWkts += 1;
          }
          const ballRuns = Math.max(0, runs - laterRuns);
          const ballWkts = Math.max(0, wickets - laterWkts);
          const ballOv = inspectingDelivery.ball || (inspectingDelivery.overNumber !== undefined ? `${inspectingDelivery.overNumber}.${inspectingDelivery.ballNumber}` : getOvers(balls));
          scoreAtBall = `${ballRuns}/${ballWkts} (${ballOv} Ov)`;
        } else if (delIndex === 0) {
          const ballOv = inspectingDelivery.ball || getOvers(balls);
          scoreAtBall = `${runs}/${wickets} (${ballOv} Ov)`;
        } else if (inspectingDelivery.scoreAtDelivery || inspectingDelivery.matchScore) {
          scoreAtBall = inspectingDelivery.scoreAtDelivery || inspectingDelivery.matchScore;
        }

        return (
          <DeliveryInspectionModal
            visible={Boolean(inspectingDelivery)}
            delivery={inspectingDelivery}
            onClose={() => setInspectingDelivery(null)}
            onEdit={(del) => {
              setInspectingDelivery(null);
              handleOpenEditDelivery(del);
            }}
            strikerName={inspectingDelivery?.strikerName || striker?.name}
            nonStrikerName={inspectingDelivery?.nonStrikerName || nonStriker?.name}
            bowlerName={inspectingDelivery?.bowlerName || bowler?.name}
            fielderName={inspectingDelivery?.fielderName}
            currentScore={scoreAtBall}
            battingTeamName={matchInfo?.battingTeam || matchInfo?.teamA || 'Batting Team'}
          />
        );
      })()}

      {/* RETROACTIVE DELIVERY CORRECTION MODAL (Edit Mode Direct Ball Edit) */}
      <Modal
        visible={showEditDeliveryModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEditDeliveryModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.editDeliveryModalContainer}>
            <View style={styles.editDeliveryModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.editDeliveryModalTitle}>✏️ Direct Ball Correction</Text>
                <Text style={styles.editDeliveryModalSub}>
                  Modify runs, extras, or wicket retroactively
                </Text>
              </View>
              <TouchableOpacity
                style={styles.redCloseBtn}
                onPress={() => setShowEditDeliveryModal(false)}
              >
                <Text style={styles.redCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            {editingDelivery && (
              <ScrollView style={styles.editDeliveryModalBody}>
                <View style={styles.editDeliveryInfoBox}>
                  <Text style={styles.editDeliveryInfoText}>
                    Ball: <Text style={{ fontWeight: 'bold', color: '#b45309' }}>{editingDelivery.ball}</Text> • Current Recorded: <Text style={{ fontWeight: 'bold' }}>{editingDelivery.text}</Text>
                  </Text>
                  {editingDelivery.commentary ? (
                    <Text style={styles.editDeliveryCommentaryText}>{editingDelivery.commentary}</Text>
                  ) : null}
                </View>

                {/* RUNS PICKER */}
                <Text style={styles.editSectionLabel}>Runs Scored by Batter:</Text>
                <View style={styles.editRunsRow}>
                  {[0, 1, 2, 3, 4, 5, 6].map((r) => (
                    <TouchableOpacity
                      key={`edit-run-${r}`}
                      style={[
                        styles.editRunChip,
                        editRunsInput === r && styles.editRunChipActive
                      ]}
                      onPress={() => setEditRunsInput(r)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.editRunChipText,
                          editRunsInput === r && styles.editRunChipTextActive
                        ]}
                      >
                        {r}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* EXTRAS PICKER */}
                <Text style={styles.editSectionLabel}>Extras Classification:</Text>
                <View style={styles.editExtrasRow}>
                  {[
                    { id: 'NONE', label: 'None (Legal Ball)' },
                    { id: 'WIDE', label: 'Wide (+1)' },
                    { id: 'NO_BALL', label: 'No Ball (+1)' },
                    { id: 'BYE', label: 'Bye' },
                    { id: 'LEG_BYE', label: 'Leg Bye' }
                  ].map((ext) => (
                    <TouchableOpacity
                      key={`edit-extra-${ext.id}`}
                      style={[
                        styles.editExtraChip,
                        editExtraType === ext.id && styles.editExtraChipActive
                      ]}
                      onPress={() => setEditExtraType(ext.id as any)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.editExtraChipText,
                          editExtraType === ext.id && styles.editExtraChipTextActive
                        ]}
                      >
                        {ext.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* WAGON WHEEL / SHOT ZONE */}
                <Text style={styles.editSectionLabel}>Wagon Wheel Shot Direction:</Text>
                <View style={styles.editShotZoneGrid}>
                  {['Cover', 'Extra Cover', 'Long-Off', 'Long-On', 'Mid-Wicket', 'Square Leg', 'Fine Leg', 'Third Man', 'Point'].map((zone) => (
                    <TouchableOpacity
                      key={`edit-zone-${zone}`}
                      style={[
                        styles.editShotZoneChip,
                        editShotZone === zone && styles.editShotZoneChipActive
                      ]}
                      onPress={() => setEditShotZone(zone)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.editShotZoneChipText,
                          editShotZone === zone && styles.editShotZoneChipTextActive
                        ]}
                      >
                        {zone}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* WICKET TOGGLE */}
                <Text style={styles.editSectionLabel}>Wicket / Dismissal Status:</Text>
                <View style={styles.editWicketToggleRow}>
                  <TouchableOpacity
                    style={[styles.editWicketToggleBtn, !editWicket && styles.editWicketToggleBtnActive]}
                    onPress={() => setEditWicket(false)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.editWicketToggleBtnText, !editWicket && styles.editWicketToggleBtnTextActive]}>
                      ✓ Not Out (No Wicket)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.editWicketToggleBtn, editWicket && styles.editWicketToggleBtnWicketActive]}
                    onPress={() => setEditWicket(true)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.editWicketToggleBtnText, editWicket && styles.editWicketToggleBtnTextWicketActive]}>
                      ⚡ Wicket Fallen
                    </Text>
                  </TouchableOpacity>
                </View>

                {editWicket && (
                  <>
                    {/* DISMISSAL METHOD SELECTION */}
                    <Text style={[styles.editSectionLabel, { marginTop: 6 }]}>How did the Wicket Fall?</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                      {[
                        { id: 'BOWLED', label: 'Bowled', desc: 'b Bowler' },
                        { id: 'CAUGHT', label: 'Caught', desc: 'c Fielder b Bowler' },
                        { id: 'CAUGHT_BEHIND', label: 'Caught Behind', desc: 'c †Keeper b Bowler' },
                        { id: 'CAUGHT_AND_BOWLED', label: 'Caught & Bowled', desc: 'c & b Bowler' },
                        { id: 'LBW', label: 'LBW', desc: 'lbw b Bowler' },
                        { id: 'RUN_OUT', label: 'Run Out', desc: 'run out (Fielder)' },
                        { id: 'STUMPED', label: 'Stumped', desc: 'st †Keeper b Bowler' },
                        { id: 'HIT_WICKET', label: 'Hit Wicket', desc: 'hit wicket b Bowler' },
                        { id: 'RETIRED_HURT', label: 'Retired Hurt', desc: 'injury (not out)' },
                        { id: 'RETIRED_OUT', label: 'Retired Out', desc: 'retired out' }
                      ].map((wt) => {
                        const isSelected = editWicketType === wt.id;
                        return (
                          <TouchableOpacity
                            key={`wt-${wt.id}`}
                            style={{
                              flex: 1,
                              minWidth: '47%',
                              paddingVertical: 7,
                              paddingHorizontal: 8,
                              borderRadius: 8,
                              backgroundColor: isSelected ? '#fee2e2' : '#f8fafc',
                              borderWidth: 1.5,
                              borderColor: isSelected ? '#dc2626' : '#e2e8f0'
                            }}
                            onPress={() => {
                              setEditWicketType(wt.id);
                              if (wt.id === 'CAUGHT_AND_BOWLED') {
                                setEditFielderName(editingDelivery?.bowlerName || bowler?.name || '');
                              }
                            }}
                            activeOpacity={0.7}
                          >
                            <Text style={{ fontSize: 12, fontWeight: isSelected ? '900' : '700', color: isSelected ? '#b91c1c' : '#1e293b' }}>
                              {wt.label}
                            </Text>
                            <Text style={{ fontSize: 10, color: isSelected ? '#dc2626' : '#64748b', fontWeight: '500' }}>
                              {wt.desc}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {/* DISMISSED BATTER SELECTION */}
                    <Text style={[styles.editSectionLabel, { marginTop: 6 }]}>Dismissed Batter:</Text>
                    <View style={styles.editWicketToggleRow}>
                      <TouchableOpacity
                        style={[styles.editWicketToggleBtn, editDismissedPlayer === 'STRIKER' && styles.editWicketToggleBtnActive]}
                        onPress={() => setEditDismissedPlayer('STRIKER')}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.editWicketToggleBtnText, editDismissedPlayer === 'STRIKER' && styles.editWicketToggleBtnTextActive]} numberOfLines={1}>
                          🏏 {editingDelivery.strikerName || striker?.name || 'Striker'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.editWicketToggleBtn, editDismissedPlayer === 'NON_STRIKER' && styles.editWicketToggleBtnActive]}
                        onPress={() => setEditDismissedPlayer('NON_STRIKER')}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.editWicketToggleBtnText, editDismissedPlayer === 'NON_STRIKER' && styles.editWicketToggleBtnTextActive]} numberOfLines={1}>
                          🏃 {editingDelivery.nonStrikerName || nonStriker?.name || 'Non-Striker'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {/* FIELDER / CATCHER / KEEPER SELECTOR */}
                    {['CAUGHT', 'CAUGHT_BEHIND', 'RUN_OUT', 'STUMPED'].includes(editWicketType) && (
                      <View style={{ marginTop: 8 }}>
                        <Text style={[styles.editSectionLabel, { marginBottom: 6 }]}>
                          {editWicketType.includes('CAUGHT') ? '🤲 Select Catcher from Fielding Squad:' : editWicketType === 'STUMPED' ? '🧤 Select Wicketkeeper:' : '⚡ Select Fielder (Run Out):'}
                        </Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                          {((bowlingSquad && bowlingSquad.length > 0 ? bowlingSquad : (matchInfo?.teamBPlayers || matchInfo?.teamAPlayers || [])) as any[]).map((fld: any) => {
                            const fldName = fld.name || fld.player_name || `Player ${fld.id}`;
                            const isChosen = editFielderName.trim() === fldName.trim();
                            return (
                              <TouchableOpacity
                                key={`edit-fld-${fld.id || fldName}`}
                                style={{
                                  paddingHorizontal: 10,
                                  paddingVertical: 5,
                                  borderRadius: 14,
                                  backgroundColor: isChosen ? '#dbeafe' : '#f1f5f9',
                                  borderColor: isChosen ? '#2563eb' : '#cbd5e1',
                                  borderWidth: 1.2
                                }}
                                onPress={() => setEditFielderName(fldName)}
                              >
                                <Text style={{ fontSize: 11, fontWeight: isChosen ? '900' : '600', color: isChosen ? '#1d4ed8' : '#334155' }}>
                                  {isChosen ? '✓ ' : ''}{fldName}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                        <TextInput
                          style={styles.editFielderInput}
                          value={editFielderName}
                          onChangeText={setEditFielderName}
                          placeholder="Or type custom fielder name"
                          placeholderTextColor="#94a3b8"
                        />
                      </View>
                    )}
                  </>
                )}

                {/* ACTIONS */}
                <View style={styles.editDeliveryActionRow}>
                  <TouchableOpacity
                    style={styles.editDeliveryCancelBtn}
                    onPress={() => setShowEditDeliveryModal(false)}
                    disabled={isSubmittingEditDelivery}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.editDeliveryCancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.editDeliverySaveBtn}
                    onPress={handleSaveDeliveryEdit}
                    disabled={isSubmittingEditDelivery}
                    activeOpacity={0.8}
                  >
                    {isSubmittingEditDelivery ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.editDeliverySaveBtnText}>💾 Save Ball Correction</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* CRICKET MILESTONE CELEBRATION MODAL (50s, 100s, 5-Wickets, Hat-Tricks) */}
      <Modal
        visible={showMilestoneModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMilestoneModal(false)}
      >
        <View style={styles.milestoneModalOverlay}>
          {/* Falling 3D Confetti Ribbons / Colour Papers */}
          <CricketConfetti active={showMilestoneModal} count={60} />

          <View style={styles.milestoneCard}>
            {/* Top Ribbon */}
            <View style={styles.milestoneRibbon}>
              <Text style={styles.milestoneRibbonText}>{activeMilestone?.badge || '🏆 MILESTONE REACHED 🏆'}</Text>
            </View>

            {/* 3D FIGURINE & METALLIC PEDESTAL (Drop-Down 3D Slam & Interactive Tilt) */}
            <CricketFigurine3D
              imageSource={
                activeMilestone?.imageKey === 'MOTM' || activeMilestone?.type === 'MAN_OF_THE_MATCH'
                  ? IMG_MAN_OF_THE_MATCH
                  : activeMilestone?.imageKey === 'BOWLER' || activeMilestone?.type === 'BOWLER_3W' || activeMilestone?.type === 'BOWLER_5W'
                    ? bestBowlerImage
                    : activeMilestone?.imageKey === 'CATCH' || activeMilestone?.type === 'TOP_CATCHES'
                      ? catchMilestoneImage
                      : activeMilestone?.imageKey === 'RUN_OUT' || activeMilestone?.type === 'RUN_OUT'
                        ? runOutMilestoneImage
                        : activeMilestone?.imageKey === 'KEEPER' || activeMilestone?.type === 'KEEPER_OUT'
                          ? keeperDismissalImage
                          : activeMilestone?.type === 'BATTER_200'
                            ? doubleCenturyImage
                            : activeMilestone?.type === 'TEAM_50'
                              ? team50Image
                              : activeMilestone?.type === 'TEAM_100' || activeMilestone?.type === 'TEAM_200'
                                ? team100Image
                                : activeMilestone?.type === 'BATTER_100'
                                  ? centuryBatsmanImage
                                  : milestoneBatsmanImage
              }
              playerName={activeMilestone?.playerName || 'CHAMPION'}
              badgeText={activeMilestone?.badge || activeMilestone?.title || '50 RUNS'}
              teamName={activeMilestone?.teamName}
              milestoneTitle={activeMilestone?.title}
              scoreText={activeMilestone?.scoreText}
              ballsText={activeMilestone?.ballsText}
              strikeRateText={activeMilestone?.strikeRateText}
              fours={activeMilestone?.fours}
              sixes={activeMilestone?.sixes}
            />

            {/* Details Box */}
            <View style={styles.milestoneContentBox}>
              <Text style={styles.milestoneTitleText}>{activeMilestone?.title || 'HALF-CENTURY!'}</Text>
              <Text style={styles.milestonePlayerName}>{activeMilestone?.playerName?.toUpperCase()}</Text>
              <Text style={styles.milestoneTeamName}>{activeMilestone?.teamName?.toUpperCase()}</Text>

              {/* Stat Pillars */}
              <View style={styles.milestoneStatsBox}>
                <View style={styles.milestoneStatItem}>
                  <Text style={styles.milestoneStatValue}>{activeMilestone?.scoreText}</Text>
                  <Text style={styles.milestoneStatLabel}>SCORE</Text>
                </View>
                <View style={styles.milestoneStatDivider} />
                <View style={styles.milestoneStatItem}>
                  <Text style={styles.milestoneStatValue}>{activeMilestone?.ballsText}</Text>
                  <Text style={styles.milestoneStatLabel}>BALLS</Text>
                </View>
                {activeMilestone?.strikeRateText ? (
                  <>
                    <View style={styles.milestoneStatDivider} />
                    <View style={styles.milestoneStatItem}>
                      <Text style={styles.milestoneStatValue}>{activeMilestone?.strikeRateText}</Text>
                      <Text style={styles.milestoneStatLabel}>STRIKE RATE</Text>
                    </View>
                  </>
                ) : null}
              </View>

              {/* Boundary Pill (Fours & Sixes) */}
              {(activeMilestone?.fours !== undefined || activeMilestone?.sixes !== undefined) && (
                <View style={styles.milestoneBoundariesRow}>
                  <View style={styles.milestoneBoundaryTag}>
                    <Text style={styles.milestoneBoundaryTagText}>🏏 {activeMilestone?.fours || 0} Fours (4s)</Text>
                  </View>
                  <View style={[styles.milestoneBoundaryTag, styles.milestoneSixTag]}>
                    <Text style={styles.milestoneBoundaryTagText}>🚀 {activeMilestone?.sixes || 0} Sixes (6s)</Text>
                  </View>
                </View>
              )}

              <Text style={styles.milestoneSubtitle}>{activeMilestone?.subtitle}</Text>
            </View>

            {/* Action Button */}
            <TouchableOpacity
              style={styles.milestoneDismissBtn}
              onPress={() => setShowMilestoneModal(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.milestoneDismissBtnText}>CONTINUE LIVE SCORING ▶</Text>
            </TouchableOpacity>

            {/* Close Cross */}
            <TouchableOpacity
              style={styles.milestoneCloseCross}
              onPress={() => setShowMilestoneModal(false)}
            >
              <Text style={styles.milestoneCloseCrossText}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Smart Cricket Rule & Umpire Assistant Modal */}
      <CricketRulesModal
        visible={showCricketRulesModal}
        activeRule={activeCricketRule}
        matchId={matchId}
        ruleContext={{
          ...cricketRuleContext,
          bowlerId: bowler?.id,
          bowlerName: bowler?.name,
          strikerName: striker?.name,
          nonStrikerName: nonStriker?.name,
          oversBowled: bowler ? `${bowler.overs}` : '0.0',
          maxQuota: 4,
          overNumber: Math.floor(balls / 6) + 1,
          totalRuns: runs,
          wickets: wickets,
          currentFormat: matchInfo?.overs ? `T20 (${matchInfo.overs}.0 Overs)` : 'T20 (20.0 Overs)'
        }}
        onClose={() => setShowCricketRulesModal(false)}
        onApplyRule={async (ruleType, payload) => {
          if (ruleType === 'RUN_OUT' || ruleType === 'RUN_OUT_CROSS') {
            if (payload?.victim) {
              setDismissedTarget(payload.victim === 'NON_STRIKER' ? 'nonStriker' : 'striker');
            }
          }
          await loadLiveState(false);
          setShowCricketRulesModal(false);
        }}
      />

      {/* DLS & VJD Rain Target Engine & Predictor Modal */}
      <Modal
        visible={showDlsModal && !dlsModalMinimized}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setShowDlsModal(false);
          setDlsModalMinimized(false);
          setDlsModalMaximized(false);
        }}
      >
        <View style={styles.dlsModalOverlay}>
          <View style={[
            styles.dlsModalCard,
            isDesktop ? styles.dlsModalCardDesktop : styles.dlsModalCardMobile,
            dlsModalMaximized && styles.dlsModalCardMaximized
          ]}>
            <View style={styles.dlsModalTopBar}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View style={styles.dlsModalHeaderIconBox}>
                  <Text style={{ fontSize: 20 }}>🧮</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dlsModalTitle}>DLS & VJD Rain Target Engine</Text>
                  <Text style={styles.dlsModalSub} numberOfLines={1}>
                    Live Match Arbitrator • Duckworth-Lewis-Stern & V. Jayadevan Methods
                  </Text>
                </View>
              </View>

              {/* Window Controls: Minimize (-), Maximize (🗖), and Red Close (✕) */}
              <View style={styles.dlsWindowControlsRow}>
                {/* Minimize Button: Yellow Circle */}
                <TouchableOpacity
                  style={[styles.dlsWindowBtn, styles.dlsMinimizeBtn]}
                  onPress={() => setDlsModalMinimized(true)}
                  activeOpacity={0.7}
                  accessibilityLabel="Minimize DLS Engine"
                >
                  <Text style={styles.dlsMinimizeText}>—</Text>
                </TouchableOpacity>

                {/* Maximize / Restore Button: Blue Circle */}
                <TouchableOpacity
                  style={[styles.dlsWindowBtn, styles.dlsMaximizeBtn]}
                  onPress={() => setDlsModalMaximized(prev => !prev)}
                  activeOpacity={0.7}
                  accessibilityLabel="Maximize / Restore DLS Engine"
                >
                  <Text style={styles.dlsMaximizeText}>{dlsModalMaximized ? '🗗' : '🗖'}</Text>
                </TouchableOpacity>

                {/* Close Button: Red Circle */}
                <TouchableOpacity
                  style={[styles.dlsWindowBtn, styles.dlsCloseBtn]}
                  onPress={() => {
                    setShowDlsModal(false);
                    setDlsModalMinimized(false);
                    setDlsModalMaximized(false);
                  }}
                  activeOpacity={0.7}
                  accessibilityLabel="Close DLS Engine"
                >
                  <Text style={styles.dlsCloseText}>✕</Text>
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView
              style={{ flex: 1, width: '100%' }}
              contentContainerStyle={{ padding: isDesktop ? 18 : 10, paddingBottom: 40, flexGrow: 1 }}
              showsVerticalScrollIndicator={true}
            >
              <DynamicDlsWorkflowPanel
                matchId={matchId}
                onDlsApprovedOrUpdated={() => {
                  loadLiveState(false);
                }}
              />
              <CalculationSettingsManagement
                initialTeam1Score={String(matchInfo?.target ? matchInfo.target - 1 : (matchInfo?.currentInningsNumber === 2 ? 178 : runs || 178))}
                initialTeam1Overs={String(matchInfo?.overs || 20)}
                initialTeam2TargetOvers={String(matchInfo?.revisedOvers || matchInfo?.overs || 20)}
                initialCurrentOvers={`${Math.floor(balls / 6)}.${balls % 6}`}
                initialCurrentWickets={wickets || 0}
                initialCurrentScore={String(runs || 0)}
                isModal={true}
                onClose={() => {
                  setShowDlsModal(false);
                  setDlsModalMinimized(false);
                  setDlsModalMaximized(false);
                }}
                onApplyRevisedTarget={async ({ revisedOvers, revisedTarget, method, reason }) => {
                  try {
                    await ScorerApi.setRevisedOvers(matchId, {
                      totalOvers: revisedOvers,
                      revisedTarget,
                      comments: `${reason} [via ${method}]`
                    });
                    setShowDlsModal(false);
                    setDlsModalMinimized(false);
                    setDlsModalMaximized(false);
                    await loadLiveState(false);
                    const okMsg = `Successfully applied ${method} Revised Target: ${revisedTarget} runs in ${revisedOvers} overs!`;
                    Platform.OS === 'web' ? window.alert(okMsg) : Alert.alert('Target Applied', okMsg);
                  } catch (err: any) {
                    const errMsg = 'Failed to apply revised target: ' + (err?.message || 'Unknown error');
                    Platform.OS === 'web' ? window.alert(errMsg) : Alert.alert('Error', errMsg);
                  }
                }}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Minimized Floating Dock Widget for DLS */}
      {showDlsModal && dlsModalMinimized && (
        <View style={styles.dlsMinimizedDock}>
          <TouchableOpacity
            style={styles.dlsMinimizedTouchArea}
            onPress={() => setDlsModalMinimized(false)}
            activeOpacity={0.85}
          >
            <View style={styles.dlsMinimizedPulseDot} />
            <Text style={styles.dlsMinimizedTitle}>🧮 DLS Target Arbitrator</Text>
            <View style={styles.dlsMinimizedBadge}>
              <Text style={styles.dlsMinimizedBadgeText}>Active</Text>
            </View>
            <Text style={styles.dlsMinimizedRestoreText}>🗖 Restore</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.dlsMinimizedCloseBtn}
            onPress={() => {
              setShowDlsModal(false);
              setDlsModalMinimized(false);
              setDlsModalMaximized(false);
            }}
          >
            <Text style={styles.dlsMinimizedCloseText}>✕</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const getStyles = (isDesktop: boolean) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent', width: '100%', maxWidth: '100%', overflow: 'hidden' },
    centerBox: {
      justifyContent: 'center',
      alignItems: 'center',
      padding: 24
    },
    loadingTitle: {
      fontSize: 16,
      fontWeight: 'bold',
      color: '#1e293b',
      marginTop: 16
    },
    loadingSubtitle: {
      fontSize: 13,
      color: '#64748b',
      marginTop: 6,
      textAlign: 'center'
    },
    errorCard: {
      backgroundColor: '#ffffff',
      borderRadius: 8,
      padding: 24,
      borderWidth: 1,
      borderColor: '#fca5a5',
      maxWidth: 460,
      width: '100%',
      alignItems: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 3
    },
    errorTitle: {
      fontSize: 16,
      fontWeight: 'bold',
      color: '#b91c1c',
      marginBottom: 8
    },
    errorMessage: {
      fontSize: 13,
      color: '#475569',
      textAlign: 'center',
      marginBottom: 20
    },
    errorBtnRow: {
      flexDirection: 'row',
      gap: 12
    },
    retryBtn: {
      backgroundColor: '#b45309',
      paddingVertical: 10,
      paddingHorizontal: 18,
      borderRadius: 6
    },
    retryBtnText: {
      color: '#ffffff',
      fontWeight: 'bold',
      fontSize: 13
    },
    backDashboardBtn: {
      backgroundColor: '#f1f5f9',
      paddingVertical: 10,
      paddingHorizontal: 18,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: '#cbd5e1'
    },
    backDashboardBtnText: {
      color: '#334155',
      fontWeight: 'bold',
      fontSize: 13
    },

    header: {
      paddingVertical: isDesktop ? 10 : 6,
      paddingHorizontal: isDesktop ? 20 : 8,
      backgroundColor: '#071026',
      borderBottomWidth: 2,
      borderBottomColor: '#d97706',
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 4,
      elevation: 4,
      minHeight: isDesktop ? 54 : 42
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      minWidth: 0,
      marginRight: 6
    },
    headerLogo: {
      width: isDesktop ? 36 : 26,
      height: isDesktop ? 36 : 26
    },
    headerTitleMain: {
      color: '#ffffff',
      fontSize: isDesktop ? 13 : 11,
      fontWeight: '800',
      letterSpacing: 0.5
    },
    headerTitleSub: {
      color: '#fef3c7',
      fontSize: 10,
      marginTop: 1,
      fontWeight: '600'
    },
    hamburgerBtn: {
      padding: isDesktop ? 6 : 4,
      marginRight: 6,
      backgroundColor: 'rgba(255, 255, 255, 0.12)',
      borderRadius: 6
    },
    hamburgerIcon: {
      color: '#f59e0b',
      fontSize: isDesktop ? 18 : 16,
      fontWeight: 'bold'
    },
    headerMatchesBtn: {
      backgroundColor: 'rgba(255, 255, 255, 0.15)',
      paddingHorizontal: isDesktop ? 10 : 8,
      paddingVertical: isDesktop ? 6 : 4,
      borderRadius: 6,
      marginRight: 6,
      borderWidth: 1,
      borderColor: 'rgba(255, 255, 255, 0.25)'
    },
    headerMatchesBtnText: {
      color: '#fef3c7',
      fontSize: isDesktop ? 12 : 11,
      fontWeight: '700'
    },
    headerRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6
    },
    userBadgePill: {
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
      borderRadius: 20,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderWidth: 1,
      borderColor: 'rgba(255, 255, 255, 0.15)',
      maxWidth: isDesktop ? 260 : 130
    },
    userBadgePillText: {
      color: '#e2e8f0',
      fontSize: 11,
      fontWeight: '600'
    },
    headerExitBtn: {
      backgroundColor: '#dc2626',
      paddingHorizontal: isDesktop ? 12 : 8,
      paddingVertical: isDesktop ? 6 : 3,
      borderRadius: 20,
      marginLeft: 4
    },
    headerExitBtnText: {
      color: '#ffffff',
      fontSize: isDesktop ? 11 : 10,
      fontWeight: '700'
    },
    backBtn: {
      marginRight: 16,
      padding: 8,
      backgroundColor: '#f1f5f9',
      borderRadius: 4,
      borderWidth: 1,
      borderColor: '#e2e8f0'
    },
    backText: { color: '#334155', fontWeight: 'bold', fontSize: 12 },
    title: { color: '#1e293b', fontSize: 16, fontWeight: 'bold' },
    subtitle: { color: '#64748b', fontSize: 12, marginTop: 2 },
    liveBadge: {
      backgroundColor: '#fef2f2',
      borderColor: '#fca5a5',
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 4
    },
    liveBadgeText: {
      color: '#ef4444',
      fontWeight: 'bold',
      fontSize: 11,
      letterSpacing: 1
    },
    breakBadge: {
      backgroundColor: '#fef3c7',
      borderColor: '#fde68a'
    },
    breakBadgeText: {
      color: '#b45309'
    },
    completedBadge: {
      backgroundColor: '#f0fdf4',
      borderColor: '#86efac'
    },
    completedBadgeText: {
      color: '#16a34a'
    },

    // ─────────────────────────────────────────────────────────────
    // APP BODY ROW & DESKTOP SIDEBAR (Image 1 Style)
    // ─────────────────────────────────────────────────────────────
    appBodyRow: {
      flex: 1,
      flexDirection: 'row',
      width: '100%',
      backgroundColor: '#f8f6f0'
    },
    desktopSidebar: {
      width: 230,
      backgroundColor: '#ffffff',
      borderRightWidth: 1.5,
      borderRightColor: '#fde68a',
      paddingVertical: 14,
      paddingHorizontal: 10,
      justifyContent: 'space-between'
    },
    desktopSidebarCollapsed: {
      width: 68,
      paddingHorizontal: 6
    },
    sidebarProfileBox: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 8,
      borderRadius: 10,
      backgroundColor: '#fefce8',
      borderWidth: 1,
      borderColor: '#fef08a',
      marginBottom: 14
    },
    sidebarAvatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: '#071026',
      borderWidth: 2,
      borderColor: '#f59e0b',
      alignItems: 'center',
      justifyContent: 'center'
    },
    sidebarAvatarText: {
      color: '#f59e0b',
      fontSize: 15,
      fontWeight: '900'
    },
    sidebarName: {
      color: '#0f172a',
      fontSize: 13,
      fontWeight: '800'
    },
    sidebarRole: {
      color: '#64748b',
      fontSize: 10,
      fontWeight: '600'
    },
    sidebarOfficialPill: {
      backgroundColor: '#fef3c7',
      borderWidth: 1,
      borderColor: '#f59e0b',
      borderRadius: 10,
      paddingHorizontal: 8,
      paddingVertical: 2,
      marginTop: 3,
      alignSelf: 'flex-start'
    },
    sidebarOfficialPillText: {
      color: '#b45309',
      fontSize: 9,
      fontWeight: '900',
      letterSpacing: 0.5
    },
    sidebarNavSectionTitle: {
      fontSize: 10,
      fontWeight: '800',
      color: '#94a3b8',
      letterSpacing: 1.2,
      paddingHorizontal: 8,
      marginBottom: 8
    },
    sidebarNavScroll: {
      flex: 1
    },
    sidebarNavItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 9,
      paddingHorizontal: 10,
      borderRadius: 8,
      marginBottom: 3,
      backgroundColor: 'transparent'
    },
    sidebarNavItemActive: {
      backgroundColor: '#d97706',
      shadowColor: '#d97706',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.3,
      shadowRadius: 3,
      elevation: 2
    },
    sidebarNavItemCollapsed: {
      justifyContent: 'center',
      paddingHorizontal: 4
    },
    sidebarNavItemEditActive: {
      backgroundColor: '#fef3c7',
      borderWidth: 1,
      borderColor: '#d97706'
    },
    sidebarNavIcon: {
      fontSize: 15,
      marginRight: 10
    },
    sidebarNavText: {
      color: '#334155',
      fontSize: 12,
      fontWeight: '600'
    },
    sidebarNavTextActive: {
      color: '#ffffff',
      fontSize: 12,
      fontWeight: '800'
    },
    sidebarBadgeBlue: {
      backgroundColor: '#dbeafe',
      borderRadius: 10,
      paddingHorizontal: 6,
      paddingVertical: 2
    },
    sidebarBadgeBlueText: {
      color: '#1d4ed8',
      fontSize: 9,
      fontWeight: '800'
    },
    sidebarBadgeOrange: {
      backgroundColor: '#ffedd5',
      borderRadius: 10,
      paddingHorizontal: 6,
      paddingVertical: 2
    },
    sidebarBadgeOrangeText: {
      color: '#c2410c',
      fontSize: 9,
      fontWeight: '800'
    },
    sidebarBadgeYellow: {
      backgroundColor: '#fef08a',
      borderRadius: 10,
      paddingHorizontal: 6,
      paddingVertical: 2
    },
    sidebarBadgeYellowText: {
      color: '#854d0e',
      fontSize: 9,
      fontWeight: '800'
    },
    sidebarBottomArea: {
      borderTopWidth: 1,
      borderTopColor: '#f1f5f9',
      paddingTop: 10,
      gap: 6
    },
    sidebarLogoutBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: '#fca5a5',
      backgroundColor: '#fff5f5'
    },
    sidebarLogoutIcon: {
      color: '#dc2626',
      fontSize: 13,
      marginRight: 6,
      fontWeight: 'bold'
    },
    sidebarLogoutText: {
      color: '#dc2626',
      fontSize: 11,
      fontWeight: '700'
    },
    sidebarCollapseBtn: {
      alignItems: 'center',
      paddingVertical: 6
    },
    sidebarCollapseText: {
      color: '#94a3b8',
      fontSize: 10,
      fontWeight: '600'
    },

    // Main Content Area
    mainContentScroll: {
      flex: 1,
      width: '100%',
      backgroundColor: '#f8f6f0'
    },
    scroll: {
      flexGrow: 1,
      paddingBottom: isDesktop ? 40 : 8
    },
    mainLayout: {
      flex: 1,
      width: '100%',
      maxWidth: '100%',
      padding: isDesktop ? 22 : 6,
      justifyContent: 'space-between'
    },

    inningsBreakBanner: {
      backgroundColor: '#fffbeb',
      borderWidth: 1,
      borderColor: '#fde68a',
      borderRadius: 8,
      padding: 16,
      marginBottom: 16,
      flexDirection: isDesktop ? 'row' : 'column',
      alignItems: isDesktop ? 'center' : 'stretch',
      justifyContent: 'space-between',
      gap: 12
    },
    inningsBreakTitle: {
      color: '#92400e',
      fontWeight: 'bold',
      fontSize: 14,
      marginBottom: 4
    },
    inningsBreakSub: {
      color: '#78350f',
      fontSize: 12,
      lineHeight: 16
    },
    startInningsBtn: {
      backgroundColor: '#b45309',
      paddingVertical: 10,
      paddingHorizontal: 18,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center'
    },
    startInningsBtnText: {
      color: '#ffffff',
      fontWeight: 'bold',
      fontSize: 13
    },

    championsCelebrationCard: {
      backgroundColor: '#0a192f',
      borderRadius: 16,
      borderWidth: 2,
      borderColor: '#f59e0b',
      overflow: 'hidden',
      marginBottom: 20,
      shadowColor: '#f59e0b',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.25,
      shadowRadius: 16,
      elevation: 8
    },
    championTopHeader: {
      backgroundColor: '#172554',
      paddingVertical: 10,
      paddingHorizontal: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      borderBottomWidth: 1,
      borderBottomColor: 'rgba(245, 158, 11, 0.3)'
    },
    championPulsingDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: '#f59e0b'
    },
    championTopHeaderText: {
      color: '#fef08a',
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 1.2,
      textTransform: 'uppercase'
    },
    championCardBody: {
      flexDirection: isDesktop ? 'row' : 'column',
      padding: isDesktop ? 22 : 16,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 20
    },
    championArtworkWrapper: {
      width: isDesktop ? 280 : '100%',
      minHeight: 220,
      borderRadius: 16,
      overflow: 'visible',
      backgroundColor: 'rgba(15, 23, 42, 0.65)',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: 'rgba(245, 158, 11, 0.4)'
    },
    championImage: {
      width: '100%',
      height: '100%'
    },
    championDetailsCol: {
      flex: 1,
      width: '100%',
      minWidth: isDesktop ? 280 : undefined,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 8
    },
    crownContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      marginBottom: 4
    },
    crownGlow: {
      fontSize: 18,
      color: '#fbbf24'
    },
    crownCircle: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: 'rgba(245, 158, 11, 0.2)',
      borderWidth: 2,
      borderColor: '#fbbf24',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#fbbf24',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.8,
      shadowRadius: 10,
      elevation: 6
    },
    crownEmoji: {
      fontSize: 28
    },
    championKiritamLabel: {
      color: '#93c5fd',
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.5,
      textTransform: 'uppercase',
      marginTop: 6,
      marginBottom: 4
    },
    championTeamName: {
      color: '#ffffff',
      fontSize: isDesktop ? 26 : 22,
      fontWeight: '900',
      textAlign: 'center',
      letterSpacing: 0.5,
      textShadowColor: 'rgba(245, 158, 11, 0.6)',
      textShadowOffset: { width: 0, height: 2 },
      textShadowRadius: 10,
      marginBottom: 8
    },
    winMarginChip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#065f46',
      borderWidth: 1.5,
      borderColor: '#34d399',
      paddingVertical: 6,
      paddingHorizontal: 16,
      borderRadius: 20,
      gap: 6,
      marginBottom: 10,
      shadowColor: '#059669',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.3,
      shadowRadius: 6,
      elevation: 3
    },
    winMarginTrophy: {
      fontSize: 15
    },
    winMarginText: {
      color: '#ecfdf5',
      fontSize: 13,
      fontWeight: '800',
      letterSpacing: 0.3
    },
    championFullSummary: {
      color: '#cbd5e1',
      fontSize: 13,
      fontStyle: 'italic',
      textAlign: 'center',
      marginBottom: 8
    },
    championTournamentRow: {
      marginBottom: 12
    },
    championTournamentText: {
      color: '#94a3b8',
      fontSize: 12,
      fontWeight: '600',
      textAlign: 'center'
    },
    championActionsRow: {
      flexDirection: 'row',
      gap: 10,
      flexWrap: 'wrap',
      justifyContent: 'center'
    },
    viewScorecardBtn: {
      backgroundColor: '#d97706',
      paddingVertical: 9,
      paddingHorizontal: 20,
      borderRadius: 8,
      shadowColor: '#d97706',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.4,
      shadowRadius: 4,
      elevation: 3
    },
    viewScorecardBtnText: {
      color: '#ffffff',
      fontSize: 12,
      fontWeight: '800'
    },
    blastConfettiBtn: {
      backgroundColor: '#7c3aed',
      paddingVertical: 9,
      paddingHorizontal: 16,
      borderRadius: 8,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderWidth: 1.5,
      borderColor: '#a78bfa',
      shadowColor: '#8b5cf6',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.4,
      shadowRadius: 4,
      elevation: 3
    },
    blastConfettiBtnText: {
      color: '#ffffff',
      fontSize: 12,
      fontWeight: '800'
    },

    matchEndedBanner: {
      backgroundColor: '#f0fdf4',
      borderWidth: 1,
      borderColor: '#86efac',
      borderRadius: 8,
      padding: 16,
      marginBottom: 16,
      alignItems: 'center'
    },
    matchEndedTitle: {
      color: '#166534',
      fontWeight: 'bold',
      fontSize: 14,
      marginBottom: 4
    },
    matchEndedSub: {
      color: '#15803d',
      fontSize: 13,
      fontWeight: '600'
    },

    overCompleteBanner: {
      backgroundColor: '#fef3c7',
      borderWidth: 1,
      borderColor: '#fde68a',
      borderRadius: 6,
      padding: 12,
      marginBottom: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between'
    },
    overCompleteText: {
      color: '#92400e',
      fontWeight: 'bold',
      fontSize: 13,
      flex: 1,
      marginRight: 12
    },
    openBowlerBtn: {
      backgroundColor: '#d97706',
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: 4
    },
    openBowlerBtnText: {
      color: '#ffffff',
      fontWeight: 'bold',
      fontSize: 12
    },

    // TOP SECTION
    topSection: {
      flexDirection: isDesktop ? 'row' : 'column',
      gap: isDesktop ? 16 : 4,
      marginBottom: isDesktop ? 16 : 3
    },
    previousInningsBanner: {
      backgroundColor: '#fef3c7',
      borderColor: '#fde68a',
      borderWidth: 1,
      borderRadius: 6,
      paddingVertical: 2,
      paddingHorizontal: 6,
      marginBottom: isDesktop ? 8 : 2,
      alignSelf: 'center'
    },
    previousInningsText: {
      fontSize: isDesktop ? 12 : 10.5,
      color: '#92400e',
      fontWeight: '600'
    },
    previousInningsBold: {
      fontWeight: 'bold',
      color: '#b45309'
    },
    scoreBoardCard: {
      flex: isDesktop ? 1 : undefined,
      backgroundColor: '#ffffff',
      paddingVertical: isDesktop ? 20 : 4,
      paddingHorizontal: isDesktop ? 20 : 8,
      borderRadius: isDesktop ? 12 : 8,
      borderWidth: 1.5,
      borderColor: '#fde68a',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#d97706',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 5,
      elevation: 2
    },
    battingTeam: {
      color: '#005960',
      fontSize: isDesktop ? 13 : 10,
      fontWeight: 'bold',
      marginBottom: isDesktop ? 6 : 1,
      textTransform: 'uppercase'
    },
    scoreRow: { flexDirection: 'row', alignItems: 'baseline' },
    scoreText: { color: '#0f172a', fontSize: isDesktop ? 48 : 23, fontWeight: 'bold' },
    oversText: {
      color: '#64748b',
      fontSize: isDesktop ? 20 : 13.5,
      marginLeft: 6,
      fontWeight: '600'
    },
    rrText: { color: '#475569', fontSize: isDesktop ? 13 : 9.5, marginTop: isDesktop ? 6 : 1, fontWeight: '600' },

    playersContainer: {
      flex: isDesktop ? 1.5 : undefined,
      gap: isDesktop ? 16 : 4,
      justifyContent: 'space-between'
    },
    playerCard: {
      backgroundColor: '#ffffff',
      paddingVertical: isDesktop ? 16 : 4,
      paddingHorizontal: isDesktop ? 16 : 8,
      borderRadius: isDesktop ? 12 : 8,
      borderWidth: 1.5,
      borderColor: '#fde68a',
      flex: isDesktop ? 1 : undefined,
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 4,
      elevation: 2
    },
    playerRole: {
      color: '#64748b',
      fontSize: isDesktop ? 11 : 9,
      fontWeight: 'bold',
      marginBottom: isDesktop ? 10 : 1,
      letterSpacing: 1
    },
    playerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: isDesktop ? 6 : 1
    },
    playerName: { color: '#1e293b', fontSize: isDesktop ? 14 : 11.5, fontWeight: '600' },
    striker: { fontWeight: 'bold', color: '#b45309' },
    playerStats: { color: '#1e293b', fontSize: isDesktop ? 14 : 11.5, fontWeight: 'bold' },
    changeBowlerHeaderBtn: {
      backgroundColor: '#e6f4f1',
      borderWidth: 1,
      borderColor: '#005960',
      borderRadius: 14,
      paddingHorizontal: 8,
      paddingVertical: 2
    },
    changeBowlerHeaderBtnText: {
      color: '#005960',
      fontSize: 9.5,
      fontWeight: '800'
    },
    injurySubPill: {
      backgroundColor: '#fef2f2',
      borderWidth: 1,
      borderColor: '#fca5a5',
      borderRadius: 12,
      paddingHorizontal: 7,
      paddingVertical: 2
    },
    injurySubPillText: {
      color: '#b91c1c',
      fontSize: 9.5,
      fontWeight: '800'
    },
    midOverCleanBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#fef3c7',
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 7,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: '#fde68a'
    },
    midOverCleanBadgeIcon: {
      fontSize: 14,
      marginRight: 6
    },
    midOverCleanBadgeText: {
      fontSize: 12,
      fontWeight: '600',
      color: '#92400e'
    },
    situationDropdownTrigger: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#cbd5e1',
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    situationDropdownTriggerOpen: {
      borderColor: '#005960',
      backgroundColor: '#f0fdfa'
    },
    situationDropdownTriggerText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: '#1e293b'
    },
    situationDropdownMenu: {
      backgroundColor: '#ffffff',
      borderWidth: 1,
      borderColor: '#e2e8f0',
      borderRadius: 8,
      marginTop: 4,
      marginBottom: 6,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.1,
      shadowRadius: 5,
      elevation: 4,
      zIndex: 100
    },
    situationDropdownItem: {
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderBottomWidth: 1,
      borderBottomColor: '#f1f5f9'
    },
    situationDropdownItemSelected: {
      backgroundColor: '#f0fdfa'
    },
    situationDropdownItemText: {
      fontSize: 12,
      color: '#334155',
      fontWeight: '500'
    },
    situationDropdownItemTextSelected: {
      color: '#005960',
      fontWeight: '700'
    },
    situationCustomInput: {
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#cbd5e1',
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      fontSize: 12,
      color: '#0f172a'
    },

    // AI COMMENTARY CARD
    commentaryCard: {
      backgroundColor: 'rgba(254, 243, 199, 0.75)',
      borderWidth: 1,
      borderColor: '#fde68a',
      borderRadius: 8,
      padding: 12,
      marginBottom: 16,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 3,
      elevation: 2
    },
    commentaryHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 4
    },
    commentaryTag: {
      fontSize: 10,
      fontWeight: '800',
      color: '#b45309',
      letterSpacing: 0.5
    },
    commentaryPosition: {
      fontSize: 11,
      fontWeight: '700',
      color: '#92400e',
      backgroundColor: '#fef3c7',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4
    },
    commentaryText: {
      fontSize: 13,
      color: '#78350f',
      fontWeight: '500',
      lineHeight: 18
    },

    // BOTTOM SECTION
    controlsSection: {
      flex: 1,
      backgroundColor: '#ffffff',
      borderRadius: isDesktop ? 12 : 8,
      padding: isDesktop ? 20 : 6,
      borderWidth: 1.5,
      borderColor: '#fde68a',
      justifyContent: 'space-between',
      shadowColor: '#d97706',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 6,
      elevation: 3,
      width: '100%',
      maxWidth: '100%',
      alignSelf: 'center'
    },
    controlPanel: { flex: 1, justifyContent: 'center' },
    sectionTitle: {
      color: '#64748b',
      fontSize: 11,
      fontWeight: 'bold',
      marginBottom: 10,
      letterSpacing: 1
    },
    controlsGrid: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 16,
      flexWrap: 'wrap'
    },

    scoreBtn: {
      flex: 1,
      minWidth: 44,
      height: 52,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5
    },
    scoreBtnNormal: {
      backgroundColor: '#ffffff',
      borderColor: '#cbd5e1',
      borderWidth: 1.5,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 2
    },
    scoreBtnDot: {
      backgroundColor: '#f8fafc',
      borderColor: '#94a3b8',
      borderWidth: 1.5,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 2
    },
    scoreBtnFour: {
      backgroundColor: '#fef3c7',
      borderColor: '#f59e0b',
      borderWidth: 2,
      shadowColor: '#d4af37',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 3,
      elevation: 3
    },
    scoreBtnSix: {
      backgroundColor: '#fff7ed',
      borderColor: '#ea580c',
      borderWidth: 2,
      shadowColor: '#ea580c',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 3,
      elevation: 3
    },
    wicketBtn: {
      backgroundColor: '#dc2626',
      borderColor: '#b91c1c',
      borderWidth: 1.5,
      shadowColor: '#dc2626',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 3,
      elevation: 3
    },

    scoreBtnText: { fontSize: 20, fontWeight: '900' },
    scoreBtnTextNormal: { color: '#0f172a', fontWeight: '900', fontSize: 22 },
    scoreBtnTextDot: { color: '#475569', fontWeight: '900', fontSize: 22 },
    scoreBtnTextBoundary: { color: '#b45309', fontWeight: '900', fontSize: 22 },
    scoreBtnTextSix: { color: '#c2410c', fontWeight: '900', fontSize: 22 },
    wicketBtnText: { color: '#ffffff', fontWeight: '900', fontSize: 15, letterSpacing: 0.5 },

    extrasGrid: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 16,
      flexWrap: 'wrap'
    },
    extraBtn: {
      flex: 1,
      minWidth: 70,
      minHeight: 44,
      height: 44,
      borderRadius: 6,
      backgroundColor: '#f1f5f9',
      borderWidth: 1,
      borderColor: '#cbd5e1',
      alignItems: 'center',
      justifyContent: 'center'
    },
    extraBtnText: { fontSize: 13, fontWeight: '600', color: '#334155' },

    fieldingChipsScroll: { gap: 8, paddingBottom: 16 },
    fieldingChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      backgroundColor: '#f1f5f9',
      borderWidth: 1,
      borderColor: '#cbd5e1'
    },
    fieldingChipActive: {
      backgroundColor: '#fef3c7',
      borderColor: '#f59e0b'
    },
    fieldingChipText: { fontSize: 12, color: '#475569', fontWeight: '500' },
    fieldingChipTextActive: { color: '#92400e', fontWeight: 'bold' },

    actionPanel: {
      flexDirection: 'row',
      gap: isDesktop ? 10 : 4,
      marginTop: isDesktop ? 10 : 4,
      flexWrap: isDesktop ? 'wrap' : 'nowrap'
    },
    actionBtn: {
      flex: 1,
      minWidth: isDesktop ? 120 : 0,
      minHeight: isDesktop ? 44 : 36,
      height: isDesktop ? 44 : 36,
      paddingHorizontal: 4,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center'
    },
    undoBtn: { backgroundColor: '#475569' },
    actionBtnText: { fontSize: isDesktop ? 13 : 10, fontWeight: 'bold', textAlign: 'center' },
    scorecardBtn: {
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#cbd5e1'
    },
    scorecardBtnText: { fontSize: isDesktop ? 13 : 10, fontWeight: 'bold', color: '#334155', textAlign: 'center' },
    endBtn: { backgroundColor: '#dc2626' },
    endBtnText: { fontSize: isDesktop ? 13 : 10.5, fontWeight: 'bold', color: '#ffffff', textAlign: 'center' },

    btnDisabled: { opacity: 0.45 },

    // MODAL COMMON
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.65)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 16
    },
    modalScrollOverlay: {
      flexGrow: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.65)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: 32,
      paddingHorizontal: 16
    },
    modalContent: {
      backgroundColor: '#ffffff',
      borderRadius: 8,
      padding: 24,
      width: '100%',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 10,
      elevation: 6
    },
    modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
    modalMessage: { fontSize: 14, color: '#64748b', marginTop: 8 },
    modalStatsBox: {
      backgroundColor: '#f8fafc',
      padding: 12,
      borderRadius: 6,
      marginVertical: 16,
      borderWidth: 1,
      borderColor: '#e2e8f0'
    },
    modalStatsText: { fontSize: 14, fontWeight: '600', color: '#334155' },
    modalActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 12,
      marginTop: 8
    },
    modalCancelBtn: {
      paddingVertical: 10,
      paddingHorizontal: 16,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: '#cbd5e1'
    },
    modalCancelText: { color: '#64748b', fontWeight: 'bold', fontSize: 13 },
    modalConfirmBtn: {
      backgroundColor: '#b45309',
      paddingVertical: 10,
      paddingHorizontal: 18,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center'
    },
    modalConfirmText: { color: '#ffffff', fontWeight: 'bold', fontSize: 13 },

    // END INNINGS MODAL STYLES (CENTERED ARTWORK + TEAM INFO)
    endInningsModalCard: {
      backgroundColor: '#ffffff',
      borderRadius: 16,
      padding: isDesktop ? 24 : 18,
      width: '100%',
      maxWidth: 520,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.3,
      shadowRadius: 20,
      elevation: 12,
      borderWidth: 1,
      borderColor: '#e2e8f0'
    },
    endInningsHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 12
    },
    endInningsBadge: {
      alignSelf: 'flex-start',
      backgroundColor: '#fef3c7',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 4,
      marginBottom: 4,
      borderWidth: 1,
      borderColor: '#fde68a'
    },
    endInningsBadgeText: {
      fontSize: 10,
      fontWeight: '800',
      color: '#92400e',
      letterSpacing: 0.5
    },
    endInningsTitle: {
      fontSize: isDesktop ? 20 : 18,
      fontWeight: '800',
      color: '#0f172a'
    },
    endInningsCloseBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: '#f1f5f9',
      alignItems: 'center',
      justifyContent: 'center'
    },
    endInningsCloseBtnText: {
      fontSize: 15,
      fontWeight: 'bold',
      color: '#64748b'
    },
    endInningsArtworkContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#0a192f',
      borderRadius: 14,
      paddingVertical: 14,
      paddingHorizontal: 16,
      marginBottom: 16,
      position: 'relative',
      borderWidth: 1.5,
      borderColor: '#f59e0b40',
      shadowColor: '#f59e0b',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 8
    },
    endInningsImage: {
      width: '100%',
      height: isDesktop ? 160 : 130,
      maxWidth: 380
    },
    endInningsInningsTag: {
      position: 'absolute',
      bottom: 8,
      backgroundColor: 'rgba(15, 23, 42, 0.85)',
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: '#f59e0b80'
    },
    endInningsInningsTagText: {
      color: '#fbbf24',
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.8
    },
    endInningsTeamCard: {
      backgroundColor: '#f8fafc',
      borderRadius: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: '#e2e8f0',
      marginBottom: 14
    },
    endInningsTeamRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingBottom: 10,
      borderBottomWidth: 1,
      borderBottomColor: '#e2e8f0'
    },
    endInningsTeamRole: {
      fontSize: 11,
      fontWeight: '700',
      color: '#64748b',
      letterSpacing: 0.6
    },
    endInningsTeamName: {
      fontSize: isDesktop ? 18 : 16,
      fontWeight: '800',
      color: '#0f172a',
      marginTop: 2
    },
    endInningsScoreBadge: {
      alignItems: 'flex-end'
    },
    endInningsScoreNumber: {
      fontSize: isDesktop ? 26 : 22,
      fontWeight: '900',
      color: '#b45309'
    },
    endInningsOversText: {
      fontSize: 12,
      fontWeight: '600',
      color: '#64748b'
    },
    endInningsStatsGrid: {
      flexDirection: isDesktop ? 'row' : 'column',
      alignItems: isDesktop ? 'center' : 'flex-start',
      justifyContent: 'space-between',
      paddingTop: 10,
      gap: 8
    },
    endInningsStatCol: {
      flex: 1
    },
    endInningsStatDivider: {
      width: isDesktop ? 1 : '100%',
      height: isDesktop ? 30 : 1,
      backgroundColor: '#e2e8f0'
    },
    endInningsStatLabel: {
      fontSize: 11,
      color: '#64748b',
      fontWeight: '600'
    },
    endInningsStatValue: {
      fontSize: 13,
      fontWeight: '700',
      color: '#1e293b',
      marginTop: 2
    },
    endInningsConfirmBox: {
      backgroundColor: '#fef2f2',
      borderRadius: 8,
      padding: 12,
      borderLeftWidth: 4,
      borderLeftColor: '#ef4444',
      marginBottom: 16
    },
    endInningsConfirmQuestion: {
      fontSize: 14,
      fontWeight: '700',
      color: '#991b1b'
    },
    endInningsConfirmSub: {
      fontSize: 12,
      color: '#b91c1c',
      marginTop: 2
    },
    endInningsActionsRow: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
      gap: 12
    },
    endInningsCancelBtn: {
      paddingVertical: 10,
      paddingHorizontal: 18,
      borderRadius: 8,
      borderWidth: 1.5,
      borderColor: '#cbd5e1',
      backgroundColor: '#ffffff'
    },
    endInningsCancelText: {
      color: '#475569',
      fontWeight: '700',
      fontSize: 14
    },
    endInningsConfirmSubmitBtn: {
      backgroundColor: '#b45309',
      paddingVertical: 11,
      paddingHorizontal: 22,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#b45309',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
      elevation: 4
    },
    endInningsConfirmSubmitText: {
      color: '#ffffff',
      fontWeight: '800',
      fontSize: 14
    },
    inningsBreakImgWrapper: {
      width: 80,
      height: 56,
      borderRadius: 8,
      backgroundColor: '#0a192f',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: '#f59e0b50'
    },
    inningsBreakThumbnail: {
      width: '95%',
      height: '95%'
    },
    inningsBreakTeam: {
      fontSize: 15,
      fontWeight: '800',
      color: '#92400e',
      marginTop: 2
    },

    // PENALTY MODAL ENHANCED STYLES
    penaltyTeamRow: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 6,
      marginBottom: 10
    },
    penaltyTeamCard: {
      flex: 1,
      padding: 10,
      borderRadius: 8,
      borderWidth: 1.5,
      borderColor: '#e2e8f0',
      backgroundColor: '#f8fafc',
      alignItems: 'center'
    },
    penaltyTeamCardActive: {
      borderColor: '#d97706',
      backgroundColor: '#fffbeb'
    },
    penaltyTeamRoleBadge: {
      fontSize: 10,
      fontWeight: '800',
      color: '#64748b',
      textTransform: 'uppercase',
      letterSpacing: 0.5
    },
    penaltyTeamRoleBadgeActive: {
      color: '#b45309'
    },
    penaltyTeamName: {
      fontSize: 13,
      fontWeight: '800',
      color: '#1e293b',
      marginTop: 2,
      textAlign: 'center'
    },
    penaltyTeamNameActive: {
      color: '#92400e'
    },
    penaltyDropdownTrigger: {
      backgroundColor: '#f8fafc',
      borderWidth: 1.5,
      borderColor: '#cbd5e1',
      borderRadius: 8,
      paddingVertical: 10,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 4
    },
    penaltyDropdownTriggerActive: {
      borderColor: '#d97706',
      backgroundColor: '#fffbeb'
    },
    penaltyDropdownText: {
      fontSize: 13,
      fontWeight: '600',
      color: '#1e293b',
      flex: 1,
      marginRight: 8
    },
    penaltyDropdownArrow: {
      fontSize: 12,
      color: '#b45309',
      fontWeight: 'bold'
    },
    penaltyDropdownMenu: {
      backgroundColor: '#ffffff',
      borderWidth: 1.5,
      borderColor: '#d97706',
      borderRadius: 8,
      marginTop: 6,
      maxHeight: 180,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 8,
      elevation: 5
    },
    penaltyDropdownItem: {
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderBottomWidth: 1,
      borderBottomColor: '#f1f5f9',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between'
    },
    penaltyDropdownItemActive: {
      backgroundColor: '#fef3c7'
    },
    penaltyDropdownItemText: {
      fontSize: 12,
      color: '#334155',
      flex: 1
    },
    penaltyDropdownItemTextActive: {
      fontWeight: 'bold',
      color: '#92400e'
    },
    penaltyInboxNoticeBox: {
      backgroundColor: '#eff6ff',
      borderRadius: 8,
      borderWidth: 1,
      borderColor: '#bfdbfe',
      padding: 10,
      marginTop: 12,
      marginBottom: 6
    },
    penaltyInboxNoticeTitle: {
      fontSize: 11,
      fontWeight: '800',
      color: '#1e40af',
      marginBottom: 2
    },
    penaltyInboxNoticeText: {
      fontSize: 11,
      color: '#1d4ed8',
      lineHeight: 16
    },

    // BOWLER MODAL STYLES
    bowlerModalHeader: { marginBottom: 14 },
    bowlerBadgeTag: {
      alignSelf: 'flex-start',
      backgroundColor: '#fef3c7',
      borderColor: '#f59e0b',
      borderWidth: 1,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 4,
      marginBottom: 6
    },
    bowlerBadgeTagText: {
      color: '#b45309',
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.5
    },
    bowlerModalTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
    bowlerModalSub: { fontSize: 12, color: '#64748b', marginTop: 4 },
    prevBowlerBanner: {
      backgroundColor: '#f1f5f9',
      borderRadius: 6,
      padding: 10,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: '#e2e8f0'
    },
    prevBowlerBannerLabel: {
      fontSize: 10,
      fontWeight: '800',
      color: '#64748b',
      letterSpacing: 0.5
    },
    prevBowlerBannerName: {
      fontSize: 14,
      fontWeight: 'bold',
      color: '#0f172a',
      marginTop: 2
    },
    prevBowlerBannerNote: {
      fontSize: 11,
      color: '#dc2626',
      marginTop: 2,
      fontWeight: '500'
    },
    errorAlertBox: {
      backgroundColor: '#fef2f2',
      borderWidth: 1,
      borderColor: '#fca5a5',
      borderRadius: 6,
      padding: 8,
      marginBottom: 10
    },
    errorAlertText: { color: '#b91c1c', fontSize: 12, fontWeight: '600' },
    selectLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: '#64748b',
      letterSpacing: 0.5,
      marginBottom: 8
    },
    bowlerOption: {
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#e2e8f0',
      borderRadius: 6,
      padding: 10,
      marginBottom: 8,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between'
    },
    bowlerOptionSelected: {
      borderColor: '#b45309',
      backgroundColor: '#fffbeb'
    },
    bowlerOptionDisabled: {
      backgroundColor: '#f1f5f9',
      borderColor: '#e2e8f0',
      opacity: 0.55
    },
    radioDot: {
      width: 14,
      height: 14,
      borderRadius: 7,
      borderWidth: 2,
      borderColor: '#94a3b8',
      marginRight: 6
    },
    radioDotSelected: {
      borderColor: '#b45309',
      backgroundColor: '#b45309'
    },
    radioDotDisabled: {
      borderColor: '#cbd5e1',
      backgroundColor: '#e2e8f0'
    },
    bowlerOptionName: { fontSize: 13, fontWeight: '700', color: '#1e293b' },
    bowlerOptionNameDisabled: { color: '#94a3b8' },
    bowlerRoleBadge: {
      fontSize: 10,
      fontWeight: '700',
      color: '#64748b',
      backgroundColor: '#e2e8f0',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 3
    },
    bowlerStatsRow: { marginTop: 3, marginLeft: 20 },
    bowlerStatsText: { fontSize: 11, color: '#64748b' },
    ineligibleBadge: {
      backgroundColor: '#fee2e2',
      paddingHorizontal: 6,
      paddingVertical: 3,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: '#fca5a5'
    },
    ineligibleBadgeText: { fontSize: 10, fontWeight: '700', color: '#dc2626' },

    // WICKET MODAL
    wicketModalHeader: { marginBottom: 12 },
    wicketModalTitle: { fontSize: 18, fontWeight: 'bold', color: '#b45309' },
    wicketModalSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
    batterOption: {
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#e2e8f0',
      borderRadius: 6,
      padding: 10,
      marginBottom: 6,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between'
    },
    batterOptionSelected: {
      borderColor: '#b45309',
      backgroundColor: '#fffbeb'
    },
    batterOptionName: { fontSize: 13, fontWeight: '600', color: '#1e293b' },
    batterOptionNameSelected: { color: '#b45309', fontWeight: 'bold' },
    batterOptionRole: { fontSize: 11, color: '#64748b' },
    customNameInput: {
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#cbd5e1',
      borderRadius: 6,
      padding: 10,
      fontSize: 13,
      color: '#1e293b'
    },
    customNameInputActive: {
      borderColor: '#b45309',
      backgroundColor: '#fffbeb'
    },
    searchBarWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#f1f5f9',
      borderWidth: 1,
      borderColor: '#cbd5e1',
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 7,
      marginBottom: 8
    },
    searchBarIcon: {
      fontSize: 13,
      marginRight: 6
    },
    searchBarInput: {
      flex: 1,
      fontSize: 13,
      color: '#1e293b',
      padding: 0
    },
    searchClearBtn: {
      paddingHorizontal: 6,
      paddingVertical: 2
    },
    searchClearBtnText: {
      fontSize: 12,
      color: '#64748b',
      fontWeight: 'bold'
    },
    squadScrollView: {
      maxHeight: 180,
      marginBottom: 6
    },
    emptySquadBox: {
      backgroundColor: '#f8fafc',
      padding: 14,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: '#e2e8f0',
      marginBottom: 8,
      alignItems: 'center'
    },
    emptySquadText: {
      fontSize: 12,
      color: '#64748b',
      textAlign: 'center',
      lineHeight: 18
    },
    manualEntryWrapper: {
      marginTop: 4,
      marginBottom: 6
    },
    manualDivider: {
      flexDirection: 'row',
      alignItems: 'center',
      marginVertical: 8
    },
    manualDividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: '#e2e8f0'
    },
    manualDividerText: {
      fontSize: 10,
      fontWeight: '800',
      color: '#94a3b8',
      marginHorizontal: 8,
      letterSpacing: 0.5
    },
    manualConfirmedHint: {
      fontSize: 11,
      color: '#b45309',
      marginTop: 4,
      marginLeft: 2
    },
    previewNextBatterText: {
      fontSize: 12,
      color: '#475569',
      marginTop: 4,
      borderTopWidth: 1,
      borderTopColor: '#e2e8f0',
      paddingTop: 4
    },
    // Enhanced Scorer Page Styles
    sectionTitleRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 10
    },
    customRunsBadgeBtn: {
      backgroundColor: '#fef3c7',
      borderColor: '#f59e0b',
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 6
    },
    customRunsBadgeText: {
      color: '#b45309',
      fontSize: 11,
      fontWeight: 'bold'
    },
    scoreBtnFive: {
      backgroundColor: '#fef3c7',
      borderColor: '#fcd34d'
    },
    scoreBtnTextFive: {
      color: '#b45309'
    },
    lastWicketChip: {
      backgroundColor: '#fee2e2',
      borderWidth: 1,
      borderColor: '#fca5a5',
      borderRadius: 6,
      padding: 6,
      marginTop: 8
    },
    lastWicketTag: {
      fontSize: 9,
      fontWeight: '800',
      color: '#b91c1c',
      letterSpacing: 0.5
    },
    lastWicketText: {
      fontSize: 11,
      fontWeight: 'bold',
      color: '#991b1b',
      marginTop: 2
    },
    customRunChipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 8
    },
    customRunChip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 6,
      backgroundColor: '#f1f5f9',
      borderWidth: 1,
      borderColor: '#cbd5e1'
    },
    customRunChipActive: {
      backgroundColor: '#b45309',
      borderColor: '#92400e'
    },
    customRunChipText: {
      fontSize: 13,
      fontWeight: 'bold',
      color: '#334155'
    },
    customRunChipTextActive: {
      color: '#ffffff'
    },
    fieldSubLabel: {
      fontSize: 10,
      fontWeight: '700',
      color: '#64748b',
      marginBottom: 4
    },
    categoryGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 10
    },
    categoryOption: {
      width: '48%',
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#e2e8f0',
      borderRadius: 6,
      padding: 8
    },
    categoryOptionActive: {
      backgroundColor: '#fffbeb',
      borderColor: '#b45309'
    },
    categoryOptionText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#1e293b'
    },
    categoryOptionTextActive: {
      color: '#b45309'
    },
    categoryOptionDesc: {
      fontSize: 10,
      color: '#64748b',
      marginTop: 2
    },
    previewBox: {
      backgroundColor: '#f8fafc',
      borderRadius: 6,
      padding: 10,
      borderWidth: 1,
      borderColor: '#e2e8f0',
      marginVertical: 8
    },
    previewBoxLabel: {
      fontSize: 10,
      fontWeight: '800',
      color: '#64748b',
      letterSpacing: 0.5
    },
    previewBoxText: {
      fontSize: 13,
      fontWeight: 'bold',
      color: '#0f172a',
      marginTop: 2
    },
    modalTopHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8
    },
    redCloseBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: '#fee2e2',
      borderWidth: 1.5,
      borderColor: '#ef4444',
      alignItems: 'center',
      justifyContent: 'center'
    },
    redCloseBtnText: {
      fontSize: 15,
      fontWeight: 'bold',
      color: '#dc2626',
      lineHeight: 18,
      textAlign: 'center'
    },
    wicketBadgeTag: {
      alignSelf: 'flex-start',
      backgroundColor: '#fee2e2',
      borderWidth: 1,
      borderColor: '#fca5a5',
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 4
    },
    wicketBadgeTagText: {
      fontSize: 10,
      fontWeight: '800',
      color: '#dc2626',
      letterSpacing: 0.5
    },
    outBatterToggleRow: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 12
    },
    outBatterBtn: {
      flex: 1,
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#e2e8f0',
      borderRadius: 8,
      padding: 10
    },
    outBatterBtnActive: {
      backgroundColor: '#fee2e2',
      borderColor: '#dc2626'
    },
    outBatterRole: {
      fontSize: 10,
      fontWeight: '800',
      color: '#64748b',
      letterSpacing: 0.5
    },
    outBatterRoleActive: {
      color: '#dc2626'
    },
    outBatterName: {
      fontSize: 13,
      fontWeight: 'bold',
      color: '#1e293b',
      marginTop: 2
    },
    outBatterNameActive: {
      color: '#7f1d1d'
    },
    outBatterStats: {
      fontSize: 11,
      color: '#64748b',
      marginTop: 2
    },
    dismissalGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 12
    },
    dismissalChip: {
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 6,
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#e2e8f0',
      minWidth: '31%'
    },
    dismissalChipActive: {
      backgroundColor: '#fee2e2',
      borderColor: '#dc2626'
    },
    dismissalChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#1e293b'
    },
    dismissalChipTextActive: {
      color: '#dc2626'
    },
    dismissalChipSub: {
      fontSize: 9,
      color: '#64748b',
      marginTop: 2
    },
    dismissalChipSubActive: {
      color: '#991b1b'
    },
    fielderDropdownTrigger: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: '#f8fafc',
      borderWidth: 1.5,
      borderColor: '#cbd5e1',
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10
    },
    fielderDropdownTriggerOpen: {
      borderColor: '#b45309',
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0
    },
    fielderDropdownTriggerCustom: {
      backgroundColor: '#fffbeb',
      borderColor: '#b45309'
    },
    fielderDropdownIcon: {
      fontSize: 15,
      marginRight: 8
    },
    fielderDropdownTriggerText: {
      fontSize: 13,
      fontWeight: '600',
      color: '#64748b',
      flex: 1
    },
    fielderDropdownTriggerTextSelected: {
      color: '#1e293b',
      fontWeight: 'bold'
    },
    fielderDropdownArrow: {
      fontSize: 12,
      color: '#64748b',
      fontWeight: 'bold',
      marginLeft: 8
    },
    fielderDropdownMenu: {
      backgroundColor: '#ffffff',
      borderWidth: 1.5,
      borderTopWidth: 0,
      borderColor: '#b45309',
      borderBottomLeftRadius: 8,
      borderBottomRightRadius: 8,
      padding: 8
    },
    dropdownSearchWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#f1f5f9',
      borderWidth: 1,
      borderColor: '#cbd5e1',
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 5,
      marginBottom: 6
    },
    dropdownSearchIcon: {
      fontSize: 12,
      marginRight: 6
    },
    dropdownSearchInput: {
      flex: 1,
      fontSize: 12,
      color: '#1e293b',
      padding: 0
    },
    fielderDropdownScroll: {
      maxHeight: 160
    },
    fielderDropdownItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 6,
      marginBottom: 4,
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#e2e8f0'
    },
    fielderDropdownItemSelected: {
      backgroundColor: '#fffbeb',
      borderColor: '#b45309'
    },
    fielderDropdownItemName: {
      fontSize: 13,
      fontWeight: '600',
      color: '#1e293b'
    },
    fielderDropdownItemNameSelected: {
      fontWeight: 'bold',
      color: '#b45309'
    },
    fielderDropdownItemRole: {
      fontSize: 10,
      fontWeight: '700',
      color: '#64748b',
      backgroundColor: '#e2e8f0',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4
    },
    dropdownSectionHeader: {
      paddingVertical: 5,
      paddingHorizontal: 8,
      marginTop: 4,
      marginBottom: 4,
      borderRadius: 4,
      backgroundColor: '#f1f5f9',
      borderLeftWidth: 3,
      borderLeftColor: '#0f172a'
    },
    dropdownSectionHeaderSub: {
      marginTop: 8,
      backgroundColor: '#eff6ff',
      borderLeftColor: '#2563eb'
    },
    dropdownSectionHeaderText: {
      fontSize: 10,
      fontWeight: '800',
      color: '#334155',
      letterSpacing: 0.6
    },
    dropdownSectionHeaderSubText: {
      color: '#1d4ed8'
    },
    fielderDropdownItemSub: {
      backgroundColor: '#f8fafc',
      borderColor: '#bfdbfe'
    },
    subRoleBadge: {
      backgroundColor: '#dbeafe',
      borderWidth: 1,
      borderColor: '#93c5fd',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4
    },
    subRoleBadgeText: {
      fontSize: 10,
      fontWeight: '800',
      color: '#1d4ed8'
    },
    dropdownEmptyBox: {
      padding: 12,
      alignItems: 'center'
    },
    dropdownEmptyText: {
      fontSize: 12,
      color: '#94a3b8',
      textAlign: 'center'
    },
    allOutBanner: {
      backgroundColor: '#fef2f2',
      padding: 10,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: '#fca5a5'
    },
    allOutBannerText: {
      fontSize: 12,
      fontWeight: 'bold',
      color: '#b91c1c'
    },
    dismissalSummaryCard: {
      backgroundColor: '#f8fafc',
      borderWidth: 1.5,
      borderColor: '#e2e8f0',
      borderRadius: 8,
      padding: 12,
      marginBottom: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between'
    },
    dismissalSummaryLabel: {
      fontSize: 10,
      fontWeight: '800',
      color: '#64748b',
      letterSpacing: 0.5
    },
    dismissalSummaryText: {
      fontSize: 14,
      fontWeight: 'bold',
      color: '#0f172a',
      marginTop: 2
    },
    changeDismissalBtn: {
      backgroundColor: '#fee2e2',
      borderWidth: 1,
      borderColor: '#fca5a5',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 6
    },
    changeDismissalBtnText: {
      fontSize: 11,
      fontWeight: 'bold',
      color: '#dc2626'
    },
    requiredBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: '#fca5a5',
      backgroundColor: '#fee2e2'
    },
    requiredBadgeText: {
      fontSize: 10,
      fontWeight: '800',
      color: '#dc2626',
      letterSpacing: 0.5
    },
    fielderDropdownTriggerRequired: {
      borderColor: '#f87171',
      backgroundColor: '#fffaf0'
    },
    fielderDropdownTriggerTextPlaceholder: {
      color: '#dc2626',
      fontWeight: '600'
    },
    battersCardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 6
    },
    swapStrikeBtn: {
      backgroundColor: '#f1f5f9',
      borderColor: '#cbd5e1',
      borderWidth: 1,
      borderRadius: 4,
      paddingHorizontal: 8,
      paddingVertical: 2
    },
    swapStrikeBtnText: {
      fontSize: 10,
      fontWeight: '700',
      color: '#475569'
    },
    playerRowTappable: {
      paddingVertical: 6,
      paddingHorizontal: 6,
      borderRadius: 6,
      backgroundColor: '#f8fafc',
      marginVertical: 2,
      borderWidth: 1,
      borderColor: '#f1f5f9'
    },
    changeBatterBadge: {
      backgroundColor: '#fef3c7',
      borderColor: '#fde68a',
      borderWidth: 1,
      borderRadius: 4,
      paddingHorizontal: 6,
      paddingVertical: 1
    },
    changeBatterBadgeText: {
      fontSize: 9,
      fontWeight: 'bold',
      color: '#b45309'
    },
    quickReasonsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 6
    },
    quickReasonChip: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 14,
      backgroundColor: '#f1f5f9',
      borderWidth: 1,
      borderColor: '#cbd5e1'
    },
    quickReasonChipActive: {
      backgroundColor: '#fef3c7',
      borderColor: '#f59e0b'
    },
    quickReasonChipText: {
      fontSize: 11,
      color: '#475569',
      fontWeight: '500'
    },
    quickReasonChipTextActive: {
      color: '#92400e',
      fontWeight: 'bold'
    },
    // --- SCORER SIDE OPTIONS DRAWER STYLES ---
    optionsMenuBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#0f172a',
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: '#334155',
      marginRight: 8,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.15,
      shadowRadius: 2,
      elevation: 2
    },
    optionsMenuIcon: {
      fontSize: 16,
      color: '#fbbf24',
      marginRight: 6,
      fontWeight: 'bold'
    },
    optionsMenuText: {
      fontSize: 12,
      fontWeight: '800',
      color: '#f8fafc',
      letterSpacing: 0.8
    },
    drawerOverlay: {
      flex: 1,
      flexDirection: 'row',
      backgroundColor: 'rgba(0,0,0,0.65)'
    },
    drawerBackdrop: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0
    },
    drawerContainer: {
      width: 330,
      maxWidth: '88%',
      height: '100%',
      backgroundColor: '#ffffff',
      borderRightWidth: 2,
      borderRightColor: '#fde68a',
      paddingTop: Platform.OS === 'ios' ? 44 : 16,
      paddingHorizontal: 14,
      paddingBottom: 20,
      shadowColor: '#d4af37',
      shadowOffset: { width: 4, height: 0 },
      shadowOpacity: 0.15,
      shadowRadius: 10,
      elevation: 12
    },
    drawerHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: 12,
      backgroundColor: '#fffbeb',
      borderWidth: 1.5,
      borderColor: '#fde68a',
      borderRadius: 10,
      marginBottom: 12
    },
    drawerTitle: {
      fontSize: 15,
      fontWeight: '900',
      color: '#92400e',
      letterSpacing: 0.5
    },
    drawerSubtitle: {
      fontSize: 11.5,
      color: '#b45309',
      marginTop: 2,
      fontWeight: '700'
    },
    drawerCloseBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: '#fef3c7',
      borderWidth: 1,
      borderColor: '#fde68a',
      alignItems: 'center',
      justifyContent: 'center'
    },
    drawerCloseText: {
      fontSize: 14,
      fontWeight: 'bold',
      color: '#92400e'
    },
    drawerMenuScroll: {
      flex: 1
    },
    drawerMenuItem: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#ffffff',
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 10,
      marginBottom: 9,
      borderWidth: 1.5,
      borderColor: '#fde68a',
      shadowColor: '#d4af37',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 4,
      elevation: 2
    },
    drawerExitMenuItem: {
      backgroundColor: '#fef2f2',
      borderColor: '#fca5a5',
      marginTop: 6
    },
    drawerMenuIconBox: {
      width: 42,
      height: 42,
      borderRadius: 10,
      backgroundColor: '#fffbeb',
      borderWidth: 1,
      borderColor: '#fde68a',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12
    },
    drawerMenuIconText: {
      fontSize: 22
    },
    drawerMenuTextBox: {
      flex: 1
    },
    drawerMenuLabel: {
      fontSize: 13.5,
      fontWeight: '800',
      color: '#0f172a'
    },
    drawerMenuDesc: {
      fontSize: 10.5,
      color: '#64748b',
      marginTop: 2,
      fontWeight: '500'
    },
    drawerMenuChevron: {
      fontSize: 20,
      fontWeight: 'bold',
      color: '#d97706',
      marginLeft: 6
    },

    // --- WI-FI CONNECTIVITY BADGE (Header) ---
    wifiBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 20,
      borderWidth: 1,
      marginRight: 8
    },
    wifiBadgeOnline: {
      backgroundColor: '#f0fdf4',
      borderColor: '#86efac'
    },
    wifiBadgeOffline: {
      backgroundColor: '#fef2f2',
      borderColor: '#fca5a5'
    },
    wifiIcon: {
      fontSize: 13,
      marginRight: 4
    },
    wifiDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      marginRight: 5
    },
    wifiDotGreen: {
      backgroundColor: '#22c55e'
    },
    wifiDotRed: {
      backgroundColor: '#ef4444'
    },
    wifiText: {
      fontSize: 11,
      fontWeight: '700'
    },
    wifiTextGreen: {
      color: '#16a34a'
    },
    wifiTextRed: {
      color: '#dc2626'
    },

    // --- REVISED OVERS & TARGET MODAL STYLES ---
    revisedModalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingBottom: 8,
      borderBottomWidth: 1,
      borderBottomColor: '#e2e8f0',
      marginBottom: 8
    },
    revisedModalTitle: {
      fontSize: 15,
      fontWeight: '900',
      color: '#0f172a',
      letterSpacing: 0.5
    },
    revisedModalInfo: {
      fontSize: 12,
      color: '#475569',
      lineHeight: 17,
      backgroundColor: '#f8fafc',
      padding: 8,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: '#e2e8f0',
      marginTop: 4
    },

    // --- PLAYING XI EDIT MODAL STYLES ---
    teamSelectCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: 8,
      backgroundColor: '#f8fafc',
      borderWidth: 1.5,
      borderColor: '#cbd5e1'
    },
    teamSelectCardActive: {
      backgroundColor: '#fffbeb',
      borderColor: '#d97706'
    },
    teamSelectCardText: {
      fontSize: 14,
      fontWeight: '700',
      color: '#334155'
    },
    teamSelectCardTextActive: {
      color: '#b45309',
      fontWeight: '800'
    },
    teamSelectCheck: {
      fontSize: 16,
      fontWeight: 'bold',
      color: '#d97706'
    },
    playerCheckRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 6,
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#e2e8f0',
      marginBottom: 6
    },
    playerCheckRowSelected: {
      backgroundColor: '#f0f9ff',
      borderColor: '#38bdf8'
    },
    playerCheckRowLocked: {
      backgroundColor: '#f1f5f9',
      borderColor: '#cbd5e1',
      opacity: 0.85
    },
    checkboxBox: {
      width: 22,
      height: 22,
      borderRadius: 4,
      borderWidth: 2,
      borderColor: '#94a3b8',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#fff'
    },
    checkboxBoxChecked: {
      backgroundColor: '#0284c7',
      borderColor: '#0284c7'
    },
    checkboxTick: {
      fontSize: 13,
      fontWeight: '900',
      color: '#fff'
    },
    playerNameText: {
      fontSize: 13,
      fontWeight: '600',
      color: '#1e293b'
    },
    playerNameTextSelected: {
      fontWeight: 'bold',
      color: '#0369a1'
    },
    playerRoleSub: {
      fontSize: 10,
      color: '#64748b'
    },
    lockedBadge: {
      backgroundColor: '#fee2e2',
      borderColor: '#fca5a5',
      borderWidth: 1,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4
    },
    lockedBadgeText: {
      fontSize: 9,
      fontWeight: 'bold',
      color: '#dc2626'
    },
    squadBottomBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 10,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: '#e2e8f0'
    },
    playerCountBadge: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 6,
      borderWidth: 1
    },
    countBadgeGreen: {
      backgroundColor: '#dcfce7',
      borderColor: '#86efac'
    },
    countBadgeRed: {
      backgroundColor: '#fee2e2',
      borderColor: '#fca5a5'
    },
    playerCountText: {
      fontSize: 11,
      fontWeight: 'bold',
      color: '#0f172a'
    },
    orderPlayerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 7,
      paddingHorizontal: 8,
      borderRadius: 6,
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#e2e8f0',
      marginBottom: 5
    },
    orderNumber: {
      fontSize: 13,
      fontWeight: '900',
      color: '#64748b',
      width: 24,
      textAlign: 'center'
    },
    orderPlayerName: {
      fontSize: 13,
      fontWeight: '700',
      color: '#0f172a'
    },
    roleBadge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
      borderWidth: 1
    },
    roleBadgeText: {
      fontSize: 9,
      fontWeight: '800'
    },

    // --- T20 SUPER OVER CARD STYLES ---
    superOverCard: {
      backgroundColor: '#fffbeb',
      borderWidth: 1.5,
      borderColor: '#fcd34d',
      borderRadius: 8,
      padding: 12,
      marginTop: 10
    },
    superOverCardTitle: {
      fontSize: 12,
      fontWeight: '900',
      color: '#b45309',
      letterSpacing: 0.5
    },
    superOverCardSub: {
      fontSize: 11,
      color: '#92400e',
      lineHeight: 15,
      marginTop: 4
    },
    superOverChoiceBtn: {
      paddingHorizontal: 16,
      paddingVertical: 6,
      borderRadius: 6,
      backgroundColor: '#f1f5f9',
      borderWidth: 1,
      borderColor: '#cbd5e1'
    },
    superOverChoiceBtnActive: {
      backgroundColor: '#d97706',
      borderColor: '#b45309'
    },
    superOverChoiceText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#334155'
    },
    superOverChoiceTextActive: {
      color: '#fff',
      fontWeight: 'bold'
    },
    choiceChip: {
      flex: 1,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 6,
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#cbd5e1',
      alignItems: 'center'
    },
    choiceChipActive: {
      backgroundColor: '#0284c7',
      borderColor: '#0369a1'
    },
    choiceChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: '#334155'
    },
    choiceChipTextActive: {
      color: '#fff',
      fontWeight: 'bold'
    },

    // --- DRAWER DIGITAL CLOCK STYLES (Screenshot Match) ---
    drawerClockBox: {
      backgroundColor: '#1e293b',
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: '#334155',
      marginTop: 12
    },
    drawerClockText: {
      fontSize: 18,
      fontWeight: 'bold',
      color: '#f8fafc',
      letterSpacing: 1.5
    },

    // --- EDIT MODE STICKY BANNER STYLES ---
    editModeBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: '#78350f',
      borderWidth: 1.5,
      borderColor: '#f59e0b',
      borderRadius: 8,
      padding: 12,
      marginBottom: 12
    },
    editModeBannerTitle: {
      fontSize: 13,
      fontWeight: '900',
      color: '#fef3c7',
      letterSpacing: 0.5
    },
    editModeBannerSub: {
      fontSize: 11,
      color: '#fde68a',
      marginTop: 2
    },
    editModeUndoBtn: {
      backgroundColor: '#d97706',
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 6,
      marginRight: 8
    },
    editModeUndoBtnText: {
      color: '#fff',
      fontWeight: 'bold',
      fontSize: 12
    },
    editModeExitBtn: {
      backgroundColor: '#451a03',
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: '#f59e0b'
    },
    editModeExitBtnText: {
      color: '#fef3c7',
      fontWeight: '700',
      fontSize: 11
    },

    // --- PRIMARY ENGINE ACTION BAR & CONTROLS ---
    primaryEngineActionBar: {
      flexDirection: 'row',
      gap: isDesktop ? 10 : 5,
      marginBottom: isDesktop ? 10 : 3
    },
    enginePrimaryBtn: {
      flex: 1,
      paddingVertical: isDesktop ? 12 : 6,
      borderRadius: isDesktop ? 8 : 6,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 3.84,
      elevation: 4
    },
    engineStartBallBtn: {
      backgroundColor: '#005960',
      borderColor: '#0d9488'
    },
    engineEndBallBtn: {
      backgroundColor: '#047857',
      borderColor: '#10b981'
    },
    engineOverBtn: {
      backgroundColor: '#0f2928',
      borderColor: '#d97706'
    },
    enginePrimaryBtnText: {
      color: '#fff',
      fontSize: isDesktop ? 13 : 11,
      fontWeight: '900',
      letterSpacing: 0.8
    },

    // Mode & Shot Row
    engineModeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 10
    },
    engineModeBox: {
      flex: 1.6,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#ffffff',
      paddingVertical: 4,
      paddingHorizontal: 6,
      borderRadius: 8,
      borderWidth: 1.5,
      borderColor: '#cbd5e1',
      gap: 4
    },
    engineBarLabel: {
      fontSize: 10,
      fontWeight: '900',
      color: '#475569',
      marginRight: 2
    },
    engineModeToggleBtn: {
      flex: 1,
      paddingVertical: 6,
      borderRadius: 6,
      alignItems: 'center',
      backgroundColor: '#f1f5f9'
    },
    engineModeToggleBtnActive: {
      backgroundColor: '#005960'
    },
    engineModeToggleText: {
      fontSize: 9,
      fontWeight: '800',
      color: '#64748b'
    },
    engineModeToggleTextActive: {
      color: '#fff'
    },
    engineShotBox: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#ffffff',
      paddingVertical: 6,
      paddingHorizontal: 8,
      borderRadius: 8,
      borderWidth: 1.5,
      borderColor: '#cbd5e1',
      justifyContent: 'space-between'
    },
    engineShotValue: {
      fontSize: 10,
      fontWeight: 'bold',
      color: '#b45309'
    },

    // Ball Type & Shot Type Row
    engineTypeRow: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 10
    },
    engineTypeBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: '#ffffff',
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 8,
      borderWidth: 1.5,
      borderColor: '#cbd5e1'
    },
    engineTypeBtnLabel: {
      fontSize: 10,
      fontWeight: '800',
      color: '#64748b'
    },
    engineTypeBtnVal: {
      fontSize: 11,
      fontWeight: 'bold',
      color: '#005960'
    },
    engineTypeBtnActive: {
      borderColor: '#0284c7',
      backgroundColor: '#f0f9ff'
    },
    engineShotBoxActive: {
      borderColor: '#0284c7',
      backgroundColor: '#f0f9ff'
    },
    engineDropdownMenu: {
      position: 'absolute',
      top: '100%',
      left: 0,
      right: 0,
      marginTop: 4,
      backgroundColor: '#ffffff',
      borderRadius: 10,
      borderWidth: 1.5,
      borderColor: '#0284c7',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.22,
      shadowRadius: 10,
      elevation: 25,
      zIndex: 9999,
      overflow: 'hidden'
    },
    engineDropdownHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: '#0f172a',
      paddingVertical: 7,
      paddingHorizontal: 12,
      borderBottomWidth: 1,
      borderBottomColor: '#334155'
    },
    engineDropdownHeaderText: {
      color: '#f8fafc',
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.8
    },
    engineDropdownCloseText: {
      color: '#94a3b8',
      fontSize: 13,
      fontWeight: 'bold',
      paddingHorizontal: 4
    },
    engineDropdownItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderBottomWidth: 1,
      borderBottomColor: '#f1f5f9'
    },
    engineDropdownItemActive: {
      backgroundColor: '#f0f9ff'
    },
    engineDropdownItemText: {
      fontSize: 12,
      fontWeight: '600',
      color: '#334155'
    },
    engineDropdownItemTextActive: {
      color: '#0284c7',
      fontWeight: '800'
    },
    engineDropdownCheck: {
      fontSize: 13,
      fontWeight: '800',
      color: '#0284c7'
    },

    // Auxiliary Action Row
    engineAuxRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 12
    },
    engineAuxBtn: {
      flex: 1,
      minWidth: '22%',
      paddingVertical: 7,
      paddingHorizontal: 4,
      borderRadius: 8,
      backgroundColor: '#ffffff',
      borderWidth: 1.5,
      borderColor: '#cbd5e1',
      alignItems: 'center',
      justifyContent: 'center'
    },
    engineAuxBtnActive: {
      backgroundColor: '#fef3c7',
      borderColor: '#d97706'
    },
    engineAuxBtnText: {
      fontSize: 10,
      fontWeight: '800',
      color: '#0f172a'
    },
    engineAuxBtnTextActive: {
      color: '#92400e'
    },

    // Engine Keypad Grid
    engineKeypadContainer: {
      gap: isDesktop ? 8 : 4,
      marginTop: isDesktop ? 4 : 2
    },
    engineKeypadRow: {
      flexDirection: 'row',
      gap: isDesktop ? 8 : 4
    },
    engineKeypadBtn: {
      flex: 1,
      minHeight: isDesktop ? 54 : 36,
      height: isDesktop ? 54 : 36,
      borderRadius: isDesktop ? 10 : 7,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#ffffff',
      borderWidth: 1.5,
      borderColor: '#cbd5e1',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 2
    },
    engineKeypadText: {
      fontSize: isDesktop ? 22 : 17,
      fontWeight: '900',
      color: '#0f172a'
    },
    engineAuxKeypadBtn: {
      backgroundColor: '#005960',
      borderColor: '#0d9488',
      minHeight: isDesktop ? 54 : 36,
      height: isDesktop ? 54 : 36
    },
    engineAuxKeypadText: {
      fontSize: isDesktop ? 12 : 10,
      fontWeight: '800',
      color: '#ffffff',
      textAlign: 'center'
    },

    // Extra Modal List Item
    extraModalItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 6,
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#e2e8f0'
    },
    extraModalItemTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: '#0f172a'
    },
    extraModalItemSub: {
      fontSize: 10,
      color: '#64748b',
      marginTop: 2
    },

    // Wagon Wheel Graphic Styles
    wagonWheelContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      marginVertical: 14
    },
    wagonGroundCircle: {
      width: 180,
      height: 180,
      borderRadius: 90,
      backgroundColor: '#15803d',
      borderWidth: 3,
      borderColor: '#86efac',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 5,
      elevation: 6
    },
    wagonInnerCircle: {
      position: 'absolute',
      width: 110,
      height: 110,
      borderRadius: 55,
      borderWidth: 1.5,
      borderColor: 'rgba(255,255,255,0.65)',
      borderStyle: 'dashed'
    },
    wagonPitchBox: {
      width: 22,
      height: 48,
      backgroundColor: '#b45309',
      borderRadius: 3,
      borderWidth: 1,
      borderColor: '#fde68a',
      alignItems: 'center',
      justifyContent: 'center'
    },
    wagonSectorChip: {
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 16,
      backgroundColor: '#f1f5f9',
      borderWidth: 1,
      borderColor: '#cbd5e1'
    },
    wagonSectorChipActive: {
      backgroundColor: '#059669',
      borderColor: '#10b981'
    },
    wagonSectorChipText: {
      fontSize: 11,
      fontWeight: '700',
      color: '#334155'
    },
    wagonSectorChipTextActive: {
      color: '#fff',
      fontWeight: 'bold'
    },
    boundaryBadgePill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 12
    },
    boundaryBadgeFour: {
      backgroundColor: '#0284c7'
    },
    boundaryBadgeSix: {
      backgroundColor: '#7c3aed'
    },
    boundaryBadgePillText: {
      fontSize: 10,
      fontWeight: '900',
      color: '#ffffff',
      letterSpacing: 0.5
    },
    wagonSelectedBadge: {
      position: 'absolute',
      top: 24,
      backgroundColor: 'rgba(15, 23, 42, 0.85)',
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: '#38bdf8'
    },
    wagonSelectedBadgeText: {
      fontSize: 9,
      fontWeight: '800',
      color: '#38bdf8'
    },
    wagonSkipBtn: {
      backgroundColor: '#475569',
      paddingVertical: 10,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 4,
      width: '100%'
    },
    wagonSkipBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#f8fafc'
    },
    timeInputContainer: {
      position: 'relative',
      justifyContent: 'center'
    },
    fieldClockBtn: {
      position: 'absolute',
      right: 5,
      top: 5,
      bottom: 5,
      backgroundColor: '#fef3c7',
      borderColor: '#fde68a',
      borderWidth: 1,
      borderRadius: 6,
      paddingHorizontal: 8,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4
    },
    fieldClockBtnText: {
      fontSize: 11,
      fontWeight: '700',
      color: '#b45309'
    },
    autoCalcBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#dcfce7',
      borderColor: '#bbf7d0',
      borderWidth: 1,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4
    },
    autoCalcBadgeText: {
      fontSize: 10,
      color: '#15803d',
      fontWeight: '800'
    },
    activeBreakBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#fffbeb',
      borderColor: '#f59e0b',
      borderWidth: 1.5,
      borderRadius: 12,
      padding: 12,
      marginBottom: 12,
      shadowColor: '#d97706',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.15,
      shadowRadius: 6,
      elevation: 3
    },
    activeRainBanner: {
      backgroundColor: '#f0f9ff',
      borderColor: '#38bdf8',
      shadowColor: '#0284c7'
    },
    activeBreakIconBox: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: '#fef3c7',
      borderWidth: 1,
      borderColor: '#fde68a',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 8
    },
    activeBreakEmoji: {
      fontSize: 22
    },
    activeBreakTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: '#92400e'
    },
    activeBreakLiveTag: {
      backgroundColor: '#dc2626',
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 4
    },
    activeBreakLiveTagText: {
      fontSize: 9,
      fontWeight: '900',
      color: '#ffffff',
      letterSpacing: 0.5
    },
    activeBreakDetails: {
      fontSize: 12,
      color: '#78350f',
      marginTop: 2,
      fontWeight: '600'
    },
    resumePlayBtn: {
      backgroundColor: '#16a34a',
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: '#15803d'
    },
    resumePlayBtnText: {
      fontSize: 12,
      fontWeight: '800',
      color: '#ffffff'
    },
    // Postponed Match Banner & Chips
    postponedMatchBanner: {
      flexDirection: isDesktop ? 'row' : 'column',
      alignItems: isDesktop ? 'center' : 'stretch',
      justifyContent: 'space-between',
      gap: 12,
      backgroundColor: '#fffbeb',
      borderColor: '#d97706',
      borderWidth: 2,
      borderRadius: 14,
      padding: 14,
      marginBottom: 14,
      shadowColor: '#b45309',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.18,
      shadowRadius: 8,
      elevation: 4
    },
    postponedBannerLeft: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      flex: 1
    },
    postponedIconBadge: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: '#fef3c7',
      borderColor: '#fcd34d',
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center'
    },
    postponedBannerTitle: {
      fontSize: 15,
      fontWeight: '900',
      color: '#92400e',
      letterSpacing: 0.5
    },
    postponedTag: {
      backgroundColor: '#fef2f2',
      borderColor: '#fca5a5',
      borderWidth: 1,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 6
    },
    postponedTagText: {
      fontSize: 10,
      fontWeight: '900',
      color: '#b91c1c'
    },
    postponedBannerReason: {
      fontSize: 13,
      fontWeight: '700',
      color: '#78350f',
      marginTop: 2
    },
    postponedRescheduleNotice: {
      fontSize: 12,
      fontWeight: '600',
      color: '#0369a1',
      marginTop: 4
    },
    postponedBannerNotes: {
      fontSize: 11,
      color: '#64748b',
      fontStyle: 'italic',
      marginTop: 2
    },
    resumeMatchBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: '#16a34a',
      borderColor: '#15803d',
      borderWidth: 1.5,
      paddingVertical: 10,
      paddingHorizontal: 16,
      borderRadius: 10,
      alignSelf: isDesktop ? 'center' : 'stretch',
      shadowColor: '#16a34a',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
      elevation: 3
    },
    resumeMatchBtnText: {
      fontSize: 13,
      fontWeight: '900',
      color: '#ffffff',
      letterSpacing: 0.5
    },
    postponeChip: {
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 20,
      backgroundColor: '#f8fafc',
      borderColor: '#cbd5e1',
      borderWidth: 1.5
    },
    postponeChipActive: {
      backgroundColor: '#fef3c7',
      borderColor: '#d97706'
    },
    postponeChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: '#475569'
    },
    postponeChipTextActive: {
      color: '#92400e',
      fontWeight: '800'
    },
    // Smart Rules & Free Hit Styles
    freeHitLiveBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: '#fef2f2',
      borderWidth: 1.5,
      borderColor: '#ef4444',
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginVertical: 4
    },
    freeHitLiveTitle: {
      fontSize: 13,
      fontWeight: '900',
      color: '#b91c1c'
    },
    freeHitLiveSub: {
      fontSize: 11,
      fontWeight: '600',
      color: '#991b1b',
      marginTop: 1
    },
    freeHitRulesBtn: {
      backgroundColor: '#dc2626',
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 6
    },
    freeHitRulesBtnText: {
      fontSize: 11,
      fontWeight: '800',
      color: '#ffffff'
    },
    smartRulesNavBtn: {
      backgroundColor: '#ecfdf5',
      borderWidth: 1,
      borderColor: '#10b981',
      borderRadius: 8,
      paddingVertical: 7,
      paddingHorizontal: 12,
      alignItems: 'center',
      justifyContent: 'center',
      marginVertical: 4
    },
    smartRulesNavBtnText: {
      fontSize: 12,
      fontWeight: '800',
      color: '#065f46'
    },
    freeHitModalNotice: {
      backgroundColor: '#fef2f2',
      borderWidth: 1.5,
      borderColor: '#f87171',
      borderRadius: 8,
      padding: 10,
      marginBottom: 10
    },
    freeHitModalNoticeText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#b91c1c',
      lineHeight: 16
    },
    runOutHelperBtn: {
      backgroundColor: '#eff6ff',
      borderWidth: 1.5,
      borderColor: '#3b82f6',
      borderRadius: 8,
      paddingVertical: 8,
      paddingHorizontal: 12,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 8,
      marginBottom: 4
    },
    runOutHelperBtnText: {
      fontSize: 12,
      fontWeight: '800',
      color: '#1d4ed8'
    },
    quotaFullBadge: {
      backgroundColor: '#fef3c7',
      borderColor: '#f59e0b',
      borderWidth: 1,
      borderRadius: 4,
      paddingHorizontal: 6,
      paddingVertical: 2
    },
    quotaFullBadgeText: {
      fontSize: 10,
      fontWeight: '800',
      color: '#b45309'
    },

    // Offline Queue Header Pill
    offlineQueuePill: {
      backgroundColor: '#fef3c7',
      borderColor: '#d97706',
      borderWidth: 1.5,
      borderRadius: 16,
      paddingHorizontal: 10,
      paddingVertical: 5,
      marginRight: 6
    },
    offlineQueuePillText: {
      fontSize: 11,
      fontWeight: '800',
      color: '#b45309'
    },

    // Recent Deliveries Strip & Edit Mode Styling
    recentDeliveriesCard: {
      backgroundColor: '#ffffff',
      borderRadius: isDesktop ? 12 : 8,
      padding: isDesktop ? 12 : 6,
      marginVertical: isDesktop ? 8 : 3,
      borderWidth: 1,
      borderColor: '#e2e8f0',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 2
    },
    recentDeliveriesCardEditMode: {
      borderColor: '#d97706',
      borderWidth: 2,
      backgroundColor: '#fffdf5'
    },
    recentDeliveriesHeader: {
      marginBottom: isDesktop ? 8 : 3
    },
    recentDeliveriesTitle: {
      fontSize: isDesktop ? 12 : 10.5,
      fontWeight: '800',
      color: '#1e293b',
      letterSpacing: 0.4,
      textTransform: 'uppercase'
    },
    recentDeliveriesSub: {
      fontSize: 11,
      color: '#64748b',
      fontWeight: '600'
    },
    editModeTagPill: {
      backgroundColor: '#fef3c7',
      borderColor: '#d97706',
      borderWidth: 1,
      borderRadius: 6,
      paddingHorizontal: 6,
      paddingVertical: 2
    },
    editModeTagPillText: {
      fontSize: 10,
      fontWeight: '800',
      color: '#b45309'
    },
    editModeTapHint: {
      fontSize: 11,
      fontWeight: '600',
      color: '#b45309',
      marginTop: 3
    },
    recentDeliveriesScroll: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 4
    },
    ballChip: {
      width: isDesktop ? 44 : 38,
      height: isDesktop ? 48 : 36,
      borderRadius: 7,
      backgroundColor: '#f1f5f9',
      borderWidth: 1.5,
      borderColor: '#cbd5e1',
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative'
    },
    ballChipDot: {
      backgroundColor: '#f8fafc',
      borderColor: '#cbd5e1'
    },
    ballChipFour: {
      backgroundColor: '#ecfdf5',
      borderColor: '#10b981'
    },
    ballChipSix: {
      backgroundColor: '#eff6ff',
      borderColor: '#3b82f6'
    },
    ballChipWicket: {
      backgroundColor: '#fef2f2',
      borderColor: '#ef4444'
    },
    ballChipExtra: {
      backgroundColor: '#fffbeb',
      borderColor: '#f59e0b'
    },
    ballChipEditMode: {
      borderColor: '#d97706',
      borderWidth: 2,
      backgroundColor: '#fef9c3',
      transform: [{ scale: 1.04 }]
    },
    ballChipPencil: {
      position: 'absolute',
      top: 1,
      right: 2,
      fontSize: 9
    },
    ballChipText: {
      fontSize: 14,
      fontWeight: '800',
      color: '#334155'
    },
    ballChipTextDot: {
      color: '#64748b'
    },
    ballChipTextFour: {
      color: '#047857'
    },
    ballChipTextSix: {
      color: '#1d4ed8'
    },
    ballChipTextWicket: {
      color: '#b91c1c'
    },
    ballChipTextExtra: {
      color: '#b45309'
    },
    ballChipOverText: {
      fontSize: 9,
      color: '#94a3b8',
      fontWeight: '700',
      marginTop: 1
    },
    emptyRecentBallsBox: {
      paddingVertical: 10,
      paddingHorizontal: 8
    },
    emptyRecentBallsText: {
      fontSize: 12,
      color: '#94a3b8',
      fontStyle: 'italic'
    },
    overDividerBadge: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 46,
      height: 48
    },
    overDividerBadgeText: {
      fontSize: 11,
      fontWeight: '900',
      letterSpacing: 0.3
    },
    overDividerRunsText: {
      fontSize: 9.5,
      fontWeight: '800',
      marginTop: 1
    },

    // Direct Delivery Edit Modal Styles
    editDeliveryModalContainer: {
      width: '92%',
      maxWidth: 520,
      backgroundColor: '#ffffff',
      borderRadius: 16,
      overflow: 'hidden',
      maxHeight: '90%',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.25,
      shadowRadius: 10,
      elevation: 8
    },
    editDeliveryModalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: '#fffbeb',
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1.5,
      borderBottomColor: '#fed7aa'
    },
    editDeliveryModalTitle: {
      fontSize: 16,
      fontWeight: '900',
      color: '#b45309'
    },
    editDeliveryModalSub: {
      fontSize: 11,
      color: '#78350f',
      fontWeight: '600',
      marginTop: 2
    },
    editDeliveryModalBody: {
      padding: 16
    },
    editDeliveryInfoBox: {
      backgroundColor: '#f8fafc',
      borderRadius: 8,
      padding: 10,
      borderWidth: 1,
      borderColor: '#e2e8f0',
      marginBottom: 14
    },
    editDeliveryInfoText: {
      fontSize: 13,
      color: '#334155'
    },
    editDeliveryCommentaryText: {
      fontSize: 11,
      color: '#64748b',
      fontStyle: 'italic',
      marginTop: 4
    },
    editSectionLabel: {
      fontSize: 12,
      fontWeight: '800',
      color: '#475569',
      textTransform: 'uppercase',
      letterSpacing: 0.3,
      marginTop: 8,
      marginBottom: 6
    },
    editRunsRow: {
      flexDirection: 'row',
      gap: 8,
      flexWrap: 'wrap',
      marginBottom: 10
    },
    editRunChip: {
      width: 44,
      height: 44,
      borderRadius: 8,
      backgroundColor: '#f1f5f9',
      borderWidth: 1.5,
      borderColor: '#cbd5e1',
      alignItems: 'center',
      justifyContent: 'center'
    },
    editRunChipActive: {
      backgroundColor: '#d97706',
      borderColor: '#b45309'
    },
    editRunChipText: {
      fontSize: 16,
      fontWeight: '800',
      color: '#334155'
    },
    editRunChipTextActive: {
      color: '#ffffff'
    },
    editExtrasRow: {
      flexDirection: 'row',
      gap: 6,
      flexWrap: 'wrap',
      marginBottom: 10
    },
    editExtraChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: '#f8fafc',
      borderWidth: 1.5,
      borderColor: '#cbd5e1'
    },
    editExtraChipActive: {
      backgroundColor: '#f59e0b',
      borderColor: '#d97706'
    },
    editExtraChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#475569'
    },
    editExtraChipTextActive: {
      color: '#ffffff',
      fontWeight: '800'
    },
    editWicketToggleRow: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 10
    },
    editWicketToggleBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 8,
      backgroundColor: '#f1f5f9',
      borderWidth: 1.5,
      borderColor: '#cbd5e1',
      alignItems: 'center',
      justifyContent: 'center'
    },
    editWicketToggleBtnActive: {
      backgroundColor: '#ecfdf5',
      borderColor: '#10b981'
    },
    editWicketToggleBtnWicketActive: {
      backgroundColor: '#fef2f2',
      borderColor: '#ef4444'
    },
    editWicketToggleBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#64748b'
    },
    editWicketToggleBtnTextActive: {
      color: '#065f46',
      fontWeight: '800'
    },
    editWicketToggleBtnTextWicketActive: {
      color: '#b91c1c',
      fontWeight: '800'
    },
    editWicketTypeGrid: {
      flexDirection: 'row',
      gap: 6,
      flexWrap: 'wrap',
      marginBottom: 12,
      backgroundColor: '#fff5f5',
      padding: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: '#fca5a5'
    },
    editWicketTypeChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 6,
      backgroundColor: '#ffffff',
      borderWidth: 1,
      borderColor: '#f87171'
    },
    editWicketTypeChipActive: {
      backgroundColor: '#dc2626',
      borderColor: '#b91c1c'
    },
    editWicketTypeChipText: {
      fontSize: 11,
      fontWeight: '700',
      color: '#b91c1c'
    },
    editWicketTypeChipTextActive: {
      color: '#ffffff',
      fontWeight: '800'
    },
    editShotZoneGrid: {
      flexDirection: 'row',
      gap: 6,
      flexWrap: 'wrap',
      marginBottom: 10
    },
    editShotZoneChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 6,
      backgroundColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#cbd5e1'
    },
    editShotZoneChipActive: {
      backgroundColor: '#059669',
      borderColor: '#047857'
    },
    editShotZoneChipText: {
      fontSize: 11,
      fontWeight: '700',
      color: '#475569'
    },
    editShotZoneChipTextActive: {
      color: '#ffffff',
      fontWeight: '800'
    },
    editFielderInput: {
      backgroundColor: '#ffffff',
      borderWidth: 1.5,
      borderColor: '#cbd5e1',
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      fontSize: 13,
      color: '#0f172a',
      marginTop: 4,
      marginBottom: 8
    },
    editDeliveryActionRow: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 14,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: '#e2e8f0'
    },
    editDeliveryCancelBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 8,
      backgroundColor: '#f1f5f9',
      alignItems: 'center',
      justifyContent: 'center'
    },
    editDeliveryCancelBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: '#64748b'
    },
    editDeliverySaveBtn: {
      flex: 2,
      paddingVertical: 12,
      borderRadius: 8,
      backgroundColor: '#16a34a',
      alignItems: 'center',
      justifyContent: 'center'
    },
    editDeliverySaveBtnText: {
      fontSize: 13,
      fontWeight: '800',
      color: '#ffffff'
    },

    // Cricket Milestone Celebration Styles
    milestoneModalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.88)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 16
    },
    milestoneCard: {
      width: '92%',
      maxWidth: 460,
      backgroundColor: '#ffffff',
      borderRadius: 24,
      borderWidth: 2.5,
      borderColor: '#b8860b',
      overflow: 'hidden',
      alignItems: 'center',
      paddingBottom: 22,
      position: 'relative',
      shadowColor: '#b8860b',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.22,
      shadowRadius: 16,
      elevation: 8
    },
    milestoneRibbon: {
      width: '100%',
      backgroundColor: '#fffbeb',
      borderBottomWidth: 2,
      borderBottomColor: '#f59e0b',
      paddingVertical: 8,
      alignItems: 'center',
      justifyContent: 'center'
    },
    milestoneRibbonText: {
      color: '#b45309',
      fontSize: 12,
      fontWeight: '900',
      letterSpacing: 1.2,
      textTransform: 'uppercase'
    },
    milestoneImageContainer: {
      width: 250,
      height: 180,
      marginTop: 10,
      alignItems: 'center',
      justifyContent: 'center'
    },
    milestoneHeroImage: {
      width: '100%',
      height: '100%'
    },
    milestoneContentBox: {
      width: '100%',
      paddingHorizontal: 20,
      alignItems: 'center'
    },
    milestoneTitleText: {
      fontSize: 22,
      fontWeight: '900',
      color: '#b45309',
      letterSpacing: 0.8,
      marginTop: 4,
      textAlign: 'center'
    },
    milestonePlayerName: {
      fontSize: 20,
      fontWeight: '900',
      color: '#0f172a',
      letterSpacing: 0.5,
      marginTop: 4,
      textAlign: 'center'
    },
    milestoneTeamName: {
      fontSize: 12,
      fontWeight: '700',
      color: '#64748b',
      letterSpacing: 0.5,
      marginTop: 2,
      textAlign: 'center'
    },
    milestoneStatsBox: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#fffbeb',
      borderWidth: 1.5,
      borderColor: '#fde68a',
      borderRadius: 14,
      paddingVertical: 10,
      paddingHorizontal: 16,
      marginTop: 14,
      width: '100%'
    },
    milestoneStatItem: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center'
    },
    milestoneStatValue: {
      fontSize: 20,
      fontWeight: '900',
      color: '#0f172a'
    },
    milestoneStatLabel: {
      fontSize: 10,
      fontWeight: '800',
      color: '#854d0e',
      marginTop: 2,
      letterSpacing: 0.5
    },
    milestoneStatDivider: {
      width: 1,
      height: 28,
      backgroundColor: '#fde68a',
      marginHorizontal: 8
    },
    milestoneBoundariesRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 12
    },
    milestoneBoundaryTag: {
      backgroundColor: '#f0fdf4',
      borderColor: '#22c55e',
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 5
    },
    milestoneSixTag: {
      backgroundColor: '#fff1f2',
      borderColor: '#f43f5e'
    },
    milestoneBoundaryTagText: {
      fontSize: 11,
      fontWeight: '800',
      color: '#15803d'
    },
    milestoneSubtitle: {
      fontSize: 12,
      color: '#475569',
      textAlign: 'center',
      marginTop: 12,
      fontStyle: 'italic',
      lineHeight: 17
    },
    milestoneDismissBtn: {
      backgroundColor: '#16a34a',
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 28,
      marginTop: 16,
      shadowColor: '#16a34a',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.4,
      shadowRadius: 8,
      elevation: 4
    },
    milestoneDismissBtnText: {
      color: '#ffffff',
      fontSize: 13,
      fontWeight: '900',
      letterSpacing: 0.5
    },
    milestoneCloseCross: {
      position: 'absolute',
      top: 6,
      right: 10,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: 'rgba(0, 0, 0, 0.4)',
      alignItems: 'center',
      justifyContent: 'center'
    },
    milestoneCloseCrossText: {
      color: '#ffffff',
      fontSize: 14,
      fontWeight: '900'
    },

    // MOTM Presentation Card Styles (End of Match)
    motmPresentationCard: {
      width: '100%',
      backgroundColor: '#0f172a',
      borderRadius: 16,
      borderWidth: 2,
      borderColor: '#f59e0b',
      overflow: 'hidden',
      marginTop: 14,
      marginBottom: 14,
      shadowColor: '#f59e0b',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.35,
      shadowRadius: 10,
      elevation: 6
    },
    motmRibbonHeader: {
      backgroundColor: '#f59e0b',
      paddingVertical: 6,
      alignItems: 'center',
      justifyContent: 'center'
    },
    motmRibbonText: {
      color: '#0f172a',
      fontSize: 11,
      fontWeight: '900',
      letterSpacing: 1,
      textTransform: 'uppercase'
    },
    motmCardContentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      gap: 12
    },
    motmImageCircle: {
      width: 70,
      height: 70,
      borderRadius: 35,
      backgroundColor: '#ffffff',
      borderWidth: 2,
      borderColor: '#f59e0b',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden'
    },
    motmImage: {
      width: '85%',
      height: '85%'
    },
    motmInfoCol: {
      flex: 1
    },
    motmPlayerTitle: {
      fontSize: 18,
      fontWeight: '900',
      color: '#fde047',
      letterSpacing: 0.5
    },
    motmTeamSubtitle: {
      fontSize: 11,
      color: '#cbd5e1',
      fontWeight: '600',
      marginTop: 2
    },
    motmPillBadge: {
      alignSelf: 'flex-start',
      backgroundColor: '#b45309',
      borderRadius: 12,
      paddingHorizontal: 8,
      paddingVertical: 3,
      marginTop: 6
    },
    motmPillBadgeText: {
      color: '#ffffff',
      fontSize: 9,
      fontWeight: '900',
      letterSpacing: 0.5
    },

    // Wicketkeeper Dismissal Card Styles (Wicket Modal Step 2)
    keeperDismissalCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#f0fdf4',
      borderWidth: 1.5,
      borderColor: '#22c55e',
      borderRadius: 12,
      padding: 10,
      marginBottom: 12,
      gap: 10
    },
    keeperImageContainer: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: '#ffffff',
      borderWidth: 1.5,
      borderColor: '#16a34a',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden'
    },
    keeperArtwork: {
      width: '85%',
      height: '85%'
    },
    keeperTextCol: {
      flex: 1
    },
    keeperTagBadge: {
      alignSelf: 'flex-start',
      backgroundColor: '#dcfce7',
      borderWidth: 1,
      borderColor: '#86efac',
      borderRadius: 6,
      paddingHorizontal: 6,
      paddingVertical: 2,
      marginBottom: 3
    },
    keeperTagBadgeText: {
      fontSize: 9,
      fontWeight: '900',
      color: '#15803d'
    },
    keeperDismissalTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: '#14532d'
    },
    keeperDismissalExplanation: {
      fontSize: 11,
      color: '#166534',
      marginTop: 2,
      fontWeight: '500'
    },

    // Run Out Dismissal Card Styles
    runOutDismissalCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#fff1f2',
      borderWidth: 1.5,
      borderColor: '#f43f5e',
      borderRadius: 12,
      padding: 10,
      marginBottom: 12,
      gap: 10
    },
    runOutImageContainer: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: '#ffffff',
      borderWidth: 1.5,
      borderColor: '#e11d48',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden'
    },
    runOutArtwork: {
      width: '85%',
      height: '85%'
    },
    runOutTextCol: {
      flex: 1
    },
    runOutDismissalTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: '#9f1239'
    },
    runOutDismissalExplanation: {
      fontSize: 11,
      color: '#881337',
      marginTop: 2,
      fontWeight: '500'
    },

    // Background color highlights for milestone modal
    milestoneKeeperBg: {
      backgroundColor: '#064e3b',
      borderRadius: 16,
      padding: 8
    },
    milestoneBowlerBg: {
      backgroundColor: '#78350f',
      borderRadius: 16,
      padding: 8
    },

    // DLS & VJD Responsive Modal Styles
    dlsModalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.8)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: Platform.OS === 'web' ? (isDesktop ? 24 : 10) : 8
    },
    dlsModalCard: {
      backgroundColor: '#f8fafc',
      borderRadius: 16,
      width: '100%',
      maxHeight: isDesktop ? '90%' : '96%',
      overflow: 'hidden',
      shadowColor: '#000',
      shadowOpacity: 0.4,
      shadowRadius: 18,
      elevation: 24,
      borderWidth: 1,
      borderColor: '#334155'
    },
    dlsModalCardDesktop: {
      maxWidth: 1140,
      height: '88%'
    },
    dlsModalCardMobile: {
      maxWidth: '100%',
      height: '96%'
    },
    dlsModalCardMaximized: {
      maxWidth: '98%',
      width: '98%',
      height: '96%',
      maxHeight: '96%'
    },
    dlsModalTopBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: '#0f172a',
      borderBottomWidth: 1,
      borderBottomColor: '#1e293b'
    },
    dlsModalHeaderIconBox: {
      width: 34,
      height: 34,
      borderRadius: 8,
      backgroundColor: '#1e293b',
      justifyContent: 'center',
      alignItems: 'center'
    },
    dlsModalTitle: {
      color: '#38bdf8',
      fontSize: isDesktop ? 16 : 14,
      fontWeight: '800'
    },
    dlsModalSub: {
      color: '#94a3b8',
      fontSize: isDesktop ? 11 : 10
    },
    dlsWindowControlsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginLeft: 10
    },
    dlsWindowBtn: {
      width: 28,
      height: 28,
      borderRadius: 14,
      justifyContent: 'center',
      alignItems: 'center'
    },
    dlsMinimizeBtn: {
      backgroundColor: '#eab308'
    },
    dlsMinimizeText: {
      color: '#0f172a',
      fontWeight: '900',
      fontSize: 13,
      lineHeight: 14
    },
    dlsMaximizeBtn: {
      backgroundColor: '#3b82f6'
    },
    dlsMaximizeText: {
      color: '#ffffff',
      fontWeight: '800',
      fontSize: 12
    },
    dlsCloseBtn: {
      backgroundColor: '#ef4444'
    },
    dlsCloseText: {
      color: '#ffffff',
      fontWeight: '900',
      fontSize: 13
    },
    dlsMinimizedDock: {
      position: 'absolute',
      bottom: 20,
      right: 20,
      backgroundColor: '#0f172a',
      borderRadius: 24,
      paddingVertical: 8,
      paddingHorizontal: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      shadowColor: '#000',
      shadowOpacity: 0.35,
      shadowRadius: 10,
      elevation: 20,
      zIndex: 99999,
      borderWidth: 1.5,
      borderColor: '#38bdf8'
    },
    dlsMinimizedTouchArea: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8
    },
    dlsMinimizedPulseDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: '#10b981'
    },
    dlsMinimizedTitle: {
      color: '#f8fafc',
      fontWeight: '800',
      fontSize: 12
    },
    dlsMinimizedBadge: {
      backgroundColor: '#0369a1',
      borderRadius: 10,
      paddingHorizontal: 6,
      paddingVertical: 1
    },
    dlsMinimizedBadgeText: {
      color: '#e0f2fe',
      fontWeight: '700',
      fontSize: 10
    },
    dlsMinimizedRestoreText: {
      color: '#38bdf8',
      fontWeight: '700',
      fontSize: 11
    },
    dlsMinimizedCloseBtn: {
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: '#ef4444',
      justifyContent: 'center',
      alignItems: 'center'
    },
    dlsMinimizedCloseText: {
      color: '#ffffff',
      fontWeight: '900',
      fontSize: 10
    },
    dlsModalCloseBtn: {
      backgroundColor: '#ef4444',
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 8
    },
    dlsModalCloseText: {
      color: '#ffffff',
      fontWeight: '800',
      fontSize: 12
    }
  });